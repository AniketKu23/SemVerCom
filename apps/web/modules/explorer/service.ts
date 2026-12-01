import {
  getLandingSummaryFromDb,
  getPackageDetailFromDb,
  getPairComparisonFromDb,
} from '@semvercop/db';
import {
  isDefinitelyTypedPackage,
  NpmRegistryClient,
  toDefinitelyTypedName,
} from '@semvercop/npm-client';
import { isZeroMajorVersion, parseSemverSafe } from '@semvercop/shared';
import { getDb } from '../../lib/db';
import { getOrSetHotCache } from '../../lib/hot-cache';
import {
  getShowcaseComparison,
  getShowcasePackage,
  SHOWCASE_LANDING_SUMMARY,
} from './showcase';
import type {
  LandingSummaryData,
  PackageExplorerData,
  PairComparisonData,
} from './types';

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return d instanceof Date ? d.toISOString() : d;
}

export async function loadLandingSummary(): Promise<LandingSummaryData> {
  if (process.env.DATABASE_URL) {
    try {
      const { data } = await getOrSetHotCache('explorer:landing', 120, async () => {
        const dbSummary = await getLandingSummaryFromDb(getDb());
        if (dbSummary.recentFindings.length > 0) {
          return {
            stats: dbSummary.stats,
            isShowcaseFallback: false,
            recentFindings: dbSummary.recentFindings.map((f) => ({
              diffId: f.diffId,
              packageName: f.packageName,
              category: f.category,
              fromVersion: f.fromVersion,
              toVersion: f.toVersion,
              bumpType: f.bumpType,
              semverViolation: f.semverViolation,
              breakingCount: f.breakingCount,
              runtimeShiftCount: f.runtimeShiftCount,
              headlineRule: f.semverViolation ? 'TYPE_BREAK' : 'COMPLIANT',
              headlineSummary: `${f.breakingCount} breaking, ${f.runtimeShiftCount} runtime shift across ${f.fromVersion} -> ${f.toVersion}.`,
            })),
          } satisfies LandingSummaryData;
        }
        return SHOWCASE_LANDING_SUMMARY;
      });
      return data;
    } catch {
      // Fall back to showcase summary
    }
  }
  return SHOWCASE_LANDING_SUMMARY;
}

export async function loadPackageExplorer(pkgName: string): Promise<PackageExplorerData | null> {
  const { data } = await getOrSetHotCache(`explorer:pkg:${pkgName}`, 180, async () => {
    if (process.env.DATABASE_URL) {
      try {
        const detail = await getPackageDetailFromDb(getDb(), pkgName);
        if (detail) {
          return {
            source: 'cache',
            package: {
              name: detail.package.name,
              category: detail.package.category,
              latestTag: detail.package.latestTag,
              repositoryUrl: detail.package.repositoryUrl,
              isDefinitelyTyped: detail.package.isDefinitelyTyped,
              typesSiblingName: detail.package.typesSiblingName,
              isVerifiedMaintainer: detail.package.isVerifiedMaintainer,
            },
            score: detail.score
              ? {
                  strictTransitionsCount: detail.score.strictTransitionsCount,
                  cleanTransitionsCount: detail.score.cleanTransitionsCount,
                  typeBreakTransitions: detail.score.typeBreakTransitions,
                  manifestBreakTransitions: detail.score.manifestBreakTransitions,
                  runtimeShiftTransitions: detail.score.runtimeShiftTransitions,
                  reliabilityScore: detail.score.reliabilityScore,
                  qualificationStatus: detail.score.qualificationStatus,
                }
              : null,
            versions: detail.versions.map((v) => ({
              version: v.version,
              major: v.major,
              minor: v.minor,
              patch: v.patch,
              isZeroMajor: v.isZeroMajor,
              publishedAt: toIso(v.publishedAt),
              analysisStatus: v.analysisStatus,
              manifest: v.manifest
                ? {
                    exportsJson: v.manifest.exportsJson,
                    enginesNode: v.manifest.enginesNode,
                    peerDependenciesJson: v.manifest.peerDependenciesJson,
                    typesField: v.manifest.typesField,
                  }
                : null,
            })),
            diffs: detail.diffs
              .filter((d) => d.fromVersion && d.toVersion)
              .map((d) => ({
                id: d.id,
                fromVersion: d.fromVersion!,
                toVersion: d.toVersion!,
                bumpType: d.bumpType,
                hasTypeBreak: d.hasTypeBreak,
                hasManifestBreak: d.hasManifestBreak,
                hasRuntimeShift: d.hasRuntimeShift,
                semverViolation: d.semverViolation,
                breakingCount: d.breakingCount,
                runtimeShiftCount: d.runtimeShiftCount,
                infoCount: d.infoCount,
                unverifiedCount: d.unverifiedCount,
                analyzedAt: toIso(d.analyzedAt) ?? new Date().toISOString(),
              })),
          } satisfies PackageExplorerData;
        }
      } catch {
        // Fall through
      }
    }

    const showcase = getShowcasePackage(pkgName);
    if (showcase) return showcase;

    const client = new NpmRegistryClient();
    const res = await client.fetchPackument(pkgName, { abbreviated: true });
    if (res.status !== 'OK') return null;

    const versionKeys = Object.keys(res.packument.versions);
    const latestVer = res.packument['dist-tags']?.latest ?? versionKeys[versionKeys.length - 1] ?? null;
    const latestMeta = latestVer ? res.packument.versions[latestVer] : undefined;
    const hasBundledTypes = Boolean(latestMeta?.types || latestMeta?.typings || latestMeta?.exports);
    const siblingTypes =
      !hasBundledTypes && !isDefinitelyTypedPackage(pkgName)
        ? toDefinitelyTypedName(pkgName)
        : null;

    return {
      source: 'registry',
      package: {
        name: res.packument.name,
        category: null,
        latestTag: latestVer,
        repositoryUrl: null,
        isDefinitelyTyped: isDefinitelyTypedPackage(pkgName),
        typesSiblingName: siblingTypes,
        isVerifiedMaintainer: false,
      },
      score: null,
      versions: versionKeys
        .slice(-25)
        .reverse()
        .map((v) => {
          const parsed = parseSemverSafe(v);
          const meta = res.packument.versions[v];
          return {
            version: v,
            major: parsed?.major ?? 0,
            minor: parsed?.minor ?? 0,
            patch: parsed?.patch ?? 0,
            isZeroMajor: isZeroMajorVersion(v),
            publishedAt: null,
            analysisStatus: 'PENDING',
            manifest: meta
              ? {
                  exportsJson: {},
                  enginesNode: meta.engines?.node ?? null,
                  peerDependenciesJson: meta.peerDependencies ?? {},
                  typesField: meta.types ?? meta.typings ?? null,
                }
              : null,
          };
        }),
      diffs: [],
    } satisfies PackageExplorerData;
  });

  return data;
}

export async function loadPairComparison(
  pkgName: string,
  fromVersion?: string | null,
  toVersion?: string | null,
): Promise<PairComparisonData | null> {
  const pkgDetail = await loadPackageExplorer(pkgName);
  if (!pkgDetail) return null;

  const availableVersions = pkgDetail.versions.map((v) => v.version);
  const resolvedTo = toVersion || availableVersions[0] || pkgDetail.package.latestTag || '';
  const resolvedFrom =
    fromVersion ||
    availableVersions.find((v) => v !== resolvedTo) ||
    resolvedTo;

  if (!resolvedFrom || !resolvedTo) return null;

  const cacheKey = `explorer:compare:${pkgName}:${resolvedFrom}:${resolvedTo}`;
  const { data } = await getOrSetHotCache<PairComparisonData | null>(cacheKey, 180, async () => {
    if (process.env.DATABASE_URL) {
      try {
        const dbPair = await getPairComparisonFromDb(getDb(), pkgName, resolvedFrom, resolvedTo);
        if (dbPair) {
          return {
            cached: true,
            source: 'cache',
            package: {
              name: dbPair.package.name,
              category: dbPair.package.category,
              isDefinitelyTyped: dbPair.package.isDefinitelyTyped,
              repositoryUrl: dbPair.package.repositoryUrl,
            },
            fromVersion: resolvedFrom,
            toVersion: resolvedTo,
            isZeroMajor: isZeroMajorVersion(resolvedFrom),
            availableVersions,
            diff: {
              id: dbPair.diff.id,
              fromVersion: resolvedFrom,
              toVersion: resolvedTo,
              bumpType: dbPair.diff.bumpType,
              hasTypeBreak: dbPair.diff.hasTypeBreak,
              hasManifestBreak: dbPair.diff.hasManifestBreak,
              hasRuntimeShift: dbPair.diff.hasRuntimeShift,
              semverViolation: dbPair.diff.semverViolation,
              breakingCount: dbPair.diff.breakingCount,
              runtimeShiftCount: dbPair.diff.runtimeShiftCount,
              infoCount: dbPair.diff.infoCount,
              unverifiedCount: dbPair.diff.unverifiedCount,
              analyzedAt: toIso(dbPair.diff.analyzedAt) ?? new Date().toISOString(),
            },
            findings: dbPair.findings.map((f) => ({
              id: f.id,
              entrypoint: f.entrypoint,
              symbolName: f.symbolName,
              symbolKind: f.symbolKind,
              ruleCode: f.ruleCode,
              category: f.category,
              severity: f.severity,
              confidence: f.confidence,
              requiredBump: f.requiredBump,
              beforeSignature: f.beforeSignature,
              afterSignature: f.afterSignature,
              explanation: f.explanation,
              reproSnippet: f.reproSnippet,
            })),
            manifests: {
              from: dbPair.manifests.from
                ? {
                    exportsJson: dbPair.manifests.from.exportsJson,
                    enginesNode: dbPair.manifests.from.enginesNode,
                    peerDependenciesJson: dbPair.manifests.from.peerDependenciesJson,
                    typesField: dbPair.manifests.from.typesField,
                  }
                : null,
              to: dbPair.manifests.to
                ? {
                    exportsJson: dbPair.manifests.to.exportsJson,
                    enginesNode: dbPair.manifests.to.enginesNode,
                    peerDependenciesJson: dbPair.manifests.to.peerDependenciesJson,
                    typesField: dbPair.manifests.to.typesField,
                  }
                : null,
            },
          };
        }
      } catch {
        // Fall through
      }
    }

    const showcasePair = getShowcaseComparison(pkgName, resolvedFrom, resolvedTo);
    if (showcasePair) return showcasePair;

    return {
      cached: false,
      source: pkgDetail.source,
      package: {
        name: pkgDetail.package.name,
        category: pkgDetail.package.category,
        isDefinitelyTyped: pkgDetail.package.isDefinitelyTyped,
        repositoryUrl: pkgDetail.package.repositoryUrl,
      },
      fromVersion: resolvedFrom,
      toVersion: resolvedTo,
      isZeroMajor: isZeroMajorVersion(resolvedFrom),
      availableVersions,
      diff: null,
      findings: [],
      manifests: { from: null, to: null },
    };
  });

  return data;
}
