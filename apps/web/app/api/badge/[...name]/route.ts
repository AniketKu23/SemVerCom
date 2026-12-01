import { isValidNpmPackageName } from '@semvercop/shared';
import { NextRequest, NextResponse } from 'next/server';
import { getBadgeSvgCached, renderCompatibilityBadgeSvg } from '../../../../modules/scores/badge';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ name: string[] }> },
) {
  const { name } = await context.params;
  const rawJoined = decodeURIComponent(name.join('/'));
  const pkgName = rawJoined.endsWith('.svg') ? rawJoined.slice(0, -4) : rawJoined;

  if (!isValidNpmPackageName(pkgName)) {
    const safeFallback = renderCompatibilityBadgeSvg({
      pkgName: 'invalid-package',
      labelText: 'SemVerCop',
      valueText: 'invalid package',
      colorHex: '#64748b',
    });
    return new NextResponse(safeFallback, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const { svg, cacheHit } = await getBadgeSvgCached(pkgName);
  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      'X-SemVerCop-Badge-Cache': cacheHit ? 'HIT' : 'MISS',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
