import { auditLogs, npmPackages, scanJobs, users, type SemVerCopDb } from '@semvercop/db';
import { createSessionRecord, upsertGitHubUserWithWorkspace } from '@semvercop/db';
import crypto from 'node:crypto';
import { sha256Hex } from '../lib/auth';

export { auditLogs, npmPackages, scanJobs, users };

export async function completeGitHubUserSeedForAdminTest(
  db: SemVerCopDb,
  username: string,
  role: 'user' | 'admin',
) {
  const { user, workspace } = await upsertGitHubUserWithWorkspace(db, {
    githubId: `gh-${username}`,
    username,
    email: `${username}@example.dev`,
  });
  if (role === 'admin') {
    const { promoteUserToAdminForTest } = await import('@semvercop/db/testing');
    await promoteUserToAdminForTest(db, user.id);
  }

  const rawSessionToken = crypto.randomBytes(24).toString('base64url');
  await createSessionRecord(db, {
    userId: user.id,
    token: sha256Hex(rawSessionToken),
    expiresAt: new Date(Date.now() + 3600_000),
  });

  return { user, workspace, rawSessionToken };
}
