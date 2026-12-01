import { isValidNpmPackageName } from '@semvercop/shared';

/** Return true if package lives in the DefinitelyTyped @types/ scope. */
export function isDefinitelyTypedPackage(pkgName: string): boolean {
  return pkgName.startsWith('@types/');
}

/**
 * Map a JS package name to its DefinitelyTyped sibling name:
 * - "lodash" -> "@types/lodash"
 * - "@babel/core" -> "@types/babel__core"
 * Returns null if already @types/* or invalid.
 */
export function toDefinitelyTypedName(pkgName: string): string | null {
  if (!isValidNpmPackageName(pkgName) || isDefinitelyTypedPackage(pkgName)) {
    return null;
  }
  if (pkgName.startsWith('@')) {
    const [scope, name] = pkgName.slice(1).split('/');
    if (!scope || !name) return null;
    return `@types/${scope}__${name}`;
  }
  return `@types/${pkgName}`;
}
