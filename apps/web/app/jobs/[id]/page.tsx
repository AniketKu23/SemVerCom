'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { use } from 'react';
import { BorderBeam, LivePulseIndicator } from '../../../components/fx';

const STAGES = [
  'QUEUED',
  'DISPATCHED',
  'FETCHING_TARBALL',
  'PARSING_AST',
  'DIFFING_TYPES',
  'COMPLETED',
] as const;

interface JobDetail {
  id: string;
  packageName: string;
  fromVersion: string;
  toVersion: string;
  status: string;
  stageDetail: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  durationMs: number | null;
  compareUrl: string | null;
}

export default function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const reduced = useReducedMotion();
  const { data, isLoading, error } = useQuery<JobDetail>({
    queryKey: ['job-detail', id],
    queryFn: async () => {
      const res = await fetch(`/api/jobs/${id}`);
      if (!res.ok) throw new Error('Job not found');
      return res.json();
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status) return 2500;
      if (status === 'COMPLETED' || status.startsWith('FAILED') || status === 'DEAD_LETTER') {
        return false;
      }
      return 3000;
    },
  });

  if (isLoading) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-sm text-slate-400">
        Loading job telemetry...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-xl font-semibold text-red-400">Scan Job Not Found</h1>
        <Link href="/jobs" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Back to Queue Monitor
        </Link>
      </main>
    );
  }

  const activeIdx = STAGES.indexOf(data.status as (typeof STAGES)[number]);
  const isTerminalFail = data.status.startsWith('FAILED') || data.status === 'DEAD_LETTER';

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/jobs" className="text-xs text-[var(--muted)] hover:text-[var(--fg)]">
        ← All Worker Jobs
      </Link>
      <h1 className="mt-3 font-mono text-2xl font-semibold text-[var(--fg)]">
        {data.packageName} ({data.fromVersion} → {data.toVersion})
      </h1>
      <p className="mt-1 font-mono text-xs text-[var(--muted)]">Job ID: {data.id}</p>

      <div className="relative mt-8 space-y-4 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <BorderBeam
          variant={isTerminalFail ? 'danger' : data.status === 'COMPLETED' ? 'emerald' : 'blue'}
        />

        {/* Animated progress rail */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg)]">
          <motion.div
            className={isTerminalFail ? 'h-full bg-red-500' : 'h-full bg-emerald-400'}
            initial={reduced ? undefined : { width: '10%' }}
            animate={{
              width: isTerminalFail
                ? '100%'
                : `${Math.max(12, ((activeIdx + 1) / STAGES.length) * 100)}%`,
            }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </div>

        <div className="space-y-3 pt-1">
          {STAGES.map((stage, idx) => {
            const done = !isTerminalFail && activeIdx >= idx;
            const current = !isTerminalFail && activeIdx === idx && data.status !== 'COMPLETED';
            return (
              <div key={stage} className="flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-3">
                  {done ? (
                    current ? (
                      <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    )
                  ) : (
                    <Clock className="h-4 w-4 text-[var(--muted)]" />
                  )}
                  <span className={done ? 'font-mono font-medium text-[var(--fg)]' : 'font-mono text-[var(--muted)]'}>
                    {stage}
                  </span>
                </div>
                {current && <LivePulseIndicator active={true} color="blue" />}
              </div>
            );
          })}
        </div>

        {isTerminalFail && (
          <div className="mt-4 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-4 text-sm text-[var(--status-danger-fg)]">
            <div className="flex items-center gap-2 font-medium">
              <XCircle className="h-4 w-4" />
              {data.status}: {data.errorCode}
            </div>
            {data.errorMessage && <p className="mt-1 text-xs">{data.errorMessage}</p>}
          </div>
        )}

        {data.compareUrl && (
          <div className="pt-4">
            <Link
              href={data.compareUrl}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-emerald-400"
            >
              Open AST Diff Report <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
