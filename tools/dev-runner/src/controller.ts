// Queue controller orchestrating authorized tasks, single-writer locking, quota failover, checkpoints, and validation.

import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  Checkpoint,
  FailureCategory,
  ModelCatalogEntry,
  ProviderId,
  ProviderSwitchRecord,
  QueueConfig,
  QueueTaskConfig,
  QuotaReport,
  ReasoningEffort,
  RunnerState,
  TaskMetricsRecord,
  TaskRuntimeState,
} from "./types.js";
import type { CliAdapter } from "./adapters/types.js";
import { AntigravityCliAdapter } from "./adapters/antigravity.js";
import { CodexCliAdapter } from "./adapters/codex.js";
import {
  buildCheckpoint,
  buildExecutionPrompt,
  buildReadOnlyReviewPrompt,
  loadCheckpoint,
  saveCheckpoint,
} from "./checkpoint.js";
import { RunnerStateStore } from "./queue-store.js";
import {
  PROTECTED_RUNNER_PREFIXES,
  acquireWriterLock,
  assertNotNestedRunner,
  assertSafeBranch,
  snapshotFileHashes,
  truncateSafe,
} from "./security.js";
import { IndependentValidator, inspectGitWorkspace } from "./validator.js";

export interface QueueControllerOptions {
  readonly repoRoot: string;
  readonly runtimeDir: string;
  readonly config: QueueConfig;
  readonly adapters?: Readonly<Record<ProviderId, CliAdapter>>;
  readonly validator?: IndependentValidator;
  readonly checkTimeoutMs?: number;
}

export interface SimulationTaskPlan {
  readonly id: string;
  readonly name: string;
  readonly authorized: boolean;
  readonly state: string;
  readonly dependencies: readonly string[];
  readonly primaryProvider: ProviderId;
  readonly model: string;
  readonly cliModel: string;
  readonly reasoningEffort: ReasoningEffort;
  readonly fallbackProvider: ProviderId | null;
  readonly fallbackModel: string | null;
  readonly promptExists: boolean;
  readonly independentReview: boolean;
}

export interface SimulationReport {
  readonly queueName: string;
  readonly expectedBranch: string;
  readonly actualBranch: string;
  readonly branchSafe: boolean;
  readonly branchError: string | null;
  readonly tasks: readonly SimulationTaskPlan[];
}

export class QueueController {
  readonly #repoRoot: string;
  readonly #config: QueueConfig;
  readonly #store: RunnerStateStore;
  readonly #adapters: Readonly<Record<ProviderId, CliAdapter>>;
  readonly #validator: IndependentValidator;
  readonly #modelCatalog: ReadonlyMap<string, ModelCatalogEntry>;
  #activeRun = false;
  #activeAbortController: AbortController | null = null;

  constructor(options: QueueControllerOptions) {
    this.#repoRoot = resolve(options.repoRoot);
    this.#config = options.config;
    this.#store = new RunnerStateStore(resolve(options.runtimeDir));
    this.#adapters = options.adapters ?? {
      antigravity: new AntigravityCliAdapter(),
      codex: new CodexCliAdapter(),
    };
    this.#validator =
      options.validator ??
      new IndependentValidator({
        repoRoot: this.#repoRoot,
        ...(options.checkTimeoutMs !== undefined
          ? { checkTimeoutMs: options.checkTimeoutMs }
          : {}),
      });
    this.#modelCatalog = new Map(options.config.allowedModels.map((entry) => [entry.id, entry]));
  }

  async getStatus(): Promise<RunnerState> {
    return await this.#store.loadOrInit(this.#config);
  }

  async checkQuotas(): Promise<Readonly<Record<ProviderId, QuotaReport>>> {
    const [antigravity, codex] = await Promise.all([
      this.#adapters.antigravity.checkQuota(this.#repoRoot, this.#config.lowQuotaThresholdPercent),
      this.#adapters.codex.checkQuota(this.#repoRoot, this.#config.lowQuotaThresholdPercent),
    ]);
    return { antigravity, codex };
  }

  async simulate(): Promise<SimulationReport> {
    const state = await this.#store.loadOrInit(this.#config);
    const gitNow = await inspectGitWorkspace(this.#repoRoot);

    let branchSafe = true;
    let branchError: string | null = null;
    try {
      assertSafeBranch(gitNow.branch, this.#config.expectedBranch);
    } catch (err) {
      branchSafe = false;
      branchError = err instanceof Error ? err.message : String(err);
    }

    const tasks: SimulationTaskPlan[] = [];
    for (const task of this.#config.tasks) {
      const promptFull = resolve(this.#repoRoot, task.promptFile);
      const promptExists = await stat(promptFull)
        .then((info) => info.isFile())
        .catch(() => false);
      const modelEntry = this.#modelCatalog.get(task.model);
      const taskState = state.tasks[task.id]?.state ?? "pending";

      tasks.push({
        id: task.id,
        name: task.name,
        authorized: task.authorized,
        state: taskState,
        dependencies: task.dependencies,
        primaryProvider: task.primaryProvider,
        model: task.model,
        cliModel: modelEntry?.cliModel ?? task.model,
        reasoningEffort: task.reasoningEffort,
        fallbackProvider: task.fallbackProvider,
        fallbackModel: task.fallbackModel ?? null,
        promptExists,
        independentReview: task.independentReview.enabled,
      });
    }

    return {
      queueName: this.#config.name,
      expectedBranch: this.#config.expectedBranch,
      actualBranch: gitNow.branch,
      branchSafe,
      branchError,
      tasks,
    };
  }

  async pause(reason = "Paused by operator"): Promise<RunnerState> {
    if (this.#activeAbortController) {
      this.#activeAbortController.abort();
    }
    const state = await this.#store.loadOrInit(this.#config);
    const updated: RunnerState = {
      ...state,
      queueStatus: "paused",
      pauseReason: reason,
      updatedAt: new Date().toISOString(),
    };
    await this.#store.save(updated);
    return updated;
  }

  async resume(options: { readonly signal?: AbortSignal; readonly clearExhausted?: boolean } = {}): Promise<RunnerState> {
    const state = await this.#store.loadOrInit(this.#config);
    const now = new Date().toISOString();
    const updatedTasks: Record<string, TaskRuntimeState> = { ...state.tasks };

    for (const task of this.#config.tasks) {
      const current = updatedTasks[task.id];
      if (!current) {
        continue;
      }
      // Reset interrupted running/validating tasks to pending; never re-run completed tasks.
      if (current.state === "running" || current.state === "validating") {
        updatedTasks[task.id] = {
          ...current,
          state: "pending",
          updatedAt: now,
        };
      }
    }

    const resumedState: RunnerState = {
      ...state,
      queueStatus: "idle",
      pauseReason: null,
      exhaustedProviders: options.clearExhausted === false ? state.exhaustedProviders : [],
      tasks: updatedTasks,
      updatedAt: now,
    };
    await this.#store.save(resumedState);
    return await this.run({ ...(options.signal ? { signal: options.signal } : {}) });
  }

  async run(options: { readonly signal?: AbortSignal } = {}): Promise<RunnerState> {
    assertNotNestedRunner();
    if (this.#activeRun) {
      throw new Error("Another writer is already active in this controller instance.");
    }

    const gitPre = await inspectGitWorkspace(this.#repoRoot);
    assertSafeBranch(gitPre.branch, this.#config.expectedBranch);

    const lock = await acquireWriterLock(this.#store.lockPath, `queue:${this.#config.name}`);
    this.#activeRun = true;
    const internalAbort = new AbortController();
    this.#activeAbortController = internalAbort;

    const onExternalAbort = (): void => {
      internalAbort.abort();
    };
    if (options.signal) {
      if (options.signal.aborted) {
        internalAbort.abort();
      } else {
        options.signal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    try {
      let state = await this.#store.loadOrInit(this.#config);
      if (state.queueStatus === "paused") {
        return state;
      }

      state = await this.#updateQueueState(state, {
        queueStatus: "running",
        pauseReason: null,
      });

      const protectedPaths = PROTECTED_RUNNER_PREFIXES.filter((p) => !p.endsWith("/"));

      for (const task of this.#config.tasks) {
        if (internalAbort.signal.aborted) {
          state = await this.#updateQueueState(state, {
            queueStatus: "paused",
            pauseReason: "Cancelled by signal.",
          });
          return state;
        }

        const currentTaskState = state.tasks[task.id];
        if (!currentTaskState) {
          continue;
        }
        if (currentTaskState.state === "completed") {
          continue;
        }
        if (!task.authorized) {
          state = await this.#updateTaskState(state, task.id, {
            state: "blocked",
            lastError: "Task is not authorized for execution.",
          });
          continue;
        }
        if (currentTaskState.state === "failed") {
          continue;
        }

        // Check dependencies: do not advance if any dependency is not completed.
        const unmetDeps = task.dependencies.filter(
          (depId) => state.tasks[depId]?.state !== "completed",
        );
        if (unmetDeps.length > 0) {
          state = await this.#updateTaskState(state, task.id, {
            state: "blocked",
            lastError: `Blocked by unfinished or failed dependencies: ${unmetDeps.join(", ")}`,
          });
          continue;
        }

        state = await this.#executeTask(state, task, protectedPaths, internalAbort.signal);

        if (state.queueStatus === "paused") {
          return state;
        }
      }

      const taskStates = Object.values(state.tasks);
      const anyFailed = taskStates.some((t) => t.state === "failed");
      const allCompleted = taskStates.every((t) => t.state === "completed");

      state = await this.#updateQueueState(state, {
        queueStatus: allCompleted ? "completed" : anyFailed ? "failed" : "paused",
        pauseReason:
          allCompleted || anyFailed ? null : "Some tasks remain blocked or pending.",
      });
      return state;
    } finally {
      if (options.signal) {
        options.signal.removeEventListener("abort", onExternalAbort);
      }
      this.#activeAbortController = null;
      this.#activeRun = false;
      await lock.release();
    }
  }

  async #executeTask(
    initialState: RunnerState,
    task: QueueTaskConfig,
    protectedPaths: readonly string[],
    signal: AbortSignal,
  ): Promise<RunnerState> {
    let state = initialState;
    const specMarkdown = await readFile(resolve(this.#repoRoot, task.promptFile), "utf8");
    const preExistingGit = await inspectGitWorkspace(this.#repoRoot);
    const protectedHashesBefore = await snapshotFileHashes(this.#repoRoot, protectedPaths);

    let checkpoint: Checkpoint | null = null;
    const existingCpPath = state.tasks[task.id]?.lastCheckpointPath;
    if (existingCpPath) {
      checkpoint = await loadCheckpoint(existingCpPath).catch(() => null);
    }

    let correctiveInstructions: string[] = [];

    while (true) {
      if (signal.aborted) {
        state = await this.#saveTaskCheckpoint(state, task, preExistingGit.headCommit, preExistingGit.branch, {
          pendingWork: ["Resume interrupted task execution."],
          resultsAndErrors: ["Execution cancelled before next turn."],
        });
        return await this.#updateQueueState(state, {
          queueStatus: "paused",
          pauseReason: "Cancelled by signal.",
        });
      }

      const taskState = state.tasks[task.id]!;
      let activeProvider = taskState.activeProvider;
      let activeModel = taskState.activeModel;
      let activeEffort = taskState.activeReasoningEffort;
      let adapter = this.#adapters[activeProvider];

      // Pre-flight quota check.
      const quotaReport = await adapter.checkQuota(
        this.#repoRoot,
        this.#config.lowQuotaThresholdPercent,
      );

      if (quotaReport.status === "low") {
        state = await this.#saveTaskCheckpoint(state, task, preExistingGit.headCommit, preExistingGit.branch, {
          pendingWork: ["Complete task; provider quota is low."],
          resultsAndErrors: [`Low quota warning for ${activeProvider}: ${quotaReport.detail}`],
        });
        const cpPath = state.tasks[task.id]?.lastCheckpointPath;
        if (cpPath) {
          checkpoint = await loadCheckpoint(cpPath).catch(() => checkpoint);
        }
      }

      if (
        quotaReport.status === "exhausted" ||
        state.exhaustedProviders.includes(activeProvider)
      ) {
        const failover = await this.#handleQuotaExhaustion(
          state,
          task,
          activeProvider,
          quotaReport.detail,
          preExistingGit.headCommit,
          preExistingGit.branch,
        );
        state = failover.state;
        if (!failover.switched) {
          return state;
        }
        const cpPath = state.tasks[task.id]?.lastCheckpointPath;
        if (cpPath) {
          checkpoint = await loadCheckpoint(cpPath).catch(() => checkpoint);
        }
        const refreshed = state.tasks[task.id]!;
        activeProvider = refreshed.activeProvider;
        activeModel = refreshed.activeModel;
        activeEffort = refreshed.activeReasoningEffort;
        adapter = this.#adapters[activeProvider];
      }

      const cliModel = this.#resolveCliModel(activeModel);
      const nextAttempt = state.tasks[task.id]!.attempts + 1;

      state = await this.#updateTaskState(state, task.id, {
        state: "running",
        attempts: nextAttempt,
      });

      const prompt = buildExecutionPrompt({
        task,
        specMarkdown,
        checkpoint,
        correctiveInstructions,
      });

      const reuseSession = task.reuseSession !== false;
      const sessionIdForTurn = reuseSession ? state.tasks[task.id]!.sessionId : null;
      const turnStartedAt = new Date().toISOString();

      const execResult = await adapter.execute({
        prompt,
        cwd: this.#repoRoot,
        model: cliModel,
        reasoningEffort: activeEffort,
        accessMode: "workspace-write",
        timeoutMs: task.timeoutMs,
        sessionId: sessionIdForTurn,
        signal,
      });

      const turnFinishedAt = new Date().toISOString();

      // Update sessionId if returned.
      if (execResult.sessionId !== null) {
        state = await this.#updateTaskState(state, task.id, {
          sessionId: execResult.sessionId,
        });
      }

      // Optional compaction when context exceeds configured threshold and CLI supports it.
      let didCompact = false;
      const threshold = task.compactContextThresholdTokens;
      if (
        execResult.ok &&
        threshold !== undefined &&
        execResult.tokens.inputTokens !== null &&
        execResult.tokens.inputTokens >= threshold &&
        adapter.supportsCompaction &&
        execResult.sessionId !== null
      ) {
        const compactRes = await adapter.compactSession(
          this.#repoRoot,
          execResult.sessionId,
          30_000,
        );
        if (compactRes.compacted) {
          didCompact = true;
          state = await this.#updateTaskState(state, task.id, {
            compactions: state.tasks[task.id]!.compactions + 1,
          });
        }
      }

      // Handle cancellation.
      if (execResult.cancelled || execResult.failureCategory === "cancelled") {
        state = await this.#appendMetric(state, {
          taskId: task.id,
          attempt: nextAttempt,
          kind: "implementation",
          provider: activeProvider,
          model: activeModel,
          reasoningEffort: activeEffort,
          startedAt: turnStartedAt,
          finishedAt: turnFinishedAt,
          durationMs: execResult.durationMs,
          tokens: execResult.tokens,
          compactions: didCompact ? 1 : 0,
          providerSwitches: state.tasks[task.id]!.providerSwitches,
          failureCategory: "cancelled",
          validationPassed: null,
        });
        state = await this.#saveTaskCheckpoint(state, task, preExistingGit.headCommit, preExistingGit.branch, {
          pendingWork: ["Resume cancelled task from checkpoint."],
          resultsAndErrors: [execResult.errorMessage ?? "Execution cancelled."],
        });
        state = await this.#updateTaskState(state, task.id, {
          state: "pending",
          lastError: execResult.errorMessage ?? "Execution cancelled.",
          lastFailureCategory: "cancelled",
        });
        return await this.#updateQueueState(state, {
          queueStatus: "paused",
          pauseReason: "Execution cancelled.",
        });
      }

      // Handle confirmed runtime quota exhaustion -> checkpoint + 1x failover.
      if (!execResult.ok && execResult.failureCategory === "quota_exhausted") {
        state = await this.#appendMetric(state, {
          taskId: task.id,
          attempt: nextAttempt,
          kind: "implementation",
          provider: activeProvider,
          model: activeModel,
          reasoningEffort: activeEffort,
          startedAt: turnStartedAt,
          finishedAt: turnFinishedAt,
          durationMs: execResult.durationMs,
          tokens: execResult.tokens,
          compactions: 0,
          providerSwitches: state.tasks[task.id]!.providerSwitches,
          failureCategory: "quota_exhausted",
          validationPassed: null,
        });
        const failover = await this.#handleQuotaExhaustion(
          state,
          task,
          activeProvider,
          execResult.errorMessage ?? "Confirmed quota exhaustion during execution.",
          preExistingGit.headCommit,
          preExistingGit.branch,
        );
        state = failover.state;
        if (!failover.switched) {
          return state;
        }
        const cpPath = state.tasks[task.id]?.lastCheckpointPath;
        if (cpPath) {
          checkpoint = await loadCheckpoint(cpPath).catch(() => checkpoint);
        }
        continue;
      }

      // Handle non-retryable auth or security failures immediately.
      if (
        !execResult.ok &&
        (execResult.failureCategory === "auth_failure" ||
          execResult.failureCategory === "security_denial")
      ) {
        state = await this.#appendMetric(state, {
          taskId: task.id,
          attempt: nextAttempt,
          kind: "implementation",
          provider: activeProvider,
          model: activeModel,
          reasoningEffort: activeEffort,
          startedAt: turnStartedAt,
          finishedAt: turnFinishedAt,
          durationMs: execResult.durationMs,
          tokens: execResult.tokens,
          compactions: 0,
          providerSwitches: state.tasks[task.id]!.providerSwitches,
          failureCategory: execResult.failureCategory,
          validationPassed: null,
        });
        state = await this.#saveTaskCheckpoint(state, task, preExistingGit.headCommit, preExistingGit.branch, {
          pendingWork: ["Resolve authentication or security denial before retrying."],
          resultsAndErrors: [execResult.errorMessage ?? execResult.failureCategory],
        });
        return await this.#updateTaskState(state, task.id, {
          state: "failed",
          lastError: execResult.errorMessage ?? execResult.failureCategory,
          lastFailureCategory: execResult.failureCategory,
        });
      }

      // Handle execution errors, timeouts, or malformed output with corrective retry limit.
      if (!execResult.ok) {
        state = await this.#appendMetric(state, {
          taskId: task.id,
          attempt: nextAttempt,
          kind: "implementation",
          provider: activeProvider,
          model: activeModel,
          reasoningEffort: activeEffort,
          startedAt: turnStartedAt,
          finishedAt: turnFinishedAt,
          durationMs: execResult.durationMs,
          tokens: execResult.tokens,
          compactions: 0,
          providerSwitches: state.tasks[task.id]!.providerSwitches,
          failureCategory: execResult.failureCategory,
          validationPassed: null,
        });

        const errMsg = execResult.errorMessage ?? `Execution failed (${execResult.failureCategory}).`;
        state = await this.#saveTaskCheckpoint(state, task, preExistingGit.headCommit, preExistingGit.branch, {
          pendingWork: ["Retry after resolving execution failure."],
          resultsAndErrors: [errMsg],
        });
        const cpPath = state.tasks[task.id]?.lastCheckpointPath;
        if (cpPath) {
          checkpoint = await loadCheckpoint(cpPath).catch(() => checkpoint);
        }

        const correctiveUsed = state.tasks[task.id]!.correctiveAttempts;
        if (correctiveUsed >= task.maxCorrectiveAttempts) {
          return await this.#updateTaskState(state, task.id, {
            state: "failed",
            lastError: errMsg,
            lastFailureCategory: execResult.failureCategory,
          });
        }

        state = await this.#updateTaskState(state, task.id, {
          correctiveAttempts: correctiveUsed + 1,
          lastError: errMsg,
          lastFailureCategory: execResult.failureCategory,
        });
        correctiveInstructions = [
          `Previous execution failed (${execResult.failureCategory}): ${errMsg}`,
          "Return valid structured output and complete the specification safely.",
        ];
        continue;
      }

      // Agent reported success -> enter independent validation.
      state = await this.#updateTaskState(state, task.id, {
        state: "validating",
      });

      // Run optional independent read-only review via alternate provider.
      let reviewOutcome: { readonly passed: boolean; readonly summary: string } | null = null;
      if (task.independentReview.enabled && task.independentReview.provider && task.independentReview.model) {
        const reviewProvider = task.independentReview.provider;
        const reviewModel = task.independentReview.model;
        const reviewEffort = task.independentReview.reasoningEffort ?? "medium";
        const reviewAdapter = this.#adapters[reviewProvider];
        const gitBeforeReview = await inspectGitWorkspace(this.#repoRoot);
        const reviewStartedAt = new Date().toISOString();

        const reviewPrompt = buildReadOnlyReviewPrompt({
          task,
          specMarkdown,
          modifiedFiles: gitBeforeReview.dirtyFiles,
        });

        const reviewExec = await reviewAdapter.execute({
          prompt: reviewPrompt,
          cwd: this.#repoRoot,
          model: this.#resolveCliModel(reviewModel),
          reasoningEffort: reviewEffort,
          accessMode: "read-only",
          timeoutMs: task.timeoutMs,
          sessionId: null,
          signal,
        });

        const reviewFinishedAt = new Date().toISOString();
        const gitAfterReview = await inspectGitWorkspace(this.#repoRoot);
        const reviewModifiedFiles = gitAfterReview.dirtyFiles.filter(
          (f) => !gitBeforeReview.dirtyFiles.includes(f),
        );

        let reviewPassed = false;
        let reviewSummary = "";
        if (reviewModifiedFiles.length > 0) {
          reviewPassed = false;
          reviewSummary = `Read-only reviewer unexpectedly modified files: ${reviewModifiedFiles.join(", ")}`;
        } else if (!reviewExec.ok) {
          reviewPassed = false;
          reviewSummary = reviewExec.errorMessage ?? `Independent review failed (${reviewExec.failureCategory}).`;
        } else if (/VERDICT:\s*APPROVE/i.test(reviewExec.outputText)) {
          reviewPassed = true;
          reviewSummary = truncateSafe(reviewExec.outputText, 600);
        } else {
          reviewPassed = false;
          reviewSummary = truncateSafe(
            reviewExec.outputText || "Reviewer did not emit VERDICT: APPROVE.",
            600,
          );
        }

        reviewOutcome = { passed: reviewPassed, summary: reviewSummary };
        state = await this.#appendMetric(state, {
          taskId: task.id,
          attempt: nextAttempt,
          kind: "review",
          provider: reviewProvider,
          model: reviewModel,
          reasoningEffort: reviewEffort,
          startedAt: reviewStartedAt,
          finishedAt: reviewFinishedAt,
          durationMs: reviewExec.durationMs,
          tokens: reviewExec.tokens,
          compactions: 0,
          providerSwitches: 0,
          failureCategory: reviewExec.ok ? (reviewPassed ? "none" : "validation_failed") : reviewExec.failureCategory,
          validationPassed: reviewPassed,
        });
      }

      const validation = await this.#validator.validate({
        config: this.#config,
        task,
        preExistingDirtyFiles: preExistingGit.dirtyFiles,
        protectedHashesBefore,
        reviewResult: reviewOutcome,
      });

      state = await this.#appendMetric(state, {
        taskId: task.id,
        attempt: nextAttempt,
        kind: "implementation",
        provider: activeProvider,
        model: activeModel,
        reasoningEffort: activeEffort,
        startedAt: turnStartedAt,
        finishedAt: turnFinishedAt,
        durationMs: execResult.durationMs,
        tokens: execResult.tokens,
        compactions: didCompact ? 1 : 0,
        providerSwitches: state.tasks[task.id]!.providerSwitches,
        failureCategory: validation.passed ? "none" : "validation_failed",
        validationPassed: validation.passed,
      });

      if (validation.passed) {
        state = await this.#updateTaskState(state, task.id, {
          state: "completed",
          lastError: null,
          lastFailureCategory: "none",
          lastValidation: validation,
        });
        await this.#store.saveTaskResultSummary(task.id, {
          taskId: task.id,
          state: "completed",
          completedAt: new Date().toISOString(),
          provider: activeProvider,
          model: activeModel,
          reasoningEffort: activeEffort,
          attempts: state.tasks[task.id]!.attempts,
          validation,
        });
        return state;
      }

      // Validation failed -> save checkpoint and retry up to maxCorrectiveAttempts (default 2).
      const reasons =
        validation.failureReasons.length > 0
          ? validation.failureReasons
          : ["Independent validation failed."];

      state = await this.#saveTaskCheckpoint(state, task, preExistingGit.headCommit, preExistingGit.branch, {
        testsRun: validation.checks.map((c) => `${c.command}: ${c.passed ? "PASS" : "FAIL"}`),
        resultsAndErrors: reasons,
        pendingWork: ["Fix all independent validation failures."],
      });
      const cpPath = state.tasks[task.id]?.lastCheckpointPath;
      if (cpPath) {
        checkpoint = await loadCheckpoint(cpPath).catch(() => checkpoint);
      }

      const correctiveUsed = state.tasks[task.id]!.correctiveAttempts;
      if (correctiveUsed >= task.maxCorrectiveAttempts) {
        return await this.#updateTaskState(state, task.id, {
          state: "failed",
          lastError: reasons.join(" | "),
          lastFailureCategory: "validation_failed",
          lastValidation: validation,
        });
      }

      state = await this.#updateTaskState(state, task.id, {
        correctiveAttempts: correctiveUsed + 1,
        lastError: reasons.join(" | "),
        lastFailureCategory: "validation_failed",
        lastValidation: validation,
      });
      correctiveInstructions = [...reasons];
    }
  }

  async #handleQuotaExhaustion(
    initialState: RunnerState,
    task: QueueTaskConfig,
    exhaustedProvider: ProviderId,
    detail: string,
    baseCommit: string,
    branch: string,
  ): Promise<{ readonly state: RunnerState; readonly switched: boolean }> {
    let state = initialState;
    const exhaustedSet = new Set<ProviderId>(state.exhaustedProviders);
    exhaustedSet.add(exhaustedProvider);

    state = await this.#updateQueueState(state, {
      exhaustedProviders: [...exhaustedSet],
    });

    // Always save a checkpoint before transferring or pausing.
    state = await this.#saveTaskCheckpoint(state, task, baseCommit, branch, {
      pendingWork: ["Continue task from checkpoint on fallback provider or after quota reset."],
      resultsAndErrors: [`Confirmed quota exhaustion on ${exhaustedProvider}: ${detail}`],
    });

    const taskState = state.tasks[task.id]!;
    const fallbackProvider = task.fallbackProvider;
    const fallbackModel = task.fallbackModel;
    const fallbackEffort = task.fallbackReasoningEffort ?? "medium";

    if (
      fallbackProvider !== null &&
      fallbackModel !== undefined &&
      taskState.providerSwitches < 1 &&
      !exhaustedSet.has(fallbackProvider)
    ) {
      // Check fallback provider quota before switching.
      const fallbackQuota = await this.#adapters[fallbackProvider].checkQuota(
        this.#repoRoot,
        this.#config.lowQuotaThresholdPercent,
      );
      if (fallbackQuota.status === "exhausted") {
        exhaustedSet.add(fallbackProvider);
        state = await this.#updateTaskState(state, task.id, {
          state: "pending",
          lastError: `Both providers exhausted (${exhaustedProvider}, ${fallbackProvider}).`,
          lastFailureCategory: "quota_exhausted",
        });
        state = await this.#updateQueueState(state, {
          exhaustedProviders: [...exhaustedSet],
          queueStatus: "paused",
          pauseReason: "All authorized providers are exhausted.",
        });
        return { state, switched: false };
      }

      const switchRecord: ProviderSwitchRecord = {
        timestamp: new Date().toISOString(),
        fromProvider: exhaustedProvider,
        toProvider: fallbackProvider,
        fromModel: taskState.activeModel,
        toModel: fallbackModel,
        reason: `Confirmed quota exhaustion on ${exhaustedProvider}: ${truncateSafe(detail, 200)}`,
      };

      state = await this.#updateTaskState(state, task.id, {
        activeProvider: fallbackProvider,
        activeModel: fallbackModel,
        activeReasoningEffort: fallbackEffort,
        providerSwitches: taskState.providerSwitches + 1,
        sessionId: null,
        switches: [...taskState.switches, switchRecord],
        lastError: null,
        lastFailureCategory: "none",
      });
      return { state, switched: true };
    }

    // No authorized fallback available, fallback already exhausted, or 1-switch limit reached -> pause queue.
    const bothExhausted =
      fallbackProvider !== null &&
      exhaustedSet.has(task.primaryProvider) &&
      exhaustedSet.has(fallbackProvider);

    state = await this.#updateTaskState(state, task.id, {
      state: "pending",
      lastError: bothExhausted
        ? "Both primary and fallback providers are exhausted."
        : `Provider ${exhaustedProvider} exhausted and no further automatic switch is permitted.`,
      lastFailureCategory: "quota_exhausted",
    });

    state = await this.#updateQueueState(state, {
      queueStatus: "paused",
      pauseReason: bothExhausted
        ? "All authorized providers are exhausted."
        : `Quota exhausted on ${exhaustedProvider}; automatic provider switch limit reached or no fallback authorized.`,
    });
    return { state, switched: false };
  }

  async #saveTaskCheckpoint(
    state: RunnerState,
    task: QueueTaskConfig,
    baseCommit: string,
    branch: string,
    extra: {
      readonly technicalDecisions?: readonly string[];
      readonly completedWork?: readonly string[];
      readonly pendingWork?: readonly string[];
      readonly testsRun?: readonly string[];
      readonly resultsAndErrors?: readonly string[];
    },
  ): Promise<RunnerState> {
    const taskState = state.tasks[task.id]!;
    const gitNow = await inspectGitWorkspace(this.#repoRoot);
    const cp = buildCheckpoint({
      task,
      attempt: taskState.attempts,
      provider: taskState.activeProvider,
      model: taskState.activeModel,
      reasoningEffort: taskState.activeReasoningEffort,
      technicalDecisions: extra.technicalDecisions ?? [],
      modifiedFiles: gitNow.dirtyFiles,
      completedWork: extra.completedWork ?? [],
      pendingWork: extra.pendingWork ?? [],
      testsRun: extra.testsRun ?? [],
      resultsAndErrors: extra.resultsAndErrors ?? [],
      baseCommit,
      branch,
      sessionId: taskState.sessionId,
    });
    const filePath = await saveCheckpoint(this.#store.checkpointsDir, cp);
    return await this.#updateTaskState(state, task.id, {
      lastCheckpointPath: filePath,
    });
  }

  #resolveCliModel(modelId: string): string {
    const entry = this.#modelCatalog.get(modelId);
    if (!entry) {
      throw new Error(`Model "${modelId}" is not in allowedModels.`);
    }
    return entry.cliModel;
  }

  async #updateQueueState(
    state: RunnerState,
    patch: Partial<Pick<RunnerState, "queueStatus" | "pauseReason" | "exhaustedProviders">>,
  ): Promise<RunnerState> {
    const updated: RunnerState = {
      ...state,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.#store.save(updated);
    return updated;
  }

  async #updateTaskState(
    state: RunnerState,
    taskId: string,
    patch: Partial<Omit<TaskRuntimeState, "id">>,
  ): Promise<RunnerState> {
    const existing = state.tasks[taskId]!;
    const updatedTask: TaskRuntimeState = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const updated: RunnerState = {
      ...state,
      tasks: {
        ...state.tasks,
        [taskId]: updatedTask,
      },
      updatedAt: new Date().toISOString(),
    };
    await this.#store.save(updated);
    return updated;
  }

  async #appendMetric(state: RunnerState, metric: TaskMetricsRecord): Promise<RunnerState> {
    const updated: RunnerState = {
      ...state,
      metrics: [...state.metrics, metric],
      updatedAt: new Date().toISOString(),
    };
    await this.#store.save(updated);
    return updated;
  }
}

export type { FailureCategory };
