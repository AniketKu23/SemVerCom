import { createRedisClient } from './redis';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const MAX_MEMORY_ENTRIES = 250;

function pruneMemoryCache() {
  if (memoryCache.size <= MAX_MEMORY_ENTRIES) return;
  const firstKey = memoryCache.keys().next().value;
  if (firstKey) memoryCache.delete(firstKey);
}

/** Read-through hot cache backed by Upstash Redis when configured, with an in-memory TTL fallback. */
export async function getOrSetHotCache<T>(
  key: string,
  ttlSec: number,
  loader: () => Promise<T>,
): Promise<{ data: T; cacheHit: boolean }> {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem && mem.expiresAt > now) {
    return { data: mem.value, cacheHit: true };
  }

  const redis = createRedisClient();
  if (redis) {
    try {
      const hit = await redis.get<T>(key);
      if (hit !== null && hit !== undefined) {
        memoryCache.set(key, { value: hit, expiresAt: now + Math.min(ttlSec, 60) * 1000 });
        pruneMemoryCache();
        return { data: hit, cacheHit: true };
      }
    } catch {
      // Non-fatal: fall through to loader
    }
  }

  const fresh = await loader();
  memoryCache.set(key, { value: fresh, expiresAt: now + ttlSec * 1000 });
  pruneMemoryCache();

  if (redis) {
    try {
      await redis.set(key, fresh, { ex: ttlSec });
    } catch {
      // Non-fatal
    }
  }

  return { data: fresh, cacheHit: false };
}

export function clearHotCacheForTest() {
  memoryCache.clear();
}
