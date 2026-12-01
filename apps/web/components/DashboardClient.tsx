'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import {
  Bell,
  Copy,
  FileText,
  GitBranch,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export interface DashboardInitialProps {
  user: { id: string; username: string; email: string | null };
  workspace: { id: string; name: string; slug: string };
  initialWatchlists: Array<{
    id: string;
    name: string;
    severityThreshold: string;
    items: Array<{ itemId: string; packageName: string; latestTag: string | null }>;
    alertRules: Array<{ id: string; channel: string; target: string; isActive: boolean }>;
  }>;
  initialRepos: Array<{
    id: string;
    repoFullName: string;
    defaultBranch: string;
    manifestPath: string;
    lastAuditId: string | null;
    lastSyncedAt: string | null;
  }>;
  initialTokens: Array<{
    id: string;
    name: string;
    tokenPrefix: string;
    scopes: string[];
    revokedAt: string | null;
  }>;
  initialAudits: Array<{
    id: string;
    source: string;
    totalDeps: number;
    riskyInRangeCount: number;
    createdAt: string;
  }>;
  initialDeliveries: Array<{
    id: string;
    channel: string;
    target: string;
    status: string;
    errorMessage: string | null;
    createdAt: string;
  }>;
}

type DashTab = 'watchlists' | 'repos' | 'audits' | 'alerts' | 'tokens';

export function DashboardClient(props: DashboardInitialProps) {
  const router = useRouter();
  const [tab, setTab] = useState<DashTab>('watchlists');
  const [watchlists, setWatchlists] = useState(props.initialWatchlists);
  const [repos, setRepos] = useState(props.initialRepos);
  const [tokens, setTokens] = useState(props.initialTokens);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newWlName, setNewWlName] = useState('');
  const [pkgInputs, setPkgInputs] = useState<Record<string, string>>({});
  const [alertTargetInputs, setAlertTargetInputs] = useState<Record<string, string>>({});
  const [alertChannelInputs, setAlertChannelInputs] = useState<Record<string, 'RESEND_EMAIL' | 'WEBHOOK'>>({});

  const [repoInput, setRepoInput] = useState('');
  const [tokenName, setTokenName] = useState('GitHub PR Check Token');
  const [plaintextToken, setPlaintextToken] = useState<string | null>(null);

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  const refreshWatchlists = async () => {
    const res = await fetch('/api/watchlists');
    if (res.ok) {
      const json = (await res.json()) as { watchlists: typeof watchlists };
      setWatchlists(json.watchlists);
    }
  };

  const createWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWlName.trim()) return;
    setErrorMsg(null);
    const res = await fetch('/api/watchlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newWlName.trim(), severityThreshold: 'HIGH_ONLY' }),
    });
    if (!res.ok) {
      setErrorMsg('Failed to create watchlist.');
      return;
    }
    setNewWlName('');
    await refreshWatchlists();
  };

  const addPackage = async (watchlistId: string) => {
    const pkgName = (pkgInputs[watchlistId] ?? '').trim();
    if (!pkgName) return;
    setErrorMsg(null);
    const res = await fetch(`/api/watchlists/${watchlistId}/packages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageName: pkgName }),
    });
    const j = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setErrorMsg(j.error?.message ?? 'Failed to add package.');
      return;
    }
    setPkgInputs((p) => ({ ...p, [watchlistId]: '' }));
    await refreshWatchlists();
  };

  const removePackage = async (watchlistId: string, packageName: string) => {
    await fetch(
      `/api/watchlists/${watchlistId}/packages?packageName=${encodeURIComponent(packageName)}`,
      { method: 'DELETE' },
    );
    await refreshWatchlists();
  };

  const addAlertRule = async (watchlistId: string) => {
    const target = (alertTargetInputs[watchlistId] ?? '').trim();
    const channel = alertChannelInputs[watchlistId] ?? 'RESEND_EMAIL';
    if (!target) return;
    setErrorMsg(null);
    const res = await fetch(`/api/watchlists/${watchlistId}/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, target }),
    });
    const j = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setErrorMsg(j.error?.message ?? 'Failed to create alert rule.');
      return;
    }
    setAlertTargetInputs((p) => ({ ...p, [watchlistId]: '' }));
    await refreshWatchlists();
  };

  const linkRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) return;
    setErrorMsg(null);
    const res = await fetch('/api/repos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoFullName: repoInput.trim() }),
    });
    const j = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setErrorMsg(j.error?.message ?? 'Invalid repository format ("owner/repo").');
      return;
    }
    setRepoInput('');
    const listRes = await fetch('/api/repos');
    if (listRes.ok) {
      const listJson = (await listRes.json()) as { repos: typeof repos };
      setRepos(listJson.repos);
    }
  };

  const syncRepo = async (repoId: string) => {
    setErrorMsg(null);
    const res = await fetch(`/api/repos/${repoId}/sync`, { method: 'POST' });
    const j = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setErrorMsg(j.error?.message ?? 'GitHub repo sync failed.');
      return;
    }
    const listRes = await fetch('/api/repos');
    if (listRes.ok) {
      const listJson = (await listRes.json()) as { repos: typeof repos };
      setRepos(listJson.repos);
    }
  };

  const issueToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenName.trim()) return;
    setErrorMsg(null);
    const res = await fetch('/api/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: tokenName.trim(), scopes: ['pr:check', 'audit:write'] }),
    });
    if (!res.ok) {
      setErrorMsg('Failed to issue token.');
      return;
    }
    const issued = (await res.json()) as { plaintextOnce: string };
    setPlaintextToken(issued.plaintextOnce);
    const listRes = await fetch('/api/tokens');
    if (listRes.ok) {
      const listJson = (await listRes.json()) as { tokens: typeof tokens };
      setTokens(listJson.tokens);
    }
  };

  const revokeToken = async (id: string) => {
    await fetch(`/api/tokens/${id}`, { method: 'DELETE' });
    const listRes = await fetch('/api/tokens');
    if (listRes.ok) {
      const listJson = (await listRes.json()) as { tokens: typeof tokens };
      setTokens(listJson.tokens);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--fg)] sm:text-3xl">
            {props.workspace.name}
          </h1>
          <p className="mt-1 font-mono text-xs text-[var(--muted)]">
            Signed in as @{props.user.username} · Workspace slug: {props.workspace.slug}
          </p>
        </div>

        <button
          type="button"
          onClick={signOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] hover:border-red-500/50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3" role="tablist">
        {(
          [
            ['watchlists', `Watchlists (${watchlists.length})`, Bell],
            ['repos', `Linked Repos (${repos.length})`, GitBranch],
            ['audits', `Saved Audits (${props.initialAudits.length})`, FileText],
            ['alerts', `Alert Deliveries (${props.initialDeliveries.length})`, Bell],
            ['tokens', `API Tokens (${tokens.filter((t) => !t.revokedAt).length})`, KeyRound],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
              tab === key
                ? 'bg-emerald-400 font-semibold text-slate-950'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'watchlists' && (
        <section className="space-y-6">
          <form onSubmit={createWatchlist} className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="New watchlist name"
              value={newWlName}
              onChange={(e) => setNewWlName(e.target.value)}
              placeholder="Create watchlist (e.g. Core Production Dependencies)..."
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Watchlist
            </button>
          </form>

          {watchlists.map((wl) => (
            <div key={wl.id} className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[var(--fg)]">{wl.name}</h2>
                <span className="font-mono text-xs text-[var(--muted)]">
                  Threshold: {wl.severityThreshold}
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label={`Add package to ${wl.name}`}
                  value={pkgInputs[wl.id] ?? ''}
                  onChange={(e) => setPkgInputs((p) => ({ ...p, [wl.id]: e.target.value }))}
                  placeholder="Add npm package (e.g. zod)..."
                  className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--fg)]"
                />
                <button
                  type="button"
                  onClick={() => void addPackage(wl.id)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--fg)]"
                >
                  Add Package
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {wl.items.map((item) => (
                  <span
                    key={item.itemId}
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-xs text-[var(--fg)]"
                  >
                    <Link href={buildPackageRoute('pkg', item.packageName)} className="hover:text-emerald-400">
                      {item.packageName}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void removePackage(wl.id, item.packageName)}
                      aria-label={`Remove ${item.packageName}`}
                      className="text-[var(--muted)] hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="border-t border-[var(--border)] pt-3">
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Alert channel"
                    value={alertChannelInputs[wl.id] ?? 'RESEND_EMAIL'}
                    onChange={(e) =>
                      setAlertChannelInputs((p) => ({
                        ...p,
                        [wl.id]: e.target.value as 'RESEND_EMAIL' | 'WEBHOOK',
                      }))
                    }
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--fg)]"
                  >
                    <option value="RESEND_EMAIL">Resend Email</option>
                    <option value="WEBHOOK">Signed HTTPS Webhook</option>
                  </select>
                  <input
                    type="text"
                    aria-label={`Alert target for ${wl.name}`}
                    value={alertTargetInputs[wl.id] ?? ''}
                    onChange={(e) => setAlertTargetInputs((p) => ({ ...p, [wl.id]: e.target.value }))}
                    placeholder="alerts@team.dev or https://hooks.example.com/semver"
                    className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--fg)]"
                  />
                  <button
                    type="button"
                    onClick={() => void addAlertRule(wl.id)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--fg)]"
                  >
                    Add Alert Rule
                  </button>
                </div>
                {wl.alertRules.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
                    {wl.alertRules.map((r) => (
                      <li key={r.id} className="font-mono">
                        [{r.channel}] → {r.target}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === 'repos' && (
        <section className="space-y-4">
          <form onSubmit={linkRepo} className="flex gap-2">
            <input
              type="text"
              aria-label="GitHub repository full name"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="owner/repo (e.g. colinhacks/zod)"
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--fg)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Link Repository
            </button>
          </form>

          <div className="space-y-2">
            {repos.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
              >
                <div>
                  <div className="font-mono font-semibold text-[var(--fg)]">{r.repoFullName}</div>
                  <div className="text-[var(--muted)]">
                    branch: {r.defaultBranch} · manifest: {r.manifestPath}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {r.lastAuditId && (
                    <Link href={`/audit/${r.lastAuditId}`} className="text-emerald-400 underline">
                      Latest Audit →
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => void syncRepo(r.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--fg)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Sync Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'audits' && (
        <section className="space-y-2">
          {props.initialAudits.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
            >
              <div>
                <div className="font-mono text-[var(--fg)]">{a.id}</div>
                <div className="text-[var(--muted)]">
                  {a.totalDeps} deps · {a.riskyInRangeCount} risky upgrades
                </div>
              </div>
              <Link href={`/audit/${a.id}`} className="font-medium text-emerald-400">
                Open Report →
              </Link>
            </div>
          ))}
        </section>
      )}

      {tab === 'alerts' && (
        <section className="space-y-2">
          {props.initialDeliveries.map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
            >
              <span className="font-mono text-[var(--fg)]">
                [{d.channel}] {d.target}
              </span>
              <span className="font-mono text-[var(--muted)]">{d.status}</span>
            </div>
          ))}
        </section>
      )}

      {tab === 'tokens' && (
        <section className="space-y-5">
          <form onSubmit={issueToken} className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="API token label"
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Issue Scoped Token
            </button>
          </form>

          {plaintextToken && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
              <div className="font-semibold text-emerald-200">
                Copy Token Now (shown once, stored SHA-256 hashed at rest):
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 rounded bg-[var(--bg)] p-2 font-mono text-slate-100">
                <span>{plaintextToken}</span>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(plaintextToken)}
                  aria-label="Copy token"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {tokens.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
              >
                <div>
                  <span className="font-medium text-[var(--fg)]">{t.name}</span>{' '}
                  <span className="font-mono text-[var(--muted)]">({t.tokenPrefix}…)</span>
                  <div className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                    scopes: {t.scopes.join(', ')} {t.revokedAt ? '· REVOKED' : ''}
                  </div>
                </div>
                {!t.revokedAt && (
                  <button
                    type="button"
                    onClick={() => void revokeToken(t.id)}
                    className="rounded border border-red-500/40 px-2.5 py-1 text-red-300 hover:bg-red-500/10"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              GitHub Actions PR Dependency Check Workflow & CLI
            </h2>
            <pre
              tabIndex={0}
              className="mt-2 overflow-x-auto rounded-lg bg-[var(--bg)] p-3 font-mono text-xs text-slate-200"
            >
              {`name: SemVerCop PR Check
on:
  pull_request:
    paths: ['package.json']
permissions:
  contents: read
  pull-requests: write
jobs:
  semvercop:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: semvercop/pr-check-action@v1
        with:
          semvercop-token: \${{ secrets.SEMVERCOP_TOKEN }}

# Or run locally via CLI:
# git diff HEAD~1 -- package.json | node workers/npm-analyzer/dist/worker.mjs --pr-diff -`}
            </pre>
          </div>
        </section>
      )}
    </main>
  );
}
