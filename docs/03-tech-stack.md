# Document 3 — Complete Technology Stack & Justification

**Cross-References:** [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [10-deployment-infra.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/10-deployment-infra.md) · [12-adrs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/12-adrs.md)

---

## 3.1 Frontend Stack Evaluation

| Technology | Role | Justification & Trade-Offs |
|---|---|---|
| **Next.js (App Router)** + **React** + **TypeScript** | Full-stack web framework, SSR/SEO pages, Route Handlers | Enables SSR SEO pages for `/pkg/[...name]` and `/compare/[...name]`, React Server Components to keep heavy formatting off the client bundle, and clean deployment on Vercel Hobby. |
| **Tailwind CSS** + **shadcn/ui** | Styling & accessible UI primitives | Zero runtime CSS-in-JS overhead, accessible Radix-based primitives (dialogs, tabs, dropdowns, tooltips), full source ownership for custom diff cards and dense tables. |
| **TanStack Query** | Client cache, polling & mutations | Essential for declarative polling of `/api/jobs/[id]` with automatic backoff, cache invalidation when a worker completes, and optimistic UI updates in `/dashboard`. |
| **Zod** | Runtime schema validation | Shared request/response/worker-callback validation schemas between `apps/web` and `packages/shared`. |
| **Recharts** | Release stability timeline & trend charts | Composable React SVG charts for `/pkg/[...name]` version timelines; lazy-loaded on client so it doesn't bloat `/` landing bundle. |
| **Custom Structural Diff Viewer + `shiki` (Optional Highlight)** | `.d.ts` before/after comparison | **Prefer custom semantic symbol-diff cards + lightweight `shiki` (server-highlighted snippets) over Monaco Editor.** Monaco adds ~2–5 MB of client JS and overkill editor features when users need readable API contracts, variance tags, and 5–15 line declaration snippets. |
| **Vitest + React Testing Library + Playwright** | Unit, component & E2E testing | Fast ESM-native Vitest runner shared across monorepo packages plus Playwright for end-to-end user journeys. |

---

## 3.2 Backend & AST Worker Stack Evaluation

### Next.js Route Handlers vs. Separate Express/Hono API Server
- **Decision:** **Next.js Route Handlers (Node.js runtime)** inside a Modular Monolith (`apps/web`), sharing domain packages (`packages/ast-engine`, `packages/tarball-sandbox`, `packages/db`, `packages/shared`).
- **Why:** Keeps deployment strictly `$0` on a single Vercel Hobby project (no extra Render/Railway cold-start API hop), shares TypeScript types directly with React Server Components, and leverages Vercel Fluid Compute (`300s` max timeout / `2 GB RAM`) when needed—while offloading untrusted tarball + AST workloads to GitHub Actions. A separate Express/Hono server would add CORS, split deploys, and idle spin-down latency without solving any bottleneck.

### Raw `typescript` Compiler API vs. `ts-morph` vs. `@microsoft/api-extractor`
| Criteria | Raw `typescript` Compiler API (`ts.createProgram`) | `ts-morph` | `@microsoft/api-extractor` |
|---|---|---|---|
| **License** | Apache-2.0 | MIT | MIT |
| **Memory Footprint** | **Lowest** (native compiler nodes only) | **High** (wraps every AST node in stateful JS wrapper objects + caches) | Medium-High (requires `ExtractorConfig` + rollup file assumptions) |
| **`ts.TypeChecker` Assignability** | **Direct (`isTypeAssignableTo`)** | Exposes underlying checker awkwardly alongside wrapper bloat | **No** (produces flat `.api.md` text / `.api.json` doc model—lacks type-level assignability checks) |
| **Arbitrary npm Tarball `exports` Control** | **Complete** (custom virtual `ts.CompilerHost` resolves any `exports` map in memory) | Requires virtual FS adapter + heavy wrapper init | Expects pre-built repo structure (`main`/`types` single rollup) and struggles with arbitrary multi-subpath third-party packages |
| **Verdict** | **SELECTED** | **Rejected** (memory/GC overhead on `@types/node`) | **Rejected** as core engine (useful inspiration for `.api.json` doc normalization only) |

### Streaming Tarball Handling: `tar-stream` + Native `zlib` vs. `node-tar`
- **Decision:** **`tar-stream` + Node built-in `zlib.createGunzip()`**.
- **Why:** `tar-stream` is a pure streaming parser that never interacts with the filesystem—eliminating disk-based symlink races and zip-slip file writes by design. `node-tar` is geared toward disk extraction and carries a history of path/extraction vulnerabilities. Paired with a custom `Transform` byte-counter, `tar-stream` lets us discard `.js` files mid-stream and abort decompression bombs immediately.

### Monorepo Architecture
- **pnpm workspaces + Turborepo** uniting:
  - `apps/web` (Next.js App Router + Route Handlers)
  - `packages/ast-engine` (Entrypoint resolver, virtual `CompilerHost`, surface extractor, `TypeChecker` comparator, SemVer rule classifier — runnable both in GitHub Actions worker and local CLI!)
  - `packages/tarball-sandbox` (SSRF-safe npm fetcher + `tar-stream` in-memory extractor)
  - `packages/npm-client` (Abbreviated/full packument client + ETag + `@types/*` mapping)
  - `packages/db` (Drizzle schema, migrations, typed repositories)
  - `packages/shared` (Zod schemas, SemVer range helpers, error codes, HMAC signing)
  - `workers/npm-analyzer` (Standalone worker CLI + `esbuild` bundle target for GitHub Actions)

---

## 3.3 Database & Caching Evaluation

- **PostgreSQL (`Neon` Free Tier) + `Drizzle ORM`:**
  - **Neon Free Tier Verified Limits:** `1 GB` storage per project, `100 CU-hours/mo`, auto-suspends after `5` minutes of inactivity.
  - **Driver:** `@neondatabase/serverless` (HTTP/WebSocket pooling) works seamlessly in Vercel serverless/Fluid Compute environments with sub-100ms query startup after warm-up.
  - **Drizzle vs. Prisma:** Drizzle compiles to pure lightweight TypeScript SQL builders with zero Rust query-engine binary, faster Vercel cold starts, and clean explicit `bytea`/`jsonb` + transaction control.
  - **1 GB Protection:** Store gzipped canonical JSON symbol summaries (`ast_snapshots` content-addressed by `surface_hash`), never raw `.d.ts` source files, plus 30-day retention pruning on anonymous `lockfile_audits`.
- **Redis (`Upstash` Free Tier):**
  - **Verified Limits:** `500,000` commands/month, `250 MB` storage, `10 GB/mo` bandwidth.
  - **Packages:** `@upstash/redis` (REST-based, zero persistent TCP connections needed on serverless) + `@upstash/ratelimit` (sliding-window IP & user limits).
  - **Usage:** Scan job `SETNX` locks, rate limiting, Resend daily quota counters, and SVG badge / hot package metadata caching to avoid waking Neon on badge/bot traffic.

---

## 3.4 Background Jobs & Scheduling Evaluation

| Option | Free-Tier Specs (Verified) | Pros | Cons | Role in SemVerCop |
|---|---|---|---|---|
| **GitHub Actions (`workflow_dispatch` + `cron`)** | Public repo: **Unmetered minutes**, **4 vCPUs, 16 GB RAM, 14 GB SSD**, **20 concurrent jobs** | Massive 16 GB RAM prevents OOM on `@types/node`; ephemeral VM isolates untrusted npm tarballs; `$0` forever | `workflow_dispatch` cold start ~30–60s; native `schedule` cron can drift minutes–hours | **Primary AST Worker Compute + Flagship Seeding** |
| **Upstash QStash** | **1,000 messages/day** free tier | Reliable HTTP scheduled triggers (no multi-hour GH cron drift), built-in retries & signing | 1,000 msg/day cap; cannot run long CPU-heavy `ts.createProgram` itself | **Scheduled Triggers** (triggers stale-job reaper, registry poll, daily Resend digest webhook) |
| **Render Free Web Service** | **512 MB RAM**, `0.1` CPU, spins down after 15 min (~1 min wake), free DB deleted after 30d | Familiar long-running Node container | **512 MB RAM OOMs** on medium/large TS `.d.ts` programs; `0.1` CPU is painfully slow | **Rejected** |
| **Railway Free Plan** | **$1/mo credit**, **512 MB RAM**, sleeps after 5–10m outbound idle | Fast wake on request | 512 MB RAM OOM risk; continuous worker/polling burns `$1` credit rapidly | **Rejected** |

---

## 3.5 Testing & CI/CD Stack

- **Unit & Golden AST Fixture Tests:** `Vitest` running against local synthetic `.d.ts` pairs + captured real `.tgz` fixtures (no live internet required in PR CI).
- **Security Tests:** Automated `Vitest` suite feeding malicious crafted `.tgz` buffers into `@semvercop/tarball-sandbox`.
- **Integration Tests:** `Vitest` + local Docker Postgres (`postgres:16`) & Redis (`redis:7` / Upstash HTTP mock) validating transactions, dedup locks, HMAC replay rejection, and range resolution.
- **E2E Tests:** `Playwright` running against local `next build && next start` + seeded DB + mocked worker callback.
- **CI/CD:** GitHub Actions workflows for PR typecheck/lint/unit/integration/E2E checks + automated bundle-size check on `workers/npm-analyzer`.

---

## 3.6 Complete Dependency Catalogue

*(Per specification guidelines, no arbitrary version numbers are invented; install compatible current releases during Phase 1 initialization.)*

| Package | Workspace Target | Purpose | Necessity |
|---|---|---|---|
| `next`, `react`, `react-dom` | `apps/web` | SSR/App Router web UI & Node Route Handlers | Core |
| `tailwindcss`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority` | `apps/web` | Design system & shadcn/ui styling primitives | Core |
| `@radix-ui/*` (via shadcn/ui) | `apps/web` | Accessible dialogs, tabs, dropdowns, tooltips | Core |
| `@tanstack/react-query` | `apps/web` | Job polling, client caching & mutations | Core |
| `recharts` | `apps/web` | Version stability timeline visualization | Core |
| `shiki` | `apps/web` | Server-side syntax highlighting for `.d.ts` snippets | Optional Polish (lightweight fallback `<pre>` works too) |
| `better-auth` | `apps/web` | GitHub OAuth, sessions & Drizzle auth adapter | Core (Phase 7) |
| `resend` | `apps/web` | Violation & daily digest email delivery | Core (Phase 7) |
| `drizzle-orm`, `@neondatabase/serverless`, `postgres` | `packages/db`, `apps/web` | Typed Postgres ORM & serverless/local pooling | Core |
| `@upstash/redis`, `@upstash/ratelimit`, `@upstash/qstash` | `apps/web` | HTTP Redis locks, rate-limits & reliable cron triggers | Core |
| `typescript` | `packages/ast-engine`, `workers/npm-analyzer` | Official `ts.createProgram` & `ts.TypeChecker` engine | Core |
| `semver` | `packages/shared`, `packages/ast-engine`, `apps/web` | Spec-compliant SemVer parsing, `^`/`~` range matching | Core |
| `tar-stream` | `packages/tarball-sandbox` | Zero-disk streaming `.tar` parser | Core |
| `zod` | `packages/shared`, `apps/web`, `workers/npm-analyzer` | Shared API, manifest & callback schema validation | Core |
| `yaml` | `packages/shared` / `apps/web` | Parsing `pnpm-lock.yaml` in Lockfile Auditor | Core (Phase 6/8) |
| `p-limit` | `packages/npm-client`, `packages/seeder` | Polite concurrency throttling for `registry.npmjs.org` | Core |
| `esbuild` | `workers/npm-analyzer` (dev/build) | Bundle worker into single fast-start script for GH Actions | Core |
| `drizzle-kit`, `tsx`, `vitest`, `@playwright/test`, `@testing-library/react`, `@axe-core/playwright`, `eslint`, `prettier` | Root / `apps/web` (dev) | Migrations, script runner, unit/integration/E2E/a11y testing, linting | Dev / QA |
