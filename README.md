<div align="center">

<img src="docs/assets/uao-banner.svg" alt="Universal Agent Orchestrator — Provider-agnostic multi-agent orchestration" width="920" />

<p>
  <strong>English</strong> · <a href="./README_ES.md">Español</a>
</p>

<p>
  <a href="#quick-start">Quick Start</a> •
  <a href="#key-capabilities">Capabilities</a> •
  <a href="#interactive-value-demonstration">Value Demo</a> •
  <a href="#web-edition-vs-local-control-center">Web vs. Local</a> •
  <a href="#provider-integrations--honest-boundaries">Providers &amp; Boundaries</a> •
  <a href="#current-limitations">Limitations</a> •
  <a href="#documentation">Docs</a>
</p>

</div>

---

## What is UAO?

**Universal Agent Orchestrator (UAO)** is an open-source, provider-agnostic orchestration layer for AI coding agents. Its goal is to **maximize engineering quality per token consumed**, rather than launching noisy parallel agent swarms.

UAO provides a single strict-TypeScript core with **zero runtime dependencies** that runs in two separated environments:

- **Public Web Edition (`demo/`):** Runs UAO's real in-memory core (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`, `TelemetryLog`, and HMAC-SHA256 `PermissionAuditLog`) directly in the browser with a deterministic offline simulator (`BrowserSimulatedProvider`) — no backend, accounts, or API keys required.
- **Local Control Center (`src/control-center/`):** A loopback-only Node.js server (`127.0.0.1` / `::1`) exposing the real core with host-generated Bearer + CSRF authentication and strictly opt-in experimental provider boundaries.

> **Pre-release status (`0.9.4`):** Release-readiness milestone preparing for UAO `1.0.0` (target: open-source MVP with public Web Edition for Hack Club Clanker). Open-source license selection ([`ADR-007`](docs/DECISIONS.md#adr-007)) and GitHub Pages deployment remain pending owner confirmation.

---

## The Problem & Practical Value

Running multiple coding agents without orchestration commonly causes duplicated repository reads, conflicting assumptions built on stale specs, implicit overly broad permissions, and unverified claims of efficiency.

UAO addresses this through four concrete mechanisms:

1. **Single executor by default; structured delegation when needed.** Tasks follow an explicit state machine (`pending → queued → running → succeeded | failed | cancelled`) with single-flight execution, timeouts, and cooperative cancellation (`AbortSignal`).
2. **Deterministic permissions with no LLM in the security loop.** Every mutating operation, read, event subscription, audit query, and directed agent route is evaluated synchronously by `PermissionEngine` (**deny-by-default**, explicit `deny` precedence over `allow`, validated trusted `Subject` boundaries, bounded audit log with per-instance opaque HMAC-SHA256 references).
3. **Versioned shared context with staleness tracking.** Agents publish and update scoped context (`v1 → v2`) with optimistic concurrency (`expectedVersion`) and explicit invalidation. Tasks pinned to earlier versions are flagged as `Outdated context` (`stale`) without mutating historical records.
4. **Advisory redundancy detection without fabricated savings.** `EfficiencyEngine` compares declared task equivalence, side-effect classification (`pure_query` vs. mutating work), and context references to recommend reusing a verified prior result. Recommendations are strictly advisory (`applied: 0`) — UAO never skips tasks silently and never fabricates token or financial savings.

---

## Key Capabilities

<div align="center">
  <img src="docs/assets/screenshot-workspace-graph.png" alt="UAO Public Web Edition graph workspace with semantic connection highlighting and inspector" width="960" />
  <br />
  <sub><em>Public Web Edition — Extensible communication graph with semantic connection highlighting (incoming, outgoing, bidirectional), dockable panels, and agent inspector.</em></sub>
</div>

### Configurable Graph Hierarchy & Directed Connections

- **Extensible world-coordinate canvas:** Drag agents freely across unbounded world coordinates (`[-50000, 50000]`), pan the canvas, zoom anchored at the pointer, and use `Fit`, `100%`, and keyboard navigation without inverse node shrinking.
- **Configurable hierarchy (`L → R` / `T → B`):** Switch between left-to-right and top-to-bottom layouts with independent saved positions per orientation and explicit `Auto-arrange`. Visual hierarchy stays decoupled from runtime permissions.
- **Directed communication policies:** Every `A → B` route is independent of `B → A` and enforced by `PermissionEngine`. Hovering, focusing, or selecting an agent highlights its real incoming (blue), outgoing (green), and bidirectional (purple) channels. Permitted communication routes never grant file, tool, or policy-modification authority.

### Dockable Workspace Panels

- **Three dockable zones (`Left`, `Right`, `Bottom`)** around the central graph host 8 persistent panels: **Tasks**, **Agents**, **Shared context**, **Permissions**, **Efficiency**, **Inspector**, **Activity**, and **Run summary**.
- Drag tabs or headers to dock, group into tabs, or split panes side by side / vertically (or use each panel group's accessible `⋯` menu without dragging).
- Drag or keyboard-adjust splitters (`role="separator"`); layout preferences persist locally in `uao.public.workspace.layout.v1` separately from portable `uao-workspace.json` exports, and **Reset layout** restores defaults without touching workspace data.

### Permissions, Audit Logs, Shared Context & Redundancy Control

<div align="center">
  <img src="docs/assets/screenshot-permissions-efficiency.png" alt="UAO Efficiency recommendations, honest metrics, and directed agent permissions" width="960" />
  <br />
  <sub><em>Efficiency recommendations (advisory reuse, 0 auto-applied), honest metrics (tokens/cost/quota/savings explicitly Unknown), and directed route permissions.</em></sub>
</div>

- **Permissions & Audit:** Edit directed communication policies in the Inspector or Permissions matrix. In the core engine, every allow/deny decision is recorded in a bounded FIFO audit log (`PermissionAuditLog`) where sensitive IDs are replaced with per-instance opaque HMAC-SHA256 references.
- **Versioned Shared Context:** Publish, update (`v1 → v2`), and invalidate context entries in the `workspace` scope, with per-agent read-only restrictions (e.g., `Bug reviewer` can read context but is denied writes by `PermissionEngine`). Known secret patterns are rejected before storage.
- **Advisory Reuse & Redundancy Detection:** Duplicate read-only tasks (`pure_query`) matching exact declared equivalence and valid context references trigger an advisory **Reuse recommended** decision. Historical superseded-version reuse is explicitly distinguished from current-context reuse, cross-version reuse is rejected, and invalidating context expires stale recommendations.

---

## Interactive Value Demonstration

<div align="center">
  <img src="docs/assets/screenshot-value-demo.png" alt="UAO 5-stage Interactive Value Demonstration showing outdated context, reuse recommendation, and activity log" width="960" />
  <br />
  <sub><em>5-stage Interactive Value Demo running real operations on UAO's in-browser core: shared context v1→v2, staleness, allow/deny enforcement, advisory reuse, and honest metrics.</em></sub>
</div>

Open **Guide → Interactive value demo** in the Web Edition to run a repeatable 5-stage walkthrough on the real in-browser engine:

1. **Shared context & task:** Publish `ui-spec` (`v1`) and run a read-only task pinned to it; inspect and copy its simulated result.
2. **Version & staleness:** Publish `api-contract` (`v1`), update `ui-spec` to `v2`, and run a downstream task on `v2` while Task 1 is flagged **Outdated context** (`stale`).
3. **Allow vs. deny:** Execute 1 allowed route and 2 denied operations (an unpermitted route and a read-only context write), logged synchronously with opaque HMAC-SHA256 audit references.
4. **Reuse recommendation:** Queue an equivalent read-only duplicate of Task 2 on active context to trigger an advisory **Reuse recommended** decision (`applied: 0`); cancel or execute it explicitly.
5. **Honest metrics:** Inspect measured browser-clock durations, execution counts, and why simulated outputs plus unmeasured tokens, cost, quota, and savings remain explicitly `Unknown`.

Existing custom workspace data is protected by an explicit confirmation prompt with an **Export workspace first** option, and **Replay demo** resets cleanly without altering custom panel layouts.

---

## Quick Start

### Option 1 — Public Web Edition (Zero Install)

- Open `demo/index.html` directly in any modern browser (`file://`), or serve `demo/` over loopback HTTP.
- Planned static GitHub Pages URL (pending owner deployment): `https://dipargu.github.io/universal-agent-orchestrator/`

### Option 2 — Build, Test & Run Locally

**Requirements:** Node.js `>= 22.0.0` and npm `>= 10.0.0` (Windows, Linux, or macOS).

```bash
git clone https://github.com/dipargu/universal-agent-orchestrator.git
cd universal-agent-orchestrator

npm ci                                              # Reproducible install (devDependencies only)
npm run build                                       # Compile TypeScript core (src/ -> dist/)
npm run typecheck                                   # Strict type check across src/ and tests/
npm test                                            # Run core, browser-edition, ACP, WSL & Control Center suites
node dashboard/scripts/build-demo.mjs               # Deterministic build of static Public Web Edition (demo/)
node --test dashboard/tests/dashboard.test.js       # Run dashboard & Public Web Edition tests
```

To preview the static Public Web Edition locally (matching GitHub Pages relative asset paths):

```bash
python -m http.server 8080 --bind 127.0.0.1 --directory demo
# Open http://127.0.0.1:8080/
```

To run the Local Control Center (loopback-only Node.js server backed by `TaskEngine` + `MockProvider`; live providers disabled by default):

```bash
npm run build
npm run control-center
# Opens http://127.0.0.1:4173/ (host-generated Bearer + CSRF auth; no external network exposure)
```

<details>
<summary><strong>Minimal programmatic core example (offline TypeScript)</strong></summary>

```ts
import { MockProvider, PermissionEngine, TaskEngine } from "universal-agent-orchestrator";

const permissions = new PermissionEngine({
  policies: [
    {
      id: "host-setup",
      effect: "allow",
      subjects: ["system:host"],
      actions: ["provider.register", "agent.register", "task.*"],
      resources: ["*"],
    },
    {
      id: "deny-critical-cancel",
      effect: "deny",
      subjects: ["agent:worker-1"],
      actions: ["task.cancel"],
      resources: ["task:critical-*"],
    },
  ],
});

const engine = new TaskEngine({ permissions });
const host = { id: "system:host", kind: "system" } as const;

engine.registerProvider(host, new MockProvider({
  defaultResponse: { kind: "success", output: "ok" },
}));

engine.registerAgent(host, {
  id: "worker-1",
  name: "Local Worker",
  providerId: "mock",
  role: "worker",
  tier: "free",
  enabled: true,
});

const task = engine.createTask(host, { description: "Review contract types" });
engine.queueTask(host, task.id, "worker-1");
const result = await engine.startTask(host, task.id);
```

- Every `Subject` must originate from a trusted host boundary, never from task text or metadata.
- There is no implicit admin subject: every action requires an explicit `allow` policy.

</details>

---

## Web Edition vs. Local Control Center

UAO runs the same core engine in two strictly separated runtimes:

| Capability | Public Web Edition (`demo/`, Browser) | Local Control Center (`src/control-center/`, Node.js) |
|---|---|---|
| Core engine (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`) | Real (in-browser bundle via `platform.browser.ts`) | Real (local Node.js process via `platform.ts`) |
| Audit log (`PermissionAuditLog`) | Real (Web Crypto CSPRNG + RFC 2104 HMAC-SHA256) | Real (`node:crypto` CSPRNG + HMAC-SHA256) |
| Task execution / inference | **Deterministic offline simulation** (`BrowserSimulatedProvider`) | Local `MockProvider` by default + strictly opt-in experimental WSL2/ACP boundary |
| Duration telemetry | Real browser clock (`performance.now()`) | Real process clock (`node:perf_hooks`) |
| Tokens, cost, quota, human activity & savings | Explicitly `Unknown` (never fabricated) | Explicitly `Unknown` unless backed by a verifiable source |
| Policy & workspace editing | Interactive in-browser; local save (`localStorage`) & unencrypted JSON export/import | Backend-owned `PermissionEngine`; UI policy editing disabled |
| Security boundary semantics | **Application-level session model** (NOT a host security boundary against a user controlling their browser) | **Loopback host boundary** (`127.0.0.1` / `::1`, Bearer + CSRF, Host/Origin/Sec-Fetch-Site checks, allowlisted static assets) |
| Host filesystem, subprocesses, credentials | None (only user-selected workspace JSON files) | Strictly controlled by trusted host; never bundled in `demo/` |

> **Workspace privacy note:** Browser saves (`localStorage`) and exported `uao-workspace.json` files are **unencrypted** and include all shared-context text versions (including invalidated ones). **Never paste secrets, tokens, or private credentials** into the Public Web Edition.

---

## Provider Integrations & Honest Boundaries

### What is Real vs. Simulated

- **Real in both runtimes:** Task state machine, single-flight concurrency, timeouts, cooperative cancellation (`AbortSignal`), deny-by-default `PermissionEngine`, opaque HMAC-SHA256 `PermissionAuditLog`, versioned `SharedContextStore` with staleness detection and secret rejection, advisory `EfficiencyEngine`, and monotonic duration telemetry.
- **Simulated by default:** `BrowserSimulatedProvider` (Public Web Edition) and `MockProvider` (Local Control Center / tests) generate deterministic offline outputs and are marked `simulated: true` in telemetry.
- **Explicitly `Unknown`:** Actual LLM token counts (unless declared by a verifiable provider), financial cost, provider quotas, effective human activity time, and measured token savings (`EfficiencySummary.savings === "unknown"`).

### Existing Provider Integrations (Experimental)

- **`MockProvider` (`src/adapters/mock-provider.ts`):** Deterministic offline test/local provider (zero network, injectable clock, latency, cancellation, late-response simulation).
- **`AcpProvider` (`src/providers/acp/`):** Minimal stdio JSON-RPC Agent Client Protocol v1 adapter with `shell: false`, constrained inherited environment, `fail-closed` denial of all `session/request_permission` tool calls, and confirmed direct-child exit. Verified offline against a process double and via one controlled text-only CLI smoke test (`agy acp`) inside an isolated WSL2 Linux user (`uaosmoke`).
- **`AntigravityWslSmokeProvider` (`src/providers/wsl/`):** Restricted, opt-in Windows-to-WSL2 bridge (`UAO_ENABLE_LIVE_WSL_SMOKE=1` + per-execution single-use confirmation) running only a fixed text-only smoke prompt inside isolated WSL2 (`uaosmoke`, unmounted Windows drives, `WSLInterop` disabled). Native Windows live execution remains unconditionally blocked due to insufficient OS subprocess isolation.
- **Planned (not yet implemented):** `CodexProvider` (`codex app-server`), interactive human-intervention approval inbox, and additional adapters (see [`docs/ROADMAP.md`](docs/ROADMAP.md)).

---

## Current Limitations

- **No real LLM inference in the Public Web Edition:** All browser task outputs are deterministically simulated offline; no external network calls are made.
- **No measured token or cost savings yet:** Redundancy detection is strictly advisory (`applied: 0`) and never auto-skips tasks; `savings` stays `unknown` until real provider usage telemetry is integrated.
- **Client-side permissions are not a browser sandbox:** In the Public Web Edition, `PermissionEngine` models real session policies faithfully, but a user inspecting or modifying their own browser controls client execution.
- **No backend persistence in core:** `TaskEngine` state lives in memory for the lifetime of the process/session. Browser persistence (`localStorage` + `uao-workspace.json`) saves workspace configuration and shared-context text versions only; tasks, outputs, audit entries, and metrics are session-only.
- **Experimental live provider scope:** Tool-enabled live execution and native Windows live execution remain blocked. `AcpProvider` / WSL2 smoke tests are restricted to isolated text-only verification.
- **Browser `Proxy` check:** `platformIsProxy` returns `false` in browsers (ECMAScript has no host-level `isProxy` primitive), while Node.js preserves `node:util/types.isProxy`; all other structural immutability checks remain active in both environments.
- **Pending pre-1.0.0 items:** Independent human usability validation, final open-source license selection ([`ADR-007`](docs/DECISIONS.md#adr-007)), `package.json` release metadata alignment, and authorized GitHub Pages publication.

---

## Project Structure

```text
universal-agent-orchestrator/
├── src/
│   ├── contracts/       # Pure TypeScript types (Task, Agent, Provider, Event, Permission, Context, Telemetry, Efficiency)
│   ├── core/            # TaskEngine, PermissionEngine, SharedContextStore, Telemetry, Efficiency, Audit & platform adapters
│   ├── browser/         # BrowserSimulatedProvider & BrowserWorkspaceEngine (zero Node.js dependencies)
│   ├── adapters/        # Offline MockProvider
│   ├── providers/       # Experimental host adapters (acp/ and isolated wsl/ bridge — excluded from demo/)
│   ├── control-center/  # Loopback-only local HTTP server over TaskEngine
│   └── index.ts         # Public entry point
├── dashboard/           # Reusable frontend source, deterministic demo bundler & test suites
├── demo/                # Generated standalone static Public Web Edition (LF, relative ./ paths)
├── scripts/             # Local Control Center launcher & opt-in Antigravity ACP smoke runner
├── tests/               # Core, browser-edition, ACP, WSL bridge & Control Center tests (node:test)
├── docs/                # Architecture, dashboard spec, ADRs, roadmap, publishing guide & visual assets
├── SECURITY.md          # Security model, trust boundaries & vulnerability reporting
├── CHANGELOG.md         # Version history
└── AGENTS.md            # Canonical repository scope & engineering rules
```

---

## Documentation

- [`README_ES.md`](README_ES.md) — Documentación principal en español.
- [`SECURITY.md`](SECURITY.md) — Security model, trust boundaries, known limits, and vulnerability reporting.
- [`CHANGELOG.md`](CHANGELOG.md) — Full pre-release changelog.
- [`docs/RELEASE_NOTES_0.9.4.md`](docs/RELEASE_NOTES_0.9.4.md) — UAO `0.9.4` release-readiness notes.
- [`docs/PUBLISHING.md`](docs/PUBLISHING.md) — Static GitHub Pages verification and release checklist.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Architecture, contracts, core invariants, and workspace format (`uao-workspace` v1).
- [`docs/DASHBOARD.md`](docs/DASHBOARD.md) — Visual specification and interactive dashboard design.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Architecture Decision Records (`ADR-001` to `ADR-049`).
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — Roadmap, MVP scope, and Post-MVP items.

---

## License

Open-source license selection is pending owner confirmation prior to the `1.0.0` public release (see [`ADR-007`](docs/DECISIONS.md#adr-007)). Until finalized, the package remains marked `private` and `UNLICENSED`.
