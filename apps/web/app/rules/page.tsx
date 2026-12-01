import type { Metadata } from 'next';
import { RulesCatalogClient } from '../../components/RulesCatalogClient';
import { RulesVarianceInteractive } from '../../components/RulesVarianceInteractive';

export const metadata: Metadata = {
  title: 'Rules & AST Methodology — SemVerCop',
  description:
    'Deterministic TypeScript AST compatibility rules, covariance vs contravariance variance math, @types/* policy, and Reliability Score formula.',
};

export default function RulesPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--fg)]">
          Detection Rules & AST Methodology
        </h1>
        <p className="max-w-3xl text-sm text-[var(--muted)]">
          SemVerCop evaluates published <code className="font-mono">.d.ts</code> API surfaces using the official
          TypeScript <code className="font-mono">ts.TypeChecker</code> so variance checks reflect real compiler
          errors rather than brittle text diffs.
        </p>
      </header>

      <RulesVarianceInteractive />

      <section aria-labelledby="variance-heading" className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 id="variance-heading" className="font-mono text-sm font-semibold text-[var(--status-danger-fg)]">
            Parameter Contravariance (Inputs)
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
            Function parameters are <strong className="text-[var(--fg)]">contravariant</strong>: accepting fewer values
            breaks callers that pass previously valid types. Widening inputs is safe.
          </p>
          <pre tabIndex={0} className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--fg)]">
            {`// BREAK (PARAM_TYPE_NARROWED)
v1: parse(input: string | number): void
v2: parse(input: string): void

// SAFE (Caller-compatible widening)
v1: parse(input: string): void
v2: parse(input: string | number): void`}
          </pre>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-mono text-sm font-semibold text-[var(--status-success-fg)]">
            Return Covariance (Outputs)
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
            Return types are <strong className="text-[var(--fg)]">covariant</strong>: returning broader possibilities
            breaks callers expecting the narrower guarantee. Narrowing return types is safe.
          </p>
          <pre tabIndex={0} className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--fg)]">
            {`// BREAK (RETURN_TYPE_WIDENED)
v1: getId(): string
v2: getId(): string | null

// SAFE (Caller-compatible narrowing)
v1: getId(): string | null
v2: getId(): string`}
          </pre>
        </div>
      </section>

      <section aria-labelledby="formula-heading" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h2 id="formula-heading" className="text-lg font-semibold text-[var(--fg)]">
          Reliability Score Formula & Special Policies
        </h2>
        <div className="mt-3 grid gap-6 md:grid-cols-2">
          <div className="space-y-2 text-xs text-[var(--muted)]">
            <p>
              Only packages with <strong className="text-[var(--fg)]">at least 5 strict minor/patch transitions</strong>{' '}
              at <code className="font-mono">&gt;=1.0.0</code> qualify for a public numeric score:
            </p>
            <pre tabIndex={0} className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--accent-fg)]">
              {`Score = 100 * (CleanTransitions / StrictTransitions)
      - min(25, TypeBreakTransitions * 4)
      - min(15, ManifestBreakTransitions * 5)`}
            </pre>
            <p>
              Example: 19 clean out of 20 strict transitions with 1 minor type break yields{' '}
              <code className="font-mono text-[var(--fg)]">100 * (19/20) - 4 = 91.0%</code>.
            </p>
          </div>

          <div className="space-y-2 text-xs text-[var(--muted)]">
            <p>
              <strong className="text-[var(--fg)]">Pre-1.0 (0.x.y) Policy:</strong> Minor/patch bumps are reported as
              informational <code className="font-mono">PRE_1_0_BREAK</code> advisories and excluded from penalty math.
            </p>
            <p>
              <strong className="text-[var(--fg)]">@types/* Policy:</strong> DefinitelyTyped packages mirror upstream
              major/minor versions and receive <code className="font-mono">EXCLUDED_DEFINITELY_TYPED</code> status.
            </p>
            <p>
              <strong className="text-[var(--fg)]">Deep Generics (TS2589):</strong> Recursive conditional or mapped
              types exceeding TypeScript&apos;s depth budget emit{' '}
              <code className="font-mono">UNVERIFIED_COMPLEX_GENERIC</code> instead of guessing.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="catalog-heading" className="space-y-3">
        <h2 id="catalog-heading" className="text-lg font-semibold text-[var(--fg)]">
          Complete Rule Reference
        </h2>
        <RulesCatalogClient />
      </section>
    </main>
  );
}
