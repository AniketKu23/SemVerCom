import { createErrorEnvelope, isValidNpmPackageName } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { loadPairComparison } from '../../../modules/explorer/service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const { searchParams } = new URL(req.url);
  const pkg = searchParams.get('pkg')?.trim() ?? '';
  const from = searchParams.get('from')?.trim() ?? '';
  const to = searchParams.get('to')?.trim() ?? '';

  if (!pkg || !isValidNpmPackageName(pkg)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', `Invalid npm package name: "${pkg}"`, requestId),
      { status: 400 },
    );
  }

  const comparison = await loadPairComparison(pkg, from || null, to || null);
  if (!comparison) {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', `Package "${pkg}" not found.`, requestId),
      { status: 404 },
    );
  }

  return NextResponse.json(comparison);
}
