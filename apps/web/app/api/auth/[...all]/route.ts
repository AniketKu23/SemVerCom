import { createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  attachSessionCookie,
  authenticateSessionCookie,
  completeGitHubOAuthLogin,
  logoutSession,
  SESSION_COOKIE_NAME,
} from '../../../../lib/auth';
import { getDb } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'semvercop_oauth_state';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ all: string[] }> },
) {
  const { all } = await context.params;
  const subRoute = all.join('/');
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;

  if (subRoute === 'session') {
    const ctx = await authenticateSessionCookie(req);
    return NextResponse.json({ authenticated: Boolean(ctx), session: ctx });
  }

  if (subRoute === 'github') {
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    if (!clientId) {
      return NextResponse.json(
        createErrorEnvelope(
          'VALIDATION_ERROR',
          'GitHub OAuth GITHUB_CLIENT_ID is not configured in this environment.',
          requestId,
        ),
        { status: 400 },
      );
    }

    const state = crypto.randomBytes(16).toString('hex');
    const redirectUri = `${new URL(req.url).origin}/api/auth/callback/github`;
    const ghAuthUrl = new URL('https://github.com/login/oauth/authorize');
    ghAuthUrl.searchParams.set('client_id', clientId);
    ghAuthUrl.searchParams.set('redirect_uri', redirectUri);
    ghAuthUrl.searchParams.set('scope', 'read:user user:email repo');
    ghAuthUrl.searchParams.set('state', state);

    const res = NextResponse.redirect(ghAuthUrl);
    res.cookies.set(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 600,
    });
    return res;
  }

  if (subRoute === 'callback/github') {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const expectedState = req.cookies.get(OAUTH_STATE_COOKIE)?.value;

    if (!code || !state || !expectedState || state !== expectedState) {
      return NextResponse.json(
        createErrorEnvelope('UNAUTHORIZED', 'Invalid GitHub OAuth state parameter.', requestId),
        { status: 401 },
      );
    }

    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return NextResponse.json(
        createErrorEnvelope('INTERNAL_ERROR', 'GitHub OAuth credentials missing.', requestId),
        { status: 500 },
      );
    }

    const redirectUri = `${url.origin}/api/auth/callback/github`;
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenJson.access_token) {
      console.error(
        '[auth/github] token exchange failed:',
        tokenJson.error ?? `http_${tokenRes.status}`,
        tokenJson.error_description ?? '',
      );
      return NextResponse.json(
        createErrorEnvelope(
          'UNAUTHORIZED',
          tokenJson.error
            ? `GitHub token exchange failed (${tokenJson.error}): ${tokenJson.error_description ?? ''}`.trim()
            : 'GitHub token exchange failed.',
          requestId,
        ),
        { status: 401 },
      );
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'User-Agent': 'SemVerCop/1.0',
      },
    });
    if (!userRes.ok) {
      return NextResponse.json(
        createErrorEnvelope('UNAUTHORIZED', 'Failed to fetch GitHub profile.', requestId),
        { status: 401 },
      );
    }
    const ghUser = (await userRes.json()) as {
      id: number;
      login: string;
      email?: string | null;
      avatar_url?: string | null;
    };

    const login = await completeGitHubOAuthLogin(getDb(), {
      githubId: String(ghUser.id),
      username: ghUser.login,
      email: ghUser.email ?? null,
      avatarUrl: ghUser.avatar_url ?? null,
      githubAccessToken: tokenJson.access_token,
      scope: tokenJson.scope ?? 'read:user',
    });

    const redirect = NextResponse.redirect(`${url.origin}/dashboard`);
    attachSessionCookie(redirect, login.rawSessionToken, login.expiresAt);
    redirect.cookies.delete(OAUTH_STATE_COOKIE);
    return redirect;
  }

  return NextResponse.json(
    createErrorEnvelope('NOT_FOUND', `Unknown auth endpoint "${subRoute}"`, requestId),
    { status: 404 },
  );
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ all: string[] }> },
) {
  const { all } = await context.params;
  const subRoute = all.join('/');
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;

  if (subRoute === 'logout') {
    await logoutSession(req);
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  if (subRoute === 'dev-login') {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_LOGIN !== 'true') {
      return NextResponse.json(
        createErrorEnvelope('FORBIDDEN', 'Dev login disabled in production.', requestId),
        { status: 403 },
      );
    }
    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        createErrorEnvelope(
          'VALIDATION_ERROR',
          'Local session database (DATABASE_URL) is not configured in this environment.',
          requestId,
        ),
        { status: 400 },
      );
    }
    let username = 'demo-developer';
    try {
      const body = (await req.json()) as { username?: string };
      if (body?.username && /^[a-zA-Z0-9_-]{2,32}$/.test(body.username)) {
        username = body.username;
      }
    } catch {
      // Optional body
    }

    const login = await completeGitHubOAuthLogin(getDb(), {
      githubId: `dev-${username}`,
      username,
      email: `${username}@example.dev`,
      scope: 'read:user',
    });
    const res = NextResponse.json({
      ok: true,
      user: login.user,
      workspace: login.workspace,
    });
    attachSessionCookie(res, login.rawSessionToken, login.expiresAt);
    return res;
  }

  return NextResponse.json(
    createErrorEnvelope('NOT_FOUND', `Unknown auth endpoint "${subRoute}"`, requestId),
    { status: 404 },
  );
}
