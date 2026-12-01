import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const TS_LIB_DIR = path.dirname(require.resolve('typescript')).replace(/\\/g, '/');

const globalLibSourceCache = new Map<string, ts.SourceFile>();

function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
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
        `declare const __default_${safeMod}: Record<string, unknown>;`,
        `export default __default_${safeMod};`,
      );
    } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(id)) {
      lines.push(
        `export interface ${id}<T0 = unknown, T1 = unknown, T2 = unknown, T3 = unknown> { readonly __ext?: ${JSON.stringify(`${modName}::${id}`)}; readonly __t?: [T0, T1, T2, T3]; [key: string]: unknown; }`,
        `export declare const ${id}: unknown;`,
      );
    }
  }
  return lines.join('\n');
}

/** Construct an isolated in-memory TypeScript program containing both v1 and v2 declarations. */
export function createDualVersionProgram(
  v1Files: Map<string, string>,
  v2Files: Map<string, string>,
  v1Roots: string[],
  v2Roots: string[],
): { program: ts.Program; externalModules: string[] } {
  const virtualFs = new Map<string, string>();
  const sourceFileCache = new Map<string, ts.SourceFile>();
  const extBindings = new Map<string, Set<string>>();

  for (const [p, content] of v1Files.entries()) virtualFs.set(`/__v1__/${p}`, content);
  for (const [p, content] of v2Files.entries()) virtualFs.set(`/__v2__/${p}`, content);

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
    extVirtualFiles.set(mod, stubPath);
    virtualFs.set(stubPath, buildExternalStubContent(mod, idents));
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
            resolvedModule: {
              resolvedFileName: ext,
              extension: ts.Extension.Dts,
              isExternalLibraryImport: true,
            },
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
