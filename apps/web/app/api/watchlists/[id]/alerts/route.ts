import { CreateAlertRuleSchema, createErrorEnvelope, isUuid } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateSessionCookie } from '../../../../../lib/auth';
import { getDb } from '../../../../../lib/db';
import { addAlertRuleToWatchlist } from '../../../../../modules/watchlists/service';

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

  const parsed = CreateAlertRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Invalid alert rule payload.', requestId),
      { status: 400 },
    );
  }

  try {
    const res = await addAlertRuleToWatchlist(getDb(), {
      watchlistId: id,
      workspaceId: ctx.workspace.id,
      channel: parsed.data.channel,
      target: parsed.data.target,
      webhookSecret: parsed.data.webhookSecret,
    });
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
    return NextResponse.json(
      {
        rule: {
          id: res.rule!.id,
          channel: res.rule!.channel,
          target: res.rule!.target,
          isActive: res.rule!.isActive,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('SSRF_BLOCKED:')) {
      return NextResponse.json(
        createErrorEnvelope('VALIDATION_ERROR', err.message, requestId),
        { status: 400 },
      );
    }
    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', 'Unable to create alert rule.', requestId),
      { status: 500 },
    );
  }
}
