import { getScoreForBadgeByPackageName, type SemVerCopDb } from '@semvercop/db';
import { getDb } from '../../lib/db';
import { createRedisClient } from '../../lib/redis';
import { getShowcasePackage } from '../explorer/showcase';

export interface BadgeCacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, svg: string, ttlSec: number): Promise<void>;
  del(key: string): Promise<void>;
}

const gBadge = globalThis as typeof globalThis & {
  __semvercopBadgeCache?: Map<string, { svg: string; expiresAt: number }>;
};

const memBadgeMap =
  gBadge.__semvercopBadgeCache ??
  (gBadge.__semvercopBadgeCache = new Map<string, { svg: string; expiresAt: number }>());

export class InMemoryBadgeCacheStore implements BadgeCacheStore {
  async get(key: string): Promise<string | null> {
    const hit = memBadgeMap.get(key);
    if (!hit) return null;
    if (hit.expiresAt < Date.now()) {
      memBadgeMap.delete(key);
      return null;
    }
    return hit.svg;
  }

  async set(key: string, svg: string, ttlSec: number): Promise<void> {
    memBadgeMap.set(key, { svg, expiresAt: Date.now() + ttlSec * 1000 });
  }

  async del(key: string): Promise<void> {
    memBadgeMap.delete(key);
  }
}

class RedisBadgeCacheStore implements BadgeCacheStore {
  private readonly fallback = new InMemoryBadgeCacheStore();

  async get(key: string): Promise<string | null> {
    const redis = createRedisClient();
    if (!redis) return this.fallback.get(key);
    try {
      const hit = await redis.get<string>(key);
      return typeof hit === 'string' ? hit : null;
    } catch {
      return this.fallback.get(key);
    }
  }

  async set(key: string, svg: string, ttlSec: number): Promise<void> {
    await this.fallback.set(key, svg, ttlSec);
    const redis = createRedisClient();
    if (!redis) return;
    try {
      await redis.set(key, svg, { ex: ttlSec });
    } catch {
      // Non-fatal
    }
  }

  async del(key: string): Promise<void> {
    await this.fallback.del(key);
    const redis = createRedisClient();
    if (!redis) return;
    try {
      await redis.del(key);
    } catch {
      // Non-fatal
    }
  }
}

let defaultBadgeCache: BadgeCacheStore = new RedisBadgeCacheStore();

export function setBadgeCacheForTest(store: BadgeCacheStore) {
  defaultBadgeCache = store;
}

export function badgeRedisKey(pkgName: string): string {
  return `semvercop:badge:v1:${pkgName}`;
}

export function escapeXml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderCompatibilityBadgeSvg(input: {
  pkgName: string;
  labelText: string;
  valueText: string;
  colorHex: string;
}): string {
  const leftText = escapeXml(input.labelText);
  const rightText = escapeXml(input.valueText);
  const titleText = escapeXml(`${input.pkgName}: ${input.valueText}`);
  const leftWidth = Math.max(76, leftText.length * 7 + 16);
  const rightWidth = Math.max(66, rightText.length * 7 + 16);
  const totalWidth = leftWidth + rightWidth;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${titleText}">
  <title>${titleText}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${leftWidth}" height="20" fill="#1e293b"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${escapeXml(input.colorHex)}"/>
    <rect width="${totalWidth}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${Math.round(leftWidth / 2)}" y="14">${leftText}</text>
    <text x="${Math.round(leftWidth + rightWidth / 2)}" y="14">${rightText}</text>
  </g>
</svg>`;
}

export async function getBadgeSvgCached(
  pkgName: string,
  options?: { db?: SemVerCopDb | null; cache?: BadgeCacheStore },
): Promise<{ svg: string; cacheHit: boolean }> {
  const cache = options?.cache ?? defaultBadgeCache;
  const key = badgeRedisKey(pkgName);
  const cached = await cache.get(key);
  if (cached) {
    return { svg: cached, cacheHit: true };
  }

  let valueText = 'unanalyzed';
  let colorHex = '#64748b';

  const db = options?.db !== undefined ? options.db : process.env.DATABASE_URL ? getDb() : null;
  let dbScore: {
    packageName: string;
    isDefinitelyTyped: boolean;
    reliabilityScore: string | null;
    qualificationStatus: string | null;
  } | null = null;

  if (db) {
    try {
      dbScore = await getScoreForBadgeByPackageName(db, pkgName);
    } catch {
      dbScore = null;
    }
  }

  const showcase = !dbScore ? getShowcasePackage(pkgName) : null;
  const status = dbScore?.qualificationStatus ?? showcase?.score?.qualificationStatus ?? null;
  const score = dbScore?.reliabilityScore ?? showcase?.score?.reliabilityScore ?? null;

  if (status === 'DEFINITELY_TYPED' || status === 'EXCLUDED_DEFINITELY_TYPED') {
    valueText = '@types advisory';
    colorHex = '#64748b';
  } else if (status === 'PRE_1_0_ONLY' || status === 'EXCLUDED_PRE_1_0') {
    valueText = '0.x.y pre-1.0';
    colorHex = '#d97706';
  } else if (status === 'QUALIFIED' && score !== null) {
    const num = Number(score);
    valueText = `${num.toFixed(1)}%`;
    colorHex = num >= 90 ? '#10b981' : num >= 75 ? '#d97706' : '#ef4444';
  }

  const svg = renderCompatibilityBadgeSvg({
    pkgName,
    labelText: 'SemVerCop',
    valueText,
    colorHex,
  });

  await cache.set(key, svg, 3600);
  return { svg, cacheHit: false };
}

export async function invalidatePackageBadgeCache(
  pkgName: string,
  cache?: BadgeCacheStore,
): Promise<void> {
  await (cache ?? defaultBadgeCache).del(badgeRedisKey(pkgName));
}
