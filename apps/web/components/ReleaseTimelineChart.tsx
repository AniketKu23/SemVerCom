'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ExplorerDiffSummary } from '../modules/explorer/types';

export function ReleaseTimelineChart({ diffs }: { diffs: ExplorerDiffSummary[] }) {
  if (!diffs.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-sm text-[var(--muted)]">
        No version transitions analyzed yet for this package.
      </div>
    );
  }

  const chartData = [...diffs]
    .slice(0, 12)
    .reverse()
    .map((d) => ({
      transition: `${d.fromVersion}→${d.toVersion}`,
      breaking: d.breakingCount,
      runtimeShift: d.runtimeShiftCount,
      info: Math.max(1, d.breakingCount + d.runtimeShiftCount + d.infoCount),
      actualTotal: d.breakingCount + d.runtimeShiftCount + d.infoCount,
      semverViolation: d.semverViolation,
      hasRuntimeShift: d.hasRuntimeShift,
    }));

  return (
    <div className="h-56 w-full" role="img" aria-label="Release stability timeline chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            dataKey="transition"
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            axisLine={{ stroke: 'var(--border)' }}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            axisLine={{ stroke: 'var(--border)' }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              color: 'var(--fg)',
              fontSize: '12px',
            }}
            formatter={(_value, _name, item) => {
              const payload = item?.payload as { actualTotal?: number; semverViolation?: boolean } | undefined;
              const count = payload?.actualTotal ?? 0;
              const label = payload?.semverViolation ? 'SemVer Violation' : 'Findings';
              return [`${count} total`, label];
            }}
          />
          <Bar dataKey="info" name="Findings" radius={[6, 6, 0, 0]} isAnimationActive={false} maxBarSize={56}>
            {chartData.map((entry, idx) => (
              <Cell
                key={`cell-${idx}`}
                fill={
                  entry.semverViolation
                    ? '#ef4444'
                    : entry.hasRuntimeShift
                      ? '#f59e0b'
                      : '#10b981'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
