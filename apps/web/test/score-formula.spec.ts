import {
  diffFindings,
  npmPackages,
  packageVersions,
  users,
  versionPairDiffs,
} from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it } from 'vitest';
import {
  computeReliabilityScorePure,
  recomputePackageScore,
} from '../modules/scores/service';

describe('Phase 9 Reliability Score Math & Exclusions Suite', () => {
  it('computes exact 2-decimal score and enforces <5 strict, 0.x.y, and @types/* exclusions', () => {
    // 1. @types/* excluded
    expect(
      computeReliabilityScorePure(true, [
        { fromIsZeroMajor: false, bumpType: 'PATCH', activeTypeBreak: true, activeManifestBreak: false, activeRuntimeShift: false },
      ]),
    ).toMatchObject({ qualificationStatus: 'DEFINITELY_TYPED', reliabilityScore: null });

    // 2. Pre-1.0 0.x.y only excluded
    expect(
      computeReliabilityScorePure(false, [
        { fromIsZeroMajor: true, bumpType: 'MINOR', activeTypeBreak: true, activeManifestBreak: true, activeRuntimeShift: true },
      ]),
    ).toMatchObject({ qualificationStatus: 'PRE_1_0_ONLY', reliabilityScore: null });

    // 3. < 5 strict transitions -> INSUFFICIENT_HISTORY
    expect(
      computeReliabilityScorePure(false, [
        { fromIsZeroMajor: false, bumpType: 'PATCH', activeTypeBreak: false, activeManifestBreak: false, activeRuntimeShift: false },
        { fromIsZeroMajor: false, bumpType: 'MINOR', activeTypeBreak: false, activeManifestBreak: false, activeRuntimeShift: false },
        { fromIsZeroMajor: false, bumpType: 'MAJOR', activeTypeBreak: true, activeManifestBreak: false, activeRuntimeShift: false },
      ]),
    ).toMatchObject({
      strictTransitionsCount: 2,
      qualificationStatus: 'INSUFFICIENT_HISTORY',
      reliabilityScore: null,
    });

    // 4. Exact math: 8 clean / 10 strict (2 typeBreaks -> -8), ignores MAJOR & 0.x.y
    // 100 * (8/10) - min(25, 2*4) = 80 - 8 = 72.00
    const transitions = [
      ...Array.from({ length: 8 }, () => ({
        fromIsZeroMajor: false,
        bumpType: 'PATCH' as const,
        activeTypeBreak: false,
        activeManifestBreak: false,
        activeRuntimeShift: false,
      })),
      { fromIsZeroMajor: false, bumpType: 'MINOR' as const, activeTypeBreak: true, activeManifestBreak: false, activeRuntimeShift: false },
      { fromIsZeroMajor: false, bumpType: 'PATCH' as const, activeTypeBreak: true, activeManifestBreak: false, activeRuntimeShift: false },
      { fromIsZeroMajor: false, bumpType: 'MAJOR' as const, activeTypeBreak: true, activeManifestBreak: true, activeRuntimeShift: true },
      { fromIsZeroMajor: true, bumpType: 'MINOR' as const, activeTypeBreak: true, activeManifestBreak: false, activeRuntimeShift: false },
    ];
    expect(computeReliabilityScorePure(false, transitions)).toMatchObject({
      strictTransitionsCount: 10,
      cleanTransitionsCount: 8,
      typeBreakTransitions: 2,
      reliabilityScore: '72.00',
      qualificationStatus: 'QUALIFIED',
    });
  });

  it('recomputes compatibility score from DB rows excluding suppressed findings', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const [pkg] = await db.insert(npmPackages).values({ name: 'score-lib' }).returning();
      const versions = await db
        .insert(packageVersions)
        .values([
          { packageId: pkg!.id, version: '1.0.0', major: 1, minor: 0, patch: 0 },
          { packageId: pkg!.id, version: '1.0.1', major: 1, minor: 0, patch: 1 },
          { packageId: pkg!.id, version: '1.0.2', major: 1, minor: 0, patch: 2 },
          { packageId: pkg!.id, version: '1.0.3', major: 1, minor: 0, patch: 3 },
          { packageId: pkg!.id, version: '1.0.4', major: 1, minor: 0, patch: 4 },
          { packageId: pkg!.id, version: '1.0.5', major: 1, minor: 0, patch: 5 },
        ])
        .returning();

      for (let i = 0; i < 5; i++) {
        const isBreaking = i === 0;
        const [diff] = await db
          .insert(versionPairDiffs)
          .values({
            packageId: pkg!.id,
            fromVersionId: versions[i]!.id,
            toVersionId: versions[i + 1]!.id,
            bumpType: 'PATCH',
            hasTypeBreak: isBreaking,
            semverViolation: isBreaking,
            breakingCount: isBreaking ? 1 : 0,
          })
          .returning();
        if (isBreaking) {
          await db.insert(diffFindings).values({
            diffId: diff!.id,
            entrypoint: '.',
            symbolName: 'fn',
            symbolKind: 'function',
            ruleCode: 'TYPE_INCOMPATIBLE',
            category: 'TYPE_BREAK',
            severity: 'HIGH',
            confidence: 'HIGH',
            requiredBump: 'MAJOR',
            explanation: 'Breaking change',
            suppressedByDispute: false,
          });
        }
      }

      const initial = await recomputePackageScore(db, pkg!.id);
      // 4/5 clean = 80 - 4 = 76.00
      expect(initial?.reliabilityScore).toBe('76.00');

      // Mark user & suppress finding -> score jumps to 100.00
      await db.insert(users).values({ githubId: 'adm', username: 'adm', role: 'admin' });
      await db.update(diffFindings).set({ suppressedByDispute: true });
      const updated = await recomputePackageScore(db, pkg!.id);
      expect(updated?.reliabilityScore).toBe('100.00');
    } finally {
      await close();
    }
  });
});
