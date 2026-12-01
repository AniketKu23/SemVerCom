import {
  auditLogs,
  countPreservedDiffs,
  lockfileAudits,
  npmPackages,
  packageVersions,
  pruneRetentionTables,
  scanJobs,
  versionPairDiffs,
} from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it } from 'vitest';

describe('Phase 10 Retention Pruning Cron Suite', () => {
  it('prunes >30d anonymous audits, >60d completed jobs, and >90d audit logs without deleting version_pair_diffs', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const now = new Date('2026-06-01T00:00:00Z');
      const d35Ago = new Date(now.getTime() - 35 * 24 * 60 * 60 * 1000);
      const d65Ago = new Date(now.getTime() - 65 * 24 * 60 * 60 * 1000);
      const d95Ago = new Date(now.getTime() - 95 * 24 * 60 * 60 * 1000);

      // Canonical version_pair_diff that MUST remain untouched
      const [pkg] = await db.insert(npmPackages).values({ name: 'zod' }).returning();
      const [v1, v2] = await db
        .insert(packageVersions)
        .values([
          { packageId: pkg!.id, version: '3.23.7', major: 3, minor: 23, patch: 7 },
          { packageId: pkg!.id, version: '3.23.8', major: 3, minor: 23, patch: 8 },
        ])
        .returning();
      await db.insert(versionPairDiffs).values({
        packageId: pkg!.id,
        fromVersionId: v1!.id,
        toVersionId: v2!.id,
        bumpType: 'PATCH',
      });

      // Expired anonymous audit & fresh audit
      await db.insert(lockfileAudits).values([
        {
          source: 'PASTE_PACKAGE_JSON',
          inputHash: 'a'.repeat(64),
          totalDeps: 1,
          expiresAt: d35Ago,
          createdAt: d35Ago,
        },
        {
          source: 'PASTE_PACKAGE_JSON',
          inputHash: 'b'.repeat(64),
          totalDeps: 1,
          expiresAt: new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000),
          createdAt: now,
        },
      ]);

      // Old >60d completed job & recent job
      await db.insert(scanJobs).values([
        {
          packageName: 'zod',
          fromVersion: '3.23.7',
          toVersion: '3.23.8',
          jobType: 'SINGLE_PAIR',
          status: 'COMPLETED',
          dedupKey: 'old',
          callbackNonce: 'n1',
          createdAt: d65Ago,
        },
        {
          packageName: 'zod',
          fromVersion: '3.23.8',
          toVersion: '3.23.9',
          jobType: 'SINGLE_PAIR',
          status: 'COMPLETED',
          dedupKey: 'recent',
          callbackNonce: 'n2',
          createdAt: now,
        },
      ]);

      // Old >90d audit log & recent log
      await db.insert(auditLogs).values([
        { eventType: 'OLD_EVENT', createdAt: d95Ago },
        { eventType: 'RECENT_EVENT', createdAt: now },
      ]);

      const pruned = await pruneRetentionTables(db, now);
      expect(pruned.deletedAuditsCount).toBe(1);
      expect(pruned.deletedJobsCount).toBe(1);
      expect(pruned.deletedLogsCount).toBe(1);

      // Cached version_pair_diffs remain 100% intact
      expect(await countPreservedDiffs(db)).toBe(1);
    } finally {
      await close();
    }
  });
});
