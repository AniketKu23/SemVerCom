import { isNonRegistrySpecifier, isValidNpmPackageName, parseSemverSafe } from '@semvercop/shared';

export interface PrDependencyBump {
  packageName: string;
  fromVersion: string;
  toVersion: string;
}

function normalizeSpecifierToSemver(raw: string): string | null {
  const cleaned = raw.trim().replace(/^[\^~>=<\s]+/, '');
  return parseSemverSafe(cleaned) ? cleaned : null;
}

/** Extract upgraded npm dependencies from a unified git diff of `package.json`. */
export function parsePackageJsonUnifiedDiff(diffText: string): PrDependencyBump[] {
  const removed = new Map<string, string>();
  const added = new Map<string, string>();

  const lineRegex = /^([+-])\s*"([^"]+)"\s*:\s*"([^"]+)"/;

  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith('---') || rawLine.startsWith('+++')) continue;
    const match = lineRegex.exec(rawLine);
    if (!match) continue;
    const [, sign, pkgName, rawSpec] = match as unknown as [string, string, string, string];
    if (!isValidNpmPackageName(pkgName) || isNonRegistrySpecifier(rawSpec)) continue;
    const version = normalizeSpecifierToSemver(rawSpec);
    if (!version) continue;

    if (sign === '-') {
      removed.set(pkgName, version);
    } else if (sign === '+') {
      added.set(pkgName, version);
    }
  }

  const bumps: PrDependencyBump[] = [];
  for (const [packageName, fromVersion] of removed.entries()) {
    const toVersion = added.get(packageName);
    if (!toVersion || toVersion === fromVersion) continue;
    bumps.push({ packageName, fromVersion, toVersion });
  }

  return bumps;
}
