# Changelog

All notable changes to **Universal Agent Orchestrator (UAO)** are documented in this file.

Pre-release milestones use `0.x.y` versioning. Version `1.0.0` is reserved for the final public Hack Club Clanker MVP release.

## [1.0.0] — 2026-12-30

### Added

- **Apache-2.0 Licensing, Attribution & Third-Party Audit:** Added official unmodified [LICENSE](LICENSE) (Apache License, Version 2.0), project attribution [NOTICE](NOTICE), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) auditing zero runtime dependencies and dev-only licenses (`ADR-050`, superseding `ADR-007`).
- **Repository Health & Community Files:** Added [DEVELOPMENT.md](DEVELOPMENT.md), [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and `.github/` templates (`bug_report.yml`, `feature_request.yml`, `provider_adapter.yml`, `config.yml`, `PULL_REQUEST_TEMPLATE.md`, `release.yml`).
- **CI, Manual-First GitHub Pages & Dependabot Workflows:** Added least-privilege SHA-pinned `.github/workflows/ci.yml`, manual-first `main`-only `.github/workflows/pages.yml` publishing only verified `demo/`, and weekly grouped `.github/dependabot.yml` (verified on GitHub Actions; GitHub Pages deployed and verified for `demo/`).
- **Release & Privacy Preparation:** Added handwritten [docs/RELEASE_NOTES_1.0.0.md](docs/RELEASE_NOTES_1.0.0.md) (release description, adapter matrix, label taxonomy, `good first issue` candidates, Discussions welcome draft, and visual asset table) and updated [docs/PUBLISHING.md](docs/PUBLISHING.md) with manual GitHub settings and a reversible Git history privacy-remediation plan.

### Changed

- **Minimalist Bilingual Landing Pages & Final Branding:** Redesigned [README.md](README.md) and [README_ES.md](README_ES.md) as concise open-source landing pages integrating the approved theme-aware UAO logos (`docs/assets/uao-logo.svg` / `uao-logo-on-light.svg`), principal screenshot (`docs/assets/uao-workspace-preview.png`), flat badge system (including active Live Demo and CI Tests badges), <=6-line Quick Start with direct link to `https://dipargu.github.io/universal-agent-orchestrator/`, and advanced workflows moved to [DEVELOPMENT.md](DEVELOPMENT.md); approved `docs/assets/uao-social-preview.png` is ready for GitHub repository settings.
- **Security Policy:** Extended [SECURITY.md](SECURITY.md) with private vulnerability reporting instructions (noting owner activation required), supported version policy, explicit browser vs. host trust boundaries, single-user Local Control Center trust model (no isolation from other local processes, real execution disabled by default), best-effort response expectations, safe reproduction guidance, and Secret Scanning / Push Protection recommendations with explicit detection limits.
- **Package Metadata:** Updated `package.json` and `package-lock.json` to `version: "1.0.0"`, `license: "Apache-2.0"`, repository, homepage, bugs, and keywords while keeping `private: true` to prevent accidental npm publication.

## [0.9.4] — 2026-12-29 (Security, Privacy, Documentation & Release Readiness)

### Fixed

- **Local Control Center IPv6 loopback handling (`src/control-center/local-server.ts`):** Bracketed IPv6 literal host (`[::1]`) when parsing incoming request URLs so `host: "::1"` no longer fails every request with HTTP `400 invalid_url`.
- **Local Control Center static asset allowlist (`src/control-center/local-server.ts`):** Added `/src/graph-layout.js` to `STATIC_ASSET_ALLOWLIST`, fixing a 404 regression when loading the local Control Center UI after `0.9.1`.
- **Defense-in-depth prototype/reserved-key hardening:**
  - Reserved `"prototype"` alongside `"constructor"` in `BrowserWorkspaceEngine` worker ID generation and validated optional `addAgent` descriptions against known secret patterns (`src/browser/browser-workspace.ts`).
  - Rejected unexpected zone and panel-preference keys (including `__proto__`) during `decodeDockLayout` JSON validation (`dashboard/src/dock-layout-model.js`).

### Added

- Targeted regression tests covering IPv6 loopback + `/src/graph-layout.js` serving, prototype-sensitive worker IDs and secret description rejection, and dock layout / workspace prototype-key rejection (`332` total automated tests: `260` core + `72` dashboard).
- Definitive bilingual documentation ([`README.md`](README.md) and [`README_ES.md`](README_ES.md)) with real Chrome screenshots and custom SVG project banner in `docs/assets/`.
- [`SECURITY.md`](SECURITY.md), [`CHANGELOG.md`](CHANGELOG.md), [`docs/RELEASE_NOTES_0.9.4.md`](docs/RELEASE_NOTES_0.9.4.md), [`docs/PUBLISHING.md`](docs/PUBLISHING.md), and `ADR-049` in [`docs/DECISIONS.md`](docs/DECISIONS.md).

### Verified

- Evidence-based security audit across core, browser runtime, dashboard, workspace persistence/import, ACP adapter, WSL2 bridge, and Local Control Center.
- Repository privacy, Git history, and dependency-license audit (zero real secrets in tracked files or Git history; zero runtime dependencies).
- Static GitHub Pages readiness verified under `/universal-agent-orchestrator/` with zero external network calls and zero browser console errors.

## [0.9.3] — 2026-12-28 (Interactive Product Value & Efficiency Demonstration)

- Added the 5-stage **Interactive value demo** (`dashboard/src/value-demo.js`) running real operations through `BrowserWorkspaceEngine` (context `v1 → v2`, staleness, allow/deny enforcement + HMAC audit, advisory reuse, and honest metrics).
- Added explicit user workspace protection with an **Export workspace first** option before replacing workspace state, plus clean repeatability via **Replay demo** preserving custom dockable layouts.
- Clarified historical superseded-context reuse vs. current-context reuse in Tasks, Efficiency, and Inspector (`1d3bbf5`).

## [0.9.2] — 2026-12-27 (Dockable & Resizable Workspace Panels)

- Added 3 dockable zones (`Left`, `Right`, `Bottom`) around the fixed central graph for 8 persistent panels, tab grouping, splits, drag-and-drop with preview and `Escape` cancel, accessible `⋯` menu, keyboard/pointer splitters, separate validated layout storage (`uao.public.workspace.layout.v1`), and non-destructive **Reset layout** (`ADR-047`).

## [0.9.1] — 2026-12-27 (Extensible Graph Space, Configurable Hierarchy & Semantic Highlighting)

- Replaced the fixed `1000×550` canvas with an independent world-coordinate camera (`[-50000, 50000]`), pointer-anchored zoom, pan, `Fit`, `100%`, `L → R` / `T → B` hierarchical layouts with independent saved positions, semantic incoming/outgoing/bidirectional connection highlighting, and backward-compatible `view` preferences in `uao-workspace` v1 (`ADR-046`).

## [0.9.0] — 2026-12-26 (Adaptive Web Interface & Audit Stabilization)

- Redesigned adaptive layout (`workspace-layout.js`), collapsible navigation rail, contextual inspector, explicit result copy with manual fallback, and zero audit-log inflation on UI-only interactions (`ADR-045`).

## [0.8.0 – 0.8.7] — 2026-12-24 to 2026-12-26 (Public Web Edition)

- Ported UAO's authentic core to the browser via `platform.browser.ts` (Web Crypto CSPRNG + RFC 2104 HMAC-SHA256) and `BrowserSimulatedProvider` with deterministic zero-dependency static bundling to `demo/` (`ADR-039`, `ADR-040`).
- Added 5-step guided onboarding, progressive disclosure, readable connection presets, inline context editing, local persistence with Web Locks + JSON export/import (`uao-workspace` v1), web integrity fixes, and queue usability while running (`ADR-041` to `ADR-044`).

## [0.7.0 – 0.7.2] — 2026-12-21 to 2026-12-24 (Local Control Center & WSL2 Smoke Bridge)

- Implemented loopback-only `ControlCenterServer` over `TaskEngine` + `PermissionEngine` with strict `DEMO` / `LOCAL` / `LIVE` separation (`ADR-037`).
- Implemented restricted Windows-to-WSL2 `AntigravityWslSmokeProvider` with containment guarantees B1–B4 (`ADR-038`).

## [0.6-A – 0.6-B-R] — 2026-12-19 to 2026-12-20 (ACP Provider & First Controlled Smoke Test)

- Implemented minimal stdio `AcpProvider` (`agy acp`), explicit `"real"` vs. `"simulated"` provenance, fail-closed permission denial, confirmed direct-child exit handling, and verified one controlled text-only smoke test in isolated WSL2 `uaosmoke` (`ADR-035`, `ADR-036`).

## [0.5-A – 0.5-C-R] — 2026-12-17 to 2026-12-18 (Shared Context, Telemetry & Efficiency)

- Implemented versioned `SharedContextStore`, permission-scoped internal telemetry (`TelemetryLog`), and advisory deterministic redundancy detection (`EfficiencyEngine`) (`ADR-028` to `ADR-034`).

## [0.1 – 0.4-B6] — 2026-12-16 to 2026-12-17 (Foundation, TaskEngine, Permissions & Hardening)

- Established strict TypeScript ESM core with zero runtime dependencies, `TaskEngine` state machine, `MockProvider`, deny-by-default `PermissionEngine`, bounded opaque HMAC-SHA256 `PermissionAuditLog`, timeouts, draining/recovery, secret redaction, and read/operation permission separation (`ADR-001` to `ADR-024`).
