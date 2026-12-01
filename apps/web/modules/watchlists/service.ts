import {
  addPackageToWatchlist,
  createAlertRule,
  createWatchlist,
  listDeliveriesForWorkspace,
  listWatchlistsForWorkspace,
  removePackageFromWatchlist,
  type SemVerCopDb,
} from '@semvercop/db';
import { isValidNpmPackageName } from '@semvercop/shared';
import { assertSafeWebhookUrl, encryptSecret } from '../../lib/crypto-secrets';

export async function createWorkspaceWatchlist(
  db: SemVerCopDb,
  input: {
    workspaceId: string;
    name: string;
    severityThreshold: 'HIGH_ONLY' | 'HIGH_AND_MANIFEST' | 'ALL';
  },
) {
  return createWatchlist(db, input);
}

export async function listWorkspaceWatchlists(db: SemVerCopDb, workspaceId: string) {
  return listWatchlistsForWorkspace(db, workspaceId);
}

export async function addPackageToWorkspaceWatchlist(
  db: SemVerCopDb,
  input: {
    watchlistId: string;
    workspaceId: string;
    packageName: string;
  },
) {
  if (!isValidNpmPackageName(input.packageName)) {
    return { status: 'INVALID_PACKAGE' } as const;
  }
  return addPackageToWatchlist(db, input);
}

export async function removePackageFromWorkspaceWatchlist(
  db: SemVerCopDb,
  watchlistId: string,
  workspaceId: string,
  packageName: string,
) {
  return removePackageFromWatchlist(db, watchlistId, workspaceId, packageName);
}

export async function addAlertRuleToWatchlist(
  db: SemVerCopDb,
  input: {
    watchlistId: string;
    workspaceId: string;
    channel: 'RESEND_EMAIL' | 'WEBHOOK';
    target: string;
    webhookSecret?: string;
    lookupFn?: (hostname: string) => Promise<string[]>;
  },
) {
  if (input.channel === 'WEBHOOK') {
    await assertSafeWebhookUrl(input.target, { lookupFn: input.lookupFn });
  }
  const webhookSecretEncrypted =
    input.channel === 'WEBHOOK' && input.webhookSecret
      ? encryptSecret(input.webhookSecret)
      : null;

  return createAlertRule(db, {
    watchlistId: input.watchlistId,
    workspaceId: input.workspaceId,
    channel: input.channel,
    target: input.target,
    webhookSecretEncrypted,
  });
}

export async function listWorkspaceDeliveries(db: SemVerCopDb, workspaceId: string) {
  return listDeliveriesForWorkspace(db, workspaceId);
}
