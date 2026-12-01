import { createErrorEnvelope, isUuid } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../../lib/db';
import { dispatchAnalyzeWorkflow } from '../../../../../../lib/github';
import { replayDeadLetterJob, requireAdminSession } from '../../../../../../modules/admin/service';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const db = getDb();
  const guard = await requireAdminSession(req, db);
  if (!guard.ok) {
    return NextResponse.json(
      createErrorEnvelope(guard.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', guard.message, requestId),
      { status: guard.status },
    );
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid job UUID.', requestId),
      { status: 400 },
    );
  }

  const job = await replayDeadLetterJob(db, {
    jobId: id,
    actorUserId: guard.ctx.user.id,
    dispatch: dispatchAnalyzeWorkflow,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin,
  });
  if (!job) {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Scan job not found.', requestId),
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, job });
}
