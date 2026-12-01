import { npmPackages, registryPollCursors } from '@semvercop/db';
import type { NpmRegistryClient } from '@semvercop/npm-client';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it, vi } from 'vitest';
import { completeGitHubOAuthLogin } from '../lib/auth';
import { InMemoryQueueCoordinator } from '../lib/queue-coordinator';
import { pollRegistryWatchlistBatch } from '../modules/alerts/service';
import { linkWorkspaceRepo, syncLinkedRepo } from '../modules/repos/service';

describe('Phase 7 Registry Poll Cron & Linked GitHub Repo Sync', () => {
  it('skips scan on 304 ETag and enqueues WATCH_POLL scan when npm publishes new version', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const [pkg304] = await db.insert(npmPackages).values({ name: 'pkg-unchanged' }).returning();
      const [pkgNew] = await db.insert(npmPackages).values({ name: 'pkg-updated' }).returning();

      await db.insert(registryPollCursors).values([
        {
          packageId: pkg304!.id,
          etag: '"etag-1"',
          lastKnownLatest: '1.0.0',
          nextPollAt: new Date(Date.now() - 10_000),
        },
        {
          packageId: pkgNew!.id,
          etag: '"etag-2"',
          lastKnownLatest: '2.0.0',
          nextPollAt: new Date(Date.now() - 10_000),
        },
      ]);

      const mockNpmClient = {
        fetchPackument: vi.fn().mockImplementation(async (name: string) => {
          if (name === 'pkg-unchanged') {
            return { status: 'NOT_MODIFIED', etag: '"etag-1"' };
          }
          return {
            status: 'OK',
            etag: '"etag-3"',
            packument: {
              name: 'pkg-updated',
              'dist-tags': { latest: '2.1.0' },
              versions: { '2.0.0': {}, '2.1.0': {} },
            },
          };
        }),
      } as unknown as NpmRegistryClient;

      const dispatch = vi.fn().mockResolvedValue({ ok: true, dispatched: true });
      const res = await pollRegistryWatchlistBatch(db, {
        coordinator: new InMemoryQueueCoordinator(),
        dispatch,
        npmClient: mockNpmClient,
        appUrl: 'https://semvercop.dev',
      });

      expect(res.polled).toBe(2);
      expect(res.notModifiedCount).toBe(1);
      expect(res.enqueuedCount).toBe(1);
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(dispatch.mock.calls[0]?.[0]).toMatchObject({
        packageName: 'pkg-updated',
        fromVersion: '2.0.0',
        toVersion: '2.1.0',
      });
    } finally {
      await close();
    }
  });

  it('syncs linked GitHub repo via ETag caching and creates lockfile_audits record', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const { user, workspace } = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-repo-1',
        username: 'repo-dev',
        githubAccessToken: 'gho_sync_token',
      });

      const repo = await linkWorkspaceRepo(db, {
        workspaceId: workspace.id,
        repoFullName: 'acme/web-app',
        defaultBranch: 'main',
        manifestPath: 'package.json',
      });

      const fetcher = vi
        .fn()
        .mockResolvedValueOnce({
          status: 'OK',
          content: JSON.stringify({
            name: 'acme-web',
            dependencies: { zod: '^3.23.0' },
          }),
          sha: 'abc123',
          etag: '"gh-etag-1"',
        })
        .mockResolvedValueOnce({ status: 'NOT_MODIFIED' });

      const first = await syncLinkedRepo(db, {
        repoId: repo!.id,
        workspaceId: workspace.id,
        userId: user.id,
        fetcher,
      });
      expect(first.status).toBe('SYNCED');
      if (first.status === 'SYNCED') {
        expect(first.audit.totalDeps).toBe(1);
        expect(first.repo?.lastAuditId).toBe(first.audit.id);
      }

      const second = await syncLinkedRepo(db, {
        repoId: repo!.id,
        workspaceId: workspace.id,
        userId: user.id,
        fetcher,
      });
      expect(second.status).toBe('UNCHANGED');
    } finally {
      await close();
    }
  });
});
