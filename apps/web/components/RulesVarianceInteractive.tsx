'use client';

import { useState } from 'react';
import { MorphingTabs } from './fx';

export function RulesVarianceInteractive() {
  const [mode, setMode] = useState<'contravariant' | 'covariant'>('contravariant');

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--fg)]">
            Interactive Variance Explorer
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Toggle between input parameter contravariance and return output covariance.
          </p>
        </div>

        <MorphingTabs
          layoutId="rules-variance-mode"
          ariaLabel="Variance direction toggle"
          value={mode}
          onChange={(v) => setMode(v as 'contravariant' | 'covariant')}
          items={[
            { id: 'contravariant', label: 'Inputs (Contravariant)' },
            { id: 'covariant', label: 'Outputs (Covariant)' },
          ]}
        />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-4">
          <div className="font-mono text-xs font-semibold text-[var(--status-danger-fg)]">
            {mode === 'contravariant'
              ? 'Breaking Narrowing (PARAM_TYPE_NARROWED)'
              : 'Breaking Widening (RETURN_TYPE_WIDENED)'}
          </div>
          <pre tabIndex={0} className="mt-2 overflow-x-auto font-mono text-xs text-[var(--fg)]">
            {mode === 'contravariant'
              ? `v1: parse(input: string | number): void\nv2: parse(input: string): void\n// Callers passing 42 now fail TS2345!`
              : `v1: getId(): string\nv2: getId(): string | null\n// Callers expecting string now fail TS2322!`}
          </pre>
        </div>

        <div className="rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-4">
          <div className="font-mono text-xs font-semibold text-[var(--status-success-fg)]">
            {mode === 'contravariant'
              ? 'Safe Widening (Caller-Compatible)'
              : 'Safe Narrowing (Caller-Compatible)'}
          </div>
          <pre tabIndex={0} className="mt-2 overflow-x-auto font-mono text-xs text-[var(--fg)]">
            {mode === 'contravariant'
              ? `v1: parse(input: string): void\nv2: parse(input: string | number): void\n// All prior string calls continue passing cleanly.`
              : `v1: getId(): string | null\nv2: getId(): string\n// Narrower return satisfies every caller expectation.`}
          </pre>
        </div>
      </div>
    </div>
  );
}
