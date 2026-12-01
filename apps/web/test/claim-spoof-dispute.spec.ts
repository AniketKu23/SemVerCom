import {
  diffFindings,
  npmPackages,
  packageVersions,
  users,
  versionPairDiffs,
} from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it } from 'vitest';
import { completeGitHubOAuthLogin } from '../lib/auth';
import {
  adjudicateDisputeAndRefreshScore,
  submitMaintainerDispute,
  verifyAndCreateMaintainerClaim,
} from '../modules/disputes/service';
import { badgeRedisKey, getBadgeSvgCached, InMemoryBadgeCacheStore } from '../modules/scores/badge';
import { recomputePackageScore } from '../modules/scores/service';

describe('Phase 9 Maintainer Anti-Spoof Claims & Dispute Recompute Suite', () => {
  it('blocks forked repo claims, rejects duplicate open disputes (409 semantics), and busts badge cache on accept', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const { user } = await completeGitHubOAuthLogin(db, {
        githubId: 'gh-maint-1',
        username: 'colin',
        githubAccessToken: 'gho_valid_admin',
      });
      const [admin] = await db
        .insert(users)
        .values({ githubId: 'gh-admin-99', username: 'admin-user', role: 'admin' })
        .returning();

      const [pkg] = await db
        .insert(npmPackages)
        .values({
          name: 'canonical-lib',
          repositoryUrl: 'git+https://github.com/org/canonical-lib.git',
        })
        .returning();

      // Forked repo spoofing attempt MUST fail
      const spoof = await verifyAndCreateMaintainerClaim(db, {
        userId: user.id,
        packageName: 'canonical-lib',
        repoFullName: 'attacker/canonical-lib',
        repoAdminChecker: async () => true,
      });
      expect(spoof.status).toBe('FORK_OR_REPO_MISMATCH');

      // Canonical repo where user lacks admin permission also fails
      const nonAdmin = await verifyAndCreateMaintainerClaim(db, {
        userId: user.id,
        packageName: 'canonical-lib',
        repoFullName: 'org/canonical-lib',
        repoAdminChecker: async () => false,
      });
      expect(nonAdmin.status).toBe('NOT_REPO_ADMIN');

      // Genuine admin passes
      const verified = await verifyAndCreateMaintainerClaim(db, {
        userId: user.id,
        packageName: 'canonical-lib',
        repoFullName: 'org/canonical-lib',
        repoAdminChecker: async () => true,
      });
      expect(verified.status).toBe('VERIFIED');

      // Seed 5 strict transitions (1 breaking) so score starts at 76.00
      const vers = await db
        .insert(packageVersions)
        .values(
          ['1.0.0', '1.0.1', '1.0.2', '1.0.3', '1.0.4', '1.0.5'].map((v, idx) => ({
            packageId: pkg!.id,
            version: v,
            major: 1,
            minor: 0,
            patch: idx,
          })),
        )
        .returning();

      let targetFindingId = '';
      for (let i = 0; i < 5; i++) {
        const isBreak = i === 0;
        const [diff] = await db
          .insert(versionPairDiffs)
          .values({
            packageId: pkg!.id,
            fromVersionId: vers[i]!.id,
            toVersionId: vers[i + 1]!.id,
            bumpType: 'PATCH',
            hasTypeBreak: isBreak,
            semverViolation: isBreak,
            breakingCount: isBreak ? 1 : 0,
          })
          .returning();
        if (isBreak) {
          const [finding] = await db
            .insert(diffFindings)
            .values({
              diffId: diff!.id,
              entrypoint: '.',
              symbolName: 'complexHelper',
              symbolKind: 'function',
              ruleCode: 'TYPE_INCOMPATIBLE',
              category: 'TYPE_BREAK',
              severity: 'HIGH',
              confidence: 'MEDIUM',
              requiredBump: 'MAJOR',
              explanation: 'False positive conditional inference.',
            })
            .returning();
          targetFindingId = finding!.id;
        }
      }

      await recomputePackageScore(db, pkg!.id);

      // Warm badge cache
      const badgeCache = new InMemoryBadgeCacheStore();
      const badgeBefore = await getBadgeSvgCached('canonical-lib', { db, cache: badgeCache });
      expect(badgeBefore.svg).toContain('76.0%');

      // Submit dispute -> succeeds; duplicate open -> rejected
      const d1 = await submitMaintainerDispute(db, {
        userId: user.id,
        findingId: targetFindingId,
        disputeType: 'FALSE_POSITIVE_GENERIC',
        rationale: 'Identical inferred return for all valid callers.',
      });
      expect(d1.status).toBe('CREATED');

      const dDup = await submitMaintainerDispute(db, {
        userId: user.id,
        findingId: targetFindingId,
        disputeType: 'FALSE_POSITIVE_GENERIC',
        rationale: 'Duplicate submission.',
      });
      expect(dDup.status).toBe('DUPLICATE_OPEN_DISPUTE');

      // Accept false positive -> suppresses finding, recomputes score to 100.00, busts badge cache
      const resolved = await adjudicateDisputeAndRefreshScore(db, {
        disputeId: d1.dispute!.id,
        reviewerId: admin!.id,
        decision: 'ACCEPTED_FALSE_POSITIVE',
        resolutionNote: 'Confirmed variance equivalence.',
        badgeCache,
      });

      expect(resolved?.recomputedScore?.reliabilityScore).toBe('100.00');
      expect(await badgeCache.get(badgeRedisKey('canonical-lib'))).toBeNull();

      const badgeAfter = await getBadgeSvgCached('canonical-lib', { db, cache: badgeCache });
      expect(badgeAfter.svg).toContain('100.0%');
    } finally {
      await close();
    }
  });
});
