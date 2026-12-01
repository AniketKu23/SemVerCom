import semver from 'semver';
import type { NormalizedManifest } from './exports.js';
import type { DiffFinding } from './types.js';

/** Compare normalized package.json manifests for subpath removals, root types drops, engines, and peerDeps. */
export function compareManifests(
  fromManifest: NormalizedManifest,
  toManifest: NormalizedManifest,
): DiffFinding[] {
  const findings: DiffFinding[] = [];

  for (const subpath of Object.keys(fromManifest.exportsMap)) {
    if (!(subpath in toManifest.exportsMap) && Object.keys(toManifest.exportsMap).length > 0) {
      findings.push({
        entrypoint: subpath,
        symbolName: `exports["${subpath}"]`,
        symbolKind: 'manifest',
        ruleCode: 'REMOVED_SUBPATH_EXPORT',
        category: 'MANIFEST_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        beforeSignature: fromManifest.exportsMap[subpath],
        explanation: `Subpath export "${subpath}" was removed from package.json exports map.`,
        reproSnippet: `import "${fromManifest.name}${subpath === '.' ? '' : subpath.slice(1)}"; // Fails module resolution (TS2307)`,
      });
    }
  }

  if (
    Object.keys(fromManifest.exportsMap).length === 0 &&
    fromManifest.typesField &&
    Object.keys(toManifest.exportsMap).length > 0 &&
    !('.' in toManifest.exportsMap)
  ) {
    findings.push({
      entrypoint: '.',
      symbolName: 'exports["."]',
      symbolKind: 'manifest',
      ruleCode: 'ROOT_TYPES_RESOLUTION_BREAK',
      category: 'MANIFEST_BREAK',
      severity: 'HIGH',
      confidence: 'HIGH',
      requiredBump: 'MAJOR',
      beforeSignature: fromManifest.typesField,
      explanation: 'Package migrated to exports map without preserving a root "." entrypoint.',
      reproSnippet: `import type * as Pkg from "${fromManifest.name}"; // TS2307 root entry unreachable`,
    });
  }

  if (fromManifest.enginesNode && toManifest.enginesNode && fromManifest.enginesNode !== toManifest.enginesNode) {
    const oldMin = semver.minVersion(fromManifest.enginesNode);
    const newMin = semver.minVersion(toManifest.enginesNode);
    if (oldMin && newMin && semver.gt(newMin, oldMin)) {
      findings.push({
        entrypoint: 'package.json',
        symbolName: 'engines.node',
        symbolKind: 'manifest',
        ruleCode: 'ENGINES_NODE_BUMP',
        category: 'RUNTIME_SHIFT',
        severity: 'MEDIUM',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        beforeSignature: fromManifest.enginesNode,
        afterSignature: toManifest.enginesNode,
        explanation: `Minimum Node.js requirement raised from "${fromManifest.enginesNode}" to "${toManifest.enginesNode}".`,
      });
    }
  }

  for (const [peer, oldRange] of Object.entries(fromManifest.peerDependencies)) {
    const newRange = toManifest.peerDependencies[peer];
    if (newRange && newRange !== oldRange) {
      const oldMin = semver.minVersion(oldRange);
      const newMin = semver.minVersion(newRange);
      if (oldMin && newMin && newMin.major > oldMin.major) {
        findings.push({
          entrypoint: 'package.json',
          symbolName: `peerDependencies["${peer}"]`,
          symbolKind: 'manifest',
          ruleCode: 'PEER_DEP_MAJOR_BUMP',
          category: 'RUNTIME_SHIFT',
          severity: 'MEDIUM',
          confidence: 'HIGH',
          requiredBump: 'MAJOR',
          beforeSignature: oldRange,
          afterSignature: newRange,
          explanation: `Peer dependency "${peer}" major floor raised from "${oldRange}" to "${newRange}".`,
        });
      }
    }
  }

  return findings;
}
