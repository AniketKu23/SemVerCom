'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import {
  ArrowRight,
  Check,
  Copy,
  FileText,
  Loader2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  formatAuditMarkdown,
  type AuditReportDTO,
} from '../modules/audits/markdown';
import { MorphingTabs, RollingMetric, ShimmerButton } from './fx';
import { CategoryBadge, StatusPill } from './RiskBadge';

export function AuditReportClient({ initialReport }: { initialReport: AuditReportDTO }) {
  const reduced = useReducedMotion();
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [copiedMd, setCopiedMd] = useState(false);
  const [showMarkdown, setShowMarkdown] = useState(false);
  const [queueingMissing, setQueueingMissing] = useState(false);
  const [queuedJobsCount, setQueuedJobsCount] = useState<number | null>(null);

  const coveragePct = useMemo(() => {
    const eligible = initialReport.items.filter((i) => i.inRangeRisk !== 'SKIPPED').length;
    if (eligible === 0) return 100;
    const covered = initialReport.items.filter(
      (i) => i.coverageStatus === 'FULL' || i.coverageStatus === 'PARTIAL',
    ).length;
    return Math.round((covered / eligible) * 100);
  }, [initialReport.items]);

  const filteredItems = useMemo(
    () =>
      initialReport.items.filter((item) => {
        if (riskFilter === 'ALL') return true;
        return item.inRangeRisk === riskFilter;
      }),
    [initialReport.items, riskFilter],
  );

  const markdownSummary = useMemo(
    () =>
      formatAuditMarkdown(
        initialReport,
        typeof window !== 'undefined' ? window.location.origin : 'https://semvercop.dev',
      ),
    [initialReport],
  );

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownSummary);
    } catch {
      // Clipboard API may be blocked in headless HTTP contexts
    }
    setCopiedMd(true);
    setShowMarkdown(true);
    setTimeout(() => setCopiedMd(false), 2000);
  };

  const queueMissingScans = async () => {
    const uncached = initialReport.items.filter(
      (i) => i.inRangeRisk === 'UNANALYZED' && i.currentVersion && i.maxInRangeVersion,
    );
    if (!uncached.length) {
      setQueuedJobsCount(0);
      return;
    }
    setQueueingMissing(true);
    let queued = 0;
    for (const item of uncached.slice(0, 10)) {
      try {
        const res = await fetch('/api/scans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            packageName: item.packageName,
            fromVersion: item.currentVersion,
            toVersion: item.maxInRangeVersion,
          }),
        });
        if (res.ok) queued++;
      } catch {
        // Ignore transient individual scan errors
      }
    }
    setQueuedJobsCount(queued);
    setQueueingMissing(false);
  };

  const safeCount = initialReport.items.filter((i) => i.inRangeRisk === 'SAFE').length;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/audit" className="text-xs text-[var(--muted)] hover:text-[var(--fg)]">
            ← New Manifest / Lockfile Audit
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--fg)] sm:text-3xl">
            Blast-Radius Audit Report
          </h1>
          <p className="mt-1 font-mono text-xs text-[var(--muted)]">
            ID: {initialReport.id} · Source: {initialReport.source}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={queueingMissing}
            onClick={queueMissingScans}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] transition hover:border-emerald-500/60"
          >
            {queueingMissing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 text-[var(--accent-fg)]" aria-hidden="true" />
            )}
            Queue Missing Scans
          </button>

          <ShimmerButton
            type="button"
            onClick={copyMarkdown}
            className="rounded-lg px-3.5 py-2 text-xs"
          >
            {copiedMd ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedMd ? 'Copied Markdown PR Summary' : 'Copy Markdown PR Summary'}
          </ShimmerButton>
        </div>
      </div>

      {queuedJobsCount !== null && (
        <div
          role="status"
          className="rounded-xl border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-4 py-2.5 text-xs text-[var(--status-info-fg)]"
        >
          {queuedJobsCount > 0 ? (
            <>
              Queued {queuedJobsCount} uncached transition scans.{' '}
              <Link href="/jobs" className="underline">
                Monitor Live Worker Jobs →
              </Link>
            </>
          ) : (
            'All dependencies with resolved version ranges are already evaluated.'
          )}
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-2xl font-semibold text-[var(--status-danger-fg)]">
            <RollingMetric value={initialReport.riskyInRangeCount} />
          </div>
          <div className="mt-0.5 text-xs text-[var(--muted)]">Risky in ^ Range</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-2xl font-semibold text-[var(--accent-fg)]">
            <RollingMetric value={safeCount} />
          </div>
          <div className="mt-0.5 text-xs text-[var(--muted)]">Safe Upgrades</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-2xl font-semibold text-[var(--status-warn-fg)]">
            <RollingMetric value={initialReport.majorJumpRiskCount} />
          </div>
          <div className="mt-0.5 text-xs text-[var(--muted)]">Major Jumps Available</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-2xl font-semibold text-[var(--fg)]">
            <RollingMetric value={initialReport.uncachedCount} />
          </div>
          <div className="mt-0.5 text-xs text-[var(--muted)]">Uncached Deps</div>
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>AST Coverage ({coveragePct}%)</span>
          <span className="font-mono">{initialReport.totalDeps} total dependencies</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg)]">
          <motion.div
            className="h-full bg-emerald-400"
            initial={reduced ? { width: `${coveragePct}%` } : { width: '0%' }}
            animate={{ width: `${coveragePct}%` }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            aria-hidden="true"
          />
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-2">
        <MorphingTabs
          layoutId="audit-risk-filter"
          ariaLabel="Filter dependencies by risk"
          roleMode="group"
          value={riskFilter}
          onChange={setRiskFilter}
          items={['ALL', 'TYPE_BREAK', 'MANIFEST_BREAK', 'RUNTIME_SHIFT', 'SAFE', 'UNANALYZED', 'SKIPPED'].map(
            (tier) => ({ id: tier, label: tier }),
          )}
        />

        <button
          type="button"
          onClick={() => setShowMarkdown((p) => !p)}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--fg)]"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          {showMarkdown ? 'Hide Markdown Preview' : 'Show Markdown Preview'}
        </button>
      </section>

      {showMarkdown && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Markdown PR Summary
          </h2>
          <pre
            tabIndex={0}
            data-testid="audit-markdown-preview"
            className="mt-2 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--fg)]"
          >
            {markdownSummary}
          </pre>
        </section>
      )}

      <div
        tabIndex={0}
        role="region"
        aria-label="Dependency risk blast-radius table"
        className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Declared</th>
              <th className="px-4 py-3">Current → Max in Range</th>
              <th className="px-4 py-3">Latest</th>
              <th className="px-4 py-3">Safe Pin</th>
              <th className="px-4 py-3">Risk Tier</th>
              <th className="px-4 py-3 text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filteredItems.map((item) => {
              const inspectHref =
                item.currentVersion && item.maxInRangeVersion
                  ? `${buildPackageRoute('compare', item.packageName)}?from=${encodeURIComponent(item.currentVersion)}&to=${encodeURIComponent(item.maxInRangeVersion)}`
                  : buildPackageRoute('pkg', item.packageName);

              return (
                <tr key={item.id} className="transition hover:bg-[var(--surface-muted)]/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--fg)]">
                    <Link
                      href={buildPackageRoute('pkg', item.packageName)}
                      className="hover:text-[var(--accent-fg)]"
                    >
                      {item.packageName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--muted)]">
                    {item.declaredRange}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--fg)]">
                    {item.currentVersion ?? '—'} → {item.maxInRangeVersion ?? '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--muted)]">
                    {item.latestVersion ?? '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--accent-fg)]">
                    {item.recommendedSafePin ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    {item.inRangeRisk === 'SAFE' ? (
                      <StatusPill variant="success">SAFE</StatusPill>
                    ) : item.inRangeRisk === 'TYPE_BREAK' || item.inRangeRisk === 'MANIFEST_BREAK' ? (
                      <CategoryBadge category={item.inRangeRisk} />
                    ) : item.inRangeRisk === 'RUNTIME_SHIFT' ? (
                      <CategoryBadge category="RUNTIME_SHIFT" />
                    ) : (
                      <StatusPill variant="neutral">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        {item.inRangeRisk}
                      </StatusPill>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {item.inRangeRisk !== 'SKIPPED' ? (
                      <Link
                        href={inspectHref}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-fg)] hover:opacity-80"
                      >
                        Inspect <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="text-xs text-[var(--muted)]">Non-registry</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
