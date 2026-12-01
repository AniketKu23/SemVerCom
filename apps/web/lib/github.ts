export interface WorkflowDispatchInput {
  jobId: string;
  packageName: string;
  fromVersion: string;
  toVersion: string;
  callbackUrl: string;
  callbackNonce: string;
}

export type WorkflowDispatcher = (input: WorkflowDispatchInput) => Promise<void>;

/** Dispatch analyze-package.yml on GitHub Actions via REST workflow_dispatch API. */
export const dispatchAnalyzeWorkflow: WorkflowDispatcher = async (input) => {
  const owner = process.env.GITHUB_ACTIONS_REPO_OWNER ?? 'AniketKu23';
  const repo = process.env.GITHUB_ACTIONS_REPO_NAME ?? 'SemVerCom';
  const token = process.env.GITHUB_ACTIONS_TOKEN;

  if (!token) {
    throw new Error('GITHUB_ACTIONS_TOKEN is not configured');
  }

  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/analyze-package.yml/dispatches`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'SemVerCop-Web/0.1',
    },
    body: JSON.stringify({
      ref: 'main',
      inputs: {
        job_id: input.jobId,
        pkg_name: input.packageName,
        from_version: input.fromVersion,
        to_version: input.toVersion,
        callback_url: input.callbackUrl,
        callback_nonce: input.callbackNonce,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GH_DISPATCH_FAILED (${res.status}): ${text.slice(0, 200)}`);
  }
};
