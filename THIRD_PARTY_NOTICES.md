# Third-Party Notices and Attribution Audit

Universal Agent Orchestrator (UAO) is licensed under the [Apache License, Version 2.0](LICENSE).

## 1. Runtime Dependencies

UAO declares **zero runtime dependencies** (`dependencies` is absent in `package.json`). The published core (`src/`), Local Control Center (`src/control-center/`), and generated Public Web Edition (`demo/`) do not bundle or redistribute third-party runtime libraries, third-party fonts, or third-party visual assets.

## 2. Development-Only Dependencies (`package-lock.json`)

The following packages are installed strictly at build and type-checking time (`devDependencies`) and are not bundled into UAO runtime outputs (`dist/` or `demo/`):

| Package | Version / Range | Role | License |
| --- | --- | --- | --- |
| `typescript` (including optional platform-native `@typescript/typescript-*` packages) | `^7.0.2` (`7.0.2`) | Compiler and static type checking (`devDependency`) | Apache-2.0 |
| `@types/node` | `^26.6.12` (`26.6.12`) | TypeScript type definitions for Node.js (`devDependency`) | MIT |
| `undici-types` | `~8.9.0` (`8.9.0`) | Transitive type definitions required by `@types/node` (`devDependency`) | MIT |

All 23 entries in `package-lock.json` are marked `"dev": true` (`21` Apache-2.0 packages from TypeScript and `2` MIT packages from `@types/node` / `undici-types`).

## 3. External Protocols, Tools, and Design References

UAO interoperates with or references external protocols, developer tools, and standards without embedding their source code or assets:

- **Agent Client Protocol (ACP):** `src/providers/acp/` implements a clean-room minimal stdio JSON-RPC client interoperable with ACP v1. No third-party ACP SDK is installed or vendored.
- **RFC 2104 / FIPS 180-4 (HMAC-SHA256) & RFC 4122 (UUID v4):** `src/core/platform.browser.ts` implements standard cryptographic primitives over Web Crypto CSPRNG for browser parity with `node:crypto`.
- **Node.js & Web Platform APIs:** UAO relies only on standard Node.js built-ins (`node:*`) and standard browser APIs.
- **GitHub Actions (CI / Pages workflows):** Workflow definitions in `.github/workflows/` reference official GitHub-maintained actions (`actions/checkout`, `actions/setup-node`, `actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`) executed in GitHub Actions runners and not redistributed in this repository.
- **Historical tooling configuration (`opencode.jsonc`):** Retained as a local configuration reference; contains no third-party code or proprietary assets.

Any design inspiration from existing developer tools or multi-agent ecosystems is conceptual only and does not represent embedded third-party code or assets.

## 4. `NOTICE` File Assessment

Under Section 4(d) of the Apache License, Version 2.0, a `NOTICE` file is required to carry upstream attribution notices when redistributing third-party Apache-2.0 works that include one. Because UAO does not redistribute third-party source code, compiled dependencies, or third-party assets, no separate `NOTICE` file is required at `1.0.0`. If future releases vendor or bundle third-party components carrying upstream `NOTICE` obligations, a `NOTICE` file must be added alongside the corresponding dependency update.
