import { npmPackages, packageVersions, versionPairDiffs } from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it, vi } from 'vitest';
import { assertSafeWebhookUrl, decryptSecret } from '../lib/crypto-secrets';
import { completeGitHubOAuthLogin } from '../lib/auth';
import { dispatchAlertForRule, InMemoryEmailQuotaStore } from '../modules/alerts/service';
import { addAlertRuleToWatchlist, createWorkspaceWatchlist } from '../modules/watchlists/service';

describe('Phase 7 Alert Dedup, Resend Quota Guard, and Webhook SSRF Suite', () => {
  it('blocks private/metadata IPs on webhook creation & encrypts secrets at rest', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const { workspace } = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-ssrf-1',
        username: 'sec-dev',
      });
      const wl = await createWorkspaceWatchlist(db, {
        workspaceId: workspace.id,
        name: 'Security Watch',
        severityThreshold: 'HIGH_ONLY',
      });

      for (const badUrl of [
        'http://hooks.example.com/hook',
        'https://127.0.0.1/hook',
        'https://169.254.169.254/latest/meta-data',
        'https://10.0.0.5/internal',
      ]) {
        await expect(
          addAlertRuleToWatchlist(db, {
            watchlistId: wl!.id,
            workspaceId: workspace.id,
            channel: 'WEBHOOK',
            target: badUrl,
          }),
        ).rejects.toThrow(/SSRF_BLOCKED/);
      }

      // DNS rebinding / private A-record check
      await expect(
        assertSafeWebhookUrl('https://evil-rebind.example.com/hook', {
          lookupFn: async () => ['10.20.30.40'],
        }),
      ).rejects.toThrow(/SSRF_BLOCKED/);

      // Public IP + HTTPS succeeds and encrypts webhook secret at rest
      const created = await addAlertRuleToWatchlist(db, {
        watchlistId: wl!.id,
        workspaceId: workspace.id,
        channel: 'WEBHOOK',
        target: 'https://hooks.example.com/semvercop',
        webhookSecret: 'whsec_test_secret_12345',
        lookupFn: async () => ['93.184.216.34'],
      });
      expect(created.status).toBe('CREATED');
      const rawCipher = created.rule!.webhookSecretEncrypted!;
      expect(rawCipher).not.toContain('whsec_test_secret_12345');
      expect(decryptSecret(rawCipher)).toBe('whsec_test_secret_12345');
    } finally {
      await close();
    }
  });

  it('deduplicates (ruleId, diffId) alerts and defers emails at >=80 daily Resend quota', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const { workspace } = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-quota-1',
        username: 'quota-dev',
      });
      const wl = await createWorkspaceWatchlist(db, {
        workspaceId: workspace.id,
        name: 'Quota Watch',
        severityThreshold: 'ALL',
      });

      const emailRule = await addAlertRuleToWatchlist(db, {
        watchlistId: wl!.id,
        workspaceId: workspace.id,
        channel: 'RESEND_EMAIL',
        target: 'dev@example.com',
      });

      const [pkg] = await db.insert(npmPackages).values({ name: 'zod' }).returning();
      const [v1] = await db
        .insert(packageVersions)
        .values({ packageId: pkg!.id, version: '3.23.7', major: 3, minor: 23, patch: 7 })
        .returning();
      const [v2] = await db
        .insert(packageVersions)
        .values({ packageId: pkg!.id, version: '3.23.8', major: 3, minor: 23, patch: 8 })
        .returning();
      const [diff1] = await db
        .insert(versionPairDiffs)
        .values({
          packageId: pkg!.id,
          fromVersionId: v1!.id,
          toVersionId: v2!.id,
          bumpType: 'PATCH',
          hasTypeBreak: true,
          semverViolation: true,
          breakingCount: 1,
        })
        .returning();

      const [v3] = await db
        .insert(packageVersions)
        .values({ packageId: pkg!.id, version: '3.23.9', major: 3, minor: 23, patch: 9 })
        .returning();
      const [diff2] = await db
        .insert(versionPairDiffs)
        .values({
          packageId: pkg!.id,
          fromVersionId: v2!.id,
          toVersionId: v3!.id,
          bumpType: 'PATCH',
          hasTypeBreak: true,
          semverViolation: true,
          breakingCount: 1,
        })
        .returning();

      const emailSender = vi.fn().mockResolvedValue({ id: 'msg_1' });
      const quota = new InMemoryEmailQuotaStore();

      const first = await dispatchAlertForRule(db, {
        ruleId: emailRule.rule!.id,
        diffId: diff1!.id,
        packageName: 'zod',
        fromVersion: '3.23.7',
        toVersion: '3.23.8',
        summary: 'Break 1',
        emailQuotaStore: quota,
        emailSender,
      });
      expect(first.status).toBe('SENT');
      expect(emailSender).toHaveBeenCalledTimes(1);

      // Duplicate (ruleId, diffId) must be deduplicated
      const dup = await dispatchAlertForRule(db, {
        ruleId: emailRule.rule!.id,
        diffId: diff1!.id,
        packageName: 'zod',
        fromVersion: '3.23.7',
        toVersion: '3.23.8',
        summary: 'Break 1',
        emailQuotaStore: quota,
        emailSender,
      });
      expect(dup.status).toBe('DEDUPLICATED');
      expect(emailSender).toHaveBeenCalledTimes(1);

      // Simulate reaching daily threshold 80/100 -> defers to digest
      const todayKey = new Date().toISOString().slice(0, 10);
      quota.setCountForTest(todayKey, 80);

      const deferred = await dispatchAlertForRule(db, {
        ruleId: emailRule.rule!.id,
        diffId: diff2!.id,
        packageName: 'zod',
        fromVersion: '3.23.8',
        toVersion: '3.23.9',
        summary: 'Break 2',
        emailQuotaStore: quota,
        emailSender,
      });
      expect(deferred.status).toBe('QUOTA_DEFERRED');
      expect(emailSender).toHaveBeenCalledTimes(1);
    } finally {
      await close();
    }
  });
});
