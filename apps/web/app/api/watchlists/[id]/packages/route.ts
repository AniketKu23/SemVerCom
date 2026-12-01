import { AddWatchlistPackageSchema, createErrorEnvelope, isUuid } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../../../lib/auth';
import { getDb } from '../../../../../lib/db';
import {
  addPackageToWorkspaceWatchlist,
  removePackageFromWorkspaceWatchlist,
} from '../../../../../modules/watchlists/service';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const ctx = await authenticateSessionCookie(req);
  if (!ctx) {
    return NextResponse.json(
      createErrorEnvelope('UNAUTHORIZED', 'Sign in required.', requestId),
      { status: 401 },
    );
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid watchlist ID.', requestId),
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

  const parsed = AddWatchlistPackageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid package name payload.', requestId),
      { status: 400 },
    );
  }

  const res = await addPackageToWorkspaceWatchlist(getDb(), {
    watchlistId: id,
    workspaceId: ctx.workspace.id,
    packageName: parsed.data.packageName,
  });

  if (res.status === 'INVALID_PACKAGE') {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid npm package name.', requestId),
      { status: 400 },
    );
  }
  if (res.status === 'NOT_FOUND') {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Watchlist not found.', requestId),
      { status: 404 },
    );
  }
  if (res.status === 'FORBIDDEN') {
    return NextResponse.json(
      createErrorEnvelope('FORBIDDEN', 'Watchlist belongs to a different workspace.', requestId),
      { status: 403 },
    );
  }
  if (res.status === 'LIMIT_EXCEEDED') {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Watchlist max 50 packages limit reached.', requestId),
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, package: res.package }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const ctx = await authenticateSessionCookie(req);
  if (!ctx) {
    return NextResponse.json(
      createErrorEnvelope('UNAUTHORIZED', 'Sign in required.', requestId),
      { status: 401 },
    );
  }

  const { id } = await context.params;
  const packageName = new URL(req.url).searchParams.get('packageName')?.trim() ?? '';
  if (!isUuid(id) || !packageName) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid watchlist ID or packageName.', requestId),
      { status: 400 },
    );
  }

  const status = await removePackageFromWorkspaceWatchlist(getDb(), id, ctx.workspace.id, packageName);
  if (status === 'FORBIDDEN') {
    return NextResponse.json(
      createErrorEnvelope('FORBIDDEN', 'Watchlist belongs to a different workspace.', requestId),
      { status: 403 },
    );
  }
  if (status === 'NOT_FOUND') {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Watchlist or package not found.', requestId),
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true });
}
