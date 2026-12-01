# Document 2 — Detailed Module Specifications

**Cross-References:** [01-prd.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/01-prd.md) · [04-system-architecture.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/04-system-architecture.md) · [05-database-design.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/05-database-design.md)

---

## Module 1: Authentication, Workspaces & API Keys

### Functional Scope
- GitHub OAuth sign-in/sign-out powered by **Better Auth** (with Drizzle Postgres adapter).
- HTTP-only, `Secure`, `SameSite=Lax` cookie session management (`30-day` rolling expiration, `7-day` update age).
- Automatic personal workspace creation on first sign-in; workspace-scoped ownership for watchlists, linked repos, API tokens, and saved audits.
- Scoped personal API keys (`svc_live_<32-hex>`) hashed at rest (`SHA-256`) with plaintext shown once at generation time; scopes: `pr:check`, `scan:trigger`, `read:workspace`.
- Maintainer verification proofs linking authenticated user accounts to specific npm packages (`maintainer_claims`).
- Account deactivation & cascade cleanup (revokes sessions, API tokens, active alert rules; anonymizes or deletes user-owned workspace rows while preserving anonymized public `diff_findings` and `audit_logs` integrity).

### Data Requirements
Tables: `users`, `accounts`, `sessions`, `workspaces`, `api_tokens`, `maintainer_claims`, `audit_logs`.

### Frontend & Backend Responsibilities
- **Frontend:** Sign-in modal/page (`/login`), `/dashboard` account/API key manager, `/maintainer` verification wizard, RBAC guard wrappers.
- **Backend:** `/api/auth/[...all]` (`Better Auth` mount), `WorkspaceGuard` middleware checking `workspace.ownerId === session.userId`, Bearer token authenticator (`hash(token)` lookup + constant-time compare + `lastUsedAt` update), and Admin allowlist/role check (`users.role === 'admin'`).

### APIs, Permissions & Validations
- `POST /api/tokens`, `GET /api/tokens`, `DELETE /api/tokens/[id]` (Auth required, workspace owner only).
- `POST /api/account/deactivate` (Auth required, re-validates recent session).
- Validation: Token label `1..64` chars, max `10` active tokens per workspace, scopes enum `['pr:check', 'scan:trigger']`.

### Testing Requirements
- Unit: Token hashing, prefix extraction, scope authorization checks.
- Integration: Cross-workspace IDOR tests returning `403`, revoked token returning `401`, account deactivation deleting sessions/tokens.

---

## Module 2: Public npm Registry Ingestion & Hardened Tarball Sandbox

### Functional Scope
- **Registry Client (`@semvercop/npm-client`):**
  - Fetches abbreviated packuments (`Accept: application/vnd.npm.install-v1+json`) for fast version/dependency/tarball/engines/peerDeps lookups, and full packuments only when `time` publish timestamps or `repository`/`maintainers` metadata are needed.
  - Sends `If-None-Match` ETags cached in `npm_packages.etag` / `registry_poll_cursors.etag` to skip unchanged `304` responses.
  - Resolves `dist-tags`, deprecated flags, `0.x.y` vs `>=1.0.0`, and maps JS-only packages missing declarations to `@types/<escaped-name>` (e.g., `@scope/pkg` -> `@types/scope__pkg`).
  - Polite concurrency pool (`max 3–5` in-flight npm requests) and jittered exponential backoff honoring `Retry-After` on `429`/`5xx`.
- **Tarball Sandbox (`@semvercop/tarball-sandbox`):**
  - Validates `dist.tarball` URL strictly against an allowlist (`https://registry.npmjs.org/*`, `https://registry.yarnpkg.com/*`)—rejects non-HTTPS, private IPs, redirects to external hosts, or user-supplied URLs.
  - Streams download into a SHA-512 / SHA-1 verifier matching `dist.integrity` / `dist.shasum`.
  - Pipes through `zlib.createGunzip()` wrapped in a byte-counting `Transform` stream: **max compressed `<= 25 MB`**, **max inflated `<= 100 MB`** (aborts immediately on decompression bombs).
  - Streams entries through `tar-stream` purely in memory (`zero disk writes`).
  - Rejects any entry where `header.type !== 'file'` (blocking symlinks, hardlinks, FIFOs, devices), rejects paths containing `..`, null bytes, or absolute roots after POSIX normalization, and strips leading `package/` prefix.
  - **Extension Allowlist:** Keeps **only** `package.json` and declaration files (`.d.ts`, `.d.mts`, `.d.cts`). Discards `.js`, `.mjs`, `.cjs`, `.map`, binaries, and scripts immediately.
  - **Budget Guardrails:** Max `2,500` declaration files and max `30 MB` cumulative declaration text per version (`TAR_SIZE_LIMIT_EXCEEDED` / `TAR_FILE_COUNT_EXCEEDED` on overflow).

### Data Requirements
Tables: `npm_packages`, `package_versions`, `abuse_blocklist`.

### APIs, Permissions & Validations
- Internal library invoked by Web API (packument metadata) and Worker (tarball download + extraction).
- Package name regex: `^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$` (`<= 214` chars).

### Testing Requirements
- Security fixture suite: malicious `.tgz` with `../../etc/passwd`, symlink entry, gzip bomb expanding past limit, corrupted SHA-512, non-npm URL SSRF attempt, and oversized `@types/node`-scale tree.
- Mocked HTTP `304` ETag and `429` retry tests.

---

## Module 3: TypeScript AST Surface Extractor & Deterministic SemVer Rule Engine

### Functional Scope & Complete Pipeline
```
Tarball VirtualFileMap
  → 1. Entrypoint Resolution (exports / types / typings / typesVersions)
  → 2. Virtual ts.CompilerHost & ts.createProgram (zero disk, bounded external stubs)
  → 3. Canonical Symbol Surface Snapshot + SHA-256 surface_hash
  → 4. Structural & TypeChecker Pair Comparator (from vs to)
  → 5. Deterministic SemVer Rule Classifier (0.x.y / >=1.0.0 / @types/*)
  → 6. Plain-English Explanation & Minimal Consumer Repro Generator
```

1. **Entrypoint Resolution (`exports` / `types` / `typesVersions`):**
   - Evaluates `package.json` `exports` conditional matrices in TypeScript resolution priority (`types`, `node`, `import`, `require`, `default`), supporting string targets, nested conditions, and wildcard subpath globs (`"./*"`).
   - Falls back to legacy `types` / `typings` / `typesVersions` or root `index.d.ts` when `exports` is absent.
   - Normalizes entrypoints into canonical keys (`.`, `./client`, `./server`).
2. **Virtual `ts.CompilerHost` & External Dependency Handling:**
   - Creates an in-memory `ts.CompilerHost` backed strictly by `VirtualFileMap` plus bundled TypeScript `lib.es*.d.ts` declarations.
   - **External Import Protection (Critical):** When a `.d.ts` file imports an external package (`import type { ReactNode } from 'react'`), instead of silently collapsing to `any`, the host maps unresolved external modules to tracked synthetic brand stubs (`__SemVerCopExternalModule<'react', 'ReactNode'>`) and records `externalImports` metadata. If two versions differ *only* in an unresolvable external type parameter, the comparator marks `EXTERNAL_TYPE_UNRESOLVED` (`LOW_CONFIDENCE`) rather than emitting false positives.
   - Uses pinned TypeScript compiler version bundled in `@semvercop/ast-engine`, with hard `program` node/time guardrails (`TS2589` depth catch).
3. **Canonical Symbol Surface Snapshot & Deduplication:**
   - Walks `checker.getExportsOfModule(entrypointSymbol)` recursively following `export * from` and `export { a as b }`.
   - Respects `@internal` JSDoc/TSDoc tags (excluded from public contract) and captures `@deprecated` tags.
   - Extracts canonical normalized JSON for: functions (including overload sets), classes (constructors, public/protected members, static members, heritage), interfaces, type aliases, enums (const vs regular, member values), variables/constants, namespaces, type parameters (constraints & defaults), parameter optionality/rest/types, and `readonly` modifiers.
   - Computes `surface_hash = SHA-256(canonicalJson)`. If `fromVersion.surface_hash === toVersion.surface_hash` for all entrypoints, AST diffing short-circuits cleanly with `0` type findings!
   - Compresses stored `ast_snapshots.compressed_surface` with `gzip` so repeated patch releases share a single `ast_snapshots` row.
4. **Hybrid Structural + `ts.TypeChecker` Assignability Comparator:**
   - Loads both `v1` and `v2` entrypoints into a shared comparison `ts.Program` (under aliased virtual namespaces `__v1__/*` and `__v2__/*`) to query `checker.isTypeAssignableTo(sourceType, targetType)` directly!
   - **Directional Variance Rules:**
     - **Function/Method Return Types (Covariant):** Check `isTypeAssignableTo(newReturn, oldReturn)`. If `false` (return type widened or nullable added), emit `RETURN_TYPE_WIDENED` (`MAJOR`). If `true` (narrowed), **SAFE**.
     - **Function/Method Parameters (Contravariant):** Check `isTypeAssignableTo(oldParam, newParam)`. If `false` (parameter type narrowed), emit `PARAM_TYPE_NARROWED` (`MAJOR`). If `true` (widened), **SAFE**.
     - **Function Overloads:** Every overload signature in `v1` must remain satisfied by at least one overload in `v2`; removing an overload or shrinking arity = `OVERLOAD_REMOVED` (`MAJOR`).
     - **Object / Interface Properties:** Distinguishes input-only vs output-only vs bidirectional (`interface` used in both params & returns): adding a *required* property to an input parameter object = `NEW_REQUIRED_INPUT_PROP` (`MAJOR`); removing a property from a returned object = `REMOVED_PROP` (`MAJOR`).
     - **Generic Type Parameters:** Adding a *required* type parameter without a default = `REQUIRED_TYPE_PARAM_ADDED` (`MAJOR`); tightening `extends` constraint = `TYPE_PARAM_CONSTRAINT_TIGHTENED` (`MAJOR`).
     - **Complexity Guard:** If `isTypeAssignableTo` hits recursion depth or uninstantiated conditional/mapped type ambiguity, emit `UNVERIFIED_COMPLEX_GENERIC` (`INFO` / `HEURISTIC` confidence) instead of false `BREAKING`.
5. **Deterministic SemVer Rule Table:**

| Rule Code | Detected Delta | Category | Min Required Bump | `>=1.0.0` Classification (`PATCH` / `MINOR`) | `0.x.y` Classification | Confidence |
|---|---|---|---|---|---|---|
| `REMOVED_EXPORT` | Exported function/class/type/enum removed or renamed | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break (`0.0.patch` Caret Break) | `HIGH` |
| `REMOVED_SUBPATH_EXPORT` | `package.json` `exports["./sub"]` or `types` condition removed | Manifest Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH` |
| `PARAM_REQUIRED` | Optional/defaulted function parameter became required | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH` |
| `PARAM_TYPE_NARROWED` | Input parameter type no longer accepts prior valid type | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH`/`MEDIUM` |
| `NEW_REQUIRED_INPUT_PROP` | Required property added to parameter/input interface | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH`/`MEDIUM` |
| `RETURN_TYPE_WIDENED` | Return type widened or `\| undefined` / `\| null` added | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH`/`MEDIUM` |
| `OVERLOAD_REMOVED` | Existing function overload signature no longer callable | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH` |
| `ENUM_MEMBER_REMOVED` | Public enum member removed or value altered | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH` |
| `TYPE_PARAM_REQUIRED` | Required generic parameter added or constraint tightened | Type Break | `MAJOR` | **HIGH Violation** | Pre-1.0 Break | `HIGH` |
| `ENGINES_NODE_BUMP` | `package.json` `engines.node` minimum version raised | Runtime Policy Shift | `MAJOR` (Policy) | **MEDIUM Policy Shift** | Policy Shift | `HIGH` |
| `PEER_DEP_MAJOR_BUMP` | `peerDependencies` major floor raised | Runtime Policy Shift | `MAJOR` (Policy) | **MEDIUM Policy Shift** | Policy Shift | `HIGH` |
| `ADDED_EXPORT_IN_PATCH` | Brand-new export or optional property shipped in `PATCH` | Patch Scope Note | `MINOR` | **INFO (Non-Breaking)** | Info | `HIGH` |
| `UNVERIFIED_COMPLEX_GENERIC` | Recursive/conditional type undecidable statically | Heuristic Notice | Unknown | **INFO (Unverified)** | Info | `HEURISTIC` |
| `NON_BREAKING_CHANGE` | JSDoc/comment/@internal change, safe narrowing/widening | Compliant | `PATCH` | **Compliant** | Compliant | `HIGH` |

*(Packages under `@types/*` carry `isDefinitelyTyped = true`: type-breaking findings are still reported accurately so consumers know `tsc` will fail, while `semver_violation` policy flags explicitly annotate DefinitelyTyped patch semantics rather than penalizing maintainers.)*

### Testing Requirements
- **50+ Golden AST Fixtures** covering every row in the rule table, covariance/contravariance proofs, `@internal` stripping, `exports` conditions, `0.x.y` vs `>=1.0.0`, and real-world npm transition pairs (`zod`, `axios`, `@tanstack/react-query`, `commander`).

---

## Module 4: `package.json` & Lockfile Upgrade Blast-Radius Auditor

### Functional Scope
- **Supported Formats:**
  - `package.json` (`dependencies`, `devDependencies`, `peerDependencies` optional toggle).
  - `package-lock.json` (`lockfileVersion` 2 and 3—extracts exact currently installed versions from `packages["node_modules/<pkg>"]` alongside declared ranges from root `packages[""]`).
  - `pnpm-lock.yaml` & `yarn.lock` (v1 classic & Berry): client/server lightweight parser implemented cleanly in Phase 6/8; unsupported custom protocols (`workspace:*`, `file:`, `link:`, `git+`) flagged transparently as `SKIPPED_NON_REGISTRY`.
- **Range & Blast-Radius Computation:**
  - Resolves `currentVersion`, `maxInRangeVersion` (`semver.maxSatisfying(versions, declaredRange)`), and `latestTagVersion`.
  - Evaluates analyzed transitions inside `currentVersion -> maxInRangeVersion` (`^` / `~` auto-upgrade zone) separately from `currentVersion -> latestTagVersion` (explicit major jump).
  - Computes `recommendedSafePin` = highest consecutive clean version before the first `HIGH` break inside the declared range.
- **Batch Cache-Miss Queueing & Sharing:**
  - Immediate report creation for all cached packages; deduplicated `BATCH_SCAN` dispatch for up to `5` unanalyzed direct deps (anonymous) or `20` (authenticated).
  - Shareable permalink `/audit/[id]` (`30-day` expiry for anonymous audits; permanent when saved to authenticated workspace) + one-click Markdown PR summary export.

### Data Requirements
Tables: `lockfile_audits`, `audit_items`.

### APIs, Permissions & Validations
- `POST /api/audits` (Public IP rate limit `15/hr`; body `<= 2 MB`, max `100` direct deps anonymous / `300` authenticated).
- `GET /api/audits/[id]`, `GET /api/audits/[id]/markdown`.
- Private workspace audits enforce workspace ownership; anonymous audits use unguessable UUIDv4/nanoid tokens.

---

## Module 5: Offloaded Async Worker Queue & Webhook Pipeline

### Functional Scope
- Offloads untrusted tarball fetching and memory-intensive `ts.createProgram` computation off Vercel serverless functions onto isolated **GitHub Actions `ubuntu-latest` runners** (`4 vCPUs`, `16 GB RAM`, unmetered public repo minutes).
- **Pipeline State Machine:** `QUEUED -> DISPATCHED -> FETCHING_TARBALL -> PARSING_AST -> DIFFING_TYPES -> COMPLETED` (or `FAILED_RETRYABLE -> QUEUED`, `FAILED_TERMINAL`, `FAILED_TIMEOUT`, `DEAD_LETTER`).
- **Deduplication & Concurrency:**
  - Redis `SETNX` lock on `scan:lock:{pkg}:{from}:{to}` (TTL `600s`). Concurrent requests receive existing `jobId` (`deduplicated: true`).
  - Global active runner semaphore in Redis (`<= 12` concurrent dispatches, leaving headroom under GitHub's `20` concurrent job ceiling).
- **Pre-Bundled Fast Worker Execution:**
  - Commit/cache pre-bundled single-file worker entrypoint (`esbuild` bundle or cached `pnpm` store) in the worker workflow so GitHub Actions skips slow multi-minute `npm install` steps, trimming cold start overhead.
- **Signed Callbacks & Replay Defense:**
  - Worker signs `${timestamp}.${nonce}.${rawBody}` with `HMAC-SHA256(SEMVERCOP_CALLBACK_SECRET)`.
  - Next.js `/api/internal/worker/callback` verifies timing-safe HMAC, enforces `|now - timestamp| <= 300s`, checks `worker_callbacks` unique `(job_id, nonce)` constraint, and executes an atomic Drizzle transaction persisting snapshots, diffs, scores, and job completion.
- **Stale-Job Reaper:**
  - Scheduled job every `10` minutes sweeps `scan_jobs` in `QUEUED`/`DISPATCHED`/`RUNNING` older than `10` minutes without heartbeat, releases Redis lock, increments `attempt_count`, requeues if `< 3` attempts else marks `DEAD_LETTER`.

---

## Module 6: Watchlists, GitHub Repo Sync, PR Bot & Resend Alerts

### Functional Scope
- **Watchlists:** Workspaces manage named watchlists (`watchlists`, `watchlist_items`) with severity filters (`HIGH_ONLY`, `HIGH_AND_MANIFEST`, `ALL_INCLUDING_RUNTIME`) and alert channel bindings (`alert_rules`).
- **GitHub Repo Sync:** Links `owner/repo` + `branch` + `manifestPath` (`linked_repos`). Syncs via GitHub REST API (ETag-cached) on manual trigger, scheduled sweep, or push webhook, generating fresh `lockfile_audits`.
- **Scheduled Registry Polling:** Polls distinct watched + flagship package names via `registry_poll_cursors` (`If-None-Match` ETags, abbreviated packuments). New version `vN` triggers scan against prior release `vN-1`.
- **PR Dependency Bump Check Bot:** Reusable GitHub Action (`@semvercop/pr-check-action`) calls `POST /api/v1/pr-check` using scoped Bearer token (`svc_live_...`), diffs changed dependency versions in Dependabot/Renovate PRs, and posts/updates a sticky Markdown PR comment with breaking `.d.ts` findings and safe pins.
- **Resend Email & Webhook Alerts:**
  - Deduplicated via `alert_deliveries(rule_id, diff_id)` unique constraint.
  - **Resend `100/day` Free-Tier Guardrail:** Redis daily counter (`alert:resend:YYYY-MM-DD`). Instant emails sent only for `HIGH` violations while `< 80/day`; remaining alerts automatically batch into a daily digest or defer (`QUOTA_DEFERRED`) so the hard `100/day` limit is never blown.
  - Outbound webhooks validated against SSRF private IP blocks, signed with workspace `webhook_secret`, and auto-paused after 5 consecutive delivery failures.

---

## Module 7: SemVer Honesty Leaderboard & Maintainer Disputes

### Functional Scope
- **Deterministic Reliability Score (`0–100`):**
  - Computed across analyzed `>=1.0.0` releases in a rolling window (excluding `0.x.y`, `@types/*`, and findings suppressed by accepted disputes):
  - Formula:
    $$\text{Score} = \max\left(0, \; 100 - \left(\frac{W_{\text{type}} \cdot N_{\text{type\_breaks}} + W_{\text{manifest}} \cdot N_{\text{manifest\_breaks}} + W_{\text{runtime}} \cdot N_{\text{runtime\_shifts}}}{N_{\text{analyzed\_transitions}}} \times 100\right)\right)$$
    Default transparent weights documented on `/rules`: $W_{\text{type}} = 1.0$, $W_{\text{manifest}} = 0.85$, $W_{\text{runtime}} = 0.25$, capped per transition at `1.0` so a single messy patch with 20 removed symbols doesn't mathematically dominate 20 clean releases (`per-transition penalty` capped at 100% of one transition).
  - Minimum qualification threshold: `>= 5` analyzed `>=1.0.0` transitions (packages below threshold display `"Insufficient Strict History"` rather than ranking artificially at `100` or `0`).
- **Maintainer Verification & Disputes:**
  - Verified maintainers (`maintainer_claims.status = 'VERIFIED'`) submit disputes on specific `diff_findings` (`FALSE_POSITIVE_GENERIC`, `INTENTIONAL_BUGFIX`, `INTERNAL_API_ONLY`, `CONTEXT_NOTE`).
  - Public UI displays `"Maintainer Context"` immediately; Admins review `OPEN -> UNDER_REVIEW -> ACCEPTED_FALSE_POSITIVE / UPHELD`. Acceptance sets `diff_findings.suppressed_by_dispute = true`, recomputes `compatibility_scores` + `leaderboard_snapshots`, and purges badge Redis cache.

---

## Module 8: Public Package Pages, SVG Badges & SEO

### Functional Scope
- **SEO Package Pages (`/pkg/[...name]` & `/compare/[...name]`):** Server-rendered with dynamic Open Graph (`og:title`, `og:description`, `og:image` summary), canonical URLs, JSON-LD `SoftwareApplication` metadata, release timeline chart, manifest changes, and dispute/context annotations.
- **Dynamic SVG Badge Endpoint (`/badge/[...name].svg`):**
  - Two-tier caching: CDN (`Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`) + Upstash Redis (`badge:svg:{pkg}`, TTL `3600s`).
  - Cold miss performs single indexed lookup on `compatibility_scores` (zero joins on `diff_findings`).
  - Strict XML entity escaping (`&`, `<`, `>`, `"`, `'`) on all interpolated strings to eliminate SVG XSS.
  - Graceful fallback: unknown/unanalyzed packages return gray `"SemVerCop | pending"` SVG (`200 OK`).

---

## Supporting Modules (Rate Limiting, Admin Console, Audit Logging & Seeding)

1. **Rate Limiting & Abuse Prevention (`RateLimitService`):** Upstash sliding-window limits: Public Search/Read `120/min/IP`, Uncached Scans `5/hr/IP` (`25/hr/user`), Lockfile Audits `15/hr/IP` (`60/hr/user`), PR Check API `60/min/token`. `abuse_blocklist` table blocks known bomb/abusive packages immediately before worker dispatch.
2. **Admin Queue & Flagship Seeder Console (`/admin`):** Role-gated (`users.role === 'admin'`). Live queue stats, dead-letter table with payload/error inspection, single/bulk job replay, cache invalidation (`pkg` / `diff`), blocklist CRUD, dispute adjudication queue, and Flagship Seeder trigger.
3. **Audit Logging (`AuditService`):** Append-only `audit_logs` table capturing `AUTH_*`, `TOKEN_*`, `CLAIM_*`, `DISPUTE_*`, `ADMIN_*`, `BLOCKLIST_*`, `REPO_*` events with actor IP hash, actor ID, target, and sanitized metadata (`90-day` retention).
4. **Seeded Flagship Dataset (`packages/seeder`):** Curated manifest of `50–100+` flagship TypeScript packages (`zod`, `axios`, `react-router-dom`, `@tanstack/react-query`, `prisma`, `drizzle-orm`, `commander`, `chalk`, `date-fns`, `uuid`, `tailwindcss`, `vitest`, `typescript`, etc.) + `sample-audits` fixture guarantees visitors and recruiters immediately see rich real-world findings, timelines, and zero empty states.
