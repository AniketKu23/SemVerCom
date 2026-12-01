import { createInMemoryTestDb } from '@semvercop/db/testing';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import {
  authenticateBearerToken,
  completeGitHubOAuthLogin,
  sha256Hex,
} from '../lib/auth';
import { decryptSecret } from '../lib/crypto-secrets';
import { issueWorkspaceApiToken, revokeWorkspaceToken } from '../modules/tokens/service';
import {
  addPackageToWorkspaceWatchlist,
  createWorkspaceWatchlist,
} from '../modules/watchlists/service';

describe('Phase 7 Auth, Scoped Tokens & Workspace IDOR Suite', () => {
  it('auto-creates workspace on GitHub login, hashes tokens at rest, rejects revoked tokens 401, and blocks cross-workspace IDOR', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const userA = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-101',
        username: 'alice',
        email: 'alice@example.dev',
        githubAccessToken: 'gho_super_secret_token_a',
      });
      expect(userA.workspace.name).toBe("alice's Workspace");

      // Verify OAuth access token encrypted via AES-256-GCM at rest
      const accountsRows = await db.query.accounts.findMany();
      expect(accountsRows[0]?.accessTokenEncrypted).toBeTruthy();
      expect(accountsRows[0]?.accessTokenEncrypted).not.toContain('gho_super_secret_token_a');
      expect(decryptSecret(accountsRows[0]!.accessTokenEncrypted!)).toBe('gho_super_secret_token_a');

      const userB = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-202',
        username: 'bob',
        email: 'bob@example.dev',
      });

      // Issue svc_live_* token for User A
      const issued = await issueWorkspaceApiToken(db, {
        workspaceId: userA.workspace.id,
        name: 'CI PR Check',
        scopes: ['pr:check'],
      });
      expect(issued.plaintextOnce.startsWith('svc_live_')).toBe(true);

      const dbTokens = await db.query.apiTokens.findMany();
      expect(dbTokens[0]?.tokenHash).toBe(sha256Hex(issued.plaintextOnce));
      expect(dbTokens[0]?.tokenHash).not.toBe(issued.plaintextOnce);

      // Valid Bearer token authenticates cleanly
      const okReq = new NextRequest('http://localhost/api/v1/pr-check', {
        headers: { authorization: `Bearer ${issued.plaintextOnce}` },
      });
      const authOk = await authenticateBearerToken(okReq, 'pr:check', db);
      expect(authOk.ok).toBe(true);

      // Cross-workspace revoke by User B must be FORBIDDEN
      const idorRevoke = await revokeWorkspaceToken(db, issued.token.id, userB.workspace.id);
      expect(idorRevoke).toBe('FORBIDDEN');

      // Revoke by User A succeeds -> token immediately rejected 401
      const ownerRevoke = await revokeWorkspaceToken(db, issued.token.id, userA.workspace.id);
      expect(ownerRevoke).toBe('REVOKED');
      const authAfterRevoke = await authenticateBearerToken(okReq, 'pr:check', db);
      expect(authAfterRevoke.ok).toBe(false);
      if (!authAfterRevoke.ok) {
        expect(authAfterRevoke.status).toBe(401);
      }

      // User B cannot add packages to User A watchlist (IDOR -> FORBIDDEN)
      const wlA = await createWorkspaceWatchlist(db, {
        workspaceId: userA.workspace.id,
        name: 'Alice Deps',
        severityThreshold: 'HIGH_ONLY',
      });
      const idorPkg = await addPackageToWorkspaceWatchlist(db, {
        watchlistId: wlA!.id,
        workspaceId: userB.workspace.id,
        packageName: 'zod',
      });
      expect(idorPkg.status).toBe('FORBIDDEN');

      // Watchlist 50-package cap enforced
      for (let i = 0; i < 50; i++) {
        const added = await addPackageToWorkspaceWatchlist(db, {
          watchlistId: wlA!.id,
          workspaceId: userA.workspace.id,
          packageName: `pkg-wl-${i}`,
        });
        expect(added.status).toBe('ADDED');
      }
      const overCap = await addPackageToWorkspaceWatchlist(db, {
        watchlistId: wlA!.id,
        workspaceId: userA.workspace.id,
        packageName: 'pkg-wl-51',
      });
      expect(overCap.status).toBe('LIMIT_EXCEEDED');
    } finally {
      await close();
    }
  });
});
