import type { Metadata } from 'next';
import { LeaderboardClient } from '../../components/LeaderboardClient';
import { getLeaderboardData } from '../../modules/scores/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'SemVer Honesty Leaderboard — SemVerCop',
  description:
    'Ecosystem TypeScript SemVer reliability index excluding 0.x.y pre-1.0 and DefinitelyTyped packages.',
};

export default async function LeaderboardPage() {
  const rows = await getLeaderboardData({ includeExcluded: true });
  return <LeaderboardClient initialRows={rows} />;
}
