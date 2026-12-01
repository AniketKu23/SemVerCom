import { createDb, searchPackagesInDb } from '@semvercop/db';
import { isDefinitelyTypedPackage, NpmRegistryClient } from '@semvercop/npm-client';
import { createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
  const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (!q || q.length > 214) {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Query parameter "q" (1-214 chars) is required.', requestId),
      { status: 400 },
    );
  }

  let dbResults: Array<{
    name: string;
    category: string | null;
    latestTag: string | null;
    isFlagship: boolean;
    isDefinitelyTyped: boolean;
    source: 'cache';
  }> = [];

  if (process.env.DATABASE_URL) {
    try {
      const driver = process.env.DATABASE_DRIVER === 'neon' ? 'neon' : 'postgres';
      const rows = await searchPackagesInDb(createDb(process.env.DATABASE_URL, driver), q, 15);
      dbResults = rows.map((r) => ({
        name: r.name,
        category: r.category,
        latestTag: r.latestTag,
        isFlagship: r.isFlagship,
        isDefinitelyTyped: r.isDefinitelyTyped,
        source: 'cache' as const,
      }));
    } catch {
      // Fall back cleanly to npm registry search if local DB is offline
    }
  }

  const seen = new Set(dbResults.map((r) => r.name));
  const npmClient = new NpmRegistryClient();
  let registryResults: Array<{
    name: string;
    version: string;
    description: string;
    isDefinitelyTyped: boolean;
    source: 'registry';
  }> = [];

  if (dbResults.length < 10) {
    try {
      const hits = await npmClient.searchPackages(q, 10);
      registryResults = hits
        .filter((h) => !seen.has(h.name))
        .map((h) => ({
          name: h.name,
          version: h.version,
          description: h.description,
          isDefinitelyTyped: isDefinitelyTypedPackage(h.name),
          source: 'registry' as const,
        }));
    } catch {
      if (dbResults.length === 0) {
        return NextResponse.json(
          createErrorEnvelope('INTERNAL_ERROR', 'Registry search temporarily unavailable.', requestId),
          { status: 503 },
        );
      }
    }
  }

  return NextResponse.json({
    query: q,
    results: [
      ...dbResults.map((r) => ({
        name: r.name,
        version: r.latestTag ?? 'unknown',
        description: '',
        category: r.category,
        isFlagship: r.isFlagship,
        isDefinitelyTyped: r.isDefinitelyTyped,
        source: r.source,
      })),
      ...registryResults,
    ],
  });
}
