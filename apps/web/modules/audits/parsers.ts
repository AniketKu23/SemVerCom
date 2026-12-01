import { isNonRegistrySpecifier, isValidNpmPackageName } from '@semvercop/shared';
import { parse as parseYaml } from 'yaml';

export type ManifestFormat =
  | 'auto'
  | 'package.json'
  | 'package-lock.json'
  | 'pnpm-lock.yaml'
  | 'yarn.lock';

export interface ParsedDependencyEntry {
  packageName: string;
  declaredRange: string;
  currentVersion: string | null;
  section: 'dependencies' | 'devDependencies' | 'lockfile';
  skippedReason: 'SKIPPED_NON_REGISTRY' | null;
}

export interface ParsedManifestResult {
  detectedFormat: Exclude<ManifestFormat, 'auto'>;
  auditSource: 'PASTE_PACKAGE_JSON' | 'PASTE_LOCKFILE';
  dependencies: ParsedDependencyEntry[];
}

export class ManifestParseError extends Error {
  constructor(
    public readonly code: 'VALIDATION_ERROR' | 'UNSUPPORTED_LOCKFILE_VERSION',
    message: string,
  ) {
    super(message);
    this.name = 'ManifestParseError';
  }
}

function extractPkgNameFromNodeModulesPath(key: string): string | null {
  const idx = key.lastIndexOf('node_modules/');
  if (idx === -1) return null;
  const candidate = key.slice(idx + 'node_modules/'.length).trim();
  return isValidNpmPackageName(candidate) ? candidate : null;
}

function parseYarnClassicHeader(header: string): { pkgName: string; range: string } | null {
  // Examples: `"zod@^3.23.0":` or `"@tanstack/react-query@^5.50.0, @tanstack/react-query@~5.50.0":`
  const cleaned = header.replace(/^["']|["']?:?\s*$/g, '').split(',')[0]?.trim();
  if (!cleaned) return null;
  const lastAt = cleaned.lastIndexOf('@');
  if (lastAt <= 0) return null;
  const pkgName = cleaned.slice(0, lastAt);
  const range = cleaned.slice(lastAt + 1);
  if (!isValidNpmPackageName(pkgName)) return null;
  return { pkgName, range };
}

function addEntry(
  map: Map<string, ParsedDependencyEntry>,
  entry: ParsedDependencyEntry,
) {
  if (!isValidNpmPackageName(entry.packageName)) return;
  const existing = map.get(entry.packageName);
  if (!existing || (!existing.currentVersion && entry.currentVersion)) {
    map.set(entry.packageName, entry);
  }
}

function parsePackageJsonContent(obj: Record<string, unknown>): ParsedManifestResult {
  const deps = new Map<string, ParsedDependencyEntry>();
  for (const section of ['dependencies', 'devDependencies'] as const) {
    const rec = obj[section];
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    for (const [pkgName, rawSpec] of Object.entries(rec)) {
      if (typeof rawSpec !== 'string') continue;
      const skipped = isNonRegistrySpecifier(rawSpec) ? 'SKIPPED_NON_REGISTRY' : null;
      addEntry(deps, {
        packageName: pkgName,
        declaredRange: rawSpec.trim(),
        currentVersion: null,
        section,
        skippedReason: skipped,
      });
    }
  }
  if (deps.size === 0) {
    throw new ManifestParseError(
      'VALIDATION_ERROR',
      'No dependencies or devDependencies entries found in package.json.',
    );
  }
  return {
    detectedFormat: 'package.json',
    auditSource: 'PASTE_PACKAGE_JSON',
    dependencies: [...deps.values()],
  };
}

function parsePackageLockContent(obj: Record<string, unknown>): ParsedManifestResult {
  const lockVer = Number(obj.lockfileVersion ?? 0);
  if (lockVer !== 2 && lockVer !== 3) {
    throw new ManifestParseError(
      'UNSUPPORTED_LOCKFILE_VERSION',
      `Unsupported package-lock.json lockfileVersion: ${String(obj.lockfileVersion ?? 'unknown')}. Supported versions: 2 and 3.`,
    );
  }

  const packages = obj.packages as Record<string, Record<string, unknown>> | undefined;
  if (!packages || typeof packages !== 'object') {
    throw new ManifestParseError(
      'UNSUPPORTED_LOCKFILE_VERSION',
      'package-lock.json missing v2/v3 "packages" map.',
    );
  }

  const rootPkg = packages[''] ?? {};
  const rootRanges: Record<string, string> = {
    ...((rootPkg.dependencies as Record<string, string> | undefined) ?? {}),
    ...((rootPkg.devDependencies as Record<string, string> | undefined) ?? {}),
  };

  const deps = new Map<string, ParsedDependencyEntry>();

  // First honor root declared ranges linked to resolved node_modules/<pkg>
  for (const [pkgName, range] of Object.entries(rootRanges)) {
    if (typeof range !== 'string') continue;
    const nodeEntry = packages[`node_modules/${pkgName}`];
    const resolvedUrl = typeof nodeEntry?.resolved === 'string' ? nodeEntry.resolved : '';
    const linkFlag = nodeEntry?.link === true;
    const skipped =
      linkFlag || isNonRegistrySpecifier(range) || (resolvedUrl && isNonRegistrySpecifier(resolvedUrl) && !resolvedUrl.startsWith('https://registry.'))
        ? 'SKIPPED_NON_REGISTRY'
        : null;
    const currentVersion = typeof nodeEntry?.version === 'string' ? nodeEntry.version : null;

    addEntry(deps, {
      packageName: pkgName,
      declaredRange: range,
      currentVersion,
      section: 'lockfile',
      skippedReason: skipped,
    });
  }

  // Also index top-level packages entries if root dependencies weren't mirrored
  if (deps.size === 0) {
    for (const [key, meta] of Object.entries(packages)) {
      if (!key) continue;
      const pkgName = extractPkgNameFromNodeModulesPath(key);
      if (!pkgName || !meta || typeof meta !== 'object') continue;
      const version = typeof meta.version === 'string' ? meta.version : null;
      const isLink = meta.link === true;
      addEntry(deps, {
        packageName: pkgName,
        declaredRange: version ? `^${version}` : '*',
        currentVersion: version,
        section: 'lockfile',
        skippedReason: isLink ? 'SKIPPED_NON_REGISTRY' : null,
      });
    }
  }

  if (deps.size === 0) {
    throw new ManifestParseError('VALIDATION_ERROR', 'No dependencies found in package-lock.json.');
  }

  return {
    detectedFormat: 'package-lock.json',
    auditSource: 'PASTE_LOCKFILE',
    dependencies: [...deps.values()],
  };
}

function parsePnpmLockContent(rawText: string): ParsedManifestResult {
  let doc: Record<string, unknown>;
  try {
    doc = parseYaml(rawText) as Record<string, unknown>;
  } catch {
    throw new ManifestParseError('VALIDATION_ERROR', 'Malformed YAML in pnpm-lock.yaml.');
  }
  if (!doc || typeof doc !== 'object') {
    throw new ManifestParseError('VALIDATION_ERROR', 'Empty or invalid pnpm-lock.yaml.');
  }

  const verRaw = String(doc.lockfileVersion ?? '');
  if (!verRaw) {
    throw new ManifestParseError(
      'UNSUPPORTED_LOCKFILE_VERSION',
      'Missing lockfileVersion in pnpm-lock.yaml.',
    );
  }
  const majorLock = Number.parseFloat(verRaw);
  if (!Number.isFinite(majorLock) || majorLock < 5) {
    throw new ManifestParseError(
      'UNSUPPORTED_LOCKFILE_VERSION',
      `Unsupported pnpm lockfileVersion "${verRaw}". Supported: >=5.0.`,
    );
  }

  const deps = new Map<string, ParsedDependencyEntry>();

  const extractBlock = (block: unknown) => {
    if (!block || typeof block !== 'object') return;
    for (const [pkgName, val] of Object.entries(block as Record<string, unknown>)) {
      let specifier = '';
      let version: string | null = null;
      if (typeof val === 'string') {
        version = val.split('(')[0] ?? null;
        specifier = version ? `^${version}` : '*';
      } else if (val && typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        specifier = typeof obj.specifier === 'string' ? obj.specifier : '';
        if (typeof obj.version === 'string') {
          const rawVer = obj.version.split('(')[0] ?? obj.version;
          version = isNonRegistrySpecifier(rawVer) ? null : rawVer;
        }
      }
      const skipped =
        isNonRegistrySpecifier(specifier) ||
        (val && typeof val === 'object' && typeof (val as { version?: unknown }).version === 'string' &&
          isNonRegistrySpecifier(String((val as { version: unknown }).version)))
          ? 'SKIPPED_NON_REGISTRY'
          : null;

      addEntry(deps, {
        packageName: pkgName,
        declaredRange: specifier || (version ? `^${version}` : '*'),
        currentVersion: version,
        section: 'lockfile',
        skippedReason: skipped,
      });
    }
  };

  const importers = doc.importers as Record<string, Record<string, unknown>> | undefined;
  if (importers?.['.']) {
    extractBlock(importers['.'].dependencies);
    extractBlock(importers['.'].devDependencies);
  }
  extractBlock(doc.dependencies);
  extractBlock(doc.devDependencies);

  if (deps.size === 0 && doc.packages && typeof doc.packages === 'object') {
    for (const key of Object.keys(doc.packages as Record<string, unknown>)) {
      const clean = key.replace(/^\//, '').split('(')[0] ?? '';
      const lastAt = clean.lastIndexOf('@');
      if (lastAt <= 0) continue;
      const pkgName = clean.slice(0, lastAt);
      const version = clean.slice(lastAt + 1);
      addEntry(deps, {
        packageName: pkgName,
        declaredRange: `^${version}`,
        currentVersion: version,
        section: 'lockfile',
        skippedReason: null,
      });
    }
  }

  if (deps.size === 0) {
    throw new ManifestParseError('VALIDATION_ERROR', 'No dependencies parsed from pnpm-lock.yaml.');
  }

  return {
    detectedFormat: 'pnpm-lock.yaml',
    auditSource: 'PASTE_LOCKFILE',
    dependencies: [...deps.values()],
  };
}

function parseYarnLockContent(rawText: string): ParsedManifestResult {
  const deps = new Map<string, ParsedDependencyEntry>();

  // Handle Yarn Berry YAML (__metadata header) cleanly
  if (rawText.includes('__metadata:')) {
    try {
      const doc = parseYaml(rawText) as Record<string, unknown>;
      for (const [key, val] of Object.entries(doc)) {
        if (key === '__metadata' || !val || typeof val !== 'object') continue;
        const parsedHeader = parseYarnClassicHeader(key);
        if (!parsedHeader) continue;
        const obj = val as Record<string, unknown>;
        const version = typeof obj.version === 'string' ? obj.version : null;
        const resolution = typeof obj.resolution === 'string' ? obj.resolution : '';
        const skipped =
          isNonRegistrySpecifier(parsedHeader.range) || resolution.includes('workspace:')
            ? 'SKIPPED_NON_REGISTRY'
            : null;
        addEntry(deps, {
          packageName: parsedHeader.pkgName,
          declaredRange: parsedHeader.range,
          currentVersion: version,
          section: 'lockfile',
          skippedReason: skipped,
        });
      }
      if (deps.size > 0) {
        return {
          detectedFormat: 'yarn.lock',
          auditSource: 'PASTE_LOCKFILE',
          dependencies: [...deps.values()],
        };
      }
    } catch {
      // Fall through to Yarn Classic block parser
    }
  }

  // Classic Yarn v1 block parser
  const lines = rawText.split(/\r?\n/);
  let activeEntries: Array<{ pkgName: string; range: string }> = [];
  let activeVersion: string | null = null;
  let activeSkipped: 'SKIPPED_NON_REGISTRY' | null = null;

  const flush = () => {
    for (const item of activeEntries) {
      addEntry(deps, {
        packageName: item.pkgName,
        declaredRange: item.range,
        currentVersion: activeVersion,
        section: 'lockfile',
        skippedReason:
          activeSkipped || (isNonRegistrySpecifier(item.range) ? 'SKIPPED_NON_REGISTRY' : null),
      });
    }
    activeEntries = [];
    activeVersion = null;
    activeSkipped = null;
  };

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) {
      if (!line.trim() && activeEntries.length > 0) flush();
      continue;
    }

    if (!line.startsWith(' ') && !line.startsWith('\t') && line.trim().endsWith(':')) {
      if (activeEntries.length > 0) flush();
      const rawSpecs = line.trim().slice(0, -1).split(',');
      for (const spec of rawSpecs) {
        const parsed = parseYarnClassicHeader(spec.trim());
        if (parsed) activeEntries.push(parsed);
      }
      continue;
    }

    const trimmed = line.trim();
    const verMatch = /^version\s+["']?([^"'\s]+)["']?$/.exec(trimmed);
    if (verMatch?.[1]) {
      activeVersion = verMatch[1];
    }
    const resMatch = /^resolved\s+["']?([^"'\s]+)["']?$/.exec(trimmed);
    if (resMatch?.[1] && isNonRegistrySpecifier(resMatch[1]) && !resMatch[1].startsWith('https://registry.')) {
      activeSkipped = 'SKIPPED_NON_REGISTRY';
    }
  }
  if (activeEntries.length > 0) flush();

  if (deps.size === 0) {
    throw new ManifestParseError('VALIDATION_ERROR', 'No dependencies parsed from yarn.lock.');
  }

  return {
    detectedFormat: 'yarn.lock',
    auditSource: 'PASTE_LOCKFILE',
    dependencies: [...deps.values()],
  };
}

/** Auto-detect or explicitly parse `package.json`, `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock`. */
export function parseManifestOrLockfile(
  content: string,
  format: ManifestFormat = 'auto',
): ParsedManifestResult {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new ManifestParseError('VALIDATION_ERROR', 'Manifest or lockfile input is empty.');
  }

  if (format === 'pnpm-lock.yaml') return parsePnpmLockContent(trimmed);
  if (format === 'yarn.lock') return parseYarnLockContent(trimmed);

  if (format === 'package.json' || format === 'package-lock.json' || trimmed.startsWith('{')) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      if (format === 'auto') {
        throw new ManifestParseError('VALIDATION_ERROR', 'Malformed JSON input.');
      }
      throw new ManifestParseError('VALIDATION_ERROR', `Malformed JSON in ${format}.`);
    }
    if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
      throw new ManifestParseError('VALIDATION_ERROR', 'Expected a JSON object.');
    }
    const obj = parsedJson as Record<string, unknown>;
    if (
      format === 'package-lock.json' ||
      'lockfileVersion' in obj ||
      ('packages' in obj && !('dependencies' in obj || 'devDependencies' in obj))
    ) {
      return parsePackageLockContent(obj);
    }
    return parsePackageJsonContent(obj);
  }

  if (trimmed.includes('lockfileVersion:') || trimmed.includes('importers:')) {
    return parsePnpmLockContent(trimmed);
  }

  if (trimmed.includes('# yarn lockfile') || trimmed.includes('__metadata:') || /^\s*["']?[@a-z0-9]/i.test(trimmed)) {
    return parseYarnLockContent(trimmed);
  }

  throw new ManifestParseError(
    'VALIDATION_ERROR',
    'Unrecognized manifest/lockfile format. Supported: package.json, package-lock.json (v2/v3), pnpm-lock.yaml, yarn.lock.',
  );
}
