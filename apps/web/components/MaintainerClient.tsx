'use client';

import { Check, Copy, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

interface ClaimRow {
  id: string;
  packageName: string;
  proofRef: string;
  status: string;
}

interface DisputeRow {
  id: string;
  packageName: string;
  ruleCode: string;
  symbolName: string;
  disputeType: string;
  status: string;
  rationale: string;
}

export function MaintainerClient({
  username,
  initialClaims,
  initialDisputes,
}: {
  username: string;
  initialClaims: ClaimRow[];
  initialDisputes: DisputeRow[];
}) {
  const [claims, setClaims] = useState(initialClaims);
  const [pkgName, setPkgName] = useState('');
  const [repoSlug, setRepoSlug] = useState('');
  const [badgePkg, setBadgePkg] = useState('zod');
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const badgeMarkdown = `[![SemVerCop](https://semvercop.dev/api/badge/${badgePkg}.svg)](https://semvercop.dev/pkg/${badgePkg})`;

  const submitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const res = await fetch('/api/maintainer/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageName: pkgName.trim(), repoFullName: repoSlug.trim() }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      claim?: ClaimRow;
      error?: { message?: string };
    };
    if (!res.ok) {
      setError(json.error?.message ?? 'Maintainer verification failed.');
      return;
    }
    setMessage(`Verified maintainer claim for ${pkgName}.`);
    setPkgName('');
    setRepoSlug('');
    const listRes = await fetch('/api/maintainer/claims');
    if (listRes.ok) {
      const data = (await listRes.json()) as { claims: ClaimRow[] };
      setClaims(data.claims);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-[var(--fg)] sm:text-3xl">
          <ShieldCheck className="h-6 w-6 text-emerald-400" aria-hidden="true" />
          Maintainer Verification &amp; Dispute Portal
        </h1>
        <p className="mt-1 font-mono text-xs text-[var(--muted)]">
          Signed in as @{username} · Canonical npm repository ownership verification
        </p>
      </header>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--fg)]">Claim Package Ownership</h2>
        <form onSubmit={submitClaim} className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            aria-label="npm package name"
            value={pkgName}
            onChange={(e) => setPkgName(e.target.value)}
            placeholder="npm package (e.g. zod)"
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--fg)]"
          />
          <input
            type="text"
            aria-label="Canonical GitHub repo"
            value={repoSlug}
            onChange={(e) => setRepoSlug(e.target.value)}
            placeholder="owner/repo (e.g. colinhacks/zod)"
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--fg)]"
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            Verify &amp; Claim
          </button>
        </form>
        {message && <p className="text-xs text-emerald-400">{message}</p>}
        {error && (
          <p className="text-xs text-red-400" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h2 className="text-base font-semibold text-[var(--fg)]">SVG Badge Builder</h2>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            aria-label="Badge package name"
            value={badgePkg}
            onChange={(e) => setBadgePkg(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--fg)]"
          />
          <img
            src={`/api/badge/${badgePkg}.svg`}
            alt={`SemVerCop compatibility badge for ${badgePkg}`}
            className="h-5"
          />
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(badgeMarkdown);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--fg)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            Copy Markdown
          </button>
        </div>
        <pre
          tabIndex={0}
          className="overflow-x-auto rounded-lg bg-[var(--bg)] p-3 font-mono text-xs text-slate-200"
        >
          {badgeMarkdown}
        </pre>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold text-[var(--fg)]">Verified Claims ({claims.length})</h2>
          <ul className="mt-3 space-y-2 text-xs">
            {claims.map((c) => (
              <li key={c.id} className="flex justify-between font-mono text-[var(--fg)]">
                <span>
                  {c.packageName} ({c.proofRef})
                </span>
                <span className="text-emerald-400">{c.status}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold text-[var(--fg)]">
            Dispute Tracker ({initialDisputes.length})
          </h2>
          <ul className="mt-3 space-y-2 text-xs">
            {initialDisputes.map((d) => (
              <li key={d.id} className="rounded border border-[var(--border)] bg-[var(--bg)] p-2.5">
                <div className="flex justify-between font-mono">
                  <span className="text-[var(--fg)]">
                    {d.packageName} · {d.ruleCode}
                  </span>
                  <span className="text-amber-300">{d.status}</span>
                </div>
                <p className="mt-1 text-[var(--muted)]">{d.rationale}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
