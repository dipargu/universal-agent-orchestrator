# Security Policy

## Security Model and Trust Boundaries

Universal Agent Orchestrator (UAO) separates its deterministic in-memory core from host integrations and from the static Public Web Edition (`demo/`). Security guarantees differ strictly by runtime environment:

### 1. Core Engine (`src/core/` in Node.js)

- **Deterministic, deny-by-default authorization:** `PermissionEngine` evaluates `allow`/`deny` rules synchronously with zero LLM involvement, explicit `deny` precedence over `allow`, and no implicit administrator actor.
- **Trusted `Subject` boundary:** Callers on the trusted host construct and pass `Subject` identities explicitly. The core validates `Subject` structure and never derives identity from task descriptions, task metadata, or provider outputs.
- **Encapsulation and immutability:** Mutable registries, `SharedContextStore`, and `PermissionAuditLog` are private to `TaskEngine`. External callers receive frozen, permission-filtered views. Inputs are validated against prototype-pollution keys (`__proto__`, `constructor`, `prototype`), accessors, symbol keys, cycles, and depth limits (`src/core/immutable.ts`).
- **Audit privacy and bounded storage:** `PermissionAuditLog` stores a bounded FIFO history (default `1,000` entries) and replaces entity, subject, and policy identifiers with per-instance opaque HMAC-SHA256 references using CSPRNG keys. Raw payloads and free text are never recorded.
- **Secret redaction and context protection:** `src/core/sanitization.ts` redacts known secret patterns in task outputs/errors and bounds output/error lengths. `SharedContextStore` rejects known secret patterns and credential-like keys before storage. Pattern-based detection is defense-in-depth and does **not** replace host-level credential isolation or detect arbitrary opaque secrets.

### 2. Local Control Center (`src/control-center/`, Node.js Host)

- **Single-user local trust model (no isolation from other local processes):** `ControlCenterServer` is designed strictly for a **single-user local workstation**, not a shared multi-user host. `GET /` and `GET /index.html` serve the dashboard shell without API authentication (subject to `Host`, `Origin`, and `Sec-Fetch-Site` validation) and embed the per-instance `authToken` and `csrfToken` inside `#uao-local-config` so the local browser session can call `/api/*`. Consequently, these controls protect against untrusted websites and cross-origin browser attacks (CSRF, DNS rebinding), **not** against other local processes on the same machine that can reach loopback HTTP.
- **Loopback-only binding:** `ControlCenterServer` binds exclusively to `127.0.0.1`, `localhost`, or `::1` and rejects external bind addresses.
- **Real execution disabled by default:** By default, `ControlCenterServer` runs only `MockProvider` (offline simulation). Live execution (`liveSmokeEnabled` / `liveSmokeBridgeEnabled`, or `UAO_ENABLE_LIVE_WSL_SMOKE=1` in `scripts/start-control-center.mjs`) is **disabled by default**, requires explicit host opt-in plus verified isolated WSL2 prerequisites and single-use per-execution confirmation (`RUN_UAO_ACP_SMOKE`), and native Windows live execution remains unconditionally blocked.
- **Request boundary controls:** API routes require host-generated `Authorization: Bearer <token>` and `X-UAO-CSRF` headers (constant-time compared), strict `Host`, `Origin`, and `Sec-Fetch-Site` validation, no permissive CORS headers, strict CSP, bounded request/response sizes (`16 KiB` / `512 KiB`), and an explicit allowlist of static dashboard assets.
- **Backend-owned policy authority:** Client requests cannot supply a `Subject` (`400` rejected) and UI policy editing is disabled in local mode.
- **Process-local containment:** Single-flight execution and live-settlement containment in `ControlCenterServer` are local to the running Node.js process in memory and do not provide cross-process locking.

### 3. Experimental Host Providers (`src/providers/`, Host OS Boundary)

- **Subprocess safety:** `AcpProvider` and `AntigravityWslSmokeProvider` spawn processes with `shell: false`, constrained environments, fixed argument lists, explicit host opt-in flags, fail-closed denial of ACP tool/permission callbacks, and confirmed process settlement checks.
- **Known OS isolation limits:** Native Windows live execution of `agy acp` remains unconditionally blocked due to insufficient OS subprocess isolation. Tool-enabled live execution remains blocked. WSL2 preflight checks verify isolation prerequisites (`uaosmoke`, unmounted Windows drives, `WSLInterop` disabled) but do not constitute a full OS sandbox for arbitrary tool-using subprocesses.

### 4. Public Web Edition (`demo/`, Browser Runtime)

- **Application-level policy model — NOT a host security boundary:** In the Public Web Edition, `PermissionEngine` executes UAO's real policy rules over the browser session, and `PermissionAuditLog` uses Web Crypto CSPRNG + RFC 2104 HMAC-SHA256. However, **client-side enforcement in the browser is an application-level session model and is NOT a host security boundary** — a user who controls or inspects their own browser can modify client-side code or state.
- **Static and isolated:** `demo/` contains zero Node.js modules, zero host providers (`AcpProvider`, `AntigravityWslSmokeProvider`, `ControlCenterServer`), zero external network requests, and zero `innerHTML` usage (DOM updates strictly use `createElement` / `createElementNS` and `textContent`).
- **Unencrypted local storage and exports:** Browser persistence (`localStorage` keys `uao.public.workspace` and `uao.public.workspace.layout.v1`) and exported `uao-workspace.json` files are **unencrypted** and retain all shared-context text versions. Never enter real API keys, tokens, passwords, or confidential material into the Public Web Edition.
- **Browser `Proxy` limitation:** `platformIsProxy` returns `false` in browsers because ECMAScript lacks a native host `isProxy` check (`node:util/types.isProxy` remains active in Node.js).

## Supported Versions

Security fixes target the latest stable release line:

| Version | Supported |
| --- | --- |
| `1.0.x` (once published) | Yes |
| `0.9.x` (pre-release) | Superseded by `1.0.0` upon release |
| `< 0.9.0` | No |

## Reporting a Vulnerability

**Do not disclose security vulnerabilities in public GitHub issues, pull requests, or discussions.**

### Private Reporting Process

Once the repository is public and the owner has enabled **GitHub Private Vulnerability Reporting** in repository settings (**Settings → Code security → Private vulnerability reporting**):

1. Open a private report via GitHub Security Advisories:
   `https://github.com/dipargu/universal-agent-orchestrator/security/advisories/new`
   (also reachable from the **Security** tab → **Advisories** → **Report a vulnerability**, or via the issue selector's security link).
2. Note: Private Vulnerability Reporting is a repository setting that must be explicitly enabled and verified by the repository owner at publication time; it is not active until enabled on GitHub.

### What to Include

- Affected component and version/commit (`src/core/`, `src/control-center/`, `src/providers/`, or `dashboard/`/`demo/`).
- Minimal, reproducible steps or proof of concept.
- Expected vs. observed behavior and practical security impact (taking into account the distinction between the Web Edition's application-level model and actual Node/host boundaries).

### Safe Reproduction Guidelines

- Reproduce issues locally using `MockProvider`, `BrowserSimulatedProvider`, or synthetic placeholder strings (for example, fake test fixtures).
- **Never** include real API keys, personal credentials, access tokens, private keys, or live third-party account data in a report.
- **Never** run destructive tests against third-party services or external hosts.

### Response and Disclosure Expectations

UAO is maintained on a **best-effort basis** as an open-source project without a formal SLA. Maintainers aim to acknowledge private reports promptly, evaluate severity and exploitability, work on a verified fix, and coordinate public disclosure once a remediation is ready. Reporters may optionally be credited in the security advisory or release notes, or remain anonymous if preferred.

## Recommended Repository Security Controls (Owner Checklist)

When publishing the repository on GitHub, the repository owner should enable and verify:

1. **Private Vulnerability Reporting** (**Settings → Code security → Private vulnerability reporting**) so the issue-selector security link (`security/advisories/new`) works cleanly.
2. **Secret Scanning** and **Push Protection** (**Settings → Code security → Secret protection / Secret scanning & Push protection**) to detect and block common leaked credential patterns before commits reach the remote.
   - **Important limitation:** Secret Scanning and Push Protection are valuable defense-in-depth controls, **not** a guarantee that every possible credential, custom token format, or sensitive value will be detected. Never rely on automated scanners as a substitute for keeping secrets out of the repository and Git history.
3. **Branch protection on `main`** requiring passing CI checks before merge and restricting force-pushes.
