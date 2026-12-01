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

/** Detect workspace/git/url/file dependency specifiers skipped from npm registry resolution. */
export function isNonRegistrySpecifier(specifier: string): boolean {
  const trimmed = specifier.trim().toLowerCase();
  return (
    trimmed.startsWith('workspace:') ||
    trimmed.startsWith('git+') ||
    trimmed.startsWith('git:') ||
    trimmed.startsWith('github:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('link:') ||
    trimmed.startsWith('portal:') ||
    trimmed.startsWith('patch:')
  );
}

/** Return highest version matching a declared npm range (`^`, `~`, `^0.y.z`, `^0.0.z`). */
export function resolveMaxSatisfyingVersion(
  versions: string[],
  range: string,
): string | null {
  try {
    return semver.maxSatisfying(versions, range) ?? null;
  } catch {
    return null;
  }
}

/** Return lowest version matching a declared npm range. */
export function resolveMinSatisfyingVersion(
  versions: string[],
  range: string,
): string | null {
  try {
    return semver.minSatisfying(versions, range) ?? null;
  } catch {
    return null;
  }
}

/** Sort valid SemVer strings ascending. */
export function sortSemverAsc(versions: string[]): string[] {
  return [...versions]
    .filter((v) => semver.valid(v) !== null)
    .sort((a, b) => semver.compare(a, b));
}

/** Return true if a diff pair sits inside [currentVersion, maxInRangeVersion]. */
export function isDiffWithinRange(
  fromVersion: string,
  toVersion: string,
  currentVersion: string | null,
  maxInRangeVersion: string | null,
): boolean {
  if (semver.valid(fromVersion) === null || semver.valid(toVersion) === null) return false;
  if (currentVersion && semver.valid(currentVersion) && semver.lt(fromVersion, currentVersion)) {
    return false;
  }
  if (
    maxInRangeVersion &&
    semver.valid(maxInRangeVersion) &&
    semver.gt(toVersion, maxInRangeVersion)
  ) {
    return false;
  }
  return true;
}

/** Return true if latestVersion is a higher SemVer major than currentVersion. */
export function hasHigherMajorVersion(
  currentVersion: string | null,
  latestVersion: string | null,
): boolean {
  if (!currentVersion || !latestVersion) return false;
  if (semver.valid(currentVersion) === null || semver.valid(latestVersion) === null) return false;
  return semver.major(latestVersion) > semver.major(currentVersion);
}

/** Choose the highest safe pin version along a range before any known breaking transition. */
export function recommendSafePinVersion(
  orderedVersionsAsc: string[],
  currentVersion: string | null,
  maxInRangeVersion: string | null,
  unsafeTargetVersions: Set<string>,
): string | null {
  if (!currentVersion || !maxInRangeVersion) return currentVersion;
  if (semver.valid(currentVersion) === null || semver.valid(maxInRangeVersion) === null) {
    return currentVersion;
  }
  if (semver.eq(currentVersion, maxInRangeVersion)) {
    return unsafeTargetVersions.has(maxInRangeVersion) ? currentVersion : maxInRangeVersion;
  }

  let safeCandidate = currentVersion;
  for (const v of orderedVersionsAsc) {
    if (semver.lte(v, currentVersion)) continue;
    if (semver.gt(v, maxInRangeVersion)) break;
    if (unsafeTargetVersions.has(v)) {
      break;
    }
    safeCandidate = v;
  }
  return safeCandidate;
}
