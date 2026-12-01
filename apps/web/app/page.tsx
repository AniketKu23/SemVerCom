import { buildPackageRoute } from '@semvercop/shared';
import { ArrowRight, GitCompare, ShieldAlert, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { LandingInteractive } from '../components/LandingInteractive';
import { CategoryBadge, StatusPill } from '../components/RiskBadge';
import { loadLandingSummary } from '../modules/explorer/service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const summary = await loadLandingSummary();

  return (
    <main className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 sm:py-14">
      <section className="space-y-6">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-1 text-xs font-medium text-[var(--status-success-fg)]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Deterministic TypeScript .d.ts & exports Compatibility Observatory
        </div>

        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-[var(--fg)] sm:text-5xl">
          Know which <code className="font-mono text-[var(--accent-fg)]">^</code> upgrade breaks your
          TypeScript build before you merge.
        </h1>

        <p className="max-w-2xl text-base text-[var(--muted)]">
          SemVerCop compares canonical <code className="font-mono text-[var(--fg)]">.d.ts</code> API surfaces and{' '}
          <code className="font-mono text-[var(--fg)]">package.json</code>{' '}
          <code className="font-mono text-[var(--fg)]">exports</code> across npm releases using the real TypeScript
          Compiler API.
        </p>

        <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="font-mono text-xl font-semibold text-[var(--fg)]">{summary.stats.packagesCount}</div>
            <div className="text-xs text-[var(--muted)]">Packages Indexed</div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="font-mono text-xl font-semibold text-[var(--fg)]">{summary.stats.diffsCount}</div>
            <div className="text-xs text-[var(--muted)]">AST Diffs Analyzed</div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="font-mono text-xl font-semibold text-[var(--status-danger-fg)]">{summary.stats.violationsCount}</div>
            <div className="text-xs text-[var(--muted)]">SemVer Violations</div>
          </div>
        </div>

        <LandingInteractive />
      </section>

      <section aria-labelledby="recent-findings-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="recent-findings-heading" className="text-xl font-semibold text-[var(--fg)]">
              Recent Real-World Compatibility Findings
            </h2>
            <p className="text-sm text-[var(--muted)]">
              Click any release transition to inspect variance diagnostics and side-by-side <code className="font-mono">.d.ts</code> signatures.
            </p>
          </div>
          <Link href="/rules" className="text-sm font-medium text-[var(--accent-fg)] hover:opacity-80">
            View Detection Rules →
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {summary.recentFindings.map((item) => {
            const compareHref = `${buildPackageRoute('compare', item.packageName)}?from=${encodeURIComponent(item.fromVersion)}&to=${encodeURIComponent(item.toVersion)}`;
            return (
              <article
                key={item.diffId}
                className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-slate-600"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={buildPackageRoute('pkg', item.packageName)}
                      className="font-mono text-base font-semibold text-[var(--fg)] hover:text-emerald-400"
                    >
                      {item.packageName}
                    </Link>
                    {item.semverViolation ? (
                      <StatusPill variant="danger">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        SemVer Violation ({item.bumpType})
                      </StatusPill>
                    ) : (
                      <StatusPill variant="neutral">{item.bumpType}</StatusPill>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                    <span className="font-mono text-[var(--fg)]">
                      {item.fromVersion} → {item.toVersion}
                    </span>
                    <CategoryBadge category={item.headlineRule} />
                  </div>

                  <p className="mt-3 text-sm text-[var(--muted)]">{item.headlineSummary}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
                  <span className="text-[var(--muted)]">
                    {item.breakingCount} breaking · {item.runtimeShiftCount} runtime shift
                  </span>
                  <Link
                    href={compareHref}
                    className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-fg)] hover:opacity-80"
                  >
                    <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect Diff
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="how-it-works-heading" className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 md:grid-cols-3">
        <div>
          <h3 id="how-it-works-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
            01 · Zero-Disk Sandbox
          </h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Tarballs stream in memory with SSRF allowlists, SHA-512 integrity checks, and zero JS execution.
          </p>
        </div>
        <div>
          <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
            02 · Compiler Variance
          </h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Evaluates parameter contravariance, return covariance, overloads, and subpath <code className="font-mono">exports</code>.
          </p>
        </div>
        <div>
          <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
            03 · Actionable Evidence
          </h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Every flagged transition pairs side-by-side declarations with a minimal TypeScript repro snippet.
          </p>
        </div>
      </section>
    </main>
  );
}
