import { BlocklistEntrySchema, createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../lib/db';
import {
  addPackageToBlocklistAdmin,
  removePackageFromBlocklistAdmin,
  requireAdminSession,
} from '../../../../modules/admin/service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const db = getDb();
  const guard = await requireAdminSession(req, db);
  if (!guard.ok) {
    return NextResponse.json(
      createErrorEnvelope(guard.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', guard.message, requestId),
      { status: guard.status },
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

  const parsed = BlocklistEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid blocklist payload.', requestId),
      { status: 400 },
    );
  }

  try {
    const entry = await addPackageToBlocklistAdmin(db, {
      packageName: parsed.data.packageName,
      reason: parsed.data.reason,
      actorUserId: guard.ctx.user.id,
    });
    return NextResponse.json({ ok: true, entry }, { status: 201 });
  } catch {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid npm package name.', requestId),
      { status: 400 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const db = getDb();
  const guard = await requireAdminSession(req, db);
  if (!guard.ok) {
    return NextResponse.json(
      createErrorEnvelope(guard.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', guard.message, requestId),
      { status: guard.status },
    );
  }

  const packageName = new URL(req.url).searchParams.get('packageName')?.trim() ?? '';
  if (!packageName) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'packageName query param required.', requestId),
      { status: 400 },
    );
  }

  const removed = await removePackageFromBlocklistAdmin(db, {
    packageName,
    actorUserId: guard.ctx.user.id,
  });
  return NextResponse.json({ ok: true, removed });
}
