<div align="center">

<!--[SLOT 1: LOGO/Banner principal]>
    Suggested file: docs/assets/uao-banner.png (or .svg, ideally with dark/light variants)
    Recommended size: 1200x300px
    Goal visually explain what UAO does at a glance  (Orchestating, routing, control, permissions)—avoid abstrac minimalist icons -->
<img src="docs/assets/uao-banner.png" alt="Universal Agent Orchestrator" width="720" />

<h3>Higher engineering quality per token consumed — not more agents making noise in parallel.</h3>

<p>
    <strong>English</strong> · <a href="./README_ES.md">Español</a>
</p>

<!--[SLOT 2:Badges (Shields.io)]
    Keep badges minimal (5-6 max).
    TODO before release:
    - Update the License badge once ADR-007 is finaliced
    -Optional post-launch badge you can add: CI status, latest github release, GitHub stars. -->
<p>
    <a href="https://dipargu.github.io/universal-agent-orchestrator/"><img src="https://img.shields.io/badge/Web_Demo-Pages_Pending-yellow?style=for-the-badge" alt="Web Demo (GitHub Pages pending deployment)" /></a>
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js >= 22" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript Strict" />
    <img src="https://img.shields.io/badge/Runtime_Deps-0-black?style=for-the-badge" alt="Zero Runtime Dependencies" />
    <img src="https://img.shields.io/badge/Tests-328_Passing-brightgreen?style=for-the-badge" alt="328 Tests Passing" />
      <img src="https://img.shields.io/badge/License-TBD-lightgrey?style=for-the-badge" alt="License TBD" />
</p>

<p>
   <a href="#why-uao">Why UAO</a> •
    <a href="#how-it-works">How It Works</a> •
  <a href="#web-edition-vs-local-runtime">Web vs. Local</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#minimal-code-example">Example</a> •
  <a href="#project-structure">Structure</a> •
  <a href="#roadmap">Roadmap</a> •
  <a href="#documentation">Docs</a>
</p>

</div>

---

<!-- [SLOT 3: Hero Demo Gif or main screenshot]>
    Suggested file: docs/assets/uao-demo-hero.gif (or .mp4 / high-res .png)
    Recommended size: 1280x720 px, ~10–15 seconds loop
    What to show: Adding two agents on the graph, applying a deny permission rule, sharing versioned context, and triggering redundancy detection in Efficiency. -->
<div align="center">
    <img src="docs/assets/uao-demo-hero.gif" alt="UAO interactive workspace demo" width="900"/>
    <br/>
    <sub><em>Graph-based Public Web edition running the real UAO core directly in the browser - no backend, no API keys required .</em></sub>
</div>

---

## What is UAO?

**Universal Agent Orchestrator (UAO)** is an open-source, provider-agnostic orchestrator layer for coding agents (such as Codex and Antigravity CLI). Instead of blindly launching parallel agent swarms, UAO coordinates execution with **explicit deterministic permissions**, **versioned shared context**, and **honest redundancy control**.

- **Zero runtime dependencies** — Pure strict TypeScript core with tests powered by `node:test`.
- **Two runtimes, one core** — try the static Public Web Edition in your browser or run the Local Control Center via Node.js.
- **No fabricated savings** — duration and declared usage are tracked separately, while unmeasured costs, quotas, and token savings remain explicitly `unknown`.

> **Current status:** Milestone `0.9.3` (Public Web Edition — Interactive Product Value & Efficiency Demonstration) — 328 automated tests passing (`258` core + `70` dashboard) plus Chromium integrity, workspace, graph, docking, splitter, reload, responsive (`320–1920` CSS px), zoom (`100%–200%`), and interactive value demonstration checks A–AP under `/universal-agent-orchestrator/`. Independent human usability validation, open-source license selection, and GitHub Pages deployment remain pending ahead of the **Hack Club Clanker** MVP target (December 31, 2026).

---

## Why UAO

Running many coding agents at once usually multiplies token spend, repeats reads across the same repository, and blurs which agent is allowed to touch what. UAO takes the opposite approach:

<!-- [SLOT 4: COMPARISON GRAPHIC — TYPICAL SWARM VS. UAO]
     Suggested file: docs/assets/problem-vs-uao.png (or .svg)
     Recommended size: 1200x480 px
     Left side: "Typical Parallel Swarm" (duplicated reads, implicit permissions, untracked spend).
     Right side: "UAO" (single executor by default, deterministic allow/deny engine, shared context, redundancy checks). -->
<div align="center">
  <img src="docs/assets/problem-vs-uao.png" alt="Typical Agent Swarms vs Universal Agent Orchestrator" width="850" />
</div>

- **One executor by default; delegate only when it adds value.** If a task fits better in a single thread, it does not get split.
- **Swappable providers.** The core talks strictly against a `Provider` contract. Switching between Codex, Antigravity CLI (`AcpProvider`), a restricted WSL2 bridge, or an offline mock does not change orchestration logic.
- **Deterministic permissions (no LLM in the security loop).** Every mutating action, read, event subscription, and audit query goes through `allow`/`deny` rules with **deny-by-default** semantics, explicit `deny` precedence, and bounded audit logs.
- **Shared context & efficiency.** Versioned context prevents stale reads, while redundancy evaluation flags duplicate or reusable work deterministically without inventing token-saving numbers.

---


## How It Works

<!-- [SLOT 5: ARCHITECTURE OVERVIEW DIAGRAM]
     Suggested file: docs/assets/architecture-overview.png (or .svg)
     Recommended size: 1200x540 px
     Suggested flow: Trusted Subject Boundary -> PermissionEngine -> TaskEngine
     (connected to SharedContextStore, TelemetryLog, EfficiencyEngine, PermissionAuditLog)
     -> Provider Contract -> MockProvider / BrowserSimulatedProvider / AcpProvider / WSL2 Bridge. -->
<div align="center">
  <img src="docs/assets/architecture-overview.png" alt="UAO Architecture Overview" width="850" />
</div>

### Core Modules (Implemented & Tested)

| Module | Responsibility |
|---|---|
| **Strict Type-Only Contracts** | Pure TypeScript definitions covering `Task`, `Agent`, `Provider`, `TaskResult`, `Event`, permissions (`Subject`, `Action`, `Resource`, `Effect`, `Policy`, `PermissionDecision`), audit (`PermissionAuditEntry` / `PermissionAuditSnapshot`), and shared context (`ContextKind`, `ContextContent`, `ContextReference`, `ContextProvenance`, `ContextRecord`, `TaskContextReferenceStatus`). |
| **`PermissionEngine`** | Deny-by-default policy engine with `deny` precedence over `allow`, pattern specificity, validated `Subject` trust boundaries, verifiable denial reasons, and zero LLM or external dependencies. |
| **`TaskEngine`** | In-memory core with explicit state machine (`pending → queued → running → succeeded \| failed \| cancelled`), single-flight execution, configurable timeouts, cooperative `AbortSignal` cancellation (`draining` + `recoverExecutionSlot`), read/operation permission separation, ordered permission-filtered events, clock/ID fault stability, centralized secret redaction, and output/error size limits. |
| **`SharedContextStore`** | Scoped versioned context with optimistic concurrency (`expectedVersion`), invalidation, `stale` task reference flags, structural events, and opaque audit entries. Writes prepare response and event before mutating in-memory state. |
| **Internal Telemetry** | `getTaskTelemetry`, `getExecutionMetrics`, and `getScopeTelemetry` scoped by reader permissions. Distinguishes elapsed duration, occupancy, declared tokens, and simulated runs; keeps effective activity, cost, and quota as `unknown`. No external heartbeats. |
| **Redundancy Detection** | `evaluateEfficiency` gives read-only advice when a task duplicates in-flight work or matches a reusable result via exact declared equivalence and valid permissions. `getEfficiencySummary` splits executed, pending, and cancelled work without invocation. `savings` remains `unknown`. |
| **Encapsulated Logs & Audit** | Mutable registries, context store, and bounded audit log (`allow`/`deny` minimized with per-instance opaque references) stay private inside the engine; callers only receive frozen, permission-filtered read-only views. |
| **Providers & Bridges** | Offline deterministic `MockProvider` (injectable clock, latency, cancellation, late responses); minimal `AcpProvider` v1 over `stdio` (`fail-closed`, explicit `"real"` vs. `"simulated"` provenance); opt-in isolated Windows-to-WSL2 bridge (`Ubuntu` / `uaosmoke`) with isolation preflight and single-flight containment. |

---

## Web Edition vs. Local Runtime

UAO runs the **same core engine** in two strictly separated environments: a static **Public Web Edition** (`demo/`) with a deterministic simulator and no Node.js code, and a **Local Control Center** (`src/control-center/`) bound exclusively to loopback with Bearer + CSRF authentication.

<!-- [SLOT 6: SIDE-BY-SIDE UI SCREENSHOTS]
     Suggested files:
     - docs/assets/screenshot-web-graph.png (~600x380 px): main workspace graph canvas
     - docs/assets/screenshot-permissions.png (~600x380 px): permissions, audit, or efficiency panel -->
<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="docs/assets/screenshot-web-graph.png" alt="Public Web Edition Graph Workspace" width="420" /><br />
        <sub><strong>Public Web Edition</strong> — Graph workspace & local JSON export</sub>
      </td>
      <td align="center">
        <img src="docs/assets/screenshot-permissions.png" alt="Permissions & Efficiency Panel" width="420" /><br />
        <sub><strong>Permissions & Redundancy</strong> — Policy evaluation, audit & metrics</sub>
      </td>
    </tr>
  </table>
</div>

| Capability | Public Web Edition (`demo/`, Browser) | Local Control Center (`src/control-center/`, Node.js) |
|---|---|---|
| `TaskEngine` & state machine | Real (in-browser) | Real (local process) |
| `PermissionEngine` & `PermissionAuditLog` | Real (Web Crypto CSPRNG + RFC 2104 HMAC-SHA256 via `src/core/platform.browser.ts`) | Real (`node:crypto` + `isProxy`) |
| Dynamic agent management & targeted permissions | Local save + JSON export | Defined by the local host |
| Shared context, versions & invalidation | Text versions reconstructed on open | Real in core memory |
| Advisory redundancy detection (`EfficiencySummary`) | Real (`applied: 0`, `savings: unknown`) | Real in core |
| Duration telemetry | Real (`performance.now()`) | Real (`node:perf_hooks`) |
| Task inference / execution | **Deterministic simulation** (`BrowserSimulatedProvider`, offline) | Local `MockProvider` + opt-in WSL2/ACP boundary |
| Tokens, cost, quota & human activity | `unknown` (never fabricated) | `unknown` unless backed by a verifiable source |
| Local filesystem, terminal & credentials | Only user-selected workspace JSON files | Restricted to authorized host |

> **Security boundary note:** Client-side policies in the Public Web Edition faithfully model browser session policy evaluation — they are **not** a host security boundary against someone controlling their own browser.

<details>
<summary><strong>Workspace saving, export, import & reset behavior (Web Edition 0.8.4+)</strong></summary>

- **Saved / Unsaved:** In **Workspace**, **Saved** confirms local persistence for the current browser and origin (protocol, host, port). Wait for **Unsaved** to clear before closing. Prefer HTTPS or a loopback server with Web Locks; under `file://`, private mode, or blocked storage, durability may vary. Clearing site data removes the copy.
- **Export workspace:** Downloads an **unencrypted** `uao-workspace.json` containing team structure, canvas positions, applied routes, context access, zoom, guide visibility, and all text versions (including invalidated ones). **Never paste secrets** into the public web workspace, and review exported files before sharing.
- **Import workspace:** Validates the file and displays a summary (**Cancel** / `Esc` keeps the current workspace). **Replace workspace** starts a fresh session and republishes versions/invalidations locally; original authors, timestamps, labels, task references, and invalidation reasons are discarded.
- **Reset workspace → Confirm reset:** Restores the starter team and welcome state. Tasks, drafts, results, tour progress, unapplied permissions, selections, filters, activity, audit entries, and metrics are session-only.
- **Conflict / Save failed / Restore failed:** **Conflict** blocks writes from a stale tab (export changes before reloading). **Save failed** preserves the previous snapshot. **Restore failed** leaves unreadable storage untouched and lets you work in memory until you explicitly confirm an import or reset.
- Full schema and limits: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#formato-uao-workspace-v1).

</details>

---

## Quick Start

### Option 1: Try in Browser (Zero Install)

- Planned GitHub Pages URL (pending deployment): [https://dipargu.github.io/universal-agent-orchestrator/](https://dipargu.github.io/universal-agent-orchestrator/), or
- Open `demo/index.html` directly in a modern browser (`file://`) with no Node.js or server required.

### Option 2: Build & Run Locally

**Requirements:** **Node.js >= 22.0.0** and **npm >= 10** on Windows, Linux, or macOS.

```bash
git clone https://github.com/dipargu/universal-agent-orchestrator.git
cd universal-agent-orchestrator

npm ci                                              # Reproducible install
npm run build                                       # Compile src/ -> dist/
npm run typecheck                                   # Strict type check across src/ and tests/
npm test                                            # Compile tests -> dist-test/ and run node --test
npm run control-center                              # Start local loopback Control Center (LOCAL mode; LIVE disabled by default)
```

To generate and preview the static Public Web Edition locally (compatible with `/universal-agent-orchestrator/` on GitHub Pages):

```bash
npm run build
node dashboard/scripts/build-demo.mjs               # Deterministic build of dashboard/src/uao-browser-core.js and demo/ (LF)
python -m http.server 8080 --bind 127.0.0.1 --directory demo
# Open http://127.0.0.1:8080/
```

<details>
<summary><strong>Additional test & dev commands</strong></summary>

```bash
npm run dev                                         # Watch mode during development
node --test dashboard/tests/dashboard.test.js       # Dashboard & Public Web Edition suite (70 tests)
node dashboard/tests/browser-integrity.mjs chromium # Or path to Chrome executable, zero extra deps
```

</details>

<details>
<summary><strong>Quick walkthrough: Interactive Guide & Redundancy Check</strong></summary>

- **Interactive Value & Efficiency Demonstration (0.9.3):** From the welcome **Guide**, choose **Interactive value demo** (alongside **Try example workflow** and **Start from scratch**) to step interactively through 5 real operations on UAO's in-browser core: (1) publish versioned shared context (`v1`) and run a read-only task to inspect/copy its simulated result; (2) update context to `v2` and see the earlier `v1` task flagged **Outdated context**; (3) run one allowed route and two denied actions (unpermitted route and read-only context write) enforced synchronously by `PermissionEngine` and logged with opaque HMAC-SHA256 audit references; (4) queue an equivalent read-only duplicate task to observe an advisory **Reuse recommended** decision (`applied: 0`, never skipped automatically; cancelling it increments `Cancelled before invocation`); and (5) inspect the honest measurement boundary (**Real:** `TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`, browser-clock durations; **Simulated:** deterministic `BrowserSimulatedProvider` output; **Explicitly `Unknown`:** real tokens, API cost, quota, effective human activity, and measured token savings). If your workspace already contains custom data, an inline confirmation lets you **Export workspace first** or **Keep my workspace** before loading demo data, and **Replay demo** resets the session cleanly without altering custom docking panel layouts.
- **Graph & Dockable Workspace (0.9.2):** **Graph** (or clicking the **UAO** brand mark) keeps the extensible world-coordinate canvas at the center without resetting drafts or positions. Drag panel tabs or headers to dock **Tasks**, **Agents**, **Shared context**, **Permissions**, **Efficiency**, **Inspector**, **Activity**, or **Run summary** into the **Left**, **Right**, or **Bottom** zones, combine panels into tab groups, stack panels vertically in side zones, or split panels side by side at the bottom. Use each group's `⋯` menu as a keyboard-accessible non-drag alternative. Drag splitters (or use arrow keys / double-click to reset) to resize zones and splits. Layout preferences persist locally in `uao.public.workspace.layout.v1` separately from portable `uao-workspace.json` files, and **Reset layout** restores default panel arrangement without modifying workspace data or graph coordinates.
- Use **View result** to inspect simulated output, or **Copy result** from completed task cards, result notifications, the task inspector, or the agent inspector's latest result view (falls back to selectable text if clipboard access is denied). Tasks and outputs stay in the current session.
- In **Guide**, click any step (even completed ones). **Show me where** opens the relevant panel and highlights the control without triggering it. From an empty workspace, add two agents to edit a connection between them.
- To trigger **Share context, then duplicate**: fill **Title** and **Content** in **Shared context**, click **Add context**, then **Use in task**. In **Tasks**, confirm **Shared context (optional)**, write a description, and run a read-only task via **Run task**. Once it succeeds, click **Duplicate** on that row and check **Efficiency → Redundancy recommendations**. Context alone does not determine reusability — the active recommendation must explicitly point to that task's reusable result.

</details>

---

## Minimal Code Example

Register a provider and agent, define explicit deny-by-default policies, and run a task offline with zero network calls or API keys:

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
      id: "protect-critical-cancel",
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

- Every `Subject` must come from a trusted boundary — never from task text or metadata.
- There is no implicit admin: every subject needs an explicit `allow` policy.

---

## Project Structure

```text
universal-agent-orchestrator/
├── src/
│   ├── contracts/       # Pure types (Task, Agent, Provider, Event, Permission, Context, Telemetry)
│   ├── core/            # TaskEngine, PermissionEngine, platform adapters (Node & browser), context, telemetry, efficiency & audit
│   ├── browser/         # BrowserSimulatedProvider & BrowserWorkspaceEngine (zero Node.js dependencies)
│   ├── adapters/        # Offline MockProvider
│   ├── providers/       # Scoped real adapters (acp/ and isolated wsl/ bridge — never bundled in demo/)
│   ├── control-center/  # Local loopback HTTP server wired to TaskEngine (LOCAL mode & LIVE boundary)
│   └── index.ts         # Public entry point
├── scripts/             # Local Control Center launcher & opt-in Antigravity ACP smoke script
├── tests/               # Core, Web Edition, ACP, WSL bridge & Control Center suites (node:test)
├── dashboard/           # Official frontend (Public Web Edition, simulation & LOCAL mode; 52 tests)
├── demo/                # Generated standalone static Web Edition in LF (file:// & GitHub Pages)
├── tools/
│   └── dev-runner/      # Internal tool currently parked (outside core)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DASHBOARD.md
│   ├── ROADMAP.md
│   └── DECISIONS.md
├── .gitattributes       # Explicit LF policy for dashboard/ and demo/
├── AGENTS.md            # Canonical scope, safety & methodology rules
└── package.json
```

---

## Roadmap

Target: **Open-source MVP with functional Public Web Edition for Hack Club Clanker before December 31, 2026** (additional budget: 0 €, GitHub Pages target `/universal-agent-orchestrator/`).

| Phase | Key Deliverable | Status |
|---|---|---|
| **0.4-B** | Boundary hardening (`0.4-B1`), reads & audit (`0.4-B2`), timeouts & stability (`0.4-B3`), post-review remediation (`0.4-B4`–`0.4-B6`) | Completed |
| **0.5-A / 0.5-A-R** | Versioned shared context, Windows compatibility, history integrity & atomic state/event commit | Completed & approved |
| **0.5-B** | Verifiable telemetry, usage & efficiency baseline | Approved |
| **0.5-C / 0.5-C-R** | Advisory redundancy detection & `#stillValid` closure | Completed & approved |
| **0.6-A / 0.6-B** | ACP architecture, minimal `AcpProvider` (`agy acp`), trusted provenance & isolated WSL2 CLI smoke | Completed |
| **0.6-C** | `CodexProvider` adapter (`codex app-server`) & human-intervention contracts | Planned |
| **0.7 (`0.7.2`)** | Local Control Center on `TaskEngine` + restricted Windows-to-WSL2 bridge verified offline | Implemented offline (opt-in supervised smoke pending) |
| **0.8.0 – 0.9.0** | **Public Web Edition** with real core, simulated provider, persistence/portability, graph-centered workspace, web integrity & progressive guided workflow | **Implemented** (human validation, license & authorized Pages deploy pending) |
| **0.8+ (optional)** | Secure remote access & recovery via **UAO Remote Control** | Deferred post web MVP |
| **0.9 / 0.9.1** | Stabilization & release prep (optional early **UAO Skill Manager** if MVP is already complete & stable) | Planned |
| **1.0-MVP** | Open-source launch for Hack Club Clanker | Planned |

### Post-MVP (Outside Dec 31, 2026 Scope)

- **UAO Skill Manager (1.1 default):** choose skills per profile and provider from a repository catalog, exploring an opt-in CLI with verifiable versions, licenses, and provenance.
- **Beyond 1.1:** general disk/SQLite persistence, MCP server, advanced concurrent scheduler, adaptive auto-orchestrator, and additional providers (OpenCode adapter, FreeLLMAPI, and official third-party APIs).
- Note: [Reliable communications](docs/ARCHITECTURE.md#comunicaciones-fiables) describe future requirements for 0.6–0.8; the current core keeps state only for the lifetime of the process, and the public demo stays separated from any private installation.

---

## Documentation

- [`README_ES.md`](README_ES.md) — Documentación principal en español.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — Full roadmap, MVP vs. Post-MVP scope, and exit criteria.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Current architecture, contracts, and planned design.
- [`docs/DASHBOARD.md`](docs/DASHBOARD.md) — Dashboard and Public Web Edition documentation.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Architecture Decision Records (`ADR-001` to `ADR-046`).
- [`docs/BACKLOG.md`](docs/BACKLOG.md) — Future ideas without MVP commitment.
- [`AGENTS.md`](AGENTS.md) — Scope, security, and permanent methodology rules.

---

## License

License selection is still pending prior to the open-source MVP release (see `ADR-007` in [`docs/DECISIONS.md`](docs/DECISIONS.md)). Until finalized, the package remains marked as `private` and `UNLICENSED`.

<!-- [SLOT 8: OPTIONAL AI-ASSISTED DEVELOPMENT NOTE]
     Ask ChatGPT whether to keep this as a short 1-line note here or move it to CONTRIBUTING.md:
     <sub>Designed and directed by <a href="https://github.com/dipargu">@dipargu</a> with AI-assisted coding and automated test verification.</sub>
-->

<!-- [SLOT 7: OPTIONAL STAR HISTORY CHART (POST-LAUNCH ONLY)]
     Uncomment only after the repo is public and starts gaining stars:
<div align="center">
  <a href="https://star-history.com/#dipargu/universal-agent-orchestrator&Date">
    <img src="https://api.star-history.com/svg?repos=dipargu/universal-agent-orchestrator&type=Date" alt="Star History Chart" width="600" />
  </a>
</div>
-->
