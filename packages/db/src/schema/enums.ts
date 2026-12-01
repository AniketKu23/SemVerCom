import { pgEnum } from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['user', 'admin']);
export const analysisStatusEnum = pgEnum('analysis_status', [
  'PENDING',
  'ANALYZED',
  'NO_TYPES',
  'SKIPPED_LIMIT',
  'FAILED',
]);
export const resolutionSourceEnum = pgEnum('resolution_source', [
  'exports_types',
  'exports_import',
  'exports_require',
  'legacy_types',
  'types_versions',
]);
export const bumpTypeEnum = pgEnum('bump_type', [
  'MAJOR',
  'MINOR',
  'PATCH',
  'PRERELEASE',
  'DOWNGRADE',
]);
export const findingCategoryEnum = pgEnum('finding_category', [
  'TYPE_BREAK',
  'MANIFEST_BREAK',
  'RUNTIME_SHIFT',
  'PATCH_INFO',
  'UNVERIFIED',
]);
export const severityEnum = pgEnum('severity', ['HIGH', 'MEDIUM', 'INFO']);
export const confidenceEnum = pgEnum('confidence', ['HIGH', 'MEDIUM', 'HEURISTIC']);
export const requiredBumpEnum = pgEnum('required_bump', ['MAJOR', 'MINOR', 'PATCH']);
export const qualificationStatusEnum = pgEnum('qualification_status', [
  'QUALIFIED',
  'INSUFFICIENT_HISTORY',
  'PRE_1_0_ONLY',
  'DEFINITELY_TYPED',
]);
export const claimProofMethodEnum = pgEnum('claim_proof_method', [
  'GITHUB_REPO_ADMIN',
  'NPM_PROVENANCE',
  'ADMIN_MANUAL',
]);
export const claimStatusEnum = pgEnum('claim_status', ['PENDING', 'VERIFIED', 'REJECTED']);
export const disputeTypeEnum = pgEnum('dispute_type', [
  'FALSE_POSITIVE_GENERIC',
  'INTENTIONAL_BUGFIX',
  'INTERNAL_API_ONLY',
  'CONTEXT_NOTE',
]);
export const disputeStatusEnum = pgEnum('dispute_status', [
  'OPEN',
  'UNDER_REVIEW',
  'ACCEPTED_FALSE_POSITIVE',
  'UPHELD',
]);
export const auditSourceEnum = pgEnum('audit_source', [
  'PASTE_PACKAGE_JSON',
  'PASTE_LOCKFILE',
  'GITHUB_SYNC',
  'GITHUB_PR',
]);
export const auditRiskEnum = pgEnum('audit_risk', [
  'SAFE',
  'TYPE_BREAK',
  'MANIFEST_BREAK',
  'RUNTIME_SHIFT',
  'UNANALYZED',
  'SKIPPED',
]);
export const coverageStatusEnum = pgEnum('coverage_status', ['FULL', 'PARTIAL', 'NONE']);
export const jobTypeEnum = pgEnum('job_type', [
  'SINGLE_PAIR',
  'BATCH_AUDIT',
  'WATCH_POLL',
  'FLAGSHIP_SEED',
]);
export const jobStatusEnum = pgEnum('job_status', [
  'QUEUED',
  'DISPATCHED',
  'FETCHING_TARBALL',
  'PARSING_AST',
  'DIFFING_TYPES',
  'COMPLETED',
  'FAILED_RETRYABLE',
  'FAILED_TERMINAL',
  'FAILED_TIMEOUT',
  'DEAD_LETTER',
]);
export const severityThresholdEnum = pgEnum('severity_threshold', [
  'HIGH_ONLY',
  'HIGH_AND_MANIFEST',
  'ALL',
]);
export const alertChannelEnum = pgEnum('alert_channel', ['RESEND_EMAIL', 'WEBHOOK']);
export const alertDeliveryStatusEnum = pgEnum('alert_delivery_status', [
  'PENDING',
  'SENT',
  'FAILED',
  'QUOTA_DEFERRED',
]);
export const leaderboardWindowEnum = pgEnum('leaderboard_window', ['6M', '12M', 'ALL']);
