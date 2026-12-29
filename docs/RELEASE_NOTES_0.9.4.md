# UAO 0.9.4 — Pre-Release Readiness Notes

**Date:** 2026-12-29
**Branch:** `feature/release-readiness-0.9.4`
**Status:** Release-readiness candidate ahead of UAO `1.0.0` (no public release, tag, or Pages deployment executed yet)

## Highlights

1. **Evidence-Based Security Audit & Targeted Fixes**
   - Audited `PermissionEngine`, `TaskEngine`, `SharedContextStore`, `EfficiencyEngine`, `PermissionAuditLog`, `BrowserWorkspaceEngine`, `workspace-file.js`, `workspace-storage.js`, `dock-layout-model.js`, `AcpProvider`, `AntigravityWslSmokeProvider`, and `ControlCenterServer`.
   - Fixed IPv6 loopback (`::1`) request URL parsing in `ControlCenterServer` (`src/control-center/local-server.ts`).
   - Added missing `/src/graph-layout.js` to `STATIC_ASSET_ALLOWLIST` in `ControlCenterServer` so the Local Control Center UI loads cleanly in browsers.
   - Added defense-in-depth hardening for prototype-sensitive keys in `BrowserWorkspaceEngine` (`prototype` reserved; optional description checked for known secrets) and `decodeDockLayout` (strict rejection of unexpected zone and panel-preference keys).
2. **Repository Privacy, Git History & Dependency License Audit**
   - Confirmed zero real credentials, API keys, private keys, or machine-specific user paths in tracked files or Git history (all secret-pattern matches in `tests/` are synthetic redaction fixtures).
   - Identified Git commit author/committer email metadata and tracked draft comments in `README.md` (draft comments removed; Git history email choice documented for the owner without rewriting history).
   - Verified zero runtime dependencies and compatible devDependencies (`typescript` Apache-2.0, `@types/node` MIT); prepared an Apache-2.0 vs. MIT assessment for owner sign-off (`ADR-007`).
3. **Definitive Bilingual Documentation & Real Visual Assets**
   - Completed accessible, accurate [`README.md`](../README.md) (English) and [`README_ES.md`](../README_ES.md) (Spanish) with reciprocal links and zero fabricated metrics.
   - Created [`SECURITY.md`](../SECURITY.md), [`CHANGELOG.md`](../CHANGELOG.md), and [`docs/PUBLISHING.md`](PUBLISHING.md).
   - Added custom SVG banner (`docs/assets/uao-banner.svg`) and 3 real Chrome screenshots of the live Public Web Edition (`screenshot-workspace-graph.png`, `screenshot-value-demo.png`, `screenshot-permissions-efficiency.png`).
4. **Public Web Edition & GitHub Pages Readiness**
   - Re-verified deterministic `demo/` generation (`build-demo.mjs`), relative `./` paths under `/universal-agent-orchestrator/`, zero external network requests, zero Node-only/host imports, desktop and mobile usability, and browser integrity suite `A–AP`.

## Remaining Owner Decisions & Actions Before UAO 1.0.0

- Confirm and apply the open-source license (`LICENSE` file + `package.json` `"license"` and `"private"` / `"version": "1.0.0"`), closing `ADR-007`.
- Decide whether the existing personal email addresses in Git commit metadata are acceptable for a public repository (and switch future local commits to a GitHub noreply email if preferred).
- Complete any desired final human usability check on the Public Web Edition.
- Authorize commit, merge to `main`, push, repository visibility change, and GitHub Pages activation for `/universal-agent-orchestrator/`.
