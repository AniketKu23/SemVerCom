'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import { AlertCircle, ArrowRight, FileCode2, Search, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  SAMPLE_PACKAGE_JSON_BACKEND,
  SAMPLE_PACKAGE_JSON_REACT,
} from '../modules/explorer/showcase';

interface QuickParsedDep {
  name: string;
  range: string;
}

export function LandingInteractive() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState('');
  const [manifestText, setManifestText] = useState(SAMPLE_PACKAGE_JSON_REACT);
  const [auditing, setAuditing] = useState(false);
  const [auditSubmitError, setAuditSubmitError] = useState<string | null>(null);

  const runQuickAudit = async () => {
    setAuditing(true);
    setAuditSubmitError(null);
    try {
      const res = await fetch('/api/audits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: manifestText, format: 'auto' }),
      });
      const json = (await res.json()) as {
        id?: string;
        message?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.id) {
        setAuditSubmitError(
          json.error?.message ?? json.message ?? 'Could not run blast-radius audit.',
        );
        return;
      }
      router.push(`/audit/${json.id}`);
    } catch {
      setAuditSubmitError('Network error running audit.');
    } finally {
      setAuditing(false);
    }
  };

  const parsedManifest = useMemo<{
    error: string | null;
    deps: QuickParsedDep[];
    name: string | null;
  }>(() => {
    const trimmed = manifestText.trim();
    if (!trimmed) {
      return { error: 'Paste a valid package.json payload to inspect dependency ranges.', deps: [], name: null };
    }
    try {
      const obj = JSON.parse(trimmed) as {
        name?: unknown;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        return { error: 'Expected a JSON object matching package.json structure.', deps: [], name: null };
      }
      const combined = {
        ...(obj.dependencies && typeof obj.dependencies === 'object' ? obj.dependencies : {}),
        ...(obj.devDependencies && typeof obj.devDependencies === 'object' ? obj.devDependencies : {}),
      };
      const deps = Object.entries(combined)
        .filter(([, v]) => typeof v === 'string')
        .map(([name, range]) => ({ name, range }));

      if (deps.length === 0) {
        return {
          error: 'No dependencies or devDependencies entries found in this package.json.',
          deps: [],
          name: typeof obj.name === 'string' ? obj.name : null,
        };
      }
      return { error: null, deps, name: typeof obj.name === 'string' ? obj.name : null };
    } catch {
      return {
        error: 'Malformed JSON: check for missing quotes, brackets, or trailing commas.',
        deps: [],
        name: null,
      };
    }
  }, [manifestText]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    router.push(buildPackageRoute('pkg', trimmed));
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Inspect any npm package"
            placeholder="Inspect any npm package (e.g. zod, @tanstack/react-query, @types/node)..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-3 pr-4 pl-10 text-sm text-[var(--fg)] placeholder-[var(--muted)] outline-none focus:border-emerald-500"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
        >
          Explore Package
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      <section
        id="quick-audit"
        aria-labelledby="quick-audit-heading"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="quick-audit-heading" className="flex items-center gap-2 text-base font-semibold text-[var(--fg)]">
              <FileCode2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Quick-Paste <code className="font-mono text-[var(--accent-fg)]">package.json</code> Range Preview
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Inspect <code className="font-mono">^</code> and <code className="font-mono">~</code> dependencies instantly without signing in.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setManifestText(SAMPLE_PACKAGE_JSON_REACT)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-emerald-500/60"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Load Sample React App
            </button>
            <button
              type="button"
              onClick={() => setManifestText(SAMPLE_PACKAGE_JSON_BACKEND)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-emerald-500/60"
            >
              Load Sample Node API
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="quick-manifest-textarea" className="sr-only">
              package.json content
            </label>
            <textarea
              id="quick-manifest-textarea"
              value={manifestText}
              onChange={(e) => setManifestText(e.target.value)}
              rows={9}
              spellCheck={false}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--fg)] outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
            {parsedManifest.error ? (
              <div role="alert" className="flex items-start gap-2.5 text-sm text-[var(--status-danger-fg)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger-fg)]" aria-hidden="true" />
                <div>
                  <p className="font-medium">Invalid Manifest Input</p>
                  <p className="mt-1 text-xs opacity-90">{parsedManifest.error}</p>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>
                    Manifest: <strong className="font-mono text-[var(--fg)]">{parsedManifest.name ?? 'anonymous'}</strong>
                  </span>
                  <span>{parsedManifest.deps.length} dependencies parsed</span>
                </div>
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {parsedManifest.deps.slice(0, 6).map((d) => (
                    <li key={d.name} className="flex items-center justify-between py-2 text-xs">
                      <span className="font-mono font-medium text-[var(--fg)]">{d.name}</span>
                      <span className="flex items-center gap-3">
                        <span className="rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-[var(--fg)]">{d.range}</span>
                        <Link
                          href={buildPackageRoute('pkg', d.name)}
                          className="font-medium text-[var(--accent-fg)] hover:opacity-80"
                        >
                          Inspect →
                        </Link>
                      </span>
                    </li>
                  ))}
                </ul>
                {auditSubmitError && (
                  <p className="mt-2 text-xs text-red-400" role="alert">
                    {auditSubmitError}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                  <Link href="/audit" className="text-xs text-[var(--muted)] hover:text-[var(--fg)]">
                    Or upload lockfile →
                  </Link>
                  <button
                    type="button"
                    disabled={auditing}
                    onClick={runQuickAudit}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60"
                  >
                    {auditing ? 'Auditing...' : 'Audit Sample package.json'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
