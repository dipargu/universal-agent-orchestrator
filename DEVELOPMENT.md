# Development Guide

This guide covers local setup, build and verification workflows, deterministic static demo generation, Chromium browser-integrity testing, Local Control Center operation, and experimental host provider verification.

## Requirements

- **Node.js:** `>= 22.0.0` (verified against `package.json` `engines` and standard `node:*` built-ins used across `src/`, `tests/`, `scripts/`, and `dashboard/`).
- **npm:** `>= 10.0.0`.
- **Chromium or Google Chrome** (optional, required only to run the full browser-integrity suite locally).
- **Operating systems:** Windows and Linux (and compatible with standard macOS Node.js toolchains).

UAO has **zero runtime dependencies**. `npm ci` installs only `typescript` and `@types/node` as `devDependencies`.

## Install, Build, and Core Tests

```bash
git clone https://github.com/dipargu/universal-agent-orchestrator.git
cd universal-agent-orchestrator

npm ci
npm run build        # Compile src/ -> dist/ (strict TypeScript ESM)
npm run typecheck    # Strict type check across src/ and tests/
npm test             # Compile tests/ -> dist-test/ and run node:test suites
git diff --check     # Check whitespace and conflict markers
```

Watch mode for core TypeScript development:

```bash
npm run dev
```

## Public Web Edition (`demo/`) Build and Verification

`demo/` is a standalone static bundle of UAO's real in-memory core (`dist/core/` using `platform.browser.ts` + `dist/browser/` + `dashboard/src/`) with LF line endings and relative `./` paths suitable for `/universal-agent-orchestrator/` on GitHub Pages or local `file://` inspection.

### Regenerate and test `demo/`

```bash
npm run build
node dashboard/scripts/build-demo.mjs
node --test dashboard/tests/dashboard.test.js
```

`build-demo.mjs` runs `assertSafePublicBundle` during bundling to verify that `demo/` contains no `node:*` imports, `Buffer.byteLength`, `CoreDataSource`, `/api/state`, `AcpProvider`, `AntigravityWslSmokeProvider`, `child_process`, or `innerHTML`.

To check determinism, run `node dashboard/scripts/build-demo.mjs` twice and confirm the generated files in `demo/` and `dashboard/src/uao-browser-core.js` remain byte-for-byte identical.

### Preview `demo/` locally over loopback HTTP

```bash
python -m http.server 8080 --bind 127.0.0.1 --directory demo
# Open http://127.0.0.1:8080/
```

Or open `demo/index.html` directly in a modern browser.

### Run the Chromium Browser-Integrity Suite (Scenarios A–AP)

The browser-integrity suite (`dashboard/tests/browser-integrity.mjs`) serves `demo/` under `/universal-agent-orchestrator/` on loopback `127.0.0.1`, blocks external host resolution (`--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`), and verifies 42 scenarios (`A–AP`) across desktop and mobile viewports.

Windows (Google Chrome):

```powershell
node dashboard/tests/browser-integrity.mjs "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

Linux (Google Chrome or Chromium):

```bash
node dashboard/tests/browser-integrity.mjs "$(command -v google-chrome || command -v chromium || command -v chromium-browser)"
```

## Local Control Center (`src/control-center/`)

The Local Control Center runs UAO's Node.js core behind a loopback-only HTTP server (`127.0.0.1` / `::1`) with host-generated Bearer + CSRF authentication, strict `Host`/`Origin`/`Sec-Fetch-Site` checks, and `MockProvider` enabled by default. Live providers remain disabled unless explicitly opted in by the host.

```bash
npm run build
npm run control-center
# Opens http://127.0.0.1:4173/ (loopback only)
```

## Minimal Programmatic Core Example (Offline TypeScript)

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
- There is no implicit admin actor: every operation requires an explicit `allow` policy.

## Experimental ACP & Isolated WSL2 Smoke Configuration

UAO includes two experimental host adapters that are strictly excluded from `demo/` and tested offline via deterministic Node.js process doubles in `npm test`:

1. **`AcpProvider` (`src/providers/acp/`):** Minimal stdio JSON-RPC Agent Client Protocol v1 adapter (`shell: false`, constrained inherited environment, fail-closed denial of all `session/request_permission` tool callbacks, confirmed direct-child exit).
   - Manual opt-in CLI smoke script: `scripts/smoke-antigravity-acp.mjs` (requires explicit `UAO_AUTHORIZE_LIVE_ACP_SMOKE=1` in an isolated Linux environment such as a dedicated non-privileged WSL2 user).
2. **`AntigravityWslSmokeProvider` (`src/providers/wsl/`):** Restricted Windows-to-WSL2 bridge (`UAO_ENABLE_LIVE_WSL_SMOKE=1` plus per-execution single-use confirmation) limited to a fixed text-only smoke prompt inside isolated WSL2 (`uaosmoke`, Windows drives unmounted, `WSLInterop` disabled).

Current safety restrictions:

- Native Windows live execution of `agy acp` remains unconditionally blocked due to insufficient OS subprocess isolation.
- Tool-enabled live execution remains blocked.
- Never run live smoke tests in CI or without explicit owner authorization and verified zero-additional-cost billing settings.

## Repository Layout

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
├── dashboard/           # Frontend sources, deterministic demo bundler & test suites (including Chromium browser-integrity)
├── demo/                # Generated standalone static Public Web Edition (LF, relative ./ paths)
├── scripts/             # Local Control Center launcher & opt-in Antigravity ACP smoke runner
├── tests/               # Core, browser-edition, ACP, WSL bridge & Control Center tests (node:test)
├── docs/                # Architecture, dashboard spec, ADRs, roadmap, publishing & release documentation
├── tools/dev-runner/    # Internal parked development queue (separate from core product)
└── .github/             # CI, GitHub Pages deployment, Dependabot & community templates
```

## Internal Tools Note

`tools/dev-runner/` is a parked internal development helper separate from the UAO product (`src/`). It is not part of the public runtime API and is governed by the rules in [AGENTS.md](AGENTS.md).
