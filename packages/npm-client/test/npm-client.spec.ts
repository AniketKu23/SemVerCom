import { describe, expect, it, vi } from 'vitest';
import {
  ABBREVIATED_ACCEPT,
  isDefinitelyTypedPackage,
  NpmRegistryClient,
  toDefinitelyTypedName,
} from '../src/index.js';

describe('@semvercop/npm-client', () => {
  it('maps unscoped and scoped packages to DefinitelyTyped @types/* names', () => {
    expect(toDefinitelyTypedName('lodash')).toBe('@types/lodash');
    expect(toDefinitelyTypedName('@tanstack/react-query')).toBe('@types/tanstack__react-query');
    expect(toDefinitelyTypedName('@types/node')).toBeNull();
    expect(isDefinitelyTypedPackage('@types/node')).toBe(true);
  });

  it('sends abbreviated Accept header and reuses ETag on 304 Not Modified', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            name: 'zod',
            'dist-tags': { latest: '4.6.7' },
            versions: { '4.6.7': { version: '4.6.7', dist: { tarball: 'https://registry.npmjs.org/zod/-/zod-4.6.7.tgz' } } },
          }),
          { status: 200, headers: { etag: '"etag-v1"' } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 304, headers: { etag: '"etag-v1"' } }));

    const client = new NpmRegistryClient({ fetchFn: fetchMock });
    const first = await client.fetchPackument('zod', { abbreviated: true });
    expect(first.status).toBe('OK');
    if (first.status === 'OK') {
      expect(first.etag).toBe('"etag-v1"');
    }

    const reqInit = fetchMock.mock.calls[0]?.[1];
    expect((reqInit?.headers as Record<string, string>)['Accept']).toBe(ABBREVIATED_ACCEPT);

    const second = await client.fetchPackument('zod', { abbreviated: true, etag: '"etag-v1"' });
    expect(second).toEqual({ status: 'NOT_MODIFIED', etag: '"etag-v1"' });
    const secondHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(secondHeaders['If-None-Match']).toBe('"etag-v1"');
  });

  it('retries 429 honoring Retry-After backoff', async () => {
    const sleepCalls: number[] = [];
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429, headers: { 'retry-after': '2' } }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ name: 'chalk', 'dist-tags': { latest: '6.0.1' }, versions: {} }), {
          status: 200,
        }),
      );

    const client = new NpmRegistryClient({
      fetchFn: fetchMock,
      sleepFn: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    const res = await client.fetchPackument('chalk');
    expect(res.status).toBe('OK');
    expect(sleepCalls).toEqual([2000]);
  });

  it('looks up sibling @types package cleanly', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ name: '@types/lodash', 'dist-tags': { latest: '4.17.16' }, versions: {} }),
        { status: 200 },
      ),
    );
    const client = new NpmRegistryClient({ fetchFn: fetchMock });
    const sibling = await client.lookupSiblingTypes('lodash');
    expect(sibling).toEqual({ typesPackageName: '@types/lodash', latestVersion: '4.17.16' });
  });
});
