import {
  createNpmPackageRecord,
  createOrUpdateMaintainerClaim,
  findNpmPackageByName,
  findVerifiedClaimForUserAndFinding,
  getEncryptedGitHubAccessToken,
  insertFindingDispute,
  listClaimsForUser,
  listDisputesForUser,
  resolveDisputeTx,
  type SemVerCopDb,
} from '@semvercop/db';
import { NpmRegistryClient } from '@semvercop/npm-client';
import { decryptSecret } from '../../lib/crypto-secrets';
import { invalidatePackageBadgeCache, type BadgeCacheStore } from '../scores/badge';
import { recomputePackageScore } from '../scores/service';

/** Extract normalized `owner/repo` slug from canonical npm repository URLs. */
export function extractCanonicalGitHubSlug(repoUrl: string | null | undefined): string | null {
  if (!repoUrl) return null;
  const match = /github\.com[:/]([a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+?)(?:\.git|#|\/|$)/i.exec(
    repoUrl.trim(),
  );
  return match?.[1]?.toLowerCase() ?? null;
}

export type RepoAdminChecker = (input: {
  repoFullName: string;
  githubAccessToken: string | null;
}) => Promise<boolean>;

export const defaultRepoAdminChecker: RepoAdminChecker = async ({
  repoFullName,
  githubAccessToken,
}) => {
  if (!githubAccessToken) return false;
  const res = await fetch(`https://api.github.com/repos/${repoFullName}`, {
    headers: {
      Authorization: `Bearer ${githubAccessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'SemVerCop-MaintainerVerify/1.0',
    },
  });
  if (!res.ok) return false;
  const json = (await res.json()) as { permissions?: { admin?: boolean; maintain?: boolean } };
  return Boolean(json.permissions?.admin || json.permissions?.maintain);
};

export async function verifyAndCreateMaintainerClaim(
  db: SemVerCopDb,
  input: {
    userId: string;
    packageName: string;
    repoFullName: string;
    npmClient?: NpmRegistryClient;
    repoAdminChecker?: RepoAdminChecker;
  },
) {
  const claimedSlug = input.repoFullName.trim().toLowerCase();

  let pkg = await findNpmPackageByName(db, input.packageName);

  let canonicalRepoUrl = pkg?.repositoryUrl ?? null;
  if (!canonicalRepoUrl && input.npmClient) {
    const res = await input.npmClient.fetchPackument(input.packageName, { abbreviated: false });
    if (res.status === 'OK') {
      const repoField = (res.packument as unknown as { repository?: { url?: string } | string })
        .repository;
      canonicalRepoUrl = typeof repoField === 'string' ? repoField : repoField?.url ?? null;
    }
  }

  const canonicalSlug = extractCanonicalGitHubSlug(canonicalRepoUrl);
  if (!canonicalSlug || canonicalSlug !== claimedSlug) {
    return {
      status: 'FORK_OR_REPO_MISMATCH' as const,
      message: `Claimed repository "${claimedSlug}" does not match canonical npm repository "${canonicalSlug ?? 'none'}".`,
    };
  }

  const encToken = await getEncryptedGitHubAccessToken(db, input.userId);
  let accessToken: string | null = null;
  if (encToken) {
    try {
      accessToken = decryptSecret(encToken);
    } catch {
      accessToken = null;
    }
  }

  const checker = input.repoAdminChecker ?? defaultRepoAdminChecker;
  const isAdmin = await checker({ repoFullName: canonicalSlug, githubAccessToken: accessToken });
  if (!isAdmin) {
    return {
      status: 'NOT_REPO_ADMIN' as const,
      message: `GitHub user lacks admin/maintain permission on "${canonicalSlug}".`,
    };
  }

  if (!pkg) {
    pkg = await createNpmPackageRecord(db, {
      name: input.packageName,
      repositoryUrl: canonicalRepoUrl,
    });
  }

  const claim = await createOrUpdateMaintainerClaim(db, {
    packageId: pkg!.id,
    userId: input.userId,
    proofMethod: 'GITHUB_REPO_ADMIN',
    proofRef: canonicalSlug,
    status: 'VERIFIED',
  });

  return { status: 'VERIFIED' as const, claim };
}

export async function submitMaintainerDispute(
  db: SemVerCopDb,
  input: {
    userId: string;
    findingId: string;
    disputeType:
      | 'FALSE_POSITIVE_GENERIC'
      | 'INTENTIONAL_BUGFIX'
      | 'INTERNAL_API_ONLY'
      | 'CONTEXT_NOTE';
    rationale: string;
    reproUrl?: string | null;
  },
) {
  const check = await findVerifiedClaimForUserAndFinding(db, input.userId, input.findingId);
  if (check.status !== 'OK') return { status: check.status } as const;

  const dispute = await insertFindingDispute(db, {
    findingId: input.findingId,
    claimId: check.claim.id,
    disputeType: input.disputeType,
    rationale: input.rationale,
    reproUrl: input.reproUrl ?? null,
  });

  return { status: 'CREATED' as const, dispute };
}

export async function adjudicateDisputeAndRefreshScore(
  db: SemVerCopDb,
  input: {
    disputeId: string;
    reviewerId: string;
    decision: 'ACCEPTED_FALSE_POSITIVE' | 'UPHELD';
    resolutionNote?: string | null;
    badgeCache?: BadgeCacheStore;
  },
) {
  const res = await resolveDisputeTx(db, {
    disputeId: input.disputeId,
    reviewerId: input.reviewerId,
    decision: input.decision,
    resolutionNote: input.resolutionNote ?? null,
  });
  if (!res) return null;

  let recomputed = null;
  if (res.packageId && input.decision === 'ACCEPTED_FALSE_POSITIVE') {
    recomputed = await recomputePackageScore(db, res.packageId);
  }
  if (res.packageName && input.decision === 'ACCEPTED_FALSE_POSITIVE') {
    await invalidatePackageBadgeCache(res.packageName, input.badgeCache);
  }

  return {
    dispute: res.dispute,
    packageName: res.packageName,
    recomputedScore: recomputed,
  };
}

export async function listMaintainerDashboardData(db: SemVerCopDb, userId: string) {
  const [claims, disputes] = await Promise.all([
    listClaimsForUser(db, userId),
    listDisputesForUser(db, userId),
  ]);
  return { claims, disputes };
}
