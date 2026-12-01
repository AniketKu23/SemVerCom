import { createErrorEnvelope, ScanRequestSchema } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { dispatchAnalyzeWorkflow } from '@/lib/github';
import { getQueueCoordinator } from '@/lib/queue-coordinator';
import { enqueueScan } from '@/modules/scans/service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid JSON body.', requestId),
      { status: 400 },
    );
  }

  const parsed = ScanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid scan request payload.', requestId, {
        issues: parsed.error.flatten(),
      }),
      { status: 400 },
    );
  }

  const clientIp =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1';

  try {
    const outcome = await enqueueScan(
      {
        db: getDb(),
        coordinator: getQueueCoordinator(),
        dispatch: dispatchAnalyzeWorkflow,
      },
      {
        ...parsed.data,
        clientIp,
      },
    );

    switch (outcome.kind) {
      case 'CACHED':
        return NextResponse.json({ status: 'COMPLETED', cached: true, diffId: outcome.diffId });
      case 'ENQUEUED':
        return NextResponse.json(
          {
            jobId: outcome.jobId,
            status: outcome.status,
            deduplicated: outcome.deduplicated,
          },
          { status: 202 },
        );
      case 'BLOCKLISTED':
        return NextResponse.json(
          createErrorEnvelope('PACKAGE_BLOCKLISTED', 'Package is blocklisted.', requestId),
          { status: 403 },
        );
      case 'NOT_FOUND':
        return NextResponse.json(
          createErrorEnvelope('NOT_FOUND', outcome.message, requestId),
          { status: 404 },
        );
      case 'RATE_LIMITED':
        return NextResponse.json(
          createErrorEnvelope('RATE_LIMIT_EXCEEDED', 'Hourly scan quota exceeded.', requestId, {
            resetAtSec: outcome.rateLimit.resetAtSec,
          }),
          {
            status: 429,
            headers: {
              'X-RateLimit-Limit': String(outcome.rateLimit.limit),
              'X-RateLimit-Remaining': String(outcome.rateLimit.remaining),
              'X-RateLimit-Reset': String(outcome.rateLimit.resetAtSec),
              'Retry-After': String(
                Math.max(1, outcome.rateLimit.resetAtSec - Math.floor(Date.now() / 1000)),
              ),
            },
          },
        );
      case 'CONCURRENCY_BUSY':
        return NextResponse.json(
          createErrorEnvelope('RATE_LIMIT_EXCEEDED', 'Worker pool busy; retry shortly.', requestId),
          { status: 503, headers: { 'Retry-After': '15' } },
        );
    }
  } catch (err) {
    if ((err as Error).message === 'INVALID_SCAN_INPUT') {
      return NextResponse.json(
        createErrorEnvelope('VALIDATION_ERROR', 'Invalid package name or identical versions.', requestId),
        { status: 400 },
      );
    }
    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', (err as Error).message, requestId),
      { status: 500 },
    );
  }
}
