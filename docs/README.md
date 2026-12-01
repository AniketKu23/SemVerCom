# SemVerCop — Master Documentation & Engineering Blueprint

> **Single Source of Truth for SemVerCop**  
> Planning & architecture package prepared for phase-by-phase implementation by a solo developer and AI coding agents.  
> **Standing Execution Rules:** (1) For any question or trade-off in any phase, automatically follow the recommended option and record it in `15-open-questions.md`. (2) Every phase (`Phase 0`–`Phase 11`) defines explicit **Phase-Specific Testing Criteria** in `08-implementation-roadmap.md` that must be executed, checked, and fixed until 100% green before moving to the next phase.

---

## Executive Framing (Pre-Blueprint Alignment)

### 1. How We Interpret the Complete SemVerCop Product
SemVerCop is a **full-scope, `$0`-hosted npm TypeScript API-compatibility observatory, deterministic SemVer analyzer, and consumer upgrade-risk platform**. Rather than an author-only CI linter (`ts-semver-checks`, `@clerk/break-check`) or a security-malware scanner (`Socket.dev`), SemVerCop unifies:
- **Consumer-side Upgrade Intelligence:** Instant `package.json` / `package-lock.json` (`pnpm-lock.yaml` / `yarn.lock`) blast-radius auditing across `^` and `~` ranges, plus pre-computed release timelines and plain-English `.d.ts` diff cards.
- **Compiler-Grade Determinism:** Entrypoint-aware (`exports`, `types`, `typesVersions`) declaration extraction using the official `typescript` Compiler API (`ts.createProgram` + `ts.TypeChecker` assignability), paired with manifest checks (`exports`, `engines.node`, `peerDependencies`).
- **Full Ecosystem Loop:** Anonymous zero-login exploration, GitHub OAuth watchlists & repository sync (`Better Auth`), Resend daily/violation alerts, Dependabot/Renovate PR check bot, transparent Reliability Leaderboard with SVG README badges, verified Maintainer false-positive dispute workflows, and an Admin queue/seeder console.

### 2. Gaps Identified in Earlier Analysis & Addressed Here
1. **Scope Reconciliation:** The earlier review proposed cutting Auth, Watchlists, Resend Alerts, and Maintainer Disputes for an 8–12 week MVP. Per the master product mandate, **all major modules and roles remain in full product scope** and are sequenced cleanly across **Phases 0–11** so nothing is dropped.
2. **Transitive External Type Resolution Trap:** A `.d.ts` tarball frequently imports types from `peerDependencies` or `dependencies` (e.g., `react`, `csstype`). Without deliberate handling in the virtual `ts.CompilerHost`, TypeScript collapses unresolved external imports to `any`, causing false negatives or false positives. Document 2 (Module 3) and Document 12 (ADR-007) explicitly specify bounded external `.d.ts` resolution and `EXTERNAL_TYPE_UNRESOLVED` confidence tagging.
3. **Auth.js Maintenance Mode & Fluid Compute Shift:** Earlier assumptions assumed legacy `10–15s` Vercel timeouts and `Auth.js`. Verification shows **Vercel Hobby Fluid Compute** now provides **300s** max duration / **2 GB RAM** (metered against **4 CPU-hours/mo** active CPU), and **Auth.js** moved into maintenance mode in late 2025 after joining **Better Auth**. We retain GitHub Actions for heavy untrusted tarball sandboxing (protecting Vercel's 4 CPU-hour budget and eliminating RCE/OOM exposure) and standardize on **Better Auth**.
4. **Leaderboard Credibility Guardrails:** Retaining the public SemVer Honesty Leaderboard requires strict protections against maintainer shaming: excluding `0.x.y` from strict penalties, isolating `@types/*` DefinitelyTyped patch semantics, downgrading non-breaking new exports in `PATCH` to informational notes, and exposing a formal Maintainer Dispute workflow (`Module 7`).

### 3. Architectural Decisions Requiring Careful Validation (Phase 0 Spike)
1. **AST Accuracy & Assignability Calibration:** Validating `ts.TypeChecker.isTypeAssignableTo` across real complex packages (`zod`, `@tanstack/react-query`, `axios`, `typescript`) to verify `< 10%` false-positive rate and clean `UNVERIFIED_COMPLEX_GENERIC` fallbacks.
2. **Tarball Sandbox Safety & OOM Caps:** Enforcing in-memory `tar-stream` + `zlib` inflated-byte caps, strict SSRF host allowlists + `dist.integrity` SHA verification, and bounded parsing for giant trees (`@types/node`, `aws-sdk`).
3. **Neon `1 GB` Snapshot Storage Budget:** Validating content-addressed SHA-256 deduplication and gzipped canonical symbol summaries (~15–35 KB/version) so 100+ flagship packages across 10–20 releases consume well under `200 MB`.
4. **GitHub Actions `workflow_dispatch` Latency Mitigation:** Ensuring pre-seeded flagship coverage (`50–100+` packages), Redis job coalescing, pre-bundled worker scripts (avoiding `npm ci` cold boot), and live `/jobs` telemetry make `30–60s` runner spin-ups acceptable.

### 4. Documentation Package Organization (`/docs`)

| File | Document | Purpose |
|---|---|---|
| [00-product-review.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/00-product-review.md) | Approved Product Review | Initial feasibility assessment, competitor gaps, and agreed product refinements |
| [01-prd.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/01-prd.md) | Document 1 — Comprehensive PRD | Vision, personas, all 24 user journeys, FR catalogue (`AUTH-001`..`LOG-001`), and NFRs |
| [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) | Document 2 — Module Specifications | Deep specs for Modules 1–8 + Rate Limiting, Admin, Audit Logging, and Seeding |
| [03-tech-stack.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/03-tech-stack.md) | Document 3 — Technology Stack | Comparative evaluation, architectural choices, and full dependency catalogue |
| [04-system-architecture.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/04-system-architecture.md) | Document 4 — System Architecture | Modular monolith + worker topology, 11 Mermaid diagrams, folder layout, REST API |
| [05-database-design.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/05-database-design.md) | Document 5 — Database Design | Complete Postgres schema (27 tables), ER diagram, `1 GB` Neon math, retention rules |
| [06-security-privacy.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/06-security-privacy.md) | Document 6 — Security & Privacy | 12-vector threat model mapped to controls, detection, and automated security tests |
| [07-ui-ux-spec.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/07-ui-ux-spec.md) | Document 7 — UI/UX Specification | Design system, 30-second recruiter test flow, and all 10 screen specifications |
| [08-implementation-roadmap.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/08-implementation-roadmap.md) | Document 8 — Implementation Roadmap | Phases 0–11 with tasks, security, tests, DoD, risks, and solo working-day estimates |
| [09-testing-qa.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/09-testing-qa.md) | Document 9 — Testing & QA | Unit/golden AST fixtures, tarball attack suite, integration, Playwright E2E, benchmarks |
| [10-deployment-infra.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/10-deployment-infra.md) | Document 10 — Deployment & `$0` Infra | Verified free-tier limits, cold-start behavior, Docker Compose, flagship seeding |
| [11-competitor-research.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/11-competitor-research.md) | Document 11 — Competitor & Tech Research | Primary-source competitor analysis and official platform/API documentation links |
| [12-adrs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/12-adrs.md) | Document 12 — Architecture Decision Records | `ADR-001` through `ADR-012` covering core tradeoffs and reversal criteria |
| [13-traceability-matrix.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/13-traceability-matrix.md) | Document 13 — Traceability Matrix | End-to-end mapping: Objective → Journey → FR → Module → Entity → API → Task → Test |
| [14-master-task-tracker.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/14-master-task-tracker.md) | Document 14 — Master Task Tracker | Granular task backlog (`T-001`..`T-084`) across Phases 0–11 for agent execution |
| [15-open-questions.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/15-open-questions.md) | Document 15 — Open Questions Register | Unresolved technical/product decisions with options, defaults, and blocker status |
