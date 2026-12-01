import type { Redis } from '@upstash/redis';
import { createRedisClient } from './redis';

export interface ScanLockResult {
  acquired: boolean;
  existingJobId: string | null;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtSec: number;
}

export interface QueueCoordinator {
  acquireScanLock(dedupKey: string, jobId: string, ttlSec?: number): Promise<ScanLockResult>;
  releaseScanLock(dedupKey: string): Promise<void>;
  acquireRunnerSlot(maxConcurrent?: number): Promise<boolean>;
  releaseRunnerSlot(): Promise<void>;
  getActiveRunnerCount(): Promise<number>;
  checkScanRateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult>;
}

/** Upstash Redis-backed coordinator for distributed dedup, runner semaphore, and rate limiting. */
export class RedisQueueCoordinator implements QueueCoordinator {
  constructor(private readonly redis: Redis) {}

  async acquireScanLock(dedupKey: string, jobId: string, ttlSec = 600): Promise<ScanLockResult> {
    const res = await this.redis.set(dedupKey, jobId, { nx: true, ex: ttlSec });
    if (res === 'OK') {
      return { acquired: true, existingJobId: null };
    }
    const existing = await this.redis.get<string>(dedupKey);
    return { acquired: false, existingJobId: existing ?? null };
  }

  async releaseScanLock(dedupKey: string): Promise<void> {
    await this.redis.del(dedupKey);
  }

  async acquireRunnerSlot(maxConcurrent = 12): Promise<boolean> {
    const key = 'semvercop:runner:active';
    const current = await this.redis.incr(key);
    await this.redis.expire(key, 900);
    if (current > maxConcurrent) {
      await this.redis.decr(key);
      return false;
    }
    return true;
  }

  async releaseRunnerSlot(): Promise<void> {
    const key = 'semvercop:runner:active';
    const next = await this.redis.decr(key);
    if (next < 0) {
      await this.redis.set(key, 0);
    }
  }

  async getActiveRunnerCount(): Promise<number> {
    const val = await this.redis.get<number>('semvercop:runner:active');
    return Math.max(0, Number(val ?? 0));
  }

  async checkScanRateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    const bucket = Math.floor(Date.now() / (windowSec * 1000));
    const redisKey = `rl:${key}:${bucket}`;
    const count = await this.redis.incr(redisKey);
    if (count === 1) {
      await this.redis.expire(redisKey, windowSec + 10);
    }
    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetAtSec: (bucket + 1) * windowSec,
    };
  }
}

/** In-memory atomic coordinator for local dev without Redis and concurrency unit testing. */
export class InMemoryQueueCoordinator implements QueueCoordinator {
  private readonly locks = new Map<string, { jobId: string; expiresAt: number }>();
  private readonly counters = new Map<string, { count: number; expiresAt: number }>();
  private activeRunners = 0;

  async acquireScanLock(dedupKey: string, jobId: string, ttlSec = 600): Promise<ScanLockResult> {
    const now = Date.now();
    const cur = this.locks.get(dedupKey);
    if (cur && cur.expiresAt > now) {
      return { acquired: false, existingJobId: cur.jobId };
    }
    this.locks.set(dedupKey, { jobId, expiresAt: now + ttlSec * 1000 });
    return { acquired: true, existingJobId: null };
  }

  async releaseScanLock(dedupKey: string): Promise<void> {
    this.locks.delete(dedupKey);
  }

  async acquireRunnerSlot(maxConcurrent = 12): Promise<boolean> {
    if (this.activeRunners >= maxConcurrent) return false;
    this.activeRunners += 1;
    return true;
  }

  async releaseRunnerSlot(): Promise<void> {
    this.activeRunners = Math.max(0, this.activeRunners - 1);
  }

  async getActiveRunnerCount(): Promise<number> {
    return this.activeRunners;
  }

  async checkScanRateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    const now = Date.now();
    const bucket = Math.floor(now / (windowSec * 1000));
    const rKey = `${key}:${bucket}`;
    const entry = this.counters.get(rKey);
    const nextCount = entry && entry.expiresAt > now ? entry.count + 1 : 1;
    this.counters.set(rKey, { count: nextCount, expiresAt: (bucket + 1) * windowSec * 1000 });
    return {
      allowed: nextCount <= limit,
      limit,
      remaining: Math.max(0, limit - nextCount),
      resetAtSec: (bucket + 1) * windowSec,
    };
  }
}

let defaultCoordinator: QueueCoordinator | null = null;

export function getQueueCoordinator(): QueueCoordinator {
  if (defaultCoordinator) return defaultCoordinator;
  const redis = createRedisClient();
  defaultCoordinator = redis ? new RedisQueueCoordinator(redis) : new InMemoryQueueCoordinator();
  return defaultCoordinator;
}

export function setQueueCoordinatorForTest(coord: QueueCoordinator | null) {
  defaultCoordinator = coord;
}
