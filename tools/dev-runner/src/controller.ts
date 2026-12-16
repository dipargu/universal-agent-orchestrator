// Queue controller orchestrating authorized tasks, canonical single-writer locking, pause/resume, failover, and validation.

import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  Checkpoint,
  CheckpointValidationStatus,
  FailureCategory,
  ModelCatalogEntry,
  ObservableTokenMetrics,
  ProviderId,
  ProviderSwitchRecord,
  QueueConfig,
  QueueTaskConfig,
  QuotaReport,
  ReasoningEffort,
  RunnerState,
  TaskMetricsRecord,
  TaskRuntimeState,
  WorkspaceBaselineSnapshot,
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
  acquireWriterLock,
  assertNotNestedRunner,
  assertSafeBranch,
  assertSupportedPlatform,
  resolveCanonicalWriterLockPath,
  snapshotProtectedTree,
  truncateSafe,
  type WriterLockHandle,
} from "./security.js";
import {
  IndependentValidator,
  diffWorkspaceSnapshots,
  inspectGitWorkspace,
  parseReviewVerdict,
} from "./validator.js";

export interface QueueControllerOptions {
  readonly repoRoot: string;
  readonly runtimeDir: string;
  readonly config: QueueConfig;
  readonly adapters?: Readonly<Record<ProviderId, CliAdapter>>;
  readonly validator?: IndependentValidator;
  readonly checkTimeoutMs?: number;
  readonly pausePollIntervalMs?: number;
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
  readonly budgetGateOk: boolean;
  readonly budgetGateReason: string | null;
  readonly workingTreeClean: boolean;
  readonly dirtyFilesCount: number;
  readonly tasks: readonly SimulationTaskPlan[];
}

export interface RunOptions {
  readonly signal?: AbortSignal;
}

export interface ResumeOptions extends RunOptions {
  readonly clearExhausted?: boolean;
  readonly acknowledgeFailure?: boolean;
}

export class QueueController {
  readonly #repoRoot: string;
  readonly #config: QueueConfig;
  readonly #store: RunnerStateStore;
  readonly #adapters: Readonly<Record<ProviderId, CliAdapter>>;
  readonly #validator: IndependentValidator;
  readonly #modelCatalog: ReadonlyMap<string, ModelCatalogEntry>;
  readonly #pausePollIntervalMs: number;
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
    this.#pausePollIntervalMs = options.pausePollIntervalMs ?? 80;
  }

  async getStatus(): Promise<RunnerState> {
    const state = await this.#store.loadOrInit(this.#config, this.#repoRoot, {
      createIfMissing: false,
    });
    const pendingPause = await this.#store.readPauseRequest();
    if (pendingPause && state.queueStatus === "running") {
      return {
        ...state,
        pauseState: "requested",
        pauseReason: pendingPause.reason,
      };
    }
    return state;
  }

  async checkQuotas(): Promise<Readonly<Record<ProviderId, QuotaReport>>> {
    const [antigravity, codex] = await Promise.all([
      this.#adapters.antigravity.checkQuota(this.#repoRoot, this.#config.lowQuotaThresholdPercent),
      this.#adapters.codex.checkQuota(this.#repoRoot, this.#config.lowQuotaThresholdPercent),
    ]);
    return { antigravity, codex };
  }

  async simulate(): Promise<SimulationReport> {
    const state = await this.#store.loadOrInit(this.#config, this.#repoRoot, {
      createIfMissing: false,
    });

    let actualBranch = "";
    let branchSafe = true;
    let branchError: string | null = null;
    let workingTreeClean = false;
    let dirtyFilesCount = 0;

    try {
      const gitNow = await inspectGitWorkspace(this.#repoRoot);
      actualBranch = gitNow.branch;
      dirtyFilesCount = gitNow.dirtyFiles.length;
      workingTreeClean = dirtyFilesCount === 0;
      assertSafeBranch(gitNow.branch, this.#config.expectedBranch);
    } catch (err) {
      branchSafe = false;
      branchError = err instanceof Error ? err.message : String(err);
    }

    const budgetCheck = this.#evaluateBudgetGate();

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
      actualBranch,
      branchSafe,
      branchError,
      budgetGateOk: budgetCheck.ok,
      budgetGateReason: budgetCheck.reason,
      workingTreeClean,
      dirtyFilesCount,
      tasks,
    };
  }

  async pause(reason = "Paused by operator"): Promise<RunnerState> {
    const cleanReason = reason.trim() || "Paused by operator";
    // Always persist the out-of-band pause request first so an active writer cannot miss it.
    await this.#store.writePauseRequest(cleanReason);

    if (this.#activeAbortController) {
      this.#activeAbortController.abort();
    }

    const lockPath = await resolveCanonicalWriterLockPath(this.#repoRoot);
    let lock: WriterLockHandle | null = null;
    try {
      lock = await acquireWriterLock(lockPath, `pause:${this.#config.name}`, this.#repoRoot);
    } catch {
      // Another writer owns the lock: do not mutate state.json; return requested pause status.
      const snapshot = await this.#store.loadOrInit(this.#config, this.#repoRoot, {
        createIfMissing: false,
      });
      return {
        ...snapshot,
        pauseState: "requested",
        pauseReason: cleanReason,
      };
    }

    try {
      const state = await this.#store.loadOrInit(this.#config, this.#repoRoot);
      const updated = await this.#updateQueueState(state, {
        queueStatus: "paused",
        pauseState: "confirmed",
        pauseReason: cleanReason,
      });
      await this.#store.clearPauseRequest();
      return updated;
    } finally {
      await lock.release();
    }
  }

  async resume(options: ResumeOptions = {}): Promise<RunnerState> {
    return await this.#runWithLock({ ...options, isResume: true });
  }

  async run(options: RunOptions = {}): Promise<RunnerState> {
    return await this.#runWithLock({ ...options, isResume: false });
  }

  async #runWithLock(options: ResumeOptions & { readonly isResume: boolean }): Promise<RunnerState> {
    assertNotNestedRunner();
    assertSupportedPlatform();

    const budgetCheck = this.#evaluateBudgetGate();
    if (!budgetCheck.ok) {
      throw new Error(budgetCheck.reason ?? "Budget policy gate blocked execution.");
    }

    if (this.#activeRun) {
      throw new Error("Another writer is already active in this controller instance.");
    }

    const gitPre = await inspectGitWorkspace(this.#repoRoot);
    assertSafeBranch(gitPre.branch, this.#config.expectedBranch);

    const lockPath = await resolveCanonicalWriterLockPath(this.#repoRoot);
    const lock = await acquireWriterLock(lockPath, `queue:${this.#config.name}`, this.#repoRoot);
    this.#activeRun = true;
    const internalAbort = new AbortController();
    this.#activeAbortController = internalAbort;

    let externalPauseReason: string | null = null;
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

    // Clear stale pause request when explicitly resuming; otherwise honor pending pause request.
    if (options.isResume) {
      await this.#store.clearPauseRequest();
    }

    const pausePoller = setInterval(() => {
      if (internalAbort.signal.aborted) {
        return;
      }
      void this.#store
        .readPauseRequest()
        .then((req) => {
          if (req && !internalAbort.signal.aborted) {
            externalPauseReason = req.reason;
            internalAbort.abort();
          }
        })
        .catch(() => undefined);
    }, this.#pausePollIntervalMs);
    pausePoller.unref?.();

    try {
      let state = await this.#store.loadOrInit(this.#config, this.#repoRoot);

      if (options.isResume) {
        if (
          (state.queueStatus === "failed" || state.requiresManualDecision) &&
          options.acknowledgeFailure !== true
        ) {
          throw new Error(
            "Queue is stopped after a definitive failure or manual-decision gate; resolve workspace issues and pass acknowledgeFailure=true to resume.",
          );
        }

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

        state = {
          ...state,
          queueStatus: "idle",
          pauseState: "none",
          pauseReason: null,
          requiresManualDecision: false,
          exhaustedProviders: options.clearExhausted === false ? state.exhaustedProviders : [],
          tasks: updatedTasks,
          updatedAt: now,
        };
        await this.#store.save(state);
      } else {
        if (state.queueStatus === "paused") {
          return state;
        }
        if (state.queueStatus === "failed" || state.requiresManualDecision) {
          throw new Error(
            "Queue is stopped after a definitive failure; inspect pending changes and use resume with manual acknowledgement.",
          );
        }
        const pendingPause = await this.#store.readPauseRequest();
        if (pendingPause) {
          state = await this.#updateQueueState(state, {
            queueStatus: "paused",
            pauseState: "confirmed",
            pauseReason: pendingPause.reason,
          });
          await this.#store.clearPauseRequest();
          return state;
        }
      }

      // Enforce clean working tree on fresh run; verify baseline continuity on resume.
      state = await this.#verifyAndEstablishBaseline(state, gitPre);

      state = await this.#updateQueueState(state, {
        queueStatus: "running",
        pauseState: "none",
        pauseReason: null,
      });

      for (const task of this.#config.tasks) {
        if (internalAbort.signal.aborted) {
          return await this.#confirmPause(
            state,
            externalPauseReason ?? "Cancelled by signal.",
          );
        }

        const currentTaskState = state.tasks[task.id];
        if (!currentTaskState || currentTaskState.state === "completed") {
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
          // B05: Never advance past a failed task.
          state = await this.#blockRemainingDependentTasks(state, task.id);
          return await this.#updateQueueState(state, {
            queueStatus: "failed",
            pauseState: "none",
            pauseReason: currentTaskState.lastError ?? `Task "${task.id}" failed.`,
            requiresManualDecision: true,
          });
        }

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

        state = await this.#executeTask(
          state,
          task,
          internalAbort.signal,
          lock,
          () => externalPauseReason,
        );

        if (state.queueStatus === "paused") {
          await this.#store.clearPauseRequest();
          return state;
        }

        if (state.tasks[task.id]?.state === "failed" || state.queueStatus === "failed") {
          // B05: Stop the entire queue immediately on any definitive task failure (even for independent tasks).
          state = await this.#blockRemainingDependentTasks(state, task.id);
          return await this.#updateQueueState(state, {
            queueStatus: "failed",
            pauseState: "none",
            pauseReason:
              state.tasks[task.id]?.lastError ?? `Definitive failure in task "${task.id}".`,
            requiresManualDecision: true,
          });
        }
      }

      const taskStates = Object.values(state.tasks);
      const anyFailed = taskStates.some((t) => t.state === "failed");
      const allCompleted = taskStates.every((t) => t.state === "completed");

      return await this.#updateQueueState(state, {
        queueStatus: allCompleted ? "completed" : anyFailed ? "failed" : "paused",
        pauseState: allCompleted || anyFailed ? "none" : "confirmed",
        pauseReason:
          allCompleted || anyFailed ? null : "Some tasks remain blocked or pending.",
        requiresManualDecision: anyFailed,
      });
    } finally {
      clearInterval(pausePoller);
      if (options.signal) {
        options.signal.removeEventListener("abort", onExternalAbort);
      }
      this.#activeAbortController = null;
      this.#activeRun = false;
      await lock.release();
    }
  }

  #evaluateBudgetGate(): { readonly ok: boolean; readonly reason: string | null } {
    const bp = this.#config.budgetPolicy;
    if (bp.additionalBudgetEur !== 0 || bp.allowPaidCredits !== false) {
      return {
        ok: false,
        reason: "Additional budget must remain 0 EUR and paid credits must remain disabled.",
      };
    }
    if (!bp.ownerVerifiedBillingSettings) {
      return {
        ok: false,
        reason:
          "Execution blocked by 0 EUR budget gate: owner must externally verify provider billing/subscription settings (no paid credits, no auto-billing) and set budgetPolicy.ownerVerifiedBillingSettings=true.",
      };
    }
    return { ok: true, reason: null };
  }

  async #verifyAndEstablishBaseline(
    state: RunnerState,
    gitPre: Awaited<ReturnType<typeof inspectGitWorkspace>>,
  ): Promise<RunnerState> {
    if (state.validatedBaseline === null) {
      if (gitPre.dirtyFiles.length > 0) {
        throw new Error(
          `Refusing to start a new run on a dirty working tree (${gitPre.dirtyFiles.length} modified/untracked file(s): ${gitPre.dirtyFiles.slice(0, 5).join(", ")}). Commit, stash, or clean owner changes first.`,
        );
      }
      return await this.#updateQueueState(state, {
        validatedBaseline: gitPre.baseline,
      });
    }

    if (gitPre.headCommit !== state.validatedBaseline.headCommit) {
      throw new Error(
        `Repository HEAD changed since last validated baseline (expected ${state.validatedBaseline.headCommit}, got ${gitPre.headCommit}).`,
      );
    }

    // Check if an interrupted task has a valid checkpoint; if not, working tree must match validatedBaseline.
    const hasResumableCheckpointTask = Object.values(state.tasks).some(
      (t) => t.state === "pending" && t.lastCheckpointPath !== null,
    );
    if (!hasResumableCheckpointTask) {
      const unexpectedDiff = diffWorkspaceSnapshots(state.validatedBaseline, gitPre.baseline);
      if (unexpectedDiff.changedFiles.length > 0) {
        throw new Error(
          `Unexpected workspace modifications detected relative to validated baseline: ${unexpectedDiff.changedFiles.join(", ")}.`,
        );
      }
    }

    return state;
  }

  async #executeTask(
    initialState: RunnerState,
    task: QueueTaskConfig,
    signal: AbortSignal,
    lock: WriterLockHandle,
    getExternalPauseReason: () => string | null,
  ): Promise<RunnerState> {
    let state = initialState;
    const specMarkdown = await readFile(resolve(this.#repoRoot, task.promptFile), "utf8");
    const taskStateInit = state.tasks[task.id]!;

    // Preserve the task's original baseline across resumes; otherwise snapshot current validated workspace.
    let taskBaseline: WorkspaceBaselineSnapshot;
    if (taskStateInit.baselineSnapshot !== null) {
      taskBaseline = taskStateInit.baselineSnapshot;
    } else {
      const gitStart = await inspectGitWorkspace(this.#repoRoot, signal);
      taskBaseline = gitStart.baseline;
      state = await this.#updateTaskState(state, task.id, {
        baselineSnapshot: taskBaseline,
      });
    }

    // Strict checkpoint validation on resume: never silently discard a corrupted or incompatible checkpoint.
    let checkpoint: Checkpoint | null = null;
    const existingCpPath = state.tasks[task.id]?.lastCheckpointPath;
    if (existingCpPath) {
      checkpoint = await loadCheckpoint(existingCpPath, {
        checkpointsDir: this.#store.checkpointsDir,
        queueName: this.#config.name,
        taskId: task.id,
        taskSpecSha256: taskStateInit.taskSpecSha256,
        promptSha256: taskStateInit.promptSha256,
      });
      // Restore original baseline from checkpoint if present.
      taskBaseline = checkpoint.baselineSnapshot;
    }

    const protectedHashesBefore = await snapshotProtectedTree(this.#repoRoot);
    let correctiveInstructions: string[] = [];

    while (true) {
      if (signal.aborted) {
        const reason = getExternalPauseReason() ?? "Cancelled by signal.";
        state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Resume interrupted task execution."],
          resultsAndErrors: [reason],
        });
        return await this.#confirmPause(state, reason);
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

      if (quotaReport.paidCreditsUsed === "confirmed_used") {
        const msg = `Blocked: provider ${activeProvider} reported confirmed paid credits usage.`;
        state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Verify provider billing configuration before resuming."],
          resultsAndErrors: [msg],
        });
        return await this.#confirmPause(state, msg, true);
      }

      if (quotaReport.status === "low") {
        const saved = await this.#saveAndLoadCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Complete task; provider quota is low."],
          resultsAndErrors: [`Low quota warning for ${activeProvider}: ${quotaReport.detail}`],
        });
        state = saved.state;
        checkpoint = saved.checkpoint;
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
          taskBaseline,
        );
        state = failover.state;
        if (!failover.switched) {
          return state;
        }
        checkpoint = failover.checkpoint ?? checkpoint;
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

      if (!execResult.terminationConfirmed) {
        return await this.#handleUnconfirmedTermination(
          state,
          task,
          taskBaseline,
          lock,
          `Implementation process (${activeProvider}) termination could not be confirmed.`,
        );
      }

      if (execResult.sessionId !== null) {
        state = await this.#updateTaskState(state, task.id, {
          sessionId: execResult.sessionId,
        });
      }

      // Optional proactive compaction when context exceeds configured threshold and CLI supports it.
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
          signal,
        );
        if (compactRes.terminationConfirmed === false) {
          return await this.#handleUnconfirmedTermination(
            state,
            task,
            taskBaseline,
            lock,
            `Compaction process (${activeProvider}) termination could not be confirmed.`,
          );
        }
        if (compactRes.cancelled) {
          const reason = getExternalPauseReason() ?? "Cancelled during compaction.";
          state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
            pendingWork: ["Resume task after cancelled compaction."],
            resultsAndErrors: [reason],
          });
          state = await this.#updateTaskState(state, task.id, {
            state: "pending",
            lastError: reason,
            lastFailureCategory: "cancelled",
          });
          return await this.#confirmPause(state, reason);
        }
        if (compactRes.compacted) {
          didCompact = true;
          state = await this.#updateTaskState(state, task.id, {
            compactions: state.tasks[task.id]!.compactions + 1,
          });
        }
      }

      const recordImplMetric = async (
        failureCategory: FailureCategory,
        validationPassed: boolean | null,
      ): Promise<void> => {
        state = await this.#recordAttemptMetric(state, {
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
          failureCategory,
          validationPassed,
        });
      };

      // Handle cancellation / pause request.
      if (execResult.cancelled || execResult.failureCategory === "cancelled") {
        await recordImplMetric("cancelled", null);
        const reason = getExternalPauseReason() ?? execResult.errorMessage ?? "Execution cancelled.";
        state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Resume cancelled task from checkpoint."],
          resultsAndErrors: [reason],
        });
        state = await this.#updateTaskState(state, task.id, {
          state: "pending",
          lastError: reason,
          lastFailureCategory: "cancelled",
        });
        return await this.#confirmPause(state, reason);
      }

      // Handle confirmed runtime quota exhaustion -> checkpoint + at most 1x failover.
      if (!execResult.ok && execResult.failureCategory === "quota_exhausted") {
        await recordImplMetric("quota_exhausted", null);
        const failover = await this.#handleQuotaExhaustion(
          state,
          task,
          activeProvider,
          execResult.errorMessage ?? "Confirmed quota exhaustion during execution.",
          taskBaseline,
        );
        state = failover.state;
        if (!failover.switched) {
          return state;
        }
        checkpoint = failover.checkpoint ?? checkpoint;
        continue;
      }

      // Handle context exhaustion -> compact (Antigravity) or fresh session from checkpoint (Codex); NEVER switch provider.
      if (!execResult.ok && execResult.failureCategory === "context_exhausted") {
        await recordImplMetric("context_exhausted", null);
        const errMsg = execResult.errorMessage ?? "Context window exhausted.";
        const saved = await this.#saveAndLoadCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Continue task with reduced context from checkpoint."],
          resultsAndErrors: [errMsg],
        });
        state = saved.state;
        checkpoint = saved.checkpoint;

        const recoveriesUsed = state.tasks[task.id]!.contextRecoveries;
        const maxRecoveries = Math.max(1, task.maxCorrectiveAttempts);
        if (recoveriesUsed >= maxRecoveries) {
          return await this.#updateTaskState(state, task.id, {
            state: "failed",
            lastError: `Context exhaustion recovery limit (${maxRecoveries}) reached: ${errMsg}`,
            lastFailureCategory: "context_exhausted",
          });
        }

        let compacted = false;
        const currentSession = state.tasks[task.id]!.sessionId;
        if (adapter.supportsCompaction && currentSession !== null) {
          const compactRes = await adapter.compactSession(
            this.#repoRoot,
            currentSession,
            30_000,
            signal,
          );
          if (compactRes.terminationConfirmed === false) {
            return await this.#handleUnconfirmedTermination(
              state,
              task,
              taskBaseline,
              lock,
              `Context-recovery compaction process (${activeProvider}) termination could not be confirmed.`,
            );
          }
          if (compactRes.cancelled) {
            const reason = getExternalPauseReason() ?? "Cancelled during context recovery compaction.";
            state = await this.#updateTaskState(state, task.id, {
              state: "pending",
              lastError: reason,
              lastFailureCategory: "cancelled",
            });
            return await this.#confirmPause(state, reason);
          }
          compacted = compactRes.compacted;
        }

        state = await this.#updateTaskState(state, task.id, {
          contextRecoveries: recoveriesUsed + 1,
          compactions: state.tasks[task.id]!.compactions + (compacted ? 1 : 0),
          // If compaction is unavailable or failed, clear sessionId to start a fresh session from checkpoint.
          sessionId: compacted ? currentSession : null,
          lastError: errMsg,
          lastFailureCategory: "context_exhausted",
        });
        correctiveInstructions = [
          "Previous session hit context limits. Continue strictly from the checkpoint without losing original requirements.",
        ];
        continue;
      }

      // Handle non-retryable auth or security failures immediately (never switch provider).
      if (
        !execResult.ok &&
        (execResult.failureCategory === "auth_failure" ||
          execResult.failureCategory === "security_denial")
      ) {
        await recordImplMetric(execResult.failureCategory, null);
        const errMsg = execResult.errorMessage ?? execResult.failureCategory;
        state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Resolve authentication or security denial before retrying."],
          resultsAndErrors: [errMsg],
        });
        return await this.#updateTaskState(state, task.id, {
          state: "failed",
          lastError: errMsg,
          lastFailureCategory: execResult.failureCategory,
        });
      }

      // Handle rate_limited, execution_error, timeout, or malformed_output within corrective retry limit (never switch provider).
      if (!execResult.ok) {
        await recordImplMetric(execResult.failureCategory, null);
        const errMsg = execResult.errorMessage ?? `Execution failed (${execResult.failureCategory}).`;
        const saved = await this.#saveAndLoadCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Retry after resolving execution failure."],
          resultsAndErrors: [errMsg],
        });
        state = saved.state;
        checkpoint = saved.checkpoint;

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
      if (
        task.independentReview.enabled &&
        task.independentReview.provider &&
        task.independentReview.model
      ) {
        const reviewResult = await this.#runIndependentReview(
          state,
          task,
          specMarkdown,
          nextAttempt,
          taskBaseline,
          signal,
          lock,
          getExternalPauseReason,
        );
        state = reviewResult.state;
        if (reviewResult.paused) {
          return state;
        }
        reviewOutcome = reviewResult.outcome;
      }

      if (signal.aborted) {
        const reason = getExternalPauseReason() ?? "Cancelled before independent validation.";
        state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Re-run independent validation on resume."],
          resultsAndErrors: [reason],
        });
        state = await this.#updateTaskState(state, task.id, {
          state: "pending",
          lastError: reason,
          lastFailureCategory: "cancelled",
        });
        return await this.#confirmPause(state, reason);
      }

      const validation = await this.#validator.validate({
        config: this.#config,
        task,
        taskBaseline,
        protectedHashesBefore,
        reviewResult: reviewOutcome,
        signal,
      });

      if (signal.aborted) {
        const reason = getExternalPauseReason() ?? "Cancelled during independent validation.";
        state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
          pendingWork: ["Re-run independent validation on resume."],
          resultsAndErrors: [reason],
        });
        state = await this.#updateTaskState(state, task.id, {
          state: "pending",
          lastError: reason,
          lastFailureCategory: "cancelled",
        });
        return await this.#confirmPause(state, reason);
      }

      await recordImplMetric(validation.passed ? "none" : "validation_failed", validation.passed);

      if (validation.passed) {
        // Update validatedBaseline so validated changes persist cleanly into subsequent tasks without auto-commits.
        const postTaskGit = await inspectGitWorkspace(this.#repoRoot);
        state = await this.#updateQueueState(state, {
          validatedBaseline: postTaskGit.baseline,
        });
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

      // Validation failed -> save checkpoint and retry up to maxCorrectiveAttempts (max 2).
      const reasons =
        validation.failureReasons.length > 0
          ? validation.failureReasons
          : ["Independent validation failed."];

      const saved = await this.#saveAndLoadCheckpoint(state, task, taskBaseline, "failed", {
        testsRun: validation.checks.map((c) => `${c.command}: ${c.passed ? "PASS" : "FAIL"}`),
        resultsAndErrors: reasons,
        pendingWork: ["Fix all independent validation failures."],
      });
      state = saved.state;
      checkpoint = saved.checkpoint;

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

  async #runIndependentReview(
    initialState: RunnerState,
    task: QueueTaskConfig,
    specMarkdown: string,
    attempt: number,
    taskBaseline: WorkspaceBaselineSnapshot,
    signal: AbortSignal,
    lock: WriterLockHandle,
    getExternalPauseReason: () => string | null,
  ): Promise<{
    readonly state: RunnerState;
    readonly paused: boolean;
    readonly outcome: { readonly passed: boolean; readonly summary: string } | null;
  }> {
    let state = initialState;
    const reviewProvider = task.independentReview.provider!;
    const reviewModel = task.independentReview.model!;
    const reviewEffort = task.independentReview.reasoningEffort ?? "medium";
    const reviewAdapter = this.#adapters[reviewProvider];

    const gitBeforeReview = await inspectGitWorkspace(this.#repoRoot, signal);
    const taskChangedForReview = diffWorkspaceSnapshots(
      taskBaseline,
      gitBeforeReview.baseline,
    ).changedFiles;
    const reviewStartedAt = new Date().toISOString();

    const reviewPrompt = buildReadOnlyReviewPrompt({
      task,
      specMarkdown,
      modifiedFiles: taskChangedForReview,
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

    if (!reviewExec.terminationConfirmed) {
      state = await this.#handleUnconfirmedTermination(
        state,
        task,
        taskBaseline,
        lock,
        `Independent review process (${reviewProvider}) termination could not be confirmed.`,
      );
      return { state, paused: true, outcome: null };
    }

    if (reviewExec.cancelled || reviewExec.failureCategory === "cancelled") {
      const reason = getExternalPauseReason() ?? "Cancelled during independent review.";
      state = await this.#recordAttemptMetric(state, {
        taskId: task.id,
        attempt,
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
        failureCategory: "cancelled",
        validationPassed: null,
      });
      state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "not_run", {
        pendingWork: ["Re-run independent review and validation on resume."],
        resultsAndErrors: [reason],
      });
      state = await this.#updateTaskState(state, task.id, {
        state: "pending",
        lastError: reason,
        lastFailureCategory: "cancelled",
      });
      state = await this.#confirmPause(state, reason);
      return { state, paused: true, outcome: null };
    }

    const gitAfterReview = await inspectGitWorkspace(this.#repoRoot);
    const reviewDiff = diffWorkspaceSnapshots(gitBeforeReview.baseline, gitAfterReview.baseline);

    let reviewPassed = false;
    let reviewSummary = "";
    if (reviewDiff.changedFiles.length > 0) {
      reviewPassed = false;
      reviewSummary = `Read-only reviewer unexpectedly modified files: ${reviewDiff.changedFiles.join(", ")}`;
    } else if (!reviewExec.ok) {
      reviewPassed = false;
      reviewSummary =
        reviewExec.errorMessage ?? `Independent review failed (${reviewExec.failureCategory}).`;
    } else {
      const verdict = parseReviewVerdict(reviewExec.outputText);
      if (!verdict.valid) {
        reviewPassed = false;
        reviewSummary = `Invalid review verdict format: ${verdict.reason}`;
      } else {
        reviewPassed = verdict.approved;
        reviewSummary = truncateSafe(reviewExec.outputText, 600);
      }
    }

    state = await this.#recordAttemptMetric(state, {
      taskId: task.id,
      attempt,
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
      failureCategory: reviewExec.ok
        ? reviewPassed
          ? "none"
          : "validation_failed"
        : reviewExec.failureCategory,
      validationPassed: reviewPassed,
    });

    return {
      state,
      paused: false,
      outcome: { passed: reviewPassed, summary: reviewSummary },
    };
  }

  async #handleQuotaExhaustion(
    initialState: RunnerState,
    task: QueueTaskConfig,
    exhaustedProvider: ProviderId,
    detail: string,
    taskBaseline: WorkspaceBaselineSnapshot,
  ): Promise<{
    readonly state: RunnerState;
    readonly switched: boolean;
    readonly checkpoint: Checkpoint | null;
  }> {
    let state = initialState;
    const exhaustedSet = new Set<ProviderId>(state.exhaustedProviders);
    exhaustedSet.add(exhaustedProvider);

    state = await this.#updateQueueState(state, {
      exhaustedProviders: [...exhaustedSet],
    });

    const saved = await this.#saveAndLoadCheckpoint(state, task, taskBaseline, "not_run", {
      pendingWork: ["Continue task from checkpoint on fallback provider or after quota reset."],
      resultsAndErrors: [`Confirmed quota exhaustion on ${exhaustedProvider}: ${detail}`],
    });
    state = saved.state;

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
      const fallbackQuota = await this.#adapters[fallbackProvider].checkQuota(
        this.#repoRoot,
        this.#config.lowQuotaThresholdPercent,
      );
      if (fallbackQuota.paidCreditsUsed === "confirmed_used") {
        state = await this.#confirmPause(
          state,
          `Fallback provider ${fallbackProvider} reported confirmed paid credits usage.`,
          true,
        );
        return { state, switched: false, checkpoint: saved.checkpoint };
      }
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
          pauseState: "confirmed",
          pauseReason: "All authorized providers are exhausted.",
        });
        return { state, switched: false, checkpoint: saved.checkpoint };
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
      return { state, switched: true, checkpoint: saved.checkpoint };
    }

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
      pauseState: "confirmed",
      pauseReason: bothExhausted
        ? "All authorized providers are exhausted."
        : `Quota exhausted on ${exhaustedProvider}; automatic provider switch limit reached or no fallback authorized.`,
    });
    return { state, switched: false, checkpoint: saved.checkpoint };
  }

  async #handleUnconfirmedTermination(
    initialState: RunnerState,
    task: QueueTaskConfig,
    taskBaseline: WorkspaceBaselineSnapshot,
    lock: WriterLockHandle,
    reason: string,
  ): Promise<RunnerState> {
    await lock.markUnconfirmedTermination(reason);
    let state = await this.#saveTaskCheckpoint(initialState, task, taskBaseline, "unknown", {
      pendingWork: ["Verify no orphan child processes remain before manual recovery."],
      resultsAndErrors: [reason],
    });
    state = await this.#updateTaskState(state, task.id, {
      state: "pending",
      lastError: reason,
      lastFailureCategory: "timeout",
    });
    return await this.#confirmPause(state, reason, true);
  }

  async #blockRemainingDependentTasks(
    initialState: RunnerState,
    failedTaskId: string,
  ): Promise<RunnerState> {
    let state = initialState;
    const blockedSet = new Set<string>([failedTaskId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const task of this.#config.tasks) {
        const current = state.tasks[task.id];
        if (!current || current.state === "completed" || current.state === "failed") {
          continue;
        }
        if (task.dependencies.some((dep) => blockedSet.has(dep))) {
          if (!blockedSet.has(task.id)) {
            blockedSet.add(task.id);
            changed = true;
          }
          if (current.state !== "blocked") {
            state = await this.#updateTaskState(state, task.id, {
              state: "blocked",
              lastError: `Blocked by failed dependency chain from "${failedTaskId}".`,
            });
          }
        }
      }
    }
    return state;
  }

  async #confirmPause(
    state: RunnerState,
    reason: string,
    requiresManualDecision = false,
  ): Promise<RunnerState> {
    const updated = await this.#updateQueueState(state, {
      queueStatus: "paused",
      pauseState: "confirmed",
      pauseReason: reason,
      ...(requiresManualDecision ? { requiresManualDecision: true } : {}),
    });
    await this.#store.clearPauseRequest();
    return updated;
  }

  async #saveAndLoadCheckpoint(
    state: RunnerState,
    task: QueueTaskConfig,
    taskBaseline: WorkspaceBaselineSnapshot,
    validationStatus: CheckpointValidationStatus,
    extra: {
      readonly technicalDecisions?: readonly string[];
      readonly completedWork?: readonly string[];
      readonly pendingWork?: readonly string[];
      readonly testsRun?: readonly string[];
      readonly resultsAndErrors?: readonly string[];
    },
  ): Promise<{ readonly state: RunnerState; readonly checkpoint: Checkpoint }> {
    const updated = await this.#saveTaskCheckpoint(state, task, taskBaseline, validationStatus, extra);
    const taskState = updated.tasks[task.id]!;
    const cp = await loadCheckpoint(taskState.lastCheckpointPath!, {
      checkpointsDir: this.#store.checkpointsDir,
      queueName: this.#config.name,
      taskId: task.id,
      taskSpecSha256: taskState.taskSpecSha256,
      promptSha256: taskState.promptSha256,
    });
    return { state: updated, checkpoint: cp };
  }

  async #saveTaskCheckpoint(
    state: RunnerState,
    task: QueueTaskConfig,
    taskBaseline: WorkspaceBaselineSnapshot,
    validationStatus: CheckpointValidationStatus,
    extra: {
      readonly technicalDecisions?: readonly string[];
      readonly completedWork?: readonly string[];
      readonly pendingWork?: readonly string[];
      readonly testsRun?: readonly string[];
      readonly resultsAndErrors?: readonly string[];
    },
  ): Promise<RunnerState> {
    const taskState = state.tasks[task.id]!;
    let modifiedFiles: readonly string[] = [];
    try {
      const gitNow = await inspectGitWorkspace(this.#repoRoot);
      modifiedFiles = diffWorkspaceSnapshots(taskBaseline, gitNow.baseline).changedFiles;
    } catch {
      modifiedFiles = ["unknown (git inspection unavailable)"];
    }

    const cp = buildCheckpoint({
      queueName: this.#config.name,
      task,
      promptSha256: taskState.promptSha256,
      taskSpecSha256: taskState.taskSpecSha256,
      attempt: taskState.attempts,
      provider: taskState.activeProvider,
      model: taskState.activeModel,
      reasoningEffort: taskState.activeReasoningEffort,
      technicalDecisions: extra.technicalDecisions ?? [],
      modifiedFiles,
      completedWork: extra.completedWork ?? [],
      pendingWork: extra.pendingWork ?? [],
      testsRun: extra.testsRun ?? [],
      resultsAndErrors: extra.resultsAndErrors ?? [],
      baseCommit: taskBaseline.headCommit,
      branch: taskBaseline.branch,
      sessionId: taskState.sessionId,
      validationStatus,
      baselineSnapshot: taskBaseline,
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
    patch: Partial<
      Pick<
        RunnerState,
        | "queueStatus"
        | "pauseState"
        | "pauseReason"
        | "requiresManualDecision"
        | "validatedBaseline"
        | "exhaustedProviders"
      >
    >,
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

  async #recordAttemptMetric(
    state: RunnerState,
    metric: Omit<TaskMetricsRecord, "tokens"> & { readonly tokens: ObservableTokenMetrics },
  ): Promise<RunnerState> {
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
