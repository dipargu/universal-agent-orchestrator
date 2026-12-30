<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/uao-logo.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/uao-logo-on-light.svg" />
    <img src="docs/assets/uao-logo-on-light.svg" alt="Universal Agent Orchestrator (UAO) logo" width="52" height="52" align="absmiddle" />
  </picture>
  &nbsp;Universal Agent Orchestrator (UAO)
</h1>

<p>
  <!-- Post-publication badges (uncomment once repository is public, GitHub Pages is verified, and CI has run on main):
  <a href="https://dipargu.github.io/universal-agent-orchestrator/"><img src="https://img.shields.io/badge/demo-Web%20Edition-2563eb?style=flat&labelColor=1e293b" alt="Live Demo" /></a>
  <a href="https://github.com/dipargu/universal-agent-orchestrator/actions/workflows/ci.yml"><img src="https://github.com/dipargu/universal-agent-orchestrator/actions/workflows/ci.yml/badge.svg" alt="CI Tests" /></a>
  -->
  <a href="https://www.typescriptlang.org/docs/"><img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat&labelColor=1e293b" alt="TypeScript" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.0.0-0f766e?style=flat&labelColor=1e293b" alt="Node.js >= 22.0.0" /></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/runtime%20deps-0-0f766e?style=flat&labelColor=1e293b" alt="Runtime Dependencies: 0" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-475569?style=flat&labelColor=1e293b" alt="License: Apache-2.0" /></a>
</p>

<p><strong>Orchestrate AI agents with shared context, explicit permissions, and deterministic control.</strong></p>

<p>
  <a href="#quick-start">Web Demo &amp; Quick Start</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="./DEVELOPMENT.md">Development</a> ·
  <a href="./SECURITY.md">Security</a> ·
  <strong>English</strong> | <a href="./README_ES.md">Español</a>
</p>

</div>

<p align="center">
  <a href="docs/assets/uao-workspace-preview.png">
    <img src="docs/assets/uao-workspace-preview.png" alt="UAO Public Web Edition graph workspace with directed connections, dockable panels, and inspector" width="900" />
  </a>
  <br />
  <sub><em>Public Web Edition (<code>demo/</code>) running UAO's in-browser core with directed agent connections, dockable panels, and inspector. Click to view full resolution.</em></sub>
</p>

## What is UAO?

**Universal Agent Orchestrator (UAO)** is a provider-agnostic orchestration core written in strict TypeScript with **zero runtime dependencies**. It focuses on **maximizing engineering quality per token consumed** rather than launching uncontrolled parallel agent swarms.

UAO runs the same in-memory engine in two strictly separated environments:

- **Public Web Edition (`demo/`):** Static browser bundle running UAO's real core (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`, `TelemetryLog`, and HMAC-SHA256 `PermissionAuditLog`) over a deterministic offline simulator (`BrowserSimulatedProvider`) — zero backend, zero external network requests, and zero API keys.
- **Local Control Center (`src/control-center/`):** Single-user loopback-only Node.js server (`127.0.0.1` / `::1`) with host-generated Bearer + CSRF browser-boundary controls (no isolation from other local processes on the same host), backed by `MockProvider` with real execution disabled by default and strictly opt-in experimental host adapters.

> **Honest boundaries:** Orchestration state, deny-by-default permissions, HMAC-SHA256 audit references, versioned shared context, staleness tracking, and browser/process duration clocks are real. Default task inference (`BrowserSimulatedProvider` / `MockProvider`) is deterministically simulated offline, and unmeasured tokens, financial cost, provider quotas, and real-world savings remain explicitly `Unknown`. In the browser, client-side `PermissionEngine` rules are an application-level session model, not a host security boundary. The Local Control Center assumes a trusted single-user local machine (no isolation from other local processes) and keeps real execution disabled by default (see [SECURITY.md](SECURITY.md)).

## Main Capabilities

- **Deterministic task lifecycle (`TaskEngine`):** Explicit state machine (`pending → queued → running → succeeded | failed | cancelled`), single-flight concurrency, configurable timeouts, cooperative cancellation (`AbortSignal`), and safe draining/recovery.
- **No-LLM permission boundary (`PermissionEngine` + `PermissionAuditLog`):** Synchronous deny-by-default authorization with explicit `deny` precedence, trusted host `Subject` validation, directed inter-agent routes, and bounded FIFO audit logs using per-instance opaque HMAC-SHA256 references.
- **Versioned shared context (`SharedContextStore`):** Scoped context entries (`v1 → v2`), optimistic concurrency (`expectedVersion`), explicit invalidation, known secret-pattern rejection, and automatic `Outdated context` (`stale`) detection on linked tasks.
- **Advisory redundancy detection (`EfficiencyEngine`):** Flags equivalent read-only tasks (`pure_query`) matching valid context references as **Reuse recommended** (`applied: 0`) without auto-skipping work or fabricating token/cost savings.
- **Interactive web workspace & experimental host adapters:** Extensible graph canvas (`L → R` / `T → B`), dockable panels, 5-stage **Interactive value demo**, local workspace export/import (`uao-workspace` v1), plus strictly host-side experimental `AcpProvider` and isolated WSL2 smoke bridge (excluded from `demo/`).

## Quick Start

Requires **Node.js `>= 22.0.0`** and **npm `>= 10.0.0`**.

```bash
git clone https://github.com/dipargu/universal-agent-orchestrator.git
cd universal-agent-orchestrator
npm ci
npm run build
npm test
npm run control-center
```

- **Zero-install Public Web Edition:** Open `demo/index.html` directly in any modern browser (`file://`) or serve `demo/` locally over loopback HTTP. Planned GitHub Pages URL (activates once published by the owner): `https://dipargu.github.io/universal-agent-orchestrator/`.
- **Advanced setup:** See [DEVELOPMENT.md](DEVELOPMENT.md) for deterministic `demo/` regeneration, Chromium browser-integrity testing, programmatic TypeScript usage, and experimental ACP / WSL2 smoke setup.

## Documentation

| Document | Purpose |
| --- | --- |
| [README_ES.md](README_ES.md) | Documentación principal en español |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Build workflows, `demo/` bundling, Chromium testing, programmatic API, and ACP/WSL2 setup |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Bug reports, feature proposals, provider adapters, and required verification |
| [SECURITY.md](SECURITY.md) | Trust boundaries, Web vs. host security limits, and private vulnerability reporting |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Community participation guidelines |
| [CHANGELOG.md](CHANGELOG.md) | Version history |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Dependency and third-party license audit |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Core contracts, invariants, and `uao-workspace` v1 specification |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture Decision Records (`ADR-001` – `ADR-050`) |
| [docs/PUBLISHING.md](docs/PUBLISHING.md) | GitHub Pages activation, repository checklist, and privacy-remediation plan |

## License

Licensed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for ownership attribution and the dependency audit.
