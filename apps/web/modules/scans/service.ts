import crypto from 'node:crypto';
import {
  createScanJob,
  findCachedPairDiff,
  getScanJobById,
  isPackageBlocklisted,
  persistWorkerCallbackTx,
  reapStaleJobs,
  updateScanJobDispatchState,
  type SemVerCopDb,
} from '@semvercop/db';
import { NpmRegistryClient } from '@semvercop/npm-client';
import {
  isValidNpmPackageName,
  verifyCallbackSignature,
  type WorkerCallbackPayload,
  type WorkerProgressPayload,
} from '@semvercop/shared';
import type { WorkflowDispatcher } from '@/lib/github';
import type { QueueCoordinator, RateLimitResult } from '@/lib/queue-coordinator';

export type EnqueueScanOutcome =
  | { kind: 'CACHED'; diffId: string }
  | { kind: 'ENQUEUED'; jobId: string; deduplicated: boolean; status: string }
  | { kind: 'RATE_LIMITED'; rateLimit: RateLimitResult }
  | { kind: 'BLOCKLISTED' }
  | { kind: 'NOT_FOUND'; message: string }
  | { kind: 'CONCURRENCY_BUSY' };

export interface ScanServiceDeps {
  db: SemVerCopDb;
  coordinator: QueueCoordinator;
  dispatch: WorkflowDispatcher;
  npmClient?: NpmRegistryClient;
  appUrl?: string;
  scanLimitPerHour?: number;
}

export function hashClientIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? 'semvercop-default-dev-salt';
  return crypto.createHmac('sha256', salt).update(ip).digest('hex');
}

/** Validate, deduplicate, rate-limit, and dispatch an on-demand package comparison scan. */
export async function enqueueScan(
  deps: ScanServiceDeps,
  params: {
    packageName: string;
    fromVersion: string;
    toVersion: string;
    clientIp: string;
    jobType?: 'SINGLE_PAIR' | 'BATCH_AUDIT' | 'WATCH_POLL' | 'FLAGSHIP_SEED';
    skipVersionLookup?: boolean;
  },
): Promise<EnqueueScanOutcome> {
  const {
    db,
    coordinator,
    dispatch,
    npmClient = new NpmRegistryClient(),
    appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
    scanLimitPerHour = 5,
  } = deps;
  const { packageName, fromVersion, toVersion, clientIp, jobType = 'SINGLE_PAIR' } = params;

  if (!isValidNpmPackageName(packageName) || fromVersion === toVersion) {
    throw new Error('INVALID_SCAN_INPUT');
  }

  if (await isPackageBlocklisted(db, packageName)) {
    return { kind: 'BLOCKLISTED' };
  }

  const cached = await findCachedPairDiff(db, packageName, fromVersion, toVersion);
  if (cached) {
    return { kind: 'CACHED', diffId: cached.id };
  }

  const ipHash = hashClientIp(clientIp);
  const rl = await coordinator.checkScanRateLimit(`scan:${ipHash}`, scanLimitPerHour, 3600);
  if (!rl.allowed) {
    return { kind: 'RATE_LIMITED', rateLimit: rl };
  }

  const dedupKey = `scan:lock:${packageName}:${fromVersion}:${toVersion}`;
  const candidateJobId = crypto.randomUUID();
  const lock = await coordinator.acquireScanLock(dedupKey, candidateJobId, 600);
  if (!lock.acquired && lock.existingJobId) {
    return {
      kind: 'ENQUEUED',
      jobId: lock.existingJobId,
      deduplicated: true,
      status: 'QUEUED',
    };
  }

  if (!params.skipVersionLookup) {
    const packRes = await npmClient.fetchPackument(packageName, { abbreviated: true });
    if (packRes.status !== 'OK') {
      await coordinator.releaseScanLock(dedupKey);
      return { kind: 'NOT_FOUND', message: `Package "${packageName}" not found on npm.` };
    }
    if (!packRes.packument.versions[fromVersion] || !packRes.packument.versions[toVersion]) {
      await coordinator.releaseScanLock(dedupKey);
      return {
        kind: 'NOT_FOUND',
        message: `Version "${fromVersion}" or "${toVersion}" not found for "${packageName}".`,
      };
    }
  }

  const slotAcquired = await coordinator.acquireRunnerSlot(12);
  if (!slotAcquired) {
    await coordinator.releaseScanLock(dedupKey);
    return { kind: 'CONCURRENCY_BUSY' };
  }

  const callbackNonce = crypto.randomBytes(16).toString('hex');
  const job = await createScanJob(db, {
    id: candidateJobId,
    packageName,
    fromVersion,
    toVersion,
    jobType,
    dedupKey,
    callbackNonce,
    requestedByIpHash: ipHash,
  });

  try {
    await dispatch({
      jobId: job.id,
      packageName,
      fromVersion,
      toVersion,
      callbackUrl: `${appUrl.replace(/\/$/, '')}/api/internal/worker/callback`,
      callbackNonce,
    });
    await updateScanJobDispatchState(db, job.id, {
      status: 'DISPATCHED',
      stageDetail: 'Dispatched to GitHub Actions runner',
    });
    return { kind: 'ENQUEUED', jobId: job.id, deduplicated: false, status: 'DISPATCHED' };
  } catch (err) {
    await updateScanJobDispatchState(db, job.id, {
      status: 'FAILED_RETRYABLE',
      errorCode: 'GH_DISPATCH_FAILED',
      errorMessage: (err as Error).message.slice(0, 240),
    });
    await coordinator.releaseRunnerSlot();
    await coordinator.releaseScanLock(dedupKey);
    throw err;
  }
}

export async function handleWorkerProgress(params: {
  db: SemVerCopDb;
  rawBody: string;
  signature: string;
  timestamp: string;
  nonce: string;
  secret: string;
  payload: WorkerProgressPayload;
}): Promise<{ ok: true } | { ok: false; status: 401 | 404; reason: string }> {
  const sig = verifyCallbackSignature({
    rawBody: params.rawBody,
    signature: params.signature,
    timestamp: params.timestamp,
    nonce: params.nonce,
    secret: params.secret,
  });
  if (!sig.valid) {
    return { ok: false, status: 401, reason: sig.reason ?? 'INVALID_SIGNATURE' };
  }
  const job = await getScanJobById(params.db, params.payload.jobId);
  if (!job) {
    return { ok: false, status: 404, reason: 'JOB_NOT_FOUND' };
  }
  await updateScanJobDispatchState(params.db, params.payload.jobId, {
    status: params.payload.status,
    stageDetail: params.payload.stageDetail,
  });
  return { ok: true };
}

export async function handleWorkerCallback(params: {
  db: SemVerCopDb;
  coordinator: QueueCoordinator;
  rawBody: string;
  signature: string;
  timestamp: string;
  nonce: string;
  secret: string;
  payload: WorkerCallbackPayload;
  nowSec?: number;
}): Promise<
  | { ok: true; deduplicated: boolean; diffId: string | null }
  | { ok: false; status: 401 | 404; reason: string }
> {
  const sig = verifyCallbackSignature({
    rawBody: params.rawBody,
    signature: params.signature,
    timestamp: params.timestamp,
    nonce: params.nonce,
    secret: params.secret,
    nowSec: params.nowSec,
  });
  if (!sig.valid) {
    return { ok: false, status: 401, reason: sig.reason ?? 'INVALID_SIGNATURE' };
  }

  const job = await getScanJobById(params.db, params.payload.jobId);
  if (!job) {
    return { ok: false, status: 404, reason: 'JOB_NOT_FOUND' };
  }

  const payloadSha256 = crypto.createHash('sha256').update(params.rawBody).digest('hex');
  const result = await persistWorkerCallbackTx(params.db, {
    payload: params.payload,
    nonce: params.nonce,
    payloadSha256,
  });

  if (!result.deduplicated) {
    await params.coordinator.releaseRunnerSlot();
    await params.coordinator.releaseScanLock(job.dedupKey);
  }

  return { ok: true, deduplicated: result.deduplicated, diffId: result.diffId };
}

export async function runStaleJobReaper(
  db: SemVerCopDb,
  coordinator: QueueCoordinator,
  cutoffMs = 10 * 60 * 1000,
) {
  const reaped = await reapStaleJobs(db, cutoffMs, 3);
  for (const item of reaped) {
    await coordinator.releaseScanLock(item.dedupKey);
    await coordinator.releaseRunnerSlot();
  }
  return reaped;
}
