# Document 4 — Complete System Architecture

**Cross-References:** [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [05-database-design.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/05-database-design.md) · [12-adrs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/12-adrs.md)

---

## 5.1 Architecture Style

SemVerCop uses a **Modular Monolith Web App + Shared TypeScript AST Engine + Offloaded GitHub Actions Worker Pool**:

1. **Modular Monolith (`apps/web`):** Next.js App Router hosts SSR pages, REST route handlers, Better Auth, audit services, alert evaluation, and Redis/Postgres orchestration in one deployable unit. Internal domain boundaries (`modules/packages`, `modules/scans`, `modules/audits`, `modules/watchlists`, `modules/disputes`, `modules/admin`) isolate business logic from HTTP handlers.
2. **Shared Core Packages (`packages/*`):** The deterministic AST engine, npm client, tarball sandbox, DB schema, and Zod schemas live in clean workspace packages consumed identically by the web app, local CLI, seeder, and GitHub Actions worker.
3. **Offloaded Worker Pool (`workers/npm-analyzer` on GitHub Actions):** Heavy CPU/RAM workloads (`ts.createProgram` on untrusted tarballs) execute in ephemeral `16 GB RAM` Linux runners triggered via `workflow_dispatch`, returning compact HMAC-signed JSON callbacks to Next.js.

---

## 5.2 Architecture Diagrams

### 1. High-Level System Architecture

```mermaid
flowchart TB
    User["User / Recruiter / CI Action"] -->|"HTTPS"| Vercel["Vercel Hobby (Next.js App Router + Route Handlers)"]
    Vercel -->|"SQL / Drizzle"| Neon["Neon Postgres (1 GB Free Tier)"]
    Vercel -->|"REST Rate-Limit / Dedup / Cache"| Upstash["Upstash Redis (500k cmds/mo)"]
    Vercel -->|"workflow_dispatch"| GHActions["GitHub Actions Public Runners (16 GB RAM)"]
    QStash["Upstash QStash / GH Cron"] -->|"Signed Cron Triggers"| Vercel
    GHActions -->|"Abbreviated/Full Packument + Tarball Stream"| NpmReg["registry.npmjs.org"]
    GHActions -->|"HMAC-SHA256 Signed Callback"| Vercel
    Vercel -->|"Alert Emails (<=100/day)"| Resend["Resend Email API"]
    Vercel -->|"Repo Sync & OAuth"| GitHubAPI["GitHub REST & OAuth API"]
```

### 2. Frontend-Backend Communication & Job Polling

```mermaid
sequenceDiagram
    participant UI as React Client (TanStack Query)
    participant API as Next.js Route Handler
    participant Redis as Upstash Redis
    participant DB as Neon Postgres

    UI->>API: POST /api/scans (pkg, from, to)
    API->>DB: Query version_pair_diffs
    alt Already Cached
        DB-->>API: Diff record
        API-->>UI: 200 OK (status=COMPLETED, diffUrl)
    else Needs Scan
        API->>Redis: SETNX scan:lock:pkg:from:to
        API->>DB: Insert/Read scan_jobs
        API-->>UI: 202 Accepted (jobId)
        loop Every 2.5s -> 5s backoff
            UI->>API: GET /api/jobs/[jobId]
            API->>DB: Read job state + stage_detail
            API-->>UI: status (QUEUED/FETCHING/PARSING/COMPLETED)
        end
        UI->>API: GET /api/compare?pkg&from&to
    end
```

### 3. Backend Module Boundaries & Dependency Direction

```mermaid
flowchart LR
    Routes["HTTP Route Handlers (apps/web/app/api)"] --> Services["Domain Modules (scans, audits, watchlists, disputes, admin)"]
    Services --> Repo["Data Repositories (packages/db)"]
    Services --> RedisMod["Cache & RateLimit (Upstash)"]
    Services --> NpmMod["packages/npm-client"]
    Worker["workers/npm-analyzer"] --> Sandbox["packages/tarball-sandbox"]
    Worker --> AST["packages/ast-engine"]
    Worker --> NpmMod
    Sandbox --> Shared["packages/shared (Zod, SemVer, HMAC)"]
    AST --> Shared
    Services --> Shared
```

### 4. Database & Cache Read/Write Architecture

```mermaid
flowchart TD
    Req["Incoming Read Request"] --> BadgeCheck{"Is SVG Badge or Hot Pkg?"}
    BadgeCheck -->|"Yes"| RedisHit{"Upstash Redis Hit?"}
    RedisHit -->|"Hit"| FastOut["Return Cached Payload (<50ms, 0 Neon CU)"]
    RedisHit -->|"Miss"| NeonRead["Query Neon Indexed Table"]
    NeonRead --> WarmRedis["Populate Redis TTL (5m-1h)"] --> FastOut
    BadgeCheck -->|"Diff / Audit"| NeonRead
    Callback["Signed Worker Callback"] --> Tx["Drizzle Atomic Transaction"]
    Tx --> UpsertSnap["Upsert ast_snapshots (SHA-256)"]
    Tx --> InsertDiff["Insert version_pair_diffs + findings"]
    Tx --> UpdateScore["Update compatibility_scores"]
    Tx --> Invalidate["DEL Redis badge/pkg keys"]
```

### 5. Streaming Tarball Ingestion & Security Sandbox Flow

```mermaid
flowchart TD
    UrlCheck["Validate URL against registry.npmjs.org allowlist"] --> Fetch["Stream HTTP GET Tarball"]
    Fetch --> ShaCheck["Verify SHA-512 / SHA-1 vs dist.integrity"]
    ShaCheck --> CompCap["Enforce <= 25 MB Compressed Cap"]
    CompCap --> Gunzip["zlib.createGunzip + Inflated Byte Counter (<=100 MB)"]
    Gunzip --> TarParse["tar-stream In-Memory Entry Parser"]
    TarParse --> EntryGuard{"Regular file & safe POSIX path?"}
    EntryGuard -->|"No (symlink / .. / device)"| Abort["Abort Stream (TAR_SECURITY_VIOLATION)"]
    EntryGuard -->|"Yes"| ExtGuard{"package.json or .d.ts/.d.mts/.d.cts?"}
    ExtGuard -->|"No (.js / scripts / bins)"| Discard["Drain & Discard Entry"]
    ExtGuard -->|"Yes"| Budget{"<= 2500 files & <= 30 MB text?"}
    Budget -->|"Exceeded"| AbortSize["Abort (TAR_SIZE_LIMIT_EXCEEDED)"]
    Budget -->|"OK"| VMap["Store in Memory VirtualFileMap"]
```

### 6. TypeScript `.d.ts` AST Surface Extraction & Comparison Pipeline

```mermaid
flowchart LR
    VMap["VirtualFileMap (v1 & v2)"] --> ExpRes["Resolve exports / types / typesVersions"]
    ExpRes --> Host["Virtual ts.CompilerHost (+ external stubs)"]
    Host --> Prog["ts.createProgram"]
    Prog --> Extract["Canonical Exported Symbol Extractor"]
    Extract --> HashCheck{"v1.surface_hash == v2.surface_hash?"}
    HashCheck -->|"Yes"| ZeroDiff["0 Type Findings (Short-Circuit)"]
    HashCheck -->|"No"| TypeCheck["ts.TypeChecker Variance & Assignability"]
    TypeCheck --> Manifest["package.json Manifest Diff (exports, engines, peers)"]
    Manifest --> Classify["SemVer Rule Engine (0.x.y / >=1.0.0 / @types)"]
    Classify --> Cards["Structured Findings + Repro Snippets"]
```

### 7. Offloaded Async Scan & Signed Callback Sequence

```mermaid
sequenceDiagram
    participant API as Next.js API
    participant GH as GitHub Actions API
    participant Runner as GH Ubuntu Runner (16 GB)
    participant Npm as registry.npmjs.org
    participant DB as Neon Postgres

    API->>GH: workflow_dispatch (jobId, pkg, from, to, nonce)
    Runner->>API: POST /api/internal/worker/progress (FETCHING_TARBALL)
    Runner->>Npm: Fetch tarballs (vFrom, vTo)
    Runner->>Runner: In-memory tar-stream + TypeChecker diff
    Runner->>Runner: Sign payload HMAC-SHA256(ts.nonce.body)
    Runner->>API: POST /api/internal/worker/callback
    API->>API: Verify HMAC, timestamp (<=300s), replay nonce
    API->>DB: Transaction (snapshots + diffs + scores + job COMPLETED)
    API-->>Runner: 200 OK
```

### 8. Lockfile `^` / `~` Blast-Radius Audit Sequence

```mermaid
sequenceDiagram
    actor User
    participant API as /api/audits
    participant Npm as npm Abbreviated Metadata
    participant DB as Neon Postgres
    participant Queue as Scan Dispatch

    User->>API: Submit package.json / package-lock.json
    API->>API: Parse direct deps (current version + range)
    API->>Npm: Fetch versions batch (ETag cached, p-limit)
    API->>API: Compute maxSatisfying(^/~) & latest
    API->>DB: Query cached version_pair_diffs in range
    API->>API: Calculate safePinVersion per dep
    opt Missing Transitions Exist
        API->>Queue: Dispatch bounded BATCH_SCAN (<=5 anon / <=20 auth)
    end
    API->>DB: Persist lockfile_audits + audit_items
    API-->>User: 201 Created (/audit/[id])
```

### 9. Watchlist Polling & Resend / PR Alert Sequence

```mermaid
sequenceDiagram
    participant Cron as QStash / GH Cron
    participant API as /api/internal/cron/poll-registry
    participant Npm as registry.npmjs.org
    participant Worker as GH Worker Callback
    participant Resend as Resend / Webhook

    Cron->>API: Trigger scheduled poll batch
    API->>Npm: GET packument (If-None-Match ETag)
    alt 304 Not Modified
        Npm-->>API: Skip
    else New Version Detected
        API->>Worker: Enqueue WATCH_POLL_SCAN (vPrev -> vNew)
        Worker-->>API: Signed callback (findings stored)
        API->>API: Match active alert_rules & dedup alert_deliveries
        API->>Resend: Send Email (respecting 100/day cap) / Signed Webhook
    end
```

### 10. Maintainer Verification & Dispute Workflow

```mermaid
stateDiagram-v2
    [*] --> CLAIM_PENDING: Submit Package Claim
    CLAIM_PENDING --> CLAIM_VERIFIED: GitHub Repo / npm Maintainer Proof Matches
    CLAIM_PENDING --> CLAIM_REJECTED: Proof Mismatch
    CLAIM_VERIFIED --> DISPUTE_OPEN: Submit Finding Dispute
    DISPUTE_OPEN --> UNDER_REVIEW: Admin Opens Review
    UNDER_REVIEW --> ACCEPTED_FALSE_POSITIVE: Suppress Finding & Recompute Score
    UNDER_REVIEW --> UPHELD: Keep Finding & Attach Admin Note
```

### 11. Zero-Cost Deployment Topology

```mermaid
flowchart LR
    DNS["Public HTTPS Domain (*.vercel.app / custom)"] --> Vercel["Vercel Hobby (Fluid Compute 300s / 2GB, $0)"]
    Vercel --> Neon["Neon Postgres Free (1 GB / 100 CU-hrs, $0)"]
    Vercel --> Upstash["Upstash Redis Free (500k cmds/mo) + QStash (1k/day, $0)"]
    Vercel --> Resend["Resend Free (100/day, 3k/mo, $0)"]
    Vercel --> GH["GitHub Actions Public Repo (Unmetered Linux, 16 GB RAM, $0)"]
```

---

## 5.3 Monorepo, Backend & Shared Package Folder Structure

```text
semvercop/
├── apps/
│   └── web/
│       ├── app/                      # Next.js App Router pages & API routes
│       │   ├── api/
│       │   │   ├── auth/[...all]/    # Better Auth handler
│       │   │   ├── packages/         # Search & package detail APIs
│       │   │   ├── compare/          # Version pair comparison API
│       │   │   ├── scans/            # Scan enqueue API
│       │   │   ├── jobs/[id]/        # Job status polling API
│       │   │   ├── audits/           # Lockfile/package.json audit APIs
│       │   │   ├── leaderboard/      # Cached leaderboard API
│       │   │   ├── badge/[...name]/  # Edge-cached SVG badge route
│       │   │   ├── watchlists/       # Authenticated watchlist CRUD
│       │   │   ├── repos/            # GitHub repo link & sync
│       │   │   ├── tokens/           # Personal API token CRUD
│       │   │   ├── maintainer/       # Claims & disputes
│       │   │   ├── admin/            # RBAC-protected admin ops
│       │   │   ├── v1/pr-check/      # CI/PR Bot Bearer-authenticated API
│       │   │   └── internal/
│       │   │       ├── worker/       # HMAC-signed progress & callback routes
│       │   │       └── cron/         # QStash/cron poll & stale-job reaper
│       │   └── (public|auth)/...     # UI routes (see 5.4)
│       ├── lib/
│       │   ├── auth.ts               # Better Auth config + session helpers
│       │   ├── redis.ts              # Upstash Redis & Ratelimit instances
│       │   ├── github.ts             # GitHub API dispatch & repo fetchers
│       │   ├── resend.ts             # Resend client + daily quota guard
│       │   └── crypto.ts             # HMAC-SHA256 signing & SSRF IP guards
│       └── modules/                  # Domain services (packages, scans, audits, alerts, disputes, admin)
├── packages/
│   ├── shared/                       # Zod schemas, error codes, SemVer range utils, HMAC helpers
│   ├── db/                           # Drizzle schema, migrations, connection, repositories
│   ├── npm-client/                   # Abbreviated/full packument fetcher, ETag, @types lookup
│   ├── tarball-sandbox/              # tar-stream + zlib streaming extractor + security guards
│   ├── ast-engine/                   # Exports resolver, virtual CompilerHost, TypeChecker diff, rules
│   └── seeder/                       # Flagship 50–100+ package list & seeding runner
├── workers/
│   └── npm-analyzer/                 # CLI & GH Actions bundled worker entrypoint
├── .github/
│   └── workflows/
│       ├── ci.yml                    # Typecheck, lint, unit/security/integration/E2E tests
│       ├── analyze-package.yml       # workflow_dispatch on-demand worker
│       ├── seed-flagship.yml         # Scheduled/manual flagship dataset refresh
│       └── poll-watchlists.yml       # Scheduled npm polling trigger
└── docker-compose.yml                # Local Postgres 16 + Redis 7 + HTTP proxy for dev
```

---

## 5.4 Frontend Folder Structure (`apps/web`)

```text
apps/web/
├── app/
│   ├── layout.tsx                    # Root layout, QueryProvider, ThemeProvider, Navbar
│   ├── page.tsx                      # Landing Page (Search + Quick Audit + Recent Findings)
│   ├── pkg/[...name]/page.tsx        # Package Explorer (SSR + timeline + manifest)
│   ├── compare/[...name]/page.tsx    # Interactive Version-Pair AST Diff Inspector
│   ├── audit/page.tsx & [id]/page.tsx# Paste/upload auditor & shareable report
│   ├── leaderboard/page.tsx          # SemVer Reliability Leaderboard
│   ├── jobs/page.tsx & [id]/page.tsx # Live Worker Pipeline Monitor
│   ├── rules/page.tsx                # Methodology & SemVer Rule Reference
│   ├── dashboard/page.tsx            # Authenticated Watchlists, Repos, Alerts, API Keys
│   ├── maintainer/page.tsx           # Maintainer Verification, Badge Builder & Disputes
│   └── admin/page.tsx                # Admin DLQ, Blocklist, Disputes & Seeder Console
├── components/
│   ├── ui/                           # shadcn/ui primitives
│   ├── layout/                       # TopNav, MobileNav, Footer, QuotaBanner
│   ├── diff/                         # WhyItBreaksCard, SymbolDiffView, SeverityBadge, RuleTag
│   ├── audit/                        # PackageJsonEditor, BlastRadiusTable, SafePinBanner
│   ├── charts/                       # ReleaseTimelineChart (lazy-loaded Recharts)
│   └── jobs/                         # JobPipelineStepper, LiveJobBadge
└── hooks/                            # useJobPolling, usePackageSearch, useAuditMutation
```

---

## 5.5 API Architecture & Conventions

### Conventions & Standard Error Envelope
- All JSON endpoints return `application/json`; dates use ISO-8601 UTC strings; pagination uses `?cursor=<id>&limit=25` (max `100`).
- **Rate-Limit Headers:** `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, plus `Retry-After` on `429`.
- **Standard Error Envelope:**
  ```json
  {
    "error": {
      "code": "RATE_LIMIT_EXCEEDED",
      "message": "Hourly uncached scan quota reached for this IP.",
      "details": { "resetAt": "2026-12-01T11:00:00Z" },
      "requestId": "req_01J..."
    }
  }
  ```

### Representative Endpoints

| Endpoint | Method | Auth | Purpose |
|---|---|---|---|
| `/api/packages/search?q=zod` | `GET` | Public | Search cached + npm registry packages |
| `/api/packages/[...name]` | `GET` | Public | Package overview, versions, scores, claims |
| `/api/compare?pkg=zod&from=3.22.0&to=3.23.0` | `GET` | Public | Cached version-pair diff + findings |
| `/api/scans` | `POST` | Public (IP quota) / Auth | Enqueue uncached single/pair scan (Redis dedup) |
| `/api/jobs/[id]` | `GET` | Public | Poll scan job state & metrics |
| `/api/audits` | `POST` | Public (IP quota) / Auth | Create `package.json`/lockfile audit |
| `/api/audits/[id]` | `GET` | Public UUID / Owner | Fetch audit blast-radius report |
| `/api/audits/[id]/markdown` | `GET` | Public UUID / Owner | Export PR-ready Markdown report |
| `/api/leaderboard` | `GET` | Public | Filterable reliability leaderboard |
| `/api/badge/[...name].svg` | `GET` | Public (CDN/Redis) | Serve XSS-safe cached SVG badge |
| `/api/watchlists` & `/api/watchlists/[id]` | `GET/POST/PATCH/DELETE` | Session | Manage workspace watchlists & alert rules |
| `/api/repos/link` & `/api/repos/[id]/sync` | `POST` | Session | Link & sync GitHub repository manifests |
| `/api/tokens` & `/api/tokens/[id]` | `GET/POST/DELETE` | Session | Manage scoped API keys |
| `/api/maintainer/claims` & `/api/disputes` | `POST` | Session (Verified) | Claim package & dispute findings |
| `/api/v1/pr-check` | `POST` | Bearer `svc_live_*` | Dependabot/Renovate PR dependency diff check |
| `/api/internal/worker/callback` | `POST` | HMAC-SHA256 | Receive signed worker snapshot & diff results |
| `/api/internal/cron/poll-registry` | `POST` | QStash / Cron Secret | Poll watched & flagship packages |
| `/api/internal/cron/reap-stale-jobs` | `POST` | QStash / Cron Secret | Reap timed-out jobs >10m |
| `/api/admin/jobs/[id]/replay`, `/api/admin/disputes/[id]` | `POST/PATCH` | Admin RBAC | Replay DLQ jobs, blocklist, resolve disputes |
