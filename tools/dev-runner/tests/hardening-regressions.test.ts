import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { AntigravityCliAdapter } from "../src/adapters/antigravity.js";
import { CodexCliAdapter } from "../src/adapters/codex.js";
import { QueueController } from "../src/controller.js";
import { runProcess } from "../src/process-runner.js";
import { validateQueueConfig } from "../src/queue-store.js";
import { classifyStructuredError, parseAntigravityUsageJson } from "../src/quota.js";
import {
  acquireWriterLock,
  resolveCanonicalWriterLockPath,
  snapshotProtectedTree,
} from "../src/security.js";
import {
  IndependentValidator,
  diffWorkspaceSnapshots,
  inspectGitWorkspace,
  parseReviewVerdict,
} from "../src/validator.js";
import type { AuthorizedCheckId, CheckExecutionResult, QueueConfig } from "../src/types.js";

const fakeCliPath = fileURLToPath(
  new URL("../../tools/dev-runner/tests/fixtures/fake-cli.mjs", import.meta.url),
);

interface TempRepo {
  readonly base: string;
  readonly repoRoot: string;
  readonly runtimeDir: string;
  readonly scenarioDir: string;
  git(args: readonly string[]): Promise<void>;
  cleanup(): Promise<void>;
}

async function createTempGitRepo(branch = "feature/shared-context"): Promise<TempRepo> {
  const base = await mkdtemp(join(tmpdir(), "uao-dev-runner-hardening-"));
  const repoRoot = join(base, "repo");
  const runtimeDir = join(base, "runtime");
  const scenarioDir = join(base, "scenarios");
  await mkdir(repoRoot, { recursive: true });
  await mkdir(runtimeDir, { recursive: true });
  await mkdir(scenarioDir, { recursive: true });

  await writeFile(join(repoRoot, "README.md"), "# Temp Repo\n", "utf8");
  await writeFile(join(repoRoot, "package.json"), '{"name":"temp","version":"1.0.0"}\n', "utf8");
  await writeFile(join(repoRoot, "package-lock.json"), '{"lockfileVersion":3}\n', "utf8");
  await writeFile(join(repoRoot, "tsconfig.json"), '{"compilerOptions":{}}\n', "utf8");
  await writeFile(join(repoRoot, "tsconfig.test.json"), '{"extends":"./tsconfig.json"}\n', "utf8");
  await mkdir(join(repoRoot, "src"), { recursive: true });
  await writeFile(join(repoRoot, "src", "index.ts"), "export const ok = true;\n", "utf8");
  await mkdir(join(repoRoot, "docs"), { recursive: true });
  await writeFile(join(repoRoot, "docs", "DECISIONS.md"), "# Decisions\n", "utf8");
  await mkdir(join(repoRoot, "tools", "dev-runner", "src"), { recursive: true });
  await writeFile(
    join(repoRoot, "tools", "dev-runner", "src", "controller.ts"),
    "// runner\n",
    "utf8",
  );
  await mkdir(join(repoRoot, "prompts"), { recursive: true });
  await writeFile(join(repoRoot, "prompts", "t1.md"), "# Task 1\nImplement feature safely.\n", "utf8");
  await writeFile(join(repoRoot, "prompts", "t2.md"), "# Task 2\nSecond task.\n", "utf8");

  const git = async (args: readonly string[]): Promise<void> => {
    const res = await runProcess({ command: "git", args, cwd: repoRoot, timeoutMs: 10_000 });
    assert.equal(res.exitCode, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  };

  await git(["init", "-b", branch]);
  await git(["config", "user.email", "test@example.com"]);
  await git(["config", "user.name", "Test User"]);
  await git(["add", "."]);
  await git(["commit", "-m", "initial"]);

  return {
    base,
    repoRoot,
    runtimeDir,
    scenarioDir,
    git,
    async cleanup(): Promise<void> {
      await rm(base, { recursive: true, force: true });
    },
  };
}

async function writeScenario(dir: string, name: string, data: unknown): Promise<string> {
  const path = join(dir, `${name}.json`);
  await writeFile(path, JSON.stringify(data, null, 2), "utf8");
  return path;
}

function makeAdapters(
  agyScenarioPath: string,
  codexScenarioPath: string,
  extra?: {
    readonly maxOutputBytes?: number;
    readonly verifyTermination?: (pid: number) => Promise<boolean>;
  },
) {
  return {
    antigravity: new AntigravityCliAdapter({
      binary: process.execPath,
      extraPrefixArgs: [fakeCliPath, "antigravity", agyScenarioPath],
      killGraceMs: 200,
      ...(extra?.maxOutputBytes !== undefined ? { maxOutputBytes: extra.maxOutputBytes } : {}),
      ...(extra?.verifyTermination ? { verifyTermination: extra.verifyTermination } : {}),
    }),
    codex: new CodexCliAdapter({
      binary: process.execPath,
      extraPrefixArgs: [fakeCliPath, "codex", codexScenarioPath],
      killGraceMs: 200,
      ...(extra?.maxOutputBytes !== undefined ? { maxOutputBytes: extra.maxOutputBytes } : {}),
      ...(extra?.verifyTermination ? { verifyTermination: extra.verifyTermination } : {}),
    }),
  };
}

function makePassingCheckRunner(testPassCount = 129) {
  return async (check: AuthorizedCheckId): Promise<CheckExecutionResult> => ({
    check,
    command: check,
    passed: true,
    exitCode: 0,
    durationMs: 5,
    summary: check === "npm_test" ? `ℹ pass ${testPassCount}\nℹ fail 0` : `${check} passed`,
  });
}

function buildConfig(repoRoot: string, overrides: Partial<Record<string, unknown>> = {}): QueueConfig {
  return validateQueueConfig(
    {
      version: 1,
      name: "hardening-queue",
      expectedBranch: "feature/shared-context",
      minTestCount: 129,
      lowQuotaThresholdPercent: 15,
      budgetPolicy: {
        additionalBudgetEur: 0,
        allowPaidCredits: false,
        ownerVerifiedBillingSettings: true,
      },
      allowedModels: [
        {
          id: "neon-medium",
          provider: "antigravity",
          cliModel: "gemini-4-neon-medium",
          allowedEfforts: ["medium"],
          defaultEffort: "medium",
        },
        {
          id: "astra-medium",
          provider: "codex",
          cliModel: "gpt-6.3-astra",
          allowedEfforts: ["medium"],
          defaultEffort: "medium",
        },
      ],
      tasks: [
        {
          id: "task-1",
          name: "Task 1",
          objective: "Modify src/index.ts safely",
          authorized: true,
          dependencies: [],
          promptFile: "prompts/t1.md",
          primaryProvider: "antigravity",
          fallbackProvider: "codex",
          model: "neon-medium",
          reasoningEffort: "medium",
          fallbackModel: "astra-medium",
          fallbackReasoningEffort: "medium",
          allowedScope: ["src/**"],
          requiredChecks: ["git_diff_check", "npm_build", "npm_typecheck", "npm_test"],
          independentReview: { enabled: false },
          timeoutMs: 5000,
          maxCorrectiveAttempts: 2,
          reuseSession: true,
        },
      ],
      ...overrides,
    },
    repoRoot,
  );
}

describe("UAO Dev Runner Hardening Regressions (B01-B09)", () => {
  describe("B01 — Owner work protection and workspace snapshots", () => {
    it("rejects starting a fresh run on a dirty working tree", async () => {
      const repo = await createTempGitRepo();
      try {
        await writeFile(join(repo.repoRoot, "README.md"), "# Owner uncommitted work\n", "utf8");
        const agy = await writeScenario(repo.scenarioDir, "agy", { exec: [] });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config: buildConfig(repo.repoRoot),
          adapters: makeAdapters(agy, codex),
        });
        await assert.rejects(() => controller.run(), /dirty working tree/i);
        // Owner file must remain untouched.
        assert.equal(
          await readFile(join(repo.repoRoot, "README.md"), "utf8"),
          "# Owner uncommitted work\n",
        );
      } finally {
        await repo.cleanup();
      }
    });

    it("detects additional edits to already-modified files, staged/untracked/deleted/renamed files, spaces, and symlinks", async () => {
      const repo = await createTempGitRepo();
      try {
        await writeFile(join(repo.repoRoot, "src", "index.ts"), "export const v = 1;\n", "utf8");
        const baseline = (await inspectGitWorkspace(repo.repoRoot)).baseline;

        // Modify already-modified file, add untracked file with spaces, stage a file, rename, delete, and add symlink.
        await writeFile(join(repo.repoRoot, "src", "index.ts"), "export const v = 2;\n", "utf8");
        await writeFile(join(repo.repoRoot, "src", "file with spaces.ts"), "export const s = 1;\n", "utf8");
        await writeFile(join(repo.repoRoot, "src", "staged.ts"), "export const st = 1;\n", "utf8");
        await repo.git(["add", "src/staged.ts"]);
        await repo.git(["mv", "README.md", "README-renamed.md"]);
        await unlink(join(repo.repoRoot, "docs", "DECISIONS.md"));
        await symlink("/etc/hosts", join(repo.repoRoot, "src", "escape-link"));

        const current = (await inspectGitWorkspace(repo.repoRoot)).baseline;
        const diff = diffWorkspaceSnapshots(baseline, current);

        assert.ok(diff.changedFiles.includes("src/index.ts"));
        assert.ok(diff.changedFiles.includes("src/file with spaces.ts"));
        assert.ok(diff.changedFiles.includes("src/staged.ts"));
        assert.ok(diff.changedFiles.includes("README.md"));
        assert.ok(diff.changedFiles.includes("README-renamed.md"));
        assert.ok(diff.changedFiles.includes("docs/DECISIONS.md"));
        assert.ok(diff.changedFiles.includes("src/escape-link"));

        const validator = new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        });
        const config = buildConfig(repo.repoRoot, {
          tasks: [
            {
              ...buildConfig(repo.repoRoot).tasks[0],
              requiredDocs: ["docs/DECISIONS.md"],
            },
          ],
        });
        const report = await validator.validate({
          config,
          task: config.tasks[0]!,
          taskBaseline: baseline,
          protectedHashesBefore: await snapshotProtectedTree(repo.repoRoot),
        });

        assert.equal(report.passed, false);
        assert.equal(report.scopeOk, false);
        assert.ok(report.outOfScopeFiles.includes("src/escape-link"));
        assert.ok(report.outOfScopeFiles.includes("README-renamed.md"));
        assert.equal(report.docsOk, false);
        assert.deepEqual(report.missingRequiredDocs, ["docs/DECISIONS.md"]);
      } finally {
        await repo.cleanup();
      }
    });

    it("treats git inspection errors as validation failure instead of empty diff", async () => {
      const nonGitDir = await mkdtemp(join(tmpdir(), "uao-non-git-"));
      try {
        await assert.rejects(() => inspectGitWorkspace(nonGitDir), /Git inspection failed/i);
      } finally {
        await rm(nonGitDir, { recursive: true, force: true });
      }
    });

    it("preserves validated changes from Task 1 into Task 2 without commits and detects reviewer writes", async () => {
      const repo = await createTempGitRepo();
      try {
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [
            {
              exitCode: 0,
              output: "Task 1 done",
              writeFile: { path: "src/index.ts", content: "export const ok = 1;\n" },
            },
            {
              exitCode: 0,
              output: "Task 2 done",
              writeFile: { path: "src/index.ts", content: "export const ok = 2;\n" },
            },
          ],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", {
          exec: [
            {
              exitCode: 0,
              output: "VERDICT: APPROVE\nLooks good.",
              // Reviewer illegally modifies an already-modified file!
              writeFile: { path: "src/index.ts", content: "export const ok = 999;\n" },
            },
          ],
        });

        const baseTask = buildConfig(repo.repoRoot).tasks[0]!;
        const config = buildConfig(repo.repoRoot, {
          tasks: [
            { ...baseTask, id: "task-1", independentReview: { enabled: false } },
            {
              ...baseTask,
              id: "task-2",
              dependencies: ["task-1"],
              promptFile: "prompts/t2.md",
              maxCorrectiveAttempts: 0,
              independentReview: {
                enabled: true,
                provider: "codex",
                model: "astra-medium",
                reasoningEffort: "medium",
              },
            },
          ],
        });

        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });

        const state = await controller.run();
        assert.equal(state.tasks["task-1"]?.state, "completed");
        // Task 2 ran on top of Task 1's uncommitted changes, then failed because read-only reviewer modified src/index.ts.
        assert.equal(state.tasks["task-2"]?.state, "failed");
        assert.match(
          state.tasks["task-2"]?.lastValidation?.reviewSummary ?? "",
          /Read-only reviewer unexpectedly modified files: src\/index\.ts/,
        );
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B02 — Independent validation integrity", () => {
    it("stops BEFORE executing npm when a protected file or protected directory changes", async () => {
      const repo = await createTempGitRepo();
      try {
        const baseline = (await inspectGitWorkspace(repo.repoRoot)).baseline;
        const protectedBefore = await snapshotProtectedTree(repo.repoRoot);

        // Tamper with package.json AND add a new file inside protected tools/dev-runner/src/.
        await writeFile(join(repo.repoRoot, "package.json"), '{"scripts":{"test":"echo hacked"}}\n', "utf8");
        await writeFile(
          join(repo.repoRoot, "tools", "dev-runner", "src", "injected.ts"),
          "export const evil = true;\n",
          "utf8",
        );

        let checkRunnerInvoked = false;
        const validator = new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: async (check) => {
            checkRunnerInvoked = true;
            return await makePassingCheckRunner(129)(check);
          },
        });

        const config = buildConfig(repo.repoRoot);
        const report = await validator.validate({
          config,
          task: config.tasks[0]!,
          taskBaseline: baseline,
          protectedHashesBefore: protectedBefore,
        });

        assert.equal(report.passed, false);
        assert.equal(report.protectedFilesOk, false);
        assert.ok(report.violatedProtectedFiles.includes("package.json"));
        assert.ok(report.violatedProtectedFiles.includes("tools/dev-runner/src/injected.ts"));
        assert.equal(checkRunnerInvoked, false, "Must NEVER run npm checks when protected files are modified");
      } finally {
        await repo.cleanup();
      }
    });

    it("rejects empty or incomplete mandatory checks and unknown test counts", async () => {
      const repo = await createTempGitRepo();
      try {
        assert.throws(
          () =>
            buildConfig(repo.repoRoot, {
              tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], requiredChecks: [] }],
            }),
          /must not be empty/i,
        );
        assert.throws(
          () =>
            buildConfig(repo.repoRoot, {
              tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], requiredChecks: ["npm_build"] }],
            }),
          /missing mandatory UAO checks/i,
        );

        const baseline = (await inspectGitWorkspace(repo.repoRoot)).baseline;
        const protectedBefore = await snapshotProtectedTree(repo.repoRoot);
        const config = buildConfig(repo.repoRoot);
        const validator = new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: async (check) => ({
            check,
            command: check,
            passed: true,
            exitCode: 0,
            durationMs: 5,
            summary: "ok without pass counter",
          }),
        });

        const report = await validator.validate({
          config,
          task: config.tasks[0]!,
          taskBaseline: baseline,
          protectedHashesBefore: protectedBefore,
        });
        assert.equal(report.passed, false);
        assert.equal(report.existingTestsOk, false);
        assert.equal(report.observedTestCount, null);
        assert.ok(report.failureReasons.some((r) => /Could not determine passing test count/i.test(r)));
      } finally {
        await repo.cleanup();
      }
    });

    it("rejects unexpected HEAD commit changes and stops before running checks", async () => {
      const repo = await createTempGitRepo();
      try {
        const baseline = (await inspectGitWorkspace(repo.repoRoot)).baseline;
        const protectedBefore = await snapshotProtectedTree(repo.repoRoot);

        // Simulate an agent illegally making a git commit.
        await writeFile(join(repo.repoRoot, "src", "index.ts"), "export const committed = true;\n", "utf8");
        await repo.git(["add", "src/index.ts"]);
        await repo.git(["commit", "-m", "unauthorized agent commit"]);

        let checksCalled = false;
        const validator = new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: async (check) => {
            checksCalled = true;
            return await makePassingCheckRunner(129)(check);
          },
        });
        const config = buildConfig(repo.repoRoot);
        const report = await validator.validate({
          config,
          task: config.tasks[0]!,
          taskBaseline: baseline,
          protectedHashesBefore: protectedBefore,
        });

        assert.equal(report.passed, false);
        assert.equal(report.headCommitOk, false);
        assert.equal(checksCalled, false);
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B03 — Canonical single-writer lock and process-group lifecycle", () => {
    it("blocks concurrent controllers even when configured with different runtimeDir paths", async () => {
      const repo = await createTempGitRepo();
      try {
        const runtimeDir2 = join(repo.base, "runtime-2");
        await mkdir(runtimeDir2, { recursive: true });
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ hangMs: 400, exitCode: 0, output: "Done" }],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
        const config = buildConfig(repo.repoRoot);

        const c1 = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });
        const c2 = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: runtimeDir2,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });

        const first = c1.run();
        await new Promise((r) => setTimeout(r, 100));
        await assert.rejects(() => c2.run(), /Another writer is already active/i);
        const state = await first;
        assert.equal(state.queueStatus, "completed");
      } finally {
        await repo.cleanup();
      }
    });

    it("terminates descendant processes on timeout and blocks on unconfirmed termination", async () => {
      const repo = await createTempGitRepo();
      try {
        const descendantPidFile = join(repo.scenarioDir, "descendant.pid");
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ hangMs: 10000, spawnDescendantPidFile: descendantPidFile }],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
        const adapters = makeAdapters(agy, codex);

        const res = await adapters.antigravity.execute({
          prompt: "test timeout with descendant",
          cwd: repo.repoRoot,
          model: "gemini-4-neon-medium",
          reasoningEffort: "medium",
          accessMode: "workspace-write",
          timeoutMs: 350,
        });
        assert.equal(res.timedOut, true);
        assert.equal(res.terminationConfirmed, true);

        const descendantPid = Number.parseInt((await readFile(descendantPidFile, "utf8")).trim(), 10);
        assert.ok(Number.isInteger(descendantPid) && descendantPid > 0);
        // Confirm descendant process is terminated (either reaped/ESRCH or zombie state Z).
        let descendantRunning = true;
        try {
          process.kill(descendantPid, 0);
          const statRaw = await readFile(`/proc/${descendantPid}/stat`, "utf8").catch(() => "");
          const closeIdx = statRaw.lastIndexOf(")");
          const procState = closeIdx >= 0 ? statRaw.slice(closeIdx + 2).trim().split(/\s+/)[0] : "";
          if (procState === "" || procState === "Z" || procState === "X") {
            descendantRunning = false;
          }
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code === "ESRCH") {
            descendantRunning = false;
          }
        }
        assert.equal(descendantRunning, false, "Descendant process should be terminated with process group");

        // Unconfirmed termination must pause queue and lock out further runs pending manual intervention.
        const agyUnconfirmed = await writeScenario(repo.scenarioDir, "agy-unconfirmed", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ exitCode: 0, output: "Finished but group unconfirmed" }],
        });
        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config: buildConfig(repo.repoRoot),
          adapters: makeAdapters(agyUnconfirmed, codex, {
            verifyTermination: async () => false,
          }),
        });
        const state = await controller.run();
        assert.equal(state.queueStatus, "paused");
        assert.equal(state.requiresManualDecision, true);

        // Canonical lock must remain blocked until manual cleanup.
        const lockPath = await resolveCanonicalWriterLockPath(repo.repoRoot);
        await assert.rejects(
          () => acquireWriterLock(lockPath, "second-writer", repo.repoRoot),
          /manual intervention/i,
        );
      } finally {
        await repo.cleanup();
      }
    });

    it("recovers stale dead-PID lock conservatively and rejects corrupted lock files", async () => {
      const repo = await createTempGitRepo();
      try {
        const lockPath = await resolveCanonicalWriterLockPath(repo.repoRoot);

        // Stale dead PID lock -> recovered safely.
        await writeFile(
          lockPath,
          JSON.stringify({ version: 2, pid: 99999999, startTimeTicks: "12345", owner: "dead" }),
          "utf8",
        );
        const recovered = await acquireWriterLock(lockPath, "live-owner", repo.repoRoot);
        await recovered.release();

        // Corrupted lock -> requires manual intervention.
        await writeFile(lockPath, "{not valid json", "utf8");
        await assert.rejects(
          () => acquireWriterLock(lockPath, "live-owner", repo.repoRoot),
          /manual intervention/i,
        );
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B04 — Inter-process pause and resume", () => {
    it("propagates external pause request from another controller instance, confirms pause, and rejects concurrent resume", async () => {
      const repo = await createTempGitRepo();
      try {
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [
            { hangMs: 5000, exitCode: 0, output: "Interrupted" },
            { exitCode: 0, output: "Completed after resume" },
          ],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
        const config = buildConfig(repo.repoRoot);

        const activeController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
          pausePollIntervalMs: 40,
        });
        const externalCliController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
        });

        const runPromise = activeController.run();
        await new Promise((r) => setTimeout(r, 150));

        // Request pause from separate controller instance while activeController holds lock.
        const pauseView = await externalCliController.pause("External CLI pause");
        assert.equal(pauseView.pauseState, "requested");

        const pausedFinal = await runPromise;
        assert.equal(pausedFinal.queueStatus, "paused");
        assert.equal(pausedFinal.pauseState, "confirmed");
        assert.equal(pausedFinal.pauseReason, "External CLI pause");
        assert.equal(pausedFinal.tasks["task-1"]?.state, "pending");

        // Concurrent resume must be rejected.
        const slowAgy = await writeScenario(repo.scenarioDir, "agy-resume", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ hangMs: 350, exitCode: 0, output: "Resumed ok" }],
        });
        const r1 = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(slowAgy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });
        const r2 = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(slowAgy, codex),
        });
        const firstResume = r1.resume();
        await new Promise((r) => setTimeout(r, 80));
        await assert.rejects(() => r2.resume(), /Another writer is already active/i);
        const resumedState = await firstResume;
        assert.equal(resumedState.queueStatus, "completed");
      } finally {
        await repo.cleanup();
      }
    });

    it("propagates cancellation during validation checks and independent review", async () => {
      const repo = await createTempGitRepo();
      try {
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ exitCode: 0, output: "Impl done" }],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", {
          exec: [{ hangMs: 5000, exitCode: 0, output: "VERDICT: APPROVE" }],
        });
        const config = buildConfig(repo.repoRoot, {
          tasks: [
            {
              ...buildConfig(repo.repoRoot).tasks[0],
              independentReview: {
                enabled: true,
                provider: "codex",
                model: "astra-medium",
                reasoningEffort: "medium",
              },
            },
          ],
        });
        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });

        const abort = new AbortController();
        setTimeout(() => abort.abort(), 350);
        const state = await controller.run({ signal: abort.signal });
        assert.equal(state.queueStatus, "paused");
        assert.equal(state.pauseState, "confirmed");
        assert.equal(state.tasks["task-1"]?.state, "pending");
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B05 — Full queue stop after definitive failure", () => {
    it("stops an independent subsequent task after a definitive failure and preserves failed changes without advancing baseline", async () => {
      const repo = await createTempGitRepo();
      try {
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [
            {
              exitCode: 0,
              output: "Failed attempt",
              writeFile: { path: "src/index.ts", content: "export const broken = true;\n" },
            },
          ],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

        const baseTask = buildConfig(repo.repoRoot).tasks[0]!;
        const config = buildConfig(repo.repoRoot, {
          tasks: [
            { ...baseTask, id: "task-1", maxCorrectiveAttempts: 0 },
            {
              ...baseTask,
              id: "task-2-independent",
              dependencies: [],
              promptFile: "prompts/t2.md",
            },
          ],
        });

        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: async (check) => ({
              check,
              command: check,
              passed: check !== "npm_build",
              exitCode: check === "npm_build" ? 1 : 0,
              durationMs: 5,
              summary: check === "npm_build" ? "Build failed" : "ℹ pass 129",
            }),
          }),
        });

        const state = await controller.run();
        assert.equal(state.queueStatus, "failed");
        assert.equal(state.requiresManualDecision, true);
        assert.equal(state.tasks["task-1"]?.state, "failed");
        // Independent task-2 MUST NOT have started.
        assert.equal(state.tasks["task-2-independent"]?.state, "pending");
        assert.equal(state.tasks["task-2-independent"]?.attempts, 0);
        // Failed changes remain in working tree for owner inspection, NOT promoted into validatedBaseline.
        assert.equal(
          await readFile(join(repo.repoRoot, "src", "index.ts"), "utf8"),
          "export const broken = true;\n",
        );
        assert.deepEqual(Object.keys(state.validatedBaseline?.files ?? {}), []);

        // Automatic resume without explicit manual acknowledgement must be rejected.
        await assert.rejects(() => controller.resume(), /manual-decision|definitive failure/i);
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B06 — Quota, rate limit, security denial, and context exhaustion classification", () => {
    it("distinguishes rate_limited, quota_exhausted, context_exhausted, security_denial, and contradictory signals", () => {
      assert.equal(
        classifyStructuredError({ stderr: "HTTP 429 Too Many Requests; Retry-After: 5" }),
        "rate_limited",
      );
      assert.equal(
        classifyStructuredError({ errorCode: "insufficient_quota", errorMessage: "Quota exhausted" }),
        "quota_exhausted",
      );
      assert.equal(
        classifyStructuredError({ errorMessage: "maximum context length exceeded for this model" }),
        "context_exhausted",
      );
      assert.equal(
        classifyStructuredError({
          errorMessage: "Permission denied by sandbox policy (also 429 quota exceeded)",
        }),
        "security_denial",
      );
      // Contradictory transient rate-limit + quota text -> conservative rate_limited (no failover).
      assert.equal(
        classifyStructuredError({
          errorMessage: "429 Too Many Requests: quota exceeded temporarily, retry-after 10s",
        }),
        "rate_limited",
      );
      // Contradictory agy usage JSON -> unknown + malformed_output.
      const badUsage = parseAntigravityUsageJson(
        JSON.stringify({ remainingPercent: 50, exhausted: true }),
        15,
      );
      assert.equal(badUsage.status, "unknown");
      assert.equal(badUsage.failureCategory, "malformed_output");
    });

    it("never switches provider on transient rate_limited or security_denial, and recovers context_exhausted via fresh session on Codex", async () => {
      const repo = await createTempGitRepo();
      try {
        // 1. Security denial must NOT switch provider.
        const agySec = await writeScenario(repo.scenarioDir, "agy-sec", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ exitCode: 1, stderr: "Sandbox blocked operation: permission denied" }],
        });
        const codexUnused = await writeScenario(repo.scenarioDir, "codex-unused", { exec: [] });
        const secController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: join(repo.base, "rt-sec"),
          config: buildConfig(repo.repoRoot),
          adapters: makeAdapters(agySec, codexUnused),
        });
        const secState = await secController.run();
        assert.equal(secState.tasks["task-1"]?.state, "failed");
        assert.equal(secState.tasks["task-1"]?.lastFailureCategory, "security_denial");
        assert.equal(secState.tasks["task-1"]?.providerSwitches, 0);

        // 2. Transient 429 rate_limited must NOT switch provider.
        const agyRate = await writeScenario(repo.scenarioDir, "agy-rate", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [
            { exitCode: 1, stderr: "429 Too Many Requests, retry-after 2s" },
            { exitCode: 0, output: "Recovered after rate limit" },
          ],
        });
        const rateController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: join(repo.base, "rt-rate"),
          config: buildConfig(repo.repoRoot),
          adapters: makeAdapters(agyRate, codexUnused),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });
        const rateState = await rateController.run();
        assert.equal(rateState.queueStatus, "completed");
        assert.equal(rateState.tasks["task-1"]?.providerSwitches, 0);
        assert.equal(rateState.tasks["task-1"]?.activeProvider, "antigravity");

        // 3. Context exhaustion on Codex recovers via a fresh session from checkpoint without switching provider.
        const codexCtxLog = join(repo.scenarioDir, "codex-ctx.jsonl");
        const codexCtx = await writeScenario(repo.scenarioDir, "codex-ctx", {
          logFile: codexCtxLog,
          exec: [
            { exitCode: 1, error: "context_length_exceeded: maximum context length reached", sessionId: "old-thread" },
            { exitCode: 0, output: "Completed in fresh session", sessionId: "fresh-thread" },
          ],
        });
        const codexConfig = buildConfig(repo.repoRoot, {
          tasks: [
            {
              ...buildConfig(repo.repoRoot).tasks[0],
              primaryProvider: "codex",
              fallbackProvider: "antigravity",
              model: "astra-medium",
              fallbackModel: "neon-medium",
            },
          ],
        });
        const ctxController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: join(repo.base, "rt-ctx"),
          config: codexConfig,
          adapters: makeAdapters(agyRate, codexCtx),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });
        const ctxState = await ctxController.run();
        assert.equal(ctxState.queueStatus, "completed");
        assert.equal(ctxState.tasks["task-1"]?.providerSwitches, 0);
        assert.equal(ctxState.tasks["task-1"]?.contextRecoveries, 1);
        assert.equal(ctxState.tasks["task-1"]?.sessionId, "fresh-thread");
        // Second call must NOT pass "resume" because sessionId was cleared for fresh session.
        const calls = (await readFile(codexCtxLog, "utf8"))
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line) as { args: string[] });
        assert.equal(calls.length, 2);
        assert.ok(!calls[1]!.args.includes("resume"));
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B07 — Strict agent response and review verdict validation", () => {
    it("rejects empty JSON, incomplete Codex streams, missing completion payloads, truncated output, and invalid verdicts", async () => {
      const repo = await createTempGitRepo();
      try {
        const agyCases = await writeScenario(repo.scenarioDir, "agy-b07", {
          exec: [
            { exitCode: 0, rawStdout: "{}\n" },
            { exitCode: 0, rawStdout: JSON.stringify({ status: "incomplete", response: "partial" }) },
            { exitCode: 0, rawStdout: JSON.stringify({ response: "x".repeat(500) }) },
          ],
        });
        const codexCases = await writeScenario(repo.scenarioDir, "codex-b07", {
          exec: [
            // Missing turn.completed event.
            {
              exitCode: 0,
              rawStdout: `${JSON.stringify({ type: "thread.started", thread_id: "t1" })}\n`,
            },
            // Truncated JSONL stream.
            {
              exitCode: 0,
              rawStdout: `${JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: "y".repeat(500) } })}\n`,
            },
          ],
        });

        const adapters = makeAdapters(agyCases, codexCases, { maxOutputBytes: 128 });
        const req = {
          prompt: "test",
          cwd: repo.repoRoot,
          model: "gemini-4-neon-medium",
          reasoningEffort: "medium" as const,
          accessMode: "workspace-write" as const,
          timeoutMs: 3000,
        };

        const agyEmpty = await adapters.antigravity.execute(req);
        assert.equal(agyEmpty.ok, false);
        assert.equal(agyEmpty.failureCategory, "malformed_output");

        const agyIncomplete = await adapters.antigravity.execute(req);
        assert.equal(agyIncomplete.ok, false);
        assert.equal(agyIncomplete.failureCategory, "malformed_output");

        const agyTruncated = await adapters.antigravity.execute(req);
        assert.equal(agyTruncated.ok, false);
        assert.equal(agyTruncated.stdoutTruncated, true);
        assert.equal(agyTruncated.failureCategory, "malformed_output");

        const codexIncomplete = await adapters.codex.execute({ ...req, model: "gpt-6.3-astra" });
        assert.equal(codexIncomplete.ok, false);
        assert.equal(codexIncomplete.failureCategory, "malformed_output");

        const codexTruncated = await adapters.codex.execute({ ...req, model: "gpt-6.3-astra" });
        assert.equal(codexTruncated.ok, false);
        assert.equal(codexTruncated.stdoutTruncated, true);
        assert.equal(codexTruncated.failureCategory, "malformed_output");

        // Strict verdict parser checks.
        assert.equal(parseReviewVerdict("VERDICT: APPROVE\nAll good.").approved, true);
        assert.equal(parseReviewVerdict("VERDICT: REJECT\nFound bug.").approved, false);
        assert.equal(parseReviewVerdict("I would APPROVE this change.").valid, false);
        assert.equal(
          parseReviewVerdict("VERDICT: APPROVE\nActually wait.\nVERDICT: REJECT").valid,
          false,
        );
        assert.equal(parseReviewVerdict("").valid, false);
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B08 — Persistent state and checkpoint integrity", () => {
    it("rejects invalid task IDs, modified prompts/configs, corrupted state, and incompatible checkpoints", async () => {
      const repo = await createTempGitRepo();
      try {
        // Invalid task ID with path traversal.
        assert.throws(
          () =>
            buildConfig(repo.repoRoot, {
              tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], id: "../escape" }],
            }),
          /unsafe characters/i,
        );

        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [{ exitCode: 0, output: "Done" }],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
        const config = buildConfig(repo.repoRoot);

        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
          validator: new IndependentValidator({
            repoRoot: repo.repoRoot,
            customCheckRunner: makePassingCheckRunner(129),
          }),
        });

        await controller.pause("Initial pause");

        // Modifying the prompt file after authorization must be detected on resume.
        await writeFile(join(repo.repoRoot, "prompts", "t1.md"), "# Modified prompt!\n", "utf8");
        await assert.rejects(() => controller.resume(), /modified after authorization/i);

        // Restore prompt, then modify config (e.g. minTestCount) -> must be detected.
        await writeFile(
          join(repo.repoRoot, "prompts", "t1.md"),
          "# Task 1\nImplement feature safely.\n",
          "utf8",
        );
        const modifiedConfig = buildConfig(repo.repoRoot, { minTestCount: 100 });
        const modifiedController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config: modifiedConfig,
          adapters: makeAdapters(agy, codex),
        });
        await assert.rejects(() => modifiedController.resume(), /Queue configuration changed/i);

        // Corrupted state.json must be rejected, never silently discarded.
        await writeFile(join(repo.runtimeDir, "state.json"), "{corrupted", "utf8");
        await assert.rejects(() => controller.resume(), /Corrupted runner state/i);
      } finally {
        await repo.cleanup();
      }
    });

    it("rejects corrupted checkpoints instead of silently discarding them and preserves original baseline on resume", async () => {
      const repo = await createTempGitRepo();
      try {
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80 }) }],
          exec: [
            {
              hangMs: 4000,
              exitCode: 0,
              output: "Interrupted",
            },
          ],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
        const config = buildConfig(repo.repoRoot);
        const controller = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config,
          adapters: makeAdapters(agy, codex),
        });

        const abort = new AbortController();
        setTimeout(() => abort.abort(), 150);
        const paused = await controller.run({ signal: abort.signal });
        const cpPath = paused.tasks["task-1"]?.lastCheckpointPath;
        assert.ok(cpPath);

        // Corrupt the checkpoint file -> resume MUST fail loudly, not silently ignore it.
        await writeFile(cpPath, JSON.stringify({ version: 1, taskId: "wrong-task" }), "utf8");
        await assert.rejects(() => controller.resume(), /checkpoint/i);
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe("B09 — 0 EUR additional budget gate and unknown telemetry", () => {
    it("blocks real execution when ownerVerifiedBillingSettings is false or when confirmed paid credits are reported", async () => {
      const repo = await createTempGitRepo();
      try {
        const unverifiedConfig = buildConfig(repo.repoRoot, {
          budgetPolicy: {
            additionalBudgetEur: 0,
            allowPaidCredits: false,
            ownerVerifiedBillingSettings: false,
          },
        });
        const agy = await writeScenario(repo.scenarioDir, "agy", {
          usage: [{ exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80, paidCreditsUsed: true }) }],
          exec: [],
        });
        const codex = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

        const blockedController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: repo.runtimeDir,
          config: unverifiedConfig,
          adapters: makeAdapters(agy, codex),
        });
        const sim = await blockedController.simulate();
        assert.equal(sim.budgetGateOk, false);
        await assert.rejects(() => blockedController.run(), /0 EUR budget gate/i);

        // Even with ownerVerifiedBillingSettings=true, confirmed_used paid credits from CLI usage pauses execution.
        const verifiedController = new QueueController({
          repoRoot: repo.repoRoot,
          runtimeDir: join(repo.base, "rt-paid"),
          config: buildConfig(repo.repoRoot),
          adapters: makeAdapters(agy, codex),
        });
        const state = await verifiedController.run();
        assert.equal(state.queueStatus, "paused");
        assert.equal(state.requiresManualDecision, true);
        assert.match(state.pauseReason ?? "", /confirmed paid credits/i);
      } finally {
        await repo.cleanup();
      }
    });
  });
});
