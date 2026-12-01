import {
  listAdminOverview,
  recordAuditLog,
  removeBlocklistEntry,
  resetJobForReplay,
  upsertBlocklistEntry,
  type SemVerCopDb,
} from '@semvercop/db';
import { isValidNpmPackageName } from '@semvercop/shared';
import type { NextRequest } from 'next/server';
import { authenticateSessionCookie, type AuthContext } from '../../lib/auth';
import type { WorkflowDispatcher } from '../../lib/github';
import { hashClientIp } from '../scans/service';

export type AdminGuardResult =
  | { ok: true; ctx: AuthContext }
  | { ok: false; status: 401 | 403; message: string };

export async function requireAdminSession(
  req: NextRequest,
  db: SemVerCopDb,
): Promise<AdminGuardResult> {
  const ctx = await authenticateSessionCookie(req, db);
  if (!ctx) {
    return { ok: false, status: 401, message: 'Authentication required.' };
  }

  if (ctx.user.role !== 'admin') {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1';
    await recordAuditLog(db, {
      actorUserId: ctx.user.id,
      actorIpHash: hashClientIp(ip),
      eventType: 'SECURITY_FORBIDDEN',
      targetType: 'admin_route',
      targetId: new URL(req.url).pathname,
      metadataJson: { username: ctx.user.username, role: ctx.user.role },
    });
    return { ok: false, status: 403, message: 'Admin privileges required.' };
  }

  return { ok: true, ctx };
}

export async function getAdminConsoleOverview(db: SemVerCopDb) {
  return listAdminOverview(db);
}

export async function replayDeadLetterJob(
  db: SemVerCopDb,
  input: {
    jobId: string;
    actorUserId: string;
    dispatch: WorkflowDispatcher;
    appUrl: string;
  },
) {
  const job = await resetJobForReplay(db, input.jobId);
  if (!job) return null;

  try {
    await input.dispatch({
      jobId: job.id,
      packageName: job.packageName,
      fromVersion: job.fromVersion,
      toVersion: job.toVersion,
      callbackUrl: `${input.appUrl.replace(/\/+$/, '')}/api/internal/worker/callback`,
      callbackNonce: job.callbackNonce,
    });
  } catch {
    // Dispatch failure leaves job queued cleanly for reaper/retry
  }

  await recordAuditLog(db, {
    actorUserId: input.actorUserId,
    eventType: 'ADMIN_DLQ_REPLAY',
    targetType: 'scan_job',
    targetId: job.id,
    metadataJson: {
      packageName: job.packageName,
      fromVersion: job.fromVersion,
      toVersion: job.toVersion,
    },
  });

  return job;
}

export async function addPackageToBlocklistAdmin(
  db: SemVerCopDb,
  input: {
    packageName: string;
    reason: string;
    actorUserId: string;
  },
) {
  if (!isValidNpmPackageName(input.packageName)) {
    throw new Error('INVALID_PACKAGE_NAME');
  }
  const row = await upsertBlocklistEntry(db, {
    packageName: input.packageName,
    reason: input.reason,
    blockedBy: input.actorUserId,
  });

  await recordAuditLog(db, {
    actorUserId: input.actorUserId,
    eventType: 'ADMIN_BLOCKLIST_ADD',
    targetType: 'npm_package',
    targetId: input.packageName,
    metadataJson: { reason: input.reason },
  });

  return row;
}

export async function removePackageFromBlocklistAdmin(
  db: SemVerCopDb,
  input: { packageName: string; actorUserId: string },
) {
  const removed = await removeBlocklistEntry(db, input.packageName);
  await recordAuditLog(db, {
    actorUserId: input.actorUserId,
    eventType: 'ADMIN_BLOCKLIST_REMOVE',
    targetType: 'npm_package',
    targetId: input.packageName,
    metadataJson: { removed },
  });
  return removed;
}
