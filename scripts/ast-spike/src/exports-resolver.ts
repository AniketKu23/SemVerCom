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
  source: 'exports_types' | 'exports_import' | 'exports_require' | 'legacy_types' | 'fallback_index';
}

function cleanRelPath(p: string): string {
  return p.replace(/^\.\//, '');
}

/** Pick highest-priority TypeScript declaration target from a conditional exports object. */
function pickTypesTargetFromCondition(node: unknown): {
  target: string | null;
  source: ResolvedEntrypoint['source'];
} {
  if (typeof node === 'string') {
    return { target: node, source: 'exports_import' };
  }
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return { target: null, source: 'exports_import' };
  }
  const obj = node as Record<string, unknown>;
  const priority: Array<[string, ResolvedEntrypoint['source']]> = [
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

function mapRuntimeToDeclarationIfNeeded(rawTarget: string): string | null {
  if (rawTarget.endsWith('.d.ts') || rawTarget.endsWith('.d.mts') || rawTarget.endsWith('.d.cts')) {
    return rawTarget;
  }
  if (rawTarget.endsWith('.mjs')) return rawTarget.replace(/\.mjs$/, '.d.mts');
  if (rawTarget.endsWith('.cjs')) return rawTarget.replace(/\.cjs$/, '.d.cts');
  if (rawTarget.endsWith('.js')) return rawTarget.replace(/\.js$/, '.d.ts');
  return null;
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

/** Parse package.json and resolve canonical TypeScript entrypoints + manifest metadata. */
export function resolvePackageSurfaceMeta(
  packageJsonRaw: string | null,
  files: Map<string, string>,
): { manifest: NormalizedManifest; entrypoints: ResolvedEntrypoint[] } {
  const pkg = packageJsonRaw ? (JSON.parse(packageJsonRaw) as Record<string, unknown>) : {};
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
        // Skip wildcard globs for explicit subpath map unless expanded later; record pattern in exportsMap
        const picked = pickTypesTargetFromCondition(cond);
        if (picked.target) {
          exportsMap[subpath] = cleanRelPath(picked.target);
          if (!subpath.includes('*')) {
            const found = findMatchingDts(picked.target, files);
            if (found && !seenSubpaths.has(subpath)) {
              entrypoints.push({ subpath, dtsPath: found, source: picked.source });
              seenSubpaths.add(subpath);
            }
          }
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

  // Fallback / root types field if "." wasn't resolved via exports
  if (!seenSubpaths.has('.') && typesField) {
    const found = findMatchingDts(typesField, files);
    if (found) {
      entrypoints.push({ subpath: '.', dtsPath: found, source: 'legacy_types' });
      seenSubpaths.add('.');
    }
  }

  // Final fallback to root index.d.ts
  if (!seenSubpaths.has('.')) {
    for (const candidate of ['index.d.ts', 'index.d.mts', 'index.d.cts', 'dist/index.d.ts']) {
      if (files.has(candidate)) {
        entrypoints.push({ subpath: '.', dtsPath: candidate, source: 'fallback_index' });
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
