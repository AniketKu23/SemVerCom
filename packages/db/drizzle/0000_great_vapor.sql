CREATE TYPE "public"."alert_channel" AS ENUM('RESEND_EMAIL', 'WEBHOOK');--> statement-breakpoint
CREATE TYPE "public"."alert_delivery_status" AS ENUM('PENDING', 'SENT', 'FAILED', 'QUOTA_DEFERRED');--> statement-breakpoint
CREATE TYPE "public"."analysis_status" AS ENUM('PENDING', 'ANALYZED', 'NO_TYPES', 'SKIPPED_LIMIT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."audit_risk" AS ENUM('SAFE', 'TYPE_BREAK', 'MANIFEST_BREAK', 'RUNTIME_SHIFT', 'UNANALYZED', 'SKIPPED');--> statement-breakpoint
CREATE TYPE "public"."audit_source" AS ENUM('PASTE_PACKAGE_JSON', 'PASTE_LOCKFILE', 'GITHUB_SYNC', 'GITHUB_PR');--> statement-breakpoint
CREATE TYPE "public"."bump_type" AS ENUM('MAJOR', 'MINOR', 'PATCH', 'PRERELEASE', 'DOWNGRADE');--> statement-breakpoint
CREATE TYPE "public"."claim_proof_method" AS ENUM('GITHUB_REPO_ADMIN', 'NPM_PROVENANCE', 'ADMIN_MANUAL');--> statement-breakpoint
CREATE TYPE "public"."claim_status" AS ENUM('PENDING', 'VERIFIED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."confidence" AS ENUM('HIGH', 'MEDIUM', 'HEURISTIC');--> statement-breakpoint
CREATE TYPE "public"."coverage_status" AS ENUM('FULL', 'PARTIAL', 'NONE');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('OPEN', 'UNDER_REVIEW', 'ACCEPTED_FALSE_POSITIVE', 'UPHELD');--> statement-breakpoint
CREATE TYPE "public"."dispute_type" AS ENUM('FALSE_POSITIVE_GENERIC', 'INTENTIONAL_BUGFIX', 'INTERNAL_API_ONLY', 'CONTEXT_NOTE');--> statement-breakpoint
CREATE TYPE "public"."finding_category" AS ENUM('TYPE_BREAK', 'MANIFEST_BREAK', 'RUNTIME_SHIFT', 'PATCH_INFO', 'UNVERIFIED');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('QUEUED', 'DISPATCHED', 'FETCHING_TARBALL', 'PARSING_AST', 'DIFFING_TYPES', 'COMPLETED', 'FAILED_RETRYABLE', 'FAILED_TERMINAL', 'FAILED_TIMEOUT', 'DEAD_LETTER');--> statement-breakpoint
CREATE TYPE "public"."job_type" AS ENUM('SINGLE_PAIR', 'BATCH_AUDIT', 'WATCH_POLL', 'FLAGSHIP_SEED');--> statement-breakpoint
CREATE TYPE "public"."leaderboard_window" AS ENUM('6M', '12M', 'ALL');--> statement-breakpoint
CREATE TYPE "public"."qualification_status" AS ENUM('QUALIFIED', 'INSUFFICIENT_HISTORY', 'PRE_1_0_ONLY', 'DEFINITELY_TYPED');--> statement-breakpoint
CREATE TYPE "public"."required_bump" AS ENUM('MAJOR', 'MINOR', 'PATCH');--> statement-breakpoint
CREATE TYPE "public"."resolution_source" AS ENUM('exports_types', 'exports_import', 'exports_require', 'legacy_types', 'types_versions');--> statement-breakpoint
CREATE TYPE "public"."severity" AS ENUM('HIGH', 'MEDIUM', 'INFO');--> statement-breakpoint
CREATE TYPE "public"."severity_threshold" AS ENUM('HIGH_ONLY', 'HIGH_AND_MANIFEST', 'ALL');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "abuse_blocklist" (
	"package_name" text PRIMARY KEY NOT NULL,
	"reason" text NOT NULL,
	"blocked_by" uuid,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider_id" text NOT NULL,
	"account_id" text NOT NULL,
	"access_token_encrypted" text,
	"scope" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_id" uuid NOT NULL,
	"diff_id" uuid NOT NULL,
	"status" "alert_delivery_status" DEFAULT 'PENDING' NOT NULL,
	"provider_message_id" text,
	"error_message" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"watchlist_id" uuid NOT NULL,
	"channel" "alert_channel" NOT NULL,
	"target" text NOT NULL,
	"webhook_secret_encrypted" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "api_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"token_prefix" varchar(16) NOT NULL,
	"token_hash" char(64) NOT NULL,
	"scopes" text[] NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "ast_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"surface_hash" char(64) NOT NULL,
	"compiler_version" text NOT NULL,
	"symbol_count" integer DEFAULT 0 NOT NULL,
	"compressed_surface" "bytea" NOT NULL,
	"uncompressed_bytes" integer NOT NULL,
	"compressed_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ast_snapshots_surface_hash_unique" UNIQUE("surface_hash")
);
--> statement-breakpoint
CREATE TABLE "audit_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"audit_id" uuid NOT NULL,
	"package_name" text NOT NULL,
	"declared_range" text NOT NULL,
	"current_version" text,
	"max_in_range_version" text,
	"latest_version" text,
	"recommended_safe_pin" text,
	"in_range_risk" "audit_risk" NOT NULL,
	"coverage_status" "coverage_status" NOT NULL,
	"linked_diff_id" uuid
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"actor_ip_hash" char(64),
	"event_type" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"metadata_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compatibility_scores" (
	"package_id" uuid PRIMARY KEY NOT NULL,
	"strict_transitions_count" integer DEFAULT 0 NOT NULL,
	"clean_transitions_count" integer DEFAULT 0 NOT NULL,
	"type_break_transitions" integer DEFAULT 0 NOT NULL,
	"manifest_break_transitions" integer DEFAULT 0 NOT NULL,
	"runtime_shift_transitions" integer DEFAULT 0 NOT NULL,
	"reliability_score" numeric(5, 2),
	"qualification_status" "qualification_status" NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "diff_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diff_id" uuid NOT NULL,
	"entrypoint" text NOT NULL,
	"symbol_name" text NOT NULL,
	"symbol_kind" text NOT NULL,
	"rule_code" text NOT NULL,
	"category" "finding_category" NOT NULL,
	"severity" "severity" NOT NULL,
	"confidence" "confidence" NOT NULL,
	"required_bump" "required_bump" NOT NULL,
	"before_signature" text,
	"after_signature" text,
	"explanation" text NOT NULL,
	"repro_snippet" text,
	"suppressed_by_dispute" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "finding_disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"finding_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"dispute_type" "dispute_type" NOT NULL,
	"rationale" text NOT NULL,
	"repro_url" text,
	"status" "dispute_status" DEFAULT 'OPEN' NOT NULL,
	"reviewer_id" uuid,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaderboard_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"window" "leaderboard_window" NOT NULL,
	"category" text,
	"rank" integer NOT NULL,
	"reliability_score" numeric(5, 2) NOT NULL,
	"clean_rate" numeric(5, 2) NOT NULL,
	"analyzed_count" integer NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "linked_repos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"repo_full_name" text NOT NULL,
	"default_branch" text DEFAULT 'main' NOT NULL,
	"manifest_path" text DEFAULT 'package.json' NOT NULL,
	"last_audit_id" uuid,
	"last_commit_sha" text,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lockfile_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"source" "audit_source" NOT NULL,
	"input_hash" char(64) NOT NULL,
	"total_deps" integer DEFAULT 0 NOT NULL,
	"risky_in_range_count" integer DEFAULT 0 NOT NULL,
	"major_jump_risk_count" integer DEFAULT 0 NOT NULL,
	"uncached_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "maintainer_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"proof_method" "claim_proof_method" NOT NULL,
	"proof_ref" text NOT NULL,
	"status" "claim_status" DEFAULT 'PENDING' NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "npm_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"scope" text,
	"is_definitely_typed" boolean DEFAULT false NOT NULL,
	"types_sibling_name" text,
	"category" text,
	"repository_url" text,
	"latest_tag" text,
	"etag" text,
	"is_flagship" boolean DEFAULT false NOT NULL,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "npm_packages_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "package_entrypoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"subpath" text NOT NULL,
	"resolution_source" "resolution_source" NOT NULL,
	"target_dts_path" text NOT NULL,
	"external_imports_json" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "package_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"version" text NOT NULL,
	"major" integer NOT NULL,
	"minor" integer NOT NULL,
	"patch" integer NOT NULL,
	"prerelease" text,
	"is_zero_major" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"tarball_url" text,
	"tarball_integrity" text,
	"compressed_bytes" integer,
	"dts_file_count" integer,
	"surface_id" uuid,
	"analysis_status" "analysis_status" DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registry_poll_cursors" (
	"package_id" uuid PRIMARY KEY NOT NULL,
	"etag" text,
	"last_known_latest" text,
	"priority" integer DEFAULT 1 NOT NULL,
	"last_polled_at" timestamp with time zone,
	"next_poll_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scan_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_name" text NOT NULL,
	"from_version" text NOT NULL,
	"to_version" text NOT NULL,
	"job_type" "job_type" NOT NULL,
	"status" "job_status" DEFAULT 'QUEUED' NOT NULL,
	"stage_detail" text,
	"dedup_key" text NOT NULL,
	"callback_nonce" char(32) NOT NULL,
	"gh_run_id" text,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"error_message" text,
	"requested_by_ip_hash" char(64),
	"requested_by_user_id" uuid,
	"started_at" timestamp with time zone,
	"heartbeat_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"duration_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_hash" char(64),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "snapshot_manifests" (
	"version_id" uuid PRIMARY KEY NOT NULL,
	"exports_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"engines_node" text,
	"peer_dependencies_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"types_field" text
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"github_id" text NOT NULL,
	"username" text NOT NULL,
	"email" text,
	"avatar_url" text,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"is_blocked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_github_id_unique" UNIQUE("github_id")
);
--> statement-breakpoint
CREATE TABLE "version_pair_diffs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"from_version_id" uuid NOT NULL,
	"to_version_id" uuid NOT NULL,
	"bump_type" "bump_type" NOT NULL,
	"has_type_break" boolean DEFAULT false NOT NULL,
	"has_manifest_break" boolean DEFAULT false NOT NULL,
	"has_runtime_shift" boolean DEFAULT false NOT NULL,
	"semver_violation" boolean DEFAULT false NOT NULL,
	"breaking_count" integer DEFAULT 0 NOT NULL,
	"runtime_shift_count" integer DEFAULT 0 NOT NULL,
	"info_count" integer DEFAULT 0 NOT NULL,
	"unverified_count" integer DEFAULT 0 NOT NULL,
	"analyzed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watchlist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"watchlist_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watchlists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"severity_threshold" "severity_threshold" DEFAULT 'HIGH_ONLY' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "worker_callbacks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"nonce" char(32) NOT NULL,
	"payload_sha256" char(64) NOT NULL,
	"status" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "abuse_blocklist" ADD CONSTRAINT "abuse_blocklist_blocked_by_users_id_fk" FOREIGN KEY ("blocked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_deliveries" ADD CONSTRAINT "alert_deliveries_rule_id_alert_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."alert_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_deliveries" ADD CONSTRAINT "alert_deliveries_diff_id_version_pair_diffs_id_fk" FOREIGN KEY ("diff_id") REFERENCES "public"."version_pair_diffs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_watchlist_id_watchlists_id_fk" FOREIGN KEY ("watchlist_id") REFERENCES "public"."watchlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_items" ADD CONSTRAINT "audit_items_audit_id_lockfile_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."lockfile_audits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_items" ADD CONSTRAINT "audit_items_linked_diff_id_version_pair_diffs_id_fk" FOREIGN KEY ("linked_diff_id") REFERENCES "public"."version_pair_diffs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compatibility_scores" ADD CONSTRAINT "compatibility_scores_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diff_findings" ADD CONSTRAINT "diff_findings_diff_id_version_pair_diffs_id_fk" FOREIGN KEY ("diff_id") REFERENCES "public"."version_pair_diffs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_disputes" ADD CONSTRAINT "finding_disputes_finding_id_diff_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."diff_findings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_disputes" ADD CONSTRAINT "finding_disputes_claim_id_maintainer_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."maintainer_claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_disputes" ADD CONSTRAINT "finding_disputes_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_snapshots" ADD CONSTRAINT "leaderboard_snapshots_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linked_repos" ADD CONSTRAINT "linked_repos_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linked_repos" ADD CONSTRAINT "linked_repos_last_audit_id_lockfile_audits_id_fk" FOREIGN KEY ("last_audit_id") REFERENCES "public"."lockfile_audits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lockfile_audits" ADD CONSTRAINT "lockfile_audits_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintainer_claims" ADD CONSTRAINT "maintainer_claims_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "maintainer_claims" ADD CONSTRAINT "maintainer_claims_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_entrypoints" ADD CONSTRAINT "package_entrypoints_version_id_package_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."package_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_versions" ADD CONSTRAINT "package_versions_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_versions" ADD CONSTRAINT "package_versions_surface_id_ast_snapshots_id_fk" FOREIGN KEY ("surface_id") REFERENCES "public"."ast_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registry_poll_cursors" ADD CONSTRAINT "registry_poll_cursors_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_jobs" ADD CONSTRAINT "scan_jobs_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_manifests" ADD CONSTRAINT "snapshot_manifests_version_id_package_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."package_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_pair_diffs" ADD CONSTRAINT "version_pair_diffs_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_pair_diffs" ADD CONSTRAINT "version_pair_diffs_from_version_id_package_versions_id_fk" FOREIGN KEY ("from_version_id") REFERENCES "public"."package_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_pair_diffs" ADD CONSTRAINT "version_pair_diffs_to_version_id_package_versions_id_fk" FOREIGN KEY ("to_version_id") REFERENCES "public"."package_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_watchlist_id_watchlists_id_fk" FOREIGN KEY ("watchlist_id") REFERENCES "public"."watchlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_package_id_npm_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."npm_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlists" ADD CONSTRAINT "watchlists_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_callbacks" ADD CONSTRAINT "worker_callbacks_job_id_scan_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."scan_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alert_deliveries_rule_diff_uniq" ON "alert_deliveries" USING btree ("rule_id","diff_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_event_type_idx" ON "audit_logs" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "diff_findings_diff_cat_sev_idx" ON "diff_findings" USING btree ("diff_id","category","severity");--> statement-breakpoint
CREATE UNIQUE INDEX "leaderboard_pkg_win_uniq" ON "leaderboard_snapshots" USING btree ("package_id","window");--> statement-breakpoint
CREATE UNIQUE INDEX "linked_repos_ws_repo_path_uniq" ON "linked_repos" USING btree ("workspace_id","repo_full_name","manifest_path");--> statement-breakpoint
CREATE INDEX "lockfile_audits_expires_idx" ON "lockfile_audits" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "maintainer_claims_pkg_user_uniq" ON "maintainer_claims" USING btree ("package_id","user_id");--> statement-breakpoint
CREATE INDEX "npm_packages_flagship_cat_idx" ON "npm_packages" USING btree ("is_flagship","category");--> statement-breakpoint
CREATE UNIQUE INDEX "pkg_entrypoints_ver_sub_uniq" ON "package_entrypoints" USING btree ("version_id","subpath");--> statement-breakpoint
CREATE UNIQUE INDEX "pkg_versions_pkg_ver_uniq" ON "package_versions" USING btree ("package_id","version");--> statement-breakpoint
CREATE INDEX "poll_cursors_next_poll_idx" ON "registry_poll_cursors" USING btree ("next_poll_at");--> statement-breakpoint
CREATE INDEX "scan_jobs_status_hb_idx" ON "scan_jobs" USING btree ("status","heartbeat_at");--> statement-breakpoint
CREATE INDEX "scan_jobs_pkg_created_idx" ON "scan_jobs" USING btree ("package_name","created_at");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pair_diffs_pkg_from_to_uniq" ON "version_pair_diffs" USING btree ("package_id","from_version_id","to_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_items_wl_pkg_uniq" ON "watchlist_items" USING btree ("watchlist_id","package_id");--> statement-breakpoint
CREATE UNIQUE INDEX "worker_callbacks_job_nonce_uniq" ON "worker_callbacks" USING btree ("job_id","nonce");