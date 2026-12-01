# Document 9 — Testing and Quality Assurance Strategy

**Cross-References:** [02-module-specs.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/02-module-specs.md) · [06-security-privacy.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/06-security-privacy.md) · [08-implementation-roadmap.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/08-implementation-roadmap.md)

---

## 10.1 Testing Pyramid & Tooling

1. **Unit & Golden AST Fixture Tests (`Vitest`):** Run in `< 15s` with zero network access in every PR.
2. **Malicious Tarball Security Suite (`Vitest`):** Programmatically builds hostile `.tgz` buffers in memory using `tar-stream` + `zlib` to prove sandbox containment.
3. **Database, Queue & API Integration Tests (`Vitest` + Docker Postgres/Redis):** Tests Drizzle transactions, Redis `SETNX` locks, HMAC replay protection, rate-limits, and lockfile range resolution.
4. **End-to-End Browser Tests (`Playwright` + `axe-core`):** Tests full user workflows against running Next.js app with seeded DB and deterministic mock worker callbacks.
5. **Performance & Memory Benchmarks:** Automated worker benchmark suite measuring RSS memory, runtime, and compressed snapshot byte sizes on heavy real-world packages.

---

## 10.2 Test Suites in Detail

### 1. Golden AST Fixture Suite (`packages/ast-engine/test/fixtures/`)
Contains **50+ deterministic `.d.ts` + `package.json` pairs**:
- **Synthetic Rule Coverage (Every Rule Code):**
  - `REMOVED_EXPORT`, `REMOVED_SUBPATH_EXPORT`, `PARAM_REQUIRED`, `PARAM_TYPE_NARROWED`, `NEW_REQUIRED_INPUT_PROP`, `RETURN_TYPE_WIDENED`, `OVERLOAD_REMOVED`, `ENUM_MEMBER_REMOVED`, `TYPE_PARAM_REQUIRED`, `ENGINES_NODE_BUMP`, `PEER_DEP_MAJOR_BUMP`, `ADDED_EXPORT_IN_PATCH`.
- **Variance & Non-False-Positive Proofs (Must Report Compliant / `0` Breaks):**
  - Parameter type widened (`string -> string | number`).
  - Return type narrowed (`string | undefined -> string`).
  - Inline object extracted to named `interface` / `type` alias (`surface` equivalent).
  - Union member reordered (`A | B -> B | A`).
  - `@internal` JSDoc method removed or modified.
  - JSDoc/comment edits (`surface_hash` identical or `0` findings).
- **Ecosystem Edge Cases:**
  - `0.x.y` (`0.4.0 -> 0.5.0` vs `0.4.1 -> 0.4.2`).
  - `@types/*` DefinitelyTyped patch policy tagging.
  - Deeply recursive conditional generics (`TS2589` -> emits `UNVERIFIED_COMPLEX_GENERIC`, never false `HIGH`).
  - External peer import (`react` / `csstype`) -> tracked via synthetic stub without collapsing silently to `any`.
- **Real Historical npm Transitions (Captured Tarball Fixtures):**
  - Curated offline `.tgz` snapshots from real packages (e.g., `zod`, `axios`, `@tanstack/react-query`, `commander`) asserting exact expected finding codes and explanations.

### 2. Tarball Security Test Suite (`packages/tarball-sandbox/test/security.spec.ts`)
- **Zip-Slip:** Tar entries `../../etc/passwd`, `/etc/shadow`, `package/../../outside.d.ts`, null-byte filenames -> assert `TAR_PATH_TRAVERSAL`.
- **Symlink / Hardlink Attack:** Tar entry with `type: 'symlink'` targeting `/etc/passwd` -> assert `TAR_UNSUPPORTED_ENTRY_TYPE`.
- **Gzip Decompression Bomb:** Highly compressible `100 KB` gzip stream expanding to `150 MB` -> assert stream aborts before `101 MB` with `TAR_DECOMPRESSION_BOMB`.
- **JS Execution / `postinstall` Defense:** Tarball with `"scripts": { "postinstall": "node pwn.js" }` and `index.js` -> assert JS discarded, `VirtualFileMap` contains only `package.json` + `.d.ts`, zero child processes spawned.
- **Integrity & SSRF:** Mismatched `dist.integrity` SHA-512 -> `TAR_INTEGRITY_MISMATCH`; non-allowlisted host (`https://attacker.test/a.tgz`, `http://169.254.169.254/...`) -> `TAR_UNTRUSTED_HOST`.

### 3. Integration Test Suite (`apps/web/test/integration/`)
- **Concurrency & Redis Dedup:** Fire `50` parallel `POST /api/scans` calls for same `(pkg, from, to)` -> assert `1` `scan_jobs` row created, `1` GitHub dispatch invoked, `49` coalesced responses.
- **HMAC Callback Security:** Tampered body (`401`), expired timestamp `301s` old (`401`), valid replay duplicate callback (`200` no-op with `1` diff row persisted).
- **Lockfile Range Math:** Test `^1.2.0`, `~1.2.0`, `^0.2.0`, `^0.0.3`, `workspace:*`, and `package-lock.json` v2/v3 parsing.
- **RBAC & IDOR:** User B attempting `GET`/`DELETE` on User A watchlist/token -> `403`; non-admin calling `/api/admin/*` -> `403`; invalid fork maintainer claim -> `403`.
- **Alert Quota & Webhook SSRF:** Verify Resend daily counter defers at `80/day`; verify `127.0.0.1` webhook URL blocked.

### 4. Playwright E2E Suite (`apps/web/e2e/`)
- **30-Second Recruiter Journey:** Load `/` -> search pre-seeded package -> open `/pkg/...` -> click transition -> verify Why-It-Breaks card on `/compare/...`.
- **Lockfile Audit Flow:** Paste sample `package.json` on `/audit` -> verify risky `^` upgrade + safe pin + copyable Markdown summary.
- **Live Async Scan Flow:** Trigger uncached pair -> verify `/jobs/[id]` stepper transitions from `QUEUED` to `COMPLETED` upon simulated signed callback -> auto-displays diff.
- **Authenticated Flows:** Mocked GitHub OAuth session -> create watchlist, link repo, create/revoke API token, submit maintainer dispute, admin accept dispute -> verify score updates.
- **XSS & Accessibility:** Inject `<script>alert(1)</script>` in fixture description/badge query; run `axe-core` scan on primary pages (`0` critical/serious violations).

### 5. Performance & Memory Benchmark Suite
- Run worker CLI against large packages (`zod`, `axios`, `@tanstack/react-query`, `typescript`, `@types/node`):
  - Assert peak RSS `< 2 GB` (comfortably inside `16 GB` GH runner), runtime `< 30s` for standard packages, compressed snapshot size `< 500 KB` for typical libraries (`< 2 MB` hard cap), and graceful `SKIPPED_LIMIT` if exceeding declaration caps.
