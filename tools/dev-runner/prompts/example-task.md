# Example Task Specification

This is an example Markdown specification for the UAO Development Queue Runner.

## Objective

Demonstrate how an authorized task specification is referenced from a queue configuration file.

## Acceptance Criteria

- Stay strictly within `allowedScope`.
- Preserve all 129 existing core tests.
- Do not modify `tools/dev-runner/` or `package.json`.
- Pass `git diff --check`, `npm run build`, `npm run typecheck`, and `npm test`.
