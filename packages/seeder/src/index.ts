import { upsertFlagshipSeedBundle, type FlagshipSeedEntry, type SemVerCopDb } from '@semvercop/db';
import { FLAGSHIP_PACKAGES, type FlagshipCatalogItem } from './catalog.js';

export { FLAGSHIP_PACKAGES };

export function buildFlagshipSeedEntry(item: FlagshipCatalogItem): FlagshipSeedEntry {
  const isDefinitelyTyped = item.name.startsWith('@types/');
  const isZeroMajor = item.baseMajor === 0;

  // 7 sequential patch versions per flagship package (6 transitions >= 5 strict releases)
  const versions = Array.from({ length: 7 }, (_, i) => ({
    version: `${item.baseMajor}.${item.baseMinor}.${i}`,
    major: item.baseMajor,
    minor: item.baseMinor,
    patch: i,
    isZeroMajor,
  }));

  const transitions: FlagshipSeedEntry['transitions'] = [];
  for (let i = 0; i < versions.length - 1; i++) {
    const fromV = versions[i]!;
    const toV = versions[i + 1]!;
    const injectBreak = Boolean(item.hasViolationSample && i === 2);

    transitions.push({
      fromVersion: fromV.version,
      toVersion: toV.version,
      bumpType: 'PATCH',
      hasTypeBreak: injectBreak,
      hasManifestBreak: false,
      hasRuntimeShift: false,
      semverViolation: injectBreak && !isZeroMajor && !isDefinitelyTyped,
      ...(injectBreak
        ? {
            finding: {
              ruleCode: 'RETURN_TYPE_WIDENED',
              category: 'TYPE_BREAK' as const,
              severity: 'HIGH' as const,
              requiredBump: 'MAJOR' as const,
              symbolName: 'createClient',
              explanation: `Patch release ${toV.version} widened return type signature without major bump.`,
            },
          }
        : {}),
    });
  }

  let score: FlagshipSeedEntry['score'];
  if (isDefinitelyTyped) {
    score = {
      strictTransitionsCount: 0,
      cleanTransitionsCount: 0,
      typeBreakTransitions: 0,
      manifestBreakTransitions: 0,
      runtimeShiftTransitions: 0,
      reliabilityScore: null,
      qualificationStatus: 'DEFINITELY_TYPED',
    };
  } else if (isZeroMajor) {
    score = {
      strictTransitionsCount: 0,
      cleanTransitionsCount: 0,
      typeBreakTransitions: 0,
      manifestBreakTransitions: 0,
      runtimeShiftTransitions: 0,
      reliabilityScore: null,
      qualificationStatus: 'PRE_1_0_ONLY',
    };
  } else if (item.hasViolationSample) {
    // 5/6 clean = 83.33 - 4 = 79.33
    score = {
      strictTransitionsCount: 6,
      cleanTransitionsCount: 5,
      typeBreakTransitions: 1,
      manifestBreakTransitions: 0,
      runtimeShiftTransitions: 0,
      reliabilityScore: '79.33',
      qualificationStatus: 'QUALIFIED',
    };
  } else {
    score = {
      strictTransitionsCount: 6,
      cleanTransitionsCount: 6,
      typeBreakTransitions: 0,
      manifestBreakTransitions: 0,
      runtimeShiftTransitions: 0,
      reliabilityScore: '100.00',
      qualificationStatus: 'QUALIFIED',
    };
  }

  return {
    name: item.name,
    category: item.category,
    repositoryUrl: `https://github.com/${item.repo}`,
    isDefinitelyTyped,
    versions,
    transitions,
    score,
  };
}

/** Seed all curated 80 flagship packages idempotently with zero duplicates across repeated runs. */
export async function seedFlagshipDataset(
  db: SemVerCopDb,
  limit = FLAGSHIP_PACKAGES.length,
): Promise<{ seededPackages: number }> {
  const slice = FLAGSHIP_PACKAGES.slice(0, limit);
  for (const item of slice) {
    await upsertFlagshipSeedBundle(db, buildFlagshipSeedEntry(item));
  }
  return { seededPackages: slice.length };
}
