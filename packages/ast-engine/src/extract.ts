import crypto from 'node:crypto';
import zlib from 'node:zlib';
import ts from 'typescript';
import type { ResolvedEntrypoint } from './exports.js';

export const MAX_COMPRESSED_SNAPSHOT_BYTES = 2 * 1024 * 1024;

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
  compressedSurface: Buffer;
  exceededSnapshotCap: boolean;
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

function formatCanonicalSymbolText(
  checker: ts.TypeChecker,
  sym: ts.Symbol,
  type: ts.Type,
): { signatures: string[]; typeText: string } {
  if (sym.flags & ts.SymbolFlags.Enum) {
    const members: string[] = [];
    sym.exports?.forEach((m) => {
      const decl = m.valueDeclaration as ts.EnumMember | undefined;
      const val = decl ? checker.getConstantValue(decl) : undefined;
      members.push(`${m.getName()}=${val !== undefined ? JSON.stringify(val) : '?'}`);
    });
    members.sort();
    return { signatures: [], typeText: `enum { ${members.join(', ')} }`.slice(0, 500) };
  }

  const decl = sym.declarations?.[0];
  const tpPrefix =
    decl && 'typeParameters' in decl && Array.isArray((decl as ts.InterfaceDeclaration).typeParameters)
      ? `<${(decl as ts.InterfaceDeclaration).typeParameters!.map((tp) => tp.getText()).join(', ')}>`
      : '';

  if ((sym.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) && !(sym.flags & ts.SymbolFlags.Value)) {
    const declaredType = checker.getDeclaredTypeOfSymbol(sym);
    const props = checker.getPropertiesOfType(declaredType);
    if (props.length > 0 && !tpPrefix) {
      const propStr = props
        .map((p) => {
          const opt = p.flags & ts.SymbolFlags.Optional ? '?' : '';
          const pType = checker.getTypeOfSymbol(p);
          return `${p.getName()}${opt}: ${checker.typeToString(pType, undefined, ts.TypeFormatFlags.None)}`;
        })
        .sort()
        .join('; ');
      return { signatures: [], typeText: `{ ${propStr} }`.slice(0, 500) };
    }
    const rawDeclText = decl ? decl.getText().replace(/\s+/g, ' ') : checker.typeToString(declaredType);
    return {
      signatures: [],
      typeText: `${tpPrefix}${rawDeclText}`.slice(0, 500),
    };
  }

  return {
    signatures: type
      .getCallSignatures()
      .slice(0, 16)
      .map((s) => checker.signatureToString(s, undefined, ts.TypeFormatFlags.None).slice(0, 500)),
    typeText: checker.typeToString(type, undefined, ts.TypeFormatFlags.None).slice(0, 500),
  };
}

/** Collect ambient `declare module "..."` declarations without cross-version symbol merging. */
function extractAmbientModules(
  program: ts.Program,
  checker: ts.TypeChecker,
  virtualPrefix: string,
  symbolMap: Map<string, ts.Symbol>,
  ambientDeclMap: Map<string, ts.Declaration>,
  summaries: ExtractedSymbolSummary[],
  seenNames: Set<string>,
): void {
  for (const sf of program.getSourceFiles()) {
    if (!sf.fileName.startsWith(virtualPrefix)) continue;
    for (const stmt of sf.statements) {
      if (!ts.isModuleDeclaration(stmt) || !ts.isStringLiteral(stmt.name)) continue;
      if (!stmt.body || !ts.isModuleBlock(stmt.body)) continue;
      const modName = stmt.name.text;

      for (const member of stmt.body.statements) {
        let declName: string | null = null;
        let targetDecl: ts.Declaration | null = null;
        let kind: ExtractedSymbolSummary['kind'] = 'other';

        if (ts.isFunctionDeclaration(member) && member.name) {
          declName = member.name.text;
          targetDecl = member;
          kind = 'function';
        } else if (ts.isInterfaceDeclaration(member)) {
          declName = member.name.text;
          targetDecl = member;
          kind = 'interface';
        } else if (ts.isTypeAliasDeclaration(member)) {
          declName = member.name.text;
          targetDecl = member;
          kind = 'type';
        } else if (ts.isClassDeclaration(member) && member.name) {
          declName = member.name.text;
          targetDecl = member;
          kind = 'class';
        } else if (ts.isEnumDeclaration(member)) {
          declName = member.name.text;
          targetDecl = member;
          kind = 'enum';
        } else if (ts.isVariableStatement(member)) {
          const firstVar = member.declarationList.declarations[0];
          if (firstVar && ts.isIdentifier(firstVar.name)) {
            declName = firstVar.name.text;
            targetDecl = firstVar;
            kind = 'variable';
          }
        }

        if (!declName || !targetDecl) continue;
        const qualified = `${modName}#${declName}`;
        if (seenNames.has(qualified)) continue;
        seenNames.add(qualified);

        const sym = checker.getSymbolAtLocation(
          'name' in targetDecl && targetDecl.name ? (targetDecl.name as ts.Node) : targetDecl,
        );
        if (sym) {
          if (hasJsDocTag(sym, 'internal')) continue;
          symbolMap.set(qualified, sym);
        }
        ambientDeclMap.set(qualified, targetDecl);

        let signatures: string[] = [];
        let typeText = '';
        if (ts.isFunctionDeclaration(targetDecl)) {
          const sig = checker.getSignatureFromDeclaration(targetDecl);
          if (sig) {
            const sigStr = checker.signatureToString(sig, undefined, ts.TypeFormatFlags.None).slice(0, 500);
            signatures = [sigStr];
            typeText = sigStr;
          }
        } else {
          const t = checker.getTypeAtLocation(targetDecl);
          typeText = checker.typeToString(t, undefined, ts.TypeFormatFlags.None).slice(0, 500);
        }

        summaries.push({
          name: qualified,
          kind,
          deprecated: sym ? hasJsDocTag(sym, 'deprecated') : false,
          signatures,
          typeText,
        });
      }
    }
  }
}

/** Extract canonical normalized API surface + SHA-256 hash + gzipped payload for one entrypoint. */
export function extractEntrypointSymbols(
  program: ts.Program,
  checker: ts.TypeChecker,
  virtualFilePath: string,
  entrypoint: ResolvedEntrypoint,
  externalImports: string[],
  virtualPrefix: string,
): {
  surface: CanonicalSurface;
  symbolMap: Map<string, ts.Symbol>;
  ambientDeclMap: Map<string, ts.Declaration>;
} {
  const sf = program.getSourceFile(virtualFilePath);
  const symbolMap = new Map<string, ts.Symbol>();
  const ambientDeclMap = new Map<string, ts.Declaration>();
  const summaries: ExtractedSymbolSummary[] = [];
  const seenNames = new Set<string>();

  if (sf) {
    const modSym = checker.getSymbolAtLocation(sf);
    if (modSym) {
      const exportsList = checker.getExportsOfModule(modSym);
      for (const rawSym of exportsList) {
        const sym = resolveAliasedSymbol(checker, rawSym);
        if (hasJsDocTag(rawSym, 'internal') || hasJsDocTag(sym, 'internal')) continue;
        const name = rawSym.getName();
        if (seenNames.has(name)) continue;
        seenNames.add(name);
        symbolMap.set(name, sym);

        const decl = sym.valueDeclaration ?? sym.declarations?.[0];
        const type = decl
          ? checker.getTypeOfSymbolAtLocation(sym, decl)
          : checker.getDeclaredTypeOfSymbol(sym);
        const formatted = formatCanonicalSymbolText(checker, sym, type);

        summaries.push({
          name,
          kind: classifySymbolKind(sym, type),
          deprecated: hasJsDocTag(rawSym, 'deprecated') || hasJsDocTag(sym, 'deprecated'),
          signatures: formatted.signatures,
          typeText: formatted.typeText,
        });
      }
    }
  }

  // Fallback/augmentation for DefinitelyTyped ambient `declare module "..."` trees
  if (summaries.length === 0 && entrypoint.subpath === '.') {
    extractAmbientModules(
      program,
      checker,
      virtualPrefix,
      symbolMap,
      ambientDeclMap,
      summaries,
      seenNames,
    );
  }

  summaries.sort((a, b) => a.name.localeCompare(b.name));
  const canonicalJson = JSON.stringify({ entrypoint: entrypoint.subpath, symbols: summaries });
  const uncompressedBytes = Buffer.byteLength(canonicalJson, 'utf8');
  const compressedSurface = zlib.gzipSync(canonicalJson);
  const compressedBytes = compressedSurface.byteLength;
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
      compressedSurface:
        compressedBytes <= MAX_COMPRESSED_SNAPSHOT_BYTES ? compressedSurface : Buffer.alloc(0),
      exceededSnapshotCap: compressedBytes > MAX_COMPRESSED_SNAPSHOT_BYTES,
    },
    symbolMap,
    ambientDeclMap,
  };
}
