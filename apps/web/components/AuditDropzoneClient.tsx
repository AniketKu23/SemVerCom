'use client';

import { AlertCircle, FileUp, Loader2, Play, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ManifestFormat } from '../modules/audits/parsers';
import {
  SAMPLE_PACKAGE_JSON_BACKEND,
  SAMPLE_PACKAGE_JSON_REACT,
} from '../modules/explorer/showcase';
import { BorderBeam, ShimmerButton } from './fx';

export function AuditDropzoneClient() {
  const router = useRouter();
  const [content, setContent] = useState(SAMPLE_PACKAGE_JSON_REACT);
  const [format, setFormat] = useState<ManifestFormat>('auto');
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Selected file exceeds the 2 MB audit size limit.');
      return;
    }
    const text = await file.text();
    setContent(text);
    if (file.name.endsWith('package-lock.json')) setFormat('package-lock.json');
    else if (file.name.endsWith('pnpm-lock.yaml')) setFormat('pnpm-lock.yaml');
    else if (file.name.endsWith('yarn.lock')) setFormat('yarn.lock');
    else if (file.name.endsWith('package.json')) setFormat('package.json');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/audits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, format }),
      });
      const json = (await res.json()) as {
        id?: string;
        message?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.id) {
        setError(
          json.error?.message ?? json.message ?? 'Audit failed. Check your manifest or lockfile syntax.',
        );
        return;
      }
      router.push(`/audit/${json.id}`);
    } catch {
      setError('Network error submitting audit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setContent(SAMPLE_PACKAGE_JSON_REACT);
              setFormat('package.json');
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-emerald-500/60"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-fg)]" aria-hidden="true" />
            Sample React App
          </button>
          <button
            type="button"
            onClick={() => {
              setContent(SAMPLE_PACKAGE_JSON_BACKEND);
              setFormat('package.json');
              setError(null);
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-emerald-500/60"
          >
            Sample Node API
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs text-[var(--muted)]">
            Format{' '}
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as ManifestFormat)}
              aria-label="Manifest format"
              className="ml-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--fg)]"
            >
              <option value="auto">Auto-detect</option>
              <option value="package.json">package.json</option>
              <option value="package-lock.json">package-lock.json (v2/v3)</option>
              <option value="pnpm-lock.yaml">pnpm-lock.yaml</option>
              <option value="yarn.lock">yarn.lock</option>
            </select>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-emerald-500/60">
            <FileUp className="h-3.5 w-3.5 text-[var(--accent-fg)]" aria-hidden="true" />
            Upload File
            <input
              type="file"
              accept=".json,.yaml,.yml,.lock"
              className="sr-only"
              onChange={(e) => void handleFileUpload(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFileUpload(e.dataTransfer.files?.[0]);
        }}
        className={`relative rounded-xl border-2 border-dashed p-1 transition ${
          dragOver ? 'border-emerald-400 bg-emerald-500/5' : 'border-[var(--border)]'
        }`}
      >
        <BorderBeam active={dragOver} variant="emerald" />
        <label htmlFor="audit-manifest-input" className="sr-only">
          Paste package.json or lockfile contents
        </label>
        <textarea
          id="audit-manifest-input"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={14}
          spellCheck={false}
          placeholder="Paste or drag package.json, package-lock.json (v2/v3), pnpm-lock.yaml, or yarn.lock..."
          className="w-full rounded-lg bg-[var(--surface)] p-4 font-mono text-xs text-[var(--fg)] outline-none focus:ring-1 focus:ring-emerald-500/50"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-4 text-xs text-[var(--status-danger-fg)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger-fg)]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-[var(--muted)]">
          Max 2 MB payload · Max 100 dependencies anonymous · Shareable report URLs retain 30 days
        </p>
        <ShimmerButton type="submit" disabled={submitting} className="px-5 py-2.5 text-sm">
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4" aria-hidden="true" />
          )}
          Run Upgrade Blast-Radius Audit
        </ShimmerButton>
      </div>
    </form>
  );
}
