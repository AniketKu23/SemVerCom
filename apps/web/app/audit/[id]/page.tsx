import { isUuid } from '@semvercop/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuditReportClient } from '../../../components/AuditReportClient';
import { getAuditReport } from '../../../modules/audits/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Audit Report — SemVerCop',
};

export default async function AuditReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-xl font-semibold text-red-400">Invalid Audit ID</h1>
        <Link href="/audit" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Run a New Audit
        </Link>
      </main>
    );
  }

  const report = await getAuditReport(id);
  if (!report) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-xl font-semibold text-red-400">Audit Report Not Found</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          This shareable report may have expired (30-day retention for anonymous audits) or never existed.
        </p>
        <Link href="/audit" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Run a New Audit
        </Link>
      </main>
    );
  }

  return <AuditReportClient initialReport={report} />;
}
