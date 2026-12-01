# Document 10 — Deployment and Zero-Cost Infrastructure

**Cross-References:** [03-tech-stack.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/03-tech-stack.md) · [04-system-architecture.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/04-system-architecture.md) · [05-database-design.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/05-database-design.md)

---

## 11.1 Verified Free-Tier Infrastructure Matrix (`$0.00/mo`)

| Service | Plan | Verified Official Free-Tier Limits | Cold-Start & Failure Modes | SemVerCop Mitigation |
|---|---|---|---|---|
| **Vercel** | Hobby (Non-Commercial) | **Fluid Compute:** `300s` default & max function duration; `2 GB` RAM / `1 vCPU` baseline; `4 CPU-hours/mo` active CPU; `360 GB-hours/mo` memory; `1,000,000` invocations/mo; `100 GB` Fast Data Transfer/mo; **strictly non-commercial**. |Exceeding caps pauses project until 30-day cycle resets (no surprise bills). | Keep heavy AST/tarball work off Vercel (uses ~0 active CPU); cache static/ISR pages & SVG badges at CDN edge. *(Alternative fallback: Cloudflare Pages for static assets, though Workers Free `10 ms` CPU limit cannot run full Next.js SSR cleanly).* |
| **Neon** | Free Tier | **`1 GB` storage per project** (upgraded from earlier 0.5 GB); up to `100` projects; **`100 CU-hours/mo`**; auto-suspends after `5` min inactivity. | First query after 5-min sleep incurs `~300–800ms` cold-wake latency; hitting `1 GB` blocks writes. | Content-addressed gzipped `ast_snapshots` (~250 MB projected for 7,500 versions); Redis caches hot badges/packages so bot traffic **never** wakes Neon; 30d/60d/90d retention crons. |
| **Upstash Redis** | Free Tier | **`500,000` commands/mo**; **`250 MB` storage**; **`10 GB/mo` bandwidth**; `1` free DB. | Hard command quota exhaustion rejects Redis operations (`429`). | Batch/pipeline Redis calls; use `Cache-Control` `s-maxage` on badges so CDN absorbs repeat README views before hitting Redis; fail-open carefully on non-security read caches while failing-closed on rate-limit abuse fallback. |
| **Upstash QStash** | Free Tier | **`1,000` messages/day** (reliable HTTP cron + retries). | Exceeding `1,000/day` queues/rejects until reset. | Use QStash strictly for low-volume cron pings (~48–100/day: 10-min stale reaper + hourly poll trigger + daily digest) rather than per-package fan-out. |
| **GitHub Actions** | Public Repo Free | **Unmetered Linux/Windows/macOS minutes**; standard `ubuntu-latest` runner has **`4 vCPUs`, `16 GB RAM`, `14 GB SSD`**; max **`20` concurrent jobs** (`5` macOS). | `workflow_dispatch` cold start takes **~30–60s** (queue + VM boot + setup); `schedule` cron can drift minutes–hours. | Pre-seed 75–100+ flagship packages for instant UX; commit/cache pre-bundled `esbuild` worker so startup skips `npm install`; cap active dispatches at `<= 12`; trigger crons via QStash -> `workflow_dispatch` instead of unreliable native `schedule`. |
| **Resend** | Free Tier | **`100` emails/day** (UTC hard cap); **`3,000` emails/mo**; `3` verified domains. | Hard `429` block for rest of UTC day once `100` reached. | Redis daily counter reserves instant alerts (`< 80/day`) for `HIGH` breaks and automatically batches remaining alerts into a single daily digest email. |

---

## 11.2 Local Development Setup (`Docker Compose`)

Zero cloud dependency required for daily feature development and testing:
- **`docker-compose.yml` Services:**
  1. `postgres` (`postgres:16-alpine`, port `5432`) — mirrors Neon schema via `drizzle-kit migrate`.
  2. `redis` (`redis:7-alpine`, port `6379`) + optional `serverless-redis-http` sidecar (so `@upstash/redis` REST client works identically offline!).
  3. `mailpit` (`axllent/mailpit`, ports `1025`/`8025`) — optional local SMTP/email preview fallback when `RESEND_API_KEY` is unset.
- **Local Worker Mode:** `pnpm worker:local --pkg zod --from 3.22.0 --to 3.23.0` runs the exact `@semvercop/ast-engine` + `@semvercop/tarball-sandbox` pipeline locally and posts directly to `http://localhost:3000/api/internal/worker/callback`, bypassing GitHub Actions during dev.

---

## 11.3 Flagship Package Seeding Pipeline (`50–100+` Packages)

To guarantee that visitors and recruiters experience instant sub-second reports on Day 1:
- **Curated Manifest (`packages/seeder/flagship-packages.json`):** 75–100 high-signal TypeScript npm packages grouped across categories:
  - *Validation:* `zod`, `valibot`, `yup`, `joi`, `arktype`
  - *HTTP / RPC:* `axios`, `ky`, `got`, `ofetch`, `@trpc/server`, `@trpc/client`
  - *UI & State:* `react-router-dom`, `@tanstack/react-query`, `zustand`, `jotai`, `framer-motion`, `lucide-react`
  - *ORM & DB:* `drizzle-orm`, `prisma`, `@prisma/client`, `kysely`, `mongoose`
  - *Testing & Build:* `vitest`, `playwright`, `tsup`, `esbuild`, `vite`, `tailwindcss`
  - *Utilities & CLI:* `commander`, `chalk`, `date-fns`, `uuid`, `lodash-es`, `rxjs`, `clsx`
  - *Known Special Policies (For Policy Testing):* `@types/node`, `@types/react` (DefinitelyTyped), plus select `0.x.y` packages.
- **Execution:** `seed-flagship.yml` GitHub Actions workflow pulls up to the latest `10` releases per package (polite concurrency `<= 3`, `If-None-Match` ETags), runs analysis directly in batches on `16 GB RAM` runners, writes snapshots/diffs/scores to Neon via batched signed callbacks or direct seeded worker secret, computes `leaderboard_snapshots`, and warms Upstash Redis top-package caches.
- **Demo Audit Fixtures:** Pre-seed 2 sample `lockfile_audits` corresponding to the `"Load Sample React App"` and `"Load Sample API"` buttons on `/` so demo audits resolve 100% deterministically.
