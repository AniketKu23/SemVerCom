export interface SemverRuleMeta {
  code: string;
  title: string;
  category: 'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'PATCH_INFO' | 'UNVERIFIED';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  requiredBump: 'MAJOR' | 'MINOR' | 'PATCH';
  summary: string;
  whyItBreaks: string;
  safeCounterpart: string;
}

export const SEMVER_RULES: SemverRuleMeta[] = [
  {
    code: 'REMOVED_EXPORT',
    title: 'Removed Exported Symbol',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'An exported function, type, class, or value present in the previous release no longer exists on the entrypoint.',
    whyItBreaks: 'Any consumer importing `{ symbol }` fails compilation with TS2305 / TS2724.',
    safeCounterpart: 'Deprecating with @deprecated JSDoc while keeping an alias export until the next major release.',
  },
  {
    code: 'REMOVED_SUBPATH_EXPORT',
    title: 'Removed Subpath Export',
    category: 'MANIFEST_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A subpath in package.json "exports" (for example "./client") was removed or dropped its type target.',
    whyItBreaks: 'Deep imports like `import ... from "pkg/client"` fail module resolution under NodeNext/Bundler.',
    safeCounterpart: 'Keeping the subpath in "exports" pointing to a deprecated shim.',
  },
  {
    code: 'ROOT_TYPES_RESOLUTION_BREAK',
    title: 'Root Types Resolution Break',
    category: 'MANIFEST_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'The root "." entrypoint lost its TypeScript declaration target.',
    whyItBreaks: 'Consumers importing the root package lose type definitions or hit TS7016.',
    safeCounterpart: 'Exposing "types" inside conditional "exports" before "import"/"require".',
  },
  {
    code: 'PARAM_REQUIRED',
    title: 'New Required Parameter',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'An existing parameter became required or a new non-optional parameter was appended.',
    whyItBreaks: 'Existing call sites omitting that argument fail TS2554 (Expected N arguments).',
    safeCounterpart: 'Adding trailing parameters as optional (`param?: T`) or with defaults.',
  },
  {
    code: 'PARAM_TYPE_NARROWED',
    title: 'Parameter Type Narrowed (Contravariance)',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A parameter now accepts fewer input values than before (for example `string | number` -> `string`).',
    whyItBreaks: 'Function parameters are contravariant: existing callers passing previously allowed types fail TS2345.',
    safeCounterpart: 'Widening parameter types (e.g. `string` -> `string | number`) is caller-safe.',
  },
  {
    code: 'RETURN_TYPE_WIDENED',
    title: 'Return Type Widened (Covariance)',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A function return type or output property expanded to allow new possibilities (for example `string` -> `string | null`).',
    whyItBreaks: 'Return types are covariant: callers expecting the narrower output fail TS2322 / TS18047.',
    safeCounterpart: 'Narrowing return types (e.g. `string | null` -> `string`) is caller-safe.',
  },
  {
    code: 'OVERLOAD_REMOVED',
    title: 'Function Overload Removed',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A previously valid function call signature overload is no longer accepted.',
    whyItBreaks: 'Call sites matching only the removed overload fail TS2769.',
    safeCounterpart: 'Adding new overloads without removing existing compatible signatures.',
  },
  {
    code: 'NEW_REQUIRED_INPUT_PROP',
    title: 'New Required Interface/Object Property',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A required property was added to an exported interface or object type alias.',
    whyItBreaks: 'Consumers constructing objects matching the type or implementing the interface fail TS2741.',
    safeCounterpart: 'Adding new properties on input/options interfaces as optional (`prop?: T`).',
  },
  {
    code: 'ENUM_MEMBER_REMOVED',
    title: 'Enum Member Removed or Renamed',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A member of an exported TypeScript enum was deleted or renamed.',
    whyItBreaks: 'References to `MyEnum.Member` fail compilation with TS2339.',
    safeCounterpart: 'Appending new enum members (avoid changing existing numeric/string values).',
  },
  {
    code: 'TYPE_PARAM_REQUIRED',
    title: 'New Required Generic Type Parameter',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'A new generic `<T>` parameter without a default `= unknown` was added to an exported symbol.',
    whyItBreaks: 'Explicit type instantiations `Foo<string>` fail TS2558 (Expected N type arguments).',
    safeCounterpart: 'Always giving new generic type parameters a default (`<T, U = unknown>`).',
  },
  {
    code: 'TYPE_INCOMPATIBLE',
    title: 'Incompatible Exported Type Definition',
    category: 'TYPE_BREAK',
    severity: 'HIGH',
    requiredBump: 'MAJOR',
    summary: 'The post-change type is not assignable or breaks compatibility with the prior definition.',
    whyItBreaks: 'Consumer variables, subclasses, or type annotations relying on the prior contract fail tsc.',
    safeCounterpart: 'Converting between structurally identical `interface` and `type` shapes preserves compatibility.',
  },
  {
    code: 'ENGINES_NODE_BUMP',
    title: 'engines.node Minimum Raised',
    category: 'RUNTIME_SHIFT',
    severity: 'MEDIUM',
    requiredBump: 'MAJOR',
    summary: 'package.json raised the minimum required Node.js major runtime in `engines.node`.',
    whyItBreaks: 'CI pipelines or production deployments on older LTS Node versions fail engine checks or crash at runtime.',
    safeCounterpart: 'Waiting for a SemVer MAJOR release before dropping older Node LTS engines.',
  },
  {
    code: 'PEER_DEP_MAJOR_BUMP',
    title: 'Peer Dependency Major Bumped',
    category: 'RUNTIME_SHIFT',
    severity: 'MEDIUM',
    requiredBump: 'MAJOR',
    summary: 'A required `peerDependencies` major constraint increased.',
    whyItBreaks: 'npm 7+ / pnpm throw ERESOLVE conflicts for consumers pinned to the previous peer major.',
    safeCounterpart: 'Supporting multi-major peer ranges (`^18.0.0 || ^19.0.0`) within a minor version.',
  },
  {
    code: 'ADDED_EXPORT_IN_PATCH',
    title: 'New Export Added in Patch Release',
    category: 'PATCH_INFO',
    severity: 'INFO',
    requiredBump: 'MINOR',
    summary: 'A new public symbol was introduced in a `x.y.Z` patch bump.',
    whyItBreaks: 'Does not break existing code, though strict SemVer reserves new API surface for minor releases.',
    safeCounterpart: 'Shipping additive features in `x.Y.0` minor releases.',
  },
  {
    code: 'UNVERIFIED_COMPLEX_GENERIC',
    title: 'Unverified Deep Conditional/Mapped Generic',
    category: 'UNVERIFIED',
    severity: 'INFO',
    requiredBump: 'PATCH',
    summary: 'TypeScript hit instantiation depth limits (TS2589) evaluating deeply recursive types.',
    whyItBreaks: 'Flagged transparently as unverified rather than emitting a noisy false positive.',
    safeCounterpart: 'Manual verification via consumer `tsc --noEmit` integration tests.',
  },
];

export const RULE_BY_CODE: Record<string, SemverRuleMeta> = Object.fromEntries(
  SEMVER_RULES.map((r) => [r.code, r]),
);

/** Build a clean `/pkg/...` or `/compare/...` URL path preserving `/` in `@scope/pkg`. */
export function buildPackageRoute(prefix: 'pkg' | 'compare', pkgName: string): string {
  const safeSegments = pkgName
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
  return `/${prefix}/${safeSegments}`;
}
