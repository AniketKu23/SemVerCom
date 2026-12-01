import semver from 'semver';

export type BumpClassification = 'MAJOR' | 'MINOR' | 'PATCH' | 'PRERELEASE' | 'DOWNGRADE' | 'SAME';

/** Parse SemVer string safely without throwing on non-standard inputs. */
export function parseSemverSafe(version: string) {
  return semver.parse(version, { loose: false });
}

/** Classify the SemVer transition between two valid versions. */
export function classifyBumpType(fromVersion: string, toVersion: string): BumpClassification {
  if (fromVersion === toVersion) return 'SAME';
  const fromParsed = semver.parse(fromVersion);
  const toParsed = semver.parse(toVersion);
  if (fromParsed && toParsed && semver.gt(fromParsed, toParsed)) {
    return 'DOWNGRADE';
  }
  const diff = semver.diff(fromVersion, toVersion);
  if (diff === 'major' || diff === 'premajor') return 'MAJOR';
  if (diff === 'minor' || diff === 'preminor') return 'MINOR';
  if (diff === 'patch' || diff === 'prepatch') return 'PATCH';
  return 'PRERELEASE';
}

/** Return true if version has major === 0 (SemVer 2.0.0 §4 pre-1.0 experimental). */
export function isZeroMajorVersion(version: string): boolean {
  const parsed = semver.parse(version);
  return Boolean(parsed && parsed.major === 0);
}

/** Return sorted stable + optional prerelease versions matching a declared npm range. */
export function resolveMaxSatisfyingVersion(
  versions: string[],
  range: string,
): string | null {
  return semver.maxSatisfying(versions, range) ?? null;
}
