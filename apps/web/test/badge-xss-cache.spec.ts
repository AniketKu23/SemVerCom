import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { GET as badgeGet } from '../app/api/badge/[...name]/route';
import {
  getBadgeSvgCached,
  InMemoryBadgeCacheStore,
  renderCompatibilityBadgeSvg,
} from '../modules/scores/badge';

describe('Phase 9 SVG Badge Cache & XML XSS Protection Suite', () => {
  it('escapes XML/XSS characters cleanly in generated SVG badges', () => {
    const svg = renderCompatibilityBadgeSvg({
      pkgName: 'pkg"><script>alert(1)</script>',
      labelText: 'SemVerCop',
      valueText: '95.0%" onload="alert(2)',
      colorHex: '#10b981',
    });

    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('" onload="');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&quot; onload=&quot;');
  });

  it('serves warm badges with 0 DB queries in <50ms and handles unknown packages gracefully', async () => {
    const cache = new InMemoryBadgeCacheStore();
    const mockDbSpy = vi.fn().mockRejectedValue(new Error('DB MUST NOT BE CALLED ON CACHE HIT'));

    // First cold miss (with null DB -> hits unknown/showcase)
    const cold = await getBadgeSvgCached('unknown-pkg-xyz', { db: null, cache });
    expect(cold.cacheHit).toBe(false);
    expect(cold.svg).toContain('unanalyzed');

    // Warm hit with poison DB spy throwing if queried
    const t0 = performance.now();
    const warm = await getBadgeSvgCached('unknown-pkg-xyz', {
      db: { select: mockDbSpy } as never,
      cache,
    });
    const elapsed = performance.now() - t0;

    expect(warm.cacheHit).toBe(true);
    expect(mockDbSpy).not.toHaveBeenCalled();
    expect(elapsed).toBeLessThan(50);

    // HTTP route check for scoped package .svg
    const res = await badgeGet(new NextRequest('http://localhost/api/badge/@tanstack/react-query.svg'), {
      params: Promise.resolve({ name: ['@tanstack', 'react-query.svg'] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/svg+xml');
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
    expect(await res.text()).toContain('91.5%');
  });
});
