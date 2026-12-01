export type EntrypointResolutionSource =
  | 'exports_types'
  | 'exports_import'
  | 'exports_require'
  | 'legacy_types'
  | 'types_versions';

export interface NormalizedManifest {
  name: string;
  version: string;
  enginesNode: string | null;
  peerDependencies: Record<string, string>;
  typesField: string | null;
  exportsMap: Record<string, string>;
}

export interface ResolvedEntrypoint {
  subpath: string;
  dtsPath: string;
  source: EntrypointResolutionSource;
}

function cleanRelPath(p: string): string {
  return p.replace(/^\.\//, '');
}

function mapRuntimeToDeclarationIfNeeded(rawTarget: string): string | null {
  if (rawTarget.endsWith('.d.ts') || rawTarget.endsWith('.d.mts') || rawTarget.endsWith('.d.cts')) {
    return rawTarget;
  }
  if (rawTarget.endsWith('.mjs')) return rawTarget.replace(/\.mjs$/, '.d.mts');
  if (rawTarget.endsWith('.cjs')) return rawTarget.replace(/\.cjs$/, '.d.cts');
  if (rawTarget.endsWith('.js')) return rawTarget.replace(/\.js$/, '.d.ts');
  return null;
}

function pickTypesTargetFromCondition(node: unknown): {
  target: string | null;
  source: EntrypointResolutionSource;
} {
  if (typeof node === 'string') {
    return { target: mapRuntimeToDeclarationIfNeeded(node), source: 'exports_import' };
  }
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return { target: null, source: 'exports_import' };
  }
  const obj = node as Record<string, unknown>;
  const priority: Array<[string, EntrypointResolutionSource]> = [
    ['types', 'exports_types'],
    ['import', 'exports_import'],
    ['node', 'exports_import'],
    ['require', 'exports_require'],
    ['default', 'exports_import'],
  ];

  for (const [key, src] of priority) {
    if (key in obj) {
      const val = obj[key];
      if (typeof val === 'string') {
        const mapped = mapRuntimeToDeclarationIfNeeded(val);
        if (mapped) return { target: mapped, source: key === 'types' ? 'exports_types' : src };
      } else if (val && typeof val === 'object') {
        const nested = pickTypesTargetFromCondition(val);
        if (nested.target) return nested;
      }
    }
  }
  return { target: null, source: 'exports_import' };
}

function findMatchingDts(candidate: string, files: Map<string, string>): string | null {
  const clean = cleanRelPath(candidate);
  if (files.has(clean)) return clean;
  const variants = [
    clean.replace(/\.js$/, '.d.ts'),
    clean.replace(/\.mjs$/, '.d.mts'),
    clean.replace(/\.cjs$/, '.d.cts'),
    `${clean}.d.ts`,
    `${clean}/index.d.ts`,
  ];
  for (const v of variants) {
    if (files.has(v)) return v;
  }
  return null;
}

function resolveWildcardExports(
  subpathPattern: string,
  targetPattern: string,
  source: EntrypointResolutionSource,
  files: Map<string, string>,
  seenSubpaths: Set<string>,
  entrypoints: ResolvedEntrypoint[],
  exportsMap: Record<string, string>,
): void {
  const starIdx = targetPattern.indexOf('*');
  if (starIdx === -1) return;
  const prefix = cleanRelPath(targetPattern.slice(0, starIdx));
  const suffix = targetPattern.slice(starIdx + 1);
  const subPrefix = subpathPattern.slice(0, subpathPattern.indexOf('*'));

  let added = 0;
  for (const filePath of [...files.keys()].sort()) {
    if (added >= 20) break; // Bound wildcard expansion to avoid locale bloat
    if (filePath.startsWith(prefix) && filePath.endsWith(suffix)) {
      const stem = filePath.slice(prefix.length, filePath.length - suffix.length);
      if (!stem || stem.includes('/')) continue;
      const expandedSubpath = `${subPrefix}${stem}`;
      if (!seenSubpaths.has(expandedSubpath)) {
        seenSubpaths.add(expandedSubpath);
        exportsMap[expandedSubpath] = filePath;
        entrypoints.push({ subpath: expandedSubpath, dtsPath: filePath, source });
        added += 1;
      }
    }
  }
}

/** Parse package.json and resolve canonical TypeScript entrypoints and normalized manifest metadata. */
export function resolvePackageSurfaceMeta(
  packageJsonRaw: string | null,
  files: Map<string, string>,
): { manifest: NormalizedManifest; entrypoints: ResolvedEntrypoint[] } {
  let pkg: Record<string, unknown> = {};
  if (packageJsonRaw) {
    try {
      pkg = JSON.parse(packageJsonRaw) as Record<string, unknown>;
    } catch {
      pkg = {};
    }
  }

  const name = typeof pkg.name === 'string' ? pkg.name : 'unknown';
  const version = typeof pkg.version === 'string' ? pkg.version : '0.0.0';
  const engines = (pkg.engines && typeof pkg.engines === 'object' ? pkg.engines : {}) as Record<
    string,
    unknown
  >;
  const enginesNode = typeof engines.node === 'string' ? engines.node : null;

  const peerDependencies: Record<string, string> = {};
  if (pkg.peerDependencies && typeof pkg.peerDependencies === 'object') {
    for (const [k, v] of Object.entries(pkg.peerDependencies as Record<string, unknown>)) {
      if (typeof v === 'string') peerDependencies[k] = v;
    }
  }

  const typesField =
    typeof pkg.types === 'string'
      ? pkg.types
      : typeof pkg.typings === 'string'
        ? pkg.typings
        : null;

  const exportsMap: Record<string, string> = {};
  const entrypoints: ResolvedEntrypoint[] = [];
  const seenSubpaths = new Set<string>();

  if (pkg.exports && typeof pkg.exports === 'object' && !Array.isArray(pkg.exports)) {
    const expObj = pkg.exports as Record<string, unknown>;
    const hasSubpathKeys = Object.keys(expObj).some((k) => k.startsWith('.'));

    if (!hasSubpathKeys) {
      const picked = pickTypesTargetFromCondition(expObj);
      if (picked.target) {
        exportsMap['.'] = cleanRelPath(picked.target);
        const found = findMatchingDts(picked.target, files);
        if (found) {
          entrypoints.push({ subpath: '.', dtsPath: found, source: picked.source });
          seenSubpaths.add('.');
        }
      }
    } else {
      for (const [subpath, cond] of Object.entries(expObj)) {
        if (subpath.includes('package.json')) continue;
        const picked = pickTypesTargetFromCondition(cond);
        if (!picked.target) continue;

        if (subpath.includes('*') && picked.target.includes('*')) {
          exportsMap[subpath] = cleanRelPath(picked.target);
          resolveWildcardExports(
            subpath,
            picked.target,
            picked.source,
            files,
            seenSubpaths,
            entrypoints,
            exportsMap,
          );
          continue;
        }

        exportsMap[subpath] = cleanRelPath(picked.target);
        const found = findMatchingDts(picked.target, files);
        if (found && !seenSubpaths.has(subpath)) {
          entrypoints.push({ subpath, dtsPath: found, source: picked.source });
          seenSubpaths.add(subpath);
        }
      }
    }
  } else if (typeof pkg.exports === 'string') {
    const mapped = mapRuntimeToDeclarationIfNeeded(pkg.exports);
    if (mapped) {
      exportsMap['.'] = cleanRelPath(mapped);
      const found = findMatchingDts(mapped, files);
      if (found) {
        entrypoints.push({ subpath: '.', dtsPath: found, source: 'exports_import' });
        seenSubpaths.add('.');
      }
    }
  }

  // typesVersions support when exports is absent
  if (!seenSubpaths.has('.') && pkg.typesVersions && typeof pkg.typesVersions === 'object') {
    const tvMap = pkg.typesVersions as Record<string, Record<string, string[]>>;
    const firstKey = Object.keys(tvMap)[0];
    const mappings = firstKey ? tvMap[firstKey] : undefined;
    const starTarget = mappings?.['*']?.[0];
    if (starTarget) {
      const candidate = starTarget.replace('*', 'index');
      const found = findMatchingDts(candidate, files);
      if (found) {
        entrypoints.push({ subpath: '.', dtsPath: found, source: 'types_versions' });
        seenSubpaths.add('.');
      }
    }
  }

  // Legacy types / typings fallback
  if (!seenSubpaths.has('.') && typesField) {
    const found = findMatchingDts(typesField, files);
    if (found) {
      entrypoints.push({ subpath: '.', dtsPath: found, source: 'legacy_types' });
      seenSubpaths.add('.');
    }
  }

  // Final index.d.ts fallback
  if (!seenSubpaths.has('.')) {
    for (const candidate of ['index.d.ts', 'index.d.mts', 'index.d.cts', 'dist/index.d.ts']) {
      if (files.has(candidate)) {
        entrypoints.push({ subpath: '.', dtsPath: candidate, source: 'legacy_types' });
        seenSubpaths.add('.');
        break;
      }
    }
  }

  return {
    manifest: {
      name,
      version,
      enginesNode,
      peerDependencies,
      typesField,
      exportsMap,
    },
    entrypoints,
  };
}
