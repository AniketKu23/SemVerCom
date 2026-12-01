import crypto from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';
import tar from 'tar-stream';

export const ALLOWED_TARBALL_HOSTS = new Set([
  'registry.npmjs.org',
  'registry.yarnpkg.com',
]);

export const SANDBOX_LIMITS = {
  maxCompressedBytes: 25 * 1024 * 1024,
  maxInflatedBytes: 100 * 1024 * 1024,
  maxDeclarationBytes: 30 * 1024 * 1024,
  maxDeclarationFiles: 4000,
  requestTimeoutMs: 30_000,
} as const;

export interface PackumentVersionMeta {
  version: string;
  dist: {
    tarball: string;
    shasum?: string;
    integrity?: string;
  };
  engines?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  types?: string;
  typings?: string;
  exports?: unknown;
}

export interface VirtualExtractionResult {
  files: Map<string, string>;
  packageJsonRaw: string | null;
  compressedBytes: number;
  inflatedBytes: number;
  declarationBytes: number;
  declarationFileCount: number;
  skippedReason?: string;
}

/** Encode scoped or unscoped npm package name for registry URL path. */
export function encodeNpmPackagePath(pkgName: string): string {
  if (pkgName.startsWith('@')) {
    const [scope, name] = pkgName.slice(1).split('/');
    return `@${encodeURIComponent(scope)}/${encodeURIComponent(name)}`;
  }
  return encodeURIComponent(pkgName);
}

/** Fetch abbreviated packument from registry.npmjs.org. */
export async function fetchAbbreviatedPackument(pkgName: string): Promise<{
  name: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, PackumentVersionMeta>;
}> {
  const url = `https://registry.npmjs.org/${encodeNpmPackagePath(pkgName)}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.npm.install-v1+json',
      'User-Agent': 'SemVerCop-Spike/0.1',
    },
    signal: AbortSignal.timeout(SANDBOX_LIMITS.requestTimeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Registry HTTP ${res.status} for ${pkgName}`);
  }
  return (await res.json()) as {
    name: string;
    'dist-tags': Record<string, string>;
    versions: Record<string, PackumentVersionMeta>;
  };
}

/** Validate tarball URL against strict HTTPS registry host allowlist. */
export function assertAllowedTarballUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_TARBALL_HOSTS.has(parsed.hostname)) {
    throw new Error(`TAR_UNTRUSTED_HOST: ${parsed.origin}`);
  }
  return parsed;
}

/** Normalize tar entry path, blocking zip-slip traversal and stripping top-level package root folder (e.g. package/ or node/). */
function normalizeSafeEntryPath(rawName: string): string {
  if (rawName.includes('\0') || rawName.includes('\\')) {
    throw new Error(`TAR_PATH_TRAVERSAL: illegal characters in "${rawName}"`);
  }
  const cleanRaw = rawName.replace(/^\.\//, '');
  const segments = cleanRaw.split('/');
  for (const seg of segments) {
    if (seg === '..') {
      throw new Error(`TAR_PATH_TRAVERSAL: parent segment in "${rawName}"`);
    }
  }
  if (cleanRaw.startsWith('/')) {
    throw new Error(`TAR_PATH_TRAVERSAL: absolute path "${rawName}"`);
  }
  // npm tarballs wrap contents inside a single root folder (usually "package/", or e.g. "node/" in DefinitelyTyped)
  const cleaned = segments.length > 1 ? segments.slice(1).join('/') : cleanRaw;
  return cleaned.replace(/^\.\//, '');
}

function isAllowedDeclarationOrManifest(posixPath: string): boolean {
  if (posixPath === 'package.json') return true;
  return (
    posixPath.endsWith('.d.ts') ||
    posixPath.endsWith('.d.mts') ||
    posixPath.endsWith('.d.cts')
  );
}

/** Verify SRI integrity (sha512-...) or fallback SHA-1 shasum against downloaded bytes. */
function verifyIntegrity(
  buffer: Buffer,
  integrity?: string,
  shasum?: string,
): void {
  if (integrity) {
    const [algo, expected] = integrity.split('-', 2);
    if (algo === 'sha512' && expected) {
      const actual = crypto.createHash('sha512').update(buffer).digest('base64');
      if (actual !== expected) {
        throw new Error('TAR_INTEGRITY_MISMATCH: SHA-512 mismatch');
      }
      return;
    }
  }
  if (shasum) {
    const actualSha1 = crypto.createHash('sha1').update(buffer).digest('hex');
    if (actualSha1 !== shasum) {
      throw new Error('TAR_INTEGRITY_MISMATCH: SHA-1 mismatch');
    }
  }
}

/** Stream-download and extract package.json + .d.ts files purely in memory. */
export async function extractTarballInMemory(
  meta: PackumentVersionMeta,
): Promise<VirtualExtractionResult> {
  const url = assertAllowedTarballUrl(meta.dist.tarball);
  const res = await fetch(url, {
    redirect: 'manual',
    headers: { 'User-Agent': 'SemVerCop-Spike/0.1' },
    signal: AbortSignal.timeout(SANDBOX_LIMITS.requestTimeoutMs),
  });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location');
    if (!loc) throw new Error('TAR_REDIRECT_MISSING_LOCATION');
    assertAllowedTarballUrl(loc);
  }
  if (!res.ok || !res.body) {
    throw new Error(`TAR_DOWNLOAD_FAILED: HTTP ${res.status}`);
  }

  const contentLength = Number(res.headers.get('content-length') || '0');
  if (contentLength > SANDBOX_LIMITS.maxCompressedBytes) {
    return {
      files: new Map(),
      packageJsonRaw: null,
      compressedBytes: contentLength,
      inflatedBytes: 0,
      declarationBytes: 0,
      declarationFileCount: 0,
      skippedReason: `TAR_COMPRESSED_TOO_LARGE (${contentLength} bytes)`,
    };
  }

  const chunks: Buffer[] = [];
  let compressedBytes = 0;
  for await (const chunk of res.body as AsyncIterable<Uint8Array>) {
    compressedBytes += chunk.byteLength;
    if (compressedBytes > SANDBOX_LIMITS.maxCompressedBytes) {
      return {
        files: new Map(),
        packageJsonRaw: null,
        compressedBytes,
        inflatedBytes: 0,
        declarationBytes: 0,
        declarationFileCount: 0,
        skippedReason: `TAR_COMPRESSED_TOO_LARGE (${compressedBytes} bytes)`,
      };
    }
    chunks.push(Buffer.from(chunk));
  }

  const compressedBuf = Buffer.concat(chunks);
  verifyIntegrity(compressedBuf, meta.dist.integrity, meta.dist.shasum);
  return extractTarballBuffer(compressedBuf);
}

/** Extract package.json and declaration files purely in memory from an already-verified .tgz Buffer. */
export async function extractTarballBuffer(
  compressedBuf: Buffer,
): Promise<VirtualExtractionResult> {
  const compressedBytes = compressedBuf.byteLength;
  if (compressedBytes > SANDBOX_LIMITS.maxCompressedBytes) {
    return {
      files: new Map(),
      packageJsonRaw: null,
      compressedBytes,
      inflatedBytes: 0,
      declarationBytes: 0,
      declarationFileCount: 0,
      skippedReason: `TAR_COMPRESSED_TOO_LARGE (${compressedBytes} bytes)`,
    };
  }

  const files = new Map<string, string>();
  let packageJsonRaw: string | null = null;
  let inflatedBytes = 0;
  let declarationBytes = 0;
  let declarationFileCount = 0;
  let skippedReason: string | undefined;

  const byteLimiter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      inflatedBytes += chunk.byteLength;
      if (inflatedBytes > SANDBOX_LIMITS.maxInflatedBytes) {
        cb(new Error('TAR_DECOMPRESSION_BOMB: inflated limit exceeded'));
        return;
      }
      cb(null, chunk);
    },
  });

  const extract = tar.extract();
  extract.on('entry', (header, stream, next) => {
    if (header.type !== 'file') {
      if (header.type === 'symlink' || header.type === 'link') {
        stream.destroy(new Error(`TAR_UNSUPPORTED_ENTRY_TYPE: ${header.type}`));
        return;
      }
      stream.resume();
      next();
      return;
    }

    let safePath: string;
    try {
      safePath = normalizeSafeEntryPath(header.name);
    } catch (err) {
      stream.destroy(err as Error);
      return;
    }

    if (!safePath || !isAllowedDeclarationOrManifest(safePath)) {
      stream.resume();
      next();
      return;
    }

    if (safePath !== 'package.json') {
      declarationFileCount += 1;
      if (declarationFileCount > SANDBOX_LIMITS.maxDeclarationFiles) {
        skippedReason = `TAR_FILE_COUNT_EXCEEDED (>${SANDBOX_LIMITS.maxDeclarationFiles})`;
        stream.resume();
        next();
        return;
      }
    }

    const entryChunks: Buffer[] = [];
    stream.on('data', (chunk: unknown) => {
      const d = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      if (skippedReason) return;
      if (safePath !== 'package.json') {
        declarationBytes += d.byteLength;
        if (declarationBytes > SANDBOX_LIMITS.maxDeclarationBytes) {
          skippedReason = `TAR_DECLARATION_BYTES_EXCEEDED (>${SANDBOX_LIMITS.maxDeclarationBytes})`;
          return;
        }
      }
      entryChunks.push(d);
    });

    stream.on('end', () => {
      if (!skippedReason) {
        const text = Buffer.concat(entryChunks).toString('utf8');
        if (safePath === 'package.json') {
          packageJsonRaw = text;
        } else {
          files.set(safePath, text);
        }
      }
      next();
    });
  });

  await pipeline(
    async function* () {
      yield compressedBuf;
    },
    zlib.createGunzip(),
    byteLimiter,
    extract,
  );

  return {
    files,
    packageJsonRaw,
    compressedBytes,
    inflatedBytes,
    declarationBytes,
    declarationFileCount,
    skippedReason,
  };
}
