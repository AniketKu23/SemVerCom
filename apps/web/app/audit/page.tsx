import type { Metadata } from 'next';
import { AuditDropzoneClient } from '../../components/AuditDropzoneClient';

export const metadata: Metadata = {
  title: 'Blast-Radius Lockfile Auditor — SemVerCop',
  description:
    'Audit package.json, package-lock.json (v2/v3), pnpm-lock.yaml, and yarn.lock for silent TypeScript breaking changes inside semver ranges.',
};

export default function AuditPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--fg)]">
          Dependency Upgrade Blast-Radius Auditor
        </h1>
        <p className="max-w-3xl text-sm text-[var(--muted)]">
          Paste or upload <code className="font-mono">package.json</code>,{' '}
          <code className="font-mono">package-lock.json</code>, <code className="font-mono">pnpm-lock.yaml</code>, or{' '}
          <code className="font-mono">yarn.lock</code> to evaluate <code className="font-mono">^</code> /{' '}
          <code className="font-mono">~</code> upgrade risks and compute safe pin targets.
        </p>
      </header>

      <AuditDropzoneClient />
    </main>
  );
}
