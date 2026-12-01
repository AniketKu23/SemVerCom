import { classifyBumpType, isZeroMajorVersion, type BumpClassification } from '@semvercop/shared';
import ts from 'typescript';
import { compareEntrypointPair, type TypeCheckerWithInternal } from './compare.js';
import { resolvePackageSurfaceMeta, type NormalizedManifest, type ResolvedEntrypoint } from './exports.js';
import { extractEntrypointSymbols, type CanonicalSurface } from './extract.js';
import { createDualVersionProgram } from './host.js';
import { compareManifests } from './manifest.js';
import type { DiffFinding } from './types.js';

export interface PairAnalysisInput {
  pkgName: string;
  fromVersion: string;
  toVersion: string;
  fromFiles: Map<string, string>;
  toFiles: Map<string, string>;
  fromPackageJsonRaw: string | null;
  toPackageJsonRaw: string | null;
}

export interface PairAnalysisOutput {
  pkgName: string;
  fromVersion: string;
  toVersion: string;
  compilerVersion: string;
  bumpType: BumpClassification;
  isZeroMajor: boolean;
  isDefinitelyTyped: boolean;
  hasTypeBreak: boolean;
  hasManifestBreak: boolean;
  hasRuntimeShift: boolean;
  semverViolation: boolean;
  shortCircuitedByHash: boolean;
  fromManifest: NormalizedManifest;
  toManifest: NormalizedManifest;
  fromEntrypoints: ResolvedEntrypoint[];
  toEntrypoints: ResolvedEntrypoint[];
  fromSurfaces: CanonicalSurface[];
  toSurfaces: CanonicalSurface[];
  findings: DiffFinding[];
  counts: {
    breaking: number;
    runtimeShift: number;
    info: number;
    unverified: number;
  };
  durationMs: number;
  peakRssMb: number;
}

/** Run the full 6-stage deterministic TypeScript API & manifest comparison pipeline. */
export function analyzeVersionPair(input: PairAnalysisInput): PairAnalysisOutput {
  const start = performance.now();
  const { pkgName, fromVersion, toVersion, fromFiles, toFiles, fromPackageJsonRaw, toPackageJsonRaw } =
    input;

  const fromMeta = resolvePackageSurfaceMeta(fromPackageJsonRaw, fromFiles);
  const toMeta = resolvePackageSurfaceMeta(toPackageJsonRaw, toFiles);

  const { program, externalModules } = createDualVersionProgram(
    fromFiles,
    toFiles,
    fromMeta.entrypoints.map((e) => e.dtsPath),
    toMeta.entrypoints.map((e) => e.dtsPath),
  );
  const checker = program.getTypeChecker() as TypeCheckerWithInternal;

  const fromSurfaces: CanonicalSurface[] = [];
  const toSurfaces: CanonicalSurface[] = [];
  const fromSymByEp = new Map<string, Map<string, ts.Symbol>>();
  const toSymByEp = new Map<string, Map<string, ts.Symbol>>();
  const fromAmbByEp = new Map<string, Map<string, ts.Declaration>>();
  const toAmbByEp = new Map<string, Map<string, ts.Declaration>>();

  for (const ep of fromMeta.entrypoints) {
    const ext = extractEntrypointSymbols(
      program,
      checker,
      `/__v1__/${ep.dtsPath}`,
      ep,
      externalModules,
      '/__v1__/',
    );
    fromSurfaces.push(ext.surface);
    fromSymByEp.set(ep.subpath, ext.symbolMap);
    fromAmbByEp.set(ep.subpath, ext.ambientDeclMap);
  }

  for (const ep of toMeta.entrypoints) {
    const ext = extractEntrypointSymbols(
      program,
      checker,
      `/__v2__/${ep.dtsPath}`,
      ep,
      externalModules,
      '/__v2__/',
    );
    toSurfaces.push(ext.surface);
    toSymByEp.set(ep.subpath, ext.symbolMap);
    toAmbByEp.set(ep.subpath, ext.ambientDeclMap);
  }

  const bumpType = classifyBumpType(fromVersion, toVersion);
  const findings: DiffFinding[] = [...compareManifests(fromMeta.manifest, toMeta.manifest)];
  let shortCircuitedByHash = fromSurfaces.length > 0 && fromSurfaces.length === toSurfaces.length;

  for (const fromSurf of fromSurfaces) {
    const toSurf = toSurfaces.find((s) => s.entrypoint === fromSurf.entrypoint);
    if (!toSurf) continue;
    if (fromSurf.surfaceHash === toSurf.surfaceHash) continue;

    shortCircuitedByHash = false;
    findings.push(
      ...compareEntrypointPair({
        checker,
        fromSurface: fromSurf,
        toSurface: toSurf,
        oldMap: fromSymByEp.get(fromSurf.entrypoint)!,
        newMap: toSymByEp.get(toSurf.entrypoint)!,
        oldAmbientDecls: fromAmbByEp.get(fromSurf.entrypoint),
        newAmbientDecls: toAmbByEp.get(toSurf.entrypoint),
        bumpType,
      }),
    );
  }

  const isZeroMajor = isZeroMajorVersion(fromVersion);
  const isDefinitelyTyped = pkgName.startsWith('@types/');
  const hasTypeBreak = findings.some((f) => f.category === 'TYPE_BREAK');
  const hasManifestBreak = findings.some((f) => f.category === 'MANIFEST_BREAK');
  const hasRuntimeShift = findings.some((f) => f.category === 'RUNTIME_SHIFT');

  const semverViolation =
    (hasTypeBreak || hasManifestBreak) &&
    !isZeroMajor &&
    !isDefinitelyTyped &&
    (bumpType === 'MINOR' || bumpType === 'PATCH');

  const counts = {
    breaking: findings.filter((f) => f.category === 'TYPE_BREAK' || f.category === 'MANIFEST_BREAK')
      .length,
    runtimeShift: findings.filter((f) => f.category === 'RUNTIME_SHIFT').length,
    info: findings.filter((f) => f.category === 'PATCH_INFO').length,
    unverified: findings.filter((f) => f.category === 'UNVERIFIED').length,
  };

  return {
    pkgName,
    fromVersion,
    toVersion,
    compilerVersion: ts.version,
    bumpType,
    isZeroMajor,
    isDefinitelyTyped,
    hasTypeBreak,
    hasManifestBreak,
    hasRuntimeShift,
    semverViolation,
    shortCircuitedByHash,
    fromManifest: fromMeta.manifest,
    toManifest: toMeta.manifest,
    fromEntrypoints: fromMeta.entrypoints,
    toEntrypoints: toMeta.entrypoints,
    fromSurfaces,
    toSurfaces,
    findings,
    counts,
    durationMs: Math.round(performance.now() - start),
    peakRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
  };
}
