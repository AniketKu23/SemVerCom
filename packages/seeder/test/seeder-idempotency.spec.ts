import { npmPackages, packageVersions, versionPairDiffs } from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it } from 'vitest';
import { FLAGSHIP_PACKAGES, seedFlagshipDataset } from '../src/index.js';

describe('Phase 10 Flagship Seeder Idempotency & Storage Budget Gate', () => {
  it('catalogs >=75 flagship TS packages and seeds idempotently with 0 duplicates under <250 MB footprint', async () => {
    expect(FLAGSHIP_PACKAGES.length).toBeGreaterThanOrEqual(75);

    const { db, close } = await createInMemoryTestDb();
    try {
      const first = await seedFlagshipDataset(db);
      expect(first.seededPackages).toBe(FLAGSHIP_PACKAGES.length);

      const pkgsAfterFirst = await db.select().from(npmPackages);
      const versAfterFirst = await db.select().from(packageVersions);
      const diffsAfterFirst = await db.select().from(versionPairDiffs);

      // Run a second time -> strictly idempotent (zero duplicates)
      const second = await seedFlagshipDataset(db);
      expect(second.seededPackages).toBe(FLAGSHIP_PACKAGES.length);

      const pkgsAfterSecond = await db.select().from(npmPackages);
      const versAfterSecond = await db.select().from(packageVersions);
      const diffsAfterSecond = await db.select().from(versionPairDiffs);

      expect(pkgsAfterSecond.length).toBe(pkgsAfterFirst.length);
      expect(versAfterSecond.length).toBe(versAfterFirst.length);
      expect(diffsAfterSecond.length).toBe(diffsAfterFirst.length);

      // Confirm compact JSON + gzip snapshot size stays well below 250 MB ceiling
      const estimatedBytes =
        Buffer.byteLength(JSON.stringify(pkgsAfterSecond)) +
        Buffer.byteLength(JSON.stringify(versAfterSecond)) +
        Buffer.byteLength(JSON.stringify(diffsAfterSecond));
      expect(estimatedBytes).toBeLessThan(250 * 1024 * 1024);
    } finally {
      await close();
    }
  }, 30_000);
});
