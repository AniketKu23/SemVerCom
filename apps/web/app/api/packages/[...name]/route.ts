import { createDb, getPackageDetailFromDb } from '@semvercop/db';
import {
  isDefinitelyTypedPackage,
  NpmRegistryClient,
  toDefinitelyTypedName,
} from '@semvercop/npm-client';
import { createErrorEnvelope, isValidNpmPackageName } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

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

  if (process.env.DATABASE_URL) {
    try {
      const driver = process.env.DATABASE_DRIVER === 'neon' ? 'neon' : 'postgres';
      const detail = await getPackageDetailFromDb(createDb(process.env.DATABASE_URL, driver), pkgName);
      if (detail) {
        return NextResponse.json({
          source: 'cache',
          ...detail,
        });
      }
    } catch {
      // Fall back to npm registry lookup
    }
  }

  const client = new NpmRegistryClient();
  const res = await client.fetchPackument(pkgName, { abbreviated: true });
  if (res.status === 'NOT_FOUND') {
    return NextResponse.json(
      createErrorEnvelope('NOT_FOUND', `Package "${pkgName}" not found on npm.`, requestId),
      { status: 404 },
    );
  }
  if (res.status !== 'OK') {
    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', 'Unexpected registry state.', requestId),
      { status: 502 },
    );
  }

  const versionKeys = Object.keys(res.packument.versions);
  const latestVer = res.packument['dist-tags']?.latest ?? versionKeys[versionKeys.length - 1];
  const latestMeta = latestVer ? res.packument.versions[latestVer] : undefined;
  const hasBundledTypes = Boolean(latestMeta?.types || latestMeta?.typings || latestMeta?.exports);
  const siblingTypes =
    !hasBundledTypes && !isDefinitelyTypedPackage(pkgName)
      ? toDefinitelyTypedName(pkgName)
      : null;

  return NextResponse.json({
    source: 'registry',
    package: {
      name: res.packument.name,
      latestTag: latestVer ?? null,
      isDefinitelyTyped: isDefinitelyTypedPackage(pkgName),
      typesSiblingName: siblingTypes,
      distTags: res.packument['dist-tags'],
    },
    versions: versionKeys.slice(-25).reverse().map((v) => ({
      version: v,
      deprecated: res.packument.versions[v]?.deprecated ?? null,
      analysisStatus: 'PENDING',
    })),
    diffs: [],
    score: null,
  });
}
