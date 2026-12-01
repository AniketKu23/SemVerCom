import { buildPackageRoute } from '@semvercop/shared';
import { ArrowRight, GitCompare, ShieldAlert, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { AstPipelineShowcase } from '../components/AstPipelineShowcase';
import {
  AstDependencyOrb3D,
  RollingMetric,
  ShaderAuroraMesh,
  SpotlightGridBackdrop,
  TiltPerspectiveCard,
} from '../components/fx';
import { LandingInteractive } from '../components/LandingInteractive';
import { CategoryBadge, StatusPill } from '../components/RiskBadge';
import { loadLandingSummary } from '../modules/explorer/service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const summary = await loadLandingSummary();

  return (
    <main className="relative overflow-hidden">
      <div className="relative mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6 sm:py-14">
        {/* Atmospheric backdrop behind Hero */}
        <section className="relative rounded-3xl border border-[var(--border)] bg-[var(--surface)]/55 p-6 sm:p-8">
          <SpotlightGridBackdrop accent="emerald" />
          <ShaderAuroraMesh />

          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
            {/* Hero Left */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-1 text-xs font-medium text-[var(--status-success-fg)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                AST-Verified SemVer Observatory · Public npm Registry
              </div>

              <h1 className="text-3xl font-semibold tracking-tight text-[var(--fg)] sm:text-5xl">
                Know which <code className="font-mono text-[var(--accent-fg)]">^</code> upgrade breaks
                your TypeScript build before you merge.
              </h1>

              <p className="max-w-2xl text-base text-[var(--muted)]">
                SemVerCop compares canonical <code className="font-mono text-[var(--fg)]">.d.ts</code> API
                surfaces and <code className="font-mono text-[var(--fg)]">package.json</code>{' '}
                <code className="font-mono text-[var(--fg)]">exports</code> across npm releases using the
                real TypeScript Compiler API.
              </p>

              <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/90 px-4 py-3 backdrop-blur-xs">
                  <div className="font-mono text-xl font-semibold text-[var(--fg)]">
                    <RollingMetric value={summary.stats.packagesCount} />
                  </div>
                  <div className="text-xs text-[var(--muted)]">Packages Indexed</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/90 px-4 py-3 backdrop-blur-xs">
                  <div className="font-mono text-xl font-semibold text-[var(--fg)]">
                    <RollingMetric value={summary.stats.diffsCount} />
                  </div>
                  <div className="text-xs text-[var(--muted)]">AST Diffs Analyzed</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/90 px-4 py-3 backdrop-blur-xs">
                  <div className="font-mono text-xl font-semibold text-[var(--status-danger-fg)]">
                    <RollingMetric value={summary.stats.violationsCount} />
                  </div>
                  <div className="text-xs text-[var(--muted)]">SemVer Violations</div>
                </div>
              </div>
            </div>

            {/* Hero Right: 3D Interactive AST Dependency Orb */}
            <div className="lg:col-span-5">
              <AstDependencyOrb3D />
            </div>
          </div>
        </section>

        {/* Interactive Search + Bento Quick Audit + Live Badge Previewer */}
        <LandingInteractive />

        {/* Interactive 4-stage AST Pipeline Visualizer */}
        <AstPipelineShowcase />

        {/* Recent Real-World Compatibility Findings */}
        <section aria-labelledby="recent-findings-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="recent-findings-heading" className="text-xl font-semibold text-[var(--fg)]">
                Recent Real-World Compatibility Findings
              </h2>
              <p className="text-sm text-[var(--muted)]">
                Click any release transition to inspect variance diagnostics and side-by-side{' '}
                <code className="font-mono">.d.ts</code> signatures.
              </p>
            </div>
            <Link
              href="/rules"
              className="text-sm font-medium text-[var(--accent-fg)] hover:opacity-80"
            >
              View Detection Rules →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {summary.recentFindings.map((item) => {
              const compareHref = `${buildPackageRoute('compare', item.packageName)}?from=${encodeURIComponent(item.fromVersion)}&to=${encodeURIComponent(item.toVersion)}`;
              const glowColor = item.semverViolation
                ? 'rgba(239, 68, 68, 0.14)'
                : 'rgba(16, 185, 129, 0.14)';
              return (
                <TiltPerspectiveCard
                  key={item.diffId}
                  glowColor={glowColor}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-slate-500/70"
                >
                  <article className="flex h-full flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={buildPackageRoute('pkg', item.packageName)}
                          className="font-mono text-base font-semibold text-[var(--fg)] hover:text-[var(--accent-fg)]"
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
                </TiltPerspectiveCard>
              );
            })}
          </div>
        </section>

        <section
          aria-labelledby="how-it-works-heading"
          className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 md:grid-cols-3"
        >
          <div>
            <h3
              id="how-it-works-heading"
              className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-fg)]"
            >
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
              Evaluates parameter contravariance, return covariance, overloads, and subpath{' '}
              <code className="font-mono">exports</code>.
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
      </div>
    </main>
  );
}
