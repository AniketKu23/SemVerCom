import { createErrorEnvelope, WorkerCallbackSchema } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getQueueCoordinator } from '@/lib/queue-coordinator';
import { handleWorkerCallback } from '@/modules/scans/service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const secret = process.env.SEMVERCOP_CALLBACK_SECRET;
  if (!secret) {
    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', 'Callback secret not configured.', requestId),
      { status: 500 },
    );
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-semvercop-signature') ?? '';
  const timestamp = req.headers.get('x-semvercop-timestamp') ?? '';
  const nonce = req.headers.get('x-semvercop-nonce') ?? '';

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Malformed JSON body.', requestId),
      { status: 400 },
    );
  }

  const parsed = WorkerCallbackSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid callback payload.', requestId, {
        issues: parsed.error.flatten(),
      }),
      { status: 400 },
    );
  }

  const result = await handleWorkerCallback({
    db: getDb(),
    coordinator: getQueueCoordinator(),
    rawBody,
    signature,
    timestamp,
    nonce,
    secret,
    payload: parsed.data,
  });

  if (!result.ok) {
    return NextResponse.json(
      createErrorEnvelope(
        result.status === 401 ? 'UNAUTHORIZED' : 'NOT_FOUND',
        result.reason,
        requestId,
      ),
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    deduplicated: result.deduplicated,
    diffId: result.diffId,
  });
}
