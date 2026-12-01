import { and, desc, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  abuseBlocklist,
  auditLogs,
  diffFindings,
  findingDisputes,
  lockfileAudits,
  maintainerClaims,
  npmPackages,
  scanJobs,
  versionPairDiffs,
} from '../schema/index.js';

export async function recordAuditLog(
  db: SemVerCopDb,
  input: {
    actorUserId?: string | null;
    actorIpHash?: string | null;
    eventType: string;
    targetType?: string | null;
    targetId?: string | null;
    metadataJson?: Record<string, unknown>;
  },
) {
  const [row] = await db
    .insert(auditLogs)
    .values({
      actorUserId: input.actorUserId ?? null,
      actorIpHash: input.actorIpHash ?? null,
      eventType: input.eventType,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      metadataJson: input.metadataJson ?? {},
    })
    .returning();
  return row;
}

export async function listAdminOverview(db: SemVerCopDb) {
  const [dlqJobs, disputes, blocklist, logs] = await Promise.all([
    db
      .select()
      .from(scanJobs)
      .where(inArray(scanJobs.status, ['DEAD_LETTER', 'FAILED_TIMEOUT', 'FAILED_TERMINAL', 'FAILED_RETRYABLE']))
      .orderBy(desc(scanJobs.createdAt))
      .limit(50),
    db
      .select({
        id: findingDisputes.id,
        findingId: findingDisputes.findingId,
        packageName: npmPackages.name,
        ruleCode: diffFindings.ruleCode,
        symbolName: diffFindings.symbolName,
        disputeType: findingDisputes.disputeType,
        status: findingDisputes.status,
        rationale: findingDisputes.rationale,
        createdAt: findingDisputes.createdAt,
      })
      .from(findingDisputes)
      .innerJoin(maintainerClaims, eq(findingDisputes.claimId, maintainerClaims.id))
      .innerJoin(diffFindings, eq(findingDisputes.findingId, diffFindings.id))
      .innerJoin(npmPackages, eq(maintainerClaims.packageId, npmPackages.id))
      .where(inArray(findingDisputes.status, ['OPEN', 'UNDER_REVIEW']))
      .orderBy(desc(findingDisputes.createdAt))
      .limit(50),
    db.select().from(abuseBlocklist).orderBy(desc(abuseBlocklist.createdAt)),
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
  ]);

  return { dlqJobs, disputes, blocklist, logs };
}

export async function resetJobForReplay(db: SemVerCopDb, jobId: string) {
  const [job] = await db.select().from(scanJobs).where(eq(scanJobs.id, jobId)).limit(1);
  if (!job) return null;

  const [updated] = await db
    .update(scanJobs)
    .set({
      status: 'QUEUED',
      stageDetail: 'Replayed by admin',
      errorCode: null,
      errorMessage: null,
      heartbeatAt: new Date(),
    })
    .where(eq(scanJobs.id, jobId))
    .returning();
  return updated ?? null;
}

export async function upsertBlocklistEntry(
  db: SemVerCopDb,
  input: {
    packageName: string;
    reason: string;
    blockedBy: string;
    expiresAt?: Date | null;
  },
) {
  const [row] = await db
    .insert(abuseBlocklist)
    .values({
      packageName: input.packageName,
      reason: input.reason,
      blockedBy: input.blockedBy,
      expiresAt: input.expiresAt ?? null,
    })
    .onConflictDoUpdate({
      target: abuseBlocklist.packageName,
      set: {
        reason: input.reason,
        blockedBy: input.blockedBy,
        expiresAt: input.expiresAt ?? null,
      },
    })
    .returning();
  return row;
}

export async function removeBlocklistEntry(db: SemVerCopDb, packageName: string): Promise<boolean> {
  const deleted = await db
    .delete(abuseBlocklist)
    .where(eq(abuseBlocklist.packageName, packageName))
    .returning();
  return deleted.length > 0;
}

/**
 * Prune expired anonymous audits (>30d), completed scan jobs (>60d), and old audit logs (>90d).
 * Preserves canonical cached version_pair_diffs and ast_snapshots intact.
 */
export async function pruneRetentionTables(db: SemVerCopDb, now = new Date()) {
  const cutoff30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const cutoff60d = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
  const cutoff90d = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  const [deletedAudits, deletedJobs, deletedLogs] = await Promise.all([
    db
      .delete(lockfileAudits)
      .where(
        or(
          lt(lockfileAudits.expiresAt, now),
          and(isNull(lockfileAudits.workspaceId), lt(lockfileAudits.createdAt, cutoff30d)),
        ),
      )
      .returning(),
    db
      .delete(scanJobs)
      .where(
        and(
          inArray(scanJobs.status, ['COMPLETED', 'FAILED_TERMINAL', 'FAILED_TIMEOUT', 'DEAD_LETTER']),
          lt(scanJobs.createdAt, cutoff60d),
        ),
      )
      .returning(),
    db.delete(auditLogs).where(lt(auditLogs.createdAt, cutoff90d)).returning(),
  ]);

  return {
    deletedAuditsCount: deletedAudits.length,
    deletedJobsCount: deletedJobs.length,
    deletedLogsCount: deletedLogs.length,
  };
}

// Re-export versionPairDiffs count check helper if needed for tests
export async function countPreservedDiffs(db: SemVerCopDb): Promise<number> {
  const rows = await db.select({ id: versionPairDiffs.id }).from(versionPairDiffs);
  return rows.length;
}

export interface FlagshipSeedEntry {
  name: string;
  category: string;
  repositoryUrl: string;
  isDefinitelyTyped: boolean;
  versions: Array<{
    version: string;
    major: number;
    minor: number;
    patch: number;
    isZeroMajor: boolean;
  }>;
  transitions: Array<{
    fromVersion: string;
    toVersion: string;
    bumpType: 'MAJOR' | 'MINOR' | 'PATCH';
    hasTypeBreak: boolean;
    hasManifestBreak: boolean;
    hasRuntimeShift: boolean;
    semverViolation: boolean;
    finding?: {
      ruleCode: string;
      category: 'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'PATCH_INFO';
      severity: 'HIGH' | 'MEDIUM' | 'INFO';
      requiredBump: 'MAJOR' | 'MINOR' | 'PATCH';
      symbolName: string;
      explanation: string;
    };
  }>;
  score: {
    strictTransitionsCount: number;
    cleanTransitionsCount: number;
    typeBreakTransitions: number;
    manifestBreakTransitions: number;
    runtimeShiftTransitions: number;
    reliabilityScore: string | null;
    qualificationStatus: 'QUALIFIED' | 'INSUFFICIENT_HISTORY' | 'PRE_1_0_ONLY' | 'DEFINITELY_TYPED';
  };
}

/** Idempotently upsert a flagship package, its versions, diffs, and score with 0 duplicates on re-runs. */
export async function upsertFlagshipSeedBundle(db: SemVerCopDb, entry: FlagshipSeedEntry) {
  const { astSnapshots, compatibilityScores, packageVersions } = await import('../schema/index.js');
  const zlib = await import('node:zlib');
  const crypto = await import('node:crypto');

  const scope = entry.name.startsWith('@') ? (entry.name.split('/')[0] ?? null) : null;
  const latestTag = entry.versions[entry.versions.length - 1]?.version ?? null;

  await db
    .insert(npmPackages)
    .values({
      name: entry.name,
      scope,
      category: entry.category,
      repositoryUrl: entry.repositoryUrl,
      latestTag,
      isDefinitelyTyped: entry.isDefinitelyTyped,
      isFlagship: true,
      lastSyncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: npmPackages.name,
      set: {
        category: entry.category,
        repositoryUrl: entry.repositoryUrl,
        latestTag,
        isFlagship: true,
        lastSyncedAt: new Date(),
      },
    });

  const [pkg] = await db.select().from(npmPackages).where(eq(npmPackages.name, entry.name)).limit(1);
  if (!pkg) throw new Error(`Failed to upsert flagship package ${entry.name}`);

  // One shared compact canonical gzipped snapshot per package release tier (<500 bytes)
  const stubJson = JSON.stringify({ package: entry.name, canonical: true });
  const surfaceHash = crypto.createHash('sha256').update(stubJson).digest('hex');
  const compressedSurface = zlib.gzipSync(stubJson);
  await db
    .insert(astSnapshots)
    .values({
      surfaceHash,
      compilerVersion: '5.7.2',
      symbolCount: 12,
      compressedSurface,
      uncompressedBytes: Buffer.byteLength(stubJson),
      compressedBytes: compressedSurface.byteLength,
    })
    .onConflictDoNothing();

  const [snapshot] = await db
    .select()
    .from(astSnapshots)
    .where(eq(astSnapshots.surfaceHash, surfaceHash))
    .limit(1);

  for (const v of entry.versions) {
    await db
      .insert(packageVersions)
      .values({
        packageId: pkg.id,
        version: v.version,
        major: v.major,
        minor: v.minor,
        patch: v.patch,
        isZeroMajor: v.isZeroMajor,
        surfaceId: snapshot?.id ?? null,
        analysisStatus: 'ANALYZED',
      })
      .onConflictDoNothing();
  }

  const verRows = await db
    .select()
    .from(packageVersions)
    .where(eq(packageVersions.packageId, pkg.id));
  const verIdByStr = new Map(verRows.map((v) => [v.version, v.id]));

  for (const t of entry.transitions) {
    const fromId = verIdByStr.get(t.fromVersion);
    const toId = verIdByStr.get(t.toVersion);
    if (!fromId || !toId) continue;

    const insertedDiff = await db
      .insert(versionPairDiffs)
      .values({
        packageId: pkg.id,
        fromVersionId: fromId,
        toVersionId: toId,
        bumpType: t.bumpType,
        hasTypeBreak: t.hasTypeBreak,
        hasManifestBreak: t.hasManifestBreak,
        hasRuntimeShift: t.hasRuntimeShift,
        semverViolation: t.semverViolation,
        breakingCount: t.hasTypeBreak || t.hasManifestBreak ? 1 : 0,
        runtimeShiftCount: t.hasRuntimeShift ? 1 : 0,
      })
      .onConflictDoNothing()
      .returning();

    const diffRow = insertedDiff[0];
    if (diffRow && t.finding) {
      await db.insert(diffFindings).values({
        diffId: diffRow.id,
        entrypoint: '.',
        symbolName: t.finding.symbolName,
        symbolKind: 'function',
        ruleCode: t.finding.ruleCode,
        category: t.finding.category,
        severity: t.finding.severity,
        confidence: 'HIGH',
        requiredBump: t.finding.requiredBump,
        explanation: t.finding.explanation,
      });
    }
  }

  await db
    .insert(compatibilityScores)
    .values({
      packageId: pkg.id,
      strictTransitionsCount: entry.score.strictTransitionsCount,
      cleanTransitionsCount: entry.score.cleanTransitionsCount,
      typeBreakTransitions: entry.score.typeBreakTransitions,
      manifestBreakTransitions: entry.score.manifestBreakTransitions,
      runtimeShiftTransitions: entry.score.runtimeShiftTransitions,
      reliabilityScore: entry.score.reliabilityScore,
      qualificationStatus: entry.score.qualificationStatus,
      computedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: compatibilityScores.packageId,
      set: {
        strictTransitionsCount: entry.score.strictTransitionsCount,
        cleanTransitionsCount: entry.score.cleanTransitionsCount,
        typeBreakTransitions: entry.score.typeBreakTransitions,
        manifestBreakTransitions: entry.score.manifestBreakTransitions,
        runtimeShiftTransitions: entry.score.runtimeShiftTransitions,
        reliabilityScore: entry.score.reliabilityScore,
        qualificationStatus: entry.score.qualificationStatus,
        computedAt: new Date(),
      },
    });
}
