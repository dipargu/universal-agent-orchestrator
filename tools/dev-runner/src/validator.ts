// Independent validation: git integrity, content baselines, protected trees, docs, secrets, checks, and review verdicts.

import { lstat, readFile, readlink } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import {
  MANDATORY_UAO_CHECKS,
  type AuthorizedCheckId,
  type CheckExecutionResult,
  type QueueConfig,
  type QueueTaskConfig,
  type ValidationReport,
  type WorkspaceBaselineSnapshot,
  type WorkspaceFileEntry,
} from "./types.js";
import { requireTermination, runProcess, UnconfirmedTerminationError, type ProcessRunOptions } from "./process-runner.js";
import {
  assertSafeBranch,
  diffProtectedSnapshots,
  isPathInAllowedScope,
  isProtectedPath,
  scanForSecrets,
  sha256Hex,
  snapshotProtectedTree,
  truncateSafe,
} from "./security.js";

export interface GitWorkspaceSnapshot {
  readonly branch: string;
  readonly headCommit: string;
  readonly dirtyFiles: readonly string[];
  readonly baseline: WorkspaceBaselineSnapshot;
}

export interface WorkspaceDiff {
  readonly changedFiles: readonly string[];
  readonly addedFiles: readonly string[];
  readonly modifiedFiles: readonly string[];
  readonly removedFiles: readonly string[];
}

export interface ReviewVerdictParseResult {
  readonly valid: boolean;
  readonly approved: boolean;
  readonly reason: string;
}

export interface IndependentValidatorOptions {
  readonly repoRoot: string;
  readonly checkTimeoutMs?: number;
  readonly customCheckRunner?: (
    check: AuthorizedCheckId,
    repoRoot: string,
    timeoutMs: number,
    signal?: AbortSignal,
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

async function runChecked(options: ProcessRunOptions) {
  const result = await runProcess(options);
  requireTermination(result.terminationConfirmed, options.command);
  options.signal?.throwIfAborted();
  if (result.stdoutTruncated || result.stderrTruncated) {
    throw new Error(`Truncated output from ${options.command}.`);
  }
  return result;
}

const MAX_UNTRACKED_SECRET_SCAN_BYTES = 256 * 1024;

function gitPath(path: string): string {
  if (path.includes("\\") || path.includes("\ufffd")) throw new Error("Ambiguous Git path.");
  return path;
}

function parsePorcelainZ(stdout: string): Map<string, string> {
  const result = new Map<string, string>();
  const tokens = stdout.split("\0");
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token || token.length < 4) {
      continue;
    }
    const xy = token.slice(0, 2);
    const primaryPath = gitPath(token.slice(3));
    if (primaryPath !== "") {
      result.set(primaryPath, xy);
    }
    // For renames or copies, git porcelain -z emits the original path as the next NUL token.
    if (xy[0] === "R" || xy[0] === "C" || xy[1] === "R" || xy[1] === "C") {
      const origPath = gitPath(tokens[i + 1] ?? "");
      if (origPath && origPath !== "") {
        result.set(origPath, `${xy}:orig`);
      }
      i += 1;
    }
  }
  return result;
}

function parseLsFilesStageZ(stdout: string) {
  const entries = new Map<string, { mode: string; oid: string }>();
  for (const entry of stdout.split("\0")) {
    if (!entry) continue;
    const match = /^([A-Z]) (\d{6}) ([a-f0-9]+) 0\t(.+)$/s.exec(entry);
    if (!match || match[1] !== "H") {
      throw new Error("Unsupported Git index entry or hidden working tree changes.");
    }
    entries.set(gitPath(match[4]!), { mode: match[2]!, oid: match[3]! });
  }
  return entries;
}

async function inspectWorkspaceFile(
  repoRoot: string,
  relPath: string,
  statusXY: string,
  indexMode: string | null,
  indexOid: string | null,
): Promise<WorkspaceFileEntry> {
  const fullPath = resolve(repoRoot, relPath);
  try {
    const info = await lstat(fullPath);
    if (info.isSymbolicLink()) {
      const target = await readlink(fullPath);
      return {
        path: relPath,
        statusXY,
        exists: true,
        kind: "symlink",
        worktreeHash: sha256Hex(`symlink:${target}`),
        indexMode,
        indexOid,
        linkTarget: target,
      };
    }
    if (info.isFile()) {
      const content = await readFile(fullPath);
      return {
        path: relPath,
        statusXY,
        exists: true,
        kind: "file",
        worktreeHash: `${info.mode}:${sha256Hex(content)}`,
        indexMode,
        indexOid,
        linkTarget: null,
      };
    }
    if (info.isDirectory()) {
      return {
        path: relPath,
        statusXY,
        exists: true,
        kind: "directory",
        worktreeHash: null,
        indexMode,
        indexOid,
        linkTarget: null,
      };
    }
    return {
      path: relPath,
      statusXY,
      exists: true,
      kind: "other",
      worktreeHash: `mode:${info.mode}`,
      indexMode,
      indexOid,
      linkTarget: null,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return {
        path: relPath,
        statusXY,
        exists: false,
        kind: "missing",
        worktreeHash: null,
        indexMode,
        indexOid,
        linkTarget: null,
      };
    }
    throw err;
  }
}

export async function inspectGitWorkspace(
  repoRoot: string,
  signal?: AbortSignal,
): Promise<GitWorkspaceSnapshot> {
  const common = { cwd: repoRoot, timeoutMs: 10_000, ...(signal ? { signal } : {}) };
  const git = async (...args: string[]) => {
    const res = await runChecked({ ...common, command: "git", args });
    if (res.spawnError !== null || res.timedOut || res.exitCode !== 0 || res.cancelled) {
      const detail = res.spawnError ?? (res.stderr.trim() || `exit code ${String(res.exitCode)}`);
      throw new Error(`Git inspection failed for "${args.join(" ")}": ${truncateSafe(detail, 400)}`);
    }
    return res;
  };
  const branchRun = await git("rev-parse", "--abbrev-ref", "HEAD");
  const headRun = await git("rev-parse", "HEAD");
  const statusRun = await git("status", "--porcelain=v1", "-z", "--untracked-files=all");
  const stageRun = await git("ls-files", "-v", "--stage", "-z");

  const branch = branchRun.stdout.trim();
  const headCommit = headRun.stdout.trim();
  const statusMap = parsePorcelainZ(statusRun.stdout);
  const indexOidMap = parseLsFilesStageZ(stageRun.stdout);

  // Include clean tracked paths so an index-only or mode change cannot disappear.
  const sortedPaths = [...new Set([...statusMap.keys(), ...indexOidMap.keys()])].sort();
  const files: Record<string, WorkspaceFileEntry> = Object.create(null);
  for (const relPath of sortedPaths) {
    signal?.throwIfAborted();
    files[relPath] = await inspectWorkspaceFile(
      repoRoot,
      relPath,
      statusMap.get(relPath) ?? "  ",
      indexOidMap.get(relPath)?.mode ?? null,
      indexOidMap.get(relPath)?.oid ?? null,
    );
  }

  return {
    branch,
    headCommit,
    dirtyFiles: [...statusMap.keys()].sort(),
    baseline: {
      branch,
      headCommit,
      files,
    },
  };
}

function entriesEqual(a: WorkspaceFileEntry, b: WorkspaceFileEntry): boolean {
  return (
    a.path === b.path &&
    a.statusXY === b.statusXY &&
    a.exists === b.exists &&
    a.kind === b.kind &&
    a.worktreeHash === b.worktreeHash &&
    a.indexMode === b.indexMode &&
    a.indexOid === b.indexOid &&
    a.linkTarget === b.linkTarget
  );
}

export function diffWorkspaceSnapshots(
  baseline: WorkspaceBaselineSnapshot,
  current: WorkspaceBaselineSnapshot,
): WorkspaceDiff {
  const addedFiles: string[] = [];
  const modifiedFiles: string[] = [];
  const removedFiles: string[] = [];

  const allPaths = new Set([...Object.keys(baseline.files), ...Object.keys(current.files)]);
  for (const path of [...allPaths].sort()) {
    const before = baseline.files[path];
    const after = current.files[path];
    if (!before && after) {
      addedFiles.push(path);
    } else if (before && !after) {
      removedFiles.push(path);
    } else if (before && after && !entriesEqual(before, after)) {
      modifiedFiles.push(path);
    }
  }

  return {
    changedFiles: [...addedFiles, ...modifiedFiles, ...removedFiles].sort(),
    addedFiles,
    modifiedFiles,
    removedFiles,
  };
}

export function parseReviewVerdict(outputText: string): ReviewVerdictParseResult {
  const lines = outputText.split(/\r?\n/);

  if (!outputText.trim()) {
    return {
      valid: false,
      approved: false,
      reason: "Reviewer returned an empty response without a verdict.",
    };
  }

  const firstLineMatch = lines[0]!.match(/^VERDICT: (APPROVE|REJECT)$/);
  if (!firstLineMatch?.[1]) {
    return {
      valid: false,
      approved: false,
      reason: 'Reviewer response must begin with an exact "VERDICT: APPROVE" or "VERDICT: REJECT" line.',
    };
  }

  const allVerdicts = outputText.match(/\bVERDICT\s*:/gi) ?? [];

  if (allVerdicts.length !== 1) {
    return {
      valid: false,
      approved: false,
      reason: `Reviewer emitted multiple or contradictory verdicts (${allVerdicts.length} found).`,
    };
  }

  const verdict = firstLineMatch[1].toUpperCase();
  return {
    valid: true,
    approved: verdict === "APPROVE",
    reason: verdict === "APPROVE" ? "VERDICT: APPROVE" : "VERDICT: REJECT",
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
  signal?: AbortSignal,
): Promise<CheckExecutionResult & { readonly rawOutput: string; readonly cancelled: boolean }> {
  const spec = AUTHORIZED_CHECK_COMMANDS[check];

  if (check === "git_diff_check") {
    const common = { command: "git", cwd: repoRoot, timeoutMs, ...(signal ? { signal } : {}) };
    const unstagedRun = await runChecked({ ...common, args: ["diff", "--check"] });
    const stagedRun = await runChecked({ ...common, args: ["diff", "--cached", "--check"] });

    const cancelled = unstagedRun.cancelled || stagedRun.cancelled;
    const combined = [
      unstagedRun.stdout.trim(),
      unstagedRun.stderr.trim(),
      stagedRun.stdout.trim(),
      stagedRun.stderr.trim(),
    ]
      .filter(Boolean)
      .join("\n");
    const passed =
      !cancelled &&
      unstagedRun.spawnError === null &&
      stagedRun.spawnError === null &&
      !unstagedRun.timedOut &&
      !stagedRun.timedOut &&
      unstagedRun.exitCode === 0 &&
      stagedRun.exitCode === 0;
    const durationMs = unstagedRun.durationMs + stagedRun.durationMs;
    const exitCode = unstagedRun.exitCode !== 0 ? unstagedRun.exitCode : stagedRun.exitCode;
    const summary = passed
      ? "git diff --check (unstaged + staged) passed"
      : truncateSafe(
          unstagedRun.spawnError ??
            stagedRun.spawnError ??
            (combined || `git diff --check failed with exit code ${String(exitCode)}`),
          800,
        );

    return {
      check,
      terminationConfirmed: unstagedRun.terminationConfirmed && stagedRun.terminationConfirmed,
      command: "git diff --check && git diff --cached --check",
      passed,
      exitCode,
      durationMs,
      summary,
      rawOutput: combined,
      cancelled,
    };
  }

  const run = await runChecked({
    command: spec.command,
    args: spec.args,
    cwd: repoRoot,
    timeoutMs,
    ...(signal ? { signal } : {}),
  });

  const combined = [run.stdout.trim(), run.stderr.trim()].filter(Boolean).join("\n");
  const passed = run.spawnError === null && !run.timedOut && !run.cancelled && run.exitCode === 0;
  const summary = passed
    ? `${spec.label} passed (${run.durationMs}ms)`
    : truncateSafe(
        run.spawnError ??
          (run.cancelled
            ? `${spec.label} cancelled`
            : run.timedOut
              ? `${spec.label} timed out after ${timeoutMs}ms`
              : combined || `${spec.label} exited with code ${String(run.exitCode)}`),
        800,
      );

  return {
    check,
    terminationConfirmed: run.terminationConfirmed,
    command: spec.label,
    passed,
    exitCode: run.exitCode,
    durationMs: run.durationMs,
    summary,
    rawOutput: combined,
    cancelled: run.cancelled,
  };
}

function isSymlinkSafeWithinScope(
  repoRoot: string,
  entry: WorkspaceFileEntry,
  allowedScope: readonly string[],
): boolean {
  if (entry.kind !== "symlink" || entry.linkTarget === null) {
    return true;
  }
  const linkDir = dirname(resolve(repoRoot, entry.path));
  const targetResolved = isAbsolute(entry.linkTarget)
    ? resolve(entry.linkTarget)
    : resolve(linkDir, entry.linkTarget);
  const rel = relative(resolve(repoRoot), targetResolved).replace(/\\/g, "/");
  if (rel.startsWith("..") || isAbsolute(rel) || rel.toLowerCase().includes("runehalo")) {
    return false;
  }
  if (isProtectedPath(rel)) {
    return false;
  }
  return isPathInAllowedScope(rel, allowedScope);
}

export interface ValidateTaskInput {
  readonly config: QueueConfig;
  readonly task: QueueTaskConfig;
  readonly taskBaseline: WorkspaceBaselineSnapshot;
  readonly protectedHashesBefore: ReadonlyMap<string, string | null>;
  readonly reviewResult?: {
    readonly passed: boolean;
    readonly summary: string;
    readonly snapshot: WorkspaceBaselineSnapshot;
  } | null;
  readonly signal?: AbortSignal;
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
    let workspaceStable = true;

    // 1. Inspect Git workspace strictly (fail fast if git is unavailable or errors).
    let gitNow: GitWorkspaceSnapshot;
    try {
      gitNow = await inspectGitWorkspace(this.#repoRoot, input.signal);
    } catch (err) {
      if (err instanceof UnconfirmedTerminationError || input.signal?.aborted) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      return {
        passed: false,
        validatedBaseline: null,
        workspaceStable: false,
        checkedAt,
        branchOk: false,
        actualBranch: "",
        headCommitOk: false,
        actualHeadCommit: "",
        scopeOk: false,
        outOfScopeFiles: [],
        protectedFilesOk: false,
        violatedProtectedFiles: [],
        docsOk: false,
        missingRequiredDocs: [],
        secretsOk: false,
        secretFindings: [],
        existingTestsOk: false,
        observedTestCount: null,
        checks: [],
        reviewPassed: null,
        reviewSummary: null,
        failureReasons: [msg],
      };
    }

    // 2. Branch and HEAD commit stability check.
    let branchOk = true;
    try {
      assertSafeBranch(gitNow.branch, input.config.expectedBranch);
    } catch (err) {
      branchOk = false;
      failureReasons.push(err instanceof Error ? err.message : String(err));
    }

    let headCommitOk = gitNow.headCommit === input.taskBaseline.headCommit;
    if (!headCommitOk) {
      failureReasons.push(
        `Unexpected HEAD commit change detected (expected ${input.taskBaseline.headCommit}, got ${gitNow.headCommit}).`,
      );
    }

    // 3. Diff workspace against task baseline (detects edits to already-modified files, staged, untracked, deletions, renames).
    if (input.reviewResult && diffWorkspaceSnapshots(input.reviewResult.snapshot, gitNow.baseline).changedFiles.length) {
      workspaceStable = false;
      failureReasons.push("Workspace changed after read-only review.");
    }
    const workspaceDiff = diffWorkspaceSnapshots(input.taskBaseline, gitNow.baseline);
    const taskChangedFiles = workspaceDiff.changedFiles;

    const outOfScopeFiles: string[] = [];
    for (const file of taskChangedFiles) {
      const entry = gitNow.baseline.files[file];
      const scopeAllowed = isPathInAllowedScope(file, input.task.allowedScope);
      const symlinkSafe = entry
        ? isSymlinkSafeWithinScope(this.#repoRoot, entry, input.task.allowedScope)
        : true;
      if (!scopeAllowed || !symlinkSafe) {
        outOfScopeFiles.push(file);
      }
    }
    const scopeOk = outOfScopeFiles.length === 0;
    if (!scopeOk) {
      failureReasons.push(`Out-of-scope or unsafe files modified: ${outOfScopeFiles.join(", ")}`);
    }

    // 4. Protected runner & check configuration integrity check (recursive SHA-256) BEFORE running any commands.
    const protectedHashesPreChecks = await snapshotProtectedTree(this.#repoRoot);
    const violatedProtectedSet = new Set<string>(
      diffProtectedSnapshots(input.protectedHashesBefore, protectedHashesPreChecks),
    );
    for (const file of taskChangedFiles) {
      if (isProtectedPath(file)) {
        violatedProtectedSet.add(file);
      }
    }
    for (const file of gitNow.dirtyFiles) {
      if (isProtectedPath(file) && !(file in input.taskBaseline.files)) {
        violatedProtectedSet.add(file);
      }
    }
    let violatedProtectedFiles = [...violatedProtectedSet].sort();
    let protectedFilesOk = violatedProtectedFiles.length === 0;
    if (!protectedFilesOk) {
      failureReasons.push(
        `Protected runner or check files were modified: ${violatedProtectedFiles.join(", ")}`,
      );
    }

    // 5. Verify mandatory checks are present.
    const missingMandatoryChecks = MANDATORY_UAO_CHECKS.filter(
      (checkId) => !input.task.requiredChecks.includes(checkId),
    );
    const mandatoryChecksOk =
      input.task.requiredChecks.length > 0 && missingMandatoryChecks.length === 0;
    if (!mandatoryChecksOk) {
      failureReasons.push(
        `Required checks list is incomplete; missing mandatory checks: ${missingMandatoryChecks.join(", ")}.`,
      );
    }

    // 6. Required Markdown docs must exist on disk AND have been updated by this task.
    const missingRequiredDocs: string[] = [];
    if (input.task.requiredDocs && input.task.requiredDocs.length > 0) {
      const taskChangedSet = new Set(taskChangedFiles);
      for (const reqDoc of input.task.requiredDocs) {
        const entry = gitNow.baseline.files[reqDoc];
        const existsAsFile = entry !== undefined && entry.exists && entry.kind === "file";
        if (!taskChangedSet.has(reqDoc) || !existsAsFile) {
          missingRequiredDocs.push(reqDoc);
        }
      }
    }
    const docsOk = missingRequiredDocs.length === 0;
    if (!docsOk) {
      failureReasons.push(
        `Required documentation files missing or not updated by this task: ${missingRequiredDocs.join(", ")}`,
      );
    }

    // 7. Secret scan on unstaged diff, staged diff, and newly added untracked files.
    const secretFindings: string[] = [];
    const diff = (...args: string[]) => runChecked({
      command: "git", args, cwd: this.#repoRoot, timeoutMs: 15_000,
      ...(input.signal ? { signal: input.signal } : {}),
    });
    const unstagedDiff = await diff("diff", "--unified=0");
    const stagedDiff = await diff("diff", "--cached", "--unified=0");

    if (
      unstagedDiff.timedOut || stagedDiff.timedOut ||
      unstagedDiff.exitCode !== 0 ||
      stagedDiff.exitCode !== 0 ||
      unstagedDiff.spawnError !== null ||
      stagedDiff.spawnError !== null
    ) {
      secretFindings.push("Could not inspect git diff for secret scanning.");
    } else {
      const extractAdded = (diffText: string): string =>
        diffText
          .split(/\r?\n/)
          .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
          .join("\n");
      secretFindings.push(...scanForSecrets(extractAdded(unstagedDiff.stdout)));
      secretFindings.push(...scanForSecrets(extractAdded(stagedDiff.stdout)));

      for (const file of taskChangedFiles) {
        const entry = gitNow.baseline.files[file];
        if (entry && entry.statusXY === "??" && entry.kind === "file" && entry.exists) {
          try {
            const buf = await readFile(resolve(this.#repoRoot, file));
            const sample = buf.subarray(0, MAX_UNTRACKED_SECRET_SCAN_BYTES).toString("utf8");
            for (const finding of scanForSecrets(sample)) {
              secretFindings.push(`${file}: ${finding}`);
            }
          } catch {
            secretFindings.push(`Could not read untracked file "${file}" for secret scan.`);
          }
        }
      }
    }

    const secretsOk = secretFindings.length === 0;
    if (!secretsOk) {
      failureReasons.push(`Potential secrets or scan error detected: ${secretFindings.join("; ")}`);
    }

    // Avoid executing repository code after an integrity violation.
    const checks: CheckExecutionResult[] = [];
    let observedTestCount: number | null = null;
    let existingTestsOk = true;

    if (!workspaceStable || !protectedFilesOk || !branchOk || !headCommitOk || !mandatoryChecksOk) {
      failureReasons.push(
        "Stopped validation before executing check commands due to integrity or configuration violation.",
      );
      existingTestsOk = false;
    } else {
      for (const checkId of input.task.requiredChecks) {
        if (input.signal?.aborted) {
          failureReasons.push("Validation checks cancelled by signal.");
          break;
        }
        if (this.#customCheckRunner) {
          const result = await this.#customCheckRunner(
            checkId,
            this.#repoRoot,
            this.#checkTimeoutMs,
            input.signal,
          );
          requireTermination(result.terminationConfirmed, result.command);
          input.signal?.throwIfAborted();
          checks.push(result);
          if (checkId === "npm_test") {
            observedTestCount = extractNodeTestPassCount(result.summary);
          }
          if (!result.passed) {
            failureReasons.push(`Check failed (${result.command}): ${result.summary}`);
          }
        } else {
          const result = await runAuthorizedCheck(
            checkId,
            this.#repoRoot,
            this.#checkTimeoutMs,
            input.signal,
          );
          checks.push({
            terminationConfirmed: result.terminationConfirmed,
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

      // 8. Existing tests preservation check: unknown count is NEVER treated as success when minTestCount > 0.
      if (input.task.requiredChecks.includes("npm_test") && input.config.minTestCount > 0) {
        if (observedTestCount === null) {
          existingTestsOk = false;
          failureReasons.push(
            `Could not determine passing test count from npm test output (required minimum: ${input.config.minTestCount}).`,
          );
        } else if (observedTestCount < input.config.minTestCount) {
          existingTestsOk = false;
          failureReasons.push(
            `Passing test count (${observedTestCount}) dropped below required baseline (${input.config.minTestCount}).`,
          );
        }
      }

      // Only the pre-check snapshot can be promoted, after matching the final state.
      const protectedHashesPostChecks = await snapshotProtectedTree(this.#repoRoot);
      const postCheckViolations = diffProtectedSnapshots(
        input.protectedHashesBefore,
        protectedHashesPostChecks,
      );
      if (postCheckViolations.length > 0) {
        for (const v of postCheckViolations) {
          violatedProtectedSet.add(v);
        }
        violatedProtectedFiles = [...violatedProtectedSet].sort();
        protectedFilesOk = false;
        failureReasons.push(
          `Protected files changed during validation checks: ${postCheckViolations.join(", ")}`,
        );
      }

      try {
        const gitPostChecks = await inspectGitWorkspace(this.#repoRoot, input.signal);
        const changed = diffWorkspaceSnapshots(gitNow.baseline, gitPostChecks.baseline).changedFiles;
        if (changed.length) {
          workspaceStable = false;
          failureReasons.push(`Workspace changed during validation checks: ${changed.join(", ")}`);
        }
        if (gitPostChecks.branch !== input.config.expectedBranch) {
          branchOk = false;
          failureReasons.push(
            `Branch changed during validation checks (now "${gitPostChecks.branch}").`,
          );
        }
        if (gitPostChecks.headCommit !== input.taskBaseline.headCommit) {
          headCommitOk = false;
          failureReasons.push(
            `HEAD commit changed during validation checks (now ${gitPostChecks.headCommit}).`,
          );
        }
      } catch (err) {
        if (err instanceof UnconfirmedTerminationError || input.signal?.aborted) throw err;
        branchOk = false;
        failureReasons.push(
          `Post-check git integrity inspection failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // A reviewer cannot override failed checks.
    let reviewPassed: boolean | null = null;
    let reviewSummary: string | null = null;
    if (input.reviewResult) {
      reviewPassed = input.reviewResult.passed;
      reviewSummary = input.reviewResult.summary;
      if (!input.reviewResult.passed) {
        failureReasons.push(`Independent review rejected changes: ${input.reviewResult.summary}`);
      }
    }

    const allChecksRan = checks.length === input.task.requiredChecks.length;
    const allChecksPassed = allChecksRan && checks.every((c) => c.passed && c.exitCode === 0 && c.terminationConfirmed);
    const passed =
      workspaceStable &&
      branchOk &&
      headCommitOk &&
      scopeOk &&
      protectedFilesOk &&
      mandatoryChecksOk &&
      docsOk &&
      secretsOk &&
      existingTestsOk &&
      allChecksPassed &&
      (input.task.independentReview.enabled ? reviewPassed === true : reviewPassed !== false);

    return {
      passed,
      workspaceStable,
      validatedBaseline: passed ? gitNow.baseline : null,
      checkedAt,
      branchOk,
      actualBranch: gitNow.branch,
      headCommitOk,
      actualHeadCommit: gitNow.headCommit,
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
