import { findSessionWithUserAndWorkspace } from '@semvercop/db';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { MaintainerClient } from '../../components/MaintainerClient';
import { SESSION_COOKIE_NAME, sha256Hex } from '../../lib/auth';
import { getDb } from '../../lib/db';
import { listMaintainerDashboardData } from '../../modules/disputes/service';

export const dynamic = 'force-dynamic';

export default async function MaintainerPage() {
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

  const data = await listMaintainerDashboardData(db, ctx.user.id);
  return (
    <MaintainerClient
      username={ctx.user.username}
      initialClaims={data.claims.map((c) => ({
        id: c.id,
        packageName: c.packageName,
        proofRef: c.proofRef,
        status: c.status,
      }))}
      initialDisputes={data.disputes.map((d) => ({
        id: d.id,
        packageName: d.packageName,
        ruleCode: d.ruleCode,
        symbolName: d.symbolName,
        disputeType: d.disputeType,
        status: d.status,
        rationale: d.rationale,
      }))}
    />
  );
}
