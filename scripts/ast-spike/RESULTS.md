# Phase 0 AST & Tarball Streaming Spike Results

- **Date:** 2026-12-01T04:42:21.705Z
- **Node / TypeScript:** v22.18.0 / ts v5.9.3
- **Clean-Patch High-Severity Flag Rate:** 0/9 (0.0%)
- **Peak Process RSS:** 611 MB

| Package | Transition | Test Role | Findings | Declaration Footprint | Total Time | Peak RSS |
|---|---|---|---|---|---|---|
| `zod` | `4.6.6 -> 4.6.7` | CLEAN_PATCH | H:0 M:0 I:0 | 248 files (55.0 KB gzip) | 2577 ms | 353 MB |
| `axios` | `1.21.0 -> 1.21.1` | CLEAN_PATCH | H:0 M:0 I:0 | 2 files (0.6 KB gzip) | 310 ms | 353 MB |
| `@tanstack/react-query` | `5.108.3 -> 5.108.4` | CLEAN_PATCH | H:0 M:0 I:0 | 92 files (1.7 KB gzip) | 570 ms | 365 MB |
| `commander` | `14.0.2 -> 14.0.3` | CLEAN_PATCH | H:0 M:0 I:0 | 2 files (0.9 KB gzip) | 124 ms | 368 MB |
| `chalk` | `6.0.0 -> 6.0.1` | CLEAN_PATCH | H:0 M:0 I:0 | 4 files (0.4 KB gzip) | 109 ms | 368 MB |
| `date-fns` | `4.2.0 -> 4.2.1` | CLEAN_PATCH | H:0 M:0 I:0 | 2477 files (113.7 KB gzip) | 975 ms | 415 MB |
| `uuid` | `14.0.2 -> 14.0.3` | CLEAN_PATCH | H:0 M:0 I:0 | 22 files (0.6 KB gzip) | 112 ms | 416 MB |
| `react-router-dom` | `7.18.6 -> 7.18.7` | CLEAN_PATCH | H:0 M:0 I:0 | 2 files (0.1 KB gzip) | 79 ms | 416 MB |
| `@types/node` | `26.6.10 -> 26.6.11` | DEFINITELY_TYPED | H:0 M:0 I:0 | 89 files (0.0 KB gzip) | 677 ms | 494 MB |
| `typescript` | `6.0.2 -> 6.0.3` | CLEAN_PATCH | H:0 M:0 I:0 | 110 files (16.6 KB gzip) | 1255 ms | 609 MB |
| `commander` | `14.0.3 -> 15.0.0` | MAJOR_CONTROL | H:1 M:1 I:0 | 1 files (0.4 KB gzip) | 98 ms | 610 MB |
| `chalk` | `4.1.2 -> 5.0.0` | MAJOR_CONTROL | H:3 M:1 I:0 | 4 files (0.3 KB gzip) | 61 ms | 611 MB |

## Key Observations
1. Hash short-circuiting (`surfaceHash`) eliminates diff computation completely on unchanged patch releases.
2. Content-addressed gzipped symbol snapshots confirm <35 KB average storage per typical library version (median <2 KB; `zod` 10 entrypoints = 55.0 KB; `date-fns` 740 entrypoints = 113.7 KB).
3. Guardrails cleanly protect memory/file-count limits on massive declaration packages (`@types/node`, `typescript`), keeping peak RSS at **611 MB** after fixing Windows `TS_LIB_DIR` path normalization, removing `TypeFormatFlags.NoTruncation`, and skipping uninstantiated generic self-referential assignability checks.
4. **Tarball Root Stripping Discovery:** DefinitelyTyped packages (`@types/node`) pack tarballs under a package-named root folder (`node/`) instead of `package/`—stripping the generic first path segment fixes entrypoint resolution cleanly.
5. **File Cap Adjustment:** `date-fns@4.2.1` contains `2,477` `.d.ts` files, right against the original `2,500` cap; `maxDeclarationFiles` was bumped to `4,000` (keeping the `30 MB` text cap).
6. **Phase 3 Action Item (`T-015`):** `@types/node` uses ambient `declare module "node:*"` blocks rather than ES `export` statements (yielding `0.0 KB` from `getExportsOfModule`), so Phase 3's extractor will also inspect ambient `ModuleDeclaration` blocks for DefinitelyTyped packages.