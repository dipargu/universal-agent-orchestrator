# Contributing to Universal Agent Orchestrator (UAO)

Thank you for considering a contribution to **Universal Agent Orchestrator (UAO)**. UAO prioritizes **engineering quality per token consumed**, deterministic permissions, zero runtime dependencies, and honest reporting of capabilities and metrics.

Before submitting changes, review [AGENTS.md](AGENTS.md) for canonical repository conventions and [DEVELOPMENT.md](DEVELOPMENT.md) for local setup and test commands.

## Reporting Bugs

- **Do not report security vulnerabilities in public issues.** Follow [SECURITY.md](SECURITY.md) instead.
- Use the **Bug Report** issue form and include:
  - Affected UAO edition or component (`demo/`, `src/core/`, `src/control-center/`, `src/providers/`, or build/docs).
  - Operating system and relevant Node.js or browser version.
  - Minimal reproduction steps, expected behavior, and observed behavior.
- Never paste API keys, tokens, credentials, or private user data into issues.

## Proposing Improvements

- Use the **Feature Request** issue form.
- Describe the concrete engineering problem you are solving and how it aligns with UAO's philosophy (quality per token, deterministic control, minimal dependencies, honest boundaries).
- State whether the proposal fits best as an optional provider adapter or extension rather than expanding the core engine.
- Check [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/BACKLOG.md](docs/BACKLOG.md) before opening duplicate proposals.

## Contributing Provider Adapters

UAO keeps the core vendor-agnostic: every provider implements the `Provider` contract (`src/contracts/provider.ts`). Use the **Provider Adapter Proposal** issue form before implementing a new adapter and document:

- **Protocol:** Transport and wire protocol (e.g. ACP stdio JSON-RPC, official CLI protocol, or official HTTP API).
- **Capabilities:** What the adapter actually supports (text output, cooperative cancellation via `AbortSignal`, real token usage reporting, tool restrictions).
- **Isolation and security:** Subprocess containment (`shell: false`, constrained environment, fail-closed permission callbacks, confirmed child-process exit, OS-specific isolation limits).
- **Credentials:** How credentials stay strictly on the host side without hardcoded secrets, session cookies, or bypassing provider rules.
- **Offline testing:** How the adapter is verified deterministically offline using a local process double or mock transport with zero network calls or paid inference.

Host adapters (`src/providers/`) must never be imported into `src/core/`, `src/browser/`, or the generated Public Web Edition (`demo/`).

## Security and Architecture Requirements

All pull requests must preserve these invariants:

1. **Zero runtime dependencies:** Do not add packages to `dependencies` in `package.json` without explicit maintainer approval and an ADR in `docs/DECISIONS.md`.
2. **Strict TypeScript ESM:** Respect `strict` mode, `verbatimModuleSyntax`, `exactOptionalPropertyTypes`, and explicit `.js` extensions on relative imports. Avoid `any`.
3. **Deterministic security loop:** Every mutating and read operation in `TaskEngine` passes through synchronous `PermissionEngine` evaluation (**deny-by-default**, `deny` precedence over `allow`, no implicit admin actor).
4. **Trusted `Subject` boundaries:** `Subject` identities always come from a trusted host boundary, never from task text, task metadata, or provider outputs.
5. **Honest telemetry and efficiency:** Never fabricate token counts, financial costs, quotas, human activity time, or token savings. Keep unmeasured values explicitly `unknown`.
6. **Public Web Edition isolation:** `demo/` must remain static, deterministic, zero-network, free of `innerHTML`, and free of Node.js or host-provider imports.
7. **Deterministic line endings:** Keep LF line endings in `dashboard/` and `demo/` (`.gitattributes`).

## Repository Conventions (`AGENTS.md`)

- **Language:** Write code, identifiers, comments, and commit messages in clear, concise English. Existing architecture and roadmap documentation under `docs/` is maintained in Spanish; bilingual user-facing entry points (`README.md` / `README_ES.md`) should remain aligned.
- **Commits:** Use concrete, descriptive Conventional Commit prefixes where helpful (e.g. `fix(core): ...`, `feat(ui): ...`, `docs: ...`).
- **Scope:** Keep pull requests focused, small, and reviewable. Do not modify `opencode.jsonc` or unrelated files.
- **ADRs:** Document architectural, security, permission, or runtime-boundary decisions in `docs/DECISIONS.md`.

## Required Verification Commands

Run and report the real results of all applicable checks before opening a pull request:

```bash
npm run build
npm run typecheck
npm test
git diff --check
```

If your change touches `dashboard/`, `src/browser/`, `src/core/`, or `demo/`, also run:

```bash
node dashboard/scripts/build-demo.mjs
node --test dashboard/tests/dashboard.test.js
node dashboard/tests/browser-integrity.mjs <path-to-chrome-or-chromium>
```

Verify that regenerating `demo/` twice produces deterministic output (`git diff --exit-code -- demo/ dashboard/src/uao-browser-core.js` when no intentional demo change is expected). Never weaken existing tests to make a check pass.

## License

By submitting a contribution to UAO, you agree that your contribution will be licensed under the [Apache License, Version 2.0](LICENSE) in accordance with Section 5 of that license.
