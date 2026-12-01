import { and, count, desc, eq, ilike, inArray } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  compatibilityScores,
  diffFindings,
  maintainerClaims,
  npmPackages,
  packageEntrypoints,
  packageVersions,
  snapshotManifests,
  versionPairDiffs,
} from '../schema/index.js';

export async function searchPackagesInDb(db: SemVerCopDb, query: string, limit = 15) {
  const safeQuery = query.trim();
  if (!safeQuery) return [];
  return db
    .select({
      id: npmPackages.id,
      name: npmPackages.name,
      category: npmPackages.category,
      latestTag: npmPackages.latestTag,
      isFlagship: npmPackages.isFlagship,
      isDefinitelyTyped: npmPackages.isDefinitelyTyped,
    })
    .from(npmPackages)
    .where(ilike(npmPackages.name, `%${safeQuery}%`))
    .orderBy(desc(npmPackages.isFlagship), npmPackages.name)
    .limit(Math.max(1, Math.min(limit, 50)));
}

export async function getPackageDetailFromDb(db: SemVerCopDb, pkgName: string) {
  const [pkg] = await db
    .select()
    .from(npmPackages)
    .where(eq(npmPackages.name, pkgName))
    .limit(1);
  if (!pkg) return null;

  const [versions, scores, rawDiffs, claims] = await Promise.all([
    db
      .select()
      .from(packageVersions)
      .where(eq(packageVersions.packageId, pkg.id))
      .orderBy(desc(packageVersions.major), desc(packageVersions.minor), desc(packageVersions.patch)),
    db
      .select()
      .from(compatibilityScores)
      .where(eq(compatibilityScores.packageId, pkg.id))
      .limit(1),
    db
      .select()
      .from(versionPairDiffs)
      .where(eq(versionPairDiffs.packageId, pkg.id))
      .orderBy(desc(versionPairDiffs.analyzedAt)),
    db
      .select({ id: maintainerClaims.id })
      .from(maintainerClaims)
      .where(and(eq(maintainerClaims.packageId, pkg.id), eq(maintainerClaims.status, 'VERIFIED')))
      .limit(1),
  ]);

  const versionIds = versions.map((v) => v.id);
  const versionMap = new Map(versions.map((v) => [v.id, v.version]));

  const [manifests, entrypoints] = versionIds.length
    ? await Promise.all([
        db.select().from(snapshotManifests).where(inArray(snapshotManifests.versionId, versionIds)),
        db
          .select()
          .from(packageEntrypoints)
          .where(inArray(packageEntrypoints.versionId, versionIds)),
      ])
    : [[], []];

  const manifestByVersionId = new Map(manifests.map((m) => [m.versionId, m]));
  const entrypointsByVersionId = new Map<string, typeof entrypoints>();
  for (const ep of entrypoints) {
    const arr = entrypointsByVersionId.get(ep.versionId) ?? [];
    arr.push(ep);
    entrypointsByVersionId.set(ep.versionId, arr);
  }

  return {
    package: {
      ...pkg,
      isVerifiedMaintainer: claims.length > 0,
    },
    score: scores[0] ?? null,
    versions: versions.map((v) => ({
      ...v,
      manifest: manifestByVersionId.get(v.id) ?? null,
      entrypoints: entrypointsByVersionId.get(v.id) ?? [],
    })),
    diffs: rawDiffs.map((d) => ({
      ...d,
      fromVersion: versionMap.get(d.fromVersionId) ?? null,
      toVersion: versionMap.get(d.toVersionId) ?? null,
    })),
  };
}

export async function getPairComparisonFromDb(
  db: SemVerCopDb,
  pkgName: string,
  fromVersion: string,
  toVersion: string,
) {
  const [pkg] = await db
    .select()
    .from(npmPackages)
    .where(eq(npmPackages.name, pkgName))
    .limit(1);
  if (!pkg) return null;

  const [fromVer] = await db
    .select()
    .from(packageVersions)
    .where(and(eq(packageVersions.packageId, pkg.id), eq(packageVersions.version, fromVersion)))
    .limit(1);
  const [toVer] = await db
    .select()
    .from(packageVersions)
    .where(and(eq(packageVersions.packageId, pkg.id), eq(packageVersions.version, toVersion)))
    .limit(1);
  if (!fromVer || !toVer) return null;

  const [diff] = await db
    .select()
    .from(versionPairDiffs)
    .where(
      and(
        eq(versionPairDiffs.packageId, pkg.id),
        eq(versionPairDiffs.fromVersionId, fromVer.id),
        eq(versionPairDiffs.toVersionId, toVer.id),
      ),
    )
    .limit(1);
  if (!diff) return null;

  const [findings, manifests, entrypoints] = await Promise.all([
    db
      .select()
      .from(diffFindings)
      .where(and(eq(diffFindings.diffId, diff.id), eq(diffFindings.suppressedByDispute, false))),
    db
      .select()
      .from(snapshotManifests)
      .where(inArray(snapshotManifests.versionId, [fromVer.id, toVer.id])),
    db
      .select()
      .from(packageEntrypoints)
      .where(inArray(packageEntrypoints.versionId, [fromVer.id, toVer.id])),
  ]);

  return {
    package: pkg,
    fromVersion: fromVer,
    toVersion: toVer,
    diff,
    findings,
    manifests: {
      from: manifests.find((m) => m.versionId === fromVer.id) ?? null,
      to: manifests.find((m) => m.versionId === toVer.id) ?? null,
    },
    entrypoints: {
      from: entrypoints.filter((e) => e.versionId === fromVer.id),
      to: entrypoints.filter((e) => e.versionId === toVer.id),
    },
  };
}

export async function getLandingSummaryFromDb(db: SemVerCopDb) {
  const [[pkgCount], [diffCount], [violCount], recentDiffs] = await Promise.all([
    db.select({ value: count() }).from(npmPackages),
    db.select({ value: count() }).from(versionPairDiffs),
    db
      .select({ value: count() })
      .from(versionPairDiffs)
      .where(eq(versionPairDiffs.semverViolation, true)),
    db
      .select()
      .from(versionPairDiffs)
      .orderBy(desc(versionPairDiffs.semverViolation), desc(versionPairDiffs.analyzedAt))
      .limit(8),
  ]);

  if (!recentDiffs.length) {
    return {
      stats: {
        packagesCount: Number(pkgCount?.value ?? 0),
        diffsCount: Number(diffCount?.value ?? 0),
        violationsCount: Number(violCount?.value ?? 0),
      },
      recentFindings: [],
    };
  }

  const pkgIds = [...new Set(recentDiffs.map((d) => d.packageId))];
  const verIds = [
    ...new Set(recentDiffs.flatMap((d) => [d.fromVersionId, d.toVersionId])),
  ];

  const [pkgs, vers] = await Promise.all([
    db.select().from(npmPackages).where(inArray(npmPackages.id, pkgIds)),
    db.select().from(packageVersions).where(inArray(packageVersions.id, verIds)),
  ]);

  const pkgMap = new Map(pkgs.map((p) => [p.id, p]));
  const verMap = new Map(vers.map((v) => [v.id, v]));

  return {
    stats: {
      packagesCount: Number(pkgCount?.value ?? 0),
      diffsCount: Number(diffCount?.value ?? 0),
      violationsCount: Number(violCount?.value ?? 0),
    },
    recentFindings: recentDiffs.map((d) => ({
      diffId: d.id,
      packageName: pkgMap.get(d.packageId)?.name ?? 'unknown',
      category: pkgMap.get(d.packageId)?.category ?? null,
      fromVersion: verMap.get(d.fromVersionId)?.version ?? '0.0.0',
      toVersion: verMap.get(d.toVersionId)?.version ?? '0.0.0',
      bumpType: d.bumpType,
      semverViolation: d.semverViolation,
      breakingCount: d.breakingCount,
      runtimeShiftCount: d.runtimeShiftCount,
      analyzedAt: d.analyzedAt,
    })),
  };
}
