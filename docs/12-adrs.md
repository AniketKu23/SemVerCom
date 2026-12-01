# Document 12 — Architecture Decision Records (ADRs)

**Cross-References:** [03-tech-stack.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/03-tech-stack.md) · [04-system-architecture.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/04-system-architecture.md) · [05-database-design.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/05-database-design.md)

---

### ADR-001: Modular Next.js Web App + Shared AST Core vs. Separate Backend Service
- **Status:** Accepted
- **Context:** SemVerCop requires SSR package/compare pages, REST endpoints, Better Auth, and a reusable TypeScript AST engine runnable in workers/CLI.
- **Options Considered:** (1) Next.js App Router Modular Monolith + pnpm workspace packages; (2) Next.js frontend + separate Express/Hono API server on Render/Fly.
- **Decision:** **Option 1.** Next.js hosts UI + API routes inside modular domain boundaries (`apps/web/modules/*`) backed by shared packages (`packages/ast-engine`, `packages/db`, etc.).
- **Consequences:** Single `$0` Vercel deploy, end-to-end type safety, zero CORS/network hops, no idle backend sleep. Must keep heavy CPU work out of API routes to stay inside Vercel's `4 CPU-hours/mo` active budget.
- **Reversal Trigger:** Paid commercial SaaS scale or persistent WebSocket workers requiring dedicated containers.

### ADR-002: GitHub Actions `workflow_dispatch` AST Workers vs. Render/Railway Backend Workers
- **Status:** Accepted
- **Context:** Analyzing untrusted `.tgz` archives with `ts.createProgram` can spike to 1–3 GB RAM on large packages (`@types/node`) and poses RCE/OOM risks.
- **Options Considered:** (1) GitHub Actions `workflow_dispatch` on public repo; (2) Render free web service (`512 MB RAM`); (3) Railway `$1/mo` free plan (`512 MB RAM`).
- **Decision:** **Option 1.** GitHub Actions provides **unmetered Linux minutes, 4 vCPUs, 16 GB RAM**, and clean ephemeral VM isolation at `$0`.
- **Consequences:** `30–60s` cold-start latency for uncached interactive scans—mitigated by pre-seeding 75–100+ flagship packages, bundling the worker via `esbuild` (skipping `npm install`), Redis coalescing, and `/jobs` progress UI.
- **Reversal Trigger:** Sub-2s SLA required for arbitrary uncached long-tail packages on paid infrastructure.

### ADR-003: Raw `typescript` Compiler API vs. `ts-morph` vs. `@microsoft/api-extractor`
- **Status:** Accepted
- **Context:** Need fast, low-memory `.d.ts` parsing + semantic type-assignability checks across arbitrary third-party npm `exports` subpaths.
- **Options Considered:** (1) Raw `typescript` Compiler API; (2) `ts-morph`; (3) `@microsoft/api-extractor`.
- **Decision:** **Option 1.**
- **Consequences:** Lowest RAM footprint, direct `ts.TypeChecker.isTypeAssignableTo` access, complete control over virtual `CompilerHost` + `exports` resolution. Higher boilerplate inside `packages/ast-engine`, isolated behind clean unit-tested helpers.
- **Reversal Trigger:** None anticipated; `typescript` is the canonical source of truth for `.d.ts` semantics.

### ADR-004: Content-Addressed SHA-256 Compressed AST Snapshots vs. Raw `.d.ts` Storage in Neon
- **Status:** Accepted
- **Context:** Neon Free Tier caps storage at `1 GB` per project. Storing raw `.d.ts` files for 5,000+ package versions would exceed `1 GB`.
- **Options Considered:** (1) Store gzipped canonical exported symbol JSON content-addressed by `surface_hash` (SHA-256); (2) Store raw `.d.ts` text files in Postgres.
- **Decision:** **Option 1.**
- **Consequences:** Identical patch releases share one `ast_snapshots` row (~40% dedup), keeping 7,500 versions under `~250 MB` total DB footprint. Raw source files aren't stored; minimal before/after signature strings live on `diff_findings` only.
- **Reversal Trigger:** External cheap object storage (e.g., Cloudflare R2) added later if raw `.d.ts` full-file browsing is requested.

### ADR-005: Streaming In-Memory Tarball Extraction (`tar-stream`) vs. Disk Extraction
- **Status:** Accepted
- **Context:** Extracting arbitrary npm `.tgz` packages onto disk introduces zip-slip, symlink races, and cleanup hazards.
- **Options Considered:** (1) `tar-stream` + `zlib.createGunzip()` strictly in memory; (2) `node-tar` extraction to `/tmp`.
- **Decision:** **Option 1.**
- **Consequences:** Zero host disk writes, immediate stream abort on decompression bombs (`>100 MB` inflated) or traversal entries, discards `.js` runtime payloads mid-stream. Requires explicit memory caps (`<= 30 MB` declarations).

### ADR-006: `0.x.y` SemVer Spec Handling in Rule Classification and Leaderboard Scoring
- **Status:** Accepted
- **Context:** Per SemVer 2.0.0 §4, `0.y.z` packages are experimental, while npm `^0.y.z` treats `0.minor` as breaking and `0.0.patch` as non-breaking. Penalizing `0.x.y` breaks on a public leaderboard causes massive noise.
- **Options Considered:** (1) Exclude `0.x.y` from strict `>=1.0.0` Reliability Score penalties while still displaying `Pre-1.0 Break` warnings to consumers; (2) Penalize `0.x.y` identically to `>=1.0.0`.
- **Decision:** **Option 1.**
- **Consequences:** Consumers still see exact `.d.ts` breaks inside `0.x.y` upgrades and `/audit` warns on `^0.y.z` vs `0.0.patch`, while `/leaderboard` strictly evaluates `>=1.0.0` transitions.

### ADR-007: Handling Packages with External `@types/*` & Transitive Type Imports
- **Status:** Accepted
- **Context:** (a) Pure-JS packages rely on `@types/*` DefinitelyTyped packages whose `PATCH` bumps track DT edits (not upstream SemVer). (b) `.d.ts` files often import peer types (`react`, `csstype`).
- **Options Considered:** (1) Map JS-only packages to `@types/*` sibling lookup, apply DefinitelyTyped policy tag (exempt from shaming score), and track unresolved external imports via synthetic branded stubs (`EXTERNAL_TYPE_UNRESOLVED`); (2) Treat unresolved imports as silent `any` and penalize `@types/*` patches as violations.
- **Decision:** **Option 1.**
- **Consequences:** Eliminates silent `any` false negatives/positives and respects DefinitelyTyped's official versioning model while still warning consumers when a DT patch breaks `tsc`.

### ADR-008: Upstash Redis Request Deduplication and Rate Limiting
- **Status:** Accepted
- **Context:** Uncached scans dispatch GitHub Actions runners (`20` concurrent cap). Concurrent clicks or bots could exhaust runner quotas and Neon CU-hours.
- **Options Considered:** (1) Upstash Redis `SETNX` dedup lock + sliding-window `@upstash/ratelimit` + runner semaphore (`<=12`); (2) Postgres-only locking.
- **Decision:** **Option 1.**
- **Consequences:** Keeps hot rate-limit rejections (`429`) and lock checks off Neon Postgres (preserving `100 CU-hours/mo`). Uses `500k` cmds/mo budget conservatively.

### ADR-009: Cached SVG Badge Serving Strategy to Protect DB CU-Hours
- **Status:** Accepted
- **Context:** SVG badges embedded in popular GitHub `README.md` files receive high automated traffic (GitHub Camo proxy), which could wake Neon Postgres continuously and burn `100 CU-hours/mo`.
- **Options Considered:** (1) Two-tier edge HTTP `Cache-Control` (`s-maxage=3600`, `stale-while-revalidate=86400`) + Upstash Redis (`TTL 1h`) over single `compatibility_scores` lookup; (2) Direct DB query per badge request.
- **Decision:** **Option 1.**
- **Consequences:** Warm badge requests execute `0` Neon queries and respond `<50ms`. Score updates after scans/disputes explicitly `DEL` the Redis badge key.

### ADR-010: `Better Auth` vs. `Auth.js` vs. `Clerk` on Free Tiers
- **Status:** Accepted
- **Context:** Need GitHub OAuth, sessions, and workspace ownership stored cleanly in Neon Postgres at `$0`.
- **Options Considered:** (1) `Better Auth` + Drizzle adapter; (2) `Auth.js`; (3) `Clerk` (`50,000 MRU` free).
- **Decision:** **Option 1 (`Better Auth`).**
- **Consequences:** Auth.js entered maintenance mode in late 2025 after its team joined Better Auth; Clerk keeps primary user/org state external and creates vendor lock-in for DB foreign keys. Better Auth keeps users/sessions/accounts natively inside Neon with full TypeScript safety.

### ADR-011: Deterministic AST Rules vs. LLM Heuristics
- **Status:** Accepted
- **Context:** Users need trustworthy, reproducible SemVer break explanations at `$0` cost.
- **Options Considered:** (1) 100% deterministic `ts.TypeChecker` rules + curated template explanations + `UNVERIFIED_COMPLEX_GENERIC` guard; (2) LLM API classification.
- **Decision:** **Option 1.**
- **Consequences:** Zero AI API costs, zero rate-limit bottlenecks, zero hallucinated breaking claims, and reproducible unit-tested outputs.

### ADR-012: Deployment Topology (`Vercel Hobby` + `Neon` + `Upstash` + `GitHub Actions`)
- **Status:** Accepted
- **Context:** Entire platform must run permanently at `$0` with zero credit-card trials.
- **Options Considered:** (1) Vercel Hobby (Fluid Compute) + Neon Free + Upstash Redis/QStash Free + GH Actions Public Repo + Resend Free; (2) Cloudflare Pages/Workers + D1 + Render.
- **Decision:** **Option 1.**
- **Consequences:** Optimal Next.js DX, 16 GB RAM worker compute, and 1 GB relational Postgres without Cloudflare Workers' `10 ms` CPU ceiling. Explicitly constrained to non-commercial open-source operation per Vercel Hobby terms.
