import { createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../lib/db';
import { getAdminConsoleOverview, requireAdminSession } from '../../../../modules/admin/service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const db = getDb();
  const guard = await requireAdminSession(req, db);
  if (!guard.ok) {
    return NextResponse.json(
      createErrorEnvelope(guard.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', guard.message, requestId),
      { status: guard.status },
    );
  }
  const overview = await getAdminConsoleOverview(db);
  return NextResponse.json(overview);
}
