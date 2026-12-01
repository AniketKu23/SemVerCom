import { ShieldCheck } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
        <ShieldCheck className="h-4 w-4" />
        SemVerCop Foundation Active
      </div>
      <h1 className="mt-6 text-4xl font-semibold tracking-tight text-slate-50 sm:text-5xl">
        Know which <code className="font-mono text-emerald-400">^</code> upgrade breaks your
        TypeScript build before you merge.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-slate-400">
        Deterministic <code className="font-mono text-slate-200">.d.ts</code> API surface
        analysis and <code className="font-mono text-slate-200">package.json</code>{' '}
        <code className="font-mono text-slate-200">exports</code> compatibility checks across
        published npm releases.
      </p>
    </main>
  );
}
