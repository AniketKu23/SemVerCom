import {
  boolean,
  char,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  alertChannelEnum,
  alertDeliveryStatusEnum,
  analysisStatusEnum,
  auditRiskEnum,
  auditSourceEnum,
  bumpTypeEnum,
  claimProofMethodEnum,
  claimStatusEnum,
  confidenceEnum,
  coverageStatusEnum,
  disputeStatusEnum,
  disputeTypeEnum,
  findingCategoryEnum,
  jobStatusEnum,
  jobTypeEnum,
  leaderboardWindowEnum,
  qualificationStatusEnum,
  requiredBumpEnum,
  resolutionSourceEnum,
  severityEnum,
  severityThresholdEnum,
  userRoleEnum,
} from './enums.js';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

// ==========================================
// Group A: Identity & Workspaces
// ==========================================

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  githubId: text('github_id').notNull().unique(),
  username: text('username').notNull(),
  email: text('email'),
  avatarUrl: text('avatar_url'),
  role: userRoleEnum('role').notNull().default('user'),
  isBlocked: boolean('is_blocked').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const accounts = pgTable('accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  providerId: text('provider_id').notNull(),
  accountId: text('account_id').notNull(),
  accessTokenEncrypted: text('access_token_encrypted'),
  scope: text('scope'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipHash: char('ip_hash', { length: 64 }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

export const workspaces = pgTable('workspaces', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const apiTokens = pgTable('api_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  workspaceId: uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  tokenPrefix: varchar('token_prefix', { length: 16 }).notNull(),
  tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
  scopes: text('scopes').array().notNull(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// Group B: npm Registry & AST Snapshots
// ==========================================

export const npmPackages = pgTable(
  'npm_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull().unique(),
    scope: text('scope'),
    isDefinitelyTyped: boolean('is_definitely_typed').notNull().default(false),
    typesSiblingName: text('types_sibling_name'),
    category: text('category'),
    repositoryUrl: text('repository_url'),
    latestTag: text('latest_tag'),
    etag: text('etag'),
    isFlagship: boolean('is_flagship').notNull().default(false),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('npm_packages_flagship_cat_idx').on(t.isFlagship, t.category)],
);

export const astSnapshots = pgTable('ast_snapshots', {
  id: uuid('id').defaultRandom().primaryKey(),
  surfaceHash: char('surface_hash', { length: 64 }).notNull().unique(),
  compilerVersion: text('compiler_version').notNull(),
  symbolCount: integer('symbol_count').notNull().default(0),
  compressedSurface: bytea('compressed_surface').notNull(),
  uncompressedBytes: integer('uncompressed_bytes').notNull(),
  compressedBytes: integer('compressed_bytes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const packageVersions = pgTable(
  'package_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => npmPackages.id, { onDelete: 'cascade' }),
    version: text('version').notNull(),
    major: integer('major').notNull(),
    minor: integer('minor').notNull(),
    patch: integer('patch').notNull(),
    prerelease: text('prerelease'),
    isZeroMajor: boolean('is_zero_major').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    tarballUrl: text('tarball_url'),
    tarballIntegrity: text('tarball_integrity'),
    compressedBytes: integer('compressed_bytes'),
    dtsFileCount: integer('dts_file_count'),
    surfaceId: uuid('surface_id').references(() => astSnapshots.id),
    analysisStatus: analysisStatusEnum('analysis_status').notNull().default('PENDING'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('pkg_versions_pkg_ver_uniq').on(t.packageId, t.version)],
);

export const packageEntrypoints = pgTable(
  'package_entrypoints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    versionId: uuid('version_id')
      .notNull()
      .references(() => packageVersions.id, { onDelete: 'cascade' }),
    subpath: text('subpath').notNull(),
    resolutionSource: resolutionSourceEnum('resolution_source').notNull(),
    targetDtsPath: text('target_dts_path').notNull(),
    externalImportsJson: jsonb('external_imports_json').$type<string[]>().notNull().default([]),
  },
  (t) => [uniqueIndex('pkg_entrypoints_ver_sub_uniq').on(t.versionId, t.subpath)],
);

export const snapshotManifests = pgTable('snapshot_manifests', {
  versionId: uuid('version_id')
    .primaryKey()
    .references(() => packageVersions.id, { onDelete: 'cascade' }),
  exportsJson: jsonb('exports_json').$type<Record<string, string>>().notNull().default({}),
  enginesNode: text('engines_node'),
  peerDependenciesJson: jsonb('peer_dependencies_json')
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  typesField: text('types_field'),
});

// ==========================================
// Group C: Diffs, Findings, Scores & Disputes
// ==========================================

export const versionPairDiffs = pgTable(
  'version_pair_diffs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => npmPackages.id, { onDelete: 'cascade' }),
    fromVersionId: uuid('from_version_id')
      .notNull()
      .references(() => packageVersions.id, { onDelete: 'cascade' }),
    toVersionId: uuid('to_version_id')
      .notNull()
      .references(() => packageVersions.id, { onDelete: 'cascade' }),
    bumpType: bumpTypeEnum('bump_type').notNull(),
    hasTypeBreak: boolean('has_type_break').notNull().default(false),
    hasManifestBreak: boolean('has_manifest_break').notNull().default(false),
    hasRuntimeShift: boolean('has_runtime_shift').notNull().default(false),
    semverViolation: boolean('semver_violation').notNull().default(false),
    breakingCount: integer('breaking_count').notNull().default(0),
    runtimeShiftCount: integer('runtime_shift_count').notNull().default(0),
    infoCount: integer('info_count').notNull().default(0),
    unverifiedCount: integer('unverified_count').notNull().default(0),
    analyzedAt: timestamp('analyzed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('pair_diffs_pkg_from_to_uniq').on(t.packageId, t.fromVersionId, t.toVersionId),
  ],
);

export const diffFindings = pgTable(
  'diff_findings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    diffId: uuid('diff_id')
      .notNull()
      .references(() => versionPairDiffs.id, { onDelete: 'cascade' }),
    entrypoint: text('entrypoint').notNull(),
    symbolName: text('symbol_name').notNull(),
    symbolKind: text('symbol_kind').notNull(),
    ruleCode: text('rule_code').notNull(),
    category: findingCategoryEnum('category').notNull(),
    severity: severityEnum('severity').notNull(),
    confidence: confidenceEnum('confidence').notNull(),
    requiredBump: requiredBumpEnum('required_bump').notNull(),
    beforeSignature: text('before_signature'),
    afterSignature: text('after_signature'),
    explanation: text('explanation').notNull(),
    reproSnippet: text('repro_snippet'),
    suppressedByDispute: boolean('suppressed_by_dispute').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('diff_findings_diff_cat_sev_idx').on(t.diffId, t.category, t.severity)],
);

export const compatibilityScores = pgTable('compatibility_scores', {
  packageId: uuid('package_id')
    .primaryKey()
    .references(() => npmPackages.id, { onDelete: 'cascade' }),
  strictTransitionsCount: integer('strict_transitions_count').notNull().default(0),
  cleanTransitionsCount: integer('clean_transitions_count').notNull().default(0),
  typeBreakTransitions: integer('type_break_transitions').notNull().default(0),
  manifestBreakTransitions: integer('manifest_break_transitions').notNull().default(0),
  runtimeShiftTransitions: integer('runtime_shift_transitions').notNull().default(0),
  reliabilityScore: numeric('reliability_score', { precision: 5, scale: 2 }),
  qualificationStatus: qualificationStatusEnum('qualification_status').notNull(),
  computedAt: timestamp('computed_at', { withTimezone: true }).defaultNow().notNull(),
});

export const maintainerClaims = pgTable(
  'maintainer_claims',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => npmPackages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    proofMethod: claimProofMethodEnum('proof_method').notNull(),
    proofRef: text('proof_ref').notNull(),
    status: claimStatusEnum('status').notNull().default('PENDING'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('maintainer_claims_pkg_user_uniq').on(t.packageId, t.userId)],
);

export const findingDisputes = pgTable('finding_disputes', {
  id: uuid('id').defaultRandom().primaryKey(),
  findingId: uuid('finding_id')
    .notNull()
    .references(() => diffFindings.id, { onDelete: 'cascade' }),
  claimId: uuid('claim_id')
    .notNull()
    .references(() => maintainerClaims.id, { onDelete: 'cascade' }),
  disputeType: disputeTypeEnum('dispute_type').notNull(),
  rationale: text('rationale').notNull(),
  reproUrl: text('repro_url'),
  status: disputeStatusEnum('status').notNull().default('OPEN'),
  reviewerId: uuid('reviewer_id').references(() => users.id),
  resolutionNote: text('resolution_note'),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// Group D: Audits
// ==========================================

export const lockfileAudits = pgTable(
  'lockfile_audits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }),
    source: auditSourceEnum('source').notNull(),
    inputHash: char('input_hash', { length: 64 }).notNull(),
    totalDeps: integer('total_deps').notNull().default(0),
    riskyInRangeCount: integer('risky_in_range_count').notNull().default(0),
    majorJumpRiskCount: integer('major_jump_risk_count').notNull().default(0),
    uncachedCount: integer('uncached_count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('lockfile_audits_expires_idx').on(t.expiresAt)],
);

export const auditItems = pgTable('audit_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  auditId: uuid('audit_id')
    .notNull()
    .references(() => lockfileAudits.id, { onDelete: 'cascade' }),
  packageName: text('package_name').notNull(),
  declaredRange: text('declared_range').notNull(),
  currentVersion: text('current_version'),
  maxInRangeVersion: text('max_in_range_version'),
  latestVersion: text('latest_version'),
  recommendedSafePin: text('recommended_safe_pin'),
  inRangeRisk: auditRiskEnum('in_range_risk').notNull(),
  coverageStatus: coverageStatusEnum('coverage_status').notNull(),
  linkedDiffId: uuid('linked_diff_id').references(() => versionPairDiffs.id),
});

// ==========================================
// Group E: Async Jobs, Callbacks & Polling
// ==========================================

export const scanJobs = pgTable(
  'scan_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageName: text('package_name').notNull(),
    fromVersion: text('from_version').notNull(),
    toVersion: text('to_version').notNull(),
    jobType: jobTypeEnum('job_type').notNull(),
    status: jobStatusEnum('status').notNull().default('QUEUED'),
    stageDetail: text('stage_detail'),
    dedupKey: text('dedup_key').notNull(),
    callbackNonce: varchar('callback_nonce', { length: 64 }).notNull(),
    ghRunId: text('gh_run_id'),
    attemptCount: integer('attempt_count').notNull().default(0),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    requestedByIpHash: char('requested_by_ip_hash', { length: 64 }),
    requestedByUserId: uuid('requested_by_user_id').references(() => users.id),
    startedAt: timestamp('started_at', { withTimezone: true }),
    heartbeatAt: timestamp('heartbeat_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    durationMs: integer('duration_ms'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('scan_jobs_status_hb_idx').on(t.status, t.heartbeatAt),
    index('scan_jobs_pkg_created_idx').on(t.packageName, t.createdAt),
  ],
);

export const workerCallbacks = pgTable(
  'worker_callbacks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => scanJobs.id, { onDelete: 'cascade' }),
    nonce: varchar('nonce', { length: 64 }).notNull(),
    payloadSha256: char('payload_sha256', { length: 64 }).notNull(),
    status: text('status').notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('worker_callbacks_job_nonce_uniq').on(t.jobId, t.nonce)],
);

export const registryPollCursors = pgTable(
  'registry_poll_cursors',
  {
    packageId: uuid('package_id')
      .primaryKey()
      .references(() => npmPackages.id, { onDelete: 'cascade' }),
    etag: text('etag'),
    lastKnownLatest: text('last_known_latest'),
    priority: integer('priority').notNull().default(1),
    lastPolledAt: timestamp('last_polled_at', { withTimezone: true }),
    nextPollAt: timestamp('next_poll_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('poll_cursors_next_poll_idx').on(t.nextPollAt)],
);

// ==========================================
// Group F: Watchlists, Linked Repos & Alerts
// ==========================================

export const watchlists = pgTable('watchlists', {
  id: uuid('id').defaultRandom().primaryKey(),
  workspaceId: uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  severityThreshold: severityThresholdEnum('severity_threshold').notNull().default('HIGH_ONLY'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    watchlistId: uuid('watchlist_id')
      .notNull()
      .references(() => watchlists.id, { onDelete: 'cascade' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => npmPackages.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('watchlist_items_wl_pkg_uniq').on(t.watchlistId, t.packageId)],
);

export const linkedRepos = pgTable(
  'linked_repos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    repoFullName: text('repo_full_name').notNull(),
    defaultBranch: text('default_branch').notNull().default('main'),
    manifestPath: text('manifest_path').notNull().default('package.json'),
    lastAuditId: uuid('last_audit_id').references(() => lockfileAudits.id),
    lastCommitSha: text('last_commit_sha'),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('linked_repos_ws_repo_path_uniq').on(t.workspaceId, t.repoFullName, t.manifestPath)],
);

export const alertRules = pgTable('alert_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  watchlistId: uuid('watchlist_id')
    .notNull()
    .references(() => watchlists.id, { onDelete: 'cascade' }),
  channel: alertChannelEnum('channel').notNull(),
  target: text('target').notNull(),
  webhookSecretEncrypted: text('webhook_secret_encrypted'),
  isActive: boolean('is_active').notNull().default(true),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const alertDeliveries = pgTable(
  'alert_deliveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => alertRules.id, { onDelete: 'cascade' }),
    diffId: uuid('diff_id')
      .notNull()
      .references(() => versionPairDiffs.id, { onDelete: 'cascade' }),
    status: alertDeliveryStatusEnum('status').notNull().default('PENDING'),
    providerMessageId: text('provider_message_id'),
    errorMessage: text('error_message'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('alert_deliveries_rule_diff_uniq').on(t.ruleId, t.diffId)],
);

// ==========================================
// Group G: Leaderboard, Audit Logs & Blocklist
// ==========================================

export const leaderboardSnapshots = pgTable(
  'leaderboard_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => npmPackages.id, { onDelete: 'cascade' }),
    window: leaderboardWindowEnum('window').notNull(),
    category: text('category'),
    rank: integer('rank').notNull(),
    reliabilityScore: numeric('reliability_score', { precision: 5, scale: 2 }).notNull(),
    cleanRate: numeric('clean_rate', { precision: 5, scale: 2 }).notNull(),
    analyzedCount: integer('analyzed_count').notNull(),
    computedAt: timestamp('computed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('leaderboard_pkg_win_uniq').on(t.packageId, t.window)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    actorIpHash: char('actor_ip_hash', { length: 64 }),
    eventType: text('event_type').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('audit_logs_created_idx').on(t.createdAt),
    index('audit_logs_event_type_idx').on(t.eventType),
  ],
);

export const abuseBlocklist = pgTable('abuse_blocklist', {
  packageName: text('package_name').primaryKey(),
  reason: text('reason').notNull(),
  blockedBy: uuid('blocked_by').references(() => users.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
