import {
  findSessionWithUserAndWorkspace,
  listApiTokensForWorkspace,
  listDeliveriesForWorkspace,
  listLinkedReposForWorkspace,
  listSavedAuditsForWorkspace,
  listWatchlistsForWorkspace,
} from '@semvercop/db';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { DashboardClient } from '../../components/DashboardClient';
import { SESSION_COOKIE_NAME, sha256Hex } from '../../lib/auth';
import { getDb } from '../../lib/db';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || !process.env.DATABASE_URL) {
    redirect('/login');
  }

  const db = getDb();
  const ctx = await findSessionWithUserAndWorkspace(db, sha256Hex(rawToken));
  if (!ctx) {
    redirect('/login');
  }

  const [watchlists, repos, tokens, audits, deliveries] = await Promise.all([
    listWatchlistsForWorkspace(db, ctx.workspace.id),
    listLinkedReposForWorkspace(db, ctx.workspace.id),
    listApiTokensForWorkspace(db, ctx.workspace.id),
    listSavedAuditsForWorkspace(db, ctx.workspace.id),
    listDeliveriesForWorkspace(db, ctx.workspace.id),
  ]);

  return (
    <DashboardClient
      user={ctx.user}
      workspace={ctx.workspace}
      initialWatchlists={watchlists.map((w) => ({
        id: w.id,
        name: w.name,
        severityThreshold: w.severityThreshold,
        items: w.items.map((i) => ({
          itemId: i.itemId,
          packageName: i.packageName,
          latestTag: i.latestTag,
        })),
        alertRules: w.alertRules.map((r) => ({
          id: r.id,
          channel: r.channel,
          target: r.target,
          isActive: r.isActive,
        })),
      }))}
      initialRepos={repos.map((r) => ({
        id: r.id,
        repoFullName: r.repoFullName,
        defaultBranch: r.defaultBranch,
        manifestPath: r.manifestPath,
        lastAuditId: r.lastAuditId,
        lastSyncedAt: r.lastSyncedAt ? r.lastSyncedAt.toISOString() : null,
      }))}
      initialTokens={tokens.map((t) => ({
        id: t.id,
        name: t.name,
        tokenPrefix: t.tokenPrefix,
        scopes: t.scopes,
        revokedAt: t.revokedAt ? t.revokedAt.toISOString() : null,
      }))}
      initialAudits={audits.map((a) => ({
        id: a.id,
        source: a.source,
        totalDeps: a.totalDeps,
        riskyInRangeCount: a.riskyInRangeCount,
        createdAt: a.createdAt.toISOString(),
      }))}
      initialDeliveries={deliveries.map((d) => ({
        id: d.id,
        channel: d.channel,
        target: d.target,
        status: d.status,
        errorMessage: d.errorMessage,
        createdAt: d.createdAt.toISOString(),
      }))}
    />
  );
}
