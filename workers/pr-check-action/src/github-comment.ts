export const PR_CHECK_MARKER = '<!-- semvercop-pr-check -->';

export interface UpsertCommentInput {
  repoFullName: string;
  prNumber: number;
  githubToken: string;
  body: string;
  fetchImpl?: typeof fetch;
}

/** Find existing SemVerCop sticky comment on a PR and update it, or create a new comment. */
export async function upsertStickyPrComment(input: UpsertCommentInput): Promise<{
  action: 'updated' | 'created';
  commentId: number;
}> {
  const fetchFn = input.fetchImpl ?? fetch;
  const headers = {
    Authorization: `Bearer ${input.githubToken}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'SemVerCop-PR-Check/1.0',
  };

  const listUrl = `https://api.github.com/repos/${input.repoFullName}/issues/${input.prNumber}/comments?per_page=100`;
  const listRes = await fetchFn(listUrl, { headers });
  if (!listRes.ok) {
    throw new Error(`Failed to list PR comments (HTTP ${listRes.status})`);
  }

  const comments = (await listRes.json()) as Array<{ id: number; body?: string }>;
  const existing = comments.find((c) => typeof c.body === 'string' && c.body.includes(PR_CHECK_MARKER));

  const bodyText = existing ? input.body : input.body.includes(PR_CHECK_MARKER) ? input.body : `${PR_CHECK_MARKER}\n${input.body}`;

  if (existing) {
    const patchUrl = `https://api.github.com/repos/${input.repoFullName}/issues/comments/${existing.id}`;
    const patchRes = await fetchFn(patchUrl, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ body: bodyText }),
    });
    if (!patchRes.ok) {
      throw new Error(`Failed to update PR comment (HTTP ${patchRes.status})`);
    }
    const updated = (await patchRes.json()) as { id: number };
    return { action: 'updated', commentId: updated.id };
  }

  const postUrl = `https://api.github.com/repos/${input.repoFullName}/issues/${input.prNumber}/comments`;
  const postRes = await fetchFn(postUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ body: bodyText }),
  });
  if (!postRes.ok) {
    throw new Error(`Failed to create PR comment (HTTP ${postRes.status})`);
  }
  const created = (await postRes.json()) as { id: number };
  return { action: 'created', commentId: created.id };
}
