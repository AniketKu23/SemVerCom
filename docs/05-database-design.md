# Document 5 — Complete Database Design

**Database Engine:** PostgreSQL 16 (Neon Free Tier — `1 GB` Storage, `100 CU-hours/mo`)  
**ORM:** Drizzle ORM (`packages/db`)  
**Cross-References:** [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [04-system-architecture.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/04-system-architecture.md)

---

## 6.1 Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ accounts : has
    users ||--o{ sessions : has
    users ||--o{ workspaces : owns
    workspaces ||--o{ api_tokens : issues
    workspaces ||--o{ watchlists : owns
    workspaces ||--o{ linked_repos : connects
    workspaces ||--o{ lockfile_audits : saves

    npm_packages ||--o{ package_versions : publishes
    npm_packages ||--o{ maintainer_claims : verified_by
    npm_packages ||--o{ compatibility_scores : scored_in
    npm_packages ||--o| registry_poll_cursors : polled_via

    package_versions ||--o{ package_entrypoints : resolves
    package_versions }o--|| ast_snapshots : references_surface
    package_versions ||--o| snapshot_manifests : captures

    npm_packages ||--o{ version_pair_diffs : has_diffs
    version_pair_diffs ||--o{ diff_findings : contains
    diff_findings ||--o{ finding_disputes : disputed_by

    lockfile_audits ||--o{ audit_items : breaks_down
    scan_jobs ||--o{ worker_callbacks : logs_receipt
    watchlists ||--o{ watchlist_items : tracks
    watchlists ||--o{ alert_rules : configures
    alert_rules ||--o{ alert_deliveries : triggers
    npm_packages ||--o{ leaderboard_snapshots : ranked_in
```

---

## 6.2 Complete Table Catalogue (27 Entities)

### Group A: Identity & Workspaces
1. **`users`**: `id` (uuid PK), `github_id` (text unique not null), `username` (text not null), `email` (text), `avatar_url` (text), `role` (enum `'user' | 'admin'` default `'user'`), `is_blocked` (boolean default false), `created_at`, `updated_at`.
2. **`accounts`**: Better Auth OAuth account link (`id` PK, `user_id` FK -> `users.id` cascade, `provider_id`, `account_id`, `access_token_encrypted`, `scope`, `created_at`).
3. **`sessions`**: `id` (PK), `user_id` FK -> `users.id` cascade, `token` (unique), `expires_at`, `ip_hash`, `user_agent`, `created_at`. Index on `(user_id)`, `(expires_at)`.
4. **`workspaces`**: `id` (uuid PK), `owner_id` FK -> `users.id` cascade, `name` (text), `slug` (text unique), `created_at`.
5. **`api_tokens`**: `id` (uuid PK), `workspace_id` FK -> `workspaces.id` cascade, `name` (text), `token_prefix` (varchar(16)), `token_hash` (char(64) unique), `scopes` (text[]), `last_used_at`, `revoked_at`, `created_at`.

### Group B: npm Registry & Content-Addressed AST Snapshots
6. **`npm_packages`**: `id` (uuid PK), `name` (text unique not null), `scope` (text nullable), `is_definitely_typed` (boolean), `types_sibling_name` (text nullable), `category` (text nullable), `repository_url` (text nullable), `latest_tag` (text), `etag` (text), `is_flagship` (boolean default false), `last_synced_at`, `created_at`. Index on `(name)`, `(is_flagship, category)`.
7. **`package_versions`**: `id` (uuid PK), `package_id` FK -> `npm_packages.id` cascade, `version` (text not null), `major` (int), `minor` (int), `patch` (int), `prerelease` (text nullable), `is_zero_major` (boolean), `published_at` (timestamptz), `tarball_url` (text), `tarball_integrity` (text), `compressed_bytes` (int), `dts_file_count` (int), `surface_id` FK -> `ast_snapshots.id` nullable, `analysis_status` (enum `'PENDING' | 'ANALYZED' | 'NO_TYPES' | 'SKIPPED_LIMIT' | 'FAILED'`), `created_at`. Unique `(package_id, version)`.
8. **`package_entrypoints`**: `id` (uuid PK), `version_id` FK -> `package_versions.id` cascade, `subpath` (text not null, e.g. `.`, `./client`), `resolution_source` (enum `'exports_types' | 'exports_import' | 'exports_require' | 'legacy_types' | 'types_versions'`), `target_dts_path` (text), `external_imports_json` (jsonb). Unique `(version_id, subpath)`.
9. **`ast_snapshots`** *(Content-Addressed Deduplication)*: `id` (uuid PK), `surface_hash` (char(64) unique not null), `compiler_version` (text not null), `symbol_count` (int), `compressed_surface` (bytea not null — gzipped canonical exported symbol JSON), `uncompressed_bytes` (int), `compressed_bytes` (int), `created_at`.
10. **`snapshot_manifests`**: `version_id` (uuid PK, FK -> `package_versions.id` cascade), `exports_json` (jsonb), `engines_node` (text nullable), `peer_dependencies_json` (jsonb), `types_field` (text nullable).

### Group C: Diffs, Findings, Scores & Disputes
11. **`version_pair_diffs`**: `id` (uuid PK), `package_id` FK -> `npm_packages.id` cascade, `from_version_id` FK -> `package_versions.id`, `to_version_id` FK -> `package_versions.id`, `bump_type` (enum `'MAJOR' | 'MINOR' | 'PATCH' | 'PRERELEASE' | 'DOWNGRADE'`), `has_type_break` (boolean), `has_manifest_break` (boolean), `has_runtime_shift` (boolean), `semver_violation` (boolean), `breaking_count` (int), `runtime_shift_count` (int), `info_count` (int), `unverified_count` (int), `analyzed_at` (timestamptz). Unique `(package_id, from_version_id, to_version_id)`.
12. **`diff_findings`**: `id` (uuid PK), `diff_id` FK -> `version_pair_diffs.id` cascade, `entrypoint` (text), `symbol_name` (text), `symbol_kind` (text), `rule_code` (text), `category` (enum `'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'PATCH_INFO' | 'UNVERIFIED'`), `severity` (enum `'HIGH' | 'MEDIUM' | 'INFO'`), `confidence` (enum `'HIGH' | 'MEDIUM' | 'HEURISTIC'`), `required_bump` (enum `'MAJOR' | 'MINOR' | 'PATCH'`), `before_signature` (text nullable), `after_signature` (text nullable), `explanation` (text not null), `repro_snippet` (text nullable), `suppressed_by_dispute` (boolean default false), `created_at`. Index on `(diff_id, category, severity)`.
13. **`compatibility_scores`**: `package_id` (uuid PK, FK -> `npm_packages.id` cascade), `strict_transitions_count` (int), `clean_transitions_count` (int), `type_break_transitions` (int), `manifest_break_transitions` (int), `runtime_shift_transitions` (int), `reliability_score` (numeric(5,2) nullable — null if `< 5` strict transitions), `qualification_status` (enum `'QUALIFIED' | 'INSUFFICIENT_HISTORY' | 'PRE_1_0_ONLY' | 'DEFINITELY_TYPED'`), `computed_at` (timestamptz).
14. **`maintainer_claims`**: `id` (uuid PK), `package_id` FK -> `npm_packages.id` cascade, `user_id` FK -> `users.id` cascade, `proof_method` (enum `'GITHUB_REPO_ADMIN' | 'NPM_PROVENANCE' | 'ADMIN_MANUAL'`), `proof_ref` (text), `status` (enum `'PENDING' | 'VERIFIED' | 'REJECTED'`), `verified_at`, `created_at`. Unique `(package_id, user_id)`.
15. **`finding_disputes`**: `id` (uuid PK), `finding_id` FK -> `diff_findings.id` cascade, `claim_id` FK -> `maintainer_claims.id`, `dispute_type` (enum `'FALSE_POSITIVE_GENERIC' | 'INTENTIONAL_BUGFIX' | 'INTERNAL_API_ONLY' | 'CONTEXT_NOTE'`), `rationale` (text), `repro_url` (text nullable), `status` (enum `'OPEN' | 'UNDER_REVIEW' | 'ACCEPTED_FALSE_POSITIVE' | 'UPHELD'`), `reviewer_id` FK -> `users.id` nullable, `resolution_note` (text nullable), `resolved_at`, `created_at`.

### Group D: Audits
16. **`lockfile_audits`**: `id` (uuid PK), `workspace_id` FK -> `workspaces.id` nullable (null = anonymous), `source` (enum `'PASTE_PACKAGE_JSON' | 'PASTE_LOCKFILE' | 'GITHUB_SYNC' | 'GITHUB_PR'`), `input_hash` (char(64)), `total_deps` (int), `risky_in_range_count` (int), `major_jump_risk_count` (int), `uncached_count` (int), `expires_at` (timestamptz nullable — `now() + 30 days` for anonymous), `created_at`. Index on `(expires_at)`.
17. **`audit_items`**: `id` (uuid PK), `audit_id` FK -> `lockfile_audits.id` cascade, `package_name` (text), `declared_range` (text), `current_version` (text nullable), `max_in_range_version` (text nullable), `latest_version` (text nullable), `recommended_safe_pin` (text nullable), `in_range_risk` (enum `'SAFE' | 'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'UNANALYZED' | 'SKIPPED'`), `coverage_status` (enum `'FULL' | 'PARTIAL' | 'NONE'`), `linked_diff_id` FK -> `version_pair_diffs.id` nullable.

### Group E: Async Jobs, Callbacks & Polling
18. **`scan_jobs`**: `id` (uuid PK), `package_name` (text), `from_version` (text), `to_version` (text), `job_type` (enum `'SINGLE_PAIR' | 'BATCH_AUDIT' | 'WATCH_POLL' | 'FLAGSHIP_SEED'`), `status` (enum `'QUEUED' | 'DISPATCHED' | 'FETCHING_TARBALL' | 'PARSING_AST' | 'DIFFING_TYPES' | 'COMPLETED' | 'FAILED_RETRYABLE' | 'FAILED_TERMINAL' | 'FAILED_TIMEOUT' | 'DEAD_LETTER'`), `stage_detail` (text nullable), `dedup_key` (text), `callback_nonce` (char(32)), `gh_run_id` (text nullable), `attempt_count` (int default 0), `error_code` (text nullable), `error_message` (text nullable), `requested_by_ip_hash` (char(64) nullable), `requested_by_user_id` FK -> `users.id` nullable, `started_at`, `heartbeat_at`, `completed_at`, `duration_ms` (int), `created_at`. Index on `(status, heartbeat_at)`, `(package_name, created_at)`.
19. **`worker_callbacks`**: `id` (uuid PK), `job_id` FK -> `scan_jobs.id` cascade, `nonce` (char(32)), `payload_sha256` (char(64)), `status` (text), `received_at` (timestamptz). Unique `(job_id, nonce)`.
20. **`registry_poll_cursors`**: `package_id` (uuid PK, FK -> `npm_packages.id` cascade), `etag` (text), `last_known_latest` (text), `priority` (int default 1), `last_polled_at` (timestamptz), `next_poll_at` (timestamptz). Index on `(next_poll_at)`.

### Group F: Watchlists, Linked Repos & Alerts
21. **`watchlists`**: `id` (uuid PK), `workspace_id` FK -> `workspaces.id` cascade, `name` (text), `severity_threshold` (enum `'HIGH_ONLY' | 'HIGH_AND_MANIFEST' | 'ALL'`), `created_at`.
22. **`watchlist_items`**: `id` (uuid PK), `watchlist_id` FK -> `watchlists.id` cascade, `package_id` FK -> `npm_packages.id`, `created_at`. Unique `(watchlist_id, package_id)`.
23. **`linked_repos`**: `id` (uuid PK), `workspace_id` FK -> `workspaces.id` cascade, `repo_full_name` (text), `default_branch` (text), `manifest_path` (text default `'package.json'`), `last_audit_id` FK -> `lockfile_audits.id` nullable, `last_commit_sha` (text nullable), `last_synced_at`, `created_at`. Unique `(workspace_id, repo_full_name, manifest_path)`.
24. **`alert_rules`**: `id` (uuid PK), `watchlist_id` FK -> `watchlists.id` cascade, `channel` (enum `'RESEND_EMAIL' | 'WEBHOOK'`), `target` (text — email or HTTPS URL), `webhook_secret_encrypted` (text nullable), `is_active` (boolean default true), `consecutive_failures` (int default 0), `created_at`.
25. **`alert_deliveries`**: `id` (uuid PK), `rule_id` FK -> `alert_rules.id` cascade, `diff_id` FK -> `version_pair_diffs.id` cascade, `status` (enum `'PENDING' | 'SENT' | 'FAILED' | 'QUOTA_DEFERRED'`), `provider_message_id` (text nullable), `error_message` (text nullable), `sent_at`, `created_at`. Unique `(rule_id, diff_id)`.

### Group G: Leaderboard Snapshots, Audit Logs & Blocklist
26. **`leaderboard_snapshots`**: `id` (uuid PK), `package_id` FK -> `npm_packages.id` cascade, `window` (enum `'6M' | '12M' | 'ALL'`), `category` (text), `rank` (int), `reliability_score` (numeric(5,2)), `clean_rate` (numeric(5,2)), `analyzed_count` (int), `computed_at` (timestamptz). Unique `(package_id, window)`.
27. **`audit_logs`**: `id` (uuid PK), `actor_user_id` FK -> `users.id` nullable, `actor_ip_hash` (char(64) nullable), `event_type` (text not null), `target_type` (text), `target_id` (text), `metadata_json` (jsonb), `created_at` (timestamptz). Index on `(created_at)`, `(event_type)`.
28. **`abuse_blocklist`**: `package_name` (text PK), `reason` (text not null), `blocked_by` FK -> `users.id` nullable, `expires_at` (timestamptz nullable), `created_at`.

---

## 6.3 Storage Budget Math (Proving `< 1 GB` Neon Compliance)

Assuming **500 analyzed packages × 15 versions average = 7,500 `package_versions`** (5×–7× larger than the initial 100-package flagship dataset):

| Entity | Row & Payload Estimate | Expected Count | Total Storage |
|---|---|---|---|
| `ast_snapshots` (gzipped canonical JSON, ~40% SHA-256 dedup across patches) | ~18 KB avg compressed (`bytea`) + index | 4,500 unique surfaces | **~81 MB** |
| `package_versions` + `package_entrypoints` + `snapshot_manifests` | ~2.5 KB/version | 7,500 versions | **~19 MB** |
| `version_pair_diffs` + `diff_findings` (avg 4 findings per breaking diff, ~450 B/finding) | ~2 KB/diff | 7,000 diffs | **~14 MB** |
| `lockfile_audits` + `audit_items` (30-day TTL on anon audits) | ~8 KB/audit | 5,000 active audits | **~40 MB** |
| `scan_jobs` + `worker_callbacks` + `alert_deliveries` + `audit_logs` (90d pruned) | ~1 KB/row | 30,000 rows | **~30 MB** |
| Indexes + Postgres MVCC bloat overhead (~35%) | — | — | **~64 MB** |
| **Total Projected Footprint (7,500 Versions)** | — | — | **~248 MB (< 25% of 1 GB Neon Cap)** |

---

## 6.4 Retention & Cascading Rules

1. **Anonymous `lockfile_audits`:** `expires_at = created_at + 30 days`. Weekly cleanup cron deletes expired anonymous audits (`ON DELETE CASCADE` clears `audit_items`).
2. **Completed `scan_jobs` & `worker_callbacks`:** Prune rows older than `60 days` (`status = 'COMPLETED'`), preserving `version_pair_diffs` and `ast_snapshots` permanently.
3. **`audit_logs` & `alert_deliveries`:** Prune rows older than `90 days`.
4. **Hard Snapshot Ceiling:** Individual `ast_snapshots.compressed_surface` rejected if `> 2 MB` compressed (`SURFACE_TOO_LARGE`); ensures no single pathological package consumes disproportionate DB quota.
