import { isValidNpmPackageName } from '@semvercop/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DiffInspectorClient } from '../../../components/DiffInspectorClient';
import { loadPairComparison } from '../../../modules/explorer/service';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ name: string[] }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}): Promise<Metadata> {
  const { name } = await params;
  const { from, to } = await searchParams;
  const pkgName = decodeURIComponent(name.join('/'));
  return {
    title: `Compare ${pkgName} ${from ?? ''} → ${to ?? ''} — SemVerCop`,
    description: `Side-by-side TypeScript .d.ts AST surface diff for ${pkgName}.`,
  };
}

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ name: string[] }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { name } = await params;
  const { from, to } = await searchParams;
  const pkgName = decodeURIComponent(name.join('/'));

  if (!isValidNpmPackageName(pkgName)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-xl font-semibold text-red-400">Invalid Package Name</h1>
        <Link href="/" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Return Home
        </Link>
      </main>
    );
  }

  const comparison = await loadPairComparison(pkgName, from ?? null, to ?? null);
  if (!comparison) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-xl font-semibold text-red-400">Comparison Unavailable</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Could not resolve versions for <code className="font-mono">{pkgName}</code>.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Return Home
        </Link>
      </main>
    );
  }

  return <DiffInspectorClient data={comparison} />;
}
