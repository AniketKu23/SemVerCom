'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { ExplorerFindingItem, PairComparisonData } from '../modules/explorer/types';
import { PolicyBanners } from './PolicyBanners';
import { CategoryBadge, StatusPill } from './RiskBadge';

const PIPELINE_STAGES = [
  'QUEUED',
  'DISPATCHED',
  'FETCHING_TARBALL',
  'PARSING_AST',
  'DIFFING_TYPES',
  'COMPLETED',
] as const;

export function WhyItBreaksCard({ finding }: { finding: ExplorerFindingItem }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <article
      className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      data-testid={`finding-card-${finding.ruleCode}`}
    >
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--surface-muted)]/60 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={finding.category} />
          <span className="rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-xs text-[var(--fg)]">
            {finding.ruleCode}
          </span>
          <span className="font-mono text-sm font-semibold text-[var(--fg)]">
            {finding.symbolName}
          </span>
          <span className="text-xs text-[var(--muted)]">({finding.entrypoint})</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden rounded border border-[var(--border)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)] sm:inline">
            Requires {finding.requiredBump}
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-[var(--border)] px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
            <span>Kind: <strong className="text-[var(--fg)]">{finding.symbolKind}</strong></span>
            <span>Severity: <strong className="text-[var(--fg)]">{finding.severity}</strong></span>
            <span>Confidence: <strong className="text-[var(--fg)]">{finding.confidence}</strong></span>
          </div>

          <p className="text-sm leading-relaxed text-[var(--fg)]">{finding.explanation}</p>

          {(finding.beforeSignature || finding.afterSignature) && (
            <div className="grid gap-3 xl:grid-cols-2">
              <div className="rounded-lg border border-red-500/30 bg-[var(--bg)] p-3">
                <div className="mb-1.5 font-mono text-[11px] font-medium text-[var(--status-danger-fg)]">
                  Before
                </div>
                <pre tabIndex={0} className="overflow-x-auto font-mono text-xs text-[var(--fg)]">
                  <code>{finding.beforeSignature ?? '—'}</code>
                </pre>
              </div>
              <div className="rounded-lg border border-emerald-500/30 bg-[var(--bg)] p-3">
                <div className="mb-1.5 font-mono text-[11px] font-medium text-[var(--status-success-fg)]">
                  After
                </div>
                <pre tabIndex={0} className="overflow-x-auto font-mono text-xs text-[var(--fg)]">
                  <code>{finding.afterSignature ?? '— (removed)'}</code>
                </pre>
              </div>
            </div>
          )}

          {finding.reproSnippet && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="mb-1.5 font-mono text-[11px] font-medium text-[var(--status-warn-fg)]">
                Minimal Breaking Consumer Snippet
              </div>
              <pre tabIndex={0} className="overflow-x-auto font-mono text-xs text-[var(--fg)]">
                <code>{finding.reproSnippet}</code>
              </pre>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function DiffInspectorClient({ data }: { data: PairComparisonData }) {
  const router = useRouter();
  const [fromVer, setFromVer] = useState(data.fromVersion);
  const [toVer, setToVer] = useState(data.toVersion);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedEntrypoint, setSelectedEntrypoint] = useState<string>('ALL');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [queuing, setQueuing] = useState(false);

  const entrypoints = useMemo(
    () => ['ALL', ...Array.from(new Set(data.findings.map((f) => f.entrypoint)))],
    [data.findings],
  );

  const categories = ['ALL', 'TYPE_BREAK', 'MANIFEST_BREAK', 'RUNTIME_SHIFT', 'PATCH_INFO', 'UNVERIFIED'];

  const filteredFindings = useMemo(
    () =>
      data.findings.filter((f) => {
        if (selectedCategory !== 'ALL' && f.category !== selectedCategory) return false;
        if (selectedEntrypoint !== 'ALL' && f.entrypoint !== selectedEntrypoint) return false;
        return true;
      }),
    [data.findings, selectedCategory, selectedEntrypoint],
  );

  const jobQuery = useQuery<{ status: string; errorMessage?: string | null }>({
    queryKey: ['inline-scan-job', activeJobId],
    enabled: Boolean(activeJobId),
    queryFn: async () => {
      const res = await fetch(`/api/jobs/${activeJobId}`);
      if (!res.ok) throw new Error('Failed to fetch job state');
      return res.json();
    },
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      if (st === 'COMPLETED' || st?.startsWith('FAILED')) return false;
      return 2500;
    },
  });

  useEffect(() => {
    if (jobQuery.data?.status === 'COMPLETED') {
      router.refresh();
    }
  }, [jobQuery.data?.status, router]);

  const navigatePair = (nextFrom: string, nextTo: string) => {
    router.push(
      `${buildPackageRoute('compare', data.package.name)}?from=${encodeURIComponent(nextFrom)}&to=${encodeURIComponent(nextTo)}`,
    );
  };

  const triggerInlineScan = async () => {
    setQueuing(true);
    setQueueError(null);
    try {
      const res = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageName: data.package.name,
          fromVersion: data.fromVersion,
          toVersion: data.toVersion,
        }),
      });
      const json = (await res.json()) as { jobId?: string; status?: string; message?: string };
      if (!res.ok) {
        setQueueError(json.message ?? 'Could not queue analysis scan.');
        return;
      }
      if (json.status === 'COMPLETED') {
        router.refresh();
      } else if (json.jobId) {
        setActiveJobId(json.jobId);
      }
    } catch {
      setQueueError('Network error starting scan.');
    } finally {
      setQueuing(false);
    }
  };

  const versionOptions = data.availableVersions.length
    ? data.availableVersions
    : [data.fromVersion, data.toVersion];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <Link href={buildPackageRoute('pkg', data.package.name)} className="hover:text-[var(--fg)]">
          ← Back to {data.package.name} Explorer
        </Link>
        <span>Source: {data.source}</span>
      </div>

      <section className="sticky top-[57px] z-30 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-4 backdrop-blur-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-mono text-xl font-semibold text-[var(--fg)] sm:text-2xl">
              {data.package.name}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              TypeScript <code className="font-mono">.d.ts</code> & Manifest AST Diff Inspector
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="From version"
              value={fromVer}
              onChange={(e) => {
                setFromVer(e.target.value);
                navigatePair(e.target.value, toVer);
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--fg)]"
            >
              {versionOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => navigatePair(toVer, fromVer)}
              aria-label="Swap from and to versions"
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--muted)] hover:text-[var(--fg)]"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <select
              aria-label="To version"
              value={toVer}
              onChange={(e) => {
                setToVer(e.target.value);
                navigatePair(fromVer, e.target.value);
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--fg)]"
            >
              {versionOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <PolicyBanners
        isDefinitelyTyped={data.package.isDefinitelyTyped}
        isZeroMajor={data.isZeroMajor}
      />

      {!data.cached || !data.diff ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-lg font-semibold text-[var(--fg)]">
            Transition Not Yet Analyzed ({data.fromVersion} → {data.toVersion})
          </h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            No cached AST diff exists yet for this release pair. Trigger a deterministic worker scan to extract declarations and evaluate SemVer rules.
          </p>

          {queueError && (
            <p className="mt-3 text-xs text-red-400" role="alert">
              {queueError}
            </p>
          )}

          {!activeJobId ? (
            <button
              type="button"
              disabled={queuing}
              onClick={triggerInlineScan}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {queuing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
              Analyze Transition Now
            </button>
          ) : (
            <div className="mt-5 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="text-xs font-medium text-[var(--fg)]">
                Live Scan Job: <code className="font-mono">{activeJobId}</code>
              </div>
              {PIPELINE_STAGES.map((stage) => {
                const st = jobQuery.data?.status ?? 'QUEUED';
                const idx = PIPELINE_STAGES.indexOf(st as (typeof PIPELINE_STAGES)[number]);
                const curIdx = PIPELINE_STAGES.indexOf(stage);
                const done = idx >= curIdx;
                return (
                  <div key={stage} className="flex items-center gap-2 font-mono text-xs">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                    )}
                    <span className={done ? 'text-[var(--fg)]' : 'text-[var(--muted)]'}>{stage}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          <section
            className={`rounded-2xl border p-5 ${
              data.diff.semverViolation
                ? 'border-red-500/40 bg-red-500/10'
                : 'border-emerald-500/40 bg-emerald-500/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {data.diff.semverViolation ? (
                  <ShieldAlert className="h-6 w-6 text-red-400" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-6 w-6 text-emerald-400" aria-hidden="true" />
                )}
                <div>
                  <h2 className="text-base font-semibold text-[var(--fg)]">
                    {data.diff.semverViolation
                      ? `SemVer Violation Detected in ${data.diff.bumpType} Release`
                      : `No Strict SemVer Violation (${data.diff.bumpType})`}
                  </h2>
                  <p className="text-xs text-[var(--muted)]">
                    {data.diff.breakingCount} breaking · {data.diff.runtimeShiftCount} runtime shift ·{' '}
                    {data.diff.infoCount} informational · {data.diff.unverifiedCount} unverified
                  </p>
                </div>
              </div>

              <StatusPill variant={data.diff.semverViolation ? 'danger' : 'success'}>
                {data.fromVersion} → {data.toVersion}
              </StatusPill>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by rule category">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs ${
                    selectedCategory === cat
                      ? 'bg-emerald-400 font-semibold text-slate-950'
                      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-slate-500'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {entrypoints.length > 2 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by entrypoint">
                {entrypoints.map((ep) => (
                  <button
                    key={ep}
                    type="button"
                    onClick={() => setSelectedEntrypoint(ep)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs ${
                      selectedEntrypoint === ep
                        ? 'bg-slate-200 font-semibold text-slate-900'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                    }`}
                  >
                    {ep}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3" aria-label="Compatibility findings">
            {filteredFindings.length === 0 ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
                No findings match the current filter selection.
              </div>
            ) : (
              filteredFindings.map((finding) => (
                <WhyItBreaksCard key={finding.id} finding={finding} />
              ))
            )}
          </section>
        </>
      )}
    </main>
  );
}
