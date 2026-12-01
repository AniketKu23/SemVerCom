import { pruneRetentionTables } from '@semvercop/db';
import { createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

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

  const result = await pruneRetentionTables(getDb());
  return NextResponse.json({ ok: true, ...result });
}
