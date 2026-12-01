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
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis
            dataKey="transition"
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={{ stroke: '#334155' }}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={{ stroke: '#334155' }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0f172a',
              border: '1px solid #334155',
              borderRadius: '8px',
              color: '#f8fafc',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="info" name="Findings" radius={[6, 6, 0, 0]}>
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
