import { createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { dispatchAnalyzeWorkflow } from '@/lib/github';
import { getQueueCoordinator } from '@/lib/queue-coordinator';
import { pollRegistryWatchlistBatch } from '@/modules/alerts/service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization') ?? '';

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      createErrorEnvelope('UNAUTHORIZED', 'Invalid cron bearer token.', requestId),
      { status: 401 },
    );
  }

  const summary = await pollRegistryWatchlistBatch(getDb(), {
    coordinator: getQueueCoordinator(),
    dispatch: dispatchAnalyzeWorkflow,
  });

  return NextResponse.json({ ok: true, ...summary });
}
