import { createErrorEnvelope, isValidNpmPackageName } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { loadPackageExplorer } from '../../../../modules/explorer/service';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ name: string[] }> },
) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const { name: segments } = await context.params;
  const pkgName = decodeURIComponent(segments.join('/'));

  if (!isValidNpmPackageName(pkgName)) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', `Invalid npm package name: "${pkgName}"`, requestId),
      { status: 400 },
    );
  }

  const detail = await loadPackageExplorer(pkgName);
  if (!detail) {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', `Package "${pkgName}" not found on npm.`, requestId),
      { status: 404 },
    );
  }

  return NextResponse.json(detail);
}
