import { desc, eq, ilike } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  compatibilityScores,
  npmPackages,
  packageVersions,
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

  const [versions, scores, diffs] = await Promise.all([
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
  ]);

  return {
    package: pkg,
    score: scores[0] ?? null,
    versions,
    diffs,
  };
}
