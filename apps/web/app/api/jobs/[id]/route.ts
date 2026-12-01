import { getScanJobById } from '@semvercop/db';
import { createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const { id } = await context.params;
  const job = await getScanJobById(getDb(), id);
  if (!job) {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', `Job "${id}" not found.`, requestId),
      { status: 404 },
    );
  }

  return NextResponse.json({
    id: job.id,
    packageName: job.packageName,
    fromVersion: job.fromVersion,
    toVersion: job.toVersion,
    jobType: job.jobType,
    status: job.status,
    stageDetail: job.stageDetail,
    errorCode: job.errorCode,
    errorMessage: job.errorMessage,
    durationMs: job.durationMs,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    heartbeatAt: job.heartbeatAt,
    completedAt: job.completedAt,
    compareUrl:
      job.status === 'COMPLETED'
        ? `/compare/${job.packageName}?from=${encodeURIComponent(job.fromVersion)}&to=${encodeURIComponent(job.toVersion)}`
        : null,
  });
}
