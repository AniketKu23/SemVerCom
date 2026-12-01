'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitCompare,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PackageExplorerData } from '../modules/explorer/types';
import { PolicyBanners } from './PolicyBanners';
import { ReleaseTimelineChart } from './ReleaseTimelineChart';
import { StatusPill } from './RiskBadge';

type TabKey = 'transitions' | 'manifests' | 'compare';

export function PackageExplorerClient({ data }: { data: PackageExplorerData }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('transitions');
  const [copiedBadge, setCopiedBadge] = useState(false);

  const versionNames = data.versions.map((v) => v.version);
  const [fromVer, setFromVer] = useState(versionNames[1] ?? versionNames[0] ?? '');
  const [toVer, setToVer] = useState(versionNames[0] ?? '');
  const [scanPending, setScanPending] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const hasZeroMajor = data.versions.some((v) => v.isZeroMajor);
  const badgeSnippet = `[![SemVerCop](https://semvercop.dev/api/badge/${data.package.name}.svg)](https://semvercop.dev${buildPackageRoute('pkg', data.package.name)})`;

  const copyBadge = async () => {
    try {
      await navigator.clipboard.writeText(badgeSnippet);
      setCopiedBadge(true);
      setTimeout(() => setCopiedBadge(false), 1800);
    } catch {
      // Clipboard unavailable in non-HTTPS test contexts
    }
  };

  const triggerScan = async () => {
    if (!fromVer || !toVer) return;
    setScanPending(true);
    setScanError(null);
    try {
      const res = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageName: data.package.name,
          fromVersion: fromVer,
          toVersion: toVer,
        }),
      });
      const json = (await res.json()) as { jobId?: string; status?: string; message?: string };
      if (!res.ok) {
        setScanError(json.message ?? 'Unable to queue scan.');
        return;
      }
      if (json.status === 'COMPLETED') {
        router.push(
          `${buildPackageRoute('compare', data.package.name)}?from=${encodeURIComponent(fromVer)}&to=${encodeURIComponent(toVer)}`,
        );
      } else if (json.jobId) {
        router.push(`/jobs/${json.jobId}`);
      }
    } catch {
      setScanError('Network error queueing scan.');
    } finally {
      setScanPending(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 lg:flex-row lg:items-center">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-semibold text-[var(--fg)] sm:text-3xl">
              {data.package.name}
            </h1>
            {data.package.latestTag && (
              <StatusPill variant="info">latest v{data.package.latestTag}</StatusPill>
            )}
            {data.package.category && (
              <StatusPill variant="neutral">{data.package.category}</StatusPill>
            )}
            {data.package.isVerifiedMaintainer && (
              <StatusPill variant="success">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Maintainer
              </StatusPill>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
            {data.package.repositoryUrl && (
              <a
                href={data.package.repositoryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[var(--fg)]"
              >
                Repository <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            <span>Source: {data.source}</span>
            <span>{data.versions.length} versions indexed</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={copyBadge}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--muted)] hover:text-[var(--fg)]"
            >
              {copiedBadge ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedBadge ? 'Copied SVG Badge Markdown' : 'Copy SVG Badge Markdown'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-5 py-4">
          <div className="text-right">
            <div className="text-xs text-[var(--muted)]">SemVer Reliability Score</div>
            <div className="mt-1 font-mono text-3xl font-bold text-[var(--fg)]">
              {data.score?.reliabilityScore ? `${Number(data.score.reliabilityScore).toFixed(1)}%` : 'Excluded'}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--muted)]">
              {data.score?.qualificationStatus ?? 'UNANALYZED'}
            </div>
          </div>
        </div>
      </div>

      <PolicyBanners
        isDefinitelyTyped={data.package.isDefinitelyTyped}
        isZeroMajor={hasZeroMajor}
        typesSiblingName={data.package.typesSiblingName}
      />

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--fg)]">Release Stability Timeline</h2>
            <p className="text-xs text-[var(--muted)]">
              Red = SemVer Violation · Amber = Runtime Shift · Emerald = Compliant Transition
            </p>
          </div>
        </div>
        <ReleaseTimelineChart diffs={data.diffs} />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3" role="tablist" aria-label="Package explorer tabs">
          {(
            [
              ['transitions', `Transitions (${data.diffs.length})`],
              ['manifests', `Manifest History (${data.versions.length})`],
              ['compare', 'Custom Compare'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
                activeTab === key
                  ? 'bg-emerald-400 text-slate-950'
                  : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'transitions' && (
          <div
            tabIndex={0}
            role="region"
            aria-label="Package release transitions table"
            className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]"
          >
            {data.diffs.length === 0 ? (
              <div className="space-y-3 p-6 text-sm text-[var(--muted)]">
                <p>No cached version-pair AST diffs exist for this package yet.</p>
                {fromVer && toVer && (
                  <button
                    type="button"
                    disabled={scanPending}
                    onClick={triggerScan}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                  >
                    {scanPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Analyze {fromVer} → {toVer}
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3">Transition</th>
                    <th className="px-4 py-3">Bump</th>
                    <th className="px-4 py-3">Verdict</th>
                    <th className="px-4 py-3">Findings</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.diffs.map((d) => {
                    const href = `${buildPackageRoute('compare', data.package.name)}?from=${encodeURIComponent(d.fromVersion)}&to=${encodeURIComponent(d.toVersion)}`;
                    return (
                      <tr key={d.id} className="hover:bg-[var(--surface-muted)]/60">
                        <td className="px-4 py-3 font-mono text-xs text-[var(--fg)]">
                          {d.fromVersion} → {d.toVersion}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--muted)]">{d.bumpType}</td>
                        <td className="px-4 py-3">
                          {d.semverViolation ? (
                            <StatusPill variant="danger">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              SemVer Violation
                            </StatusPill>
                          ) : (
                            <StatusPill variant="success">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Compliant
                            </StatusPill>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--muted)]">
                          {d.breakingCount} breaking · {d.runtimeShiftCount} runtime · {d.infoCount} info
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={href}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-fg)] hover:opacity-80"
                          >
                            Inspect Diff <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'manifests' && (
          <div className="space-y-3">
            {data.versions.map((v) => (
              <div
                key={v.version}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[var(--fg)]">v{v.version}</span>
                  <span className="text-[var(--muted)]">
                    engines.node:{' '}
                    <code className="font-mono text-[var(--fg)]">{v.manifest?.enginesNode ?? 'unspecified'}</code>
                  </span>
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="font-medium text-[var(--muted)]">exports / types</div>
                    <pre className="mt-1 overflow-x-auto rounded-lg bg-[var(--bg)] p-2.5 font-mono text-[11px] text-[var(--fg)]">
                      {JSON.stringify(
                        v.manifest?.exportsJson && Object.keys(v.manifest.exportsJson).length
                          ? v.manifest.exportsJson
                          : { types: v.manifest?.typesField ?? null },
                        null,
                        2,
                      )}
                    </pre>
                  </div>
                  <div>
                    <div className="font-medium text-[var(--muted)]">peerDependencies</div>
                    <pre className="mt-1 overflow-x-auto rounded-lg bg-[var(--bg)] p-2.5 font-mono text-[11px] text-[var(--fg)]">
                      {JSON.stringify(v.manifest?.peerDependenciesJson ?? {}, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'compare' && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs text-[var(--muted)]">
                From Version
                <select
                  value={fromVer}
                  onChange={(e) => setFromVer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--fg)]"
                >
                  {versionNames.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-[var(--muted)]">
                To Version
                <select
                  value={toVer}
                  onChange={(e) => setToVer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--fg)]"
                >
                  {versionNames.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {scanError && (
              <p className="mt-3 text-xs text-red-400" role="alert">
                {scanError}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href={`${buildPackageRoute('compare', data.package.name)}?from=${encodeURIComponent(fromVer)}&to=${encodeURIComponent(toVer)}`}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                Open Diff Inspector
              </Link>

              <button
                type="button"
                disabled={scanPending}
                onClick={triggerScan}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--fg)] hover:border-emerald-500/60"
              >
                {scanPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Queue Fresh Worker Scan
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
