import { createErrorEnvelope, isUuid } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../../../lib/auth';
import { getDb } from '../../../../../lib/db';
import { syncLinkedRepo } from '../../../../../modules/repos/service';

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
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid repo ID.', requestId),
      { status: 400 },
    );
  }

  const res = await syncLinkedRepo(getDb(), {
    repoId: id,
    workspaceId: ctx.workspace.id,
    userId: ctx.user.id,
  });

  if (res.status === 'NOT_FOUND') {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Linked repo not found.', requestId),
      { status: 404 },
    );
  }
  if (res.status === 'FORBIDDEN') {
    return NextResponse.json(
      createErrorEnvelope('FORBIDDEN', 'Repo belongs to a different workspace.', requestId),
      { status: 403 },
    );
  }
  if (res.status === 'FETCH_FAILED') {
    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', 'Failed to fetch manifest from GitHub.', requestId),
      { status: 502 },
    );
  }

  return NextResponse.json(res);
}
