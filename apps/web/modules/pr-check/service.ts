import { loadPackagesDiffMap, type SemVerCopDb } from '@semvercop/db';
import {
  buildPackageRoute,
  recommendSafePinVersion,
  sortSemverAsc,
} from '@semvercop/shared';
import type { WorkflowDispatcher } from '../../lib/github';
import type { QueueCoordinator } from '../../lib/queue-coordinator';
import { getShowcasePackage } from '../explorer/showcase';
import { enqueueScan } from '../scans/service';

export interface PrBumpInput {
  packageName: string;
  fromVersion: string;
  toVersion: string;
}

export interface PrBumpEvaluation {
  packageName: string;
  fromVersion: string;
  toVersion: string;
  status: 'BREAKING' | 'RUNTIME_SHIFT' | 'SAFE' | 'SCAN_QUEUED';
  safePinVersion: string | null;
  compareUrl: string;
  jobUrl: string | null;
  summary: string;
}

export const STICKY_COMMENT_MARKER = '<!-- semvercop-pr-check -->';

export async function evaluatePrDependencyBumps(
  input: {
    bumps: PrBumpInput[];
    repository?: string;
    prNumber?: number;
    appUrl?: string;
  },
  deps: {
    db: SemVerCopDb;
    coordinator: QueueCoordinator;
    dispatch: WorkflowDispatcher;
  },
) {
  const origin = input.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'https://semvercop.dev';
  const pkgNames = input.bumps.map((b) => b.packageName);
  const diffMap = await loadPackagesDiffMap(deps.db, pkgNames);

  const results: PrBumpEvaluation[] = [];

  for (const bump of input.bumps) {
    const dbEntry = diffMap.get(bump.packageName);
    const showcaseEntry = !dbEntry ? getShowcasePackage(bump.packageName) : null;

    const versions: string[] =
      dbEntry?.versions ?? showcaseEntry?.versions.map((v) => v.version) ?? [];
    const diffs = dbEntry?.diffs ?? showcaseEntry?.diffs ?? [];

    const exactDiff = diffs.find(
      (d) => d.fromVersion === bump.fromVersion && d.toVersion === bump.toVersion,
    );
    const compareUrl = `${origin}${buildPackageRoute('compare', bump.packageName)}?from=${encodeURIComponent(bump.fromVersion)}&to=${encodeURIComponent(bump.toVersion)}`;

    if (exactDiff) {
      const orderedAsc = sortSemverAsc(versions);
      const unsafeSet = new Set(
        diffs.filter((d) => d.hasTypeBreak || d.hasManifestBreak).map((d) => d.toVersion),
      );

      if (exactDiff.hasTypeBreak || exactDiff.hasManifestBreak) {
        const safePin = recommendSafePinVersion(
          orderedAsc,
          bump.fromVersion,
          bump.toVersion,
          unsafeSet,
        );
        results.push({
          packageName: bump.packageName,
          fromVersion: bump.fromVersion,
          toVersion: bump.toVersion,
          status: 'BREAKING',
          safePinVersion: safePin,
          compareUrl,
          jobUrl: null,
          summary: exactDiff.hasTypeBreak
            ? `TypeScript .d.ts breaking change detected${safePin ? `; safe pin: ${safePin}` : ''}`
            : `Manifest exports/resolution breaking change${safePin ? `; safe pin: ${safePin}` : ''}`,
        });
      } else if (exactDiff.hasRuntimeShift) {
        results.push({
          packageName: bump.packageName,
          fromVersion: bump.fromVersion,
          toVersion: bump.toVersion,
          status: 'RUNTIME_SHIFT',
          safePinVersion: bump.toVersion,
          compareUrl,
          jobUrl: null,
          summary: 'Runtime shift (engines.node or peerDependencies changed)',
        });
      } else {
        results.push({
          packageName: bump.packageName,
          fromVersion: bump.fromVersion,
          toVersion: bump.toVersion,
          status: 'SAFE',
          safePinVersion: bump.toVersion,
          compareUrl,
          jobUrl: null,
          summary: 'No TypeScript API or manifest break detected',
        });
      }
      continue;
    }

    // Cache miss -> queue non-blocking scan job and return job URL immediately
    let jobUrl: string = `${origin}/jobs`;
    let summary = 'Scan Queued in SemVerCop worker pipeline';

    try {
      const outcome = await enqueueScan(
        {
          db: deps.db,
          coordinator: deps.coordinator,
          dispatch: deps.dispatch,
          appUrl: origin,
        },
        {
          packageName: bump.packageName,
          fromVersion: bump.fromVersion,
          toVersion: bump.toVersion,
          clientIp: 'pr-check:api',
          jobType: 'BATCH_AUDIT',
          skipVersionLookup: true,
        },
      );
      if (outcome.kind === 'ENQUEUED') {
        jobUrl = `${origin}/jobs/${outcome.jobId}`;
      }
    } catch {
      summary = 'Uncached transition (worker runner dispatch unavailable in local mode)';
    }

    results.push({
      packageName: bump.packageName,
      fromVersion: bump.fromVersion,
      toVersion: bump.toVersion,
      status: 'SCAN_QUEUED',
      safePinVersion: null,
      compareUrl,
      jobUrl,
      summary,
    });
  }

  const breakingCount = results.filter((r) => r.status === 'BREAKING').length;
  const runtimeCount = results.filter((r) => r.status === 'RUNTIME_SHIFT').length;
  const overallStatus: 'BREAKING' | 'WARN' | 'PASS' =
    breakingCount > 0 ? 'BREAKING' : runtimeCount > 0 ? 'WARN' : 'PASS';

  const lines: string[] = [
    STICKY_COMMENT_MARKER,
    `### SemVerCop PR Dependency Check — ${overallStatus}`,
    ``,
    `| Package | Bump | Status | Safe Pin | Details |`,
    `| --- | --- | --- | --- | --- |`,
  ];

  for (const r of results) {
    const link =
      r.status === 'SCAN_QUEUED' && r.jobUrl
        ? `[Scan Queued](${r.jobUrl})`
        : `[Inspect Diff](${r.compareUrl})`;
    lines.push(
      `| \`${r.packageName}\` | \`${r.fromVersion} -> ${r.toVersion}\` | **${r.status}** | ${r.safePinVersion ?? '—'} | ${r.summary} · ${link} |`,
    );
  }

  return {
    ok: true,
    status: overallStatus,
    hasBreaking: breakingCount > 0,
    markdown: lines.join('\n'),
    results,
  };
}
