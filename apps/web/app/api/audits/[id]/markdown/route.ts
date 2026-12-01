import { createErrorEnvelope, isUuid } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { formatAuditMarkdown, getAuditReport } from '../../../../../modules/audits/service';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid audit UUID.', requestId),
      { status: 400 },
    );
  }

  const report = await getAuditReport(id);
  if (!report) {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', `Audit report "${id}" not found or expired.`, requestId),
      { status: 404 },
    );
  }

  const origin = new URL(req.url).origin;
  const md = formatAuditMarkdown(report, origin);
  return new NextResponse(md, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'private, max-age=60',
    },
  });
}
