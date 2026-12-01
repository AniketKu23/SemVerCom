import { isValidNpmPackageName } from '@semvercop/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PackageExplorerClient } from '../../../components/PackageExplorerClient';
import { loadPackageExplorer } from '../../../modules/explorer/service';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ name: string[] }>;
}): Promise<Metadata> {
  const { name } = await params;
  const pkgName = decodeURIComponent(name.join('/'));
  return {
    title: `${pkgName} — SemVerCop Package Explorer`,
    description: `TypeScript .d.ts compatibility timeline and exports history for npm package ${pkgName}.`,
  };
}

export default async function PackageExplorerPage({
  params,
}: {
  params: Promise<{ name: string[] }>;
}) {
  const { name } = await params;
  const pkgName = decodeURIComponent(name.join('/'));

  if (!isValidNpmPackageName(pkgName)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-xl font-semibold text-red-400">Invalid Package Name</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          <code className="font-mono">{pkgName}</code> does not match npm package naming rules.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Return Home
        </Link>
      </main>
    );
  }

  const detail = await loadPackageExplorer(pkgName);
  if (!detail) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-xl font-semibold text-red-400">Package Not Found</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Could not locate <code className="font-mono">{pkgName}</code> in cache or on npm.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Return Home
        </Link>
      </main>
    );
  }

  return <PackageExplorerClient data={detail} />;
}
