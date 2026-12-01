import { createErrorEnvelope, CreateWatchlistSchema } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import {
  createWorkspaceWatchlist,
  listWorkspaceDeliveries,
  listWorkspaceWatchlists,
} from '../../../modules/watchlists/service';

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
  const db = getDb();
  const [watchlists, deliveries] = await Promise.all([
    listWorkspaceWatchlists(db, ctx.workspace.id),
    listWorkspaceDeliveries(db, ctx.workspace.id),
  ]);
  return NextResponse.json({ watchlists, deliveries });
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

  const parsed = CreateWatchlistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid watchlist payload.', requestId),
      { status: 400 },
    );
  }

  const watchlist = await createWorkspaceWatchlist(getDb(), {
    workspaceId: ctx.workspace.id,
    name: parsed.data.name,
    severityThreshold: parsed.data.severityThreshold,
  });

  return NextResponse.json({ watchlist }, { status: 201 });
}
