# Document 7 — Complete UI/UX Specification

**Cross-References:** [01-prd.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/01-prd.md) · [04-system-architecture.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/04-system-architecture.md)

---

## 8.1 Design System & Aesthetic Direction

- **Visual Tone:** High-craft **Developer Infrastructure & Compiler Diagnostics** aesthetic (inspired by Linear, Vercel, Socket.dev, and Rust `docs.rs`—crisp typography, high-contrast status chips, monospace code surfaces, zero marketing fluff).
- **Theme:** Dark-first developer theme with first-class Light mode toggle (`#0B0F17` canvas / `#111827` surface in dark; `#FAFAFA` / `#FFFFFF` in light).
- **Typography:** Clean geometric sans (`Inter` / `Geist Sans`) paired with tabular monospace (`JetBrains Mono` / `Geist Mono`) for version strings, symbol signatures, and `.d.ts` snippets.
- **Semantic Color Tokens (Strict Meaning):**
  - **Red (`#EF4444`):** `TYPE_BREAK` / `MANIFEST_BREAK` (Confirmed build-breaking change).
  - **Amber (`#F59E0B`):** `RUNTIME_SHIFT` (`engines.node`, `peerDependencies`) / `PRE_1_0_BREAK`.
  - **Blue (`#3B82F6`):** `PATCH_INFO` / `QUEUED` / `RUNNING`.
  - **Emerald (`#10B981`):** `COMPLIANT` / `SAFE_UPGRADE`.
  - **Slate (`#64748B`):** `UNVERIFIED_COMPLEX_GENERIC` / `DEFINITELY_TYPED_POLICY`.
- **Responsiveness:** Full responsive breakpoints (`375px` mobile stacked cards -> `768px` tablet -> `1280px+` side-by-side diff split).

---

## 8.2 Information Architecture & 30-Second Recruiter Demo Flow

**Top Navigation Bar:** `SemVerCop` · `Search (⌘K)` · `Audit package.json` · `Leaderboard` · `Live Jobs` (live active badge) · `Rules` · `[Sign in with GitHub / Dashboard]`

**30-Second Zero-Login Recruiter Flow:**
1. **0:00–0:08 (`/`)**: Recruiter opens landing page -> sees zero auth wall, instant search bar, 1-click **"Load Sample `package.json`"** button, and **"Recent Real-World Breaking Findings"** strip. Clicks `zod` or `axios`.
2. **0:08–0:18 (`/pkg/...` -> `/compare/...`)**: Sees Recharts release stability timeline, clicks flagged transition -> opens `/compare/...` showing plain-English **Why-It-Breaks Card**, variance rule badge, breaking consumer snippet, and side-by-side `.d.ts` signatures.
3. **0:18–0:30 (`/audit/[id]` & `/jobs`)**: Clicks **"Audit Sample `package.json`"** -> immediately gets Upgrade Blast-Radius Report showing risky `^` updates + safe pins + Markdown PR export, or triggers an uncached package scan watching `/jobs/[id]` advance through live pipeline states.

---

## 8.3 Detailed Screen Specifications (10 Screens)

### 1. Landing Page (`/`)
- **Purpose:** Immediate discovery, zero-friction quick audit, and proof of real detections.
- **Components:** Command Search bar (`npm` autocomplete), **Quick-Paste `package.json` / Lockfile Card** with 2 one-click sample presets, **Recent Notable Findings Ticker/Grid** (links straight to `/compare/...`), **Flagship Coverage Stats** (`N` packages, `M` diffs analyzed), and 3-step pipeline explainer.
- **APIs:** `GET /api/packages/search`, `GET /api/leaderboard?limit=6`, `POST /api/audits`.
- **States:** Pre-populated SSR data on first paint (never empty); inline JSON validation error on malformed paste.

### 2. Package Explorer (`/pkg/[...name]`)
- **Purpose:** Version-by-version stability overview for any public npm package (handles `@scope/pkg`).
- **Components:**
  - Package header (name, latest tag, GitHub repo link, category, Verified Maintainer badge, `0.x.y` or `@types/*` policy banner).
  - Reliability Score ring + qualification badge + copyable Markdown SVG badge snippet.
  - `"Add to Watchlist"` / `"Claim Maintainer Access"` contextual CTAs.
  - **Release Timeline Chart (Recharts)** showing analyzed versions color-coded by risk tier.
  - **Tabs:** `Transitions` (version rows with findings count & `Inspect Diff` button), `Manifest History` (`exports`, `engines.node`, `peerDependencies`), `Custom Compare` (`from`/`to` selector), `Maintainer Notes`.
- **APIs:** `GET /api/packages/[...name]`, `POST /api/scans`.
- **States:** Cached SSR (`<300ms`); unanalyzed package shows npm version list + `"Analyze Recent Releases"` CTA.

### 3. Interactive Version-Pair AST Diff Inspector (`/compare/[...name]?from=X&to=Y`)
- **Purpose:** Core diagnostic workspace explaining *what* broke and *why*.
- **Components:** Sticky `From` <-> `To` version selectors + Swap button, Entrypoint filter tabs (`.`, `./client`, etc.), Category/Severity filter chips, Summary Banner (`SemVer Violation Detected` vs `Compliant`), and expandable **Why-It-Breaks Cards** (`rule_code`, `confidence`, plain-English message, minimal failing consumer snippet, side-by-side `Before` / `After` `.d.ts` signatures, and `"Dispute / Annotate"` button for verified maintainers).
- **APIs:** `GET /api/compare`, `POST /api/scans`, `POST /api/disputes`.
- **States:** Cache miss transitions inline into embedded Job Progress Stepper polling `/api/jobs/[id]`.

### 4. `package.json` & Lockfile Blast-Radius Report (`/audit` & `/audit/[id]`)
- **Purpose:** Consumer upgrade risk audit across all project dependencies.
- **Components:** File dropzone / paste editor (`package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), Summary KPI strip (`Risky in ^ Range`, `Runtime Shifts`, `Safe Upgrades`, `Uncached`), **Dependency Risk Table** (`Package`, `Current`, `Range`, `Max in ^`, `Latest`, `Risk Tier`, `Safe Pin Recommendation`, `Inspect`), `"Queue Missing Scans"` button, and `"Copy Markdown PR Summary"` button.
- **APIs:** `POST /api/audits`, `GET /api/audits/[id]`, `GET /api/audits/[id]/markdown`, `POST /api/scans`.
- **States:** Live coverage progress bar if queued missing packages are still scanning.

### 5. SemVer Honesty Leaderboard (`/leaderboard`)
- **Purpose:** Filterable ecosystem reliability index with transparent methodology links.
- **Components:** Category pills (`All`, `Validation`, `HTTP`, `UI`, `ORM`, `Testing`, `CLI`), Window selector (`6M`, `12M`, `All`), Toggle `"Show Pre-1.0 (0.x.y) & @types/*"` (separate tabs so strict `>=1.0.0` scores stay pure), Ranked Table (`Rank`, `Package`, `Reliability Score`, `Clean Transitions`, `Type Breaks`, `Manifest Breaks`, `Disputes Adjusted`).
- **APIs:** `GET /api/leaderboard`.

### 6. Live Worker Job Queue & Pipeline Monitor (`/jobs` & `/jobs/[id]`)
- **Purpose:** Real-time visibility into asynchronous GitHub Actions worker execution.
- **Components:** Active worker concurrency indicator (`N / 12` active slots), Filterable Recent Jobs Table (`Status`, `Package`, `Transition`, `Duration`, `Tarball MB`, `.d.ts Files`), and `/jobs/[id]` **5-Stage Visual Stepper** (`QUEUED -> DISPATCHED -> FETCHING_TARBALL -> PARSING_AST -> DIFFING_TYPES -> COMPLETED/FAILED`) with auto-redirect CTA to `/compare/...`.
- **APIs:** `GET /api/jobs`, `GET /api/jobs/[id]` (TanStack Query polling).

### 7. Authenticated Developer Dashboard (`/dashboard`)
- **Purpose:** Personal workspace management for watchlists, repos, alerts, and CI tokens.
- **Permissions:** Auth required (`Better Auth`); unauthenticated redirects cleanly to `/login`.
- **Components:** Tabs for `Watchlists` (add/remove packages, severity rules), `Linked GitHub Repos` (link repo + `"Sync Now"`), `Saved Audits`, `Alert Rules & Delivery History` (Resend email + signed webhook config + test ping), and `API Tokens` (create/revoke `svc_live_*` tokens + copy GitHub PR Action YAML snippet).
- **APIs:** `/api/watchlists`, `/api/repos/*`, `/api/tokens/*`, `/api/audits`.

### 8. Maintainer Verification & Dispute Portal (`/maintainer`)
- **Purpose:** Let library maintainers verify package ownership, customize SVG badges, and dispute false positives.
- **Permissions:** Auth required (`Better Auth`).
- **Components:** `"Claim Package"` flow (verifies npm `repository.url` vs GitHub admin), Verified Packages list, **Interactive SVG Badge Builder** (preview + Markdown copy), **Pre-Publish Dry Check CLI snippet**, and Dispute Status Tracker (`OPEN`, `UNDER_REVIEW`, `ACCEPTED_FALSE_POSITIVE`, `UPHELD`).
- **APIs:** `/api/maintainer/claims`, `/api/disputes`.

### 9. Rules & AST Methodology Docs (`/rules`)
- **Purpose:** Complete engineering transparency establishing trust with senior developers and maintainers.
- **Components:** Interactive rule reference table, visual explanation of covariance vs. contravariance, explicit Reliability Score formula with worked example, `@types/*` and `0.x.y` policy explanations, and known TypeScript edge cases (`UNVERIFIED_COMPLEX_GENERIC`).

### 10. Admin Operations Console (`/admin`)
- **Purpose:** Platform supervision, dead-letter recovery, dispute adjudication, and seeding.
- **Permissions:** Strictly `users.role === 'admin'`; non-admins get `403`.
- **Components:** Tabs for `Dead-Letter Queue` (inspect error trace, `"Replay Job"`), `Dispute Adjudication` (`Accept False Positive` / `Uphold` + rationale), `Abuse Blocklist` (block/unblock oversized/malicious packages), `Flagship Seeder` (trigger seed batch + demo reset), and `Audit Logs` viewer.
- **APIs:** `/api/admin/*`.
