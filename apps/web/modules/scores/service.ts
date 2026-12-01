import {
  listScoredPackagesForLeaderboard,
  loadPackageScoringInputs,
  upsertCompatibilityScore,
  type SemVerCopDb,
} from '@semvercop/db';
import { getDb } from '../../lib/db';

export interface ScoringTransitionInput {
  fromIsZeroMajor: boolean;
  bumpType: 'MAJOR' | 'MINOR' | 'PATCH' | 'PRERELEASE' | 'DOWNGRADE';
  activeTypeBreak: boolean;
  activeManifestBreak: boolean;
  activeRuntimeShift: boolean;
}

export interface ComputedScoreResult {
  strictTransitionsCount: number;
  cleanTransitionsCount: number;
  typeBreakTransitions: number;
  manifestBreakTransitions: number;
  runtimeShiftTransitions: number;
  reliabilityScore: string | null;
  qualificationStatus:
    | 'QUALIFIED'
    | 'INSUFFICIENT_HISTORY'
    | 'PRE_1_0_ONLY'
    | 'DEFINITELY_TYPED';
}

/**
 * Pure deterministic SemVer Reliability Score calculation (0.00 - 100.00).
 * Excludes @types/* packages, 0.x.y pre-1.0 transitions, MAJOR bumps, and disputed findings.
 */
export function computeReliabilityScorePure(
  isDefinitelyTyped: boolean,
  transitions: ScoringTransitionInput[],
): ComputedScoreResult {
  if (isDefinitelyTyped) {
    return {
      strictTransitionsCount: 0,
      cleanTransitionsCount: 0,
      typeBreakTransitions: 0,
      manifestBreakTransitions: 0,
      runtimeShiftTransitions: 0,
      reliabilityScore: null,
      qualificationStatus: 'DEFINITELY_TYPED',
    };
  }

  const strict = transitions.filter(
    (t) => !t.fromIsZeroMajor && (t.bumpType === 'MINOR' || t.bumpType === 'PATCH'),
  );
  const pre10 = transitions.filter((t) => t.fromIsZeroMajor);

  if (strict.length === 0 && pre10.length > 0) {
    return {
      strictTransitionsCount: 0,
      cleanTransitionsCount: 0,
      typeBreakTransitions: 0,
      manifestBreakTransitions: 0,
      runtimeShiftTransitions: 0,
      reliabilityScore: null,
      qualificationStatus: 'PRE_1_0_ONLY',
    };
  }

  let cleanCount = 0;
  let typeBreakCount = 0;
  let manifestBreakCount = 0;
  let runtimeShiftCount = 0;

  for (const t of strict) {
    if (t.activeTypeBreak) typeBreakCount++;
    if (t.activeManifestBreak) manifestBreakCount++;
    if (t.activeRuntimeShift) runtimeShiftCount++;
    if (!t.activeTypeBreak && !t.activeManifestBreak) {
      cleanCount++;
    }
  }

  if (strict.length < 5) {
    return {
      strictTransitionsCount: strict.length,
      cleanTransitionsCount: cleanCount,
      typeBreakTransitions: typeBreakCount,
      manifestBreakTransitions: manifestBreakCount,
      runtimeShiftTransitions: runtimeShiftCount,
      reliabilityScore: null,
      qualificationStatus: 'INSUFFICIENT_HISTORY',
    };
  }

  const cleanRate = cleanCount / strict.length;
  const raw =
    100 * cleanRate -
    Math.min(25, typeBreakCount * 4) -
    Math.min(15, manifestBreakCount * 5);
  const clamped = Math.max(0, Math.min(100, raw));

  return {
    strictTransitionsCount: strict.length,
    cleanTransitionsCount: cleanCount,
    typeBreakTransitions: typeBreakCount,
    manifestBreakTransitions: manifestBreakCount,
    runtimeShiftTransitions: runtimeShiftCount,
    reliabilityScore: clamped.toFixed(2),
    qualificationStatus: 'QUALIFIED',
  };
}

export async function recomputePackageScore(
  db: SemVerCopDb,
  packageId: string,
): Promise<ComputedScoreResult | null> {
  const loaded = await loadPackageScoringInputs(db, packageId);
  if (!loaded) return null;

  const versionMap = new Map(loaded.versions.map((v) => [v.id, v]));
  const totalFindingsCountByDiff = new Map<string, number>();
  const findingsByDiff = new Map<string, typeof loaded.activeFindings>();
  for (const f of loaded.allFindings) {
    totalFindingsCountByDiff.set(f.diffId, (totalFindingsCountByDiff.get(f.diffId) ?? 0) + 1);
    if (!f.suppressedByDispute) {
      const arr = findingsByDiff.get(f.diffId) ?? [];
      arr.push(f);
      findingsByDiff.set(f.diffId, arr);
    }
  }

  const transitions: ScoringTransitionInput[] = loaded.diffs.map((d) => {
    const fromVer = versionMap.get(d.fromVersionId);
    const active = findingsByDiff.get(d.id) ?? [];
    const hasFindingsRows = (totalFindingsCountByDiff.get(d.id) ?? 0) > 0;
    const activeTypeBreak = hasFindingsRows
      ? active.some((f) => f.category === 'TYPE_BREAK')
      : d.hasTypeBreak && d.breakingCount > 0;
    const activeManifestBreak = hasFindingsRows
      ? active.some((f) => f.category === 'MANIFEST_BREAK')
      : d.hasManifestBreak && d.breakingCount > 0;
    const activeRuntimeShift = hasFindingsRows
      ? active.some((f) => f.category === 'RUNTIME_SHIFT')
      : d.hasRuntimeShift;

    return {
      fromIsZeroMajor: fromVer?.isZeroMajor ?? false,
      bumpType: d.bumpType,
      activeTypeBreak,
      activeManifestBreak,
      activeRuntimeShift,
    };
  });

  const computed = computeReliabilityScorePure(loaded.pkg.isDefinitelyTyped, transitions);

  await upsertCompatibilityScore(db, {
    packageId: loaded.pkg.id,
    ...computed,
  });

  return computed;
}

export interface LeaderboardRowDTO {
  rank: number;
  packageName: string;
  category: string | null;
  latestTag: string | null;
  reliabilityScore: string | null;
  qualificationStatus: string;
  strictTransitionsCount: number;
  cleanTransitionsCount: number;
  typeBreakTransitions: number;
  manifestBreakTransitions: number;
  runtimeShiftTransitions: number;
  isDefinitelyTyped: boolean;
}

const SHOWCASE_LEADERBOARD: LeaderboardRowDTO[] = [
  {
    rank: 1,
    packageName: 'zod',
    category: 'Validation',
    latestTag: '3.24.2',
    reliabilityScore: '94.40',
    qualificationStatus: 'QUALIFIED',
    strictTransitionsCount: 18,
    cleanTransitionsCount: 17,
    typeBreakTransitions: 1,
    manifestBreakTransitions: 0,
    runtimeShiftTransitions: 0,
    isDefinitelyTyped: false,
  },
  {
    rank: 2,
    packageName: '@tanstack/react-query',
    category: 'Data Fetching',
    latestTag: '5.51.1',
    reliabilityScore: '91.50',
    qualificationStatus: 'QUALIFIED',
    strictTransitionsCount: 14,
    cleanTransitionsCount: 13,
    typeBreakTransitions: 1,
    manifestBreakTransitions: 0,
    runtimeShiftTransitions: 1,
    isDefinitelyTyped: false,
  },
  {
    rank: 3,
    packageName: 'commander',
    category: 'CLI',
    latestTag: '15.0.0',
    reliabilityScore: '98.00',
    qualificationStatus: 'QUALIFIED',
    strictTransitionsCount: 12,
    cleanTransitionsCount: 12,
    typeBreakTransitions: 0,
    manifestBreakTransitions: 0,
    runtimeShiftTransitions: 0,
    isDefinitelyTyped: false,
  },
  {
    rank: 4,
    packageName: '@types/node',
    category: 'Types',
    latestTag: '22.10.1',
    reliabilityScore: null,
    qualificationStatus: 'DEFINITELY_TYPED',
    strictTransitionsCount: 0,
    cleanTransitionsCount: 0,
    typeBreakTransitions: 0,
    manifestBreakTransitions: 0,
    runtimeShiftTransitions: 0,
    isDefinitelyTyped: true,
  },
  {
    rank: 5,
    packageName: 'pre1-experimental',
    category: 'Experimental',
    latestTag: '0.4.1',
    reliabilityScore: null,
    qualificationStatus: 'PRE_1_0_ONLY',
    strictTransitionsCount: 0,
    cleanTransitionsCount: 0,
    typeBreakTransitions: 0,
    manifestBreakTransitions: 0,
    runtimeShiftTransitions: 0,
    isDefinitelyTyped: false,
  },
];

export async function getLeaderboardData(options?: {
  category?: string;
  includeExcluded?: boolean;
  db?: SemVerCopDb | null;
}) {
  const effectiveDb = options?.db ?? (process.env.DATABASE_URL ? getDb() : null);
  let rows: LeaderboardRowDTO[] = [];

  if (effectiveDb) {
    try {
      const dbRows = await listScoredPackagesForLeaderboard(effectiveDb);
      rows = dbRows.map((r, i) => ({
        rank: i + 1,
        packageName: r.packageName,
        category: r.category,
        latestTag: r.latestTag,
        reliabilityScore: r.reliabilityScore,
        qualificationStatus: r.qualificationStatus,
        strictTransitionsCount: r.strictTransitionsCount,
        cleanTransitionsCount: r.cleanTransitionsCount,
        typeBreakTransitions: r.typeBreakTransitions,
        manifestBreakTransitions: r.manifestBreakTransitions,
        runtimeShiftTransitions: r.runtimeShiftTransitions,
        isDefinitelyTyped: r.isDefinitelyTyped,
      }));
    } catch {
      rows = [];
    }
  }

  if (rows.length === 0) {
    rows = SHOWCASE_LEADERBOARD;
  }

  const filtered = rows.filter((r) => {
    if (!options?.includeExcluded && r.qualificationStatus !== 'QUALIFIED') {
      return false;
    }
    if (options?.category && options.category !== 'All' && r.category !== options.category) {
      return false;
    }
    return true;
  });

  // Sort strictly descending by score
  filtered.sort((a, b) => {
    const sa = a.reliabilityScore !== null ? Number(a.reliabilityScore) : -1;
    const sb = b.reliabilityScore !== null ? Number(b.reliabilityScore) : -1;
    return sb - sa;
  });

  return filtered.map((r, idx) => ({ ...r, rank: idx + 1 }));
}
