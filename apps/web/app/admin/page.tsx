import { findSessionWithUserAndWorkspace } from '@semvercop/db';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminConsoleClient } from '../../components/AdminConsoleClient';
import { SESSION_COOKIE_NAME, sha256Hex } from '../../lib/auth';
import { getDb } from '../../lib/db';
import { getAdminConsoleOverview } from '../../modules/admin/service';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || !process.env.DATABASE_URL) {
    redirect('/login');
  }

  const db = getDb();
  const ctx = await findSessionWithUserAndWorkspace(db, sha256Hex(rawToken));
  if (!ctx) {
    redirect('/login');
  }

  if (ctx.user.role !== 'admin') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl font-semibold text-red-400">403 · Admin Access Denied</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          This operations console requires platform administrator privileges.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-emerald-400 underline">
          Return Home
        </Link>
      </main>
    );
  }

  const overview = await getAdminConsoleOverview(db);
  return (
    <AdminConsoleClient
      initialDlq={overview.dlqJobs.map((j) => ({
        id: j.id,
        packageName: j.packageName,
        fromVersion: j.fromVersion,
        toVersion: j.toVersion,
        status: j.status,
        errorMessage: j.errorMessage,
      }))}
      initialDisputes={overview.disputes.map((d) => ({
        id: d.id,
        packageName: d.packageName,
        ruleCode: d.ruleCode,
        symbolName: d.symbolName,
        disputeType: d.disputeType,
        status: d.status,
        rationale: d.rationale,
      }))}
      initialBlocklist={overview.blocklist.map((b) => ({
        packageName: b.packageName,
        reason: b.reason,
      }))}
      initialLogs={overview.logs.map((l) => ({
        id: l.id,
        eventType: l.eventType,
        targetType: l.targetType,
        targetId: l.targetId,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  );
}
