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
  maxRedirects: 3,
} as const;

export interface TarballDistMeta {
  tarball: string;
  shasum?: string;
  integrity?: string;
}

export interface VirtualExtractionResult {
  files: Map<string, string>;
  packageJsonRaw: string | null;
  compressedBytes: number;
  inflatedBytes: number;
  declarationBytes: number;
  declarationFileCount: number;
  discardedNonDeclarationCount: number;
  skippedReason?: string;
}

/** Validate tarball URL against strict HTTPS allowlisted registry hosts. */
export function assertAllowedTarballUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`TAR_UNTRUSTED_HOST: invalid URL "${rawUrl}"`);
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_TARBALL_HOSTS.has(parsed.hostname)) {
    throw new Error(`TAR_UNTRUSTED_HOST: ${parsed.origin}`);
  }
  return parsed;
}

/** Normalize entry path, blocking traversal attacks and stripping top-level tarball wrapper folder. */
export function normalizeSafeEntryPath(rawName: string): string {
  if (rawName.includes('\0') || rawName.includes('\\')) {
    throw new Error(`TAR_PATH_TRAVERSAL: illegal character in "${rawName}"`);
  }
  const cleanRaw = rawName.replace(/^\.\//, '');
  if (cleanRaw.startsWith('/')) {
    throw new Error(`TAR_PATH_TRAVERSAL: absolute path "${rawName}"`);
  }
  const segments = cleanRaw.split('/');
  for (const seg of segments) {
    if (seg === '..') {
      throw new Error(`TAR_PATH_TRAVERSAL: parent segment in "${rawName}"`);
    }
  }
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

/** Verify SRI integrity (sha512) or fallback SHA-1 shasum against downloaded tarball bytes. */
export function verifyTarballIntegrity(
  buffer: Buffer,
  integrity?: string,
  shasum?: string,
): void {
  if (integrity) {
    const dashIdx = integrity.indexOf('-');
    const algo = dashIdx > 0 ? integrity.slice(0, dashIdx) : '';
    const expected = dashIdx > 0 ? integrity.slice(dashIdx + 1) : '';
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

/** Extract package.json and .d.ts declarations strictly in memory from a verified .tgz buffer. */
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
      discardedNonDeclarationCount: 0,
      skippedReason: `TAR_COMPRESSED_TOO_LARGE (${compressedBytes} bytes)`,
    };
  }

  const files = new Map<string, string>();
  let packageJsonRaw: string | null = null;
  let inflatedBytes = 0;
  let declarationBytes = 0;
  let declarationFileCount = 0;
  let discardedNonDeclarationCount = 0;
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
      if (header.type !== 'directory') {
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
      discardedNonDeclarationCount += 1;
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
    discardedNonDeclarationCount,
    skippedReason,
  };
}

/** Download an npm tarball safely (SSRF-checked, redirect-checked, integrity-verified) and extract in memory. */
export async function fetchAndExtractTarball(
  dist: TarballDistMeta,
  fetchFn: typeof fetch = fetch,
): Promise<VirtualExtractionResult> {
  let currentUrl = assertAllowedTarballUrl(dist.tarball).toString();
  let res: Response | null = null;

  for (let hop = 0; hop <= SANDBOX_LIMITS.maxRedirects; hop += 1) {
    res = await fetchFn(currentUrl, {
      redirect: 'manual',
      headers: { 'User-Agent': 'SemVerCop/0.1 (+https://github.com/semvercop)' },
      signal: AbortSignal.timeout(SANDBOX_LIMITS.requestTimeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('TAR_REDIRECT_MISSING_LOCATION');
      const resolved = new URL(loc, currentUrl).toString();
      currentUrl = assertAllowedTarballUrl(resolved).toString();
      continue;
    }
    break;
  }

  if (!res || (res.status >= 300 && res.status < 400)) {
    throw new Error('TAR_TOO_MANY_REDIRECTS');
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
      discardedNonDeclarationCount: 0,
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
        discardedNonDeclarationCount: 0,
        skippedReason: `TAR_COMPRESSED_TOO_LARGE (${compressedBytes} bytes)`,
      };
    }
    chunks.push(Buffer.from(chunk));
  }

  const compressedBuf = Buffer.concat(chunks);
  verifyTarballIntegrity(compressedBuf, dist.integrity, dist.shasum);
  return extractTarballBuffer(compressedBuf);
}
