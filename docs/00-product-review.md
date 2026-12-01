# Approved Product Review & Feasibility Assessment: SemVerCop

**Status:** Approved with scope alignment.  
**Reviewed Against:** [01-product-review-prompt.md](file:///c:/Users/kkani/Desktop/Project/New%20Project/semvercop/01-product-review-prompt.md)  
**Companion Specification:** See [README.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/README.md) for the complete 15-document PRD, System Architecture, and Implementation Blueprint.

---

## Part A — Executive Verdict

**Verdict: Build with modifications.**

**Why it is genuinely worth building:**
1. **The competitive gap is real.** Existing TypeScript breaking-change detectors (`ardenden/ts-semver-checks`, `Bryan-Cee/ts-semver-detector`, `@clerk/break-check`, `arminyahya/typescript-breaking-change-detector`) are small (0–5 GitHub stars), author-side CLI/PR tools. None provides a public hosted npm release history, pre-computed compatibility timelines, or a consumer-side `package.json` / `package-lock.json` `^` / `~` blast-radius auditor.
2. **Existing popular web tools check orthogonal axes.** `publint.dev` and `arethetypeswrong.org` validate packaging/module-resolution metadata on a single version. `bundlephobia.com` measures bundle weight. `Socket.dev` inspects behavioral supply-chain threats (`fs`, `net`, `child_process`, obfuscation). `deps.dev` tracks dependency trees, CVEs, and licenses. Nobody owns **consumer-side TypeScript `.d.ts` + `exports` compatibility across published npm versions**.
3. **Strong engineering signal.** Streaming tarball inspection, `package.json` `exports` normalization, TypeScript Compiler API (`ts.TypeChecker`) assignability checks, async worker orchestration, and compact snapshot storage demonstrate senior backend/infra + compiler-tooling engineering far beyond standard CRUD.

**Critical Modifications Agreed:**
1. **Mitigate Leaderboard False-Positive & Shaming Risk:** Replace naive AST violation shaming with a transparent, multi-tier risk taxonomy (`Type-Surface Break`, `Manifest/Export Break`, `Runtime Policy Shift`, `Non-Breaking Patch Addition`, `Unverified Complex Generic`) paired with explicit `@types/*` and `0.x.y` handling and a formal maintainer dispute/annotation workflow.
2. **Use Compiler Assignability, Not Naive AST Node Diffing:** Base compatibility checks on `typescript` Compiler API `ts.TypeChecker` assignability respecting covariance (returns) vs. contravariance (parameters), rather than fragile AST syntax comparisons.
3. **Avoid `1 GB` Neon Bloat & Cold-Start Friction:** Never store raw `.d.ts` trees in Postgres (use content-addressed SHA-256 canonical/compressed surface snapshots) and pre-seed 50–100+ flagship packages so interactive visitors never hit empty screens while GitHub Actions `workflow_dispatch` handles long-tail/uncached scans asynchronously.

---

## Part B — Competitor Analysis

### 1. CLI Tools, Libraries, and GitHub Actions

| Tool | Pricing / Source / License | Target Audience | Analyzes Published npm Tarballs (No Repo)? | `.d.ts` AST / Type Compatibility? | Detects Minor/Patch Violations? | Hosted Web Dashboard / Lockfile Auditor? | Verified Capabilities & Key Limitations |
|---|---|---|---|---|---|---|---|
| `arminyahya/typescript-breaking-change-detector` | Free / OSS (GitHub) / **MIT** | Library authors | Partial (local TS codebases/files) | Yes (AST comparison) | Flags breaking changes | No / No | Beta (`1.0.0-beta.0`, ~5 stars). AST comparisons can over-flag non-breaking refactors. |
| `Bryan-Cee/ts-semver-detector` | Free / OSS (GitHub) / **MIT** | Library authors in CI | No (`--old` / `--new` `.d.ts` files) | Yes (`.d.ts` AST diff + JSON) | Suggests `MAJOR`/`MINOR`/`PATCH` | No / No | ~3 stars. Requires explicit `.d.ts` paths; struggles with split declarations or complex `exports`. |
| `@clerk/break-check` | Free / OSS (GitHub) / **MIT** | Library authors (PR CI gates) | No (local build vs baseline) | Yes (`@microsoft/api-extractor` + optional LLM review) | Yes (fails PR without `MAJOR`) | No / No | ~3 stars. Requires built packages, Node `>=22.13`, and specific `types`/`exports` shapes. |
| `ardenden/ts-semver-checks` | Free / OSS (GitHub) / **MIT** | Library authors / monorepos | **Yes** (npm baseline or git ref) | **Yes** (`tsc` assignability + `exports` resolution) | Yes (`--expect major/minor/patch`) | No / No | ~0–1 stars (early MVP). Closest technical engine cousin, but CLI-only with no hosted history or lockfile auditor. |
| `@microsoft/api-extractor` | Free / OSS (GitHub) / **MIT** | Enterprise TS library authors | No (compiled local build) | Yes (`*.api.md` + `*.api.json`) | Manual git PR diff only | No / No | Battle-tested rollup/doc model, requires per-repo `api-extractor.json` configuration. |
| `FOSSA Resemver` | Experimental R&D / **Not published** as OSS repo | Ecosystem research | Audited npm examples (e.g., `lodash`) | AI code change analysis | Conceptual rewritten SemVer | No / No public web tool | Blog/R&D concept rather than an installable OSS library or hosted platform (`fossa-cli` is CPAL). |

### 2. Web Apps, Dependency Monitors, and Security Platforms

| Platform | Pricing / Source / License | Target Audience | Tarball Analysis (No Repo)? | `.d.ts` AST Compatibility? | Detects Minor/Patch API Breaks? | Hosted Dashboard / Lockfile Auditor? | Verified Capabilities & Key Limitations |
|---|---|---|---|---|---|---|---|
| `publint` (`publint.dev`) | Free / OSS / **MIT** | Library authors | **Yes** (browser worker) | **No** (`exports`/condition/format checks) | **No** (single version) | Single-pkg UI / No | Validates packaging correctness, not version-to-version API compatibility. |
| `AreTheTypesWrong` (`arethetypeswrong.org`) | Free / OSS / **MIT** | Library authors & TS consumers | **Yes** (npm/tarball in browser) | **No** (TS module resolution checks) | **No** (single version) | Single-pkg UI / No | Validates CJS/ESM type resolution across `node10`/`node16`/`bundler`, not cross-version diffs. |
| `Bundlephobia` (`bundlephobia.com`) | Free / OSS / **MIT** | Frontend developers | **Yes** (builds tarballs) | **No** (bundle size & tree-shaking) | **No** (size history only) | Yes / Historical `package.json` scan | Great consumer UX precedent; zero TypeScript API analysis. |
| `npmgraph` (`npmgraph.js.org`) | Free / OSS / **MIT** | JS/TS developers | Metadata-driven | **No** | **No** | Dependency graph UI / No | Visualizes transitive dependency graphs & licenses; no `.d.ts` diffing. |
| `deps.dev` | Free (web + API) / Proprietary | Developers & security teams | Metadata & graph ingestion | **No** | **No** | Web + `v3` API / Graph & CVEs | Dependency graphs, advisories, licenses, OpenSSF Scorecard metrics; zero `.d.ts` diffing. |
| `Socket.dev` | Freemium (Free: 1k scans/mo, OSS free; Team \$25/seat/mo, Business \$50+/seat/mo) / Proprietary | Security & engineering teams | **Yes** (static + behavioral) | **No** (malware/supply-chain behavior) | Behavioral risk deltas only | Yes / Yes (PR + `sfw`) | Supply-chain threat detection, not TypeScript type compatibility. |
| `OpenSSF Scorecards` | Free / OSS / **Apache-2.0** | Security teams | **No** (Git/GitHub repo posture) | **No** | **No** | Public API/BigQuery & badges | Repo security hygiene 0–10; no npm `.d.ts` stability analysis. |
| `StepSecurity` | Free Community (public GH); Paid Enterprise / Proprietary | DevSecOps teams | Secure Registry inventories | **No** | **No** | Enterprise OSS Package Search | Tracks npm package provenance across org PRs and blocks compromised versions. |
| `Snyk Advisor` (merged into `security.snyk.io`) | Freemium / Proprietary | App developers | Registry + GitHub metrics | **No** | **No** | Redirects to `security.snyk.io` | Popularity, Maintenance, Security, Community & License health scores; no `.d.ts` diffing. |
| `Renovate Merge Confidence` (Mend) | Free Community Cloud + OSS CLI (**AGPL-3.0**); Paid Enterprise | App teams | **No** (crowdsourced PR telemetry) | **No** (`age`, `adoption`, `passing` CI) | Probabilistic CI failure inference | Renovate PR badges | Statistical confidence after others run CI, not deterministic `.d.ts` proof. |
| `InventiveHQ` / `Devtools.tech` | Free utilities / Proprietary | Learners | **No** | **No** | **No** | Range calculator / cheat sheets | SemVer string calculators only. |

---

## Part C — Differentiation

**Sharpest 4 Differentiators Kept:**
1. **Consumer-first `package.json` / `package-lock.json` `^` and `~` blast-radius auditing** across dozens of dependencies at once, including safe-pin recommendations.
2. **Entrypoint-aware `.d.ts` + `exports` delta analysis** powered by the TypeScript Compiler API (`ts.TypeChecker` assignability), not fragile text diffs.
3. **Plain-English "Why It Breaks" cards** pairing compiler rule explanations with minimal failing consumer code patterns and declaration diffs.
4. **Transparent, multi-tier classification** separating confirmed TypeScript breaks, manifest/export breaks, runtime policy shifts (`engines.node`), non-breaking patch additions, `@types/*` conventions, and `0.x.y` experimental versions.

---

## Part D — Product Improvements & Approved Decisions

1. **4-Tier Risk Taxonomy (Approved):**
   - **Type-Surface Break (`HIGH`):** Removed/renamed export, optional parameter made required, parameter type narrowed, required input property added, return type widened/made nullable.
   - **Manifest / Export Break (`HIGH`):** Subpath export removed/re-targeted (`exports`), `types` entrypoint removed.
   - **Runtime / Ecosystem Policy Shift (`MEDIUM / POLICY`):** `engines.node` minimum bumped or `peerDependencies` major bump (distinct from TypeScript type breaks).
   - **Non-Breaking Patch Addition (`INFO`):** Brand-new exported symbol or optional property shipped in a `PATCH` release (noted strictly per SemVer 2.0.0 §7/§8, never treated as a build-breaking error).
2. **`@types/*` & `0.x.y` Exemptions:** DefinitelyTyped `@types/*` packages carry explicit policy banners (since `PATCH` tracks DT fixes while `MAJOR.MINOR` tracks upstream); `0.x.y` versions are excluded from strict `>=1.0.0` Reliability Score penalties and follow npm `^0.y.z` caret semantics.
3. **Compiler Assignability Over Syntax Diffing:** Use `ts.createProgram` + `ts.TypeChecker` (`isTypeAssignableTo`) with covariance/contravariance awareness, flagging undecidable deeply-nested conditional types as `UNVERIFIED_COMPLEX_GENERIC` instead of false positives.
4. **Full Product Scope Sequenced Cleanly:** All core modules and roles (Public Explorer, Diff Inspector, Lockfile Auditor, Offloaded GH Actions Queue, Better Auth GitHub OAuth + Watchlists + Repo Sync + Resend Alerts, PR Bump Bot, Reliability Leaderboard + SVG Badges + Maintainer Verification/Disputes, Admin Queue/Seeder Console) are preserved in the master PRD and sequenced across Phases 0–11.

---

## Part E — Revised Product Definition

- **Product Positioning:** An open-source, web-based npm TypeScript API-compatibility observatory, SemVer compliance analyzer, and `package.json` / lockfile upgrade blast-radius auditor.
- **Roles:** Anonymous Visitor / Evaluator, Authenticated App Developer (GitHub OAuth), Verified Library Maintainer (Claim / Dispute / Badges), and Platform Admin / Operator.

---

## Part F — Technical Feasibility & Verified Stack Decisions

- **Frontend / Web API:** Next.js (App Router) + React + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query + Recharts, hosted on **Vercel Hobby** (Fluid Compute: **300s** max/default duration, **2 GB RAM / 1 vCPU**, **4 CPU-hours/mo** active CPU, **100 GB/mo** transfer, non-commercial use only).
- **Database:** **Neon Postgres Free Tier** (**1 GB** storage per project, **100 CU-hours/mo**, auto-suspends after 5 min) + **Drizzle ORM** (faster serverless cold starts than Prisma). Store content-addressed SHA-256 canonical/compressed AST surface summaries + diff findings (~25 KB/version), never raw `.d.ts` files.
- **Cache & Deduplication:** **Upstash Redis Free Tier** (**500,000 cmds/mo**, **250 MB** storage) for sliding-window rate limiting, scan `SETNX` deduplication, and hot badge/package caching; **Upstash QStash** (**1,000 msgs/day**) optionally for alert fan-outs/reaper triggers alongside GitHub Actions crons.
- **Async AST Workers:** **GitHub Actions** on a public repo (unmetered free minutes, **4 vCPUs, 16 GB RAM, 14 GB SSD**, max **20 concurrent jobs**; `workflow_dispatch` cold start ~30–60s). Strictly handles all untrusted tarball unpacking and `ts.createProgram` execution in complete isolation, returning HMAC-SHA256 signed callbacks.
- **Tarball & AST Engine:** Raw `typescript` Compiler API (not `ts-morph`, to avoid memory multiplication) + in-memory `tar-stream` + `zlib.createGunzip()` (zero disk writes, rejecting symlinks/`..`, enforcing inflated byte/file-count caps, strict `registry.npmjs.org` SSRF allowlist + `dist.integrity` SHA check).
- **Auth & Alerts:** **Better Auth** (replacing maintenance-mode Auth.js) with GitHub OAuth + **Resend Free Tier** (**100 emails/day**, **3,000/mo** with daily digest batching).

---

## Part G–J — Website, Roadmap, Interview Value & Final Summary

- **Zero-Friction Public UX:** Instant search, pre-seeded 50–100+ flagship npm packages, `/pkg/[...name]` stability timeline, `/compare/[...name]` interactive diff cards, `/audit/[id]` `package.json` / lockfile blast-radius report, `/leaderboard`, `/jobs` live pipeline monitor, `/rules` methodology, `/dashboard`, `/maintainer`, and `/admin`.
- **Implementation Blueprint:** Detailed across the full 15-document PRD & Architecture specification in `docs/` (`Phases 0–11`), preserving `$0` operational cost, strict security testing, and Week-1 AST spike validation.
