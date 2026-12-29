## Summary

<!-- Briefly describe what changed and why. -->

Related issue: #

## Scope and Invariants

- [ ] Preserves zero runtime dependencies in `package.json` (or includes an approved ADR)
- [ ] Preserves `PermissionEngine` deny-by-default authorization and trusted `Subject` boundaries (no implicit admin or bypass paths)
- [ ] Preserves honest metrics (no fabricated token counts, costs, quotas, or savings)
- [ ] Keeps `demo/` strictly isolated from Node.js APIs, host providers, external network requests, and `innerHTML`
- [ ] Contains no real secrets, credentials, or personal data
- [ ] Updates relevant documentation and/or `docs/DECISIONS.md` if architectural or security behavior changed

## Verification Performed

Report exact commands executed and observed outcomes:

- [ ] `npm run build`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `git diff --check`
- [ ] If `src/core/`, `src/browser/`, `dashboard/`, or `demo/` changed: `node dashboard/scripts/build-demo.mjs`, `node --test dashboard/tests/dashboard.test.js`, and Chromium `dashboard/tests/browser-integrity.mjs`

```text
<!-- Paste concise real command results here -->
```
