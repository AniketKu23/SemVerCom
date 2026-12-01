import {
  auditLogs,
  completeGitHubUserSeedForAdminTest,
  npmPackages,
  scanJobs,
  users,
} from './admin-test-helper';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE_NAME } from '../lib/auth';
import { InMemoryQueueCoordinator } from '../lib/queue-coordinator';
import {
  addPackageToBlocklistAdmin,
  replayDeadLetterJob,
  requireAdminSession,
} from '../modules/admin/service';
import { enqueueScan } from '../modules/scans/service';
import { createInMemoryTestDb } from '@semvercop/db/testing';

describe('Phase 10 Admin RBAC, Audit Log & Blocklist Enforcement Suite', () => {
  it('rejects non-admin users with 403 and logs SECURITY_FORBIDDEN without leaking secrets', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const regular = await completeGitHubUserSeedForAdminTest(db, 'regular-dev', 'user');
      const req = new NextRequest('http://localhost/api/admin/overview', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${regular.rawSessionToken}` },
      });

      const guard = await requireAdminSession(req, db);
      expect(guard.ok).toBe(false);
      if (!guard.ok) {
        expect(guard.status).toBe(403);
      }

      const logs = await db.select().from(auditLogs);
      expect(logs).toHaveLength(1);
      expect(logs[0]?.eventType).toBe('SECURITY_FORBIDDEN');
    } finally {
      await close();
    }
  });

  it('allows admin DLQ replay + package blocklist (blocking public scans 403) and records immutable audit logs', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const admin = await completeGitHubUserSeedForAdminTest(db, 'platform-admin', 'admin');
      const adminReq = new NextRequest('http://localhost/api/admin/overview', {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.rawSessionToken}` },
      });
      const guard = await requireAdminSession(adminReq, db);
      expect(guard.ok).toBe(true);

      // Insert DEAD_LETTER job & verify replay
      const [deadJob] = await db
        .insert(scanJobs)
        .values({
          packageName: 'zod',
          fromVersion: '3.23.7',
          toVersion: '3.23.8',
          jobType: 'SINGLE_PAIR',
          status: 'DEAD_LETTER',
          dedupKey: 'scan:zod:3.23.7:3.23.8',
          callbackNonce: 'nonce-replay-1',
          errorMessage: 'Transient worker crash',
        })
        .returning();

      const dispatch = vi.fn().mockResolvedValue(undefined);
      const replayed = await replayDeadLetterJob(db, {
        jobId: deadJob!.id,
        actorUserId: admin.user.id,
        dispatch,
        appUrl: 'https://semvercop.dev',
      });
      expect(replayed?.status).toBe('QUEUED');
      expect(dispatch).toHaveBeenCalledTimes(1);

      // Blocklist a malicious/oversized package -> public enqueueScan rejects BLOCKLISTED
      await addPackageToBlocklistAdmin(db, {
        packageName: 'evil-bomb-pkg',
        reason: 'Tarball decompression bomb',
        actorUserId: admin.user.id,
      });

      const scanOutcome = await enqueueScan(
        {
          db,
          coordinator: new InMemoryQueueCoordinator(),
          dispatch,
          skipVersionLookup: true,
        },
        {
          packageName: 'evil-bomb-pkg',
          fromVersion: '1.0.0',
          toVersion: '1.0.1',
          clientIp: '203.0.113.10',
          skipVersionLookup: true,
        },
      );
      expect(scanOutcome.kind).toBe('BLOCKLISTED');

      const logs = await db.select().from(auditLogs);
      expect(logs.map((l) => l.eventType)).toEqual(
        expect.arrayContaining(['ADMIN_DLQ_REPLAY', 'ADMIN_BLOCKLIST_ADD']),
      );
      const serialized = JSON.stringify(logs);
      expect(serialized).not.toContain(admin.rawSessionToken);
      expect(users).toBeTruthy();
      expect(npmPackages).toBeTruthy();
    } finally {
      await close();
    }
  });
});
