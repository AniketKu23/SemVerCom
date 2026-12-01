'use client';

import { RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { MorphingTabs, RollingMetric } from './fx';

interface DlqJob {
  id: string;
  packageName: string;
  fromVersion: string;
  toVersion: string;
  status: string;
  errorMessage: string | null;
}

interface AdminDispute {
  id: string;
  packageName: string;
  ruleCode: string;
  symbolName: string;
  disputeType: string;
  status: string;
  rationale: string;
}

interface BlocklistRow {
  packageName: string;
  reason: string;
}

interface AuditLogRow {
  id: string;
  eventType: string;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
}

type AdminTab = 'dlq' | 'disputes' | 'blocklist' | 'logs';

export function AdminConsoleClient(props: {
  initialDlq: DlqJob[];
  initialDisputes: AdminDispute[];
  initialBlocklist: BlocklistRow[];
  initialLogs: AuditLogRow[];
}) {
  const [tab, setTab] = useState<AdminTab>('dlq');
  const [dlq, setDlq] = useState(props.initialDlq);
  const [disputes, setDisputes] = useState(props.initialDisputes);
  const [blocklist, setBlocklist] = useState(props.initialBlocklist);
  const [logs, setLogs] = useState(props.initialLogs);
  const [blockPkg, setBlockPkg] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = async () => {
    const res = await fetch('/api/admin/overview');
    if (res.ok) {
      const json = (await res.json()) as {
        dlqJobs: DlqJob[];
        disputes: AdminDispute[];
        blocklist: BlocklistRow[];
        logs: AuditLogRow[];
      };
      setDlq(json.dlqJobs);
      setDisputes(json.disputes);
      setBlocklist(json.blocklist);
      setLogs(json.logs);
    }
  };

  const replayJob = async (jobId: string) => {
    const res = await fetch(`/api/admin/dlq/${jobId}/replay`, { method: 'POST' });
    if (res.ok) {
      setNotice(`Replayed scan job ${jobId}.`);
      await refresh();
    }
  };

  const resolveDispute = async (
    disputeId: string,
    decision: 'ACCEPTED_FALSE_POSITIVE' | 'UPHELD',
  ) => {
    const res = await fetch(`/api/admin/disputes/${disputeId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, resolutionNote: `Adjudicated as ${decision}` }),
    });
    if (res.ok) {
      setNotice(`Resolved dispute ${disputeId} (${decision}).`);
      await refresh();
    }
  };

  const addBlocklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockPkg.trim() || !blockReason.trim()) return;
    const res = await fetch('/api/admin/blocklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageName: blockPkg.trim(), reason: blockReason.trim() }),
    });
    if (res.ok) {
      setNotice(`Blocklisted ${blockPkg.trim()}.`);
      setBlockPkg('');
      setBlockReason('');
      await refresh();
    }
  };

  const unblockPackage = async (pkgName: string) => {
    await fetch(`/api/admin/blocklist?packageName=${encodeURIComponent(pkgName)}`, {
      method: 'DELETE',
    });
    await refresh();
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-[var(--fg)] sm:text-3xl">
            <ShieldAlert className="h-6 w-6 text-amber-400" aria-hidden="true" />
            Admin Operations Console
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            DLQ recovery, dispute adjudication, abuse blocklist, and immutable audit trail.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </header>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-3 text-xs text-[var(--status-success-fg)]"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-xl font-semibold text-[var(--status-danger-fg)]">
            <RollingMetric value={dlq.length} />
          </div>
          <div className="text-xs text-[var(--muted)]">DLQ &amp; Failed Jobs</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-xl font-semibold text-[var(--status-warn-fg)]">
            <RollingMetric value={disputes.length} />
          </div>
          <div className="text-xs text-[var(--muted)]">Open Disputes</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-xl font-semibold text-[var(--fg)]">
            <RollingMetric value={blocklist.length} />
          </div>
          <div className="text-xs text-[var(--muted)]">Blocked Packages</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono text-xl font-semibold text-[var(--accent-fg)]">
            <RollingMetric value={logs.length} />
          </div>
          <div className="text-xs text-[var(--muted)]">Audit Log Entries</div>
        </div>
      </div>

      <div className="border-b border-[var(--border)] pb-3">
        <MorphingTabs
          layoutId="admin-console-tabs"
          ariaLabel="Admin operations sections"
          roleMode="tablist"
          value={tab}
          onChange={(id) => setTab(id as AdminTab)}
          items={[
            { id: 'dlq', label: `DLQ & Failed Jobs (${dlq.length})` },
            { id: 'disputes', label: `Open Disputes (${disputes.length})` },
            { id: 'blocklist', label: `Blocklist (${blocklist.length})` },
            { id: 'logs', label: `Audit Logs (${logs.length})` },
          ]}
        />
      </div>

      {tab === 'dlq' && (
        <section className="space-y-2">
          {dlq.map((job) => (
            <div
              key={job.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
            >
              <div>
                <div className="font-mono font-semibold text-[var(--fg)]">
                  {job.packageName} ({job.fromVersion} → {job.toVersion}) · {job.status}
                </div>
                <div className="text-[var(--muted)]">{job.errorMessage ?? 'No error trace'}</div>
              </div>
              <button
                type="button"
                onClick={() => void replayJob(job.id)}
                className="rounded-lg bg-emerald-400 px-3 py-1.5 font-semibold text-slate-950"
              >
                Replay Job
              </button>
            </div>
          ))}
        </section>
      )}

      {tab === 'disputes' && (
        <section className="space-y-2">
          {disputes.map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
            >
              <div>
                <div className="font-mono font-semibold text-[var(--fg)]">
                  {d.packageName} · {d.ruleCode} ({d.symbolName})
                </div>
                <p className="mt-1 text-[var(--muted)]">{d.rationale}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void resolveDispute(d.id, 'ACCEPTED_FALSE_POSITIVE')}
                  className="rounded-lg bg-emerald-400 px-3 py-1.5 font-semibold text-slate-950"
                >
                  Accept False Positive
                </button>
                <button
                  type="button"
                  onClick={() => void resolveDispute(d.id, 'UPHELD')}
                  className="rounded-lg border border-red-500/40 px-3 py-1.5 text-red-300"
                >
                  Uphold Violation
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === 'blocklist' && (
        <section className="space-y-4">
          <form onSubmit={addBlocklist} className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="Package to blocklist"
              value={blockPkg}
              onChange={(e) => setBlockPkg(e.target.value)}
              placeholder="npm package name..."
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--fg)]"
            />
            <input
              type="text"
              aria-label="Blocklist reason"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Reason (e.g. decompression bomb / abuse)..."
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--fg)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-red-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Block Package
            </button>
          </form>

          <div className="space-y-2">
            {blocklist.map((b) => (
              <div
                key={b.packageName}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[var(--fg)]">{b.packageName}</span>{' '}
                  — <span className="text-[var(--muted)]">{b.reason}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void unblockPackage(b.packageName)}
                  className="rounded border border-[var(--border)] px-2.5 py-1 text-[var(--fg)]"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'logs' && (
        <section className="space-y-2">
          {logs.map((l) => (
            <div
              key={l.id}
              className="flex flex-wrap justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs"
            >
              <span className="text-[var(--fg)]">
                {l.eventType} ({l.targetType ?? '—'}:{l.targetId ?? '—'})
              </span>
              <span className="text-[var(--muted)]">{l.createdAt}</span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
