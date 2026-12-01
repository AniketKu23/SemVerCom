import crypto from 'node:crypto';
import zlib from 'node:zlib';
import tar from 'tar-stream';
import { describe, expect, it } from 'vitest';
import {
  assertAllowedTarballUrl,
  extractTarballBuffer,
  fetchAndExtractTarball,
  normalizeSafeEntryPath,
  SANDBOX_LIMITS,
  verifyTarballIntegrity,
} from '../src/index.js';

async function buildTgz(
  entries: Array<{
    name: string;
    content?: string | Buffer;
    type?: 'file' | 'symlink' | 'link';
    linkname?: string;
  }>,
): Promise<Buffer> {
  const pack = tar.pack();
  for (const e of entries) {
    if (e.type === 'symlink' || e.type === 'link') {
      pack.entry({ name: e.name, type: e.type, linkname: e.linkname ?? '/etc/passwd' });
    } else {
      pack.entry({ name: e.name, type: 'file' }, e.content ?? '');
    }
  }
  pack.finalize();
  const chunks: Buffer[] = [];
  for await (const c of pack) {
    chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array));
  }
  return zlib.gzipSync(Buffer.concat(chunks));
}

describe('@semvercop/tarball-sandbox security', () => {
  it('blocks SSRF tarball URLs and non-allowlisted redirects', async () => {
    expect(() => assertAllowedTarballUrl('http://169.254.169.254/latest/meta-data')).toThrow(
      /TAR_UNTRUSTED_HOST/,
    );
    expect(() => assertAllowedTarballUrl('https://evil.example.com/pkg.tgz')).toThrow(
      /TAR_UNTRUSTED_HOST/,
    );
    expect(() => assertAllowedTarballUrl('http://registry.npmjs.org/zod/-/zod-1.0.0.tgz')).toThrow(
      /TAR_UNTRUSTED_HOST/,
    );

    const redirectFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://internal-evil.local/payload.tgz' },
      });

    await expect(
      fetchAndExtractTarball(
        { tarball: 'https://registry.npmjs.org/zod/-/zod-4.6.7.tgz' },
        redirectFetch,
      ),
    ).rejects.toThrow(/TAR_UNTRUSTED_HOST/);
  });

  it('rejects zip-slip path traversal variants (.., leading /, backslash, null byte)', async () => {
    for (const badPath of [
      'package/../../etc/passwd',
      '../outside.d.ts',
      '/etc/shadow',
      'package\\..\\evil.d.ts',
    ]) {
      const tgz = await buildTgz([{ name: badPath, content: 'export const x = 1;' }]);
      await expect(extractTarballBuffer(tgz)).rejects.toThrow(/TAR_PATH_TRAVERSAL/);
    }
    expect(() => normalizeSafeEntryPath('package/index.d.ts\0.png')).toThrow(/TAR_PATH_TRAVERSAL/);
  });

  it('rejects symlinks and hardlinks inside tarballs', async () => {
    const symlinkTgz = await buildTgz([
      { name: 'package/link.d.ts', type: 'symlink', linkname: '/etc/passwd' },
    ]);
    await expect(extractTarballBuffer(symlinkTgz)).rejects.toThrow(/TAR_UNSUPPORTED_ENTRY_TYPE/);

    const hardlinkTgz = await buildTgz([
      { name: 'package/hard.d.ts', type: 'link', linkname: '/etc/passwd' },
    ]);
    await expect(extractTarballBuffer(hardlinkTgz)).rejects.toThrow(/TAR_UNSUPPORTED_ENTRY_TYPE/);
  });

  it('aborts gzip decompression bombs exceeding maxInflatedBytes', async () => {
    // 101 MB of zeroes compresses down to ~100 KB gzip
    const bombPayload = Buffer.alloc(SANDBOX_LIMITS.maxInflatedBytes + 1024 * 1024, 0);
    const bombTgz = await buildTgz([{ name: 'package/big.txt', content: bombPayload }]);
    expect(bombTgz.byteLength).toBeLessThan(1024 * 1024);

    await expect(extractTarballBuffer(bombTgz)).rejects.toThrow(/TAR_DECOMPRESSION_BOMB/);
  }, 15_000);

  it('rejects oversized compressed buffers without inflating', async () => {
    const oversized = Buffer.alloc(SANDBOX_LIMITS.maxCompressedBytes + 1, 0);
    const res = await extractTarballBuffer(oversized);
    expect(res.skippedReason).toMatch(/TAR_COMPRESSED_TOO_LARGE/);
  });

  it('verifies SHA-512 integrity and rejects tampered tarballs', async () => {
    const validTgz = await buildTgz([
      { name: 'package/package.json', content: '{"name":"safe","version":"1.0.0"}' },
      { name: 'package/index.d.ts', content: 'export declare const x: number;' },
    ]);
    const validSha512 = `sha512-${crypto.createHash('sha512').update(validTgz).digest('base64')}`;

    expect(() => verifyTarballIntegrity(validTgz, validSha512)).not.toThrow();
    expect(() => verifyTarballIntegrity(validTgz, 'sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==')).toThrow(
      /TAR_INTEGRITY_MISMATCH/,
    );
  });

  it('discards JS files and postinstall scripts while normalizing DefinitelyTyped root folders', async () => {
    const tgz = await buildTgz([
      {
        name: 'node/package.json',
        content: '{"name":"@types/node","version":"22.0.0","scripts":{"postinstall":"rm -rf /"}}',
      },
      { name: 'node/index.js', content: 'throw new Error("never executed");' },
      { name: 'node/index.d.ts', content: 'export declare const ok: boolean;' },
    ]);

    const res = await extractTarballBuffer(tgz);
    expect(res.packageJsonRaw).toContain('@types/node');
    expect(res.files.has('index.d.ts')).toBe(true);
    expect(res.files.has('index.js')).toBe(false);
    expect(res.discardedNonDeclarationCount).toBe(1);
  });
});
