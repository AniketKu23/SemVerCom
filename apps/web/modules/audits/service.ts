import {
  getLockfileAuditById,
  loadPackagesDiffMap,
  saveLockfileAudit,
  type SaveAuditItemInput,
  type SemVerCopDb,
} from '@semvercop/db';
import {
  hasHigherMajorVersion,
  isDiffWithinRange,
  recommendSafePinVersion,
  resolveMaxSatisfyingVersion,
  resolveMinSatisfyingVersion,
  sortSemverAsc,
} from '@semvercop/shared';
import crypto from 'node:crypto';
import { getDb } from '../../lib/db';
import { getShowcasePackage } from '../explorer/showcase';
import { formatAuditMarkdown, type AuditItemDTO, type AuditReportDTO } from './markdown';
import { parseManifestOrLockfile, type ManifestFormat } from './parsers';

export { formatAuditMarkdown, type AuditItemDTO, type AuditReportDTO };
export const ANON_MAX_AUDIT_DEPS = 100;
export const MAX_AUDIT_BODY_BYTES = 2 * 1024 * 1024;

// Local showcase/dev fallback store when Postgres isn't connected (globalThis ensures shared instance across Next.js chunks)
const globalWithAuditStore = globalThis as typeof globalThis & {
  __semvercopAuditStore?: Map<string, AuditReportDTO>;
};
const memoryAuditStore =
  globalWithAuditStore.__semvercopAuditStore ??
  (globalWithAuditStore.__semvercopAuditStore = new Map<string, AuditReportDTO>());

interface CachedPackageDiffData {
  versions: string[];
  diffs: Array<{
    id: string | null;
    fromVersion: string;
    toVersion: string;
    hasTypeBreak: boolean;
    hasManifestBreak: boolean;
    hasRuntimeShift: boolean;
    semverViolation: boolean;
  }>;
}

function buildShowcaseFallbackMap(pkgNames: string[]): Map<string, CachedPackageDiffData> {
  const map = new Map<string, CachedPackageDiffData>();
  for (const name of pkgNames) {
    const pkg = getShowcasePackage(name);
    if (!pkg) continue;
    map.set(name, {
      versions: pkg.versions.map((v) => v.version),
      diffs: pkg.diffs.map((d) => ({
        id: d.id,
        fromVersion: d.fromVersion,
        toVersion: d.toVersion,
        hasTypeBreak: d.hasTypeBreak,
        hasManifestBreak: d.hasManifestBreak,
        hasRuntimeShift: d.hasRuntimeShift,
        semverViolation: d.semverViolation,
      })),
    });
  }
  return map;
}

function evaluateRangeRiskForDependency(
  pkgName: string,
  declaredRange: string,
  lockCurrentVersion: string | null,
  skippedReason: 'SKIPPED_NON_REGISTRY' | null,
  cachedData: CachedPackageDiffData | undefined,
): SaveAuditItemInput {
  if (skippedReason) {
    return {
      packageName: pkgName,
      declaredRange,
      currentVersion: null,
      maxInRangeVersion: null,
      latestVersion: null,
      recommendedSafePin: null,
      inRangeRisk: 'SKIPPED',
      coverageStatus: 'NONE',
      linkedDiffId: null,
    };
  }

  const orderedAsc = sortSemverAsc(cachedData?.versions ?? []);
  if (!orderedAsc.length) {
    return {
      packageName: pkgName,
      declaredRange,
      currentVersion: lockCurrentVersion,
      maxInRangeVersion: null,
      latestVersion: null,
      recommendedSafePin: lockCurrentVersion,
      inRangeRisk: 'UNANALYZED',
      coverageStatus: 'NONE',
      linkedDiffId: null,
    };
  }

  const latestVersion = orderedAsc[orderedAsc.length - 1] ?? null;
  const maxInRangeVersion = resolveMaxSatisfyingVersion(orderedAsc, declaredRange) ?? latestVersion;
  const currentVersion =
    lockCurrentVersion ??
    resolveMinSatisfyingVersion(orderedAsc, declaredRange) ??
    orderedAsc[0] ??
    null;

  const diffs = cachedData?.diffs ?? [];
  const unsafeTargets = new Set<string>();
  let sawTypeBreak = false;
  let sawManifestBreak = false;
  let sawRuntimeShift = false;
  let linkedDiffId: string | null = null;
  let matchingDiffsCount = 0;

  for (const d of diffs) {
    if (!isDiffWithinRange(d.fromVersion, d.toVersion, currentVersion, maxInRangeVersion)) {
      continue;
    }
    matchingDiffsCount++;

    if (d.hasTypeBreak || d.hasManifestBreak) {
      unsafeTargets.add(d.toVersion);
      if (d.hasTypeBreak) sawTypeBreak = true;
      if (d.hasManifestBreak) sawManifestBreak = true;
      linkedDiffId = linkedDiffId ?? (d.id && /^[0-9a-f-]{36}$/i.test(d.id) ? d.id : null);
    } else if (d.hasRuntimeShift) {
      sawRuntimeShift = true;
      linkedDiffId = linkedDiffId ?? (d.id && /^[0-9a-f-]{36}$/i.test(d.id) ? d.id : null);
    }
  }

  let inRangeRisk: AuditItemDTO['inRangeRisk'] = 'UNANALYZED';
  let coverageStatus: AuditItemDTO['coverageStatus'] = 'NONE';

  if (matchingDiffsCount > 0) {
    coverageStatus = 'FULL';
    if (sawTypeBreak) inRangeRisk = 'TYPE_BREAK';
    else if (sawManifestBreak) inRangeRisk = 'MANIFEST_BREAK';
    else if (sawRuntimeShift) inRangeRisk = 'RUNTIME_SHIFT';
    else inRangeRisk = 'SAFE';
  } else if (currentVersion && maxInRangeVersion && currentVersion === maxInRangeVersion) {
    coverageStatus = 'PARTIAL';
    inRangeRisk = 'SAFE';
  }

  const recommendedSafePin = recommendSafePinVersion(
    orderedAsc,
    currentVersion,
    maxInRangeVersion,
    unsafeTargets,
  );

  return {
    packageName: pkgName,
    declaredRange,
    currentVersion,
    maxInRangeVersion,
    latestVersion,
    recommendedSafePin,
    inRangeRisk,
    coverageStatus,
    linkedDiffId,
  };
}

export async function runLockfileAudit(input: {
  content: string;
  format?: ManifestFormat;
  workspaceId?: string | null;
  db?: SemVerCopDb | null;
}): Promise<AuditReportDTO> {
  const parsed = parseManifestOrLockfile(input.content, input.format ?? 'auto');
  const maxDeps = input.workspaceId ? 250 : ANON_MAX_AUDIT_DEPS;
  if (parsed.dependencies.length > maxDeps) {
    throw new Error(`DEPENDENCY_CAP_EXCEEDED:${maxDeps}`);
  }

  const pkgNames = parsed.dependencies
    .filter((d) => !d.skippedReason)
    .map((d) => d.packageName);

  const db = input.db ?? (process.env.DATABASE_URL ? getDb() : null);
  let diffMap = new Map<string, CachedPackageDiffData>();

  if (db) {
    try {
      const dbMap = await loadPackagesDiffMap(db, pkgNames);
      diffMap = new Map(dbMap.entries());
    } catch {
      // Fallback gracefully if DB query fails in offline/local mode
    }
  }

  // Fill uncached entries from showcase catalog when running unseeded demo presets
  const showcaseMap = buildShowcaseFallbackMap(pkgNames);
  for (const [k, v] of showcaseMap.entries()) {
    if (!diffMap.has(k)) {
      diffMap.set(k, v);
    }
  }

  const evaluatedItems: SaveAuditItemInput[] = parsed.dependencies.map((dep) =>
    evaluateRangeRiskForDependency(
      dep.packageName,
      dep.declaredRange,
      dep.currentVersion,
      dep.skippedReason,
      diffMap.get(dep.packageName),
    ),
  );

  const riskyInRangeCount = evaluatedItems.filter(
    (i) => i.inRangeRisk === 'TYPE_BREAK' || i.inRangeRisk === 'MANIFEST_BREAK' || i.inRangeRisk === 'RUNTIME_SHIFT',
  ).length;
  const uncachedCount = evaluatedItems.filter((i) => i.inRangeRisk === 'UNANALYZED').length;
  const majorJumpRiskCount = evaluatedItems.filter((i) =>
    hasHigherMajorVersion(i.currentVersion, i.latestVersion),
  ).length;

  const inputHash = crypto.createHash('sha256').update(input.content).digest('hex');
  const expiresAt = input.workspaceId
    ? null
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  if (db) {
    const saved = await saveLockfileAudit(db, {
      workspaceId: input.workspaceId ?? null,
      source: parsed.auditSource,
      inputHash,
      totalDeps: evaluatedItems.length,
      riskyInRangeCount,
      majorJumpRiskCount,
      uncachedCount,
      expiresAt,
      items: evaluatedItems,
    });
    return {
      id: saved.audit.id,
      source: saved.audit.source,
      totalDeps: saved.audit.totalDeps,
      riskyInRangeCount: saved.audit.riskyInRangeCount,
      majorJumpRiskCount: saved.audit.majorJumpRiskCount,
      uncachedCount: saved.audit.uncachedCount,
      createdAt: saved.audit.createdAt.toISOString(),
      expiresAt: saved.audit.expiresAt ? saved.audit.expiresAt.toISOString() : null,
      items: saved.items.map((it) => ({
        id: it.id,
        packageName: it.packageName,
        declaredRange: it.declaredRange,
        currentVersion: it.currentVersion,
        maxInRangeVersion: it.maxInRangeVersion,
        latestVersion: it.latestVersion,
        recommendedSafePin: it.recommendedSafePin,
        inRangeRisk: it.inRangeRisk,
        coverageStatus: it.coverageStatus,
        linkedDiffId: it.linkedDiffId,
      })),
    };
  }

  const id = crypto.randomUUID();
  const report: AuditReportDTO = {
    id,
    source: parsed.auditSource,
    totalDeps: evaluatedItems.length,
    riskyInRangeCount,
    majorJumpRiskCount,
    uncachedCount,
    createdAt: new Date().toISOString(),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    items: evaluatedItems.map((it) => ({
      ...it,
      id: crypto.randomUUID(),
    })),
  };
  memoryAuditStore.set(id, report);
  return report;
}

export async function getAuditReport(
  auditId: string,
  db?: SemVerCopDb | null,
): Promise<AuditReportDTO | null> {
  const effectiveDb = db ?? (process.env.DATABASE_URL ? getDb() : null);
  if (effectiveDb) {
    try {
      const row = await getLockfileAuditById(effectiveDb, auditId);
      if (row) {
        return {
          id: row.audit.id,
          source: row.audit.source,
          totalDeps: row.audit.totalDeps,
          riskyInRangeCount: row.audit.riskyInRangeCount,
          majorJumpRiskCount: row.audit.majorJumpRiskCount,
          uncachedCount: row.audit.uncachedCount,
          createdAt: row.audit.createdAt.toISOString(),
          expiresAt: row.audit.expiresAt ? row.audit.expiresAt.toISOString() : null,
          items: row.items.map((it) => ({
            id: it.id,
            packageName: it.packageName,
            declaredRange: it.declaredRange,
            currentVersion: it.currentVersion,
            maxInRangeVersion: it.maxInRangeVersion,
            latestVersion: it.latestVersion,
            recommendedSafePin: it.recommendedSafePin,
            inRangeRisk: it.inRangeRisk,
            coverageStatus: it.coverageStatus,
            linkedDiffId: it.linkedDiffId,
          })),
        };
      }
    } catch {
      // Fall through to memory store
    }
  }

  return memoryAuditStore.get(auditId) ?? null;
}
