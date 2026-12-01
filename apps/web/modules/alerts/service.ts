import {
  getAlertRuleById,
  listDueRegistryPollCursors,
  recordAlertDeliveryAttempt,
  updateRegistryPollCursor,
  type SemVerCopDb,
} from '@semvercop/db';
import { NpmRegistryClient } from '@semvercop/npm-client';
import { signCallbackPayload } from '@semvercop/shared';
import { assertSafeWebhookUrl, decryptSecret } from '../../lib/crypto-secrets';
import type { WorkflowDispatcher } from '../../lib/github';
import type { QueueCoordinator } from '../../lib/queue-coordinator';
import { createRedisClient } from '../../lib/redis';
import { enqueueScan } from '../scans/service';

export const RESEND_DAILY_QUOTA = 100;
export const RESEND_DIGEST_THRESHOLD = 80;

export interface DailyEmailQuotaStore {
  getAndIncrement(dateKey: string): Promise<number>;
}

export class InMemoryEmailQuotaStore implements DailyEmailQuotaStore {
  private readonly counts = new Map<string, number>();

  async getAndIncrement(dateKey: string): Promise<number> {
    const next = (this.counts.get(dateKey) ?? 0) + 1;
    this.counts.set(dateKey, next);
    return next;
  }

  setCountForTest(dateKey: string, val: number) {
    this.counts.set(dateKey, val);
  }
}

class RedisEmailQuotaStore implements DailyEmailQuotaStore {
  async getAndIncrement(dateKey: string): Promise<number> {
    const redis = createRedisClient();
    if (!redis) return 1;
    const key = `semvercop:resend:daily:${dateKey}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 86_400 + 3600);
    }
    return count;
  }
}

export type EmailSenderFn = (input: {
  to: string;
  subject: string;
  text: string;
}) => Promise<{ id: string }>;

export type WebhookFetchFn = typeof fetch;

export interface AlertDispatchResult {
  status: 'SENT' | 'QUOTA_DEFERRED' | 'DEDUPLICATED' | 'SKIPPED_SSRF' | 'FAILED' | 'RULE_NOT_FOUND';
  deliveryId?: string;
}

export async function dispatchAlertForRule(
  db: SemVerCopDb,
  input: {
    ruleId: string;
    diffId: string;
    packageName: string;
    fromVersion: string;
    toVersion: string;
    summary: string;
    emailQuotaStore?: DailyEmailQuotaStore;
    emailSender?: EmailSenderFn;
    webhookFetcher?: WebhookFetchFn;
    lookupFn?: (hostname: string) => Promise<string[]>;
  },
): Promise<AlertDispatchResult> {
  const rule = await getAlertRuleById(db, input.ruleId);
  if (!rule || !rule.isActive) return { status: 'RULE_NOT_FOUND' };

  const dateKey = new Date().toISOString().slice(0, 10);

  if (rule.channel === 'RESEND_EMAIL') {
    const quotaStore =
      input.emailQuotaStore ??
      (createRedisClient() ? new RedisEmailQuotaStore() : new InMemoryEmailQuotaStore());
    const countToday = await quotaStore.getAndIncrement(dateKey);

    if (countToday > RESEND_DIGEST_THRESHOLD) {
      const rec = await recordAlertDeliveryAttempt(db, {
        ruleId: rule.id,
        diffId: input.diffId,
        status: 'QUOTA_DEFERRED',
        errorMessage: `Resend daily count (${countToday}/${RESEND_DAILY_QUOTA}) exceeded threshold ${RESEND_DIGEST_THRESHOLD}`,
      });
      return rec.inserted ? { status: 'QUOTA_DEFERRED' } : { status: 'DEDUPLICATED' };
    }

    const sender: EmailSenderFn =
      input.emailSender ??
      (async ({ to, subject, text }) => {
        const apiKey = process.env.RESEND_API_KEY;
        if (!apiKey) {
          return { id: `dev-mock-email-${Date.now()}` };
        }
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.ALERT_FROM_EMAIL ?? 'alerts@semvercop.dev',
            to: [to],
            subject,
            text,
          }),
        });
        if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
        const json = (await res.json()) as { id: string };
        return json;
      });

    // Insert pending/sent dedup check cleanly before sending duplicate emails:
    // Use recordAlertDeliveryAttempt transactionally; if email fails, still won't duplicate-blast.
    const subject = `[SemVerCop] Breaking change detected in ${input.packageName} (${input.fromVersion} -> ${input.toVersion})`;
    try {
      const preCheck = await recordAlertDeliveryAttempt(db, {
        ruleId: rule.id,
        diffId: input.diffId,
        status: 'SENT',
        providerMessageId: 'pending-send',
      });
      if (!preCheck.inserted) {
        return { status: 'DEDUPLICATED' };
      }
      await sender({ to: rule.target, subject, text: input.summary });
      return { status: 'SENT', deliveryId: preCheck.delivery?.id };
    } catch {
      return { status: 'FAILED' };
    }
  }

  // Webhook channel: verify SSRF on dispatch too
  try {
    await assertSafeWebhookUrl(rule.target, { lookupFn: input.lookupFn });
  } catch (err) {
    const rec = await recordAlertDeliveryAttempt(db, {
      ruleId: rule.id,
      diffId: input.diffId,
      status: 'FAILED',
      errorMessage: err instanceof Error ? err.message : 'SSRF_BLOCKED',
    });
    return rec.inserted ? { status: 'SKIPPED_SSRF' } : { status: 'DEDUPLICATED' };
  }

  const webhookPayload = JSON.stringify({
    event: 'semvercop.diff.finding',
    packageName: input.packageName,
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    diffId: input.diffId,
    summary: input.summary,
    sentAt: new Date().toISOString(),
  });

  const secretPlain = rule.webhookSecretEncrypted
    ? decryptSecret(rule.webhookSecretEncrypted)
    : 'unsigned';
  const sig = signCallbackPayload(webhookPayload, secretPlain);

  const preCheck = await recordAlertDeliveryAttempt(db, {
    ruleId: rule.id,
    diffId: input.diffId,
    status: 'SENT',
    providerMessageId: 'webhook-dispatched',
  });
  if (!preCheck.inserted) {
    return { status: 'DEDUPLICATED' };
  }

  const fetcher = input.webhookFetcher ?? fetch;
  try {
    const res = await fetcher(rule.target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SemVerCop-Signature': `sha256=${sig}`,
      },
      body: webhookPayload,
      redirect: 'error',
    });
    if (!res.ok) return { status: 'FAILED' };
    return { status: 'SENT', deliveryId: preCheck.delivery?.id };
  } catch {
    return { status: 'FAILED' };
  }
}

export async function pollRegistryWatchlistBatch(
  db: SemVerCopDb,
  deps: {
    coordinator: QueueCoordinator;
    dispatch: WorkflowDispatcher;
    npmClient?: NpmRegistryClient;
    appUrl?: string;
    batchLimit?: number;
  },
) {
  const cursors = await listDueRegistryPollCursors(db, deps.batchLimit ?? 15);
  const npm = deps.npmClient ?? new NpmRegistryClient();
  const nextPollAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

  let notModifiedCount = 0;
  let enqueuedCount = 0;
  let initializedCount = 0;

  for (const cursor of cursors) {
    const res = await npm.fetchPackument(cursor.packageName, {
      abbreviated: true,
      etag: cursor.etag ?? undefined,
    });

    if (res.status === 'NOT_MODIFIED') {
      notModifiedCount++;
      await updateRegistryPollCursor(db, cursor.packageId, {
        etag: cursor.etag,
        lastKnownLatest: cursor.lastKnownLatest,
        nextPollAt,
      });
      continue;
    }

    if (res.status !== 'OK') {
      await updateRegistryPollCursor(db, cursor.packageId, {
        etag: cursor.etag,
        lastKnownLatest: cursor.lastKnownLatest,
        nextPollAt,
      });
      continue;
    }

    const latest = res.packument['dist-tags']?.latest ?? null;
    if (latest && cursor.lastKnownLatest && latest !== cursor.lastKnownLatest) {
      const outcome = await enqueueScan(
        {
          db,
          coordinator: deps.coordinator,
          dispatch: deps.dispatch,
          npmClient: npm,
          appUrl: deps.appUrl,
        },
        {
          packageName: cursor.packageName,
          fromVersion: cursor.lastKnownLatest,
          toVersion: latest,
          clientIp: 'cron:poll-registry',
          jobType: 'WATCH_POLL',
        },
      );
      if (outcome.kind === 'ENQUEUED' && !outcome.deduplicated) {
        enqueuedCount++;
      }
    } else if (!cursor.lastKnownLatest && latest) {
      initializedCount++;
    }

    await updateRegistryPollCursor(db, cursor.packageId, {
      etag: res.etag ?? cursor.etag,
      lastKnownLatest: latest ?? cursor.lastKnownLatest,
      nextPollAt,
    });
  }

  return {
    polled: cursors.length,
    notModifiedCount,
    enqueuedCount,
    initializedCount,
  };
}
