import { createErrorEnvelope, PrCheckRequestSchema } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateBearerToken } from '../../../../lib/auth';
import { getDb } from '../../../../lib/db';
import { dispatchAnalyzeWorkflow } from '../../../../lib/github';
import { getQueueCoordinator } from '../../../../lib/queue-coordinator';
import { evaluatePrDependencyBumps } from '../../../../modules/pr-check/service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const auth = await authenticateBearerToken(req, 'pr:check');
  if (!auth.ok) {
    return NextResponse.json(
      createErrorEnvelope(auth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', auth.message, requestId),
      { status: auth.status },
    );
  }

  const coordinator = getQueueCoordinator();
  const rl = await coordinator.checkScanRateLimit(`prcheck:${auth.tokenId}`, 60, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      createErrorEnvelope(
        'RATE_LIMIT_EXCEEDED',
        'PR check token rate limit exceeded (60 requests/min/token).',
        requestId,
      ),
      {
        status: 429,
        headers: { 'Retry-After': '60' },
      },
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

  const parsed = PrCheckRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid PR check request payload.', requestId),
      { status: 400 },
    );
  }

  const result = await evaluatePrDependencyBumps(
    {
      ...parsed.data,
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin,
    },
    {
      db: getDb(),
      coordinator,
      dispatch: dispatchAnalyzeWorkflow,
    },
  );

  return NextResponse.json(result, { status: 200 });
}
