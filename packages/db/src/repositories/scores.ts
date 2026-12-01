import { and, desc, eq, inArray } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  compatibilityScores,
  diffFindings,
  findingDisputes,
  leaderboardSnapshots,
  maintainerClaims,
  npmPackages,
  packageVersions,
  versionPairDiffs,
} from '../schema/index.js';

export async function loadPackageScoringInputs(db: SemVerCopDb, packageId: string) {
  const [pkg] = await db
    .select()
    .from(npmPackages)
    .where(eq(npmPackages.id, packageId))
    .limit(1);
  if (!pkg) return null;

  const [versions, diffs] = await Promise.all([
    db.select().from(packageVersions).where(eq(packageVersions.packageId, packageId)),
    db.select().from(versionPairDiffs).where(eq(versionPairDiffs.packageId, packageId)),
  ]);

  const diffIds = diffs.map((d) => d.id);
  const allFindings = diffIds.length
    ? await db
        .select()
        .from(diffFindings)
        .where(inArray(diffFindings.diffId, diffIds))
    : [];

  return {
    pkg,
    versions,
    diffs,
    allFindings,
    activeFindings: allFindings.filter((f) => !f.suppressedByDispute),
  };
}

export async function upsertCompatibilityScore(
  db: SemVerCopDb,
  input: {
    packageId: string;
    strictTransitionsCount: number;
    cleanTransitionsCount: number;
    typeBreakTransitions: number;
    manifestBreakTransitions: number;
    runtimeShiftTransitions: number;
    reliabilityScore: string | null;
    qualificationStatus:
      | 'QUALIFIED'
      | 'INSUFFICIENT_HISTORY'
      | 'PRE_1_0_ONLY'
      | 'DEFINITELY_TYPED';
  },
) {
  await db
    .insert(compatibilityScores)
    .values({
      packageId: input.packageId,
      strictTransitionsCount: input.strictTransitionsCount,
      cleanTransitionsCount: input.cleanTransitionsCount,
      typeBreakTransitions: input.typeBreakTransitions,
      manifestBreakTransitions: input.manifestBreakTransitions,
      runtimeShiftTransitions: input.runtimeShiftTransitions,
      reliabilityScore: input.reliabilityScore,
      qualificationStatus: input.qualificationStatus,
      computedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: compatibilityScores.packageId,
      set: {
        strictTransitionsCount: input.strictTransitionsCount,
        cleanTransitionsCount: input.cleanTransitionsCount,
        typeBreakTransitions: input.typeBreakTransitions,
        manifestBreakTransitions: input.manifestBreakTransitions,
        runtimeShiftTransitions: input.runtimeShiftTransitions,
        reliabilityScore: input.reliabilityScore,
        qualificationStatus: input.qualificationStatus,
        computedAt: new Date(),
      },
    });
}

export async function listScoredPackagesForLeaderboard(db: SemVerCopDb) {
  return db
    .select({
      packageId: npmPackages.id,
      packageName: npmPackages.name,
      category: npmPackages.category,
      latestTag: npmPackages.latestTag,
      isDefinitelyTyped: npmPackages.isDefinitelyTyped,
      strictTransitionsCount: compatibilityScores.strictTransitionsCount,
      cleanTransitionsCount: compatibilityScores.cleanTransitionsCount,
      typeBreakTransitions: compatibilityScores.typeBreakTransitions,
      manifestBreakTransitions: compatibilityScores.manifestBreakTransitions,
      runtimeShiftTransitions: compatibilityScores.runtimeShiftTransitions,
      reliabilityScore: compatibilityScores.reliabilityScore,
      qualificationStatus: compatibilityScores.qualificationStatus,
      computedAt: compatibilityScores.computedAt,
    })
    .from(compatibilityScores)
    .innerJoin(npmPackages, eq(compatibilityScores.packageId, npmPackages.id))
    .orderBy(desc(compatibilityScores.reliabilityScore), npmPackages.name);
}

export async function getScoreForBadgeByPackageName(db: SemVerCopDb, pkgName: string) {
  const [row] = await db
    .select({
      packageName: npmPackages.name,
      isDefinitelyTyped: npmPackages.isDefinitelyTyped,
      reliabilityScore: compatibilityScores.reliabilityScore,
      qualificationStatus: compatibilityScores.qualificationStatus,
    })
    .from(npmPackages)
    .leftJoin(compatibilityScores, eq(compatibilityScores.packageId, npmPackages.id))
    .where(eq(npmPackages.name, pkgName))
    .limit(1);
  return row ?? null;
}

export async function upsertLeaderboardSnapshots(
  db: SemVerCopDb,
  window: '6M' | '12M' | 'ALL',
  entries: Array<{
    packageId: string;
    category: string | null;
    rank: number;
    reliabilityScore: string;
    cleanRate: string;
    analyzedCount: number;
  }>,
) {
  await db.delete(leaderboardSnapshots).where(eq(leaderboardSnapshots.window, window));
  if (!entries.length) return;
  await db.insert(leaderboardSnapshots).values(
    entries.map((e) => ({
      packageId: e.packageId,
      window,
      category: e.category,
      rank: e.rank,
      reliabilityScore: e.reliabilityScore,
      cleanRate: e.cleanRate,
      analyzedCount: e.analyzedCount,
    })),
  );
}

export async function createOrUpdateMaintainerClaim(
  db: SemVerCopDb,
  input: {
    packageId: string;
    userId: string;
    proofMethod: 'GITHUB_REPO_ADMIN' | 'NPM_PROVENANCE' | 'ADMIN_MANUAL';
    proofRef: string;
    status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  },
) {
  const [row] = await db
    .insert(maintainerClaims)
    .values({
      packageId: input.packageId,
      userId: input.userId,
      proofMethod: input.proofMethod,
      proofRef: input.proofRef,
      status: input.status,
      verifiedAt: input.status === 'VERIFIED' ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: [maintainerClaims.packageId, maintainerClaims.userId],
      set: {
        proofMethod: input.proofMethod,
        proofRef: input.proofRef,
        status: input.status,
        verifiedAt: input.status === 'VERIFIED' ? new Date() : null,
      },
    })
    .returning();
  return row;
}

export async function listClaimsForUser(db: SemVerCopDb, userId: string) {
  return db
    .select({
      id: maintainerClaims.id,
      packageId: maintainerClaims.packageId,
      packageName: npmPackages.name,
      proofMethod: maintainerClaims.proofMethod,
      proofRef: maintainerClaims.proofRef,
      status: maintainerClaims.status,
      verifiedAt: maintainerClaims.verifiedAt,
    })
    .from(maintainerClaims)
    .innerJoin(npmPackages, eq(maintainerClaims.packageId, npmPackages.id))
    .where(eq(maintainerClaims.userId, userId))
    .orderBy(desc(maintainerClaims.createdAt));
}

export async function findVerifiedClaimForUserAndFinding(
  db: SemVerCopDb,
  userId: string,
  findingId: string,
) {
  const [finding] = await db
    .select({
      findingId: diffFindings.id,
      diffId: diffFindings.diffId,
      packageId: versionPairDiffs.packageId,
      packageName: npmPackages.name,
    })
    .from(diffFindings)
    .innerJoin(versionPairDiffs, eq(diffFindings.diffId, versionPairDiffs.id))
    .innerJoin(npmPackages, eq(versionPairDiffs.packageId, npmPackages.id))
    .where(eq(diffFindings.id, findingId))
    .limit(1);
  if (!finding) return { status: 'FINDING_NOT_FOUND' as const };

  const [claim] = await db
    .select()
    .from(maintainerClaims)
    .where(
      and(
        eq(maintainerClaims.packageId, finding.packageId),
        eq(maintainerClaims.userId, userId),
        eq(maintainerClaims.status, 'VERIFIED'),
      ),
    )
    .limit(1);
  if (!claim) return { status: 'NOT_VERIFIED_MAINTAINER' as const };

  const [existingOpen] = await db
    .select()
    .from(findingDisputes)
    .where(
      and(
        eq(findingDisputes.findingId, findingId),
        inArray(findingDisputes.status, ['OPEN', 'UNDER_REVIEW']),
      ),
    )
    .limit(1);
  if (existingOpen) return { status: 'DUPLICATE_OPEN_DISPUTE' as const };

  return { status: 'OK' as const, finding, claim };
}

export async function insertFindingDispute(
  db: SemVerCopDb,
  input: {
    findingId: string;
    claimId: string;
    disputeType:
      | 'FALSE_POSITIVE_GENERIC'
      | 'INTENTIONAL_BUGFIX'
      | 'INTERNAL_API_ONLY'
      | 'CONTEXT_NOTE';
    rationale: string;
    reproUrl?: string | null;
  },
) {
  const [dispute] = await db
    .insert(findingDisputes)
    .values({
      findingId: input.findingId,
      claimId: input.claimId,
      disputeType: input.disputeType,
      rationale: input.rationale,
      reproUrl: input.reproUrl ?? null,
      status: 'OPEN',
    })
    .returning();
  return dispute;
}

export async function listDisputesForUser(db: SemVerCopDb, userId: string) {
  return db
    .select({
      id: findingDisputes.id,
      findingId: findingDisputes.findingId,
      packageName: npmPackages.name,
      ruleCode: diffFindings.ruleCode,
      symbolName: diffFindings.symbolName,
      disputeType: findingDisputes.disputeType,
      status: findingDisputes.status,
      rationale: findingDisputes.rationale,
      resolutionNote: findingDisputes.resolutionNote,
      createdAt: findingDisputes.createdAt,
    })
    .from(findingDisputes)
    .innerJoin(maintainerClaims, eq(findingDisputes.claimId, maintainerClaims.id))
    .innerJoin(diffFindings, eq(findingDisputes.findingId, diffFindings.id))
    .innerJoin(npmPackages, eq(maintainerClaims.packageId, npmPackages.id))
    .where(eq(maintainerClaims.userId, userId))
    .orderBy(desc(findingDisputes.createdAt));
}

export async function resolveDisputeTx(
  db: SemVerCopDb,
  input: {
    disputeId: string;
    reviewerId: string;
    decision: 'ACCEPTED_FALSE_POSITIVE' | 'UPHELD';
    resolutionNote?: string | null;
  },
) {
  return db.transaction(async (tx) => {
    const [dispute] = await tx
      .select()
      .from(findingDisputes)
      .where(eq(findingDisputes.id, input.disputeId))
      .limit(1);
    if (!dispute) return null;

    const [updated] = await tx
      .update(findingDisputes)
      .set({
        status: input.decision,
        reviewerId: input.reviewerId,
        resolutionNote: input.resolutionNote ?? null,
        resolvedAt: new Date(),
      })
      .where(eq(findingDisputes.id, input.disputeId))
      .returning();

    const [finding] = await tx
      .select({
        id: diffFindings.id,
        diffId: diffFindings.diffId,
      })
      .from(diffFindings)
      .where(eq(diffFindings.id, dispute.findingId))
      .limit(1);

    if (input.decision === 'ACCEPTED_FALSE_POSITIVE' && finding) {
      await tx
        .update(diffFindings)
        .set({ suppressedByDispute: true })
        .where(eq(diffFindings.id, finding.id));
    }

    const [diff] = finding
      ? await tx
          .select({ packageId: versionPairDiffs.packageId })
          .from(versionPairDiffs)
          .where(eq(versionPairDiffs.id, finding.diffId))
          .limit(1)
      : [];

    const [pkg] = diff
      ? await tx
          .select({ id: npmPackages.id, name: npmPackages.name })
          .from(npmPackages)
          .where(eq(npmPackages.id, diff.packageId))
          .limit(1)
      : [];

    return {
      dispute: updated!,
      packageId: pkg?.id ?? null,
      packageName: pkg?.name ?? null,
    };
  });
}

export async function findNpmPackageByName(db: SemVerCopDb, name: string) {
  const [pkg] = await db.select().from(npmPackages).where(eq(npmPackages.name, name)).limit(1);
  return pkg ?? null;
}

export async function createNpmPackageRecord(
  db: SemVerCopDb,
  input: { name: string; repositoryUrl: string | null },
) {
  const [inserted] = await db
    .insert(npmPackages)
    .values({
      name: input.name,
      repositoryUrl: input.repositoryUrl,
      isDefinitelyTyped: input.name.startsWith('@types/'),
    })
    .returning();
  return inserted!;
}
