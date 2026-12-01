import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import semver from 'semver';
import ts from 'typescript';
import type { NormalizedManifest, ResolvedEntrypoint } from './exports-resolver.js';

const require = createRequire(import.meta.url);
const TS_LIB_DIR = path.dirname(require.resolve('typescript')).replace(/\\/g, '/');

function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}

type TypeCheckerWithInternal = ts.TypeChecker & {
  isTypeAssignableTo?(source: ts.Type, target: ts.Type): boolean;
};

export interface ExtractedSymbolSummary {
  name: string;
  kind: 'function' | 'class' | 'interface' | 'type' | 'enum' | 'variable' | 'namespace' | 'other';
  deprecated: boolean;
  signatures: string[];
  typeText: string;
}

export interface CanonicalSurface {
  entrypoint: string;
  dtsPath: string;
  symbolCount: number;
  symbols: ExtractedSymbolSummary[];
  externalImports: string[];
  surfaceHash: string;
  uncompressedBytes: number;
  compressedBytes: number;
}

export interface DiffFinding {
  entrypoint: string;
  symbolName: string;
  ruleCode:
    | 'REMOVED_EXPORT'
    | 'REMOVED_SUBPATH_EXPORT'
    | 'PARAM_REQUIRED'
    | 'PARAM_TYPE_NARROWED'
    | 'RETURN_TYPE_WIDENED'
    | 'OVERLOAD_REMOVED'
    | 'NEW_REQUIRED_INPUT_PROP'
    | 'TYPE_INCOMPATIBLE'
    | 'ENGINES_NODE_BUMP'
    | 'PEER_DEP_MAJOR_BUMP'
    | 'ADDED_EXPORT_IN_PATCH'
    | 'UNVERIFIED_COMPLEX_GENERIC';
  category: 'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'PATCH_INFO' | 'UNVERIFIED';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  confidence: 'HIGH' | 'MEDIUM' | 'HEURISTIC';
  beforeSignature?: string;
  afterSignature?: string;
  explanation: string;
}

export interface PairAnalysisOutput {
  pkgName: string;
  fromVersion: string;
  toVersion: string;
  bumpType: 'MAJOR' | 'MINOR' | 'PATCH' | 'PRERELEASE';
  isZeroMajor: boolean;
  isDefinitelyTyped: boolean;
  semverViolation: boolean;
  shortCircuitedByHash: boolean;
  fromSurfaces: CanonicalSurface[];
  toSurfaces: CanonicalSurface[];
  findings: DiffFinding[];
  durationMs: number;
  peakRssMb: number;
}

function resolveVirtualImport(
  specifier: string,
  containingFile: string,
  files: Map<string, string>,
  prefix: string,
): string | null {
  if (!specifier.startsWith('.')) return null;
  const relContaining = containingFile.slice(prefix.length);
  const baseDir = path.posix.dirname(relContaining);
  const rawJoined = path.posix.normalize(path.posix.join(baseDir, specifier));

  const candidates = [
    rawJoined,
    rawJoined.replace(/\.js$/, '.d.ts'),
    rawJoined.replace(/\.mjs$/, '.d.mts'),
    rawJoined.replace(/\.cjs$/, '.d.cts'),
    `${rawJoined}.d.ts`,
    `${rawJoined}.d.mts`,
    `${rawJoined}.d.cts`,
    `${rawJoined}/index.d.ts`,
    `${rawJoined}/index.d.mts`,
  ];

  for (const c of candidates) {
    if (files.has(c)) {
      return `${prefix}${c}`;
    }
  }
  return null;
}

/** Collect external imported specifiers + identifiers so stub modules preserve nominal type identity. */
function collectExternalBindings(files: Map<string, string>): Map<string, Set<string>> {
  const bindings = new Map<string, Set<string>>();
  for (const [fileName, content] of files.entries()) {
    const sf = ts.createSourceFile(fileName, content, ts.ScriptTarget.Latest, false);
    for (const stmt of sf.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const mod = stmt.moduleSpecifier.text;
        if (mod.startsWith('.')) continue;
        let names = bindings.get(mod);
        if (!names) {
          names = new Set<string>();
          bindings.set(mod, names);
        }
        const clause = stmt.importClause;
        if (clause?.name) names.add('default');
        if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) {
            names.add((el.propertyName ?? el.name).text);
          }
        }
      }
    }
  }
  return bindings;
}

function buildExternalStubContent(modName: string, idents: Set<string>): string {
  const safeMod = modName.replace(/[^a-zA-Z0-9_]/g, '_');
  const lines: string[] = [
    `// Synthetic external module stub for ${modName}`,
    `export type __SemVerCopExt_${safeMod} = { readonly __mod: ${JSON.stringify(modName)} };`,
  ];
  for (const id of idents) {
    if (id === 'default') {
      lines.push(
        `declare const __default_${safeMod}: Record<string, any>;`,
        `export default __default_${safeMod};`,
      );
    } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(id)) {
      lines.push(
        `export interface ${id}<T0 = unknown, T1 = unknown, T2 = unknown, T3 = unknown> { readonly __ext?: ${JSON.stringify(`${modName}::${id}`)}; readonly __t?: [T0, T1, T2, T3]; [key: string]: any; }`,
        `export declare const ${id}: any;`,
      );
    }
  }
  return lines.join('\n');
}

const globalLibSourceCache = new Map<string, ts.SourceFile>();

function createDualProgram(
  v1Files: Map<string, string>,
  v2Files: Map<string, string>,
  v1Roots: string[],
  v2Roots: string[],
): { program: ts.Program; externalModules: string[] } {
  const virtualFs = new Map<string, string>();
  const sourceFileCache = new Map<string, ts.SourceFile>();
  const extBindings = new Map<string, Set<string>>();

  for (const [p, content] of v1Files.entries()) {
    virtualFs.set(`/__v1__/${p}`, content);
  }
  for (const [p, content] of v2Files.entries()) {
    virtualFs.set(`/__v2__/${p}`, content);
  }

  for (const map of [collectExternalBindings(v1Files), collectExternalBindings(v2Files)]) {
    for (const [mod, idents] of map.entries()) {
      let target = extBindings.get(mod);
      if (!target) {
        target = new Set<string>();
        extBindings.set(mod, target);
      }
      for (const id of idents) target.add(id);
    }
  }

  const extVirtualFiles = new Map<string, string>();
  for (const [mod, idents] of extBindings.entries()) {
    const stubPath = `/__ext__/${encodeURIComponent(mod)}.d.ts`;
    const stubText = buildExternalStubContent(mod, idents);
    extVirtualFiles.set(mod, stubPath);
    virtualFs.set(stubPath, stubText);
  }

  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    skipLibCheck: true,
    noEmit: true,
    strict: true,
  };

  const host: ts.CompilerHost = {
    getSourceFile(fileName, languageVersion) {
      const norm = toPosix(fileName);
      const cachedVirtual = sourceFileCache.get(norm);
      if (cachedVirtual) return cachedVirtual;
      const vContent = virtualFs.get(norm);
      if (vContent !== undefined) {
        const sf = ts.createSourceFile(norm, vContent, languageVersion);
        sourceFileCache.set(norm, sf);
        return sf;
      }
      if (norm.startsWith(TS_LIB_DIR)) {
        const libKey = `${norm}:${languageVersion}`;
        let libSf = globalLibSourceCache.get(libKey);
        if (!libSf) {
          const text = ts.sys.readFile(norm);
          if (text) {
            libSf = ts.createSourceFile(norm, text, languageVersion);
            globalLibSourceCache.set(libKey, libSf);
          }
        }
        return libSf;
      }
      return undefined;
    },
    getDefaultLibFileName: (opts) => `${TS_LIB_DIR}/${ts.getDefaultLibFileName(opts)}`,
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getCanonicalFileName: (f) => toPosix(f),
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists(fileName) {
      const norm = toPosix(fileName);
      return virtualFs.has(norm) || (norm.startsWith(TS_LIB_DIR) && ts.sys.fileExists(norm));
    },
    readFile(fileName) {
      const norm = toPosix(fileName);
      return virtualFs.get(norm) ?? (norm.startsWith(TS_LIB_DIR) ? ts.sys.readFile(norm) : undefined);
    },
    resolveModuleNameLiterals(moduleLiterals, containingFile) {
      return moduleLiterals.map((lit) => {
        const spec = lit.text;
        if (containingFile.startsWith('/__v1__/')) {
          const local = resolveVirtualImport(spec, containingFile, v1Files, '/__v1__/');
          if (local) return { resolvedModule: { resolvedFileName: local, extension: ts.Extension.Dts } };
        } else if (containingFile.startsWith('/__v2__/')) {
          const local = resolveVirtualImport(spec, containingFile, v2Files, '/__v2__/');
          if (local) return { resolvedModule: { resolvedFileName: local, extension: ts.Extension.Dts } };
        }
        const ext = extVirtualFiles.get(spec);
        if (ext) {
          return {
            resolvedModule: { resolvedFileName: ext, extension: ts.Extension.Dts, isExternalLibraryImport: true },
          };
        }
        return { resolvedModule: undefined };
      });
    },
  };

  const roots = [
    ...v1Roots.map((r) => `/__v1__/${r}`),
    ...v2Roots.map((r) => `/__v2__/${r}`),
  ];

  const program = ts.createProgram(roots, options, host);
  return { program, externalModules: [...extBindings.keys()].sort() };
}

function hasJsDocTag(sym: ts.Symbol, tagName: string): boolean {
  return sym.getJsDocTags().some((t) => t.name === tagName);
}

function classifySymbolKind(sym: ts.Symbol, type: ts.Type): ExtractedSymbolSummary['kind'] {
  const flags = sym.flags;
  if (flags & ts.SymbolFlags.Function) return 'function';
  if (flags & ts.SymbolFlags.Class) return 'class';
  if (flags & ts.SymbolFlags.Interface) return 'interface';
  if (flags & ts.SymbolFlags.TypeAlias) return 'type';
  if (flags & ts.SymbolFlags.Enum) return 'enum';
  if (flags & (ts.SymbolFlags.NamespaceModule | ts.SymbolFlags.ValueModule)) return 'namespace';
  if (type.getCallSignatures().length > 0) return 'function';
  if (flags & (ts.SymbolFlags.Variable | ts.SymbolFlags.Property)) return 'variable';
  return 'other';
}

function resolveAliasedSymbol(checker: ts.TypeChecker, sym: ts.Symbol): ts.Symbol {
  if (sym.flags & ts.SymbolFlags.Alias) {
    try {
      return checker.getAliasedSymbol(sym);
    } catch {
      return sym;
    }
  }
  return sym;
}

function extractEntrypointSymbols(
  program: ts.Program,
  checker: ts.TypeChecker,
  virtualFilePath: string,
  entrypoint: ResolvedEntrypoint,
  externalImports: string[],
): { surface: CanonicalSurface; symbolMap: Map<string, ts.Symbol> } {
  const sf = program.getSourceFile(virtualFilePath);
  const symbolMap = new Map<string, ts.Symbol>();
  const summaries: ExtractedSymbolSummary[] = [];

  if (sf) {
    const modSym = checker.getSymbolAtLocation(sf);
    if (modSym) {
      const exportsList = checker.getExportsOfModule(modSym);
      for (const rawSym of exportsList) {
        const sym = resolveAliasedSymbol(checker, rawSym);
        if (hasJsDocTag(rawSym, 'internal') || hasJsDocTag(sym, 'internal')) continue;

        const name = rawSym.getName();
        symbolMap.set(name, sym);

        const decl = sym.valueDeclaration ?? sym.declarations?.[0];
        const type = decl
          ? checker.getTypeOfSymbolAtLocation(sym, decl)
          : checker.getDeclaredTypeOfSymbol(sym);
        const callSigs = type.getCallSignatures().slice(0, 16);
        const sigStrings = callSigs.map((s) =>
          checker.signatureToString(s, undefined, ts.TypeFormatFlags.None).slice(0, 500),
        );
        const typeText = checker.typeToString(type, undefined, ts.TypeFormatFlags.None).slice(0, 500);

        summaries.push({
          name,
          kind: classifySymbolKind(sym, type),
          deprecated: hasJsDocTag(rawSym, 'deprecated') || hasJsDocTag(sym, 'deprecated'),
          signatures: sigStrings,
          typeText,
        });
      }
    }
  }

  summaries.sort((a, b) => a.name.localeCompare(b.name));
  const canonicalJson = JSON.stringify({ entrypoint: entrypoint.subpath, symbols: summaries });
  const uncompressedBytes = Buffer.byteLength(canonicalJson, 'utf8');
  const compressedBytes = zlib.gzipSync(canonicalJson).byteLength;
  const surfaceHash = crypto.createHash('sha256').update(canonicalJson).digest('hex');

  return {
    surface: {
      entrypoint: entrypoint.subpath,
      dtsPath: entrypoint.dtsPath,
      symbolCount: summaries.length,
      symbols: summaries,
      externalImports,
      surfaceHash,
      uncompressedBytes,
      compressedBytes,
    },
    symbolMap,
  };
}

function safeIsAssignable(
  checker: TypeCheckerWithInternal,
  source: ts.Type,
  target: ts.Type,
): boolean | 'UNVERIFIED' {
  if (!checker.isTypeAssignableTo) return 'UNVERIFIED';
  try {
    return checker.isTypeAssignableTo(source, target);
  } catch {
    return 'UNVERIFIED';
  }
}

function isCallCompatible(
  checker: TypeCheckerWithInternal,
  oldSig: ts.Signature,
  newSig: ts.Signature,
): { compatible: boolean | 'UNVERIFIED'; reason?: DiffFinding['ruleCode']; detail?: string } {
  const oldParams = oldSig.getParameters();
  const newParams = newSig.getParameters();

  // Check if a previously optional or absent parameter became required in newSig
  for (let i = 0; i < newParams.length; i++) {
    const newParam = newParams[i];
    const isNewRequired = !checker.isOptionalParameter?.(newParam.valueDeclaration as ts.ParameterDeclaration) &&
      !(newParam.flags & ts.SymbolFlags.Optional) &&
      !(newParam.valueDeclaration && ts.isParameter(newParam.valueDeclaration) && Boolean(newParam.valueDeclaration.dotDotDotToken));

    const oldParam = oldParams[i];
    if (!oldParam && isNewRequired) {
      return {
        compatible: false,
        reason: 'PARAM_REQUIRED',
        detail: `New required parameter "${newParam.getName()}" added at position ${i + 1}`,
      };
    }
    if (oldParam) {
      const isOldOptional = Boolean(oldParam.flags & ts.SymbolFlags.Optional);
      if (isOldOptional && isNewRequired) {
        return {
          compatible: false,
          reason: 'PARAM_REQUIRED',
          detail: `Parameter "${newParam.getName()}" changed from optional to required`,
        };
      }
      // Contravariance: old parameter type must be assignable to new parameter type
      const oldPType = checker.getTypeOfSymbol(oldParam);
      const newPType = checker.getTypeOfSymbol(newParam);
      const res = safeIsAssignable(checker, oldPType, newPType);
      if (res === 'UNVERIFIED') return { compatible: 'UNVERIFIED' };
      if (!res) {
        return {
          compatible: false,
          reason: 'PARAM_TYPE_NARROWED',
          detail: `Parameter "${newParam.getName()}" narrowed from "${checker.typeToString(oldPType)}" to "${checker.typeToString(newPType)}"`,
        };
      }
    }
  }

  // Covariance: new return type must be assignable to old return type
  const oldRet = oldSig.getReturnType();
  const newRet = newSig.getReturnType();
  const retRes = safeIsAssignable(checker, newRet, oldRet);
  if (retRes === 'UNVERIFIED') return { compatible: 'UNVERIFIED' };
  if (!retRes) {
    return {
      compatible: false,
      reason: 'RETURN_TYPE_WIDENED',
      detail: `Return type widened from "${checker.typeToString(oldRet)}" to "${checker.typeToString(newRet)}"`,
    };
  }

  return { compatible: true };
}

function compareManifests(
  fromManifest: NormalizedManifest,
  toManifest: NormalizedManifest,
): DiffFinding[] {
  const findings: DiffFinding[] = [];

  for (const subpath of Object.keys(fromManifest.exportsMap)) {
    if (!(subpath in toManifest.exportsMap) && Object.keys(toManifest.exportsMap).length > 0) {
      findings.push({
        entrypoint: subpath,
        symbolName: `exports["${subpath}"]`,
        ruleCode: 'REMOVED_SUBPATH_EXPORT',
        category: 'MANIFEST_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        beforeSignature: fromManifest.exportsMap[subpath],
        afterSignature: undefined,
        explanation: `Subpath export "${subpath}" was removed from package.json exports map.`,
      });
    }
  }

  if (fromManifest.enginesNode && toManifest.enginesNode && fromManifest.enginesNode !== toManifest.enginesNode) {
    const oldMin = semver.minVersion(fromManifest.enginesNode);
    const newMin = semver.minVersion(toManifest.enginesNode);
    if (oldMin && newMin && semver.gt(newMin, oldMin)) {
      findings.push({
        entrypoint: 'package.json',
        symbolName: 'engines.node',
        ruleCode: 'ENGINES_NODE_BUMP',
        category: 'RUNTIME_SHIFT',
        severity: 'MEDIUM',
        confidence: 'HIGH',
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
          ruleCode: 'PEER_DEP_MAJOR_BUMP',
          category: 'RUNTIME_SHIFT',
          severity: 'MEDIUM',
          confidence: 'HIGH',
          beforeSignature: oldRange,
          afterSignature: newRange,
          explanation: `Peer dependency "${peer}" major floor raised from "${oldRange}" to "${newRange}".`,
        });
      }
    }
  }

  return findings;
}

export function analyzeVersionPair(params: {
  pkgName: string;
  fromVersion: string;
  toVersion: string;
  fromFiles: Map<string, string>;
  toFiles: Map<string, string>;
  fromMeta: { manifest: NormalizedManifest; entrypoints: ResolvedEntrypoint[] };
  toMeta: { manifest: NormalizedManifest; entrypoints: ResolvedEntrypoint[] };
}): PairAnalysisOutput {
  const start = performance.now();
  const { pkgName, fromVersion, toVersion, fromFiles, toFiles, fromMeta, toMeta } = params;

  const { program, externalModules } = createDualProgram(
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

  for (const ep of fromMeta.entrypoints) {
    const ext = extractEntrypointSymbols(program, checker, `/__v1__/${ep.dtsPath}`, ep, externalModules);
    fromSurfaces.push(ext.surface);
    fromSymByEp.set(ep.subpath, ext.symbolMap);
  }
  for (const ep of toMeta.entrypoints) {
    const ext = extractEntrypointSymbols(program, checker, `/__v2__/${ep.dtsPath}`, ep, externalModules);
    toSurfaces.push(ext.surface);
    toSymByEp.set(ep.subpath, ext.symbolMap);
  }

  const diffType = semver.diff(fromVersion, toVersion);
  const bumpType: PairAnalysisOutput['bumpType'] =
    diffType === 'major' || diffType === 'premajor'
      ? 'MAJOR'
      : diffType === 'minor' || diffType === 'preminor'
        ? 'MINOR'
        : diffType === 'patch' || diffType === 'prepatch'
          ? 'PATCH'
          : 'PRERELEASE';

  const findings: DiffFinding[] = [...compareManifests(fromMeta.manifest, toMeta.manifest)];
  let shortCircuitedByHash = fromSurfaces.length > 0 && fromSurfaces.length === toSurfaces.length;

  for (const fromSurf of fromSurfaces) {
    const toSurf = toSurfaces.find((s) => s.entrypoint === fromSurf.entrypoint);
    if (!toSurf) continue;

    if (fromSurf.surfaceHash === toSurf.surfaceHash) continue;
    shortCircuitedByHash = false;

    const oldMap = fromSymByEp.get(fromSurf.entrypoint)!;
    const newMap = toSymByEp.get(toSurf.entrypoint)!;

    for (const [name, oldSym] of oldMap.entries()) {
      const newSym = newMap.get(name);
      if (!newSym) {
        findings.push({
          entrypoint: fromSurf.entrypoint,
          symbolName: name,
          ruleCode: 'REMOVED_EXPORT',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'HIGH',
          beforeSignature: fromSurf.symbols.find((s) => s.name === name)?.typeText,
          explanation: `Exported symbol "${name}" was removed or renamed from "${fromSurf.entrypoint}".`,
        });
        continue;
      }

      const oldSummary = fromSurf.symbols.find((s) => s.name === name);
      const newSummary = toSurf.symbols.find((s) => s.name === name);

      // Fast skip: if canonical signature strings & typeText match identically, no need to invoke TypeChecker
      if (
        oldSummary &&
        newSummary &&
        oldSummary.typeText === newSummary.typeText &&
        oldSummary.signatures.length === newSummary.signatures.length &&
        oldSummary.signatures.every((s, idx) => s === newSummary.signatures[idx])
      ) {
        continue;
      }

      // Skip deep structural comparison on whole namespace re-exports (checked via subpath/member symbols)
      if (oldSym.flags & (ts.SymbolFlags.NamespaceModule | ts.SymbolFlags.ValueModule)) {
        continue;
      }

      const oldDecl = oldSym.valueDeclaration ?? oldSym.declarations?.[0];
      const newDecl = newSym.valueDeclaration ?? newSym.declarations?.[0];
      const oldType = oldDecl
        ? checker.getTypeOfSymbolAtLocation(oldSym, oldDecl)
        : checker.getDeclaredTypeOfSymbol(oldSym);
      const newType = newDecl
        ? checker.getTypeOfSymbolAtLocation(newSym, newDecl)
        : checker.getDeclaredTypeOfSymbol(newSym);

      const oldSigs = oldType.getCallSignatures().slice(0, 16);
      const newSigs = newType.getCallSignatures().slice(0, 16);

      if (oldSigs.length > 0) {
        if (newSigs.length === 0) {
          findings.push({
            entrypoint: fromSurf.entrypoint,
            symbolName: name,
            ruleCode: 'TYPE_INCOMPATIBLE',
            category: 'TYPE_BREAK',
            severity: 'HIGH',
            confidence: 'HIGH',
            beforeSignature: checker.typeToString(oldType).slice(0, 200),
            afterSignature: checker.typeToString(newType).slice(0, 200),
            explanation: `"${name}" is no longer callable.`,
          });
          continue;
        }
        const newSigTexts = new Set(
          newSigs.map((s) => checker.signatureToString(s, undefined, ts.TypeFormatFlags.None)),
        );
        // Every old overload not textually preserved must remain assignable to at least one new overload
        for (const oSig of oldSigs) {
          const oText = checker.signatureToString(oSig, undefined, ts.TypeFormatFlags.None);
          if (newSigTexts.has(oText)) continue;
          let matched = false;
          let unverified = false;
          let lastFailure: { reason?: DiffFinding['ruleCode']; detail?: string } = {};
          for (const nSig of newSigs) {
            const check = isCallCompatible(checker, oSig, nSig);
            if (check.compatible === true) {
              matched = true;
              break;
            }
            if (check.compatible === 'UNVERIFIED') {
              unverified = true;
            } else {
              lastFailure = check;
            }
          }
          if (!matched) {
            if (unverified) {
              findings.push({
                entrypoint: fromSurf.entrypoint,
                symbolName: name,
                ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
                category: 'UNVERIFIED',
                severity: 'INFO',
                confidence: 'HEURISTIC',
                beforeSignature: oText.slice(0, 200),
                explanation: `Complex generic/conditional signature on "${name}" could not be proven assignable statically.`,
              });
            } else {
              findings.push({
                entrypoint: fromSurf.entrypoint,
                symbolName: name,
                ruleCode: oldSigs.length > newSigs.length ? 'OVERLOAD_REMOVED' : (lastFailure.reason ?? 'TYPE_INCOMPATIBLE'),
                category: 'TYPE_BREAK',
                severity: 'HIGH',
                confidence: 'HIGH',
                beforeSignature: oText.slice(0, 200),
                afterSignature: newSigs.map((s) => checker.signatureToString(s)).join(' | ').slice(0, 200),
                explanation: lastFailure.detail ?? `Call signature on "${name}" is no longer backwards-compatible.`,
              });
            }
            break;
          }
        }
        continue;
      }

      // Skip uninstantiated generic types/classes in whole-object assignability to avoid exponential recursion
      const hasGenericParams = Boolean(
        (oldDecl && 'typeParameters' in oldDecl && Array.isArray((oldDecl as ts.InterfaceDeclaration).typeParameters) && (oldDecl as ts.InterfaceDeclaration).typeParameters!.length > 0) ||
        (newDecl && 'typeParameters' in newDecl && Array.isArray((newDecl as ts.InterfaceDeclaration).typeParameters) && (newDecl as ts.InterfaceDeclaration).typeParameters!.length > 0),
      );
      if (hasGenericParams) {
        findings.push({
          entrypoint: fromSurf.entrypoint,
          symbolName: name,
          ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
          category: 'UNVERIFIED',
          severity: 'INFO',
          confidence: 'HEURISTIC',
          beforeSignature: oldSummary?.typeText.slice(0, 160),
          afterSignature: newSummary?.typeText.slice(0, 160),
          explanation: `Generic declaration "${name}" changed; parameterized structural proof skipped to avoid heuristic false positives.`,
        });
        continue;
      }

      // Non-generic value vs declared type assignability
      const isDeclaredTypeOnly =
        (oldSym.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) !== 0 &&
        !(oldSym.flags & ts.SymbolFlags.Value);

      if (!isDeclaredTypeOnly) {
        const assignable = safeIsAssignable(checker, newType, oldType);
        if (assignable === 'UNVERIFIED') {
          findings.push({
            entrypoint: fromSurf.entrypoint,
            symbolName: name,
            ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
            category: 'UNVERIFIED',
            severity: 'INFO',
            confidence: 'HEURISTIC',
            explanation: `Complex type on "${name}" could not be statically verified.`,
          });
        } else if (!assignable) {
          findings.push({
            entrypoint: fromSurf.entrypoint,
            symbolName: name,
            ruleCode: 'TYPE_INCOMPATIBLE',
            category: 'TYPE_BREAK',
            severity: 'HIGH',
            confidence: 'MEDIUM',
            beforeSignature: oldSummary?.typeText.slice(0, 200),
            afterSignature: newSummary?.typeText.slice(0, 200),
            explanation: `Exported value "${name}" changed type in an incompatible way.`,
          });
        }
      } else {
        const dOld = checker.getDeclaredTypeOfSymbol(oldSym);
        const dNew = checker.getDeclaredTypeOfSymbol(newSym);
        const newToOld = safeIsAssignable(checker, dNew, dOld);
        const oldToNew = safeIsAssignable(checker, dOld, dNew);
        if (newToOld === 'UNVERIFIED' || oldToNew === 'UNVERIFIED') {
          findings.push({
            entrypoint: fromSurf.entrypoint,
            symbolName: name,
            ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
            category: 'UNVERIFIED',
            severity: 'INFO',
            confidence: 'HEURISTIC',
            explanation: `Complex interface/type "${name}" could not be statically proven.`,
          });
        } else if (!newToOld || !oldToNew) {
          findings.push({
            entrypoint: fromSurf.entrypoint,
            symbolName: name,
            ruleCode: 'TYPE_INCOMPATIBLE',
            category: 'TYPE_BREAK',
            severity: 'MEDIUM',
            confidence: 'MEDIUM',
            beforeSignature: oldSummary?.typeText.slice(0, 200),
            afterSignature: newSummary?.typeText.slice(0, 200),
            explanation: `Exported type "${name}" changed structural contract (${!oldToNew ? 'narrowed/new requirement' : 'widened'}).`,
          });
        }
      }
    }

    if (bumpType === 'PATCH') {
      for (const name of newMap.keys()) {
        if (!oldMap.has(name)) {
          findings.push({
            entrypoint: fromSurf.entrypoint,
            symbolName: name,
            ruleCode: 'ADDED_EXPORT_IN_PATCH',
            category: 'PATCH_INFO',
            severity: 'INFO',
            confidence: 'HIGH',
            explanation: `New export "${name}" added inside a PATCH release (non-breaking, minor-scope addition).`,
          });
        }
      }
    }
  }

  const parsedFrom = semver.parse(fromVersion);
  const isZeroMajor = Boolean(parsedFrom && parsedFrom.major === 0);
  const isDefinitelyTyped = pkgName.startsWith('@types/');
  const hasBreaking = findings.some((f) => f.category === 'TYPE_BREAK' || f.category === 'MANIFEST_BREAK');
  const semverViolation =
    hasBreaking &&
    !isZeroMajor &&
    !isDefinitelyTyped &&
    (bumpType === 'MINOR' || bumpType === 'PATCH');

  const durationMs = Math.round(performance.now() - start);
  const peakRssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));

  return {
    pkgName,
    fromVersion,
    toVersion,
    bumpType,
    isZeroMajor,
    isDefinitelyTyped,
    semverViolation,
    shortCircuitedByHash,
    fromSurfaces,
    toSurfaces,
    findings,
    durationMs,
    peakRssMb,
  };
}
