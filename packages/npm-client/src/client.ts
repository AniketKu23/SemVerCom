import { encodeNpmPackagePath, isValidNpmPackageName } from '@semvercop/shared';
import pLimit from 'p-limit';
import { toDefinitelyTypedName } from './types-map.js';

export const ABBREVIATED_ACCEPT = 'application/vnd.npm.install-v1+json';

export interface PackumentVersion {
  version: string;
  deprecated?: string;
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

export interface NpmPackument {
  name: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, PackumentVersion>;
  time?: Record<string, string>;
  repository?: { type?: string; url?: string } | string;
  maintainers?: Array<{ name?: string; email?: string }>;
}

export type PackumentFetchResult =
  | { status: 'NOT_MODIFIED'; etag: string | null }
  | { status: 'NOT_FOUND' }
  | { status: 'OK'; etag: string | null; packument: NpmPackument };

export interface NpmSearchHit {
  name: string;
  version: string;
  description: string;
  date?: string;
}

export interface NpmClientOptions {
  registryOrigin?: string;
  concurrency?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class NpmRegistryClient {
  private readonly origin: string;
  private readonly limit: ReturnType<typeof pLimit>;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(opts: NpmClientOptions = {}) {
    this.origin = (opts.registryOrigin ?? 'https://registry.npmjs.org').replace(/\/$/, '');
    this.limit = pLimit(opts.concurrency ?? 4);
    this.maxRetries = opts.maxRetries ?? 3;
    this.baseDelayMs = opts.baseDelayMs ?? 250;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.sleepFn = opts.sleepFn ?? defaultSleep;
  }

  private async requestWithRetry(url: string, headers: Record<string, string>): Promise<Response> {
    return this.limit(async () => {
      let attempt = 0;
      while (true) {
        const res = await this.fetchFn(url, {
          headers: {
            'User-Agent': 'SemVerCop/0.1 (+https://github.com/semvercop)',
            ...headers,
          },
          signal: AbortSignal.timeout(20_000),
        });

        const shouldRetry = res.status === 429 || (res.status >= 500 && res.status < 600);
        if (!shouldRetry || attempt >= this.maxRetries) {
          return res;
        }

        const retryAfterRaw = res.headers.get('retry-after');
        const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
        const backoffMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? retryAfterSec * 1000
            : this.baseDelayMs * Math.pow(2, attempt);
        attempt += 1;
        await this.sleepFn(backoffMs);
      }
    });
  }

  /** Fetch abbreviated or full packument with ETag conditional caching. */
  async fetchPackument(
    pkgName: string,
    options: { abbreviated?: boolean; etag?: string | null } = {},
  ): Promise<PackumentFetchResult> {
    if (!isValidNpmPackageName(pkgName)) {
      throw new Error(`INVALID_PACKAGE_NAME: ${pkgName}`);
    }
    const { abbreviated = true, etag = null } = options;
    const headers: Record<string, string> = {};
    if (abbreviated) headers['Accept'] = ABBREVIATED_ACCEPT;
    if (etag) headers['If-None-Match'] = etag;

    const url = `${this.origin}/${encodeNpmPackagePath(pkgName)}`;
    const res = await this.requestWithRetry(url, headers);

    if (res.status === 304) {
      return { status: 'NOT_MODIFIED', etag: res.headers.get('etag') ?? etag };
    }
    if (res.status === 404) {
      return { status: 'NOT_FOUND' };
    }
    if (!res.ok) {
      throw new Error(`NPM_REGISTRY_ERROR: HTTP ${res.status} for ${pkgName}`);
    }

    const packument = (await res.json()) as NpmPackument;
    return {
      status: 'OK',
      etag: res.headers.get('etag'),
      packument,
    };
  }

  /** Look up sibling @types/* package if a JS package ships no declarations. */
  async lookupSiblingTypes(pkgName: string): Promise<{
    typesPackageName: string;
    latestVersion: string;
  } | null> {
    const dtName = toDefinitelyTypedName(pkgName);
    if (!dtName) return null;
    const res = await this.fetchPackument(dtName, { abbreviated: true });
    if (res.status !== 'OK') return null;
    const latest = res.packument['dist-tags']?.latest;
    if (!latest) return null;
    return { typesPackageName: dtName, latestVersion: latest };
  }

  /** Search public npm packages via /-/v1/search. */
  async searchPackages(query: string, limit = 15): Promise<NpmSearchHit[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const clamped = Math.max(1, Math.min(limit, 50));
    const url = `${this.origin}/-/v1/search?text=${encodeURIComponent(trimmed)}&size=${clamped}`;
    const res = await this.requestWithRetry(url, {});
    if (!res.ok) {
      throw new Error(`NPM_SEARCH_ERROR: HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      objects?: Array<{
        package?: { name?: string; version?: string; description?: string; date?: string };
      }>;
    };
    return (payload.objects ?? [])
      .map((item) => item.package)
      .filter((p): p is NonNullable<typeof p> & { name: string; version: string } =>
        Boolean(p?.name && p?.version),
      )
      .map((p) => ({
        name: p.name,
        version: p.version,
        description: p.description ?? '',
        date: p.date,
      }));
  }
}
