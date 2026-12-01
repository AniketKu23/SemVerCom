'use client';

import { SEMVER_RULES } from '@semvercop/shared/rules';
import { useMemo, useState } from 'react';
import { CategoryBadge } from './RiskBadge';

export function RulesCatalogClient() {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const filtered = useMemo(
    () =>
      SEMVER_RULES.filter((r) => {
        if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          r.code.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q)
        );
      }),
    [categoryFilter, search],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rule category filter">
          {['ALL', 'TYPE_BREAK', 'MANIFEST_BREAK', 'RUNTIME_SHIFT', 'PATCH_INFO', 'UNVERIFIED'].map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs ${
                  categoryFilter === cat
                    ? 'bg-emerald-400 font-semibold text-slate-950'
                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
                }`}
              >
                {cat}
              </button>
            ),
          )}
        </div>

        <input
          type="search"
          aria-label="Filter rules"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search rule code or keyword..."
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--fg)] placeholder-[var(--muted)] outline-none focus:border-emerald-500"
        />
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Rule reference table"
        className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3">Rule Code</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Required Bump</th>
              <th className="px-4 py-3">Explanation & Safe Counterpart</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filtered.map((rule) => (
              <tr key={rule.code} className="align-top">
                <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[var(--fg)]">
                  <div>{rule.code}</div>
                  <div className="mt-1 font-sans font-normal text-[var(--muted)]">{rule.title}</div>
                </td>
                <td className="px-4 py-3.5">
                  <CategoryBadge category={rule.category} />
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-[var(--fg)]">{rule.requiredBump}</td>
                <td className="px-4 py-3.5 text-xs text-[var(--muted)]">
                  <p className="text-[var(--fg)]">{rule.summary}</p>
                  <p className="mt-1">{rule.whyItBreaks}</p>
                  <p className="mt-1 text-[var(--accent-fg)]">Safe counterpart: {rule.safeCounterpart}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
