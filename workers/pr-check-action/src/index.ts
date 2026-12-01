import { parsePackageJsonUnifiedDiff } from './diff-parser.js';
import { PR_CHECK_MARKER, upsertStickyPrComment } from './github-comment.js';

export { parsePackageJsonUnifiedDiff, PR_CHECK_MARKER, upsertStickyPrComment };

export interface RunPrCheckActionInput {
  diffText: string;
  apiUrl: string;
  semvercopToken: string;
  repoFullName: string;
  prNumber: number;
  githubToken: string;
  failOnBreak?: boolean;
  fetchImpl?: typeof fetch;
}

export async function runPrCheckAction(input: RunPrCheckActionInput) {
  const fetchFn = input.fetchImpl ?? fetch;
  const bumps = parsePackageJsonUnifiedDiff(input.diffText);
  if (bumps.length === 0) {
    return {
      skipped: true,
      bumps: [],
      hasBreaking: false,
    };
  }

  const apiEndpoint = `${input.apiUrl.replace(/\/+$/, '')}/api/v1/pr-check`;
  const res = await fetchFn(apiEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.semvercopToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      repository: input.repoFullName,
      prNumber: input.prNumber,
      bumps,
    }),
  });

  if (!res.ok) {
    throw new Error(`SemVerCop PR check API error HTTP ${res.status}`);
  }

  const checkResult = (await res.json()) as {
    status: 'BREAKING' | 'WARN' | 'PASS';
    hasBreaking: boolean;
    markdown: string;
  };

  const commentRes = await upsertStickyPrComment({
    repoFullName: input.repoFullName,
    prNumber: input.prNumber,
    githubToken: input.githubToken,
    body: checkResult.markdown,
    fetchImpl: fetchFn,
  });

  return {
    skipped: false,
    bumps,
    status: checkResult.status,
    hasBreaking: checkResult.hasBreaking,
    commentAction: commentRes.action,
    commentId: commentRes.commentId,
  };
}
