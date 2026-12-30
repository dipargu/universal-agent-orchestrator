# UAO 1.0.0 — Release Notes, Adapter Matrix, Community Pack & Visual Asset Spec

**Status:** Public repository and GitHub Pages live (`1.0.0` release).
**Live Public Web Edition:** https://dipargu.github.io/universal-agent-orchestrator/
**License:** Apache License, Version 2.0 (`LICENSE`, `NOTICE`).
**Verified release baseline:** 348 automated tests (`276` core + `72` dashboard) and 42 Chromium browser-integrity scenarios (`A–AP`), zero runtime dependencies, zero external network calls in `demo/`.

---

## 1. Handwritten Release Description for GitHub Release `v1.0.0`

> Because pre-release milestones (`0.1` – `0.9.4`) used fast-forward integration, this handwritten release description should be used directly when publishing `v1.0.0` on GitHub Releases rather than relying only on auto-generated PR notes.

### Universal Agent Orchestrator (UAO) `1.0.0`

**Universal Agent Orchestrator (UAO)** is an open-source, provider-agnostic orchestration core for AI coding agents written in strict TypeScript with **zero runtime dependencies**. UAO is designed to **maximize engineering quality per token consumed** through deterministic permissions, versioned shared context, and advisory redundancy detection rather than uncontrolled parallel agent swarms.

**Live Public Web Edition:** https://dipargu.github.io/universal-agent-orchestrator/

#### Highlights

- **Deterministic Core Engine (`src/core/` & `src/contracts/`):**
  - Explicit task state machine (`pending → queued → running → succeeded | failed | cancelled`) with single-flight execution, configurable timeouts, cooperative cancellation (`AbortSignal`), and safe draining/recovery.
  - Synchronous, no-LLM `PermissionEngine` (**deny-by-default**, explicit `deny` precedence over `allow`, trusted host `Subject` boundary, no implicit admin) paired with a bounded FIFO `PermissionAuditLog` using per-instance opaque HMAC-SHA256 references.
  - Versioned `SharedContextStore` (`v1 → v2`) with optimistic concurrency (`expectedVersion`), explicit invalidation, known secret-pattern rejection, and automatic `Outdated context` (`stale`) tracking on linked tasks.
  - Advisory `EfficiencyEngine` that detects equivalent read-only tasks (`pure_query`) over valid context references (`Reuse recommended`, `applied: 0`) without auto-skipping tasks or fabricating token/financial savings.
- **Public Web Edition (`demo/`):**
  - Runs UAO's authentic core directly in the browser (`platform.browser.ts` using Web Crypto CSPRNG + RFC 2104 HMAC-SHA256) with a deterministic offline simulator (`BrowserSimulatedProvider`) — zero backend, zero accounts, zero API keys, and zero external network requests.
  - Extensible world-coordinate graph workspace (`L → R` / `T → B`), semantic directed connection highlighting, 3 dockable zones hosting 8 persistent panels, 5-stage **Interactive value demo**, and local workspace save + portable JSON export/import (`uao-workspace` v1).
- **Local Control Center (`src/control-center/`):**
  - Single-user loopback-only Node.js server (`127.0.0.1` / `::1`) with host-generated Bearer + CSRF browser-boundary controls (not isolated from other local processes on the same host), strict `Host`/`Origin`/`Sec-Fetch-Site` checks, allowlisted static assets, `MockProvider` with real execution disabled by default, and strictly opt-in experimental host boundaries.
- **Open-Source Release Health:**
  - Licensed under **Apache-2.0** with `NOTICE` and audited `THIRD_PARTY_NOTICES.md`, concise bilingual `README.md` / `README_ES.md`, `DEVELOPMENT.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, extended `SECURITY.md`, least-privilege CI/Pages workflows, Dependabot grouping, and community templates.

#### Honest Boundaries & Known Limitations

- **Simulated default inference:** `BrowserSimulatedProvider` (Web Edition) and `MockProvider` (Local Control Center) generate deterministic offline outputs (`simulated: true`). Unmeasured token counts, financial cost, provider quotas, effective human activity time, and real-world savings remain explicitly `Unknown`.
- **Browser vs. host security boundary:** In the Public Web Edition, `PermissionEngine` models session policies faithfully at the application level, but client-side browser execution is **not** a host security boundary. Browser persistence (`localStorage`) and exported `uao-workspace.json` files are unencrypted — never enter real secrets or credentials.
- **Experimental host adapters:** `AcpProvider` and `AntigravityWslSmokeProvider` are host-only experimental adapters (excluded from `demo/`). Native Windows live execution and tool-enabled live execution remain blocked pending stronger OS subprocess isolation.

---

## 2. Supported Adapter Matrix

| Adapter | Location | Status | Protocol / Runtime | Offline Test Coverage | Real Usage Telemetry | Key Boundaries / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `MockProvider` | `src/adapters/mock-provider.ts` | **Supported (Stable)** | In-process deterministic double (Node.js) | Full (`npm test`) | Simulated (`simulated: true`) | Zero network; supports delays, cancellation, late responses, and injectable clock. |
| `BrowserSimulatedProvider` | `src/browser/browser-provider.ts` | **Supported (Stable)** | In-browser deterministic simulator (`demo/`) | Full (`npm test` + dashboard + Chromium `A–AP`) | Simulated (`simulated: true`, usage `unknown`) | Zero network; powers the static Public Web Edition. |
| `AcpProvider` (`agy acp` preset) | `src/providers/acp/` | **Experimental (Host-only)** | Minimal stdio JSON-RPC ACP v1 (`shell: false`) | Full offline process-double suite + 1 isolated WSL2 text-only CLI smoke test (`uaosmoke`) | `unknown` (tokens/cost/quota not exposed) | Fail-closed denial of all `session/request_permission` callbacks; excluded from `demo/`; tool execution & native Windows live execution blocked. |
| `AntigravityWslSmokeProvider` | `src/providers/wsl/` | **Experimental (Host-only, opt-in)** | Restricted Windows-to-WSL2 bridge (`wsl.exe`, `shell: false`) | Full offline containment suite (B1–B4) | `unknown` | Requires `UAO_ENABLE_LIVE_WSL_SMOKE=1` + single-use confirmation; fixed text-only smoke prompt inside isolated WSL2 (`uaosmoke`); excluded from `demo/`. |
| `CodexProvider` (`codex app-server`) | Planned (`docs/ROADMAP.md` 0.6-C) | **Planned** | `codex app-server --stdio` | Not yet implemented | Planned (where verifiable) | Post-1.0.0 integration alongside human-intervention approval contracts. |
| Additional ACP CLIs (`opencode acp`, `copilot --acp`) | Planned (`docs/BACKLOG.md` INT-08) | **Planned** | Shared `AcpProvider` | Not yet implemented | Depends on CLI | Candidate reuse of existing stdio ACP client. |
| Official HTTP API / Local model adapters | Planned (`docs/BACKLOG.md` INT-03 / INT-04) | **Planned** | Official provider APIs / local runtimes | Not yet implemented | Depends on provider | Must preserve host credential boundaries and offline testability. |

---

## 3. Repository Label Taxonomy

| Label | Suggested Color | Description |
| --- | --- | --- |
| `type: bug` | `#d73a4a` | Reproducible defect in code, web demo, or build scripts |
| `type: feature` | `#0e8a16` | Proposed improvement aligned with UAO's orchestration philosophy |
| `type: security` | `#b60205` | Non-sensitive security hardening or post-fix advisory tracking (never for undisclosed vulnerabilities) |
| `area: core` | `#1d76db` | `src/contracts/` and `src/core/` engine, permissions, context, telemetry, efficiency |
| `area: web-demo` | `#5319e7` | `src/browser/`, `dashboard/`, and generated static `demo/` |
| `area: providers` | `#006b75` | `src/adapters/` and `src/providers/` host adapters |
| `area: control-center` | `#fbca04` | `src/control-center/` loopback local server |
| `area: docs` | `#0075ca` | Documentation, ADRs, guides, and translations |
| `good first issue` | `#7057ff` | Small, self-contained task suitable for new contributors |
| `help wanted` | `#008672` | Maintainer-scoped task open for community contributions |

---

## 4. Genuine `good first issue` Candidates (From Existing Backlog & Codebase)

1. **`[Docs] Add cross-platform Chromium verification notes for macOS and Linux distributions` (`area: docs`, `good first issue`)**
   - Grounded in `docs/BACKLOG.md` (`UX-01`, `UX-05`) and `DEVELOPMENT.md`: document verified browser binary paths and local test invocation across macOS and common Linux distributions without modifying test assertions.
2. **`[Web Demo] Keyboard & accessibility audit across dockable panel menus and splitters` (`area: web-demo`, `good first issue`)**
   - Grounded in `docs/BACKLOG.md` (`UX-04`, `UX-06`): verify ARIA focus order, screen-reader labels, and contrast ratios on the `⋯` panel menus and `role="separator"` splitters, adding targeted assertions in `dashboard/tests/dashboard.test.js`.
3. **`[Core] Expand unit tests for SharedContextStore reference-status edge cases` (`area: core`, `good first issue`)**
   - Grounded in `src/core/shared-context-store.ts` and `tests/`: add small, focused `node:test` cases covering multiple context versions referenced by a single task across mixed active/superseded/invalidated states.
4. **`[Providers] Document ACP compatibility checklist for OpenCode ACP (`opencode acp`)` (`area: providers`, `area: docs`, `good first issue`)**
   - Grounded in `docs/BACKLOG.md` (`INT-08`) and `src/providers/acp/`: document exact protocol handshake expectations, fail-closed permission requirements, and offline process-double test criteria before implementing an `opencode acp` preset.

---

## 5. GitHub Discussions Welcome Post (Draft — Do Not Post Until Enabled)

**Title:** Welcome to Universal Agent Orchestrator (UAO) Discussions

**Body:**

> Welcome to **Universal Agent Orchestrator (UAO)**!
>
> UAO is an open-source, provider-agnostic orchestration core in strict TypeScript with **zero runtime dependencies**, built around one practical focus: **maximizing engineering quality per token consumed** using explicit permissions, versioned shared context, and advisory redundancy detection.
>
> **Try it right now:**
> - **Public Web Edition (`demo/`):** Runs UAO's real in-browser engine over a deterministic offline simulator — no backend, accounts, or API keys required. Open **Guide → Interactive value demo** to walk through versioned context, stale detection, allow/deny audit logging, and advisory reuse in 5 steps.
> - **Local Development:** See `DEVELOPMENT.md` to build, run all automated tests, and launch the loopback-only Local Control Center (`npm run control-center`).
>
> **How to use Discussions:**
> - **Q&A:** Questions about `TaskEngine`, `PermissionEngine`, `SharedContextStore`, or running the Web Edition / Local Control Center.
> - **Ideas & Architecture:** Feedback on upcoming roadmap items (`docs/ROADMAP.md`), efficiency workflows, or provider adapters before opening an implementation PR.
> - **Show & Tell:** Share exported `uao-workspace.json` layouts (without any secrets or personal data!) or custom offline provider test doubles.
>
> **Quick reminders:**
> - For reproducible defects, please use the **Bug Report** issue form.
> - **Never report security vulnerabilities publicly** — follow `SECURITY.md`.
> - Review `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` before contributing.

---

## 6. Repository Appearance, Metadata & Proposed Settings (Not Applied Remotely)

- **About description (112 chars):**
  `Orchestrate AI agents with shared context, explicit permissions, and deterministic control. Zero runtime deps.`
- **Website URL:**
  `https://dipargu.github.io/universal-agent-orchestrator/`
- **Topics (9 verified topics matching actual implemented capabilities):**
  - `ai-agents`
  - `agent-orchestration`
  - `typescript`
  - `developer-tools`
  - `permissions`
  - `local-first`
  - `shared-context`
  - `open-source`
  - `zero-dependencies`
- **Proposed GitHub repository settings:**
  - Issues: Enabled (with `.github/ISSUE_TEMPLATE/config.yml` `blank_issues_enabled: false`)
  - Discussions: Enabled (for community Q&A and design ideas)
  - Wiki: Disabled (keep canonical documentation versioned in Git under `docs/`)
  - Projects: Optional / disabled initially
  - Merge options: Allow squash merging and rebase/fast-forward merging; automatically delete head branches after merge
  - Branch protection (`main`): Require `CI / Build, Test, and Browser Integrity` status check; block force pushes and branch deletion
  - Code security: Enable **Private vulnerability reporting**, **Dependabot alerts**, **Dependabot security updates**, **Secret scanning**, and **Push protection**
  - GitHub Pages: Source = **GitHub Actions** (first run triggered manually via `workflow_dispatch` on `main`)

---

## 7. Approved Visual Assets Status

The owner has approved and provided the definitive UAO visual identity assets in `docs/assets/`. Previous technical captures (`uao-banner.svg`, `screenshot-workspace-graph.png`, `screenshot-permissions-efficiency.png`, `screenshot-value-demo.png`) remain preserved untouched for reference.

| Asset | Path | Format | Verified Dimensions & Size | Placement | Status |
| --- | --- | --- | --- | --- | --- |
| **A1. Compact UAO Logo (Dark theme)** | `docs/assets/uao-logo.svg` | SVG (`viewBox="0 0 256 256"`, `#B4D48A`) | `551 B` (rendered `52 × 52 px`) | Centered horizontal header in `README.md` & `README_ES.md` (`prefers-color-scheme: dark`) | **Approved & integrated** |
| **A2. Compact UAO Logo (Light theme / fallback)** | `docs/assets/uao-logo-on-light.svg` | SVG (`viewBox="0 0 256 256"`, `#48652D`) | `551 B` (rendered `52 × 52 px`) | Centered horizontal header in `README.md` & `README_ES.md` (`prefers-color-scheme: light` and `<img>` fallback) | **Approved & integrated** |
| **B. Principal Product Screenshot** | `docs/assets/uao-workspace-preview.png` | PNG (real Public Web Edition capture, `1200 × 720` @ 2× HiDPI) | `2400 × 1440 px`, `322,809 B` (~315.2 KB) | Clickable principal screenshot below header links in `README.md` & `README_ES.md` | **Approved & integrated** |
| **C. GitHub Social Preview** | `docs/assets/uao-social-preview.png` | PNG | `1280 × 640 px`, `66,900 B` (~65.3 KB, `< 1 MB`) | Manual upload in GitHub **Settings → General → Social preview** (not embedded as a README banner) | **Approved in repo — pending GitHub Settings upload** |
| **D. Optional Promotional Banner** | — | — | — | External showcase only if needed; not used in README | Not required for `1.0.0` |
