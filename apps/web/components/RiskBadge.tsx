'use client';

import type { ReactNode } from 'react';

export function CategoryBadge({ category }: { category: string }) {
  const styles: Record<string, string> = {
    TYPE_BREAK: 'border-red-500/40 bg-red-500/15 text-red-300',
    MANIFEST_BREAK: 'border-red-500/40 bg-red-500/15 text-red-300',
    RUNTIME_SHIFT: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    PRE_1_0_BREAK: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    PATCH_INFO: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
    UNVERIFIED: 'border-slate-500/40 bg-slate-500/20 text-slate-300',
    COMPLIANT: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${styles[category] ?? 'border-slate-600 bg-slate-800 text-slate-200'}`}
    >
      {category}
    </span>
  );
}

export function StatusPill({
  variant,
  children,
}: {
  variant: 'danger' | 'warn' | 'info' | 'success' | 'neutral';
  children: ReactNode;
}) {
  const map = {
    danger: 'border-red-500/40 bg-red-500/15 text-red-200',
    warn: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
    info: 'border-blue-500/40 bg-blue-500/15 text-blue-200',
    success: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
    neutral: 'border-slate-600/60 bg-slate-800/80 text-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${map[variant]}`}
    >
      {children}
    </span>
  );
}
