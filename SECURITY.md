# Security Policy

## Security Model & Trust Boundaries

Universal Agent Orchestrator (UAO) separates its deterministic in-memory core from host integrations and from the static Public Web Edition (`demo/`). Security guarantees differ strictly by runtime environment:

### 1. Core Engine (`src/core/` in Node.js)

- **Deterministic, deny-by-default authorization:** `PermissionEngine` evaluates `allow`/`deny` rules synchronously with zero LLM involvement, explicit `deny` precedence over `allow`, and no implicit administrator actor.
- **Trusted `Subject` boundary:** Callers on the trusted host construct and pass `Subject` identities explicitly. The core validates `Subject` structure and never derives identity from task descriptions, task metadata, or provider outputs.
- **Encapsulation & immutability:** Mutable registries, `SharedContextStore`, and `PermissionAuditLog` are private to `TaskEngine`. External callers receive frozen, permission-filtered views. Inputs are validated against prototype-pollution keys (`__proto__`, `constructor`, `prototype`), accessors, symbol keys, cycles, and depth limits (`src/core/immutable.ts`).
- **Audit privacy & bounded storage:** `PermissionAuditLog` stores a bounded FIFO history (default `1,000` entries) and replaces entity, subject, and policy identifiers with per-instance opaque HMAC-SHA256 references using CSPRNG keys. Raw payloads and free text are never recorded.
- **Secret redaction & context protection:** `src/core/sanitization.ts` redacts known secret patterns in task outputs/errors and bounds output/error lengths. `SharedContextStore` rejects known secret patterns and credential-like keys before storage. Pattern-based detection is defense-in-depth and does **not** replace host-level credential isolation or detect arbitrary opaque secrets.

### 2. Local Control Center & Experimental Host Providers (`src/control-center/`, `src/providers/`)

- **Loopback-only binding:** `ControlCenterServer` binds exclusively to `127.0.0.1`, `localhost`, or `::1` and rejects external bind addresses.
- **Request boundary controls:** API routes require host-generated `Authorization: Bearer <token>` and `X-UAO-CSRF` headers (constant-time compared), strict `Host`, `Origin`, and `Sec-Fetch-Site` validation, no permissive CORS headers, strict CSP, bounded request/response sizes (`16 KiB` / `512 KiB`), and an explicit allowlist of static dashboard assets.
- **Subprocess safety:** `AcpProvider` and `AntigravityWslSmokeProvider` spawn processes with `shell: false`, constrained environments, fixed argument lists, explicit host opt-in flags, fail-closed denial of ACP tool/permission callbacks, and confirmed process settlement checks.
- **Known host limits:** Native Windows live execution of `agy acp` remains unconditionally blocked due to insufficient OS subprocess isolation. Tool-enabled live execution remains blocked. Containment in `ControlCenterServer` is local to the running Node.js process (in memory).

### 3. Public Web Edition (`demo/`, Browser Runtime)

- **Application-level policy model — NOT a browser security boundary:** In the Public Web Edition, `PermissionEngine` executes UAO's real policy rules over the browser session, and `PermissionAuditLog` uses Web Crypto CSPRNG + RFC 2104 HMAC-SHA256. However, **client-side enforcement is a functional session model and cannot protect against a user who controls or modifies their own browser**.
- **Static & isolated:** `demo/` contains zero Node.js modules, zero host providers (`AcpProvider`, `AntigravityWslSmokeProvider`, `ControlCenterServer`), zero external network requests, and zero `innerHTML` usage (DOM updates strictly use `createElement` / `createElementNS` and `textContent`).
- **Unencrypted local storage & exports:** Browser persistence (`localStorage` keys `uao.public.workspace` and `uao.public.workspace.layout.v1`) and exported `uao-workspace.json` files are **unencrypted**. Never enter real API keys, tokens, passwords, or confidential material into the Public Web Edition.
- **Browser `Proxy` limitation:** `platformIsProxy` returns `false` in browsers because ECMAScript lacks a native host `isProxy` check (`node:util/types.isProxy` remains active in Node.js).

## Supported Versions

UAO is currently in pre-release (`0.9.4`) preparing for its first public `1.0.0` release. Security fixes are applied to the active development line leading to `1.0.0`.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities in public GitHub issues, pull requests, or discussions.

Once the repository is public on GitHub:

1. Use **GitHub Private Vulnerability Reporting** (*Security → Advisories → Report a vulnerability*) on the repository.
2. Include:
   - Affected component and version/commit (`src/core/`, `src/control-center/`, `src/providers/`, or `dashboard/`/`demo/`).
   - Clear reproduction steps or minimal proof of concept.
   - Expected vs. observed behavior and practical impact (keeping the Web Edition vs. host trust boundary in mind).
3. Avoid testing against third-party services, running destructive commands, or including real credentials in reports.

Maintainers will acknowledge reports on a best-effort basis, evaluate severity and exploitability, and coordinate remediation and disclosure once a fix is verified.
