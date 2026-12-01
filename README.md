# SemVerCop

An open-source, `$0`-hosted npm TypeScript `.d.ts` & `package.json` `exports` compatibility observatory, deterministic SemVer analyzer, and dependency upgrade blast-radius auditor.

## Key Capabilities

- **Zero-Disk Security Sandbox (`packages/tarball-sandbox`):** In-memory tarball streaming with SSRF allowlists, redirect re-validation, SHA-512 integrity verification, zip-slip / symlink rejection, `25 MB` compressed / `100 MB` inflated caps, and `0` JavaScript execution.
- **TypeScript Compiler Variance Engine (`packages/ast-engine`):** Compares `.d.ts` API surfaces via virtual `ts.CompilerHost` & `ts.TypeChecker` across parameter contravariance, return covariance, overloads, enum members, generic type parameter defaults, `exports` matrices, and `engines.node` / `peerDependencies` runtime shifts.
- **Interactive Diff Inspector & Package Explorer (`apps/web`):** Landing search (`⌘K`), `/pkg/[...name]` Recharts stability timeline, `/compare/[...name]` Why-It-Breaks diagnostics, and `/rules` methodology reference.
- **Blast-Radius Lockfile Auditor (`/audit` & `/audit/[id]`):** Evaluates `package.json`, `package-lock.json` v2/v3, `pnpm-lock.yaml`, and `yarn.lock`, computes safe pin targets inside `^` / `~` ranges, and exports Markdown PR summaries.
- **GitHub PR Check & Watchlists:** Scoped `svc_live_*` API tokens, `POST /api/v1/pr-check`, `@semvercop/pr-check-action`, Watchlists + ETag-cached GitHub Repo Sync + SSRF-guarded Webhooks & Resend Alerts.
- **Leaderboard, SVG Badges & Maintainer Portal:** `/leaderboard`, edge-cached `/api/badge/[...name].svg`, canonical npm ownership verification (`/maintainer`), dispute resolution, `/admin` console, and 80-package flagship seeder (`packages/seeder`).

## Monorepo Layout

- `apps/web` — Next.js 15 App Router web app & REST API (`@semvercop/web`)
- `packages/shared` — Shared Zod schemas, SemVer range helpers, HMAC signing, & rule catalog (`@semvercop/shared`)
- `packages/db` — Drizzle ORM 28-table PostgreSQL schema, migrations, & repositories (`@semvercop/db`)
- `packages/npm-client` — Abbreviated packument client with ETag `304`, `429` backoff, & `@types/*` mapper (`@semvercop/npm-client`)
- `packages/tarball-sandbox` — Hardened in-memory `.tgz` extractor (`@semvercop/tarball-sandbox`)
- `packages/ast-engine` — TypeScript virtual `CompilerHost` & variance comparator (`@semvercop/ast-engine`)
- `packages/seeder` — Idempotent 80-package flagship dataset seeder (`@semvercop/seeder`)
- `workers/npm-analyzer` — Bundled CLI & GitHub Actions worker (`@semvercop/npm-analyzer`)
- `workers/pr-check-action` — Reusable GitHub PR dependency check action (`@semvercop/pr-check-action`)

## Quick Start (Local Development)

```bash
docker compose up -d
pnpm install
cp .env.example .env
pnpm build
pnpm --filter @semvercop/db db:migrate
pnpm --filter @semvercop/seeder seed
pnpm dev
```

## Verification & Quality Gates

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @semvercop/web test:e2e
```

## `$0` Production Stack Deployment

1. **Neon Postgres:** Create free database (`DATABASE_URL`, `DATABASE_DRIVER="neon"`), apply Drizzle migrations (`pnpm --filter @semvercop/db db:migrate`), and seed flagship packages via `.github/workflows/seed-flagship.yml`.
2. **Upstash Redis:** Configure `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` for scan lock dedup, rate limiting, Resend daily quota tracking, and `<50ms` warm SVG badges.
3. **Vercel Hobby (`vercel.json`):** Deploy `apps/web` with environment secrets from `.env.example` (`vercel.json` runs daily retention pruning on `/api/internal/cron/retention`).
4. **GitHub Actions Workers:** `.github/workflows/analyze-package.yml` & `.github/workflows/poll-watchlists.yml` run zero-cost AST scans and 2-hour watchlist polling via HMAC-signed callbacks.

## Architecture Docs

- **Blueprint Index:** [docs/README.md](./docs/README.md)
- **Master Task Tracker:** [docs/14-master-task-tracker.md](./docs/14-master-task-tracker.md)
