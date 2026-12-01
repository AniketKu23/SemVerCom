# Document 1 — Comprehensive Product Requirements Document (PRD)

**Product Name:** SemVerCop  
**Document Version:** 1.0 (Baseline Blueprint)  
**Cross-References:** [README.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/README.md) · [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [13-traceability-matrix.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/13-traceability-matrix.md)

---

## 2.1 Product Definition

### Product Vision
Make Semantic Versioning upgrades in the JavaScript and TypeScript ecosystem **verifiably safe before `npm update` runs**, turning opaque `.d.ts` and `package.json` `exports` changes into deterministic, plain-English compatibility intelligence for every developer.

### Product Mission
Continuously ingest published npm package tarballs without executing untrusted package code, extract entrypoint-accurate TypeScript API surfaces, detect breaking changes hidden inside `patch` and `minor` bumps, and expose that intelligence through instant web exploration, `package.json`/lockfile upgrade audits, watchlists, PR checks, and maintainer-verified reliability scores—all operating sustainably at **`$0` infrastructure cost**.

### Problem Statement
JavaScript and TypeScript teams rely on `^` (`^1.4.0`) and `~` (`~1.4.0`) SemVer ranges so `npm install`, Dependabot, and Renovate can auto-apply `patch` and `minor` updates. In practice:
1. Package maintainers accidentally or intentionally remove exported symbols, tighten input parameter types, make optional parameters required, or widen return types inside `patch` (`1.0.0 -> 1.0.1`) or `minor` (`1.0.0 -> 1.1.0`) bumps.
2. Modern packages mutate `package.json` `exports` subpath entrypoints, CJS/ESM module boundaries, `peerDependencies`, or `engines.node` requirements mid-minor.
3. Downstream teams have no visibility into *which* packages in their `package-lock.json` have a track record of breaking `tsc --noEmit` inside `^` ranges.
4. Developers waste hours hunting through GitHub issues or diffing raw `node_modules/**/*.d.ts` files after CI breaks.
5. Existing TypeScript breaking-change detectors are low-adoption local CLIs designed for library *authors* pre-publish (`ts-semver-checks`, `@clerk/break-check`), not hosted registry observatories or lockfile upgrade auditors for library *consumers*.

### Proposed Solution
SemVerCop provides a hosted web platform and open-source TypeScript AST engine that:
- Fetches public npm tarballs securely in isolated streaming sandboxes.
- Resolves real TypeScript entrypoints (`exports`, `types`, `typings`, `typesVersions`) and builds canonical exported symbol surfaces via the `typescript` Compiler API.
- Computes deterministic version-to-version compatibility diffs (`vN-1 -> vN` and arbitrary jumps `vA -> vB`) classified under a transparent multi-tier SemVer rule engine.
- Audits pasted or GitHub-synced `package.json` and lockfiles to compute `^` / `~` upgrade blast radius and safe-pin recommendations.
- Supports watchlists, Resend alerts, GitHub PR bump checks, public SemVer Reliability Leaderboards, SVG README badges, and verified maintainer disputes.

### Target Market & Users
1. **Library Consumers (Application Developers & TypeScript Engineers):** Evaluating upgrades, debugging broken `tsc` builds, and auditing `package.json` files.
2. **Engineering Leads & Platform Teams:** Enforcing dependency stability across repositories via watchlists, Dependabot/Renovate PR checks, and webhook alerts.
3. **Open-Source Library Maintainers:** Running pre-publish dry checks, embedding live SVG Reliability Badges, and annotating or disputing edge-case findings.
4. **Technical Evaluators & Recruiters (Portfolio Evaluators):** Inspecting pre-seeded flagship packages, running instant zero-login audits, and observing live distributed job execution.

### Product Objectives
- **OBJ-1:** Deliver accurate, deterministic `.d.ts` + manifest SemVer break detection across real published npm packages without executing package JS.
- **OBJ-2:** Provide sub-second consumer `package.json`/lockfile blast-radius audits across pre-seeded packages with seamless async queueing for uncached packages.
- **OBJ-3:** Eliminate maintainer shaming through `0.x.y` exclusions, `@types/*` policy clarity, confidence tags, and verified dispute resolution.
- **OBJ-4:** Provide automated continuous monitoring via watchlists, GitHub repo sync, PR bot checks, and Resend/webhook alerts.
- **OBJ-5:** Operate the complete production deployment strictly on `$0` permanent free-tier infrastructure.

### Core Value Proposition
*"Know which `^` or `~` npm upgrade will break your TypeScript build—and exactly which exported function, type, or `exports` subpath changed—before you merge."*

### Product Boundaries (What SemVerCop IS and IS NOT)

| SemVerCop **IS** | SemVerCop **IS NOT** |
|---|---|
| A consumer-facing npm TypeScript `.d.ts` & `package.json` `exports` compatibility observatory | A runtime JavaScript behavior analyzer or dynamic test runner |
| A deterministic TypeScript Compiler API (`TypeChecker`) + manifest rule engine | An AI/LLM guessing whether code "looks breaking" |
| A `package.json` / lockfile `^` and `~` upgrade-risk auditor | A generic CVE vulnerability scanner (`npm audit` / Snyk clone) or malware scanner (`Socket.dev`) |
| A packaging-aware version-delta comparator | A single-version packaging linter (`publint` / `AreTheTypesWrong`) or bundle size calculator (`Bundlephobia`) |
| A hosted registry history, alert, and PR-check platform | A local-only CLI wrapper with no historical database (`ts-semver-detector` / `@clerk/break-check`) |

### Assumptions & Constraints
- **A-1:** Public npm packages publish `.d.ts`/`.d.mts`/`.d.cts` files inside tarballs or pair with DefinitelyTyped `@types/*` packages.
- **A-2:** Untrusted package code (`postinstall`, `.js` runtime files) must **never** be executed anywhere in web or worker pipelines.
- **C-1 (`$0` Budget):** Zero paid SaaS APIs, zero paid DB/compute tiers, zero credit-card-required trials.
- **C-2 (Non-Commercial Hosting):** Vercel Hobby prohibits commercial/monetized usage; SemVerCop operates strictly as an open-source, non-commercial platform.
- **C-3 (`1 GB` Neon Cap):** Postgres storage must stay comfortably below `1 GB` via canonical surface compression and SHA-256 deduplication.

### Success Metrics
- **Technical Accuracy:** `< 5%` false-positive rate on golden fixture suite of 50+ real historical npm package transitions.
- **Instant Demo Readiness:** `>= 90%` of top 100 TypeScript npm packages pre-seeded and serving cached timelines in `< 300ms` p95.
- **Zero-Login Onboarding:** Anonymous visitor completes search -> diff inspection -> `package.json` audit in `< 30 seconds`.
- **Storage Efficiency:** Average stored footprint `< 35 KB` per analyzed package version (`< 200 MB` for 5,000 versions).

### Product Differentiators (vs. Ecosystem Competitors)
Unlike **`AreTheTypesWrong`** and **`publint`** (single-version packaging/resolution diagnostics), **`Bundlephobia`** (minified bundle size), **`Socket.dev`** (supply-chain behavioral security), **`deps.dev`** (dependency graphs, CVEs, licenses), and local CI-only author CLIs (**`ts-semver-detector`**, **`@clerk/break-check`**, **`ardenden/ts-semver-checks`**), SemVerCop uniquely combines:
1. Hosted historical version-to-version `.d.ts` + `exports` analysis from published tarballs without cloning git repos.
2. Consumer-side `package.json` / lockfile `^` / `~` upgrade blast-radius auditing with safe-pin recommendations.
3. Plain-English "Why It Breaks" cards with failing consumer usage snippets and compiler rule citations.
4. Verified maintainer dispute workflows and edge-cached SVG badges backed by transparent deterministic scoring.

### Long-Term Product Direction
- Expand AST precision for deep variance/overloads and bounded transitive peer-type loading.
- Support `pnpm-lock.yaml` and `yarn.lock` alongside `package-lock.json` natively in client + server parsers.
- Offer an official reusable GitHub Action and local CLI (`npx semvercop check`) sharing the exact `@semvercop/ast-engine` core.

---

## 2.2 User Personas & Role Transitions

### Role Matrix & Permission Inheritance

| Capability | Anonymous Visitor | Authenticated App Developer | Verified Library Maintainer | Platform Admin / Operator |
|---|---|---|---|---|
| Search packages, view `/pkg`, `/compare`, `/leaderboard`, `/rules`, `/jobs` | Yes | Yes | Yes | Yes |
| Run instant `/audit` (`package.json` / lockfile) & view shareable URL | Yes (IP rate-limited) | Yes (higher quota + saved) | Yes | Yes |
| Trigger on-demand uncached scan | Yes (strict IP quota) | Yes (user quota) | Yes | Yes (bypass quota) |
| GitHub OAuth sign-in, manage Watchlists, Linked Repos, Alerts, API Keys | No | Yes | Yes (inherits App Dev) | Yes |
| Claim npm package ownership & submit Maintainer Disputes / Annotations | No | No | Yes (verified pkgs only) | Yes (review/resolve) |
| Embed public SVG README badge | Yes (read-only URL) | Yes | Yes (badge builder) | Yes |
| Resolve disputes, manage blocklists, replay DLQ jobs, trigger Flagship Seeder | No | No | No | Yes |

### Role Definitions
1. **Anonymous Visitor / Evaluator (Including Technical Recruiters):** Arrives with zero friction. Searches pre-seeded flagship packages, inspects `.d.ts` diffs, pastes a `package.json` or loads a sample preset, triggers a live worker scan, and inspects `/jobs` and `/leaderboard`.
2. **Authenticated App Developer / Workspace Member:** Signs in via GitHub OAuth (`Better Auth`). Creates personal/team watchlists, connects GitHub repositories to auto-sync `package.json` / lockfiles, configures Resend email digests & HMAC outbound webhooks, generates scoped API tokens for CI/PR bots, and retains permanent audit history.
3. **Library Maintainer (Verified Package Claim / Dispute Role):** A single authenticated account can verify ownership of specific npm packages (via GitHub repository ownership match against `repository.url` + npm registry maintainer metadata / `npm` provenance verification). Can run pre-publish dry checks via API/CLI, customize SVG reliability badges, add contextual release notes, or submit structured false-positive disputes (`OPEN -> UNDER_REVIEW -> ACCEPTED_FALSE_POSITIVE / UPHELD`).
4. **Platform Admin / Operator:** Designated via `ADMIN_GITHUB_IDS` / `users.role = 'admin'`. Operates `/admin` to manage flagship package refresh schedules, inspect dead-letter `scan_jobs`, replay failed jobs safely, manage `abuse_blocklist` (oversized/malicious packages), invalidate corrupted caches, and adjudicate maintainer disputes.

---

## 2.3 Detailed User Journeys (24 End-to-End Flows)

Every journey below defines Actors, Preconditions, User Actions, System Behavior, Screens, Backend Ops, Data Changes, Notifications, Permissions, Errors, Alternative Paths, and Completion Criteria.

#### Journey 1: Anonymous Package Search (Cache Hit vs. Cache Miss)
- **Actors:** Anonymous Visitor.
- **Preconditions:** Public web app online; flagship packages seeded.
- **User Actions:** Types `zod` or an unseeded package name into search bar on `/` or top nav and selects result or submits.
- **System Behavior:** Queries Postgres `npm_packages` + Upstash cache first. On **hit**, routes directly to `/pkg/[name]` with pre-analyzed versions. On **miss**, fetches abbreviated packument from `registry.npmjs.org`, displays available versions, and offers one-click `"Analyze Latest Transitions"`.
- **Screens:** `/`, `/pkg/[...name]`.
- **Backend Ops:** `GET /api/packages/search?q=...`, `GET /api/packages/[name]` (npm fallback on miss).
- **Data Changes:** Cache miss inserts lightweight `npm_packages` metadata row (no AST yet).
- **Notifications:** None.
- **Permissions:** Public; IP read rate-limit via Upstash (`120 req/min`).
- **Error Conditions:** Package does not exist on npm (`404` friendly empty state); npm registry `429`/`503` (cached stale fallback or retry banner).
- **Alternative Paths:** Scoped packages (`@tanstack/react-query`) route cleanly via catch-all `[...name]`.
- **Completion Criteria:** Visitor sees package metadata and either pre-analyzed timeline or actionable scan trigger in `< 1s`.

#### Journey 2: Version-to-Version `.d.ts` AST Compatibility Inspection
- **Actors:** Anonymous Visitor / App Developer.
- **Preconditions:** Package has at least 2 analyzed consecutive versions (`vN-1`, `vN`).
- **User Actions:** Clicks a transition row (`3.22.4 -> 3.22.5` or `1.4.0 -> 1.5.0`) on `/pkg/[...name]`.
- **System Behavior:** Loads `/compare/[...name]?from=X&to=Y`, fetches pre-computed `version_pair_diffs` and `diff_findings`, groups by entrypoint and severity, renders Why-It-Breaks cards and declaration context.
- **Screens:** `/pkg/[...name]`, `/compare/[...name]`.
- **Backend Ops:** `GET /api/compare?pkg=...&from=...&to=...` (Redis -> Postgres).
- **Data Changes:** Read-only (increments optional lightweight hit counter in Redis).
- **Notifications:** None.
- **Permissions:** Public.
- **Error Conditions:** Pair not yet analyzed -> inline prompt `"Queue Comparison"` triggering Journey 6.
- **Alternative Paths:** Filter findings by `Type Break`, `Manifest Break`, `Runtime Shift`, `Info`, or toggle `Show Non-Breaking`.
- **Completion Criteria:** User views structured findings with rule IDs, plain-English explanations, and code impact snippets.

#### Journey 3: Custom Version Jump Comparison (`v1.4.0 -> v1.9.2`)
- **Actors:** Anonymous Visitor / App Developer.
- **Preconditions:** Package exists on npm with both `from` and `to` versions published.
- **User Actions:** Opens `/compare/[...name]`, selects non-adjacent `from` (`1.4.0`) and `to` (`1.9.2`) from dropdowns, clicks `Compare`.
- **System Behavior:** Checks `version_pair_diffs` for `(pkg, 1.4.0, 1.9.2)`. If cached, renders immediately. If both `ast_snapshots` exist in DB, computes diff or dispatches worker; if missing, enqueues `PAIR_SCAN` job.
- **Screens:** `/compare/[...name]`, `/jobs/[id]`.
- **Backend Ops:** `GET /api/compare` -> `POST /api/scans` on cache miss.
- **Data Changes:** Creates `scan_jobs` row (`CUSTOM_JUMP`) on miss; stores `version_pair_diffs` upon callback.
- **Notifications:** UI polling badge updates until diff loads.
- **Permissions:** Public read; IP scan quota on cache miss.
- **Error Conditions:** `from === to` rejected (`400`); `from > to` shows warning banner allowing intentional downgrade comparison.
- **Alternative Paths:** Quick `"Jump to Highest Safe Version"` link shown if target version has breaks.
- **Completion Criteria:** Cumulative API delta across `1.4.0 -> 1.9.2` rendered accurately.

#### Journey 4: Anonymous `package.json` / `package-lock.json` Paste-and-Audit Flow
- **Actors:** Anonymous Visitor / Recruiter.
- **Preconditions:** Visitor is on `/` or `/audit`.
- **User Actions:** Pastes `package.json` or drops `package-lock.json` (or clicks *"Load Sample React App"*), clicks `Run Upgrade Audit`.
- **System Behavior:** Client validates JSON (`<= 2 MB`), extracts direct `dependencies` + `devDependencies` (capped at 100 deps for anonymous). Server resolves declared ranges against npm abbreviated metadata, joins against cached `version_pair_diffs`, persists `lockfile_audits` + `audit_items`, and redirects to `/audit/[id]`.
- **Screens:** `/`, `/audit`, `/audit/[id]`.
- **Backend Ops:** `POST /api/audits`, `GET /api/audits/[id]`.
- **Data Changes:** Inserts `lockfile_audits` (30-day TTL for anonymous) and `audit_items`.
- **Notifications:** None.
- **Permissions:** Public; IP rate-limit (`15 audits/hour`).
- **Error Conditions:** Malformed JSON, empty dependencies, or >2 MB payload (`400` validation error); workspace/git/file protocols (`workspace:*`, `github:...`) flagged as `SKIPPED_UNSUPPORTED_SPECIFIER`.
- **Alternative Paths:** User clicks `"Export Markdown PR Summary"` to copy structured Markdown table.
- **Completion Criteria:** Visitor sees categorized upgrade risks and shareable `/audit/[id]` URL in `< 2s` for cached dependencies.

#### Journey 5: `^` and `~` SemVer Range Risk Discovery
- **Actors:** App Developer / Anonymous Visitor.
- **Preconditions:** Audit created in Journey 4.
- **User Actions:** Inspects `Risky Within Range` tab on `/audit/[id]`.
- **System Behavior:** For each dep with range `^1.2.0` (or lockfile pinned `1.2.1` with range `^1.2.0`), resolves `maxSatisfying` (e.g. `1.5.0`) and `latest` (e.g. `2.0.0`). Walks analyzed transitions between `current -> maxSatisfying`. Highlights transitions with `HIGH` `Type Break` or `Manifest Break` inside the allowed range, and computes `safePinVersion` = highest version prior to first break.
- **Screens:** `/audit/[id]`, links to `/compare/[pkg]`.
- **Backend Ops:** Range resolution engine inside `AuditService`.
- **Data Changes:** Populates `audit_items.in_range_risk`, `recommended_pin_version`, `max_in_range_version`.
- **Notifications:** Visual warning badge `"Breaking inside ^ range"`.
- **Permissions:** Public for anonymous audit UUID; private workspace audits require owner auth.
- **Error Conditions:** Unanalyzed intermediate versions mark `audit_items.coverage_status = 'PARTIAL'` with a `"Scan Missing Transitions"` CTA.
- **Alternative Paths:** Toggle between `In-Range (^/~)` risks and `Latest Major Jump` risks.
- **Completion Criteria:** Developer knows exact safe version pin and can click directly into the breaking `.d.ts` diff.

#### Journey 6: Enqueuing an Unanalyzed Package Pair (Redis Dedup + GH Actions)
- **Actors:** Anonymous Visitor / App Developer / System.
- **Preconditions:** Requested `(pkg, from, to)` is absent from `version_pair_diffs`; package not on `abuse_blocklist`.
- **User Actions:** Clicks `"Analyze Transition"` or submits uncached `/compare` or `/audit` miss.
- **System Behavior:** Validates package & versions exist on npm. Computes canonical dedup key `scan:lock:{pkg}:{from}:{to}`. Attempts `Redis SETNX` (TTL 10 min). If already locked, returns existing `jobId` (`202 Accepted`, `deduplicated: true`). Otherwise creates `scan_jobs` row (`QUEUED`) with `callback_nonce`, dispatches GitHub Actions `workflow_dispatch`, and returns `jobId`.
- **Screens:** `/compare/[...name]`, `/jobs/[id]`.
- **Backend Ops:** `POST /api/scans`, GitHub REST API `POST /repos/{owner}/{repo}/actions/workflows/{id}/dispatches`.
- **Data Changes:** Inserts `scan_jobs`; creates Redis dedup key and decrements IP/user quota counter.
- **Notifications:** UI polls `GET /api/jobs/[id]`.
- **Permissions:** Public (IP quota `5 scans/hr`); Authenticated (`25 scans/hr`); Admin (unlimited).
- **Error Conditions:** Rate limit exceeded (`429` with `Retry-After`); GH API dispatch failure rolls back Redis lock and marks `scan_jobs` `FAILED_DISPATCH`.
- **Alternative Paths:** Batch audit misses enqueue a single `BATCH_SCAN` dispatch (up to 5 pairs per worker run) to conserve concurrency.
- **Completion Criteria:** Exactly one worker job exists for `(pkg, from, to)` regardless of concurrent requests.

```mermaid
sequenceDiagram
    actor User
    participant Web as Next.js API (Vercel)
    participant Redis as Upstash Redis
    participant DB as Neon Postgres
    participant GH as GitHub Actions Worker

    User->>Web: POST /api/scans (pkg, from, to)
    Web->>Redis: Check IP/User Rate Limit
    Web->>DB: Check cached version_pair_diffs
    alt Cache Hit
        DB-->>Web: Return diffId
        Web-->>User: 200 OK (cached)
    else Cache Miss
        Web->>Redis: SET scan:lock:pkg:from:to jobId NX EX 600
        alt Already In-Flight
            Redis-->>Web: Existing jobId
            Web-->>User: 202 Accepted (coalesced jobId)
        else New Job
            Web->>DB: INSERT scan_jobs (QUEUED, nonce)
            Web->>GH: POST workflow_dispatch (jobId, pkg, from, to)
            GH-->>Web: 204 No Content
            Web-->>User: 202 Accepted (jobId)
        end
    end
```

#### Journey 7: Real-Time Worker Job Progress Tracking in the UI
- **Actors:** Visitor / App Developer.
- **Preconditions:** `jobId` created in Journey 6.
- **User Actions:** Waits on `/jobs/[id]` or `/compare/...` inline progress banner.
- **System Behavior:** TanStack Query polls `GET /api/jobs/[id]` every `2.5s` (exponentially backing off to `5s` after 30s). Worker pushes lightweight signed heartbeat progress (`FETCHING_TARBALL`, `PARSING_AST`, `DIFFING_TYPES`) or completion callback. Upon `COMPLETED`, UI auto-transitions/unlocks the diff view.
- **Screens:** `/jobs`, `/jobs/[id]`, `/compare/[...name]`.
- **Backend Ops:** `GET /api/jobs/[id]`, `POST /api/internal/worker/progress` (HMAC-signed).
- **Data Changes:** Updates `scan_jobs.status`, `stage_detail`, `started_at`, `completed_at`, `duration_ms`.
- **Notifications:** Toast / auto-redirect when complete.
- **Permissions:** Public read on public package scan jobs.
- **Error Conditions:** Exceeds 120s without heartbeat -> UI shows `"Worker Queued / Delayed on GitHub Actions"` note; stale reaper transitions dead jobs at 10m.
- **Alternative Paths:** User can bookmark `/jobs/[id]` or leave; result persists permanently in Postgres once finished.
- **Completion Criteria:** Visitor sees live pipeline stages and transitions seamlessly to completed diff.

#### Journey 8: Secure Tarball Streaming, Decompression Protection & Extraction
- **Actors:** GitHub Actions Worker (`@semvercop/tarball-sandbox`).
- **Preconditions:** Job dispatched with `(pkg, version, distTarballUrl, integrity)`.
- **User Actions:** Automated worker execution.
- **System Behavior:** Validates `distTarballUrl` matches `https://registry.npmjs.org/*` or `https://registry.yarnpkg.com/*`. Streams HTTP response -> verifies SHA-512/SHA-1 integrity -> enforces compressed cap (`<= 25 MB`) -> pipes through `zlib.createGunzip()` with inflated byte counter (`<= 100 MB` abort) -> parses headers via `tar-stream` in memory -> rejects non-file entries (symlinks, links) and `..` paths -> retains **only** `package.json`, `.d.ts`, `.d.mts`, `.d.cts` (`<= 30 MB` total declarations, `<= 2,500` files). Zero disk writes, zero JS execution.
- **Screens:** Reflected in `/jobs/[id]` stage logs.
- **Backend Ops:** Worker internal pipeline.
- **Data Changes:** In-memory `VirtualFileMap` only.
- **Notifications:** Emits structured error code (`TARBALL_TOO_LARGE`, `BOMB_DETECTED`, `INTEGRITY_MISMATCH`) on failure.
- **Permissions:** Isolated ephemeral GH runner with no DB credentials (only callback HMAC secret).
- **Error Conditions:** Any security limit breach aborts stream immediately and reports `FAILED_SECURITY_LIMIT`.
- **Alternative Paths:** If package ships no `.d.ts` files (`types: none`), worker queries `@types/<normalized>` sibling existence and tags `NO_BUNDLED_TYPES`.
- **Completion Criteria:** Clean, verified in-memory `Map<posixPath, string>` of declarations and `package.json`.

#### Journey 9: AST Surface Extraction & Deterministic Rule Classification (`0.x.y` vs `>=1.0.0`)
- **Actors:** Worker AST Engine (`@semvercop/ast-engine`).
- **Preconditions:** Extracted `VirtualFileMap` for `fromVersion` and `toVersion`.
- **User Actions:** Automated worker execution.
- **System Behavior:** Resolves `package.json` `exports` / `types` / `typings` / `typesVersions` into canonical entrypoints. Loads both versions into in-memory `ts.CompilerHost` + `ts.createProgram`. Extracts normalized symbol surface + SHA-256 `surface_hash`. If `surface_hash` matches, skips diff (`0` type findings). Otherwise runs `ts.TypeChecker` directional assignability + structural checks, applying variance rules, `@internal` filtering, `0.x.y` vs `>=1.0.0` classification, and `@types/*` policy tagging.
- **Screens:** Findings later viewed on `/compare/[...name]`.
- **Backend Ops:** Pure deterministic TypeScript computation inside worker.
- **Data Changes:** Produces canonical compressed `ast_snapshot` JSON + `diff_findings` payload.
- **Notifications:** None directly.
- **Permissions:** Sandbox-only execution.
- **Error Conditions:** Type instantiation depth (`TS2589`) or uninstantiated conditional generics emit `UNVERIFIED_COMPLEX_GENERIC` (`INFO / LOW_CONFIDENCE`) rather than false breaking error.
- **Alternative Paths:** Identical consecutive snapshots reuse existing `ast_snapshots.id` via `surface_hash`.
- **Completion Criteria:** Deterministic JSON report with zero uncaught compiler crashes.

#### Journey 10: Manifest-Only Breaking Detection (`exports`, `engines.node`, `peerDependencies`)
- **Actors:** Worker Manifest Comparator.
- **Preconditions:** Parsed `package.json` for `fromVersion` and `toVersion`.
- **User Actions:** Automated during Journey 9.
- **System Behavior:** Diffs normalized `exports` subpath map (`"."`, `"./sub"`, `"import"`, `"require"`, `"types"`), `engines.node` minimum semver floor, and `peerDependencies` major bounds. Removing an exported subpath or `types` condition triggers `REMOVED_SUBPATH_EXPORT` (`HIGH` `Manifest Break`); raising `engines.node` or bumping `peerDependency` major triggers `ENGINES_NODE_BUMP` / `PEER_DEP_MAJOR_BUMP` (`MEDIUM` `Runtime Policy Shift`).
- **Screens:** `/pkg/[...name]` Manifest Delta tab, `/compare/[...name]`.
- **Backend Ops:** Worker manifest diff module -> persisted in `diff_findings` & `snapshot_manifests`.
- **Data Changes:** Adds manifest findings even if `.d.ts` files are unchanged or absent.
- **Notifications:** Included in watchlist/PR alerts if threshold matches.
- **Permissions:** Public read.
- **Error Conditions:** Invalid semver string in `engines.node` logged as `UNPARSEABLE_ENGINE_RANGE` warning.
- **Alternative Paths:** Package moving from legacy `main`/`types` to `exports` without preserving root `"."` `types` flagged as `ROOT_TYPES_RESOLUTION_BREAK`.
- **Completion Criteria:** Manifest contract regressions caught even for pure-JS or minimally typed packages.

#### Journey 11: Signed Worker Webhook Callback Ingestion & Idempotent Persistence
- **Actors:** GitHub Actions Worker -> Next.js Callback API.
- **Preconditions:** Worker completed scan; holds `SEMVERCOP_CALLBACK_SECRET`.
- **User Actions:** Automated HTTP `POST /api/internal/worker/callback`.
- **System Behavior:** Worker signs `${timestamp}.${nonce}.${rawBody}` using HMAC-SHA256 (`X-SemVerCop-Signature`, `X-SemVerCop-Timestamp`, `X-SemVerCop-Nonce`). Next.js verifies signature with timing-safe comparison, rejects timestamps older than 5 minutes, checks `worker_callbacks` / Redis for `(jobId, nonce)` replay, then runs a single Drizzle Postgres transaction: upserts `ast_snapshots` (by `surface_hash`), inserts `version_pair_diffs` + `diff_findings`, updates `compatibility_scores`, marks `scan_jobs = COMPLETED`, releases Redis dedup lock, invalidates package caches, and triggers alert evaluation.
- **Screens:** Updates `/jobs/[id]`, `/pkg/[...name]`, `/compare/[...name]`.
- **Backend Ops:** `POST /api/internal/worker/callback`.
- **Data Changes:** Transactional write across snapshots, diffs, scores, callbacks, and job status.
- **Notifications:** Dispatches watchlist/QStash alert evaluation if `bumpViolation` detected.
- **Permissions:** Internal HMAC auth only (public requests rejected `401`).
- **Error Conditions:** Invalid/expired HMAC (`401`); duplicate callback (`200 OK` idempotent no-op); DB transient failure (`503` so worker retries up to 3 times with backoff).
- **Alternative Paths:** Failure callback (`status: 'FAILED'`) records structured error code & increments retry counter / moves to dead-letter state.
- **Completion Criteria:** Zero partial DB writes and safe idempotency under callback retries.

#### Journey 12: GitHub OAuth Sign-In and Session Creation
- **Actors:** Anonymous Visitor -> Authenticated App Developer.
- **Preconditions:** GitHub OAuth app configured with `Better Auth`.
- **User Actions:** Clicks `"Sign in with GitHub"` in header -> authorizes OAuth consent -> redirected back to app.
- **System Behavior:** `Better Auth` validates OAuth state/PKCE, exchanges code for GitHub user profile + email, upserts `users` + `accounts`, creates default personal `workspaces` row on first sign-in, issues HTTP-only `Secure` `SameSite=Lax` session cookie (`sessions` table), and redirects to `/dashboard` or return URL.
- **Screens:** `/login` (modal or page), `/dashboard`.
- **Backend Ops:** `/api/auth/[...all]` (`Better Auth` handler).
- **Data Changes:** Upserts `users`, `accounts`, `sessions`, `workspaces`, writes `audit_logs` (`USER_SIGN_IN`).
- **Notifications:** None.
- **Permissions:** Standard least-privilege OAuth scopes initially (`read:user`, `user:email`); elevated `repo` / GitHub App installation requested incrementally only when linking private repos.
- **Error Conditions:** OAuth cancelled or GitHub outage -> clean error toast with retry; blocked user rejected (`403`).
- **Alternative Paths:** Existing user logging in refreshes profile avatar/username.
- **Completion Criteria:** User has active authenticated session and personal workspace.

#### Journey 13: Creating and Managing a Dependency Watchlist
- **Actors:** Authenticated App Developer.
- **Preconditions:** Signed-in session.
- **User Actions:** Opens `/dashboard`, creates watchlist `"Core Frontend Stack"`, adds packages (`zod`, `react-router-dom`, `axios`), sets severity threshold (`HIGH_ONLY` vs `ALL_INCLUDING_RUNTIME`), and picks channels (Resend Email / Outbound Webhook).
- **System Behavior:** Validates package names against npm, persists `watchlists`, `watchlist_items`, and `alert_rules` scoped to user's `workspace_id`. Displays live stability summary of watched packages.
- **Screens:** `/dashboard`, `/pkg/[...name]` (`"Add to Watchlist"` button).
- **Backend Ops:** `POST /api/watchlists`, `PATCH /api/watchlists/[id]`, `DELETE /api/watchlists/[id]`.
- **Data Changes:** Inserts/updates `watchlists`, `alert_rules`, `audit_logs`.
- **Notifications:** Optional test webhook ping (`"Send Test Alert"`).
- **Permissions:** Strict workspace ownership check (`workspace.owner_id === session.userId`).
- **Error Conditions:** Free-tier cap (e.g., max 50 watched packages/workspace) enforced gracefully; invalid webhook URL (non-HTTPS or private IP SSRF) blocked by validation.
- **Alternative Paths:** Import watchlist directly from pasted `package.json`.
- **Completion Criteria:** Watchlist active and registered for scheduled polling evaluation.

#### Journey 14: Connecting a GitHub Repository and Syncing `package.json` / Lockfile Changes
- **Actors:** Authenticated App Developer.
- **Preconditions:** Signed-in user; GitHub repo accessible via public GitHub API or user's authorized GitHub App / OAuth scope.
- **User Actions:** Clicks `"Link GitHub Repo"` on `/dashboard`, selects repository + branch + manifest path (`package.json` / `apps/web/package.json`), clicks `Sync Now`.
- **System Behavior:** Fetches `package.json` (and optional `package-lock.json`) via GitHub Contents API, parses dependencies, runs Blast-Radius Audit (Journey 4/5), saves `linked_repos` snapshot, and auto-populates linked watchlist if enabled.
- **Screens:** `/dashboard`, `/audit/[id]`.
- **Backend Ops:** `POST /api/repos/link`, `POST /api/repos/[id]/sync`.
- **Data Changes:** Inserts/updates `linked_repos`, creates associated `lockfile_audits` row.
- **Notifications:** Dashboard badge showing `"N in-range breaking updates found"`.
- **Permissions:** Workspace owner; rejects repos user lacks read access to.
- **Error Conditions:** GitHub rate limit (`403`/`429`) handled with ETag caching; missing `package.json` at path returns clear `404` guidance.
- **Alternative Paths:** Optional GitHub webhook on `push` to `package.json` triggers automatic re-sync.
- **Completion Criteria:** Repository dependencies mirrored in SemVerCop with live upgrade safety status.

#### Journey 15: Scheduled npm Registry Polling Detecting a New Violating Release
- **Actors:** Scheduled Cron (GitHub Actions Cron + `Upstash QStash` / internal poll endpoint).
- **Preconditions:** Watched packages and flagship packages tracked in `registry_poll_cursors`.
- **User Actions:** Automated hourly/6-hourly sweep.
- **System Behavior:** Queries `registry.npmjs.org/<pkg>` using `Accept: application/vnd.npm.install-v1+json` and `If-None-Match: <etag>`. On `304 Not Modified`, skips instantly (zero parsing!). On `200`, compares `dist-tags.latest` and newly published versions against `package_versions`. For any unseen version `vN`, resolves previous version `vN-1` on same major/minor line and enqueues `WATCH_POLL_SCAN` job.
- **Screens:** Visible in `/jobs` and `/admin`.
- **Backend Ops:** `POST /api/internal/cron/poll-registry`, GitHub Actions workflow.
- **Data Changes:** Updates `registry_poll_cursors.etag` & `last_polled_at`; creates `scan_jobs` for new releases.
- **Notifications:** When callback completes with findings matching alert rules, triggers Journey 16.
- **Permissions:** Internal signed cron secret / QStash signature verification.
- **Error Conditions:** npm `429` triggers jittered backoff and preserves cursor for next batch.
- **Alternative Paths:** Splits large watched queues across cursor pages to stay under workflow runtime limits.
- **Completion Criteria:** Newly published violating npm releases detected and scanned automatically within polling window.

#### Journey 16: Sending Resend Violation Alerts and Signed Outbound Webhooks
- **Actors:** Alert Dispatcher -> App Developer.
- **Preconditions:** Worker callback stored `diff_findings` violating active `alert_rules`.
- **User Actions:** Passive receipt (email inbox or Slack/Discord/custom webhook endpoint).
- **System Behavior:** Evaluates matching `watchlists` + `alert_rules`. Checks `alert_deliveries` dedup key (`rule_id + diff_id`) so identical alerts never fire twice. Enforces **Resend daily quota guardrail**: instant alerts reserved for `HIGH` breaks if daily count `< 80/100`; otherwise batches into daily digest email. Outbound webhooks signed with `X-SemVerCop-Signature` (workspace webhook secret) and dispatched with 3 retries via QStash/worker.
- **Screens:** `/dashboard` Alert History tab.
- **Backend Ops:** `AlertService.dispatchForDiff(diffId)`, Resend SDK, `fetch` webhook delivery.
- **Data Changes:** Inserts `alert_deliveries` (`PENDING -> SENT / FAILED / QUOTA_DEFERRED`).
- **Notifications:** Email with package name, bump (`1.4.2 -> 1.4.3`), breaking symbol summary, safe-pin advice, and link to `/compare/...`.
- **Permissions:** Respects workspace notification opt-outs & unsubscribes.
- **Error Conditions:** Resend `429` daily cap reached -> defers to next-day digest; dead webhook endpoint disabled automatically after 5 consecutive failures.
- **Alternative Paths:** User configures Slack-compatible webhook payload format.
- **Completion Criteria:** Developer alerted cleanly without quota exhaustion or duplicate email spam.

#### Journey 17: GitHub PR Comment / Status Check for Dependabot or Renovate Bumps
- **Actors:** CI/CD Pipeline (`@semvercop/action` or GitHub Webhook) + App Developer.
- **Preconditions:** Repo uses `SemVerCop` GitHub Action (with scoped API token) or connected PR webhook.
- **User Actions:** Dependabot/Renovate opens PR modifying `package.json` or `package-lock.json`.
- **System Behavior:** Action parses changed dependencies `(name, fromVer, toVer)` from PR diff, calls `POST /api/v1/pr-check` with `Authorization: Bearer svc_...`. SemVerCop checks cached diffs, queues any cache misses (waiting up to bounded timeout or posting pending link), and returns structured Markdown summary. Action posts/updates single sticky PR comment showing breaking `.d.ts` changes, manifest shifts, and safe pins.
- **Screens:** GitHub PR UI + `/audit/[id]` deep link.
- **Backend Ops:** `POST /api/v1/pr-check` (API key auth).
- **Data Changes:** Creates `lockfile_audits` (`source = 'GITHUB_PR'`) and updates `api_tokens.last_used_at`.
- **Notifications:** Sticky PR comment + optional check failure exit code if `HIGH` break found.
- **Permissions:** Valid hashed API token; rate-limited per workspace.
- **Error Conditions:** Invalid/revoked token (`401`); unanalyzed package times out within CI step -> posts `"Scan Queued"` link to `/jobs/[id]` instead of blocking indefinitely.
- **Alternative Paths:** `npx semvercop check` CLI uses the exact same `/api/v1/pr-check` endpoint locally.
- **Completion Criteria:** PR reviewer sees exact `.d.ts` breaking changes right inside the Dependabot/Renovate PR.

#### Journey 18: Viewing and Filtering the SemVer Honesty Leaderboard
- **Actors:** Anonymous Visitor / Evaluator / Maintainer.
- **Preconditions:** `leaderboard_snapshots` populated for packages meeting minimum release threshold (e.g., `>= 5` analyzed strict `>=1.0.0` releases).
- **User Actions:** Opens `/leaderboard`, filters by ecosystem category (`Validation`, `HTTP`, `UI`, `ORM`, `Testing`), time window (`6m`, `12m`, `All`), or searches package; toggles `"Include 0.x.y / @types/* informational view"`.
- **System Behavior:** Serves cached `leaderboard_snapshots` ranked by deterministic **SemVer Reliability Score (`0–100`)**, showing clean transition rate, confirmed type breaks, manifest breaks, and disputed/adjusted count—explicitly framed as objective compatibility telemetry.
- **Screens:** `/leaderboard`, links to `/pkg/[...name]` and `/rules`.
- **Backend Ops:** `GET /api/leaderboard?category=...&window=...`.
- **Data Changes:** Read-only (refreshed periodically after new diffs or dispute resolutions).
- **Notifications:** None.
- **Permissions:** Public.
- **Error Conditions:** Empty filter combination displays clear reset action.
- **Alternative Paths:** Sort by `Highest Reliability`, `Most Transitions Analyzed`, or `Recent Breaking Releases`.
- **Completion Criteria:** Visitor explores ecosystem compatibility trends without misleading `0.x.y` or `@types/*` penalties.

#### Journey 19: Maintainer Package Ownership Verification
- **Actors:** Authenticated User -> Verified Library Maintainer.
- **Preconditions:** Signed in via GitHub OAuth.
- **User Actions:** Visits `/pkg/[...name]` or `/maintainer`, clicks `"Claim Maintainer Access"`, selects package.
- **System Behavior:** SemVerCop fetches package metadata from `registry.npmjs.org` (`repository.url`, `maintainers`, `dist.attestations` / npm provenance if present) and checks GitHub API: (a) User's GitHub username/org admin status on the package's verified `repository.url`, OR (b) User verifies ownership via a temporary challenge token in a package's GitHub repo file / release tag / npm `maintainers` email verification. On match, creates `maintainer_claims` (`VERIFIED`).
- **Screens:** `/maintainer`, `/pkg/[...name]`.
- **Backend Ops:** `POST /api/maintainer/claims`, `POST /api/maintainer/claims/[id]/verify`.
- **Data Changes:** Inserts `maintainer_claims` (`PENDING -> VERIFIED / REJECTED`), `audit_logs`.
- **Notifications:** Confirmation banner & email if enabled.
- **Permissions:** Authenticated user; verified proof strictly checked server-side against canonical npm packument `repository.url` (preventing spoofed claims on forks).
- **Error Conditions:** Forked repo mismatch (`403` rejected); missing `repository.url` in npm packument -> falls back to manual Admin-reviewed verification with npm maintainer proof.
- **Alternative Paths:** Pre-publish CLI dry-run via `POST /api/v1/dry-run` works even before claiming, while claiming unlocks badge customization & disputes.
- **Completion Criteria:** Verified maintainer badge & dispute controls unlocked for that package.

#### Journey 20: Maintainer Submitting a False-Positive Dispute or Release Annotation
- **Actors:** Verified Library Maintainer + Platform Admin.
- **Preconditions:** Verified `maintainer_claims` for package; target `diff_findings` row exists.
- **User Actions:** Opens finding on `/compare/[...name]` or `/maintainer`, clicks `"Annotate / Dispute Finding"`, chooses `FALSE_POSITIVE_GENERIC`, `INTENTIONAL_BUGFIX`, `INTERNAL_API_ONLY`, or `CONTEXT_NOTE`, attaches rationale + TypeScript repro link, submits.
- **System Behavior:** Inserts `finding_disputes` (`OPEN`). Public UI immediately displays `"Maintainer Context Note"` badge next to the finding (transparent, never silently deleted!). Admin reviews in `/admin` (`OPEN -> UNDER_REVIEW -> ACCEPTED_FALSE_POSITIVE / UPHELD`). If `ACCEPTED_FALSE_POSITIVE`, finding is marked `suppressed_by_dispute = true`, `compatibility_scores` and `leaderboard_snapshots` are recomputed, and SVG badge cache is invalidated.
- **Screens:** `/compare/[...name]`, `/maintainer`, `/admin`.
- **Backend Ops:** `POST /api/disputes`, `PATCH /api/admin/disputes/[id]`.
- **Data Changes:** Inserts `finding_disputes`, updates `diff_findings`, `compatibility_scores`, `leaderboard_snapshots`, `audit_logs`.
- **Notifications:** Resend email to maintainer upon resolution.
- **Permissions:** Only verified maintainer of `pkg` may open dispute; only Admin may set `ACCEPTED_FALSE_POSITIVE` / `UPHELD`.
- **Error Conditions:** Duplicate open dispute on same finding rejected (`409`).
- **Alternative Paths:** Maintainer submits non-dispute **Release Annotation** (published immediately with `"Maintainer Note"` label without altering score).
- **Completion Criteria:** False positives are transparently corrected and score recalculated deterministically.

#### Journey 21: Embedding and Serving Cached SVG Reliability Badges
- **Actors:** Maintainer (embedder) + GitHub README Visitors (consumers).
- **Preconditions:** Package analyzed (`compatibility_scores` row exists or unanalyzed fallback available).
- **User Actions:** Maintainer copies Markdown snippet from `/pkg/[...name]` or `/maintainer` (`![SemVerCop](https://.../badge/zod.svg)`) and embeds in `README.md`.
- **System Behavior:** `GET /badge/[...name].svg` checks Upstash Redis cache (`badge:svg:{pkg}`, TTL 1h). On miss, queries lightweight `compatibility_scores` row (no heavy joins!), generates clean deterministic SVG (Score + Clean Rate or `0.x.y Unstable` / `DefinitelyTyped` / `Pending`), writes Redis, and returns `Content-Type: image/svg+xml` with `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`.
- **Screens:** `/pkg/[...name]`, `/maintainer`, external GitHub READMEs.
- **Backend Ops:** `GET /api/badge/[...name]` (Edge/CDN cacheable).
- **Data Changes:** None on cache hit (zero Neon Postgres wakeups!).
- **Notifications:** None.
- **Permissions:** Public; XSS-safe XML escaping of package name & score text.
- **Error Conditions:** Unknown package returns neutral `"SemVerCop | unanalyzed"` gray SVG (`200 OK` so GitHub camo proxy doesn't show broken image).
- **Alternative Paths:** Query params `?style=flat|for-the-badge` and `?metric=score|clean-rate`.
- **Completion Criteria:** Badge renders in `< 30ms` from edge/Redis cache without exhausting Neon CU-hours.

#### Journey 22: Handling Worker Job Timeout, OOM, or Corrupted Tarball Failures
- **Actors:** GitHub Actions Worker + Stale-Job Reaper + User.
- **Preconditions:** Job running in GitHub Actions.
- **User Actions:** Automated error handling.
- **System Behavior:** (a) **Known terminal failure** (tarball `>25 MB`, decompression bomb, `404` missing tarball, corrupted `.tgz`): worker sends signed `FAILED` callback with `error_code` and `retryable = false`. (b) **Transient failure** (npm `429`/`503`, network reset): worker retries locally with jitter, else sends `FAILED` with `retryable = true` (auto-requeued up to 2 times). (c) **Silent crash / runner OOM / timeout** (no callback received): Scheduled Stale-Job Reaper finds `scan_jobs` stuck in `QUEUED`/`RUNNING` `> 10 min`, marks `FAILED_TIMEOUT`, releases Redis lock, and moves to dead-letter view if retries exhausted.
- **Screens:** `/jobs/[id]`, `/admin`.
- **Backend Ops:** `POST /api/internal/worker/callback`, `POST /api/internal/cron/reap-stale-jobs`.
- **Data Changes:** Updates `scan_jobs` (`FAILED_*` / `DEAD_LETTER`), releases Redis dedup key, logs diagnostic metadata.
- **Notifications:** UI shows human-readable failure reason (e.g., `"Skipped: @types/node declaration size exceeds 30 MB worker safety cap"`).
- **Permissions:** Internal HMAC / Cron auth.
- **Error Conditions:** Endless retry loops prevented via `attempt_count <= 3` cap.
- **Alternative Paths:** Oversized packages flagged automatically for Admin review / `abuse_blocklist` tuning.
- **Completion Criteria:** No job stays stuck in `RUNNING` indefinitely; Redis lock never deadlocks future requests.

#### Journey 23: Admin Inspecting Dead-Letter Jobs and Triggering Safe Re-Scans
- **Actors:** Platform Admin.
- **Preconditions:** Authenticated user with `role = 'admin'`.
- **User Actions:** Opens `/admin`, views Dead-Letter Queue tab, inspects error trace (`error_code`, `attempt_count`, payload), adjusts blocklist or triggers `"Force Re-Scan"` (or `"Invalidate Cache & Re-Diff"`).
- **System Behavior:** Verifies admin role, logs action in `audit_logs`, clears old `version_pair_diffs` (if forced) and Redis caches, resets `attempt_count`, and dispatches fresh `workflow_dispatch` job.
- **Screens:** `/admin`, `/jobs/[id]`.
- **Backend Ops:** `GET /api/admin/jobs`, `POST /api/admin/jobs/[id]/replay`, `POST /api/admin/blocklist`.
- **Data Changes:** Updates `scan_jobs`, `abuse_blocklist`, writes `audit_logs`.
- **Notifications:** UI confirmation toast.
- **Permissions:** Strictly `users.role === 'admin'` (`403` otherwise).
- **Error Conditions:** Blocklisted package cannot be re-scanned until explicitly unblocked (`409`).
- **Alternative Paths:** Bulk-replay all `FAILED_TIMEOUT` jobs from past 24h after transient GitHub outage.
- **Completion Criteria:** Admin recovers failed pipeline jobs safely with full audit trail.

#### Journey 24: Flagship Package Dataset Seeding & Demo Reset
- **Actors:** Platform Admin / CI Seeding Pipeline.
- **Preconditions:** Database migrated; curated list of top 50–100+ popular TS npm packages (`data/flagship-packages.json`).
- **User Actions:** Runs `pnpm seed:flagship` locally or triggers `seed-flagship.yml` GitHub Actions workflow (`Admin Console -> Seed Flagship Queue`).
- **System Behavior:** Iterates flagship list politely (respecting npm concurrency `<= 3` and `If-None-Match` ETags), picks last ~8–12 published versions per package (ensuring real known breaking and clean transitions are included), runs `@semvercop/ast-engine` + `@semvercop/tarball-sandbox` directly in worker batches, persists snapshots/diffs/scores, populates `leaderboard_snapshots`, and warms Upstash Redis top-package caches. Optionally resets curated demo audit records cleanly without wiping production user data.
- **Screens:** `/admin`, reflected across `/`, `/leaderboard`, `/pkg/[...name]`.
- **Backend Ops:** `seed-flagship` worker CLI + `POST /api/admin/seed/trigger`.
- **Data Changes:** Populates `npm_packages`, `package_versions`, `ast_snapshots`, `version_pair_diffs`, `diff_findings`, `compatibility_scores`, `leaderboard_snapshots`.
- **Notifications:** Summary report in GH Actions log & `/admin`.
- **Permissions:** Admin only.
- **Error Conditions:** Individual package failure logs warning and continues seeding remaining packages; idempotent upsert prevents duplicate rows.
- **Alternative Paths:** `"Demo Data Refresh"` ensures `/` sample `package.json` audits always resolve 100% from cache.
- **Completion Criteria:** Live website serves 50–100+ real, rich TypeScript packages instantaneously on first visit.

---

## 2.4 Functional Requirements Catalogue

Every requirement below is testable and maps to modules in [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) and tasks in [14-master-task-tracker.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/14-master-task-tracker.md).

| ID | Name | Description | Actor | Preconditions | Business Rules | Validation | Expected Behaviour | Failure Behaviour | Dependencies | Acceptance Criteria | Priority |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `AUTH-001` | GitHub OAuth & Session Auth | Sign in/out via GitHub OAuth using `Better Auth`, creating default workspace and secure cookie session. | App Dev / Maintainer / Admin | Valid GitHub OAuth credentials configured. | Single account supports App Dev + Verified Maintainer roles; Admin promoted via allowlist/DB role. | Valid OAuth `state`, PKCE, non-empty GitHub user ID. | Upserts `users`/`accounts`, creates personal `workspaces` on first login, sets `HttpOnly`/`Secure`/`SameSite=Lax` cookie. | Rejects invalid state (`400`), blocked users (`403`); displays retry UI on GH outage. | None | Sign-in creates persistent session across reloads; sign-out invalidates DB session. | **P1** (Phase 7) |
| `AUTH-002` | Scoped Personal API Keys | Create, list, and revoke hashed API tokens (`svc_live_...`) for CLI and GitHub PR Action usage. | App Dev / Maintainer | Authenticated user in workspace. | Store SHA-256 hash + 8-char prefix only; plaintext shown once on creation; scoped (`pr:check`, `scan:trigger`). | Label 1–64 chars; max 10 active tokens per workspace. | Generates cryptographically random token, stores hash, returns plaintext once. | Returns `401` on invalid/revoked token; `422` if quota exceeded. | `AUTH-001` | Plaintext never stored in DB; revoked token fails immediately on `/api/v1/pr-check`. | **P1** (Phase 7) |
| `NPM-001` | npm Packument Ingestion & Caching | Fetch version metadata, timestamps, `dist.tarball`, `integrity`, `exports`, `engines`, `peerDependencies` from `registry.npmjs.org`. | System / Worker | Valid npm package name. | Prefer `application/vnd.npm.install-v1+json` where timestamps aren't needed; store `ETag` (`If-None-Match`). | Strict npm package name regex (scoped & unscoped, max 214 chars). | Returns normalized version list; `304` reuses cached metadata; polite backoff on `429`. | Returns `404` for unknown package; `503` stale-fallback if npm unreachable. | None | `304` skips parsing; `429` triggers exponential backoff without crashing caller. | **P0** (Phase 2) |
| `NPM-002` | Sibling `@types/*` Discovery | Detect JS-only packages missing bundled `.d.ts` and resolve corresponding `@types/<name>` package. | System / Worker | `NPM-001` metadata shows no `types`/`typings`/`.d.ts`. | Scoped `@scope/pkg` maps to `@types/scope__pkg`. Flag `@types/*` with DT patch policy notice. | Valid npm package name mapping. | Links sibling `@types/*` metadata on `/pkg/[...name]` and offers type-check against DT versions. | Marks `NO_BUNDLED_TYPES` cleanly if no `@types/*` exists. | `NPM-001` | `@types/lodash` and `@types/scope__pkg` resolve accurately; DT banner displayed. | **P1** (Phase 2) |
| `TAR-001` | Hardened In-Memory Tarball Sandbox | Stream-download and extract `.tgz` in memory via `tar-stream` + `zlib` without writing to disk or running scripts. | Worker | Validated `dist.tarball` URL from `NPM-001`. | Allowlist hosts (`registry.npmjs.org`, `registry.yarnpkg.com`); verify SHA integrity; ignore `.js`/scripts; reject symlinks/`..`. | Compressed `<= 25 MB`; inflated `<= 100 MB`; declarations `<= 30 MB` & `<= 2,500` files. | Extracts `package.json` and `.d.ts`/`.d.mts`/`.d.cts` into `VirtualFileMap`. | Aborts stream mid-flight on bomb/path-traversal/SSRF; reports structured `TAR_*` error. | `NPM-001` | Security tests prove zip-slip, symlinks, bombs, and non-registry URLs are blocked 100%. | **P0** (Phase 2) |
| `AST-001` | Entrypoint Resolution & Virtual `ts.createProgram` | Map `package.json` `exports`, `types`, `typings`, and `typesVersions` to declaration entrypoints in memory. | Worker AST Engine | `TAR-001` `VirtualFileMap`. | Honor condition order (`types`, `import`, `require`, `default`); support wildcard subpaths (`./*`); zero disk access. | Valid JSON `package.json`; fallback to `index.d.ts` if fields omitted. | Produces canonical entrypoint map and instantiates isolated `ts.Program` + `ts.TypeChecker`. | Emits `MISSING_TYPES` or `UNRESOLVABLE_EXPORT` if target `.d.ts` missing from tarball. | `TAR-001` | Matches TypeScript `node16`/`bundler` type entrypoints on multi-export fixture packages. | **P0** (Phase 3) |
| `AST-002` | Canonical Surface Extraction & SHA-256 Deduplication | Extract normalized exported symbol graph per entrypoint and compute content-addressed SHA-256 `surface_hash`. | Worker AST Engine | `AST-001` `ts.Program`. | Respect `@internal` tags; normalize exports, overloads, generics, optionality, `readonly`; gzip-compress canonical JSON. | Snapshot payload `<= 2 MB` compressed per version. | Stores deduplicated `ast_snapshots` row; skips diff when `from.surface_hash === to.surface_hash`. | Caps huge symbol trees cleanly (`SURFACE_TOO_LARGE` graceful warning). | `AST-001` | Unchanged patch releases share one `ast_snapshots` row and diff in `<10ms`. | **P0** (Phase 3) |
| `DIFF-001` | Hybrid Compiler Assignability & Manifest Diffing | Compare two snapshots/programs (`v1` vs `v2`) using `ts.TypeChecker` assignability + `package.json` manifest deltas. | Worker AST Engine | `AST-002` outputs for `from` and `to`. | Enforce covariance (returns) vs contravariance (params); tag undecidable conditional generics as `UNVERIFIED_COMPLEX_GENERIC`. | Valid `fromVer !== toVer`. | Emits structured findings (`entrypoint`, `symbol`, `rule_id`, `before`, `after`, `explanation`, `repro_snippet`). | Logs partial unverified tag rather than false positive on `TS2589` depth errors. | `AST-002` | Golden fixture suite achieves `<5%` false positives across 50+ test cases. | **P0** (Phase 3) |
| `SEMVER-001` | Deterministic Rule Classification & Policy Framing | Map findings + version delta (`MAJOR`/`MINOR`/`PATCH`) + `0.x.y` / `@types/*` rules to 4-tier severity & SemVer compliance status. | Worker / Rule Engine | `DIFF-001` findings + version strings. | `>=1.0.0`: breaking type/export change in `minor`/`patch` = Violation; `0.x.y`: `0.minor` break = Pre-1.0 Break (not strict violation), `0.0.patch` = Caret Break; `@types/*`: DT Policy tag; `engines.node`/`peerDeps` = Runtime Shift; new patch export = Info. | Valid SemVer `from` and `to`. | Assigns `severity` (`HIGH`, `MEDIUM`, `INFO`), `category`, `confidence`, and `semver_violation` boolean. | Unparseable pre-release tags flagged as `NON_STANDARD_SEMVER`. | `DIFF-001` | `0.x.y`, `@types/*`, `engines.node`, and new patch exports classify identically to spec table. | **P0** (Phase 3) |
| `AUDIT-001` | `package.json` & Lockfile Blast-Radius Auditor | Parse pasted/uploaded `package.json` or `package-lock.json` (`v2`/`v3`, plus Stage-2 `pnpm`/`yarn` support), resolve `^`/`~` transitions, and generate `/audit/[id]`. | Visitor / App Dev | Valid JSON/lockfile input (`<= 2 MB`). | Anonymous: up to 100 direct deps, 30-day TTL, max 5 auto-queued cache misses. Auth: saved permanently. | Strict JSON schema validation; skip `workspace:*`/`file:`/`git:` cleanly. | Computes `current -> maxInRange -> latest`, flags in-range breaks, computes `safePinVersion`, exports Markdown PR summary. | Rejects malformed files (`400`); partial audits show clear coverage meter. | `NPM-001`, `SEMVER-001` | Sample React `package.json` resolves cached breaks + safe pins in `< 1.5s`; Markdown export valid. | **P0** (Phase 6) |
| `JOB-001` | Async Job Queue, Redis Dedup & Reaper | Manage scan lifecycle (`QUEUED -> FETCHING -> PARSING -> COMPLETED/FAILED/DEAD_LETTER`), Redis `SETNX` coalescing, and GH Actions dispatch. | Visitor / App Dev / Worker | Cache miss on scan request; Redis & GH token active. | Dedup key `scan:lock:{pkg}:{from}:{to}` (600s TTL); max 2 auto-retries; reaper sweeps stale jobs `> 10 min`. | Validated `(pkg, from, to)`; package not in `abuse_blocklist`. | Enqueues single GH `workflow_dispatch` even under 50 concurrent clicks; streams progress on `/jobs/[id]`. | Releases Redis lock on failure/timeout; transitions exhausted jobs to `DEAD_LETTER`. | `NPM-001` | Concurrent scan stress test produces 1 DB job + 1 GH dispatch; stale reaper cleans stuck jobs. | **P0** (Phase 4) |
| `JOB-002` | Signed Worker Callback Ingestion | Verify HMAC-SHA256 worker callbacks, prevent replay attacks, and persist snapshots/diffs transactionally. | Worker -> API | Dispatched `scan_jobs` row with nonce. | Verify `HMAC(secret, ts + '.' + nonce + '.' + body)` timing-safely; reject `|now - ts| > 300s`; idempotent on `(jobId, nonce)`. | Valid Zod schema payload (`<= 4 MB`). | Persists snapshots, diffs, scores, updates job, invalidates Redis, triggers alerts in one DB transaction. | Returns `401` on bad signature/replay; `503` on transient DB error. | `JOB-001` | Replay attack test fails `401`; duplicate valid callback returns `200` with zero duplicate rows. | **P0** (Phase 4) |
| `GH-001` | GitHub Repo Sync & PR Bump Check API | Link GitHub repositories to workspaces, sync manifests, and power `/api/v1/pr-check` comments on Dependabot/Renovate PRs. | App Dev / CI Action | `AUTH-001` / `AUTH-002`, valid repo access. | Read-only repo manifest fetch initially; sticky PR comment formatted with safe pins & `/compare` links. | Valid `owner/repo` + branch + API key (`pr:check`). | Syncs repo `package.json`/`lockfile`; PR endpoint returns structured JSON + Markdown summary. | Handles GitHub `403`/`404` gracefully; posts non-blocking `"Scan Queued"` if uncached. | `AUTH-001`, `AUTH-002`, `AUDIT-001` | Linked repo creates synced audit; PR check returns accurate Markdown on mock Dependabot diff. | **P1** (Phase 7–8) |
| `WATCH-001` | Dependency Watchlists & Scheduled Polling | Create/manage package watchlists and poll `registry.npmjs.org` via ETag cursors for new releases. | App Dev / Cron | `AUTH-001`, active workspace. | Max 50 packages/watchlist on free tier; poll batches respect npm concurrency `<= 3` and `304` ETags. | Valid npm names, valid severity filter (`HIGH_ONLY` / `ALL`). | Detects new version -> queues transition vs prior version -> updates `registry_poll_cursors`. | Pauses gracefully on npm `429`; preserves cursor for next run. | `AUTH-001`, `NPM-001`, `JOB-001` | Publishing mock new version in test triggers scan job + links to affected watchlists. | **P1** (Phase 7) |
| `ALERT-001` | Resend Email & Signed Outbound Webhooks | Dispatch violation notifications with Resend `100/day` quota protection and webhook SSRF/retry safety. | System -> App Dev | Watchlist rule matched on completed `JOB-002`. | Deduplicate by `(rule_id, diff_id)`; cap instant emails at `80/day` reserving `20` or batching digests; block private IPs on webhooks. | Verified email / valid HTTPS public webhook URL. | Sends formatted Resend email or HMAC-signed JSON webhook; logs `alert_deliveries`. | Defers excess emails to daily digest on `429`; disables webhook after 5 failures. | `WATCH-001`, `JOB-002` | Duplicate callback never sends 2 emails; private webhook URL (`127.0.0.1`, `169.254.*`) rejected. | **P1** (Phase 7) |
| `BOARD-001` | Deterministic Reliability Leaderboard | Compute and display transparent `0–100` SemVer Reliability Scores across packages (`>= 5` strict releases). | Visitor / Evaluator | Pre-computed `compatibility_scores`. | Exclude `0.x.y` and `@types/*` from strict violation penalties; exclude accepted disputes; show exact formula breakdown on `/rules`. | Valid category/window query params. | Renders fast cached `/leaderboard` with category filters, breakdown tooltips, and zero moral shaming. | Packages below min sample count show `"Insufficient Strict History"` instead of skewed score. | `SEMVER-001` | Formula reproducible to 2 decimal places from `diff_findings`; dispute flips score cleanly. | **P1** (Phase 9) |
| `BADGE-001` | Edge-Cached SVG Reliability Badges | Serve lightweight dynamic SVG badges (`/badge/[...name].svg`) for READMEs without waking Neon Postgres. | Maintainer / Public | Redis cache + `compatibility_scores`. | `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`; strict XML escaping. | Valid npm package name + style enum. | Returns valid `image/svg+xml` in `<30ms` from Redis/CDN; neutral gray SVG if unanalyzed. | Returns fallback SVG (`200 OK`) on DB sleep/miss so README images never break. | `BOARD-001` | XSS payload in query/name escaped; repeated badge hits cause 0 DB queries after warm-up. | **P1** (Phase 9) |
| `DISP-001` | Maintainer Verification & Dispute Workflow | Verify package ownership via GitHub repo/npm metadata and allow maintainers to annotate or dispute findings. | Maintainer / Admin | `AUTH-001`, package exists on npm. | Ownership checked against canonical npm `repository.url` / maintainer challenge; disputes transition `OPEN -> UNDER_REVIEW -> ACCEPTED_FALSE_POSITIVE / UPHELD`. | Rationale 20–2000 chars; valid dispute category enum. | Publishes `"Maintainer Context"` immediately; accepted dispute suppresses penalty & recomputes scores. | Rejects spoofed fork claims (`403`); prevents duplicate open disputes (`409`). | `AUTH-001`, `BOARD-001` | Accepted dispute immediately updates `/compare` badge, `/pkg` score, and invalidates `/badge` cache. | **P1** (Phase 9) |
| `ADMIN-001` | Admin Queue, Blocklist, Seeder & Ops Console | Manage dead-letter jobs, safe job replays, package blocklists, dispute adjudication, and flagship seeding. | Platform Admin | `users.role === 'admin'`. | Every state-mutating action writes `audit_logs`; blocklisted packages cannot be enqueued publicly. | Strict admin RBAC check on every `/api/admin/*` route. | Lists DLQ jobs, triggers single/bulk replay, manages `abuse_blocklist`, triggers seeding. | Non-admin gets `403 Forbidden`; logged as security event. | `AUTH-001`, `JOB-001`, `DISP-001` | Non-admin access blocked; admin replay transitions `DEAD_LETTER -> QUEUED` cleanly. | **P1** (Phase 10) |
| `LOG-001` | Structured Security & Operations Audit Logging | Persist immutable audit trail for auth, API keys, repo links, claims, disputes, and admin mutations. | System / Admin | Action executed in protected route. | Never log plaintext secrets, cookies, or OAuth tokens; retain 90 days (auto-pruned). | Valid event type, actor ID, target resource, timestamp. | Writes `audit_logs` row cleanly alongside primary mutation. | Logging error emits structured stderr alert without leaking secrets. | `AUTH-001` | Security-sensitive actions appear queryable in `/admin` audit view with redacted secrets. | **P1** (Phase 10) |

---

## 2.5 Non-Functional Requirements

| Category | Requirement ID | Target / Measurable Specification | Verification Method |
|---|---|---|---|
| **Performance** | `NFR-PERF-01` | Cached `/pkg/[...name]`, `/compare/[...name]`, and `/leaderboard` responses `< 300ms` p95. | Integration timing & Vercel/local profiling |
| **Performance** | `NFR-PERF-02` | Cached `/badge/[...name].svg` served from CDN/Redis in `< 50ms` p95 with `0` Postgres queries on cache hit. | Load test hitting badge endpoint 100× |
| **Performance** | `NFR-PERF-03` | `package.json` / `package-lock.json` audit (`<= 100` cached direct deps) completes in `< 1,500ms` p95. | Integration benchmark on sample lockfiles |
| **Scalability** | `NFR-SCAL-01` | 50 simultaneous scan requests for identical `(pkg, from, to)` coalesce into exactly 1 `scan_jobs` row & 1 GH Actions dispatch. | Concurrency integration test against Redis `SETNX` |
| **Availability** | `NFR-AVAIL-01` | Graceful degradation: if GH Actions API or `registry.npmjs.org` returns `429`/`5xx`, cached pages & audits remain 100% operational with clear status banners. | Fault-injection integration tests |
| **Reliability** | `NFR-REL-01` | Worker callbacks are 100% idempotent; stale jobs `> 10 min` are automatically reaped and Redis locks freed. | Replay & reaper unit/integration tests |
| **Security** | `NFR-SEC-01` | Zero execution of third-party npm code (`postinstall`, `require()`), zero disk writes in tarball sandbox, 100% block rate on zip-slip, symlinks, SSRF, and bombs. | Dedicated malicious `.tgz` fixture test suite |
| **Storage Efficiency** | `NFR-STOR-01` | Average DB footprint `< 35 KB`/version (`< 250 MB` total for 5,000 versions), remaining well below Neon's `1 GB` cap. | Post-seeding `pg_total_relation_size` check |
| **Observability** | `NFR-OBS-01` | Every scan job exposes full lifecycle timestamps, tarball metrics (compressed bytes, `.d.ts` count), and structured error codes on `/jobs/[id]`. | E2E job inspection check |
| **Accessibility & UX** | `NFR-UX-01` | WCAG 2.1 AA color contrast, keyboard-navigable diff cards/tables, and responsive layout from `375px` mobile to `1440px` desktop. | Playwright + axe-core checks |
| **Free-Tier Portability** | `NFR-COST-01` | Total production monthly runtime cost strictly **`$0.00`** across Vercel Hobby, Neon Free, Upstash Free, GitHub Actions public repo, and Resend Free, with local Docker Compose parity. | Verified quota guards & monthly budget caps |
