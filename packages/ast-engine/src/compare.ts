import type { BumpClassification } from '@semvercop/shared';
import ts from 'typescript';
import type { CanonicalSurface } from './extract.js';
import type { DiffFinding, RuleCode } from './types.js';

export type TypeCheckerWithInternal = ts.TypeChecker & {
  isTypeAssignableTo?(source: ts.Type, target: ts.Type): boolean;
};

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

function isParamOptional(checker: TypeCheckerWithInternal, param: ts.Symbol): boolean {
  if (param.flags & ts.SymbolFlags.Optional) return true;
  const decl = param.valueDeclaration;
  if (decl && ts.isParameter(decl)) {
    if (decl.questionToken || decl.initializer || decl.dotDotDotToken) return true;
    if (checker.isOptionalParameter?.(decl)) return true;
  }
  return false;
}

function isCallCompatible(
  checker: TypeCheckerWithInternal,
  fnName: string,
  oldSig: ts.Signature,
  newSig: ts.Signature,
): { compatible: boolean | 'UNVERIFIED'; reason?: RuleCode; detail?: string; repro?: string } {
  const oldParams = oldSig.getParameters();
  const newParams = newSig.getParameters();

  for (let i = 0; i < newParams.length; i++) {
    const newParam = newParams[i]!;
    const isNewRequired = !isParamOptional(checker, newParam);

    const oldParam = oldParams[i];
    if (!oldParam && isNewRequired) {
      return {
        compatible: false,
        reason: 'PARAM_REQUIRED',
        detail: `New required parameter "${newParam.getName()}" added at position ${i + 1}.`,
        repro: `${fnName}(/* missing arg ${i + 1}: ${newParam.getName()} */); // TS2554`,
      };
    }

    if (oldParam) {
      const isOldOptional = isParamOptional(checker, oldParam);
      if (isOldOptional && isNewRequired) {
        return {
          compatible: false,
          reason: 'PARAM_REQUIRED',
          detail: `Parameter "${newParam.getName()}" changed from optional to required.`,
          repro: `${fnName}(/* omitting optional "${newParam.getName()}" now fails TS2554 */);`,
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
          detail: `Parameter "${newParam.getName()}" narrowed from "${checker.typeToString(oldPType)}" to "${checker.typeToString(newPType)}".`,
          repro: `${fnName}(value as ${checker.typeToString(oldPType)}); // TS2345 argument not assignable`,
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
      detail: `Return type widened from "${checker.typeToString(oldRet)}" to "${checker.typeToString(newRet)}".`,
      repro: `const out: ${checker.typeToString(oldRet)} = ${fnName}(...); // TS2322 return type widened`,
    };
  }

  return { compatible: true };
}

function getTypeParameters(sym: ts.Symbol): readonly ts.TypeParameterDeclaration[] {
  const decl = sym.declarations?.[0];
  if (decl && 'typeParameters' in decl) {
    const tps = (decl as ts.InterfaceDeclaration).typeParameters;
    if (Array.isArray(tps)) return tps;
  }
  return [];
}

function checkTypeParameters(
  checker: TypeCheckerWithInternal,
  entrypoint: string,
  name: string,
  kind: string,
  oldSym: ts.Symbol,
  newSym: ts.Symbol,
): DiffFinding | null {
  const oldTps = getTypeParameters(oldSym);
  const newTps = getTypeParameters(newSym);

  for (let i = 0; i < newTps.length; i++) {
    const nTp = newTps[i]!;
    const oTp = oldTps[i];
    if (!oTp && !nTp.default) {
      return {
        entrypoint,
        symbolName: name,
        symbolKind: kind,
        ruleCode: 'TYPE_PARAM_REQUIRED',
        category: 'TYPE_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        explanation: `Required generic type parameter "${nTp.name.text}" added to "${name}" without a default.`,
        reproSnippet: `let x: ${name}<${oldTps.map(() => 'unknown').join(', ')}>; // TS2314 requires ${newTps.length} type arguments`,
      };
    }
    if (oTp && nTp.constraint) {
      if (!oTp.constraint) {
        return {
          entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'TYPE_PARAM_REQUIRED',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'HIGH',
          requiredBump: 'MAJOR',
          explanation: `Generic parameter "${nTp.name.text}" on "${name}" gained constraint "extends ${nTp.constraint.getText()}".`,
        };
      }
      const oldC = checker.getTypeFromTypeNode(oTp.constraint);
      const newC = checker.getTypeFromTypeNode(nTp.constraint);
      const ok = safeIsAssignable(checker, oldC, newC);
      if (ok === false) {
        return {
          entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'TYPE_PARAM_REQUIRED',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'MEDIUM',
          requiredBump: 'MAJOR',
          explanation: `Generic constraint on "${name}<${nTp.name.text}>" was tightened.`,
        };
      }
    }
  }
  return null;
}

function compareEnums(
  checker: TypeCheckerWithInternal,
  entrypoint: string,
  name: string,
  oldSym: ts.Symbol,
  newSym: ts.Symbol,
): DiffFinding[] {
  const findings: DiffFinding[] = [];
  const oldMembers = new Map<string, ts.Symbol>();
  const newMembers = new Map<string, ts.Symbol>();
  oldSym.exports?.forEach((s) => oldMembers.set(s.getName(), s));
  newSym.exports?.forEach((s) => newMembers.set(s.getName(), s));

  for (const [memberName, oldMember] of oldMembers.entries()) {
    const newMember = newMembers.get(memberName);
    if (!newMember) {
      findings.push({
        entrypoint,
        symbolName: `${name}.${memberName}`,
        symbolKind: 'enum',
        ruleCode: 'ENUM_MEMBER_REMOVED',
        category: 'TYPE_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        explanation: `Enum member "${name}.${memberName}" was removed.`,
        reproSnippet: `const v = ${name}.${memberName}; // TS2339 property does not exist`,
      });
      continue;
    }
    const oldDecl = oldMember.valueDeclaration as ts.EnumMember | undefined;
    const newDecl = newMember.valueDeclaration as ts.EnumMember | undefined;
    const oldVal = oldDecl ? checker.getConstantValue(oldDecl) : undefined;
    const newVal = newDecl ? checker.getConstantValue(newDecl) : undefined;
    if (oldVal !== undefined && newVal !== undefined && oldVal !== newVal) {
      findings.push({
        entrypoint,
        symbolName: `${name}.${memberName}`,
        symbolKind: 'enum',
        ruleCode: 'ENUM_MEMBER_REMOVED',
        category: 'TYPE_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        beforeSignature: String(oldVal),
        afterSignature: String(newVal),
        explanation: `Enum member "${name}.${memberName}" constant value changed from ${String(oldVal)} to ${String(newVal)}.`,
      });
    }
  }
  return findings;
}

function compareInterfaceOrObjectProperties(
  checker: TypeCheckerWithInternal,
  entrypoint: string,
  name: string,
  kind: string,
  dOld: ts.Type,
  dNew: ts.Type,
  bumpType: BumpClassification,
): DiffFinding[] {
  const findings: DiffFinding[] = [];
  const oldProps = new Map(checker.getPropertiesOfType(dOld).map((p) => [p.getName(), p]));
  const newProps = new Map(checker.getPropertiesOfType(dNew).map((p) => [p.getName(), p]));

  for (const [propName, newProp] of newProps.entries()) {
    const oldProp = oldProps.get(propName);
    const isNewRequired = !(newProp.flags & ts.SymbolFlags.Optional);
    if (!oldProp) {
      if (isNewRequired) {
        findings.push({
          entrypoint,
          symbolName: `${name}.${propName}`,
          symbolKind: kind,
          ruleCode: 'NEW_REQUIRED_INPUT_PROP',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'HIGH',
          requiredBump: 'MAJOR',
          explanation: `New required property "${propName}" added to "${name}".`,
          reproSnippet: `const input: ${name} = { /* missing required "${propName}" */ }; // TS2741`,
        });
      } else if (bumpType === 'PATCH') {
        findings.push({
          entrypoint,
          symbolName: `${name}.${propName}`,
          symbolKind: kind,
          ruleCode: 'ADDED_EXPORT_IN_PATCH',
          category: 'PATCH_INFO',
          severity: 'INFO',
          confidence: 'HIGH',
          requiredBump: 'MINOR',
          explanation: `Optional property "${propName}" added to "${name}" inside a PATCH release (non-breaking).`,
        });
      }
      continue;
    }

    const isOldOptional = Boolean(oldProp.flags & ts.SymbolFlags.Optional);
    if (isOldOptional && isNewRequired) {
      findings.push({
        entrypoint,
        symbolName: `${name}.${propName}`,
        symbolKind: kind,
        ruleCode: 'NEW_REQUIRED_INPUT_PROP',
        category: 'TYPE_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        explanation: `Property "${name}.${propName}" changed from optional to required.`,
        reproSnippet: `const input: ${name} = { /* omitting "${propName}" fails TS2741 */ };`,
      });
    }
  }

  for (const [propName] of oldProps.entries()) {
    if (!newProps.has(propName)) {
      findings.push({
        entrypoint,
        symbolName: `${name}.${propName}`,
        symbolKind: kind,
        ruleCode: 'TYPE_INCOMPATIBLE',
        category: 'TYPE_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        explanation: `Property "${name}.${propName}" was removed.`,
        reproSnippet: `const val = obj.${propName}; // TS2339 property does not exist`,
      });
    }
  }

  return findings;
}

/** Compare two canonical entrypoints using TypeChecker assignability & structural member rules. */
export function compareEntrypointPair(params: {
  checker: TypeCheckerWithInternal;
  fromSurface: CanonicalSurface;
  toSurface: CanonicalSurface;
  oldMap: Map<string, ts.Symbol>;
  newMap: Map<string, ts.Symbol>;
  oldAmbientDecls?: Map<string, ts.Declaration>;
  newAmbientDecls?: Map<string, ts.Declaration>;
  bumpType: BumpClassification;
}): DiffFinding[] {
  const {
    checker,
    fromSurface,
    toSurface,
    oldMap,
    newMap,
    oldAmbientDecls,
    newAmbientDecls,
    bumpType,
  } = params;
  const findings: DiffFinding[] = [];

  for (const [name, oldSym] of oldMap.entries()) {
    const newSym = newMap.get(name);
    const oldSummary = fromSurface.symbols.find((s) => s.name === name);
    const newSummary = toSurface.symbols.find((s) => s.name === name);
    const kind = oldSummary?.kind ?? 'other';

    if (!newSym) {
      findings.push({
        entrypoint: fromSurface.entrypoint,
        symbolName: name,
        symbolKind: kind,
        ruleCode: 'REMOVED_EXPORT',
        category: 'TYPE_BREAK',
        severity: 'HIGH',
        confidence: 'HIGH',
        requiredBump: 'MAJOR',
        beforeSignature: oldSummary?.typeText.slice(0, 200),
        explanation: `Exported symbol "${name}" was removed or renamed from "${fromSurface.entrypoint}".`,
        reproSnippet: `import { ${name} } from "..."; // TS2305 module has no exported member "${name}"`,
      });
      continue;
    }

    if (
      oldSummary &&
      newSummary &&
      oldSummary.typeText === newSummary.typeText &&
      oldSummary.signatures.length === newSummary.signatures.length &&
      oldSummary.signatures.every((s, idx) => s === newSummary.signatures[idx])
    ) {
      continue;
    }

    // If this symbol came from an unmerged ambient declaration node, compare AST function declarations directly
    const oldAmb = oldAmbientDecls?.get(name);
    const newAmb = newAmbientDecls?.get(name);
    if (oldAmb && newAmb && ts.isFunctionDeclaration(oldAmb) && ts.isFunctionDeclaration(newAmb)) {
      const oSig = checker.getSignatureFromDeclaration(oldAmb);
      const nSig = checker.getSignatureFromDeclaration(newAmb);
      if (oSig && nSig) {
        const check = isCallCompatible(checker, name, oSig, nSig);
        if (check.compatible === false) {
          findings.push({
            entrypoint: fromSurface.entrypoint,
            symbolName: name,
            symbolKind: kind,
            ruleCode: check.reason ?? 'TYPE_INCOMPATIBLE',
            category: 'TYPE_BREAK',
            severity: 'HIGH',
            confidence: 'HIGH',
            requiredBump: 'MAJOR',
            beforeSignature: oldSummary?.typeText.slice(0, 200),
            afterSignature: newSummary?.typeText.slice(0, 200),
            explanation: check.detail ?? `Ambient signature "${name}" is incompatible.`,
            reproSnippet: check.repro,
          });
        }
        continue;
      }
    }

    if (oldSym.flags & (ts.SymbolFlags.NamespaceModule | ts.SymbolFlags.ValueModule)) {
      continue;
    }

    if (oldSym.flags & ts.SymbolFlags.Enum && newSym.flags & ts.SymbolFlags.Enum) {
      findings.push(...compareEnums(checker, fromSurface.entrypoint, name, oldSym, newSym));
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
          entrypoint: fromSurface.entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'TYPE_INCOMPATIBLE',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'HIGH',
          requiredBump: 'MAJOR',
          beforeSignature: checker.typeToString(oldType).slice(0, 200),
          afterSignature: checker.typeToString(newType).slice(0, 200),
          explanation: `"${name}" is no longer callable.`,
        });
        continue;
      }

      const newSigTexts = new Set(
        newSigs.map((s) => checker.signatureToString(s, undefined, ts.TypeFormatFlags.None)),
      );
      for (const oSig of oldSigs) {
        const oText = checker.signatureToString(oSig, undefined, ts.TypeFormatFlags.None);
        if (newSigTexts.has(oText)) continue;
        let matched = false;
        let unverified = false;
        let lastFailure: { reason?: RuleCode; detail?: string; repro?: string } = {};

        for (const nSig of newSigs) {
          const check = isCallCompatible(checker, name, oSig, nSig);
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
              entrypoint: fromSurface.entrypoint,
              symbolName: name,
              symbolKind: kind,
              ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
              category: 'UNVERIFIED',
              severity: 'INFO',
              confidence: 'HEURISTIC',
              requiredBump: 'PATCH',
              beforeSignature: oText.slice(0, 200),
              explanation: `Complex generic/conditional signature on "${name}" could not be proven assignable statically.`,
            });
          } else {
            findings.push({
              entrypoint: fromSurface.entrypoint,
              symbolName: name,
              symbolKind: kind,
              ruleCode:
                oldSigs.length > newSigs.length
                  ? 'OVERLOAD_REMOVED'
                  : (lastFailure.reason ?? 'TYPE_INCOMPATIBLE'),
              category: 'TYPE_BREAK',
              severity: 'HIGH',
              confidence: 'HIGH',
              requiredBump: 'MAJOR',
              beforeSignature: oText.slice(0, 200),
              afterSignature: newSigs
                .map((s) => checker.signatureToString(s))
                .join(' | ')
                .slice(0, 200),
              explanation:
                lastFailure.detail ?? `Call signature on "${name}" is no longer backwards-compatible.`,
              reproSnippet: lastFailure.repro,
            });
          }
          break;
        }
      }
      continue;
    }

    const tpFinding = checkTypeParameters(checker, fromSurface.entrypoint, name, kind, oldSym, newSym);
    if (tpFinding) {
      findings.push(tpFinding);
      continue;
    }

    if (getTypeParameters(oldSym).length > 0 || getTypeParameters(newSym).length > 0) {
      findings.push({
        entrypoint: fromSurface.entrypoint,
        symbolName: name,
        symbolKind: kind,
        ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
        category: 'UNVERIFIED',
        severity: 'INFO',
        confidence: 'HEURISTIC',
        requiredBump: 'PATCH',
        beforeSignature: oldSummary?.typeText.slice(0, 160),
        afterSignature: newSummary?.typeText.slice(0, 160),
        explanation: `Generic declaration "${name}" changed; parameterized structural proof marked unverified to prevent false positives.`,
      });
      continue;
    }

    const isDeclaredTypeOnly =
      (oldSym.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) !== 0 &&
      !(oldSym.flags & ts.SymbolFlags.Value);

    if (!isDeclaredTypeOnly) {
      const assignable = safeIsAssignable(checker, newType, oldType);
      if (assignable === 'UNVERIFIED') {
        findings.push({
          entrypoint: fromSurface.entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
          category: 'UNVERIFIED',
          severity: 'INFO',
          confidence: 'HEURISTIC',
          requiredBump: 'PATCH',
          explanation: `Complex type on "${name}" could not be statically verified.`,
        });
      } else if (!assignable) {
        findings.push({
          entrypoint: fromSurface.entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'TYPE_INCOMPATIBLE',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'MEDIUM',
          requiredBump: 'MAJOR',
          beforeSignature: oldSummary?.typeText.slice(0, 200),
          afterSignature: newSummary?.typeText.slice(0, 200),
          explanation: `Exported value "${name}" changed type in an incompatible way.`,
        });
      }
    } else {
      const dOld = checker.getDeclaredTypeOfSymbol(oldSym);
      const dNew = checker.getDeclaredTypeOfSymbol(newSym);

      // If both are object/interface types with properties, inspect property additions/removals directly
      if (
        (dOld.flags & ts.TypeFlags.Object) !== 0 &&
        (dNew.flags & ts.TypeFlags.Object) !== 0 &&
        (checker.getPropertiesOfType(dOld).length > 0 || checker.getPropertiesOfType(dNew).length > 0)
      ) {
        const propFindings = compareInterfaceOrObjectProperties(
          checker,
          fromSurface.entrypoint,
          name,
          kind,
          dOld,
          dNew,
          bumpType,
        );
        if (propFindings.length > 0) {
          findings.push(...propFindings);
          continue;
        }
      }

      const newToOld = safeIsAssignable(checker, dNew, dOld);
      const oldToNew = safeIsAssignable(checker, dOld, dNew);
      if (newToOld === 'UNVERIFIED' || oldToNew === 'UNVERIFIED') {
        findings.push({
          entrypoint: fromSurface.entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'UNVERIFIED_COMPLEX_GENERIC',
          category: 'UNVERIFIED',
          severity: 'INFO',
          confidence: 'HEURISTIC',
          requiredBump: 'PATCH',
          explanation: `Complex interface/type "${name}" could not be statically proven.`,
        });
      } else if (!newToOld || !oldToNew) {
        findings.push({
          entrypoint: fromSurface.entrypoint,
          symbolName: name,
          symbolKind: kind,
          ruleCode: 'TYPE_INCOMPATIBLE',
          category: 'TYPE_BREAK',
          severity: 'MEDIUM',
          confidence: 'MEDIUM',
          requiredBump: 'MAJOR',
          beforeSignature: oldSummary?.typeText.slice(0, 200),
          afterSignature: newSummary?.typeText.slice(0, 200),
          explanation: `Exported type "${name}" changed structural contract (${!oldToNew ? 'narrowed' : 'widened'}).`,
        });
      }
    }
  }

  if (bumpType === 'PATCH') {
    for (const name of newMap.keys()) {
      if (!oldMap.has(name)) {
        findings.push({
          entrypoint: fromSurface.entrypoint,
          symbolName: name,
          symbolKind: toSurface.symbols.find((s) => s.name === name)?.kind ?? 'other',
          ruleCode: 'ADDED_EXPORT_IN_PATCH',
          category: 'PATCH_INFO',
          severity: 'INFO',
          confidence: 'HIGH',
          requiredBump: 'MINOR',
          explanation: `New export "${name}" added inside a PATCH release (non-breaking, minor-scope addition).`,
        });
      }
    }
  }

  return findings;
}
