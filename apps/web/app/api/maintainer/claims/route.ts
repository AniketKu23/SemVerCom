import { NpmRegistryClient } from '@semvercop/npm-client';
import { CreateClaimSchema, createErrorEnvelope, isValidNpmPackageName } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../../lib/auth';
import { getDb } from '../../../../lib/db';
import {
  listMaintainerDashboardData,
  verifyAndCreateMaintainerClaim,
} from '../../../../modules/disputes/service';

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
  const data = await listMaintainerDashboardData(getDb(), ctx.user.id);
  return NextResponse.json(data);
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

  const parsed = CreateClaimSchema.safeParse(body);
  if (!parsed.success || !isValidNpmPackageName(parsed.data.packageName)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid package or repository claim payload.', requestId),
      { status: 400 },
    );
  }

  const outcome = await verifyAndCreateMaintainerClaim(getDb(), {
    userId: ctx.user.id,
    packageName: parsed.data.packageName,
    repoFullName: parsed.data.repoFullName,
    npmClient: new NpmRegistryClient(),
  });

  if (outcome.status !== 'VERIFIED') {
    return NextResponse.json(
      createErrorEnvelope('FORBIDDEN', outcome.message, requestId),
      { status: 403 },
    );
  }

  return NextResponse.json({ ok: true, claim: outcome.claim }, { status: 201 });
}
