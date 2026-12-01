import { CreateDisputeSchema, createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import { listMaintainerDashboardData, submitMaintainerDispute } from '../../../modules/disputes/service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const ctx = await authenticateSessionCookie(req);
  if (!ctx) {
    return NextResponse.json(
      createErrorEnvelope('UNAUTHORIZED', 'Sign in required.', requestId),
      { status: 401 },
    );
  }
  const { disputes } = await listMaintainerDashboardData(getDb(), ctx.user.id);
  return NextResponse.json({ disputes });
}

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const ctx = await authenticateSessionCookie(req);
  if (!ctx) {
    return NextResponse.json(
      createErrorEnvelope('UNAUTHORIZED', 'Sign in required.', requestId),
      { status: 401 },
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

  const parsed = CreateDisputeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid dispute payload.', requestId),
      { status: 400 },
    );
  }

  const outcome = await submitMaintainerDispute(getDb(), {
    userId: ctx.user.id,
    findingId: parsed.data.findingId,
    disputeType: parsed.data.disputeType,
    rationale: parsed.data.rationale,
    reproUrl: parsed.data.reproUrl ?? null,
  });

  if (outcome.status === 'FINDING_NOT_FOUND') {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Finding not found.', requestId),
      { status: 404 },
    );
  }
  if (outcome.status === 'NOT_VERIFIED_MAINTAINER') {
    return NextResponse.json(
      createErrorEnvelope('FORBIDDEN', 'Only verified package maintainers may dispute findings.', requestId),
      { status: 403 },
    );
  }
  if (outcome.status === 'DUPLICATE_OPEN_DISPUTE') {
    return NextResponse.json(
      createErrorEnvelope('CONFLICT', 'An open dispute already exists for this finding.', requestId),
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true, dispute: outcome.dispute }, { status: 201 });
}
