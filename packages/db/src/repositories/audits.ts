import { desc, eq, inArray, lt } from 'drizzle-orm';
import type { SemVerCopDb } from '../client.js';
import {
  auditItems,
  lockfileAudits,
  npmPackages,
  packageVersions,
  versionPairDiffs,
} from '../schema/index.js';

export interface SaveAuditItemInput {
  packageName: string;
  declaredRange: string;
  currentVersion: string | null;
  maxInRangeVersion: string | null;
  latestVersion: string | null;
  recommendedSafePin: string | null;
  inRangeRisk: 'SAFE' | 'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'UNANALYZED' | 'SKIPPED';
  coverageStatus: 'FULL' | 'PARTIAL' | 'NONE';
  linkedDiffId: string | null;
}

export interface SaveLockfileAuditInput {
  id?: string;
  workspaceId?: string | null;
  source: 'PASTE_PACKAGE_JSON' | 'PASTE_LOCKFILE' | 'GITHUB_SYNC' | 'GITHUB_PR';
  inputHash: string;
  totalDeps: number;
  riskyInRangeCount: number;
  majorJumpRiskCount: number;
  uncachedCount: number;
  expiresAt: Date | null;
  items: SaveAuditItemInput[];
}

export async function saveLockfileAudit(db: SemVerCopDb, input: SaveLockfileAuditInput) {
  return db.transaction(async (tx) => {
    const [audit] = await tx
      .insert(lockfileAudits)
      .values({
        ...(input.id ? { id: input.id } : {}),
        workspaceId: input.workspaceId ?? null,
        source: input.source,
        inputHash: input.inputHash,
        totalDeps: input.totalDeps,
        riskyInRangeCount: input.riskyInRangeCount,
        majorJumpRiskCount: input.majorJumpRiskCount,
        uncachedCount: input.uncachedCount,
        expiresAt: input.expiresAt,
      })
      .returning();

    if (!audit) {
      throw new Error('Failed to create lockfile_audits record');
    }

    const insertedItems = input.items.length
      ? await tx
          .insert(auditItems)
          .values(
            input.items.map((item) => ({
              auditId: audit.id,
              packageName: item.packageName,
              declaredRange: item.declaredRange,
              currentVersion: item.currentVersion,
              maxInRangeVersion: item.maxInRangeVersion,
              latestVersion: item.latestVersion,
              recommendedSafePin: item.recommendedSafePin,
              inRangeRisk: item.inRangeRisk,
              coverageStatus: item.coverageStatus,
              linkedDiffId: item.linkedDiffId,
            })),
          )
          .returning()
      : [];

    return { audit, items: insertedItems };
  });
}

export async function getLockfileAuditById(db: SemVerCopDb, auditId: string) {
  const [audit] = await db
    .select()
    .from(lockfileAudits)
    .where(eq(lockfileAudits.id, auditId))
    .limit(1);
  if (!audit) return null;
  if (audit.expiresAt && audit.expiresAt.getTime() < Date.now()) {
    return null;
  }

  const items = await db.select().from(auditItems).where(eq(auditItems.auditId, audit.id));
  return { audit, items };
}

export async function deleteExpiredAudits(db: SemVerCopDb, cutoff = new Date()): Promise<number> {
  const deleted = await db
    .delete(lockfileAudits)
    .where(lt(lockfileAudits.expiresAt, cutoff))
    .returning();
  return deleted.length;
}

/** Batch-load versions and analyzed diffs for a set of package names in 3 indexed queries. */
export async function loadPackagesDiffMap(db: SemVerCopDb, pkgNames: string[]) {
  const uniqueNames = [...new Set(pkgNames)];
  if (!uniqueNames.length) {
    return new Map<
      string,
      {
        versions: string[];
        diffs: Array<{
          id: string;
          fromVersion: string;
          toVersion: string;
          hasTypeBreak: boolean;
          hasManifestBreak: boolean;
          hasRuntimeShift: boolean;
          semverViolation: boolean;
        }>;
      }
    >();
  }

  const pkgs = await db
    .select()
    .from(npmPackages)
    .where(inArray(npmPackages.name, uniqueNames));

  if (!pkgs.length) return new Map();

  const pkgIds = pkgs.map((p) => p.id);
  const pkgNameById = new Map(pkgs.map((p) => [p.id, p.name]));

  const [versions, diffs] = await Promise.all([
    db.select().from(packageVersions).where(inArray(packageVersions.packageId, pkgIds)),
    db
      .select()
      .from(versionPairDiffs)
      .where(inArray(versionPairDiffs.packageId, pkgIds))
      .orderBy(desc(versionPairDiffs.analyzedAt)),
  ]);

  const versionStrById = new Map(versions.map((v) => [v.id, v.version]));
  const result = new Map<
    string,
    {
      versions: string[];
      diffs: Array<{
        id: string;
        fromVersion: string;
        toVersion: string;
        hasTypeBreak: boolean;
        hasManifestBreak: boolean;
        hasRuntimeShift: boolean;
        semverViolation: boolean;
      }>;
    }
  >();

  for (const pkg of pkgs) {
    result.set(pkg.name, { versions: [], diffs: [] });
  }

  for (const v of versions) {
    const name = pkgNameById.get(v.packageId);
    if (name) {
      result.get(name)?.versions.push(v.version);
    }
  }

  for (const d of diffs) {
    const name = pkgNameById.get(d.packageId);
    const fromVersion = versionStrById.get(d.fromVersionId);
    const toVersion = versionStrById.get(d.toVersionId);
    if (name && fromVersion && toVersion) {
      result.get(name)?.diffs.push({
        id: d.id,
        fromVersion,
        toVersion,
        hasTypeBreak: d.hasTypeBreak,
        hasManifestBreak: d.hasManifestBreak,
        hasRuntimeShift: d.hasRuntimeShift,
        semverViolation: d.semverViolation,
      });
    }
  }

  return result;
}
