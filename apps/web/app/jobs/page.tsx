'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';
import Link from 'next/link';

interface ScanJobSummary {
  id: string;
  packageName: string;
  fromVersion: string;
  toVersion: string;
  jobType: string;
  status: string;
  stageDetail: string | null;
  durationMs: number | null;
  createdAt: string;
}

export default function JobsPage() {
  const { data, isLoading } = useQuery<{
    activeRunners: number;
    maxRunners: number;
    jobs: ScanJobSummary[];
  }>({
    queryKey: ['jobs-list'],
    queryFn: async () => {
      const res = await fetch('/api/jobs');
      if (!res.ok) throw new Error('Failed to load jobs');
      return res.json();
    },
    refetchInterval: 4000,
  });

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50">Live Worker Pipeline</h1>
          <p className="mt-1 text-sm text-slate-400">
            Offloaded GitHub Actions AST & tarball scans with Redis deduplication.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
          <Activity className="h-4 w-4 text-emerald-400" />
          Active Runners: {data?.activeRunners ?? 0} / {data?.maxRunners ?? 12}
        </div>
      </div>

      <div className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
        {isLoading ? (
          <div className="p-8 text-sm text-slate-400">Loading pipeline queue...</div>
        ) : !data?.jobs.length ? (
          <div className="p-8 text-sm text-slate-400">
            No recent worker jobs recorded yet. Trigger an uncached comparison to watch the live pipeline.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Package</th>
                <th className="px-4 py-3">Transition</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {data.jobs.map((job) => (
                <tr key={job.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono text-slate-100">{job.packageName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">
                    {job.fromVersion} → {job.toVersion}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs text-slate-200">
                      {job.status === 'COMPLETED' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : job.status.startsWith('FAILED') || job.status === 'DEAD_LETTER' ? (
                        <XCircle className="h-3.5 w-3.5 text-red-400" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-blue-400" />
                      )}
                      {job.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">
                    {job.durationMs != null ? `${job.durationMs} ms` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                    >
                      Inspect <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
