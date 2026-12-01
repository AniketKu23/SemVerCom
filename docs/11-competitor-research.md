# Document 11 — Competitor and Technical Research

**Cross-References:** [00-product-review.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/00-product-review.md) · [01-prd.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/01-prd.md) · [10-deployment-infra.md](file:///c:/Users/kkani/Desktop/Project/SemVerCop/docs/10-deployment-infra.md)

---

## 12.1 Primary-Source Competitor Verification

| Product / Repo | Verified Source & License | Pricing / Availability | Core Mechanism & Target User | Verified Gaps Relative to SemVerCop |
|---|---|---|---|---|
| **`arminyahya/typescript-breaking-change-detector`** | GitHub `arminyahya/typescript-breaking-change-detector` / npm (`1.0.0-beta.0`) / **MIT** | Free / Open Source | Compares TypeScript AST structures across local codebases to flag removed exports, signature/return changes, and removed enum members (~5 GitHub stars). | Beta local tool; AST-only diffing prone to refactor false positives; no npm registry history, `exports` checks, web dashboard, or lockfile auditor. |
| **`Bryan-Cee/ts-semver-detector`** | GitHub `Bryan-Cee/ts-semver-detector` / npm / **MIT** | Free / Open Source | CLI comparing `--old` / `--new` `.d.ts` files to output JSON breaking deltas and recommend `MAJOR`/`MINOR`/`PATCH` (~3 GitHub stars). | Author-side local CLI; requires explicit `.d.ts` file paths; lacks `exports` condition resolution, hosted timeline, and consumer `package.json` auditing. |
| **`@clerk/break-check`** | GitHub `clerk/break-check` / npm / **MIT** | Free / Open Source | Author PR CI CLI wrapping `@microsoft/api-extractor` + optional LLM review to block PRs missing `MAJOR` bumps (~3 GitHub stars). | Built for Git PR authors; requires locally built package + Node `>=22.13`; does not audit published npm tarballs for consumers or lockfiles. |
| **`ardenden/ts-semver-checks`** | GitHub `ardenden/ts-semver-checks` / npm / **MIT** | Free / Open Source | TypeScript equivalent of `cargo-semver-checks`; checks `tsc` assignability + `package.json` `exports` against npm/git baselines (~0–1 stars, early MVP). | Closest compiler-assignability sibling, but author CLI-only; no hosted database, release history UI, lockfile blast-radius audit, watchlists, or badges. |
| **`@microsoft/api-extractor`** | GitHub `microsoft/rushstack` (`api-extractor.com`) / **MIT** | Free / Open Source | Rolls up `.d.ts` bundles, generates flat `*.api.md` review files and `*.api.json` doc models for Rush/library authors. | Requires per-package `api-extractor.json` configuration on compiled repos; lacks built-in consumer SemVer policy engine or assignability diffing across arbitrary npm tarballs. |
| **`FOSSA Resemver`** | `fossa.com` R&D blog study / **No standalone OSS repo published** | Not publicly released | Experimental AI-powered version rewriting study (e.g., auditing `lodash`). | Conceptual AI research post rather than an open-source tool or deterministic `.d.ts` platform (`fossa-cli` is CPAL, not MIT). |
| **`publint`** | GitHub `publint/publint` (`publint.dev`) / **MIT** | Free / Open Source | Browser-worker & CLI validator checking `package.json` `exports`/`imports` condition ordering, dual-package hazards, and `bin` shebangs. | Single-version packaging linter; does not compare APIs across versions or inspect `.d.ts` symbol compatibility. |
| **`AreTheTypesWrong`** | GitHub `arethetypeswrong/arethetypeswrong.github.io` (`arethetypeswrong.org`) / **MIT** | Free / Open Source | Tests single-version npm tarballs for CJS/ESM module resolution bugs across `node10`, `node16`, and `bundler`. | Single-version module-resolution diagnostics; zero version-to-version API breaking-change detection or lockfile audits. |
| **`Bundlephobia`** | GitHub `pastelsky/bundlephobia` (`bundlephobia.com`) / **MIT** | Free / Open Source | Calculates minified/gzipped bundle size, dependency composition, and tree-shaking across npm versions. | Bundle performance focus; zero TypeScript `.d.ts` or `exports` breaking-change inspection. |
| **`npmgraph`** | GitHub `npmgraph/npmgraph` (`npmgraph.js.org`) / **MIT** | Free / Open Source | Interactive dependency tree visualization, license filtering, and unpacked size scaling. | Graph visualization only; no `.d.ts` AST diffing or SemVer upgrade risk checking. |
| **`deps.dev`** | Google Open Source Insights (`deps.dev`, `v3` API) / **Proprietary** | Free web + public API | Tracks dependency graphs, vulnerabilities, licenses, and OpenSSF Scorecards across npm/Maven/Go/PyPI/Cargo. | Metadata & security graph platform; zero `.d.ts` AST compatibility checking. |
| **`Socket.dev`** | `socket.dev` / **Proprietary** | Freemium (Free: 1k scans/mo, OSS free; Team \$25/seat/mo, Business \$50+/seat/mo) | Behavioral/static supply-chain security scanning (`fs`, `net`, shell, obfuscation, typosquatting, reachability) + `sfw` firewall. | Security/malware detection platform; does not analyze TypeScript `.d.ts` API compatibility or SemVer signature breaks. |
| **`OpenSSF Scorecards`** | GitHub OpenSSF Scorecard / **Apache-2.0** | Free / Open Source | Evaluates repository security hygiene (`0–10`) via branch protection, token perms, pinned actions, license presence. | Repo security posture metric; says nothing about published npm `.d.ts` breaking changes. |
| **`StepSecurity`** | `stepsecurity.io` / **Proprietary** (Free Community tier for public GH repos; Paid Enterprise) | Freemium / Enterprise | CI Harden-Runner, Secure Registry, and Enterprise OSS Package Search tracing PR provenance of npm packages. | Supply-chain governance & provenance; zero TypeScript `.d.ts` API diffing. |
| **`Snyk Advisor`** | Merged into `security.snyk.io` / **Proprietary** | Freemium / Enterprise | Scores packages on Popularity, Maintenance, Security, Community, and License compliance. | Health/CVE metrics only; no `.d.ts` compatibility diffing. |
| **`Renovate Merge Confidence`** | Mend (`renovatebot.com`) / CLI **AGPL-3.0**; hosted free for OSS | Freemium / OSS | Computes probabilistic `Low`/`High`/`Very High` badges on PRs from crowdsourced *age*, *adoption*, and *CI test pass rates*. | Lagging statistical signal (needs others' CI to fail first) rather than deterministic `.d.ts` proof of *what* broke. |
| **`InventiveHQ` / `Devtools.tech`** | `inventivehq.com`, `devtools.tech` / **Proprietary** | Free web tools | Client-side SemVer range testers (`^`/`~` string matching) and SemVer cheat sheets. | Pure string calculators; zero package or AST analysis. |

---

## 12.2 Official Platform & Technical Documentation References

- **TypeScript Compiler API:** Official TypeScript Compiler API (`ts.createProgram`, `ts.createCompilerHost`, `ts.TypeChecker.isTypeAssignableTo`) & TypeScript Handbook Declaration / Module Resolution specs (`node16` / `bundler`).
- **npm Registry API:** `registry.npmjs.org` Abbreviated Metadata (`Accept: application/vnd.npm.install-v1+json`), Full Packument (`time`, `maintainers`, `repository`), `ETag` / `If-None-Match`, and `dist.integrity` (SRI SHA-512).
- **DefinitelyTyped Versioning:** Official DefinitelyTyped policy (`MAJOR.MINOR` synchronized to runtime library; `PATCH` increments for all DT `.d.ts` edits including breaking fixes).
- **Vercel Hobby Limits:** Official Vercel Fluid Compute & Hobby Plan documentation (`300s` default/max duration, `2 GB` RAM / `1 vCPU`, `4 CPU-hours/mo` active CPU, `360 GB-hours/mo`, `100 GB/mo` transfer, personal non-commercial clause).
- **Neon Postgres Limits:** Official Neon Pricing (`1 GB` storage/project, `100` projects, `100 CU-hours/mo`, 5-min auto-suspend).
- **Upstash Limits:** Official Upstash Redis (`500k` commands/mo, `250 MB` storage) and Upstash QStash (`1,000` messages/day).
- **GitHub Actions Limits:** Official GitHub Actions docs (public repo unmetered minutes, `ubuntu-latest` `4 vCPUs / 16 GB RAM / 14 GB SSD`, `20` concurrent jobs on Free plan).
- **Resend Limits:** Official Resend Pricing (`100` emails/day UTC hard cap, `3,000` emails/mo, `3` domains).
- **Auth Ecosystem Status:** Better Auth & Auth.js stewardship transition (late 2025 Auth.js maintenance mode hand-off to Better Auth).
