'use client';

import { motion, useReducedMotion } from 'motion/react';

export function RadialScoreGauge({
  score,
  status,
  size = 96,
}: {
  score: string | number | null | undefined;
  status?: string | null;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const numeric = score !== null && score !== undefined ? Number(score) : null;
  const pct = numeric !== null && Number.isFinite(numeric) ? Math.max(0, Math.min(100, numeric)) : 0;

  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  const ringColor =
    numeric === null
      ? 'var(--muted)'
      : pct >= 90
        ? '#10b981'
        : pct >= 70
          ? '#f59e0b'
          : '#ef4444';

  return (
    <div className="flex items-center gap-4">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={reduced ? { strokeDashoffset: offset } : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-lg font-bold tabular-nums text-[var(--fg)]">
            {numeric !== null ? `${numeric.toFixed(1)}%` : 'N/A'}
          </span>
        </div>
      </div>

      <div>
        <div className="text-xs text-[var(--muted)]">SemVer Reliability Score</div>
        <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--fg)]">
          {status ?? 'UNANALYZED'}
        </div>
        <div className="mt-0.5 text-[11px] text-[var(--muted)]">
          {numeric !== null ? 'Strict >=1.0.0 transition index' : 'Excluded from strict penalties'}
        </div>
      </div>
    </div>
  );
}
