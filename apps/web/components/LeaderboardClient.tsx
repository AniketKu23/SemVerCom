'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import { Award } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { LeaderboardRowDTO } from '../modules/scores/service';
import { MorphingTabs, RadialScoreGauge, TiltPerspectiveCard } from './fx';
import { StatusPill } from './RiskBadge';

const CATEGORIES = ['All', 'Validation', 'Data Fetching', 'CLI', 'Types', 'Experimental'];

export function LeaderboardClient({ initialRows }: { initialRows: LeaderboardRowDTO[] }) {
  const [category, setCategory] = useState('All');
  const [includeExcluded, setIncludeExcluded] = useState(false);

  const visible = useMemo(() => {
    const filtered = initialRows.filter((r) => {
      if (!includeExcluded && r.qualificationStatus !== 'QUALIFIED') return false;
      if (category !== 'All' && r.category !== category) return false;
      return true;
    });
    return filtered.map((r, i) => ({ ...r, rank: i + 1 }));
  }, [initialRows, category, includeExcluded]);

  const podium = useMemo(
    () =>
      initialRows
        .filter((r) => r.qualificationStatus === 'QUALIFIED' && r.reliabilityScore !== null)
        .slice(0, 3),
    [initialRows],
  );

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight text-[var(--fg)]">
            <Award className="h-7 w-7 text-[var(--accent-fg)]" aria-hidden="true" />
            SemVer Honesty Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Strict <code className="font-mono">&gt;=1.0.0</code> packages ranked by deterministic TypeScript API compatibility.{' '}
            <Link href="/rules" className="text-[var(--accent-fg)] underline">
              Scoring formula →
            </Link>
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)]">
          <input
            type="checkbox"
            checked={includeExcluded}
            onChange={(e) => setIncludeExcluded(e.target.checked)}
          />
          Show Pre-1.0 (0.x.y) &amp; @types/*
        </label>
      </header>

      {/* Top-3 Podium Cards */}
      {podium.length > 0 && (
        <section aria-label="Top ranked packages" className="grid gap-4 md:grid-cols-3">
          {podium.map((row, idx) => (
            <TiltPerspectiveCard
              key={`podium-${row.packageName}`}
              beam={idx === 0 ? 'emerald' : 'blue'}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs text-[var(--accent-fg)]">#{idx + 1} Ecosystem Leader</div>
                  <div className="mt-1 truncate font-mono text-base font-semibold text-[var(--fg)]">
                    {row.packageName}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">{row.category ?? 'General'}</div>
                </div>
                <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)]">
                  {row.cleanTransitionsCount}/{row.strictTransitionsCount} clean
                </span>
              </div>
              <div className="mt-4">
                <RadialScoreGauge
                  score={row.reliabilityScore}
                  status={row.qualificationStatus}
                  size={74}
                />
              </div>
            </TiltPerspectiveCard>
          ))}
        </section>
      )}

      <MorphingTabs
        layoutId="leaderboard-categories"
        ariaLabel="Filter leaderboard by category"
        roleMode="group"
        value={category}
        onChange={setCategory}
        items={CATEGORIES.map((cat) => ({ id: cat, label: cat }))}
      />

      <div
        tabIndex={0}
        role="region"
        aria-label="SemVer honesty leaderboard table"
        className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Reliability Score</th>
              <th className="px-4 py-3">Clean / Strict</th>
              <th className="px-4 py-3">Type / Manifest Breaks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {visible.map((row) => (
              <tr key={row.packageName} className="transition hover:bg-[var(--surface-muted)]/60">
                <td className="px-4 py-3 font-mono text-xs text-[var(--muted)]">#{row.rank}</td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--fg)]">
                  <Link href={buildPackageRoute('pkg', row.packageName)} className="hover:text-[var(--accent-fg)]">
                    {row.packageName}
                  </Link>
                </td>
                <td className="px-4 py-3 text-xs text-[var(--muted)]">{row.category ?? 'General'}</td>
                <td className="px-4 py-3">
                  {row.reliabilityScore !== null ? (
                    <StatusPill variant={Number(row.reliabilityScore) >= 90 ? 'success' : 'warn'}>
                      {Number(row.reliabilityScore).toFixed(2)}%
                    </StatusPill>
                  ) : (
                    <StatusPill variant="neutral">{row.qualificationStatus}</StatusPill>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--fg)]">
                  {row.cleanTransitionsCount} / {row.strictTransitionsCount}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--muted)]">
                  {row.typeBreakTransitions} type · {row.manifestBreakTransitions} manifest
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
