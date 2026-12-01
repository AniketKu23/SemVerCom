import { describe, expect, it, vi } from 'vitest';
import {
  parsePackageJsonUnifiedDiff,
  PR_CHECK_MARKER,
  runPrCheckAction,
} from '../src/index.js';

describe('@semvercop/pr-check-action', () => {
  it('parses unified package.json git diff and skips non-registry workspace specifiers', () => {
    const sampleDiff = `
diff --git a/package.json b/package.json
index 111..222 100644
--- a/package.json
+++ b/package.json
@@ -4,5 +4,5 @@
   "dependencies": {
-    "zod": "^3.23.7",
+    "zod": "^3.23.8",
-    "@tanstack/react-query": "~5.51.0",
+    "@tanstack/react-query": "~5.51.1",
-    "@repo/shared": "workspace:*",
+    "@repo/shared": "workspace:^1.0.0"
   }
`;
    const bumps = parsePackageJsonUnifiedDiff(sampleDiff);
    expect(bumps).toEqual([
      { packageName: 'zod', fromVersion: '3.23.7', toVersion: '3.23.8' },
      { packageName: '@tanstack/react-query', fromVersion: '5.51.0', toVersion: '5.51.1' },
    ]);
  });

  it('posts a new sticky PR comment and updates it on subsequent runs', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    let existingComments: Array<{ id: number; body: string }> = [];

    const mockFetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const urlStr = String(url);
      const method = init?.method ?? 'GET';
      calls.push({ url: urlStr, method, body: init?.body ? String(init.body) : undefined });

      if (urlStr.endsWith('/api/v1/pr-check')) {
        return new Response(
          JSON.stringify({
            status: 'BREAKING',
            hasBreaking: true,
            markdown: `${PR_CHECK_MARKER}\n### Breaking detected in zod`,
          }),
          { status: 200 },
        );
      }
      if (urlStr.includes('/issues/7/comments') && method === 'GET') {
        return new Response(JSON.stringify(existingComments), { status: 200 });
      }
      if (urlStr.includes('/issues/7/comments') && method === 'POST') {
        existingComments = [{ id: 999, body: `${PR_CHECK_MARKER}\ninitial` }];
        return new Response(JSON.stringify({ id: 999 }), { status: 201 });
      }
      if (urlStr.includes('/issues/comments/999') && method === 'PATCH') {
        return new Response(JSON.stringify({ id: 999 }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    }) as unknown as typeof fetch;

    const diff = `- "zod": "^3.23.7",\n+ "zod": "^3.23.8",`;

    const first = await runPrCheckAction({
      diffText: diff,
      apiUrl: 'https://semvercop.dev',
      semvercopToken: 'svc_live_test',
      repoFullName: 'acme/web',
      prNumber: 7,
      githubToken: 'ghs_test',
      fetchImpl: mockFetch,
    });
    expect(first.commentAction).toBe('created');

    const second = await runPrCheckAction({
      diffText: diff,
      apiUrl: 'https://semvercop.dev',
      semvercopToken: 'svc_live_test',
      repoFullName: 'acme/web',
      prNumber: 7,
      githubToken: 'ghs_test',
      fetchImpl: mockFetch,
    });
    expect(second.commentAction).toBe('updated');
  });
});
