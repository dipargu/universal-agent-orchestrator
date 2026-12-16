import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { AntigravityCliAdapter } from "../src/adapters/antigravity.js";
import { CodexCliAdapter } from "../src/adapters/codex.js";
import { MeteredTestCodex } from "./fixtures/metered-codex.js";
import { QueueController } from "../src/controller.js";
import { validateQueueConfig } from "../src/queue-store.js";
import { acquireWriterLock, assertNoForbiddenCliArgs } from "../src/security.js";
import { runProcess } from "../src/process-runner.js";
import { IndependentValidator } from "../src/validator.js";
import type { AuthorizedCheckId, CheckExecutionResult, QueueConfig } from "../src/types.js";

const fakeCliPath = fileURLToPath(
  new URL("../../tools/dev-runner/tests/fixtures/fake-cli.mjs", import.meta.url),
);

interface TempRepo {
  readonly repoRoot: string;
  readonly runtimeDir: string;
  readonly scenarioDir: string;
  cleanup(): Promise<void>;
}

async function createTempGitRepo(branch = "feature/shared-context"): Promise<TempRepo> {
  const base = await mkdtemp(join(tmpdir(), "uao-dev-runner-test-"));
  const repoRoot = join(base, "repo");
  const runtimeDir = join(base, "runtime");
  const scenarioDir = join(base, "scenarios");
  await mkdir(repoRoot, { recursive: true });
  await mkdir(runtimeDir, { recursive: true });
  await mkdir(scenarioDir, { recursive: true });

  await writeFile(join(repoRoot, "README.md"), "# Temp Repo\n", "utf8");
  await mkdir(join(repoRoot, "src"), { recursive: true });
  await writeFile(join(repoRoot, "src", "index.ts"), "export const ok = true;\n", "utf8");
  await mkdir(join(repoRoot, "prompts"), { recursive: true });
  await writeFile(join(repoRoot, "prompts", "t1.md"), "# Task 1\nImplement feature safely.\n", "utf8");
  await writeFile(join(repoRoot, "prompts", "t2.md"), "# Task 2\nDependent task.\n", "utf8");

  const git = async (args: string[]): Promise<void> => {
    const res = await runProcess({ command: "git", args, cwd: repoRoot, timeoutMs: 10_000 });
    assert.equal(res.exitCode, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  };

  await git(["init", "-b", branch]);
  await git(["config", "user.email", "test@example.com"]);
  await git(["config", "user.name", "Test User"]);
  await git(["add", "."]);
  await git(["commit", "-m", "initial"]);

  return {
    repoRoot,
    runtimeDir,
    scenarioDir,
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

function makeAdapters(agyScenarioPath: string, codexScenarioPath: string) {
  return {
    antigravity: new AntigravityCliAdapter({
      binary: process.execPath,
      extraPrefixArgs: [fakeCliPath, "antigravity", agyScenarioPath],
      killGraceMs: 250,
    }),
    codex: new MeteredTestCodex({
      binary: process.execPath,
      extraPrefixArgs: [fakeCliPath, "codex", codexScenarioPath],
      killGraceMs: 250,
    }),
  };
}

function makePassingCheckRunner(testPassCount = 129) {
  return async (check: AuthorizedCheckId): Promise<CheckExecutionResult> => ({
    check,
    command: check,
    passed: true,
    exitCode: 0,
    terminationConfirmed: true,
    durationMs: 5,
    summary: check === "npm_test" ? `ℹ pass ${testPassCount}\nℹ fail 0` : `${check} passed`,
  });
}

function buildConfig(repoRoot: string, overrides: Partial<Record<string, unknown>> = {}): QueueConfig {
  return validateQueueConfig(
    {
      version: 1,
      name: "test-queue",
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
          cliModel: "mock-neon",
          allowedEfforts: ["medium", "high"],
          defaultEffort: "medium",
        },
        {
          id: "codex-medium",
          provider: "codex",
          cliModel: "mock-codex",
          allowedEfforts: ["medium", "high"],
          defaultEffort: "medium",
        },
      ],
      tasks: [
        {
          id: "task-1",
          name: "Implement mock task",
          objective: "Modify src/index.ts within allowed scope",
          authorized: true,
          dependencies: [],
          promptFile: "prompts/t1.md",
          primaryProvider: "antigravity",
          fallbackProvider: "codex",
          model: "neon-medium",
          reasoningEffort: "medium",
          fallbackModel: "codex-medium",
          fallbackReasoningEffort: "medium",
          allowedScope: ["src/**"],
          requiredChecks: ["git_diff_check", "npm_build", "npm_typecheck", "npm_test"],
          independentReview: {
            enabled: true,
            provider: "codex",
            model: "codex-medium",
            reasoningEffort: "medium",
          },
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

describe("UAO Development Queue Runner", () => {
  it("1. ejecuta una tarea correctamente con validación independiente, revisión de solo lectura, métricas y compactación", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 85, contextWindowTokens: 200000 }) }],
        compact: [{ exitCode: 0, stdout: "Compacted session agy-conv-1" }],
        exec: [
          {
            exitCode: 0,
            output: "Implemented change in src/index.ts",
            sessionId: "agy-conv-1",
            usage: { input_tokens: 150000, output_tokens: 450, cached_tokens: 1000, reasoning_tokens: 200 },
            writeFile: { path: "src/index.ts", content: "export const ok = true;\nexport const v = 1;\n" },
          },
        ],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", {
        exec: [
          {
            exitCode: 0,
            output: "VERDICT: APPROVE\nChanges look clean and strictly within scope.",
            sessionId: "codex-rev-1",
            usage: { input_tokens: 300, output_tokens: 50, cached_input_tokens: 10 },
          },
        ],
      });

      const config = buildConfig(repo.repoRoot, {
        tasks: [
          {
            ...buildConfig(repo.repoRoot).tasks[0],
            compactContextThresholdTokens: 100000,
          },
        ],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const sim = await controller.simulate();
      assert.equal(sim.branchSafe, true);
      assert.equal(sim.tasks[0]?.promptExists, true);

      const finalState = await controller.run();
      assert.equal(finalState.queueStatus, "completed");
      assert.equal(finalState.tasks["task-1"]?.state, "completed");
      assert.equal(finalState.tasks["task-1"]?.compactions, 1);
      assert.equal(finalState.tasks["task-1"]?.lastValidation?.reviewPassed, true);

      const implMetric = finalState.metrics.find((m) => m.kind === "implementation");
      const revMetric = finalState.metrics.find((m) => m.kind === "review");
      assert.ok(implMetric);
      assert.equal(implMetric.tokens.inputTokens, 150000);
      assert.equal(implMetric.tokens.cachedTokens, 1000);
      assert.equal(implMetric.tokens.reasoningTokens, 200);
      assert.ok(revMetric);
      assert.equal(revMetric.provider, "codex");
      assert.equal(revMetric.tokens.reasoningTokens, null); // unknown != 0
    } finally {
      await repo.cleanup();
    }
  });

  it("2. recupera fallo de compilación o pruebas guardando checkpoint y corrigiendo dentro del límite", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 75 }) }],
        exec: [
          {
            exitCode: 0,
            output: "First attempt",
            sessionId: "agy-conv-retry",
            writeFile: { path: "src/index.ts", content: "export const ok = false;\n" },
          },
          {
            exitCode: 0,
            output: "Fixed build error",
            sessionId: "agy-conv-retry",
            writeFile: { path: "src/index.ts", content: "export const ok = true;\n" },
          },
        ],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

      let buildCalls = 0;
      const customCheckRunner = async (check: AuthorizedCheckId): Promise<CheckExecutionResult> => {
        if (check === "npm_build") {
          buildCalls += 1;
          if (buildCalls === 1) {
            return {
              check,
              command: "npm run build",
              passed: false,
              exitCode: 2,
              terminationConfirmed: true,
              durationMs: 10,
              summary: "TS2322: Type mismatch in src/index.ts",
            };
          }
        }
        return await makePassingCheckRunner(129)(check);
      };

      const config = buildConfig(repo.repoRoot, {
        tasks: [
          {
            ...buildConfig(repo.repoRoot).tasks[0],
            independentReview: { enabled: false },
          },
        ],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({ repoRoot: repo.repoRoot, customCheckRunner }),
      });

      const state = await controller.run();
      assert.equal(state.queueStatus, "completed");
      assert.equal(state.tasks["task-1"]?.attempts, 2);
      assert.equal(state.tasks["task-1"]?.correctiveAttempts, 1);
      assert.ok(state.tasks["task-1"]?.lastCheckpointPath);
      const cpRaw = await readFile(state.tasks["task-1"]!.lastCheckpointPath!, "utf8");
      assert.match(cpRaw, /TS2322/);
    } finally {
      await repo.cleanup();
    }
  });

  it("3. permite pausar y reanudar la cola sin repetir tareas ya completadas", async () => {
    const repo = await createTempGitRepo();
    try {
      const logFile = join(repo.scenarioDir, "calls.jsonl");
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        logFile,
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 90 }) }],
        exec: [
          { exitCode: 0, output: "Task 1 done", sessionId: "s1" },
          { exitCode: 0, output: "Task 2 done", sessionId: "s2" },
        ],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

      const baseTask = buildConfig(repo.repoRoot).tasks[0]!;
      const config = buildConfig(repo.repoRoot, {
        tasks: [
          { ...baseTask, id: "task-1", independentReview: { enabled: false } },
          {
            ...baseTask,
            id: "task-2",
            name: "Second task",
            dependencies: ["task-1"],
            promptFile: "prompts/t2.md",
            independentReview: { enabled: false },
          },
        ],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      // Pause before starting, verify run() respects paused state.
      const paused = await controller.pause("Manual pause");
      assert.equal(paused.queueStatus, "paused");
      const stillPaused = await controller.run();
      assert.equal(stillPaused.queueStatus, "paused");

      // Resume and complete both tasks.
      const completed = await controller.resume();
      assert.equal(completed.queueStatus, "completed");
      assert.equal(completed.tasks["task-1"]?.attempts, 1);
      assert.equal(completed.tasks["task-2"]?.attempts, 1);

      // Resuming again must NOT re-execute completed tasks.
      const again = await controller.resume();
      assert.equal(again.tasks["task-1"]?.attempts, 1);
      assert.equal(again.tasks["task-2"]?.attempts, 1);
    } finally {
      await repo.cleanup();
    }
  });

  it("4 & 6. pauses on confirmed runtime exhaustion and resumes from checkpoint on the same provider", async () => {
    const repo = await createTempGitRepo();
    try {
      const codexLog = join(repo.scenarioDir, "codex-calls.jsonl");
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        logFile: join(repo.scenarioDir, "impl.jsonl"),
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 50 }) }],
        exec: [
          {
            exitCode: 1,
            error: { code: "insufficient_quota" },
          },
          { output: "Resumed after quota reset" },
        ],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", {
        logFile: codexLog,
        exec: [
          {
            exitCode: 0,
            output: "Completed from checkpoint on Codex",
            sessionId: "codex-fallback-1",
            writeFile: { path: "src/index.ts", content: "export const ok = true;\nexport const fb = 1;\n" },
          },
        ],
      });

      const config = buildConfig(repo.repoRoot, {
        tasks: [
          {
            ...buildConfig(repo.repoRoot).tasks[0],
            independentReview: { enabled: false },
          },
        ],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const state = await controller.run();
      assert.equal(state.queueStatus, "paused");
      assert.equal(state.tasks["task-1"]?.activeProvider, "antigravity");
      assert.equal(state.tasks["task-1"]?.providerSwitches, 0);
      assert.deepEqual(state.tasks["task-1"]?.switches, []);
      assert.ok(state.exhaustedProviders.includes("antigravity"));
      assert.ok(state.tasks["task-1"]?.lastCheckpointPath);
      const resumed = await controller.resume();
      assert.equal(resumed.queueStatus, "completed");
      assert.equal(resumed.tasks["task-1"]?.attempts, 2);
      assert.match(await readFile(join(repo.scenarioDir, "impl.jsonl"), "utf8"), /Continuation Checkpoint/);
      await assert.rejects(readFile(codexLog), { code: "ENOENT" });
    } finally {
      await repo.cleanup();
    }
  });

  it("5. declara cuota desconocida sin inventar porcentajes cuando las CLI no la reportan", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ plan: "unknown-format" }) }],
        exec: [{ exitCode: 0, output: "Worked with unknown quota" }],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

      const config = buildConfig(repo.repoRoot, {
        tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], independentReview: { enabled: false } }],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: { ...makeAdapters(agyScenario, codexScenario), codex: new CodexCliAdapter() },
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const quotas = await controller.checkQuotas();
      assert.equal(quotas.antigravity.status, "unknown");
      assert.equal(quotas.antigravity.remainingPercent, null);
      assert.equal(quotas.antigravity.paidCreditsUsed, "unknown");
      assert.equal(quotas.codex.status, "unknown");
      assert.equal(quotas.codex.remainingPercent, null);
      assert.equal(quotas.codex.paidCreditsUsed, "unknown");

      const state = await controller.run();
      assert.equal(state.queueStatus, "paused");
      assert.equal(state.tasks["task-1"]?.attempts, 0);
    } finally {
      await repo.cleanup();
    }
  });

  it("7. stops at the first exhausted provider without switching", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 0, exhausted: true }) }],
        exec: [],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", {
        exec: [{ exitCode: 1, error: "usage_limit_reached: quota exhausted" }],
      });

      const config = buildConfig(repo.repoRoot, {
        tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], independentReview: { enabled: false } }],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const state = await controller.run();
      assert.equal(state.queueStatus, "paused");
      assert.match(state.pauseReason ?? "", /exhausted/i);
      assert.deepEqual([...state.exhaustedProviders].sort(), ["antigravity"]);
      assert.equal(state.tasks["task-1"]?.providerSwitches, 0);
      assert.equal(state.tasks["task-1"]?.state, "pending");
    } finally {
      await repo.cleanup();
    }
  });

  it("8 & 12. detiene la tarea al alcanzar el límite de 2 correcciones y bloquea tareas dependientes", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [
          { exitCode: 0, output: "Attempt 1" },
          { exitCode: 0, output: "Attempt 2" },
          { exitCode: 0, output: "Attempt 3" },
        ],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

      const baseTask = buildConfig(repo.repoRoot).tasks[0]!;
      const config = buildConfig(repo.repoRoot, {
        tasks: [
          { ...baseTask, id: "task-1", maxCorrectiveAttempts: 2, independentReview: { enabled: false } },
          {
            ...baseTask,
            id: "task-2",
            name: "Dependent task",
            dependencies: ["task-1"],
            promptFile: "prompts/t2.md",
            independentReview: { enabled: false },
          },
        ],
      });

      const failingChecks = async (check: AuthorizedCheckId): Promise<CheckExecutionResult> => ({
        check,
        command: check,
        passed: check !== "npm_test",
        exitCode: check === "npm_test" ? 1 : 0,
        terminationConfirmed: true,
        durationMs: 5,
        summary: check === "npm_test" ? "Test assertion failed" : "ok",
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({ repoRoot: repo.repoRoot, customCheckRunner: failingChecks }),
      });

      const state = await controller.run();
      assert.equal(state.queueStatus, "failed");
      assert.equal(state.tasks["task-1"]?.state, "failed");
      assert.equal(state.tasks["task-1"]?.attempts, 3); // 1 initial + 2 corrective
      assert.equal(state.tasks["task-1"]?.correctiveAttempts, 2);
      assert.equal(state.tasks["task-2"]?.state, "blocked");
      assert.equal(state.tasks["task-2"]?.attempts, 0);
    } finally {
      await repo.cleanup();
    }
  });

  it("9. maneja timeout de proceso y guarda checkpoint sin dejar procesos colgados", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [{ hangMs: 5000, exitCode: 0, output: "Too late" }],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

      const config = buildConfig(repo.repoRoot, {
        tasks: [
          {
            ...buildConfig(repo.repoRoot).tasks[0],
            timeoutMs: 500,
            maxCorrectiveAttempts: 0,
            independentReview: { enabled: false },
          },
        ],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const state = await controller.run();
      assert.equal(state.tasks["task-1"]?.state, "failed");
      assert.equal(state.tasks["task-1"]?.lastFailureCategory, "timeout");
      assert.ok(state.tasks["task-1"]?.lastCheckpointPath);
    } finally {
      await repo.cleanup();
    }
  });

  it("10. soporta cancelación cooperativa mediante AbortSignal pausando la cola de forma segura", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [{ hangMs: 5000, exitCode: 0, output: "Never finishes" }],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });

      const config = buildConfig(repo.repoRoot, {
        tasks: [
          {
            ...buildConfig(repo.repoRoot).tasks[0],
            timeoutMs: 10000,
            independentReview: { enabled: false },
          },
        ],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const abort = new AbortController();
      const running = controller.run({ signal: abort.signal });
      const deadline = Date.now() + 4000;
      while (!await readFile(agyScenario + ".antigravity.count.exec", "utf8").catch(() => "")) {
        assert.ok(Date.now() < deadline);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      abort.abort();
      const state = await running;
      assert.equal(state.tasks["task-1"]?.attempts, 1);
      assert.equal(state.queueStatus, "paused");
      assert.equal(state.tasks["task-1"]?.state, "pending");
      assert.equal(state.tasks["task-1"]?.lastFailureCategory, "cancelled");
    } finally {
      await repo.cleanup();
    }
  });

  it("11. impide iniciar dos escritores simultáneos en memoria y mediante lockfile", async () => {
    const repo = await createTempGitRepo();
    try {
      const lockPath = join(repo.runtimeDir, "writer.lock");
      const lock1 = await acquireWriterLock(lockPath, "writer-1");
      await assert.rejects(
        () => acquireWriterLock(lockPath, "writer-2"),
        /Another writer is already active/,
      );
      await lock1.release();

      // Also verify concurrent run() calls on the same controller fail fast.
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [{ hangMs: 400, exitCode: 0, output: "Slow success" }],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
      const config = buildConfig(repo.repoRoot, {
        tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], independentReview: { enabled: false } }],
      });

      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });

      const firstRun = controller.run();
      await new Promise((r) => setTimeout(r, 80));
      await assert.rejects(() => controller.run(), /Another writer is already active/);
      const finalState = await firstRun;
      assert.equal(finalState.queueStatus, "completed");
    } finally {
      await repo.cleanup();
    }
  });

  it("13. rechaza resultados malformados de ambos adaptadores y distingue fallos de autenticación/seguridad", async () => {
    const repo = await createTempGitRepo();
    try {
      const agyMalformed = await writeScenario(repo.scenarioDir, "agy-bad", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [{ exitCode: 0, rawStdout: "NOT VALID JSON AT ALL" }],
      });
      const codexMalformed = await writeScenario(repo.scenarioDir, "codex-bad", {
        exec: [{ exitCode: 0, rawStdout: "plain text instead of jsonl\n" }],
      });

      const adapters = makeAdapters(agyMalformed, codexMalformed);
      const agyRes = await adapters.antigravity.execute({
        prompt: "hi",
        cwd: repo.repoRoot,
        model: "mock-neon",
        reasoningEffort: "medium",
        accessMode: "workspace-write",
        timeoutMs: 3000,
      });
      assert.equal(agyRes.ok, false);
      assert.equal(agyRes.failureCategory, "malformed_output");

      const codexRes = await adapters.codex.execute({
        prompt: "hi",
        cwd: repo.repoRoot,
        model: "mock-codex",
        reasoningEffort: "medium",
        accessMode: "read-only",
        timeoutMs: 3000,
      });
      assert.equal(codexRes.ok, false);
      assert.equal(codexRes.failureCategory, "malformed_output");

      // Auth failure must NOT trigger quota failover.
      const agyAuthFail = await writeScenario(repo.scenarioDir, "agy-auth", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [{ exitCode: 1, stderr: "401 Unauthorized: please login again" }],
      });
      const config = buildConfig(repo.repoRoot, {
        tasks: [{ ...buildConfig(repo.repoRoot).tasks[0], independentReview: { enabled: false } }],
      });
      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyAuthFail, codexMalformed),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });
      const state = await controller.run();
      assert.equal(state.tasks["task-1"]?.state, "failed");
      assert.equal(state.tasks["task-1"]?.lastFailureCategory, "auth_failure");
      assert.equal(state.tasks["task-1"]?.providerSwitches, 0);
    } finally {
      await repo.cleanup();
    }
  });

  it("14. aplica salvaguardas de seguridad: rechaza rama main, flags YOLO y cambios fuera de alcance", async () => {
    assert.throws(
      () => assertNoForbiddenCliArgs(["--sandbox", "--dangerously-skip-permissions"]),
      /Forbidden unsafe CLI argument/,
    );
    assert.throws(
      () => assertNoForbiddenCliArgs(["exec", "--dangerously-bypass-approvals-and-sandbox"]),
      /Forbidden unsafe CLI argument/,
    );

    const mainRepo = await createTempGitRepo("main");
    try {
      const agyScenario = await writeScenario(mainRepo.scenarioDir, "agy", { exec: [] });
      const codexScenario = await writeScenario(mainRepo.scenarioDir, "codex", { exec: [] });
      const config = buildConfig(mainRepo.repoRoot);
      const controller = new QueueController({
        repoRoot: mainRepo.repoRoot,
        runtimeDir: mainRepo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
      });
      await assert.rejects(() => controller.run(), /protected or detached branch/);
    } finally {
      await mainRepo.cleanup();
    }

    // Out-of-scope modification must fail independent validation.
    const repo = await createTempGitRepo();
    try {
      const agyScenario = await writeScenario(repo.scenarioDir, "agy", {
        usage: [{ exitCode: 0, stdout: JSON.stringify({ paidCreditsUsed: false, remainingPercent: 80 }) }],
        exec: [
          {
            exitCode: 0,
            output: "Touched README outside src/**",
            writeFile: { path: "README.md", content: "# Modified outside scope\n" },
          },
        ],
      });
      const codexScenario = await writeScenario(repo.scenarioDir, "codex", { exec: [] });
      const config = buildConfig(repo.repoRoot, {
        tasks: [
          {
            ...buildConfig(repo.repoRoot).tasks[0],
            maxCorrectiveAttempts: 0,
            independentReview: { enabled: false },
          },
        ],
      });
      const controller = new QueueController({
        repoRoot: repo.repoRoot,
        runtimeDir: repo.runtimeDir,
        config,
        adapters: makeAdapters(agyScenario, codexScenario),
        validator: new IndependentValidator({
          repoRoot: repo.repoRoot,
          customCheckRunner: makePassingCheckRunner(129),
        }),
      });
      const state = await controller.run();
      assert.equal(state.tasks["task-1"]?.state, "failed");
      assert.equal(state.tasks["task-1"]?.lastValidation?.scopeOk, false);
      assert.deepEqual(state.tasks["task-1"]?.lastValidation?.outOfScopeFiles, ["README.md"]);
    } finally {
      await repo.cleanup();
    }
  });
});
