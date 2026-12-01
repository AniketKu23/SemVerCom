import { listRecentScanJobs } from '@semvercop/db';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getQueueCoordinator } from '@/lib/queue-coordinator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const coordinator = getQueueCoordinator();
  const activeRunners = await coordinator.getActiveRunnerCount();

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ activeRunners, maxRunners: 12, jobs: [] });
  }

  try {
    const jobs = await listRecentScanJobs(getDb(), 30);
    return NextResponse.json({
      activeRunners,
      maxRunners: 12,
      jobs,
    });
  } catch {
    return NextResponse.json({ activeRunners, maxRunners: 12, jobs: [] });
  }
}
