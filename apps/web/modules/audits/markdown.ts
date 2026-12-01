import { buildPackageRoute } from '@semvercop/shared/rules';

export interface AuditItemDTO {
  id: string;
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

export interface AuditReportDTO {
  id: string;
  source: 'PASTE_PACKAGE_JSON' | 'PASTE_LOCKFILE' | 'GITHUB_SYNC' | 'GITHUB_PR';
  totalDeps: number;
  riskyInRangeCount: number;
  majorJumpRiskCount: number;
  uncachedCount: number;
  createdAt: string;
  expiresAt: string | null;
  items: AuditItemDTO[];
}

/** Generate clean GitHub-flavored Markdown PR blast-radius summary table. */
export function formatAuditMarkdown(audit: AuditReportDTO, origin = 'https://semvercop.dev'): string {
  const lines: string[] = [
    `### SemVerCop Dependency Blast-Radius Audit`,
    ``,
    `- **Total Dependencies:** ${audit.totalDeps}`,
    `- **Risky Upgrades in Declared Range:** ${audit.riskyInRangeCount}`,
    `- **Major Jumps Available:** ${audit.majorJumpRiskCount}`,
    `- **Uncached Packages:** ${audit.uncachedCount}`,
    ``,
    `| Package | Declared | Current | Max in Range | Safe Pin | Risk Tier | Details |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
  ];

  for (const item of audit.items) {
    const compareLink =
      item.currentVersion && item.maxInRangeVersion
        ? `[Inspect](${origin}${buildPackageRoute('compare', item.packageName)}?from=${encodeURIComponent(item.currentVersion)}&to=${encodeURIComponent(item.maxInRangeVersion)})`
        : `[Explorer](${origin}${buildPackageRoute('pkg', item.packageName)})`;

    lines.push(
      `| \`${item.packageName}\` | \`${item.declaredRange}\` | ${item.currentVersion ?? '—'} | ${item.maxInRangeVersion ?? '—'} | ${item.recommendedSafePin ?? '—'} | **${item.inRangeRisk}** | ${compareLink} |`,
    );
  }

  lines.push('', `Generated via SemVerCop · Report: ${origin}/audit/${audit.id}`);
  return lines.join('\n');
}
