import { describe, expect, it, vi } from 'vitest';

vi.mock('@semvercop/db', () => ({
  createDb: vi.fn(() => ({})),
  pingDb: vi.fn(async () => true),
}));

vi.mock('@/lib/redis', () => ({
  createRedisClient: vi.fn(() => ({})),
  pingRedis: vi.fn(async () => true),
}));

import { GET } from '../app/api/health/route';

describe('GET /api/health', () => {
  it('returns 200 OK with database and redis ping status', async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    const res = await GET();
    const json = (await res.json()) as {
      ok: boolean;
      checks: { database: string; redis: string };
    };
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.checks.database).toBe('ok');
    expect(json.checks.redis).toBe('ok');
  });
});
