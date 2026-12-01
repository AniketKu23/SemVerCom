import { recordAuditLog } from '@semvercop/db';
import { createErrorEnvelope, isUuid, ResolveDisputeSchema } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../../lib/db';
import { requireAdminSession } from '../../../../../../modules/admin/service';
import { adjudicateDisputeAndRefreshScore } from '../../../../../../modules/disputes/service';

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
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid dispute UUID.', requestId),
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid JSON body.', requestId),
      { status: 400 },
    );
  }

  const parsed = ResolveDisputeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid dispute decision payload.', requestId),
      { status: 400 },
    );
  }

  const resolved = await adjudicateDisputeAndRefreshScore(db, {
    disputeId: id,
    reviewerId: guard.ctx.user.id,
    decision: parsed.data.decision,
    resolutionNote: parsed.data.resolutionNote ?? null,
  });

  if (!resolved) {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Dispute not found.', requestId),
      { status: 404 },
    );
  }

  await recordAuditLog(db, {
    actorUserId: guard.ctx.user.id,
    eventType: 'ADMIN_DISPUTE_RESOLVE',
    targetType: 'finding_dispute',
    targetId: id,
    metadataJson: {
      decision: parsed.data.decision,
      packageName: resolved.packageName,
    },
  });

  return NextResponse.json({ ok: true, resolved });
}
