import { createErrorEnvelope, isUuid } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../../lib/auth';
import { getDb } from '../../../../lib/db';
import { revokeWorkspaceToken } from '../../../../modules/tokens/service';

export const dynamic = 'force-dynamic';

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
  if (!isUuid(id)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid token ID.', requestId),
      { status: 400 },
    );
  }

  const outcome = await revokeWorkspaceToken(getDb(), id, ctx.workspace.id);
  if (outcome === 'NOT_FOUND') {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', 'Token not found.', requestId),
      { status: 404 },
    );
  }
  if (outcome === 'FORBIDDEN') {
    return NextResponse.json(
      createErrorEnvelope('FORBIDDEN', 'Token belongs to a different workspace.', requestId),
      { status: 403 },
    );
  }

  return NextResponse.json({ ok: true, id });
}
