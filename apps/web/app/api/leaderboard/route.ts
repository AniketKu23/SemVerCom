import { NextRequest, NextResponse } from 'next/server';
import { getLeaderboardData } from '../../../modules/scores/service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category') ?? 'All';
  const includeExcluded = searchParams.get('includeExcluded') === 'true';

  const rows = await getLeaderboardData({ category, includeExcluded });
  return NextResponse.json({ rows, category, includeExcluded });
}
