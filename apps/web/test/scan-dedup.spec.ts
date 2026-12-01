import { scanJobs } from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it, vi } from 'vitest';
import { InMemoryQueueCoordinator } from '../lib/queue-coordinator';
import { enqueueScan } from '../modules/scans/service';

describe('Scan queue deduplication & rate limiting', () => {
  it('coalesces 50 concurrent scan requests for identical (pkg, from, to) into 1 DB job & 1 dispatch', async () => {
    const { db, close } = await createInMemoryTestDb();
    const coordinator = new InMemoryQueueCoordinator();
    const dispatchMock = vi.fn(async () => {});

    const requests = Array.from({ length: 50 }, (_, idx) =>
      enqueueScan(
        { db, coordinator, dispatch: dispatchMock, scanLimitPerHour: 5 },
        {
          packageName: 'zod',
          fromVersion: '4.6.6',
          toVersion: '4.6.7',
          clientIp: `203.0.113.${idx + 1}`,
          skipVersionLookup: true,
        },
      ),
    );

    const results = await Promise.all(requests);
    const enqueued = results.filter((r) => r.kind === 'ENQUEUED');
    expect(enqueued).toHaveLength(50);

    const uniqueJobIds = new Set(enqueued.map((r) => (r.kind === 'ENQUEUED' ? r.jobId : '')));
    expect(uniqueJobIds.size).toBe(1);
    expect(enqueued.filter((r) => r.kind === 'ENQUEUED' && !r.deduplicated)).toHaveLength(1);
    expect(enqueued.filter((r) => r.kind === 'ENQUEUED' && r.deduplicated)).toHaveLength(49);
    expect(dispatchMock).toHaveBeenCalledTimes(1);

    const dbRows = await db.select().from(scanJobs);
    expect(dbRows).toHaveLength(1);
    await close();
  });

  it('enforces per-IP hourly scan rate limit', async () => {
    const { db, close } = await createInMemoryTestDb();
    const coordinator = new InMemoryQueueCoordinator();
    const dispatchMock = vi.fn(async () => {});

    for (let i = 0; i < 5; i += 1) {
      const ok = await enqueueScan(
        { db, coordinator, dispatch: dispatchMock, scanLimitPerHour: 5 },
        {
          packageName: `pkg-${i}`,
          fromVersion: '1.0.0',
          toVersion: '1.0.1',
          clientIp: '198.51.100.10',
          skipVersionLookup: true,
        },
      );
      expect(ok.kind).toBe('ENQUEUED');
    }

    const blocked = await enqueueScan(
      { db, coordinator, dispatch: dispatchMock, scanLimitPerHour: 5 },
      {
        packageName: 'pkg-6',
        fromVersion: '1.0.0',
        toVersion: '1.0.1',
        clientIp: '198.51.100.10',
        skipVersionLookup: true,
      },
    );
    expect(blocked.kind).toBe('RATE_LIMITED');
    await close();
  });
});
