// Queue controller orchestrating authorized tasks, canonical single-writer locking, pause/resume and validation.

import { isUtf8 } from "node:buffer";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  Checkpoint,
  CheckpointValidationStatus,
  FailureCategory,
  ModelCatalogEntry,
  ObservableTokenMetrics,
  ProviderId,
  PauseRequestPayload,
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
import { requireTermination, UnconfirmedTerminationError } from "./process-runner.js";
import { RunnerStateStore } from "./queue-store.js";
import {
  acquireWriterLock,
  computeCanonicalJsonSha256,
  sha256Hex,
  scanForSecrets,
  assertNotNestedRunner,
  assertSafeBranch,
  assertSupportedPlatform,
  resolveCanonicalWriterLockPath,
  snapshotProtectedTree,
  truncateSafe,
} from "./security.js";
import {
  IndependentValidator,
  diffWorkspaceSnapshots,
  inspectGitWorkspace,
  parseReviewVerdict,
  type ValidateTaskInput,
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

class PreflightStop extends Error {
  constructor(readonly report: QuotaReport, detail: string) {
    super(detail);
  }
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
  #latestState: RunnerState | null = null;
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
    if (pendingPause && pendingPause.id !== state.acknowledgedPauseId && state.queueStatus === "running") {
      return {
        ...state,
        pauseState: "requested",
        pauseReason: pendingPause.reason,
      };
    }
    return state;
  }

  async checkQuotas(signal?: AbortSignal): Promise<Readonly<Record<ProviderId, QuotaReport>>> {
    assertNotNestedRunner();
    assertSupportedPlatform();
    const path = await resolveCanonicalWriterLockPath(this.#repoRoot);
    const lock = await acquireWriterLock(path, "quota", this.#repoRoot);
    try {
      const antigravity = await this.#queryQuota("antigravity", signal);
      const codex = await this.#queryQuota("codex", signal);
      return { antigravity, codex };
    } catch (err) {
      if (err instanceof UnconfirmedTerminationError) await lock.markUnconfirmedTermination(err.message);
      throw err;
    } finally {
      await lock.release();
    }
  }

  async #queryQuota(provider: ProviderId, signal?: AbortSignal): Promise<QuotaReport> {
    signal?.throwIfAborted();
    const report = await this.#adapters[provider].checkQuota(
      this.#repoRoot, this.#config.lowQuotaThresholdPercent, signal,
    );
    requireTermination(report.terminationConfirmed, `${provider} quota query`);
    signal?.throwIfAborted();
    return report;
  }

  async #preflight(provider: ProviderId, signal: AbortSignal): Promise<QuotaReport> {
    const report = await this.#queryQuota(provider, signal);
    if (report.paidCreditsUsed === "confirmed_used") {
      throw new PreflightStop(report, `${provider} reported confirmed paid credits usage.`);
    }
    if (report.provider !== provider || report.source !== "cli_usage" || report.failureCategory !== "none" ||
        (report.status !== "ok" && report.status !== "low") ||
        report.remainingPercent === null || !(report.remainingPercent > 0 && report.remainingPercent <= 100) ||
        report.paidCreditsUsed !== "confirmed_zero") {
      throw new PreflightStop(report, `Blocked ${provider} preflight (${report.status}, ${report.failureCategory}, credits ${report.paidCreditsUsed}).`);
    }
    return report;
  }

  async simulate(signal?: AbortSignal): Promise<SimulationReport> {
    const state = await this.#store.loadOrInit(this.#config, this.#repoRoot, {
      createIfMissing: false,
    });

    let actualBranch = "";
    let branchSafe = true;
    let branchError: string | null = null;
    let workingTreeClean = false;
    let dirtyFilesCount = 0;

    try {
      const gitNow = await inspectGitWorkspace(this.#repoRoot, signal);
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
    const request = await this.#store.writePauseRequest(cleanReason);

    if (this.#activeAbortController) {
      this.#activeAbortController.abort();
    }

    const lockPath = await resolveCanonicalWriterLockPath(this.#repoRoot);
    let lock;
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
      if (state.queueStatus === "failed" || state.requiresManualDecision || state.queueStatus === "completed") return state;
      if (state.queueStatus === "running") throw new Error("Interrupted writer. Manual inspection required.");
      return await this.#confirmPause(state, cleanReason, request.id);
    } finally {
      await lock.release();
    }
  }

  async resume(options: RunOptions = {}): Promise<RunnerState> {
    return await this.#runWithLock({ ...options, isResume: true });
  }

  async run(options: RunOptions = {}): Promise<RunnerState> {
    return await this.#runWithLock({ ...options, isResume: false });
  }

  async #runWithLock(options: RunOptions & { readonly isResume: boolean }): Promise<RunnerState> {
    assertNotNestedRunner();
    assertSupportedPlatform();

    const budgetCheck = this.#evaluateBudgetGate();
    if (!budgetCheck.ok) {
      throw new Error(budgetCheck.reason ?? "Budget policy gate blocked execution.");
    }

    if (this.#activeRun) {
      throw new Error("Another writer is already active in this controller instance.");
    }

    const lockPath = await resolveCanonicalWriterLockPath(this.#repoRoot);
    const lock = await acquireWriterLock(lockPath, `queue:${this.#config.name}`, this.#repoRoot);
    this.#activeRun = true;
    const internalAbort = new AbortController();
    this.#activeAbortController = internalAbort;

    let activeTask: QueueTaskConfig | null = null;
    let acknowledged: string | null = null;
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

    const signal = internalAbort.signal;
    let pausePoller: NodeJS.Timeout | undefined;
    const pendingRequest = async (): Promise<PauseRequestPayload | null> => {
      const request = await this.#store.readPauseRequest();
      return request && request.id !== acknowledged ? request : null;
    };
    try {
      let state = await this.#store.loadOrInit(this.#config, this.#repoRoot);
      if (state.queueStatus === "failed" || state.requiresManualDecision ||
          Object.values(state.tasks).some((item) => item.state === "failed")) {
        throw new Error("Definitive failure or manual-decision gate. Inspect pending work and authorize a new queue.");
      }
      if (state.queueStatus === "running") throw new Error("Interrupted writer. Manual inspection required.");
      if (state.queueStatus === "completed" || (!options.isResume && state.queueStatus === "paused")) return state;

      this.#latestState = state;
      acknowledged = state.acknowledgedPauseId;
      const checkPause = async (): Promise<void> => {
        if (await pendingRequest()) internalAbort.abort();
        signal.throwIfAborted();
      };
      await checkPause();
      pausePoller = setInterval(() => {
        if (!signal.aborted) void checkPause().catch(() => internalAbort.abort());
      }, this.#pausePollIntervalMs);
      pausePoller.unref();

      const gitPre = await inspectGitWorkspace(this.#repoRoot, signal);
      assertSafeBranch(gitPre.branch, this.#config.expectedBranch);
      state = await this.#verifyAndEstablishBaseline(state, gitPre);
      state = await this.#updateQueueState(state, {
        queueStatus: "running",
        pauseState: "none",
        pauseReason: null,
        exhaustedProviders: [],
      });

      for (const task of this.#config.tasks) {
        await checkPause();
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

        activeTask = task;
        state = await this.#executeTask(state, task, signal, checkPause);
        activeTask = null;
        if (state.queueStatus === "paused") return state;

        if (state.tasks[task.id]?.state === "failed" || state.queueStatus === "failed") {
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
    } catch (err) {
      const current = this.#latestState;
      if (err instanceof UnconfirmedTerminationError) {
        await lock.markUnconfirmedTermination(err.message);
        if (!current) throw err;
        return await this.#interrupt(current, activeTask, err.message, "timeout", { unconfirmed: true });
      }
      if (!current) throw err;
      const cancelled = signal.aborted;
      const report = err instanceof PreflightStop ? err.report : undefined;
      if (cancelled || report) {
        const request = await pendingRequest().catch(() => null);
        const reason = err instanceof PreflightStop ? err.message : request?.reason ?? "Cancelled by signal.";
        try {
          return await this.#interrupt(current, activeTask, reason, report?.failureCategory ?? "cancelled",
            { report, requestId: request?.id });
        } catch (failure) {
          if (failure instanceof UnconfirmedTerminationError) {
            await lock.markUnconfirmedTermination(failure.message);
            return await this.#interrupt(current, activeTask, failure.message, "timeout", { unconfirmed: true });
          }
          await this.#interrupt(current, activeTask, "Checkpoint unavailable. Inspect pending work.", "execution_error");
          throw failure;
        }
      }
      if (current.queueStatus === "running") {
        await this.#interrupt(current, activeTask, "Workspace or execution error. Inspect before continuing.",
          "execution_error");
      }
      throw err;
    } finally {
      this.#latestState = null;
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
    if (bp.ownerVerifiedBillingSettings !== true) {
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

    const pending = Object.values(state.tasks).filter((t) => t.state === "pending" && t.lastCheckpointPath);
    if (pending.length > 1) throw new Error("Multiple pending checkpoints.");
    const expected = pending[0] ? (await this.#loadBoundCheckpoint(pending[0])).pendingSnapshot : state.validatedBaseline;
    this.#assertWorkspace(expected, gitPre.baseline);
    return state;
  }

  #assertWorkspace(expected: WorkspaceBaselineSnapshot, current: WorkspaceBaselineSnapshot): void {
    const changes = diffWorkspaceSnapshots(expected, current).changedFiles;
    if (current.branch !== expected.branch || current.headCommit !== expected.headCommit || changes.length) {
      throw new Error(`Unexpected workspace changes (branch, HEAD or paths): ${changes.join(", ")}.`);
    }
  }

  async #loadBoundCheckpoint(task: TaskRuntimeState): Promise<Checkpoint> {
    const checkpoint = await loadCheckpoint(task.lastCheckpointPath!, {
      checkpointsDir: this.#store.checkpointsDir,
      queueName: this.#config.name,
      taskId: task.id,
      taskSpecSha256: task.taskSpecSha256,
      promptSha256: task.promptSha256,
    });
    const spec = this.#config.tasks.find((t) => t.id === task.id)!;
    if (computeCanonicalJsonSha256(checkpoint) !== task.checkpointSha256 ||
        checkpoint.promptFile !== spec.promptFile || checkpoint.attempt !== task.attempts ||
        checkpoint.provider !== task.activeProvider || checkpoint.model !== task.activeModel ||
        checkpoint.reasoningEffort !== task.activeReasoningEffort || checkpoint.sessionId !== task.sessionId ||
        checkpoint.baseCommit !== task.baselineSnapshot?.headCommit || checkpoint.branch !== task.baselineSnapshot.branch ||
        computeCanonicalJsonSha256(checkpoint.baselineSnapshot) !== computeCanonicalJsonSha256(task.baselineSnapshot) ||
        checkpoint.pendingSnapshot.headCommit !== checkpoint.baseCommit || checkpoint.pendingSnapshot.branch !== checkpoint.branch) {
      throw new Error("Checkpoint does not match the authorized task and original baseline.");
    }
    return checkpoint;
  }

  async #readSpec(task: QueueTaskConfig, runtime: TaskRuntimeState): Promise<string> {
    const bytes = await readFile(resolve(this.#repoRoot, task.promptFile));
    if (sha256Hex(bytes) !== runtime.promptSha256 || !isUtf8(bytes)) {
      throw new Error(`Prompt for "${task.id}" modified after authorization or invalid UTF-8.`);
    }
    const text = bytes.toString("utf8");
    if (scanForSecrets(text).length) throw new Error("Prompt contains potential secrets.");
    return text;
  }

  async #executeTask(
    initialState: RunnerState,
    task: QueueTaskConfig,
    signal: AbortSignal,
    checkPause: () => Promise<void>,
  ): Promise<RunnerState> {
    let state = initialState;
    const initial = state.tasks[task.id]!;
    const taskBaseline = initial.baselineSnapshot ?? state.validatedBaseline!;
    this.#assertWorkspace(state.validatedBaseline!, taskBaseline);
    let checkpoint = initial.lastCheckpointPath ? await this.#loadBoundCheckpoint(initial) : null;
    this.#assertWorkspace(checkpoint?.pendingSnapshot ?? taskBaseline,
      (await inspectGitWorkspace(this.#repoRoot, signal)).baseline);
    state = await this.#updateTaskState(state, task.id, { baselineSnapshot: taskBaseline });

    const protectedHashesBefore = await snapshotProtectedTree(this.#repoRoot);
    let correctiveInstructions: string[] = [];
    while (true) {
      await checkPause();
      const taskState = state.tasks[task.id]!;
      const { activeProvider, activeModel, activeReasoningEffort: activeEffort } = taskState;
      const adapter = this.#adapters[activeProvider];
      const quota = await this.#preflight(activeProvider, signal);
      const specMarkdown = await this.#readSpec(task, taskState);
      this.#assertWorkspace(checkpoint?.pendingSnapshot ?? taskBaseline,
        (await inspectGitWorkspace(this.#repoRoot, signal)).baseline);
      if (quota.status === "low") {
        const saved = await this.#saveAndLoadCheckpoint(state, task, taskBaseline, "not_run", {
          resultsAndErrors: [`Low quota: ${quota.detail}`],
        });
        this.#assertWorkspace(checkpoint?.pendingSnapshot ?? taskBaseline, saved.checkpoint.pendingSnapshot);
        state = saved.state;
        checkpoint = saved.checkpoint;
      }
      await checkPause();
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

      requireTermination(execResult.terminationConfirmed, "implementation");

      if (execResult.sessionId !== null) {
        state = await this.#updateTaskState(state, task.id, {
          sessionId: execResult.sessionId,
        });
      }

      let didCompact = false;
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

      await recordImplMetric(signal.aborted ? "cancelled" : execResult.failureCategory, null);
      signal.throwIfAborted();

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
        requireTermination(compactRes.terminationConfirmed, "compaction");
        signal.throwIfAborted();
        if (compactRes.compacted) {
          didCompact = true;
          state = await this.#updateTaskState(state, task.id, {
            compactions: state.tasks[task.id]!.compactions + 1,
          });
          await recordImplMetric("none", null);
        }
      }

      if (execResult.failureCategory === "quota_exhausted" || execResult.failureCategory === "rate_limited" ||
          execResult.failureCategory === "malformed_output" || execResult.cancelled) {
        return await this.#interrupt(state, task, execResult.errorMessage ?? execResult.failureCategory,
          execResult.failureCategory);
      }

      // Recover context on the same provider within the task limit.
      if (!execResult.ok && execResult.failureCategory === "context_exhausted") {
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

        state = await this.#updateTaskState(state, task.id, {
          contextRecoveries: recoveriesUsed + 1,
        });
        let compacted = false;
        const currentSession = state.tasks[task.id]!.sessionId;
        if (adapter.supportsCompaction && currentSession !== null) {
          const compactRes = await adapter.compactSession(
            this.#repoRoot,
            currentSession,
            30_000,
            signal,
          );
          requireTermination(compactRes.terminationConfirmed, "context recovery");
          signal.throwIfAborted();
          compacted = compactRes.compacted;
        }

        state = await this.#updateTaskState(state, task.id, {
          compactions: state.tasks[task.id]!.compactions + (compacted ? 1 : 0),
          // If compaction is unavailable or failed, clear sessionId to start a fresh session from checkpoint.
          sessionId: compacted ? currentSession : null,
          lastError: errMsg,
          lastFailureCategory: "context_exhausted",
        });
        didCompact = compacted;
        await recordImplMetric("context_exhausted", null);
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

      // Only execution errors and timeouts are eligible for a corrective attempt.
      if (!execResult.ok) {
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

      state = await this.#updateTaskState(state, task.id, {
        state: "validating",
      });

      let reviewOutcome: ValidateTaskInput["reviewResult"] = null;
      if (
        task.independentReview.enabled &&
        task.independentReview.provider &&
        task.independentReview.model
      ) {
        const reviewResult = await this.#runIndependentReview(
          state,
          task,
          nextAttempt,
          taskBaseline,
          signal,
          checkPause,
        );
        state = reviewResult.state;
        if (reviewResult.paused) {
          return state;
        }
        reviewOutcome = reviewResult.outcome;
      }

      await checkPause();
      const validation = await this.#validator.validate({
        config: this.#config,
        task,
        taskBaseline,
        protectedHashesBefore,
        reviewResult: reviewOutcome,
        signal,
      });

      await checkPause();
      await recordImplMetric(validation.passed ? "none" : "validation_failed", validation.passed);

      if (validation.passed) {
        if (!validation.validatedBaseline) throw new Error("Missing verified workspace.");
        state = await this.#updateTaskState({ ...state, validatedBaseline: validation.validatedBaseline }, task.id, {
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

      const reasons =
        validation.failureReasons.length > 0
          ? validation.failureReasons
          : ["Independent validation failed."];

      state = await this.#saveTaskCheckpoint(state, task, taskBaseline, "failed", {
        testsRun: validation.checks.map((c) => `${c.command}: ${c.passed ? "PASS" : "FAIL"}`),
        resultsAndErrors: reasons,
        pendingWork: ["Fix all independent validation failures."],
      });
      const correctiveUsed = state.tasks[task.id]!.correctiveAttempts;
      if (!validation.workspaceStable || !validation.protectedFilesOk || !validation.branchOk ||
          !validation.headCommitOk || correctiveUsed >= task.maxCorrectiveAttempts) {
        return await this.#updateTaskState(state, task.id, {
          state: "failed",
          lastError: reasons.join(" | "),
          lastFailureCategory: "validation_failed",
          lastValidation: validation,
        });
      }

      checkpoint = await this.#loadBoundCheckpoint(state.tasks[task.id]!);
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
    attempt: number,
    taskBaseline: WorkspaceBaselineSnapshot,
    signal: AbortSignal,
    checkPause: () => Promise<void>,
  ): Promise<{
    readonly state: RunnerState;
    readonly paused: boolean;
    readonly outcome: NonNullable<ValidateTaskInput["reviewResult"]> | null;
  }> {
    let state = initialState;
    const reviewProvider = task.independentReview.provider!;
    const reviewModel = task.independentReview.model!;
    const reviewEffort = task.independentReview.reasoningEffort ?? "medium";
    const reviewAdapter = this.#adapters[reviewProvider];

    await checkPause();
    await this.#preflight(reviewProvider, signal);
    const specMarkdown = await this.#readSpec(task, state.tasks[task.id]!);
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

    await checkPause();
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

    requireTermination(reviewExec.terminationConfirmed, "independent review");

    if (reviewExec.cancelled || reviewExec.failureCategory === "cancelled") {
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
      signal.throwIfAborted();
      throw new Error("Review cancelled.");
    }

    const gitAfterReview = await inspectGitWorkspace(this.#repoRoot, signal);
    const reviewDiff = diffWorkspaceSnapshots(gitBeforeReview.baseline, gitAfterReview.baseline);

    let reviewPassed = false;
    let reviewSummary = "";
    if (reviewDiff.changedFiles.length > 0 || gitBeforeReview.branch !== gitAfterReview.branch ||
        gitBeforeReview.headCommit !== gitAfterReview.headCommit) {
      reviewPassed = false;
      reviewSummary = `Read-only reviewer unexpectedly modified files: ${reviewDiff.changedFiles.join(", ")}`;
    } else if (!reviewExec.ok || reviewExec.stdoutTruncated) {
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

    if (!reviewExec.ok) {
      state = await this.#interrupt(state, task, reviewSummary, reviewExec.failureCategory, { provider: reviewProvider });
      return { state, paused: true, outcome: null };
    }
    return {
      state,
      paused: false,
      outcome: { passed: reviewPassed, summary: reviewSummary, snapshot: gitBeforeReview.baseline },
    };
  }

  async #interrupt(
    initial: RunnerState,
    task: QueueTaskConfig | null,
    reason: string,
    category: FailureCategory,
    options: {
      readonly unconfirmed?: boolean;
      readonly report?: QuotaReport | undefined;
      readonly requestId?: string | undefined;
      readonly provider?: ProviderId;
    } = {},
  ): Promise<RunnerState> {
    let state = initial;
    const { unconfirmed = false, report, requestId, provider } = options;
    const manual = unconfirmed || report?.paidCreditsUsed === "confirmed_used" ||
      category === "security_denial" || category === "auth_failure" || category === "execution_error";
    if (task && state.tasks[task.id]?.state !== "completed" && state.tasks[task.id]?.state !== "failed") {
      const current = state.tasks[task.id]!;
      // Never start another Git process while termination is uncertain.
      if (!unconfirmed && current.baselineSnapshot && (report || category !== "execution_error")) {
        state = await this.#saveTaskCheckpoint(state, task, current.baselineSnapshot, "not_run", {
          pendingWork: ["Inspect pending work and repeat validation."],
          resultsAndErrors: [reason],
        });
      }
      state = await this.#updateTaskState(state, task.id, {
        state: "pending", lastError: reason, lastFailureCategory: category,
      });
    }
    return await this.#updateQueueState(state, {
      queueStatus: "paused",
      pauseState: unconfirmed ? "requested" : "confirmed",
      pauseReason: reason,
      requiresManualDecision: manual,
      acknowledgedPauseId: requestId ?? state.acknowledgedPauseId,
      exhaustedProviders: category === "quota_exhausted" && task
        ? [report?.provider ?? provider ?? task.primaryProvider] : state.exhaustedProviders,
    });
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

  async #confirmPause(state: RunnerState, reason: string, id: string): Promise<RunnerState> {
    return await this.#updateQueueState(state, {
      queueStatus: "paused",
      pauseState: "confirmed",
      pauseReason: reason,
      acknowledgedPauseId: id,
    });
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
    const cp = await this.#loadBoundCheckpoint(taskState);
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
    // After an abort, only the bounded checkpoint inspection may run with a fresh signal.
    const active = this.#activeAbortController?.signal;
    const pendingSnapshot = (await inspectGitWorkspace(this.#repoRoot, active?.aborted ? undefined : active)).baseline;
    if (taskState.state === "pending") {
      const expected = taskState.lastCheckpointPath
        ? (await this.#loadBoundCheckpoint(taskState)).pendingSnapshot : taskBaseline;
      this.#assertWorkspace(expected, pendingSnapshot);
    }
    const modifiedFiles = diffWorkspaceSnapshots(taskBaseline, pendingSnapshot).changedFiles;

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
      pendingSnapshot,
    });
    const filePath = await saveCheckpoint(this.#store.checkpointsDir, cp);
    return await this.#updateTaskState(state, task.id, {
      lastCheckpointPath: filePath,
      checkpointSha256: computeCanonicalJsonSha256(cp),
    });
  }

  #resolveCliModel(modelId: string): string {
    const entry = this.#modelCatalog.get(modelId);
    if (!entry) {
      throw new Error(`Model "${modelId}" is not in allowedModels.`);
    }
    return entry.cliModel;
  }

  async #persist(state: RunnerState): Promise<RunnerState> {
    await this.#store.save(state);
    if (this.#activeRun) this.#latestState = state;
    return state;
  }

  async #updateQueueState(
    state: RunnerState,
    patch: Partial<
      Pick<
        RunnerState,
        | "queueStatus"
        | "pauseState"
        | "acknowledgedPauseId"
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
    return await this.#persist(updated);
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
    return await this.#persist(updated);
  }

  async #recordAttemptMetric(
    state: RunnerState,
    metric: Omit<TaskMetricsRecord, "tokens"> & { readonly tokens: ObservableTokenMetrics },
  ): Promise<RunnerState> {
    const updated: RunnerState = {
      ...state,
      metrics: [...state.metrics.filter((m) =>
        m.taskId !== metric.taskId || m.attempt !== metric.attempt || m.kind !== metric.kind), metric],
      updatedAt: new Date().toISOString(),
    };
    return await this.#persist(updated);
  }
}

export type { FailureCategory };
