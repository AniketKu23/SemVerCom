const NPM_NAME_REGEX = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

/** Validate an npm package name (scoped or unscoped, max 214 chars). */
export function isValidNpmPackageName(name: string): boolean {
  if (!name || name.length > 214) return false;
  return NPM_NAME_REGEX.test(name);
}

/** Encode an npm package name cleanly for registry.npmjs.org path requests. */
export function encodeNpmPackagePath(pkgName: string): string {
  if (pkgName.startsWith('@')) {
    const slashIdx = pkgName.indexOf('/');
    const scope = pkgName.slice(1, slashIdx);
    const name = pkgName.slice(slashIdx + 1);
    return `@${encodeURIComponent(scope)}/${encodeURIComponent(name)}`;
  }
  return encodeURIComponent(pkgName);
}
