import { z } from 'zod';

export const ScanRequestSchema = z.object({
  packageName: z.string().min(1).max(214),
  fromVersion: z.string().min(1).max(64),
  toVersion: z.string().min(1).max(64),
});

export const CreateAuditRequestSchema = z.object({
  content: z.string().min(1),
  format: z
    .enum(['auto', 'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'])
    .optional(),
});

export const UuidSchema = z.string().uuid();

export function isUuid(value: string): boolean {
  return UuidSchema.safeParse(value).success;
}

export const CreateApiTokenSchema = z.object({
  name: z.string().min(1).max(80),
  scopes: z.array(z.enum(['pr:check', 'audit:write', 'watchlist:read'])).min(1),
});

export const CreateWatchlistSchema = z.object({
  name: z.string().min(1).max(80),
  severityThreshold: z.enum(['HIGH_ONLY', 'HIGH_AND_MANIFEST', 'ALL']).default('HIGH_ONLY'),
});

export const AddWatchlistPackageSchema = z.object({
  packageName: z.string().min(1).max(214),
});

export const CreateAlertRuleSchema = z.object({
  channel: z.enum(['RESEND_EMAIL', 'WEBHOOK']),
  target: z.string().min(3).max(500),
  webhookSecret: z.string().min(8).max(256).optional(),
});

export const LinkRepoSchema = z.object({
  repoFullName: z.string().regex(/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/),
  defaultBranch: z.string().min(1).max(100).default('main'),
  manifestPath: z.string().min(1).max(256).default('package.json'),
});

export const PrCheckBumpSchema = z.object({
  packageName: z.string().min(1).max(214),
  fromVersion: z.string().min(1).max(64),
  toVersion: z.string().min(1).max(64),
});

export const PrCheckRequestSchema = z.object({
  repository: z.string().max(200).optional(),
  prNumber: z.number().int().positive().optional(),
  bumps: z.array(PrCheckBumpSchema).min(1).max(50),
});

export const CreateClaimSchema = z.object({
  packageName: z.string().min(1).max(214),
  repoFullName: z.string().regex(/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/),
});

export const CreateDisputeSchema = z.object({
  findingId: z.string().uuid(),
  disputeType: z.enum([
    'FALSE_POSITIVE_GENERIC',
    'INTENTIONAL_BUGFIX',
    'INTERNAL_API_ONLY',
    'CONTEXT_NOTE',
  ]),
  rationale: z.string().min(10).max(2000),
  reproUrl: z.string().url().optional(),
});

export const ResolveDisputeSchema = z.object({
  decision: z.enum(['ACCEPTED_FALSE_POSITIVE', 'UPHELD']),
  resolutionNote: z.string().min(3).max(1000).optional(),
});

export const BlocklistEntrySchema = z.object({
  packageName: z.string().min(1).max(214),
  reason: z.string().min(3).max(500),
});

export const WorkerProgressSchema = z.object({
  jobId: z.string().uuid(),
  status: z.enum(['FETCHING_TARBALL', 'PARSING_AST', 'DIFFING_TYPES']),
  stageDetail: z.string().max(240).optional(),
});

export const WorkerSnapshotInputSchema = z.object({
  entrypoint: z.string(),
  dtsPath: z.string(),
  resolutionSource: z.enum([
    'exports_types',
    'exports_import',
    'exports_require',
    'legacy_types',
    'types_versions',
  ]),
  symbolCount: z.number().int().nonnegative(),
  externalImports: z.array(z.string()),
  surfaceHash: z.string().length(64),
  uncompressedBytes: z.number().int().nonnegative(),
  compressedBytes: z.number().int().nonnegative(),
  compressedSurfaceBase64: z.string(),
});

export const WorkerFindingInputSchema = z.object({
  entrypoint: z.string(),
  symbolName: z.string(),
  symbolKind: z.string(),
  ruleCode: z.string(),
  category: z.enum(['TYPE_BREAK', 'MANIFEST_BREAK', 'RUNTIME_SHIFT', 'PATCH_INFO', 'UNVERIFIED']),
  severity: z.enum(['HIGH', 'MEDIUM', 'INFO']),
  confidence: z.enum(['HIGH', 'MEDIUM', 'HEURISTIC']),
  requiredBump: z.enum(['MAJOR', 'MINOR', 'PATCH']),
  beforeSignature: z.string().optional(),
  afterSignature: z.string().optional(),
  explanation: z.string(),
  reproSnippet: z.string().optional(),
});

export const WorkerManifestInputSchema = z.object({
  exportsMap: z.record(z.string()),
  enginesNode: z.string().nullable(),
  peerDependencies: z.record(z.string()),
  typesField: z.string().nullable(),
});

export const WorkerCallbackSchema = z.object({
  jobId: z.string().uuid(),
  status: z.enum(['COMPLETED', 'FAILED_RETRYABLE', 'FAILED_TERMINAL', 'SKIPPED_LIMIT']),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  compilerVersion: z.string().optional(),
  pkgName: z.string(),
  fromVersion: z.string(),
  toVersion: z.string(),
  bumpType: z.enum(['MAJOR', 'MINOR', 'PATCH', 'PRERELEASE', 'DOWNGRADE']).optional(),
  hasTypeBreak: z.boolean().optional(),
  hasManifestBreak: z.boolean().optional(),
  hasRuntimeShift: z.boolean().optional(),
  semverViolation: z.boolean().optional(),
  counts: z
    .object({
      breaking: z.number().int().nonnegative(),
      runtimeShift: z.number().int().nonnegative(),
      info: z.number().int().nonnegative(),
      unverified: z.number().int().nonnegative(),
    })
    .optional(),
  fromManifest: WorkerManifestInputSchema.optional(),
  toManifest: WorkerManifestInputSchema.optional(),
  fromSurfaces: z.array(WorkerSnapshotInputSchema).optional(),
  toSurfaces: z.array(WorkerSnapshotInputSchema).optional(),
  findings: z.array(WorkerFindingInputSchema).optional(),
});

export type WorkerCallbackPayload = z.infer<typeof WorkerCallbackSchema>;
export type WorkerProgressPayload = z.infer<typeof WorkerProgressSchema>;
export type WorkerSnapshotInput = z.infer<typeof WorkerSnapshotInputSchema>;
