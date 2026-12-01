import { and, count, desc, eq, lte } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  alertDeliveries,
  alertRules,
  linkedRepos,
  lockfileAudits,
  npmPackages,
  registryPollCursors,
  watchlistItems,
  watchlists,
} from '../schema/index.js';

export const MAX_PACKAGES_PER_WATCHLIST = 50;

export async function createWatchlist(
  db: SemVerCopDb,
  input: {
    workspaceId: string;
    name: string;
    severityThreshold?: 'HIGH_ONLY' | 'HIGH_AND_MANIFEST' | 'ALL';
  },
) {
  const [wl] = await db
    .insert(watchlists)
    .values({
      workspaceId: input.workspaceId,
      name: input.name,
      severityThreshold: input.severityThreshold ?? 'HIGH_ONLY',
    })
    .returning();
  return wl;
}

export async function listWatchlistsForWorkspace(db: SemVerCopDb, workspaceId: string) {
  const lists = await db
    .select()
    .from(watchlists)
    .where(eq(watchlists.workspaceId, workspaceId))
    .orderBy(desc(watchlists.createdAt));

  return Promise.all(
    lists.map(async (wl) => {
      const items = await db
        .select({
          itemId: watchlistItems.id,
          packageId: npmPackages.id,
          packageName: npmPackages.name,
          latestTag: npmPackages.latestTag,
          createdAt: watchlistItems.createdAt,
        })
        .from(watchlistItems)
        .innerJoin(npmPackages, eq(watchlistItems.packageId, npmPackages.id))
        .where(eq(watchlistItems.watchlistId, wl.id));

      const rules = await db
        .select({
          id: alertRules.id,
          channel: alertRules.channel,
          target: alertRules.target,
          isActive: alertRules.isActive,
          consecutiveFailures: alertRules.consecutiveFailures,
          createdAt: alertRules.createdAt,
        })
        .from(alertRules)
        .where(eq(alertRules.watchlistId, wl.id));

      return { ...wl, items, alertRules: rules };
    }),
  );
}

export async function getWatchlistOwnedByWorkspace(
  db: SemVerCopDb,
  watchlistId: string,
  workspaceId: string,
): Promise<{ status: 'OK'; watchlist: typeof watchlists.$inferSelect } | { status: 'NOT_FOUND' | 'FORBIDDEN' }> {
  const [wl] = await db
    .select()
    .from(watchlists)
    .where(eq(watchlists.id, watchlistId))
    .limit(1);
  if (!wl) return { status: 'NOT_FOUND' };
  if (wl.workspaceId !== workspaceId) return { status: 'FORBIDDEN' };
  return { status: 'OK', watchlist: wl };
}

export async function addPackageToWatchlist(
  db: SemVerCopDb,
  input: {
    watchlistId: string;
    workspaceId: string;
    packageName: string;
  },
) {
  const own = await getWatchlistOwnedByWorkspace(db, input.watchlistId, input.workspaceId);
  if (own.status !== 'OK') return { status: own.status } as const;

  const [existingCount] = await db
    .select({ value: count() })
    .from(watchlistItems)
    .where(eq(watchlistItems.watchlistId, input.watchlistId));
  if (Number(existingCount?.value ?? 0) >= MAX_PACKAGES_PER_WATCHLIST) {
    return { status: 'LIMIT_EXCEEDED' } as const;
  }

  let [pkg] = await db
    .select()
    .from(npmPackages)
    .where(eq(npmPackages.name, input.packageName))
    .limit(1);
  if (!pkg) {
    const scope = input.packageName.startsWith('@')
      ? (input.packageName.split('/')[0] ?? null)
      : null;
    const [inserted] = await db
      .insert(npmPackages)
      .values({
        name: input.packageName,
        scope,
        isDefinitelyTyped: input.packageName.startsWith('@types/'),
      })
      .returning();
    if (!inserted) throw new Error('Failed to upsert npm package');
    pkg = inserted;
  }

  await db
    .insert(watchlistItems)
    .values({
      watchlistId: input.watchlistId,
      packageId: pkg.id,
    })
    .onConflictDoNothing();

  await db
    .insert(registryPollCursors)
    .values({
      packageId: pkg.id,
      priority: 5,
      nextPollAt: new Date(),
    })
    .onConflictDoNothing();

  return { status: 'ADDED', package: pkg } as const;
}

export async function removePackageFromWatchlist(
  db: SemVerCopDb,
  watchlistId: string,
  workspaceId: string,
  packageName: string,
) {
  const own = await getWatchlistOwnedByWorkspace(db, watchlistId, workspaceId);
  if (own.status !== 'OK') return own.status;

  const [pkg] = await db
    .select()
    .from(npmPackages)
    .where(eq(npmPackages.name, packageName))
    .limit(1);
  if (!pkg) return 'NOT_FOUND';

  await db
    .delete(watchlistItems)
    .where(and(eq(watchlistItems.watchlistId, watchlistId), eq(watchlistItems.packageId, pkg.id)));
  return 'OK';
}

export async function createAlertRule(
  db: SemVerCopDb,
  input: {
    watchlistId: string;
    workspaceId: string;
    channel: 'RESEND_EMAIL' | 'WEBHOOK';
    target: string;
    webhookSecretEncrypted?: string | null;
  },
) {
  const own = await getWatchlistOwnedByWorkspace(db, input.watchlistId, input.workspaceId);
  if (own.status !== 'OK') return { status: own.status } as const;

  const [rule] = await db
    .insert(alertRules)
    .values({
      watchlistId: input.watchlistId,
      channel: input.channel,
      target: input.target,
      webhookSecretEncrypted: input.webhookSecretEncrypted ?? null,
      isActive: true,
    })
    .returning();
  return { status: 'CREATED', rule } as const;
}

export async function getAlertRuleById(db: SemVerCopDb, ruleId: string) {
  const [rule] = await db.select().from(alertRules).where(eq(alertRules.id, ruleId)).limit(1);
  return rule ?? null;
}

export async function recordAlertDeliveryAttempt(
  db: SemVerCopDb,
  input: {
    ruleId: string;
    diffId: string;
    status: 'SENT' | 'QUOTA_DEFERRED' | 'FAILED' | 'PENDING';
    providerMessageId?: string | null;
    errorMessage?: string | null;
  },
) {
  const inserted = await db
    .insert(alertDeliveries)
    .values({
      ruleId: input.ruleId,
      diffId: input.diffId,
      status: input.status,
      providerMessageId: input.providerMessageId ?? null,
      errorMessage: input.errorMessage ?? null,
      sentAt: input.status === 'SENT' ? new Date() : null,
    })
    .onConflictDoNothing()
    .returning();

  return {
    inserted: inserted.length > 0,
    delivery: inserted[0] ?? null,
  };
}

export async function listDeliveriesForWorkspace(db: SemVerCopDb, workspaceId: string) {
  return db
    .select({
      id: alertDeliveries.id,
      ruleId: alertDeliveries.ruleId,
      diffId: alertDeliveries.diffId,
      channel: alertRules.channel,
      target: alertRules.target,
      status: alertDeliveries.status,
      errorMessage: alertDeliveries.errorMessage,
      createdAt: alertDeliveries.createdAt,
    })
    .from(alertDeliveries)
    .innerJoin(alertRules, eq(alertDeliveries.ruleId, alertRules.id))
    .innerJoin(watchlists, eq(alertRules.watchlistId, watchlists.id))
    .where(eq(watchlists.workspaceId, workspaceId))
    .orderBy(desc(alertDeliveries.createdAt))
    .limit(50);
}

export async function upsertLinkedRepo(
  db: SemVerCopDb,
  input: {
    workspaceId: string;
    repoFullName: string;
    defaultBranch?: string;
    manifestPath?: string;
  },
) {
  const [existing] = await db
    .select()
    .from(linkedRepos)
    .where(
      and(
        eq(linkedRepos.workspaceId, input.workspaceId),
        eq(linkedRepos.repoFullName, input.repoFullName),
        eq(linkedRepos.manifestPath, input.manifestPath ?? 'package.json'),
      ),
    )
    .limit(1);
  if (existing) return existing;

  const [row] = await db
    .insert(linkedRepos)
    .values({
      workspaceId: input.workspaceId,
      repoFullName: input.repoFullName,
      defaultBranch: input.defaultBranch ?? 'main',
      manifestPath: input.manifestPath ?? 'package.json',
    })
    .returning();
  return row;
}

export async function listLinkedReposForWorkspace(db: SemVerCopDb, workspaceId: string) {
  return db
    .select()
    .from(linkedRepos)
    .where(eq(linkedRepos.workspaceId, workspaceId))
    .orderBy(desc(linkedRepos.createdAt));
}

export async function getLinkedRepoOwnedByWorkspace(
  db: SemVerCopDb,
  repoId: string,
  workspaceId: string,
) {
  const [repo] = await db
    .select()
    .from(linkedRepos)
    .where(eq(linkedRepos.id, repoId))
    .limit(1);
  if (!repo) return { status: 'NOT_FOUND' as const };
  if (repo.workspaceId !== workspaceId) return { status: 'FORBIDDEN' as const };
  return { status: 'OK' as const, repo };
}

export async function updateLinkedRepoSyncResult(
  db: SemVerCopDb,
  repoId: string,
  input: { lastAuditId: string | null; lastCommitSha: string | null },
) {
  const [updated] = await db
    .update(linkedRepos)
    .set({
      lastAuditId: input.lastAuditId,
      lastCommitSha: input.lastCommitSha,
      lastSyncedAt: new Date(),
    })
    .where(eq(linkedRepos.id, repoId))
    .returning();
  return updated;
}

export async function listSavedAuditsForWorkspace(db: SemVerCopDb, workspaceId: string) {
  return db
    .select()
    .from(lockfileAudits)
    .where(eq(lockfileAudits.workspaceId, workspaceId))
    .orderBy(desc(lockfileAudits.createdAt))
    .limit(25);
}

export async function listDueRegistryPollCursors(db: SemVerCopDb, limit = 20) {
  return db
    .select({
      packageId: registryPollCursors.packageId,
      packageName: npmPackages.name,
      etag: registryPollCursors.etag,
      lastKnownLatest: registryPollCursors.lastKnownLatest,
    })
    .from(registryPollCursors)
    .innerJoin(npmPackages, eq(registryPollCursors.packageId, npmPackages.id))
    .where(lte(registryPollCursors.nextPollAt, new Date()))
    .orderBy(desc(registryPollCursors.priority), registryPollCursors.nextPollAt)
    .limit(limit);
}

export async function updateRegistryPollCursor(
  db: SemVerCopDb,
  packageId: string,
  input: {
    etag: string | null;
    lastKnownLatest: string | null;
    nextPollAt: Date;
  },
) {
  await db
    .update(registryPollCursors)
    .set({
      etag: input.etag,
      lastKnownLatest: input.lastKnownLatest,
      lastPolledAt: new Date(),
      nextPollAt: input.nextPollAt,
    })
    .where(eq(registryPollCursors.packageId, packageId));
}
