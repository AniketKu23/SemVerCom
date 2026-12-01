import {
  getEncryptedGitHubAccessToken,
  getLinkedRepoOwnedByWorkspace,
  listLinkedReposForWorkspace,
  updateLinkedRepoSyncResult,
  upsertLinkedRepo,
  type SemVerCopDb,
} from '@semvercop/db';
import { decryptSecret } from '../../lib/crypto-secrets';
import { runLockfileAudit } from '../audits/service';

export interface GitHubManifestFetchResult {
  status: 'OK' | 'NOT_MODIFIED' | 'NOT_FOUND' | 'ERROR';
  content?: string;
  sha?: string;
  etag?: string | null;
}

export type GitHubManifestFetcher = (input: {
  repoFullName: string;
  branch: string;
  manifestPath: string;
  etag?: string | null;
  accessToken?: string | null;
}) => Promise<GitHubManifestFetchResult>;

const etagMemoryMap = new Map<string, string>();

export const defaultGitHubManifestFetcher: GitHubManifestFetcher = async (input) => {
  const url = `https://api.github.com/repos/${input.repoFullName}/contents/${input.manifestPath.replace(/^\//, '')}?ref=${encodeURIComponent(input.branch)}`;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'SemVerCop-RepoSync/1.0',
  };
  if (input.accessToken) {
    headers.Authorization = `Bearer ${input.accessToken}`;
  }
  if (input.etag) {
    headers['If-None-Match'] = input.etag;
  }

  const res = await fetch(url, { headers });
  if (res.status === 304) return { status: 'NOT_MODIFIED' };
  if (res.status === 404) return { status: 'NOT_FOUND' };
  if (!res.ok) return { status: 'ERROR' };

  const content = await res.text();
  return {
    status: 'OK',
    content,
    sha: res.headers.get('etag')?.replace(/"/g, '') ?? undefined,
    etag: res.headers.get('etag'),
  };
};

export async function linkWorkspaceRepo(
  db: SemVerCopDb,
  input: {
    workspaceId: string;
    repoFullName: string;
    defaultBranch: string;
    manifestPath: string;
  },
) {
  return upsertLinkedRepo(db, input);
}

export async function listWorkspaceRepos(db: SemVerCopDb, workspaceId: string) {
  return listLinkedReposForWorkspace(db, workspaceId);
}

export async function syncLinkedRepo(
  db: SemVerCopDb,
  input: {
    repoId: string;
    workspaceId: string;
    userId: string;
    fetcher?: GitHubManifestFetcher;
  },
) {
  const owned = await getLinkedRepoOwnedByWorkspace(db, input.repoId, input.workspaceId);
  if (owned.status !== 'OK') {
    return { status: owned.status } as const;
  }

  const encryptedToken = await getEncryptedGitHubAccessToken(db, input.userId);
  let accessToken: string | null = null;
  if (encryptedToken) {
    try {
      accessToken = decryptSecret(encryptedToken);
    } catch {
      accessToken = null;
    }
  }

  const repo = owned.repo;
  const fetcher = input.fetcher ?? defaultGitHubManifestFetcher;
  const cachedEtag = etagMemoryMap.get(repo.id) ?? null;

  const fetched = await fetcher({
    repoFullName: repo.repoFullName,
    branch: repo.defaultBranch,
    manifestPath: repo.manifestPath,
    etag: cachedEtag,
    accessToken,
  });

  if (fetched.status === 'NOT_MODIFIED') {
    return {
      status: 'UNCHANGED' as const,
      auditId: repo.lastAuditId,
    };
  }
  if (fetched.status !== 'OK' || !fetched.content) {
    return { status: 'FETCH_FAILED' as const };
  }

  if (fetched.etag) {
    etagMemoryMap.set(repo.id, fetched.etag);
  }

  const audit = await runLockfileAudit({
    content: fetched.content,
    workspaceId: input.workspaceId,
    db,
  });

  const updated = await updateLinkedRepoSyncResult(db, repo.id, {
    lastAuditId: audit.id,
    lastCommitSha: fetched.sha ?? null,
  });

  return {
    status: 'SYNCED' as const,
    repo: updated,
    audit,
  };
}
