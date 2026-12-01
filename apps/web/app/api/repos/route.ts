import { createErrorEnvelope, LinkRepoSchema } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../lib/auth';
import { getDb } from '../../../lib/db';
import { linkWorkspaceRepo, listWorkspaceRepos } from '../../../modules/repos/service';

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
  const repos = await listWorkspaceRepos(getDb(), ctx.workspace.id);
  return NextResponse.json({ repos });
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

  const parsed = LinkRepoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid GitHub repo format ("owner/repo").', requestId),
      { status: 400 },
    );
  }

  const repo = await linkWorkspaceRepo(getDb(), {
    workspaceId: ctx.workspace.id,
    repoFullName: parsed.data.repoFullName,
    defaultBranch: parsed.data.defaultBranch,
    manifestPath: parsed.data.manifestPath,
  });

  return NextResponse.json({ repo }, { status: 201 });
}
