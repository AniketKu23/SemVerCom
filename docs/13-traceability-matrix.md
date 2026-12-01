# Document 13 — Requirements Traceability Matrix

**Cross-References:** [01-prd.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/01-prd.md) · [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [14-master-task-tracker.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/14-master-task-tracker.md)

---

## End-to-End Traceability Matrix

*(Connects Product Objective → User Journey → Functional Requirement → Module → DB Entity → API Endpoint → Implementation Task → Verification Test Case)*

| Objective | User Journey | FR ID | Module | Primary DB Entities | API Endpoint(s) | Tasks | Test Cases |
|---|---|---|---|---|---|---|---|
| **OBJ-1** | J1, J8 | `NPM-001`, `NPM-002` | Mod 2 (Ingestion) | `npm_packages`, `package_versions` | `GET /api/packages/search`, `GET /api/packages/[...name]` | `T-010`, `T-011` | `npm-client.spec.ts` (`304`, `429`, `@types/*`) |
| **OBJ-1** | J8, J22 | `TAR-001` | Mod 2 (Sandbox) | `abuse_blocklist`, `scan_jobs` | Internal worker pipeline | `T-012`, `T-013` | `tarball-security.spec.ts` (zip-slip, bomb, symlink, SSRF) |
| **OBJ-1** | J2, J3, J9, J10 | `AST-001`, `AST-002`, `DIFF-001`, `SEMVER-001` | Mod 3 (AST Engine) | `package_entrypoints`, `ast_snapshots`, `snapshot_manifests`, `version_pair_diffs`, `diff_findings` | `GET /api/compare` | `T-001`..`T-003`, `T-015`..`T-022` | `ast-golden.spec.ts` (50+ fixtures, variance, `0.x.y`, `@types/*`) |
| **OBJ-2** | J4, J5 | `AUDIT-001` | Mod 4 (Auditor) | `lockfile_audits`, `audit_items` | `POST /api/audits`, `GET /api/audits/[id]`, `GET /api/audits/[id]/markdown` | `T-036`..`T-042` | `audit-range.spec.ts`, `e2e/audit.spec.ts` |
| **OBJ-1, OBJ-5** | J6, J7, J11, J22 | `JOB-001`, `JOB-002` | Mod 5 (Async Queue) | `scan_jobs`, `worker_callbacks` | `POST /api/scans`, `GET /api/jobs/[id]`, `POST /api/internal/worker/callback`, `POST /api/internal/cron/reap-stale-jobs` | `T-023`..`T-029` | `scan-dedup.spec.ts`, `callback-hmac.spec.ts`, `e2e/jobs.spec.ts` |
| **OBJ-4** | J12 | `AUTH-001`, `AUTH-002` | Mod 1 (Auth & Keys) | `users`, `accounts`, `sessions`, `workspaces`, `api_tokens` | `/api/auth/[...all]`, `GET/POST/DELETE /api/tokens` | `T-043`..`T-046` | `auth-idor.spec.ts`, `token-auth.spec.ts` |
| **OBJ-4** | J13, J14, J15, J16 | `WATCH-001`, `ALERT-001`, `GH-001` | Mod 6 (Watchlists & Alerts) | `watchlists`, `watchlist_items`, `linked_repos`, `alert_rules`, `alert_deliveries`, `registry_poll_cursors` | `/api/watchlists`, `/api/repos/*`, `POST /api/internal/cron/poll-registry` | `T-047`..`T-054` | `watchlist-poll.spec.ts`, `alert-quota-ssrf.spec.ts` |
| **OBJ-4** | J17 | `GH-001`, `AUTH-002` | Mod 6 (PR Bot) | `api_tokens`, `lockfile_audits` | `POST /api/v1/pr-check` | `T-055`..`T-058` | `pr-check.spec.ts` |
| **OBJ-3** | J18 | `BOARD-001` | Mod 7 (Leaderboard) | `compatibility_scores`, `leaderboard_snapshots` | `GET /api/leaderboard` | `T-059`..`T-061` | `score-formula.spec.ts`, `e2e/leaderboard.spec.ts` |
| **OBJ-3, OBJ-5** | J21 | `BADGE-001` | Mod 8 (Badges) | `compatibility_scores` | `GET /api/badge/[...name].svg` | `T-062`, `T-063` | `badge-xss-cache.spec.ts` |
| **OBJ-3** | J19, J20 | `DISP-001` | Mod 7 (Disputes) | `maintainer_claims`, `finding_disputes` | `POST /api/maintainer/claims`, `POST /api/disputes` | `T-064`..`T-067` | `claim-spoof.spec.ts`, `dispute-recompute.spec.ts` |
| **OBJ-2, OBJ-5** | J23, J24 | `ADMIN-001`, `LOG-001` | Supporting (Admin & Seeder) | `scan_jobs`, `abuse_blocklist`, `audit_logs`, `npm_packages` | `/api/admin/*` | `T-068`..`T-075` | `admin-rbac.spec.ts`, `seeder-idempotency.spec.ts` |
| **OBJ-1..5** | All | All NFRs | Cross-Cutting QA & Ops | All tables (`< 1 GB`) | All routes | `T-076`..`T-082` | `playwright` E2E, `axe-core`, `@types/node` benchmark |
