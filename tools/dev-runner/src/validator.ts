// Independent validation: branch, scope, protected files, docs, secrets, allowlisted checks, and read-only review.

import type {
  AuthorizedCheckId,
  CheckExecutionResult,
  QueueConfig,
  QueueTaskConfig,
  ValidationReport,
} from "./types.js";
import { runProcess } from "./process-runner.js";
import {
  assertSafeBranch,
  isPathInAllowedScope,
  isProtectedPath,
  scanForSecrets,
  snapshotFileHashes,
  truncateSafe,
} from "./security.js";

export interface GitWorkspaceSnapshot {
  readonly branch: string;
  readonly headCommit: string;
  readonly dirtyFiles: readonly string[];
}

export interface IndependentValidatorOptions {
  readonly repoRoot: string;
  readonly checkTimeoutMs?: number;
  readonly customCheckRunner?: (
    check: AuthorizedCheckId,
    repoRoot: string,
    timeoutMs: number,
  ) => Promise<CheckExecutionResult>;
}

const AUTHORIZED_CHECK_COMMANDS: Readonly<
  Record<AuthorizedCheckId, { readonly command: string; readonly args: readonly string[]; readonly label: string }>
> = {
  git_diff_check: {
    command: "git",
    args: ["diff", "--check"],
    label: "git diff --check",
  },
  npm_build: {
    command: "npm",
    args: ["run", "build"],
    label: "npm run build",
  },
  npm_typecheck: {
    command: "npm",
    args: ["run", "typecheck"],
    label: "npm run typecheck",
  },
  npm_test: {
    command: "npm",
    args: ["test"],
    label: "npm test",
  },
};

export async function inspectGitWorkspace(repoRoot: string): Promise<GitWorkspaceSnapshot> {
  const [branchRun, headRun, statusRun] = await Promise.all([
    runProcess({
      command: "git",
      args: ["rev-parse", "--abbrev-ref", "HEAD"],
      cwd: repoRoot,
      timeoutMs: 10_000,
    }),
    runProcess({
      command: "git",
      args: ["rev-parse", "HEAD"],
      cwd: repoRoot,
      timeoutMs: 10_000,
    }),
    runProcess({
      command: "git",
      args: ["status", "--porcelain"],
      cwd: repoRoot,
      timeoutMs: 10_000,
    }),
  ]);

  const branch = branchRun.exitCode === 0 ? branchRun.stdout.trim() : "";
  const headCommit = headRun.exitCode === 0 ? headRun.stdout.trim() : "unknown";
  const dirtyFiles: string[] = [];

  if (statusRun.exitCode === 0) {
    for (const line of statusRun.stdout.split(/\r?\n/)) {
      if (line.length < 4) {
        continue;
      }
      const rawPath = line.slice(3).trim();
      const arrowIdx = rawPath.indexOf(" -> ");
      const pathPart = arrowIdx >= 0 ? rawPath.slice(arrowIdx + 4) : rawPath;
      const cleaned = pathPart.replace(/^"|"$/g, "").replace(/\\/g, "/");
      if (cleaned !== "") {
        dirtyFiles.push(cleaned);
      }
    }
  }

  return {
    branch,
    headCommit,
    dirtyFiles: [...new Set(dirtyFiles)].sort(),
  };
}

export function extractNodeTestPassCount(output: string): number | null {
  const match = output.match(/^[ℹ#]\s+pass\s+(\d+)\s*$/m);
  if (!match?.[1]) {
    return null;
  }
  const value = Number.parseInt(match[1], 10);
  return Number.isFinite(value) ? value : null;
}

async function runAuthorizedCheck(
  check: AuthorizedCheckId,
  repoRoot: string,
  timeoutMs: number,
): Promise<CheckExecutionResult & { readonly rawOutput: string }> {
  const spec = AUTHORIZED_CHECK_COMMANDS[check];
  const run = await runProcess({
    command: spec.command,
    args: spec.args,
    cwd: repoRoot,
    timeoutMs,
  });

  const combined = [run.stdout.trim(), run.stderr.trim()].filter(Boolean).join("\n");
  const passed = run.spawnError === null && !run.timedOut && !run.cancelled && run.exitCode === 0;
  const summary = passed
    ? `${spec.label} passed (${run.durationMs}ms)`
    : truncateSafe(
        run.spawnError ??
          (run.timedOut
            ? `${spec.label} timed out after ${timeoutMs}ms`
            : combined || `${spec.label} exited with code ${String(run.exitCode)}`),
        800,
      );

  return {
    check,
    command: spec.label,
    passed,
    exitCode: run.exitCode,
    durationMs: run.durationMs,
    summary,
    rawOutput: combined,
  };
}

export interface ValidateTaskInput {
  readonly config: QueueConfig;
  readonly task: QueueTaskConfig;
  readonly preExistingDirtyFiles: readonly string[];
  readonly protectedHashesBefore: ReadonlyMap<string, string | null>;
  readonly reviewResult?: { readonly passed: boolean; readonly summary: string } | null;
}

export class IndependentValidator {
  readonly #repoRoot: string;
  readonly #checkTimeoutMs: number;
  readonly #customCheckRunner?: IndependentValidatorOptions["customCheckRunner"];

  constructor(options: IndependentValidatorOptions) {
    this.#repoRoot = options.repoRoot;
    this.#checkTimeoutMs = options.checkTimeoutMs ?? 120_000;
    this.#customCheckRunner = options.customCheckRunner;
  }

  async validate(input: ValidateTaskInput): Promise<ValidationReport> {
    const checkedAt = new Date().toISOString();
    const failureReasons: string[] = [];

    const gitNow = await inspectGitWorkspace(this.#repoRoot);

    // 1. Branch check (never main, must match expectedBranch).
    let branchOk = true;
    try {
      assertSafeBranch(gitNow.branch, input.config.expectedBranch);
    } catch (err) {
      branchOk = false;
      failureReasons.push(err instanceof Error ? err.message : String(err));
    }

    // 2. Scope check on files changed by this task (excluding pre-existing owner dirty files).
    const preExistingSet = new Set(input.preExistingDirtyFiles);
    const taskChangedFiles = gitNow.dirtyFiles.filter((file) => !preExistingSet.has(file));
    const outOfScopeFiles = taskChangedFiles.filter(
      (file) => !isPathInAllowedScope(file, input.task.allowedScope),
    );
    const scopeOk = outOfScopeFiles.length === 0;
    if (!scopeOk) {
      failureReasons.push(`Out-of-scope files modified: ${outOfScopeFiles.join(", ")}`);
    }

    // 3. Protected runner & check configuration integrity check (SHA-256).
    const protectedPaths = [...input.protectedHashesBefore.keys()];
    const protectedHashesAfter = await snapshotFileHashes(this.#repoRoot, protectedPaths);
    const violatedProtectedFiles: string[] = [];
    for (const [relPath, beforeHash] of input.protectedHashesBefore.entries()) {
      const afterHash = protectedHashesAfter.get(relPath) ?? null;
      if (beforeHash !== afterHash) {
        violatedProtectedFiles.push(relPath);
      }
    }
    for (const file of taskChangedFiles) {
      if (isProtectedPath(file) && !violatedProtectedFiles.includes(file)) {
        violatedProtectedFiles.push(file);
      }
    }
    const protectedFilesOk = violatedProtectedFiles.length === 0;
    if (!protectedFilesOk) {
      failureReasons.push(
        `Protected runner or check files were modified: ${violatedProtectedFiles.join(", ")}`,
      );
    }

    // 4. Required Markdown docs updated check.
    const missingRequiredDocs: string[] = [];
    if (input.task.requiredDocs && input.task.requiredDocs.length > 0) {
      const dirtySet = new Set(gitNow.dirtyFiles);
      for (const reqDoc of input.task.requiredDocs) {
        if (!dirtySet.has(reqDoc)) {
          missingRequiredDocs.push(reqDoc);
        }
      }
    }
    const docsOk = missingRequiredDocs.length === 0;
    if (!docsOk) {
      failureReasons.push(`Required Markdown files were not updated: ${missingRequiredDocs.join(", ")}`);
    }

    // 5. Secret scan on current git diff.
    const diffRun = await runProcess({
      command: "git",
      args: ["diff", "--unified=0"],
      cwd: this.#repoRoot,
      timeoutMs: 15_000,
    });
    const addedLines = diffRun.stdout
      .split(/\r?\n/)
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .join("\n");
    const secretFindings = scanForSecrets(addedLines);
    const secretsOk = secretFindings.length === 0;
    if (!secretsOk) {
      failureReasons.push(`Potential secrets detected in diff: ${secretFindings.join("; ")}`);
    }

    // 6. Execute authorized checks (never commands from agent output).
    const checks: CheckExecutionResult[] = [];
    let observedTestCount: number | null = null;
    for (const checkId of input.task.requiredChecks) {
      if (this.#customCheckRunner) {
        const result = await this.#customCheckRunner(checkId, this.#repoRoot, this.#checkTimeoutMs);
        checks.push(result);
        if (checkId === "npm_test") {
          observedTestCount = extractNodeTestPassCount(result.summary);
        }
        if (!result.passed) {
          failureReasons.push(`Check failed (${result.command}): ${result.summary}`);
        }
      } else {
        const result = await runAuthorizedCheck(checkId, this.#repoRoot, this.#checkTimeoutMs);
        checks.push({
          check: result.check,
          command: result.command,
          passed: result.passed,
          exitCode: result.exitCode,
          durationMs: result.durationMs,
          summary: result.summary,
        });
        if (checkId === "npm_test") {
          observedTestCount = extractNodeTestPassCount(result.rawOutput);
        }
        if (!result.passed) {
          failureReasons.push(`Check failed (${result.command}): ${result.summary}`);
        }
      }
    }

    // 7. Existing tests preservation check.
    let existingTestsOk = true;
    if (
      input.task.requiredChecks.includes("npm_test") &&
      observedTestCount !== null &&
      observedTestCount < input.config.minTestCount
    ) {
      existingTestsOk = false;
      failureReasons.push(
        `Passing test count (${observedTestCount}) dropped below required baseline (${input.config.minTestCount}).`,
      );
    }

    // 8. Independent read-only review verdict (when enabled).
    let reviewPassed: boolean | null = null;
    let reviewSummary: string | null = null;
    if (input.reviewResult) {
      reviewPassed = input.reviewResult.passed;
      reviewSummary = input.reviewResult.summary;
      if (!input.reviewResult.passed) {
        failureReasons.push(`Independent review rejected changes: ${input.reviewResult.summary}`);
      }
    }

    const allChecksPassed = checks.every((c) => c.passed);
    const passed =
      branchOk &&
      scopeOk &&
      protectedFilesOk &&
      docsOk &&
      secretsOk &&
      existingTestsOk &&
      allChecksPassed &&
      (reviewPassed === null || reviewPassed);

    return {
      passed,
      checkedAt,
      branchOk,
      actualBranch: gitNow.branch,
      scopeOk,
      outOfScopeFiles,
      protectedFilesOk,
      violatedProtectedFiles,
      docsOk,
      missingRequiredDocs,
      secretsOk,
      secretFindings,
      existingTestsOk,
      observedTestCount,
      checks,
      reviewPassed,
      reviewSummary,
      failureReasons,
    };
  }
}
