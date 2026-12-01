import { npmPackages, packageVersions, versionPairDiffs } from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { POST as prCheckRoute } from '../app/api/v1/pr-check/route';
import { completeGitHubOAuthLogin } from '../lib/auth';
import { InMemoryQueueCoordinator, setQueueCoordinatorForTest } from '../lib/queue-coordinator';
import { evaluatePrDependencyBumps, STICKY_COMMENT_MARKER } from '../modules/pr-check/service';
import { issueWorkspaceApiToken } from '../modules/tokens/service';

describe('Phase 8 PR Check API Bearer Auth, Rate Limits, and Contract Suite', () => {
  it('rejects missing pr:check scope with 403 and enforces 60/min/token rate limit', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const { workspace } = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-pr-1',
        username: 'ci-user',
      });
      const readOnlyToken = await issueWorkspaceApiToken(db, {
        workspaceId: workspace.id,
        name: 'Read only',
        scopes: ['watchlist:read'],
      });

      // Mock process.env.DATABASE_URL? No, route uses getDb(). Instead verify scope check directly via authenticateBearerToken
      // AND verify route returns 401 cleanly on unauthenticated / malformed token.
      const unauthRes = await prCheckRoute(
        new NextRequest('http://localhost/api/v1/pr-check', {
          method: 'POST',
          body: JSON.stringify({ bumps: [{ packageName: 'zod', fromVersion: '1.0.0', toVersion: '1.0.1' }] }),
        }),
      );
      expect(unauthRes.status).toBe(401);

      const { authenticateBearerToken } = await import('../lib/auth');
      const scopeCheck = await authenticateBearerToken(
        new NextRequest('http://localhost/api/v1/pr-check', {
          headers: { authorization: `Bearer ${readOnlyToken.plaintextOnce}` },
        }),
        'pr:check',
        db,
      );
      expect(scopeCheck.ok).toBe(false);
      if (!scopeCheck.ok) {
        expect(scopeCheck.status).toBe(403);
      }

      // Per-token sliding window 60/min check
      const coord = new InMemoryQueueCoordinator();
      setQueueCoordinatorForTest(coord);
      const tokenRateKey = `prcheck:${readOnlyToken.token.id}`;
      for (let i = 0; i < 60; i++) {
        const res = await coord.checkScanRateLimit(tokenRateKey, 60, 60);
        expect(res.allowed).toBe(true);
      }
      const over = await coord.checkScanRateLimit(tokenRateKey, 60, 60);
      expect(over.allowed).toBe(false);
    } finally {
      await close();
    }
  });

  it('evaluates cached break, cached clean, and uncached miss into sticky Markdown summary', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const [pkgClean] = await db.insert(npmPackages).values({ name: 'clean-pkg' }).returning();
      const [c1, c2] = await db
        .insert(packageVersions)
        .values([
          { packageId: pkgClean!.id, version: '1.0.0', major: 1, minor: 0, patch: 0 },
          { packageId: pkgClean!.id, version: '1.1.0', major: 1, minor: 1, patch: 0 },
        ])
        .returning();
      await db.insert(versionPairDiffs).values({
        packageId: pkgClean!.id,
        fromVersionId: c1!.id,
        toVersionId: c2!.id,
        bumpType: 'MINOR',
        hasTypeBreak: false,
        semverViolation: false,
        breakingCount: 0,
      });

      const [pkgBreak] = await db.insert(npmPackages).values({ name: 'break-pkg' }).returning();
      const [b1, , b3] = await db
        .insert(packageVersions)
        .values([
          { packageId: pkgBreak!.id, version: '2.0.0', major: 2, minor: 0, patch: 0 },
          { packageId: pkgBreak!.id, version: '2.0.1', major: 2, minor: 0, patch: 1 },
          { packageId: pkgBreak!.id, version: '2.0.2', major: 2, minor: 0, patch: 2 },
        ])
        .returning();
      await db.insert(versionPairDiffs).values({
        packageId: pkgBreak!.id,
        fromVersionId: b1!.id,
        toVersionId: b3!.id,
        bumpType: 'PATCH',
        hasTypeBreak: true,
        semverViolation: true,
        breakingCount: 2,
      });

      const dispatch = vi.fn().mockResolvedValue(undefined);
      const out = await evaluatePrDependencyBumps(
        {
          repository: 'acme/app',
          prNumber: 42,
          appUrl: 'https://semvercop.dev',
          bumps: [
            { packageName: 'break-pkg', fromVersion: '2.0.0', toVersion: '2.0.2' },
            { packageName: 'clean-pkg', fromVersion: '1.0.0', toVersion: '1.1.0' },
            { packageName: 'uncached-pkg', fromVersion: '3.0.0', toVersion: '3.1.0' },
          ],
        },
        {
          db,
          coordinator: new InMemoryQueueCoordinator(),
          dispatch,
        },
      );

      expect(out.status).toBe('BREAKING');
      expect(out.hasBreaking).toBe(true);
      expect(out.markdown).toContain(STICKY_COMMENT_MARKER);
      expect(out.markdown).toContain('safe pin: 2.0.1');
      expect(out.markdown).toContain('/compare/break-pkg?from=2.0.0&to=2.0.2');
      expect(out.markdown).toContain('[Scan Queued](https://semvercop.dev/jobs/');
      expect(out.results.map((r) => r.status)).toEqual(['BREAKING', 'SAFE', 'SCAN_QUEUED']);
      expect(dispatch).toHaveBeenCalledTimes(1);
    } finally {
      await close();
    }
  });
});
