import { CreateApiTokenSchema, createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import { issueWorkspaceApiToken, listWorkspaceTokens } from '../../../modules/tokens/service';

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
  const tokens = await listWorkspaceTokens(getDb(), ctx.workspace.id);
  return NextResponse.json({ tokens });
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

  const parsed = CreateApiTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid API token payload.', requestId),
      { status: 400 },
    );
  }

  const issued = await issueWorkspaceApiToken(getDb(), {
    workspaceId: ctx.workspace.id,
    name: parsed.data.name,
    scopes: parsed.data.scopes,
  });

  return NextResponse.json(issued, { status: 201 });
}
