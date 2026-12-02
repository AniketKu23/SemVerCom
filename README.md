# SemVerCop

[![CI](https://github.com/AniketKu23/SemVerCom/actions/workflows/ci.yml/badge.svg)](https://github.com/AniketKu23/SemVerCom/actions/workflows/ci.yml)

An open-source, `$0`-hosted npm TypeScript `.d.ts` & `package.json` `exports` compatibility observatory, deterministic SemVer analyzer, and dependency upgrade blast-radius auditor.

## Key Capabilities

- **Zero-Disk Security Sandbox (`packages/tarball-sandbox`):** In-memory tarball streaming with SSRF allowlists, redirect re-validation, SHA-512 integrity verification, zip-slip / symlink rejection, `25 MB` compressed / `100 MB` inflated caps, and `0` JavaScript execution.
- **TypeScript Compiler Variance Engine (`packages/ast-engine`):** Compares `.d.ts` API surfaces via virtual `ts.CompilerHost` & `ts.TypeChecker` across parameter contravariance, return covariance, overloads, enum members, generic type parameter defaults, `exports` matrices, and `engines.node` / `peerDependencies` runtime shifts.
- **3D & Motion Interactive Frontend (`apps/web`):** Split hero with `@react-three/fiber` 3D AST dependency orb (`AstDependencyOrb3D` + SVG fallback), interactive 4-stage AST pipeline simulator, asymmetrical Bento quick-audit & Live SVG Badge Previewer, `⌘K` command palette, `/pkg/[...name]` Recharts stability timeline + `RadialScoreGauge`, `/compare/[...name]` Why-It-Breaks diagnostics, and `/rules` interactive variance explorer.
- **Blast-Radius Lockfile Auditor (`/audit` & `/audit/[id]`):** Evaluates `package.json`, `package-lock.json` v2/v3, `pnpm-lock.yaml`, and `yarn.lock`, computes safe pin targets inside `^` / `~` ranges, and exports Markdown PR summaries.
- **GitHub PR Check & Watchlists:** Scoped `svc_live_*` API tokens, `POST /api/v1/pr-check`, `@semvercop/pr-check-action`, Watchlists + ETag-cached GitHub Repo Sync + SSRF-guarded Webhooks & Resend Alerts.
- **Leaderboard, SVG Badges & Maintainer Portal:** `/leaderboard` Top-3 Podium & strict `>=1.0.0` index, edge-cached `/api/badge/[...name].svg`, canonical npm ownership verification (`/maintainer`), dispute resolution, `/admin` console, and 80-package flagship seeder (`packages/seeder`).

## Monorepo Layout

- `apps/web` — Next.js 15 App Router web app, FX/3D primitives (`components/fx`), & REST API (`@semvercop/web`)
- `packages/shared` — Shared Zod schemas, SemVer range helpers, HMAC signing, & rule catalog (`@semvercop/shared`)
- `packages/db` — Drizzle ORM 28-table PostgreSQL schema, migrations, & repositories (`@semvercop/db`)
- `packages/npm-client` — Abbreviated packument client with ETag `304`, `429` backoff, & `@types/*` mapper (`@semvercop/npm-client`)
- `packages/tarball-sandbox` — Hardened in-memory `.tgz` extractor (`@semvercop/tarball-sandbox`)
- `packages/ast-engine` — TypeScript virtual `CompilerHost` & variance comparator (`@semvercop/ast-engine`)
- `packages/seeder` — Idempotent 80-package flagship dataset seeder (`@semvercop/seeder`)
- `workers/npm-analyzer` — Bundled CLI & GitHub Actions worker (`@semvercop/npm-analyzer`)
- `workers/pr-check-action` — Reusable GitHub PR dependency check action (`@semvercop/pr-check-action`)

## Quick Start (Local Development)

`docker-compose.yml` provisions Postgres 16 (`512m`), Redis 7 (`128m`), Upstash HTTP proxy (`256m`), and Mailpit (`128m`) within a `1 GiB` total container memory ceiling.

```bash
docker compose up -d --wait
pnpm install
cp .env.example .env
cp .env.example apps/web/.env.local
pnpm build
pnpm --filter @semvercop/db db:migrate
pnpm --filter @semvercop/seeder seed
pnpm --filter @semvercop/web exec next dev --turbopack -p 3100
```

### Run Worker Analysis Locally

Inspect real published npm tarballs directly with `@semvercop/npm-analyzer` (standalone or posting signed callbacks to a running server):

```bash
pnpm --filter @semvercop/npm-analyzer analyze -- --pkg zod --from 3.22.4 --to 3.23.0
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
