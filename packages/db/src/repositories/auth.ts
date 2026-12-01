import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import { accounts, apiTokens, sessions, users, workspaces } from '../schema/index.js';

export async function upsertGitHubUserWithWorkspace(
  db: SemVerCopDb,
  input: {
    githubId: string;
    username: string;
    email?: string | null;
    avatarUrl?: string | null;
    accessTokenEncrypted?: string | null;
    scope?: string | null;
    role?: 'user' | 'admin';
  },
) {
  return db.transaction(async (tx) => {
    let [user] = await tx
      .select()
      .from(users)
      .where(eq(users.githubId, input.githubId))
      .limit(1);

    if (!user) {
      const [inserted] = await tx
        .insert(users)
        .values({
          githubId: input.githubId,
          username: input.username,
          email: input.email ?? null,
          avatarUrl: input.avatarUrl ?? null,
          role: input.role ?? 'user',
        })
        .returning();
      if (!inserted) throw new Error('Failed to create user');
      user = inserted;
    } else {
      const [updated] = await tx
        .update(users)
        .set({
          username: input.username,
          email: input.email ?? user.email,
          avatarUrl: input.avatarUrl ?? user.avatarUrl,
          ...(input.role === 'admin' ? { role: 'admin' as const } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id))
        .returning();
      if (updated) user = updated;
    }

    const [existingAccount] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, 'github')))
      .limit(1);

    if (!existingAccount) {
      await tx.insert(accounts).values({
        userId: user.id,
        providerId: 'github',
        accountId: input.githubId,
        accessTokenEncrypted: input.accessTokenEncrypted ?? null,
        scope: input.scope ?? null,
      });
    } else if (input.accessTokenEncrypted) {
      await tx
        .update(accounts)
        .set({
          accessTokenEncrypted: input.accessTokenEncrypted,
          scope: input.scope ?? existingAccount.scope,
        })
        .where(eq(accounts.id, existingAccount.id));
    }

    let [workspace] = await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.ownerId, user.id))
      .limit(1);

    if (!workspace) {
      const baseSlug = `${input.username.toLowerCase().replace(/[^a-z0-9-]/g, '-')}-${user.id.slice(0, 8)}`;
      const [ws] = await tx
        .insert(workspaces)
        .values({
          ownerId: user.id,
          name: `${input.username}'s Workspace`,
          slug: baseSlug,
        })
        .returning();
      if (!ws) throw new Error('Failed to create default workspace');
      workspace = ws;
    }

    return { user, workspace };
  });
}

export async function createSessionRecord(
  db: SemVerCopDb,
  input: {
    userId: string;
    token: string;
    expiresAt: Date;
    ipHash?: string | null;
    userAgent?: string | null;
  },
) {
  const [session] = await db
    .insert(sessions)
    .values({
      userId: input.userId,
      token: input.token,
      expiresAt: input.expiresAt,
      ipHash: input.ipHash ?? null,
      userAgent: input.userAgent ?? null,
    })
    .returning();
  return session;
}

export async function findSessionWithUserAndWorkspace(db: SemVerCopDb, token: string) {
  const [session] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!session) return null;

  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user || user.isBlocked) return null;

  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, user.id))
    .limit(1);
  if (!workspace) return null;

  return { session, user, workspace };
}

export async function deleteSessionByToken(db: SemVerCopDb, token: string) {
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function getEncryptedGitHubAccessToken(db: SemVerCopDb, userId: string): Promise<string | null> {
  const [acc] = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, 'github')))
    .limit(1);
  return acc?.accessTokenEncrypted ?? null;
}

export async function createApiTokenRecord(
  db: SemVerCopDb,
  input: {
    workspaceId: string;
    name: string;
    tokenPrefix: string;
    tokenHash: string;
    scopes: string[];
  },
) {
  const [row] = await db
    .insert(apiTokens)
    .values({
      workspaceId: input.workspaceId,
      name: input.name,
      tokenPrefix: input.tokenPrefix,
      tokenHash: input.tokenHash,
      scopes: input.scopes,
    })
    .returning();
  return row;
}

export async function listApiTokensForWorkspace(db: SemVerCopDb, workspaceId: string) {
  return db
    .select({
      id: apiTokens.id,
      workspaceId: apiTokens.workspaceId,
      name: apiTokens.name,
      tokenPrefix: apiTokens.tokenPrefix,
      scopes: apiTokens.scopes,
      lastUsedAt: apiTokens.lastUsedAt,
      revokedAt: apiTokens.revokedAt,
      createdAt: apiTokens.createdAt,
    })
    .from(apiTokens)
    .where(eq(apiTokens.workspaceId, workspaceId))
    .orderBy(desc(apiTokens.createdAt));
}

export async function findActiveApiTokenByHash(db: SemVerCopDb, tokenHash: string) {
  const [tokenRow] = await db
    .select()
    .from(apiTokens)
    .where(and(eq(apiTokens.tokenHash, tokenHash), isNull(apiTokens.revokedAt)))
    .limit(1);
  if (!tokenRow) return null;

  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, tokenRow.workspaceId))
    .limit(1);
  if (!ws) return null;

  const [owner] = await db.select().from(users).where(eq(users.id, ws.ownerId)).limit(1);
  if (!owner || owner.isBlocked) return null;

  await db
    .update(apiTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiTokens.id, tokenRow.id));

  return { token: tokenRow, workspace: ws, user: owner };
}

export async function revokeApiTokenById(
  db: SemVerCopDb,
  tokenId: string,
  workspaceId: string,
): Promise<'REVOKED' | 'NOT_FOUND' | 'FORBIDDEN'> {
  const [existing] = await db
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.id, tokenId))
    .limit(1);
  if (!existing) return 'NOT_FOUND';
  if (existing.workspaceId !== workspaceId) return 'FORBIDDEN';

  await db
    .update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(eq(apiTokens.id, tokenId));
  return 'REVOKED';
}
