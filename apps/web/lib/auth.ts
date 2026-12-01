import {
  createSessionRecord,
  deleteSessionByToken,
  findActiveApiTokenByHash,
  findSessionWithUserAndWorkspace,
  upsertGitHubUserWithWorkspace,
  type SemVerCopDb,
} from '@semvercop/db';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { encryptSecret } from './crypto-secrets';
import { getDb } from './db';

export const SESSION_COOKIE_NAME = 'semvercop_session';

export interface AuthContext {
  user: {
    id: string;
    githubId: string;
    username: string;
    email: string | null;
    avatarUrl: string | null;
    role: 'user' | 'admin';
  };
  workspace: {
    id: string;
    ownerId: string;
    name: string;
    slug: string;
  };
  authType: 'session' | 'bearer';
  tokenScopes?: string[];
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function authenticateSessionCookie(
  req: NextRequest,
  db?: SemVerCopDb,
): Promise<AuthContext | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const effectiveDb = db ?? (process.env.DATABASE_URL ? getDb() : null);
  if (!effectiveDb) return null;

  const found = await findSessionWithUserAndWorkspace(effectiveDb, sha256Hex(token));
  if (!found) return null;

  return {
    user: {
      id: found.user.id,
      githubId: found.user.githubId,
      username: found.user.username,
      email: found.user.email,
      avatarUrl: found.user.avatarUrl,
      role: found.user.role,
    },
    workspace: {
      id: found.workspace.id,
      ownerId: found.workspace.ownerId,
      name: found.workspace.name,
      slug: found.workspace.slug,
    },
    authType: 'session',
  };
}

export async function authenticateBearerToken(
  req: NextRequest,
  requiredScope?: string,
  db?: SemVerCopDb,
): Promise<{ ok: true; ctx: AuthContext; tokenId: string } | { ok: false; status: 401 | 403; message: string }> {
  const header = req.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Missing Bearer token.' };
  }
  const plaintext = header.slice('Bearer '.length).trim();
  if (!plaintext.startsWith('svc_live_')) {
    return { ok: false, status: 401, message: 'Malformed API token format.' };
  }

  const effectiveDb = db ?? (process.env.DATABASE_URL ? getDb() : null);
  if (!effectiveDb) {
    return { ok: false, status: 401, message: 'Authentication store unavailable.' };
  }

  const found = await findActiveApiTokenByHash(effectiveDb, sha256Hex(plaintext));
  if (!found) {
    return { ok: false, status: 401, message: 'Invalid or revoked API token.' };
  }

  if (requiredScope && !found.token.scopes.includes(requiredScope)) {
    return {
      ok: false,
      status: 403,
      message: `API token missing required scope "${requiredScope}".`,
    };
  }

  return {
    ok: true,
    tokenId: found.token.id,
    ctx: {
      user: {
        id: found.user.id,
        githubId: found.user.githubId,
        username: found.user.username,
        email: found.user.email,
        avatarUrl: found.user.avatarUrl,
        role: found.user.role,
      },
      workspace: {
        id: found.workspace.id,
        ownerId: found.workspace.ownerId,
        name: found.workspace.name,
        slug: found.workspace.slug,
      },
      authType: 'bearer',
      tokenScopes: found.token.scopes,
    },
  };
}

export async function completeGitHubOAuthLogin(
  db: SemVerCopDb,
  profile: {
    githubId: string;
    username: string;
    email?: string | null;
    avatarUrl?: string | null;
    githubAccessToken?: string | null;
    scope?: string | null;
    ipHash?: string | null;
    userAgent?: string | null;
  },
) {
  const accessTokenEncrypted = profile.githubAccessToken
    ? encryptSecret(profile.githubAccessToken)
    : null;

  const adminIds = (process.env.ADMIN_GITHUB_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const role: 'user' | 'admin' = adminIds.includes(profile.githubId) ? 'admin' : 'user';

  const { user, workspace } = await upsertGitHubUserWithWorkspace(db, {
    githubId: profile.githubId,
    username: profile.username,
    email: profile.email ?? null,
    avatarUrl: profile.avatarUrl ?? null,
    accessTokenEncrypted,
    scope: profile.scope ?? null,
    role,
  });

  const rawSessionToken = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  await createSessionRecord(db, {
    userId: user.id,
    token: sha256Hex(rawSessionToken),
    expiresAt,
    ipHash: profile.ipHash ?? null,
    userAgent: profile.userAgent ?? null,
  });

  return { rawSessionToken, expiresAt, user, workspace };
}

export function attachSessionCookie(res: NextResponse, rawSessionToken: string, expiresAt: Date) {
  res.cookies.set(SESSION_COOKIE_NAME, rawSessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export async function logoutSession(req: NextRequest, db?: SemVerCopDb) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const effectiveDb = db ?? (process.env.DATABASE_URL ? getDb() : null);
    if (effectiveDb) {
      await deleteSessionByToken(effectiveDb, sha256Hex(token));
    }
  }
}
