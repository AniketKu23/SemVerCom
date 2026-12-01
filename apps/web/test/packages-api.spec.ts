import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@semvercop/db', () => ({
  createDb: vi.fn(() => ({})),
  searchPackagesInDb: vi.fn(async () => [
    {
      name: 'zod',
      category: 'Validation',
      latestTag: '4.6.7',
      isFlagship: true,
      isDefinitelyTyped: false,
    },
  ]),
  getPackageDetailFromDb: vi.fn(async () => null),
}));

vi.mock('@semvercop/npm-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@semvercop/npm-client')>();
  return {
    ...actual,
    NpmRegistryClient: vi.fn().mockImplementation(() => ({
      searchPackages: vi.fn(async () => [
        { name: 'zod-to-ts', version: '1.2.0', description: 'Convert zod' },
      ]),
      fetchPackument: vi.fn(async (pkgName: string) => ({
        status: 'OK',
        etag: '"etag-1"',
        packument: {
          name: pkgName,
          'dist-tags': { latest: '5.108.4' },
          versions: {
            '5.108.4': { version: '5.108.4', types: 'build/modern/index.d.ts', dist: { tarball: 'https://registry.npmjs.org/x.tgz' } },
          },
        },
      })),
    })),
  };
});

import { GET as searchGet } from '../app/api/packages/search/route';
import { GET as detailGet } from '../app/api/packages/[...name]/route';

describe('Packages API routes', () => {
  it('returns 400 on missing search query', async () => {
    const req = new NextRequest('http://localhost:3000/api/packages/search');
    const res = await searchGet(req);
    expect(res.status).toBe(400);
  });

  it('returns merged DB + registry search hits for valid query', async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    const req = new NextRequest('http://localhost:3000/api/packages/search?q=zod');
    const res = await searchGet(req);
    const body = (await res.json()) as { results: Array<{ name: string }> };
    expect(res.status).toBe(200);
    expect(body.results.map((r) => r.name)).toContain('zod');
    expect(body.results.map((r) => r.name)).toContain('zod-to-ts');
  });

  it('returns 400 on invalid npm package name and 200 for scoped package detail', async () => {
    const badReq = new NextRequest('http://localhost:3000/api/packages/INVALID_UPPER');
    const badRes = await detailGet(badReq, { params: Promise.resolve({ name: ['INVALID_UPPER'] }) });
    expect(badRes.status).toBe(400);

    const goodReq = new NextRequest('http://localhost:3000/api/packages/@tanstack/react-query');
    const goodRes = await detailGet(goodReq, {
      params: Promise.resolve({ name: ['@tanstack', 'react-query'] }),
    });
    const json = (await goodRes.json()) as { package: { name: string } };
    expect(goodRes.status).toBe(200);
    expect(json.package.name).toBe('@tanstack/react-query');
  });
});
