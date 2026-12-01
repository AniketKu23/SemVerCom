import {
  parseSemverSafe,
  type WorkerCallbackPayload,
  type WorkerSnapshotInput,
} from '@semvercop/shared';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  abuseBlocklist,
  astSnapshots,
  diffFindings,
  npmPackages,
  packageEntrypoints,
  packageVersions,
  scanJobs,
  snapshotManifests,
  versionPairDiffs,
  workerCallbacks,
} from '../schema/index.js';

export async function isPackageBlocklisted(db: SemVerCopDb, packageName: string): Promise<boolean> {
  const [row] = await db
    .select()
    .from(abuseBlocklist)
    .where(eq(abuseBlocklist.packageName, packageName))
    .limit(1);
  if (!row) return false;
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return false;
  return true;
}

export async function findCachedPairDiff(
  db: SemVerCopDb,
  pkgName: string,
  fromVersion: string,
  toVersion: string,
) {
  const [pkg] = await db
    .select()
    .from(npmPackages)
    .where(eq(npmPackages.name, pkgName))
    .limit(1);
  if (!pkg) return null;

  const [vFrom] = await db
    .select()
    .from(packageVersions)
    .where(and(eq(packageVersions.packageId, pkg.id), eq(packageVersions.version, fromVersion)))
    .limit(1);
  const [vTo] = await db
    .select()
    .from(packageVersions)
    .where(and(eq(packageVersions.packageId, pkg.id), eq(packageVersions.version, toVersion)))
    .limit(1);
  if (!vFrom || !vTo) return null;

  const [diff] = await db
    .select()
    .from(versionPairDiffs)
    .where(
      and(
        eq(versionPairDiffs.packageId, pkg.id),
        eq(versionPairDiffs.fromVersionId, vFrom.id),
        eq(versionPairDiffs.toVersionId, vTo.id),
      ),
    )
    .limit(1);
  return diff ?? null;
}

export async function createScanJob(
  db: SemVerCopDb,
  input: {
    id?: string;
    packageName: string;
    fromVersion: string;
    toVersion: string;
    jobType: 'SINGLE_PAIR' | 'BATCH_AUDIT' | 'WATCH_POLL' | 'FLAGSHIP_SEED';
    dedupKey: string;
    callbackNonce: string;
    requestedByIpHash?: string | null;
    requestedByUserId?: string | null;
  },
) {
  const [job] = await db
    .insert(scanJobs)
    .values({
      ...(input.id ? { id: input.id } : {}),
      packageName: input.packageName,
      fromVersion: input.fromVersion,
      toVersion: input.toVersion,
      jobType: input.jobType,
      status: 'QUEUED',
      dedupKey: input.dedupKey,
      callbackNonce: input.callbackNonce,
      requestedByIpHash: input.requestedByIpHash ?? null,
      requestedByUserId: input.requestedByUserId ?? null,
    })
    .returning();
  return job!;
}

export async function getScanJobById(db: SemVerCopDb, jobId: string) {
  const [job] = await db.select().from(scanJobs).where(eq(scanJobs.id, jobId)).limit(1);
  return job ?? null;
}

export async function listRecentScanJobs(db: SemVerCopDb, limit = 30) {
  return db
    .select()
    .from(scanJobs)
    .orderBy(desc(scanJobs.createdAt))
    .limit(Math.max(1, Math.min(limit, 100)));
}

export async function updateScanJobDispatchState(
  db: SemVerCopDb,
  jobId: string,
  update: {
    status: 'DISPATCHED' | 'FETCHING_TARBALL' | 'PARSING_AST' | 'DIFFING_TYPES' | 'FAILED_RETRYABLE';
    stageDetail?: string;
    errorCode?: string;
    errorMessage?: string;
  },
) {
  const now = new Date();
  await db
    .update(scanJobs)
    .set({
      status: update.status,
      stageDetail: update.stageDetail ?? null,
      errorCode: update.errorCode ?? null,
      errorMessage: update.errorMessage ?? null,
      heartbeatAt: now,
      ...(update.status === 'DISPATCHED' ? { startedAt: now } : {}),
    })
    .where(eq(scanJobs.id, jobId));
}

async function ensurePackageAndVersion(
  tx: Parameters<Parameters<SemVerCopDb['transaction']>[0]>[0],
  params: {
    packageId: string;
    version: string;
    surface?: WorkerSnapshotInput;
    manifest?: WorkerCallbackPayload['fromManifest'];
    compilerVersion: string;
    status: 'ANALYZED' | 'NO_TYPES' | 'SKIPPED_LIMIT';
  },
) {
  const parsed = parseSemverSafe(params.version);
  let snapshotId: string | null = null;

  if (params.surface && params.surface.compressedSurfaceBase64) {
    const existingSnap = await tx
      .select()
      .from(astSnapshots)
      .where(eq(astSnapshots.surfaceHash, params.surface.surfaceHash))
      .limit(1);

    if (existingSnap[0]) {
      snapshotId = existingSnap[0].id;
    } else {
      const buf = Buffer.from(params.surface.compressedSurfaceBase64, 'base64');
      const [insertedSnap] = await tx
        .insert(astSnapshots)
        .values({
          surfaceHash: params.surface.surfaceHash,
          compilerVersion: params.compilerVersion,
          symbolCount: params.surface.symbolCount,
          compressedSurface: buf,
          uncompressedBytes: params.surface.uncompressedBytes,
          compressedBytes: params.surface.compressedBytes,
        })
        .onConflictDoNothing()
        .returning();
      if (insertedSnap) {
        snapshotId = insertedSnap.id;
      } else {
        const [refetched] = await tx
          .select()
          .from(astSnapshots)
          .where(eq(astSnapshots.surfaceHash, params.surface.surfaceHash))
          .limit(1);
        snapshotId = refetched?.id ?? null;
      }
    }
  }

  const [existingVer] = await tx
    .select()
    .from(packageVersions)
    .where(
      and(
        eq(packageVersions.packageId, params.packageId),
        eq(packageVersions.version, params.version),
      ),
    )
    .limit(1);

  let versionId: string;
  if (existingVer) {
    versionId = existingVer.id;
    await tx
      .update(packageVersions)
      .set({
        surfaceId: snapshotId ?? existingVer.surfaceId,
        analysisStatus: params.status,
      })
      .where(eq(packageVersions.id, versionId));
  } else {
    const [insertedVer] = await tx
      .insert(packageVersions)
      .values({
        packageId: params.packageId,
        version: params.version,
        major: parsed?.major ?? 0,
        minor: parsed?.minor ?? 0,
        patch: parsed?.patch ?? 0,
        prerelease: parsed?.prerelease.length ? parsed.prerelease.join('.') : null,
        isZeroMajor: Boolean(parsed && parsed.major === 0),
        surfaceId: snapshotId,
        analysisStatus: params.status,
      })
      .returning();
    versionId = insertedVer!.id;
  }

  if (params.manifest) {
    await tx
      .insert(snapshotManifests)
      .values({
        versionId,
        exportsJson: params.manifest.exportsMap,
        enginesNode: params.manifest.enginesNode,
        peerDependenciesJson: params.manifest.peerDependencies,
        typesField: params.manifest.typesField,
      })
      .onConflictDoUpdate({
        target: snapshotManifests.versionId,
        set: {
          exportsJson: params.manifest.exportsMap,
          enginesNode: params.manifest.enginesNode,
          peerDependenciesJson: params.manifest.peerDependencies,
          typesField: params.manifest.typesField,
        },
      });
  }

  if (params.surface) {
    await tx
      .insert(packageEntrypoints)
      .values({
        versionId,
        subpath: params.surface.entrypoint,
        resolutionSource: params.surface.resolutionSource,
        targetDtsPath: params.surface.dtsPath,
        externalImportsJson: params.surface.externalImports,
      })
      .onConflictDoNothing();
  }

  return versionId;
}

/** Idempotently persist a verified worker callback inside a single database transaction. */
export async function persistWorkerCallbackTx(
  db: SemVerCopDb,
  params: {
    payload: WorkerCallbackPayload;
    nonce: string;
    payloadSha256: string;
  },
): Promise<{ deduplicated: boolean; diffId: string | null }> {
  const { payload, nonce, payloadSha256 } = params;

  return db.transaction(async (tx) => {
    // Check callback replay idempotency
    const [existingCb] = await tx
      .select()
      .from(workerCallbacks)
      .where(and(eq(workerCallbacks.jobId, payload.jobId), eq(workerCallbacks.nonce, nonce)))
      .limit(1);

    if (existingCb) {
      return { deduplicated: true, diffId: null };
    }

    await tx.insert(workerCallbacks).values({
      jobId: payload.jobId,
      nonce,
      payloadSha256,
      status: payload.status,
    });

    const now = new Date();
    if (payload.status !== 'COMPLETED') {
      await tx
        .update(scanJobs)
        .set({
          status: payload.status === 'SKIPPED_LIMIT' ? 'FAILED_TERMINAL' : payload.status,
          errorCode: payload.errorCode ?? payload.status,
          errorMessage: payload.errorMessage ?? null,
          durationMs: payload.durationMs ?? null,
          completedAt: now,
          heartbeatAt: now,
        })
        .where(eq(scanJobs.id, payload.jobId));
      return { deduplicated: false, diffId: null };
    }

    // Ensure package row exists
    const scope = payload.pkgName.startsWith('@')
      ? payload.pkgName.slice(0, payload.pkgName.indexOf('/'))
      : null;
    await tx
      .insert(npmPackages)
      .values({
        name: payload.pkgName,
        scope,
        isDefinitelyTyped: payload.pkgName.startsWith('@types/'),
      })
      .onConflictDoNothing();

    const [pkg] = await tx
      .select()
      .from(npmPackages)
      .where(eq(npmPackages.name, payload.pkgName))
      .limit(1);
    const packageId = pkg!.id;

    const compilerVersion = payload.compilerVersion ?? '5.9.3';
    const fromVersionId = await ensurePackageAndVersion(tx, {
      packageId,
      version: payload.fromVersion,
      surface: payload.fromSurfaces?.[0],
      manifest: payload.fromManifest,
      compilerVersion,
      status: 'ANALYZED',
    });
    const toVersionId = await ensurePackageAndVersion(tx, {
      packageId,
      version: payload.toVersion,
      surface: payload.toSurfaces?.[0],
      manifest: payload.toManifest,
      compilerVersion,
      status: 'ANALYZED',
    });

    const [existingDiff] = await tx
      .select()
      .from(versionPairDiffs)
      .where(
        and(
          eq(versionPairDiffs.packageId, packageId),
          eq(versionPairDiffs.fromVersionId, fromVersionId),
          eq(versionPairDiffs.toVersionId, toVersionId),
        ),
      )
      .limit(1);

    let diffId: string;
    if (existingDiff) {
      diffId = existingDiff.id;
    } else {
      const [insertedDiff] = await tx
        .insert(versionPairDiffs)
        .values({
          packageId,
          fromVersionId,
          toVersionId,
          bumpType: payload.bumpType ?? 'PATCH',
          hasTypeBreak: payload.hasTypeBreak ?? false,
          hasManifestBreak: payload.hasManifestBreak ?? false,
          hasRuntimeShift: payload.hasRuntimeShift ?? false,
          semverViolation: payload.semverViolation ?? false,
          breakingCount: payload.counts?.breaking ?? 0,
          runtimeShiftCount: payload.counts?.runtimeShift ?? 0,
          infoCount: payload.counts?.info ?? 0,
          unverifiedCount: payload.counts?.unverified ?? 0,
        })
        .returning();
      diffId = insertedDiff!.id;

      if (payload.findings && payload.findings.length > 0) {
        await tx.insert(diffFindings).values(
          payload.findings.map((f) => ({
            diffId,
            entrypoint: f.entrypoint,
            symbolName: f.symbolName,
            symbolKind: f.symbolKind,
            ruleCode: f.ruleCode,
            category: f.category,
            severity: f.severity,
            confidence: f.confidence,
            requiredBump: f.requiredBump,
            beforeSignature: f.beforeSignature ?? null,
            afterSignature: f.afterSignature ?? null,
            explanation: f.explanation,
            reproSnippet: f.reproSnippet ?? null,
          })),
        );
      }
    }

    await tx
      .update(scanJobs)
      .set({
        status: 'COMPLETED',
        stageDetail: 'Persisted diff & snapshots',
        durationMs: payload.durationMs ?? null,
        completedAt: now,
        heartbeatAt: now,
      })
      .where(eq(scanJobs.id, payload.jobId));

    return { deduplicated: false, diffId };
  });
}

const ACTIVE_JOB_STATUSES = [
  'QUEUED',
  'DISPATCHED',
  'FETCHING_TARBALL',
  'PARSING_AST',
  'DIFFING_TYPES',
] as const;

/** Reap jobs stuck without heartbeat past cutoffMs, retrying up to maxAttempts or dead-lettering. */
export async function reapStaleJobs(
  db: SemVerCopDb,
  cutoffMs = 10 * 60 * 1000,
  maxAttempts = 3,
) {
  const cutoff = new Date(Date.now() - cutoffMs);
  const stale = await db
    .select()
    .from(scanJobs)
    .where(
      and(
        inArray(scanJobs.status, [...ACTIVE_JOB_STATUSES]),
        lt(sql`COALESCE(${scanJobs.heartbeatAt}, ${scanJobs.createdAt})`, cutoff),
      ),
    );

  const reaped: Array<{ id: string; dedupKey: string; nextStatus: string }> = [];
  for (const job of stale) {
    const nextAttempt = job.attemptCount + 1;
    const nextStatus = nextAttempt >= maxAttempts ? 'DEAD_LETTER' : 'FAILED_TIMEOUT';
    await db
      .update(scanJobs)
      .set({
        status: nextStatus,
        attemptCount: nextAttempt,
        errorCode: 'STALE_JOB_TIMEOUT',
        errorMessage: `No worker heartbeat within ${Math.round(cutoffMs / 60000)}m.`,
        completedAt: new Date(),
      })
      .where(eq(scanJobs.id, job.id));
    reaped.push({ id: job.id, dedupKey: job.dedupKey, nextStatus });
  }
  return reaped;
}
