# Document 8 — Detailed Phase-Wise Implementation Roadmap

**Total Estimated Solo Effort:** **62–76 Working Days** (~12–15 Weeks full-time equivalent; sequential AI-agent-ready phases).  
**Cross-References:** [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [14-master-task-tracker.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/14-master-task-tracker.md) · [15-open-questions.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/15-open-questions.md)

---

## Standing Execution & Verification Rules (Applies to Every Phase)

1. **Auto-Adopt Recommended Decisions:** If any design question, implementation ambiguity, or trade-off arises during any phase (`Phase 0`–`Phase 11`), **always proceed with the recommended option** and record the locked decision in [15-open-questions.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/15-open-questions.md).
2. **Mandatory Phase-Specific Testing Gate & Fix Loop:** Every phase has concrete **Phase-Specific Testing Criteria** below. Before closing any phase or advancing to the next:
   - Run **all** checks listed for that phase after the final edit.
   - Inspect actual outputs (no skipped assertions or unverified assumptions).
   - If any test, typecheck, lint, security assertion, or performance threshold fails, **fix the root cause and re-run the entire phase gate until 100% green**.

---

### Phase 0 — Product Discovery, AST Spike Validation & Architecture
- **Estimated Effort:** 4 working days
- **Objective:** De-risk the hardest technical problem (`ts.TypeChecker` assignability & `.tgz` virtual FS accuracy) before building infrastructure.
- **Detailed Scope:** Benchmark in-memory `tar-stream` + `ts.createProgram` across 10 real historical npm transitions (`zod`, `axios`, `@tanstack/react-query`, `commander`, `chalk`, `date-fns`, `uuid`, `react-router-dom`, `@types/node`, `typescript`) + breaking controls (`commander@14->15`, `chalk@4->5`).
- **Milestones:** M0.1 Spike CLI running against tarballs; M0.2 False-positive audit & security guard verification.
- **Tasks:**
  - *Worker/AST:* Prototype `VirtualCompilerHost`, external module brand stubs, and `isTypeAssignableTo` covariance/contravariance proof (`scripts/ast-spike/`).
  - *DB/Backend/Frontend:* None (research/spike only).
- **Security Requirements:** Prototype stream byte caps (`25 MB` compressed / `100 MB` inflated), SHA verification, and path traversal/symlink rejection from Day 1.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Typecheck Gate:** `tsc --noEmit` in `scripts/ast-spike/` exits `0`.
  2. **10-Package Accuracy & Memory Gate:** Clean-patch `HIGH` false-positive rate `< 10%`, peak RSS `< 1 GB`, and both breaking controls (`commander 14.0.3 -> 15.0.0`, `chalk 4.1.2 -> 5.0.0`) detect their expected real breaks (`REMOVED_SUBPATH_EXPORT` / `REMOVED_EXPORT`).
  3. **Spike Guard Sanity Suite (`test-phase0`):** Automated assertions verify: (a) zip-slip `../` & symlink entries throw `TAR_PATH_TRAVERSAL` / `TAR_UNSUPPORTED_ENTRY_TYPE`, (b) untrusted tarball URLs throw `TAR_UNTRUSTED_HOST`, (c) parameter narrowing (`string|number -> string`) & return widening (`string -> string|undefined`) trigger `HIGH` breaks while parameter widening & return narrowing report `0` breaks, and (d) `0.x.y` & `@types/*` set `semverViolation = false`.
- **Dependencies:** Approved [00-product-review.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/00-product-review.md).
- **Expected Deliverables:** Validated spike harness + `scripts/ast-spike/RESULTS.md`.
- **Acceptance Criteria:** `@types/node` parses cleanly without OOM; clean patches yield `<10%` false `HIGH` breaks; guard tests pass.
- **Definition of Done:** All 3 Phase 0 testing criteria pass after final edits; `T-001`–`T-003` marked `DONE`.
- **Risks:** External peer imports collapsing to `any` -> mitigated by external brand stubs (`ADR-007`).
- **Next-Phase Prerequisites:** Confirmed TypeScript compiler flags & external-stub approach.

---

### Phase 1 — Monorepo Foundation, Neon/Redis Setup & Local Tooling
- **Estimated Effort:** 4 working days
- **Objective:** Scaffold pnpm + Turborepo monorepo, local Docker Compose (`postgres:16`, `redis:7`), Drizzle ORM schema, and CI checks.
- **Detailed Scope:** Initialize `apps/web`, `packages/{shared,db,npm-client,tarball-sandbox,ast-engine,seeder}`, `workers/npm-analyzer`, `.env.example`, and base migrations.
- **Milestones:** M1.1 Monorepo builds & typechecks; M1.2 Initial Drizzle schema migrated to local Postgres & Neon dev branch.
- **Tasks:**
  - *DB:* Author core Drizzle tables (`packages/db`) and initial migration.
  - *Backend:* Setup Upstash Redis client + local Redis adapter, `packages/shared` Zod envelopes, `docker-compose.yml`.
  - *Frontend:* Next.js App Router + Tailwind + shadcn/ui + TanStack Query shell.
  - *Worker/AST:* Empty package stubs wired into Turborepo pipeline.
- **Security Requirements:** ESLint security rules, `.env` secret hygiene, strict TypeScript `strict: true`.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Workspace Build & Typecheck:** `pnpm typecheck`, `pnpm lint`, and `pnpm build` exit `0` across all Turborepo packages.
  2. **Schema & Migration Verification:** `drizzle-kit migrate` applies cleanly onto a fresh local Postgres container (`postgres:16`) and all 28 expected tables exist via schema introspection test.
  3. **Env & Smoke Test:** Vitest suite validates `packages/shared` Zod env parsing (rejects missing required secrets, accepts valid test env) and verifies `/api/health` returns `200 OK` with live DB + Redis ping.
- **Dependencies:** Phase 0.
- **Deliverables:** Runnable `pnpm dev` + `docker compose up` environment + `.github/workflows/ci.yml`.
- **Acceptance Criteria:** Fresh clone builds, migrates, and passes health + smoke checks cleanly.
- **Definition of Done:** All 3 Phase 1 testing criteria pass; CI workflow green.
- **Risks:** Neon serverless driver vs local `postgres` driver mismatch -> abstract thin connection factory in `packages/db`.
- **Next-Phase Prerequisites:** Migrated local DB and Redis connection verified.

---

### Phase 2 — Hardened npm Registry Client & Streaming Tarball Sandbox
- **Estimated Effort:** 5 working days
- **Objective:** Implement production-grade `packages/npm-client` and `packages/tarball-sandbox` with zero-disk extraction and strict security defenses.
- **Detailed Scope:** Abbreviated/full packument client with ETag `304`, `429` backoff, `@types/*` sibling mapper, SSRF allowlist, SHA-512 verification, `zlib` byte cap, and `tar-stream` filter.
- **Milestones:** M2.1 Registry client passes mocked & live smoke tests; M2.2 Malicious tarball security suite 100% green.
- **Tasks:**
  - *Worker/AST:* Build `npm-client` (`p-limit`, ETag) & `tarball-sandbox` (`VirtualFileMap`).
  - *DB:* Add `npm_packages` & `registry_poll_cursors` repositories.
  - *Backend/Frontend:* Expose `/api/packages/search` & basic package metadata lookup.
- **Security Requirements:** Block zip-slip, symlinks, gzip bombs (`>100 MB` inflated), compressed `>25 MB`, `>4,000` `.d.ts` files, non-registry hosts, and verify `dist.integrity`.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Malicious Tarball Security Suite (`tarball-security.spec.ts`):** Programmatic `.tgz` fixtures prove 100% rejection of: zip-slip (`../../etc/passwd`, `/abs/path`, `\`, `\0`), symlinks & hardlinks, gzip bomb (`>100 MB` inflated), oversized compressed stream (`>25 MB`), SHA-512 mismatch, JS `postinstall` execution (discarded, 0 files written to disk), and SSRF (`http://169.254.169.254/...`, non-allowlisted redirects).
  2. **npm Client Contract Suite (`npm-client.spec.ts`):** Mocked HTTP tests verify `Accept: application/vnd.npm.install-v1+json`, `If-None-Match` `304` cache hit reuse, `429` `Retry-After` exponential backoff, and `@scope/pkg -> @types/scope__pkg` mapping.
  3. **Search API Integration Test:** `GET /api/packages/search?q=zod` returns typed payload; invalid package names return `400`.
- **Dependencies:** Phase 1.
- **Deliverables:** `packages/npm-client`, `packages/tarball-sandbox`.
- **Acceptance Criteria:** All 6 security attack fixtures abort cleanly; `>=90%` branch coverage on sandbox guards.
- **Definition of Done:** All Phase 2 tests pass; zero disk I/O verified.
- **Risks:** Unexpected npm CDN redirect domains -> explicitly allowlist CDN hosts (`registry.npmjs.org`, `registry.yarnpkg.com`) and re-validate redirect targets.
- **Next-Phase Prerequisites:** Clean `VirtualFileMap` output verified on real npm tarballs.

---

### Phase 3 — TypeScript `.d.ts` AST Surface Extractor & SemVer Rule Engine
- **Estimated Effort:** 9 working days
- **Objective:** Build the flagship compiler engine (`packages/ast-engine`) and CLI runner (`workers/npm-analyzer`).
- **Detailed Scope:** `exports` / `typesVersions` resolver, virtual `ts.CompilerHost`, canonical symbol extractor (including ambient `declare module` for `@types/*`), gzip + SHA-256 `ast_snapshots`, `ts.TypeChecker` comparator, manifest diff (`exports`, `engines.node`, `peerDependencies`), `0.x.y` / `@types/*` rule engine, plain-English explanations & repro snippets.
- **Milestones:** M3.1 Entrypoint resolver handles complex `exports` matrices; M3.2 Golden AST fixture suite (`50+` pairs) green.
- **Tasks:**
  - *Worker/AST:* Implement full 6-stage pipeline + `esbuild` single-file bundle target.
  - *DB:* Store/retrieve content-addressed `ast_snapshots`, `version_pair_diffs`, `diff_findings`.
  - *Backend/Frontend:* None (CLI/package-focused phase).
- **Security Requirements:** Zero `eval`/code execution, `TS2589` depth catch, `2 MB` compressed snapshot ceiling.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **50+ Golden AST Fixture Suite (`ast-golden.spec.ts`):** Verifies 100% rule accuracy across every rule code (`REMOVED_EXPORT`, `REMOVED_SUBPATH_EXPORT`, `PARAM_REQUIRED`, `PARAM_TYPE_NARROWED`, `RETURN_TYPE_WIDENED`, `OVERLOAD_REMOVED`, `NEW_REQUIRED_INPUT_PROP`, `ENUM_MEMBER_REMOVED`, `TYPE_PARAM_REQUIRED`, `ENGINES_NODE_BUMP`, `PEER_DEP_MAJOR_BUMP`, `ADDED_EXPORT_IN_PATCH`, `UNVERIFIED_COMPLEX_GENERIC`), plus `<5%` false positives on refactor/variance controls (`interface -> type`, union reorder, `@internal` stripping, param widening, return narrowing).
  2. **Snapshot Deduplication & Ambient Module Tests:** Identical patch surfaces yield identical SHA-256 `surfaceHash` and skip diffing; `@types/*` ambient `declare module` fixtures extract non-empty symbols.
  3. **Worker Bundle & Memory Benchmark:** `esbuild`-bundled `workers/npm-analyzer` executes end-to-end on real packages (`zod`, `@types/node`, `typescript`) with peak RSS `< 2 GB` and compressed snapshot `< 500 KB` typical (`< 2 MB` cap).
- **Dependencies:** Phase 2.
- **Deliverables:** `packages/ast-engine` + `workers/npm-analyzer` CLI.
- **Acceptance Criteria:** `< 5%` false positives on golden suite; identical patch snapshots deduplicate via `surface_hash`.
- **Definition of Done:** All Phase 3 tests & benchmarks pass; deterministic byte-for-byte JSON output verified.
- **Risks:** Overloaded functions & mapped/conditional type recursion -> use `UNVERIFIED_COMPLEX_GENERIC` honesty guard.
- **Next-Phase Prerequisites:** Bundled worker runs end-to-end locally on any `(pkg, from, to)`.

---

### Phase 4 — Offloaded GitHub Actions Worker & Signed Callback Queue
- **Estimated Effort:** 6 working days
- **Objective:** Connect Next.js API to GitHub Actions `workflow_dispatch` runners via Upstash Redis dedup and HMAC-signed callbacks.
- **Detailed Scope:** `/api/scans`, `/api/jobs/[id]`, GitHub Actions `analyze-package.yml`, `/api/internal/worker/progress`, `/api/internal/worker/callback`, stale-job reaper cron (`/api/internal/cron/reap-stale-jobs`), and Upstash rate limits.
- **Milestones:** M4.1 Live end-to-end dispatch -> GH Action -> signed callback -> Neon DB working; M4.2 Concurrent dedup & replay tests passing.
- **Tasks:**
  - *Backend:* Redis `SETNX` locks, concurrency semaphore (`<=12`), GH REST dispatcher, HMAC-SHA256 + timestamp + nonce replay verifier, transactional callback persistence.
  - *DB:* `scan_jobs`, `worker_callbacks` repositories.
  - *Worker/AST:* Add HTTP progress & signed callback emitter to `workers/npm-analyzer`.
  - *Frontend:* `/jobs` and `/jobs/[id]` live polling views.
- **Security Requirements:** Zero `${{ github.event.inputs.* }}` interpolation in shell `run:` blocks; strict 300s callback window & unique nonce.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Concurrency Dedup Test (`scan-dedup.spec.ts`):** Firing 50 parallel `POST /api/scans` requests for identical `(pkg, from, to)` creates **1** `scan_jobs` row, invokes **1** GH dispatch mock, and coalesces 49 requests.
  2. **HMAC & Replay Security Test (`callback-hmac.spec.ts`):** Tampered body (`401`), timestamp `>300s` (`401`), and duplicate valid callback (`200` idempotent no-op with 0 duplicate findings) all behave per spec.
  3. **Stale Reaper & Workflow YAML Lint:** Stale jobs `>10 min` transition to `FAILED_TIMEOUT` and release Redis locks; static workflow check confirms zero `${{ github.event.inputs.* }}` inside `run:` shell commands; rate limiter returns `429` after quota.
- **Dependencies:** Phase 3.
- **Deliverables:** Live async pipeline + `.github/workflows/analyze-package.yml`.
- **Acceptance Criteria:** Real/simulated uncached scan completes full callback -> Neon persistence cleanly.
- **Definition of Done:** All Phase 4 integration & security tests pass; failed jobs release Redis locks cleanly.
- **Risks:** `workflow_dispatch` cold-start 30–60s -> mitigate with pre-bundled worker (`esbuild`) and live stepper UI.
- **Next-Phase Prerequisites:** Worker callback pipeline verified in staging/dev.

---

### Phase 5 — Public Package Explorer & Version-Pair AST Diff Inspector UI
- **Estimated Effort:** 7 working days
- **Objective:** Ship the polished, zero-login public browsing, package timeline, diff inspection, and methodology experience.
- **Detailed Scope:** Landing page (`/`), `/pkg/[...name]` (Recharts timeline, manifest history, `@types/*` & `0.x.y` banners), `/compare/[...name]` (Why-It-Breaks cards, side-by-side `.d.ts` view, inline scan trigger), and `/rules`.
- **Milestones:** M5.1 All public routes SSR-ready with SEO metadata; M5.2 Interactive diff cards & filters complete.
- **Tasks:**
  - *Frontend:* Build Landing, Package Explorer, Diff Inspector, Rules page, `⌘K` search modal, responsive layouts.
  - *Backend:* `GET /api/packages/[...name]`, `GET /api/compare`, Redis hot-package caching.
  - *DB:* Indexed queries for transition timelines.
- **Security Requirements:** Zero `dangerouslySetInnerHTML` on npm README/JSDoc strings; CSP headers.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **RTL Component & Route Tests:** Verify scoped routing (`/pkg/@tanstack/react-query`), Why-It-Breaks card expand/filter, `@types/*` and `0.x.y` policy banners, and inert escaping of `<script>alert(1)</script>` inside mock descriptions.
  2. **Playwright Public Flow & Responsiveness (`e2e/public-explorer.spec.ts`):** End-to-end test covers `/` search -> `/pkg/...` timeline -> `/compare/...` diff card inspection across `375px` mobile and `1440px` desktop viewports with 0 console/page errors.
  3. **Latency & Accessibility Gate:** Cached SSR `/pkg` & `/compare` respond `< 300ms` p95 locally; `@axe-core/playwright` reports 0 critical/serious a11y violations.
- **Dependencies:** Phase 4.
- **Deliverables:** Public explorer & diff UI.
- **Acceptance Criteria:** Cached `/pkg` & `/compare` render `<300ms` p95; responsive on `375px` and `1440px`.
- **Definition of Done:** All Phase 5 component, Playwright, and a11y checks pass.
- **Risks:** Heavy `.d.ts` syntax highlighting on client -> render `shiki` tokens server-side or lightweight preformatted blocks.
- **Next-Phase Prerequisites:** Core public package pages live and tested.

---

### Phase 6 — `package.json` & Lockfile Upgrade Blast-Radius Auditor
- **Estimated Effort:** 6 working days
- **Objective:** Enable instant consumer dependency range auditing across `package.json`, `package-lock.json` (`v2`/`v3`), and `pnpm-lock.yaml` / `yarn.lock`.
- **Detailed Scope:** Multi-format parser, `^`/`~` `maxSatisfying` resolution, safe-pin calculation, bounded batch cache-miss queueing, `/audit`, `/audit/[id]`, and Markdown PR export.
- **Milestones:** M6.1 `package.json` & `package-lock.json` engine complete; M6.2 Shareable `/audit/[id]` + sample presets live.
- **Tasks:**
  - *Backend:* `AuditService`, range walker, safe-pin calculator, `POST /api/audits`, `GET /api/audits/[id]/markdown`, 30-day TTL cleanup.
  - *DB:* `lockfile_audits`, `audit_items`.
  - *Frontend:* Quick-paste box on `/`, `/audit` dropzone, `/audit/[id]` Blast-Radius Table + coverage progress bar + sample presets.
- **Security Requirements:** `2 MB` body cap, `100` anon dep cap, IP rate limit (`15/hr`), clean handling of `workspace:*`/`git:` specifiers.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Parser & Range Unit Suite (`audit-range.spec.ts`):** Validates `package.json`, `package-lock.json` v2/v3, `pnpm-lock.yaml`, and `yarn.lock`; verifies `^`, `~`, `^0.y.z`, `^0.0.z`, `safePinVersion` selection, and `SKIPPED_NON_REGISTRY` on `workspace:*`/`git:`.
  2. **API Bounds & Perf Integration Test:** Rejects `>2 MB` body (`413`/`400`), enforces `100`-dep anon cap, enforces `15/hr` IP rate limit (`429`), and completes cached 30-dep audit `< 1,500ms`.
  3. **Playwright Audit E2E (`e2e/audit.spec.ts`):** Loads sample preset -> verifies risky `^` upgrade + safe pin -> exports valid Markdown PR table -> persists `/audit/[id]` shareable URL.
- **Dependencies:** Phase 5.
- **Deliverables:** Complete Lockfile Blast-Radius Auditor.
- **Acceptance Criteria:** Sample React `package.json` resolves cached breaks & safe pins `< 1.5s`; Markdown summary copies cleanly.
- **Definition of Done:** All Phase 6 unit, integration, and E2E criteria pass.
- **Risks:** `yarn.lock` / `pnpm-lock.yaml` format quirks -> parse cleanly with `yaml` / strict v1 parser and emit clear `UNSUPPORTED_LOCKFILE_VERSION` on unknown formats.
- **Next-Phase Prerequisites:** Audit persistence & batch scan queuing operational.

---

### Phase 7 — Authentication, Watchlists, GitHub Repo Sync & Resend Alerts
- **Estimated Effort:** 7 working days
- **Objective:** Enable authenticated developer workflows via `Better Auth` GitHub OAuth, Watchlists, Linked Repos, Registry Polling, and Resend/Webhook alerts.
- **Detailed Scope:** `Better Auth` setup, `/dashboard`, watchlist CRUD, GitHub repo manifest sync, scoped API tokens (`svc_live_*`), QStash/cron npm polling (`registry_poll_cursors`), Resend daily quota guardrails (`100/day`), and SSRF-safe signed outbound webhooks.
- **Milestones:** M7.1 GitHub OAuth & Workspace isolation verified; M7.2 End-to-end poll -> alert delivery working.
- **Tasks:**
  - *Backend:* `Better Auth` config, `WatchlistService`, `RepoSyncService`, `AlertService`, `/api/internal/cron/poll-registry`, `/api/tokens`.
  - *DB:* `users`, `accounts`, `sessions`, `workspaces`, `api_tokens`, `watchlists`, `linked_repos`, `alert_rules`, `alert_deliveries`.
  - *Frontend:* `/login`, `/dashboard` (Watchlists, Repos, Saved Audits, Alerts, API Keys tabs).
- **Security Requirements:** Strict workspace IDOR checks, `AES-256-GCM` encryption for OAuth/webhook secrets, private-IP SSRF guard on outbound webhooks, `SHA-256` hashed API tokens.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Auth, Token & IDOR Suite (`auth-idor.spec.ts`):** Verifies `Better Auth` workspace auto-creation, plaintext token shown once + SHA-256 hashed at rest, revoked token returns `401`, and User B accessing User A watchlist/repo/token returns `403`.
  2. **Alert Quota, Dedup & Webhook SSRF Suite (`alert-quota-ssrf.spec.ts`):** Verifies duplicate `(rule_id, diff_id)` sends 1 alert only, Resend daily counter defers to digest at `80/day`, private IPs (`127.0.0.1`, `169.254.169.254`, `10.0.0.5`) are blocked on webhook creation/dispatch, and webhook secrets are encrypted at rest.
  3. **Registry Poll & Repo Sync Tests:** Mocked `304` ETag skips scan; mocked new version enqueues `WATCH_POLL_SCAN`; linked repo sync generates `lockfile_audits`.
- **Dependencies:** Phase 6.
- **Deliverables:** Full authenticated developer dashboard & automated alerting pipeline.
- **Acceptance Criteria:** New mock release on watched package triggers poll -> scan -> single Resend email / signed webhook.
- **Definition of Done:** All Phase 7 auth, IDOR, SSRF, quota, and polling tests pass.
- **Risks:** GitHub API rate limits on repo sync -> cache GitHub `ETag`s and fetch manifest files only.
- **Next-Phase Prerequisites:** API token auth (`svc_live_*`) live for Phase 8.

---

### Phase 8 — GitHub PR Dependency Bump Check & CLI / Action Integration
- **Estimated Effort:** 4 working days
- **Objective:** Deliver `POST /api/v1/pr-check` and a reusable GitHub Action / lightweight CLI check for Dependabot and Renovate PRs.
- **Detailed Scope:** Bearer API key middleware, PR dependency diff endpoint (`[{ name, from, to }]`), reusable `.github/actions/pr-check` composite/JS action posting sticky Markdown comments, and CLI `check` command inside `workers/npm-analyzer`.
- **Milestones:** M8.1 `/api/v1/pr-check` live; M8.2 Sticky PR comment tested on sample Dependabot diff.
- **Tasks:**
  - *Backend:* `/api/v1/pr-check` route + token rate-limiter (`60/min/token`).
  - *Worker/CLI:* Package `@semvercop/pr-check-action` & CLI `--pr-diff` helper.
  - *Frontend:* Setup instructions & copyable workflow YAML inside `/dashboard`.
- **Security Requirements:** Scoped `pr:check` token enforcement; non-privileged GitHub Action (`pull-requests: write` only).
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Bearer Scope & Rate Limit Test:** Token missing `pr:check` scope rejected `403`; exceeding `60/min/token` returns `429`.
  2. **PR Diff Contract Test (`pr-check.spec.ts`):** Simulates Dependabot/Renovate bumped deps (1 cached break, 1 cached clean, 1 uncached miss) -> asserts sticky Markdown summary includes safe-pin advice, `/compare` link, and non-blocking `"Scan Queued"` link for uncached dep within bounded timeout.
  3. **Action & CLI Smoke Test:** `@semvercop/pr-check-action` parses sample `git diff` on `package.json` and calls mock GitHub PR comment API cleanly.
- **Dependencies:** Phase 7.
- **Deliverables:** Reusable PR Check Action + `/api/v1/pr-check`.
- **Acceptance Criteria:** PR diff with breaking minor bump produces clear Markdown comment linking `/compare/...`.
- **Definition of Done:** All Phase 8 API, CLI, and Action tests pass.
- **Risks:** Long cold start during PR CI -> bounded wait (`15s`) then post `"Scan Queued"` link instead of hanging CI.
- **Next-Phase Prerequisites:** Stable `lockfile_audits` + `version_pair_diffs` schema.

---

### Phase 9 — SemVer Honesty Leaderboard, SVG Badges & Maintainer Disputes
- **Estimated Effort:** 7 working days
- **Objective:** Launch deterministic Reliability Scoring, `/leaderboard`, edge-cached SVG badges, and verified Maintainer Claim/Dispute workflows.
- **Detailed Scope:** `ScoreService` (`0–100` formula excluding `0.x.y`/`@types/*`), `/leaderboard`, `/badge/[...name].svg` (Redis + CDN cached), `/maintainer` verification & dispute submission, and `/compare` `"Maintainer Context"` badges.
- **Milestones:** M9.1 Leaderboard & SVG badges live (`0` DB hits on warm badge); M9.2 Maintainer verification & dispute lifecycle working.
- **Tasks:**
  - *Backend:* `ScoreService`, `BadgeService` (XML escaping), `ClaimService` (npm `repository.url` vs GitHub admin check), `DisputeService`.
  - *DB:* `compatibility_scores`, `leaderboard_snapshots`, `maintainer_claims`, `finding_disputes`.
  - *Frontend:* `/leaderboard`, `/maintainer` (Claim wizard, Badge builder, Dispute tracker), dispute modal in `/compare`.
- **Security Requirements:** Prevent fork-claim spoofing (`npm` packument `repository.url` canonical check), strict XML escaping on SVG badges, admin-only dispute resolution.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Scoring Math Test (`score-formula.spec.ts`):** Reproduces `0–100` score to 2 decimals, verifies `0.x.y` & `@types/*` exclusion from strict violation penalty, verifies `< 5` strict transitions returns `INSUFFICIENT_HISTORY`, and confirms `ACCEPTED_FALSE_POSITIVE` recomputes score.
  2. **Badge Cache & XSS Test (`badge-xss-cache.spec.ts`):** Warm requests serve `image/svg+xml` from Redis with **0 Postgres queries** (`<50ms`), unknown packages return gray fallback `200`, and XSS payloads (`<script>`, `" onload=`) are XML-escaped.
  3. **Claim Spoofing & Dispute Flow (`claim-spoof.spec.ts`, `dispute-recompute.spec.ts`):** Forked repo claim fails `403`; duplicate open dispute fails `409`; accepted dispute busts Redis badge cache immediately.
- **Dependencies:** Phase 7.
- **Deliverables:** Leaderboard, SVG badge API, Maintainer Portal.
- **Acceptance Criteria:** Accepting a dispute immediately suppresses finding penalty, updates leaderboard/score, and busts badge Redis cache.
- **Definition of Done:** All Phase 9 math, cache, XSS, spoofing, and E2E checks pass.
- **Risks:** Badge traffic waking Neon DB -> mitigated by 1h Redis + `s-maxage=3600` + `stale-while-revalidate=86400`.
- **Next-Phase Prerequisites:** Dispute statuses wired for Admin review in Phase 10.

---

### Phase 10 — Admin Operations, Flagship Package Seeding & Abuse Controls
- **Estimated Effort:** 5 working days
- **Objective:** Build `/admin` operations console, `packages/seeder` for 50–100+ flagship npm packages, and audit-log/retention automation.
- **Detailed Scope:** `/admin` DLQ inspector & replay, dispute adjudication UI, `abuse_blocklist` management, `audit_logs` viewer, `seed-flagship.yml` workflow, and retention cleanup cron.
- **Milestones:** M10.1 50–100+ flagship packages seeded cleanly under `250 MB` Neon footprint; M10.2 `/admin` DLQ & disputes functional.
- **Tasks:**
  - *Backend:* `/api/admin/*` RBAC-guarded endpoints, `RetentionService` (30d/60d/90d pruning), `AuditService`.
  - *Seeder:* Curated `flagship-packages.json` (75–100 top TS packages × 8–10 releases) + demo sample audit warmer.
  - *Frontend:* `/admin` tabbed console.
- **Security Requirements:** Strict `users.role === 'admin'` middleware; all admin mutations written to `audit_logs`.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Admin RBAC & Audit Log Test (`admin-rbac.spec.ts`):** Non-admin calling every `/api/admin/*` endpoint receives `403` and logs `SECURITY_FORBIDDEN`; valid admin DLQ replay, blocklist, and dispute acceptance write immutable `audit_logs` without leaking secrets.
  2. **Seeder Idempotency & Storage Gate (`seeder-idempotency.spec.ts`):** Running flagship seeder twice produces zero duplicate rows; blocklisted package rejects public `POST /api/scans` (`403`); post-seed `pg_total_relation_size` stays `< 250 MB` (`< 25%` of Neon 1 GB cap).
  3. **Retention Pruning Test:** Cron deletes expired anonymous `lockfile_audits` (`>30d`), old completed `scan_jobs` (`>60d`), and `audit_logs` (`>90d`) without removing cached `version_pair_diffs`.
- **Dependencies:** Phases 4, 9.
- **Deliverables:** Populated flagship Neon database + `/admin` console.
- **Acceptance Criteria:** Live site immediately displays 75–100 real analyzed TS packages; Neon total size `< 250 MB`.
- **Definition of Done:** All Phase 10 RBAC, seeder, retention, and storage-budget checks pass.
- **Risks:** Seeding 100 packages × 10 versions hitting npm `429` -> throttle concurrency `<= 3` and cache tarballs per run.
- **Next-Phase Prerequisites:** Full feature-complete staging environment.

---

### Phase 11 — Comprehensive Testing, Security Hardening, Performance & Launch
- **Estimated Effort:** 6 working days
- **Objective:** Execute full QA, Playwright E2E regression, security penetration verification, performance tuning, and `$0` production launch.
- **Detailed Scope:** Full Playwright E2E suite, accessibility audit (`axe-core`), Neon query indexing/EXPLAIN review, Vercel Fluid Compute + Upstash + QStash + Resend production wiring, and README/demo script verification.
- **Milestones:** M11.1 Zero P0/P1 bugs across full test suite; M11.2 Production deploy live & 30-second recruiter test verified.
- **Tasks:**
  - *QA/Testing:* Run unit, golden AST, security tarball, integration, Playwright E2E, and memory benchmarks (`09-testing-qa.md`).
  - *Infra:* Configure production env vars, QStash schedules, GH Actions secrets, custom/Vercel domain.
- **Security Requirements:** Security header audit (CSP, HSTS, `X-Frame-Options`), secret-scan (`gitleaks`), dependency audit.
- **Phase-Specific Testing Criteria (Must All Pass):**
  1. **Full Regression Gate:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (unit + golden AST + security + integration), and `pnpm test:e2e` (all Playwright journeys + `axe-core`) exit `0` with zero skipped assertions.
  2. **Production Security & Header Check:** Verify CSP, HSTS, `X-Frame-Options`, `npm audit`/lockfile hygiene, and secret scan (`0` leaked secrets).
  3. **Live `$0` Production Smoke & 30-Second Demo Check:** Verify live Vercel URL serves pre-seeded `/` -> `/pkg/zod` -> `/compare/...` (`<300ms`), completes sample `package.json` audit (`<1.5s`), renders `/badge/zod.svg` (`<50ms` cached), and completes one live uncached GitHub Actions `workflow_dispatch` scan cleanly.
- **Dependencies:** Phases 0–10.
- **Deliverables:** Live `$0` production SemVerCop deployment + verified test reports.
- **Acceptance Criteria:** All NFR latency, storage, security, and 30-second demo metrics verified in production.
- **Definition of Done:** All Phase 11 full-system, security, and live production smoke checks pass.
- **Risks:** Neon cold-start wakeup exceeding first-load target -> add lightweight warm-up/ISR on landing page and clear skeleton states.
- **Next-Phase Prerequisites:** Project complete and ready for portfolio presentation.
