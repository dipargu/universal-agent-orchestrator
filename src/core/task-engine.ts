import type {
  Action,
  Agent,
  AgentId,
  AuditResourceScope,
  Event,
  IsoTimestamp,
  Provider,
  ProviderId,
  Resource,
  Subject,
  Task,
  TaskId,
  TaskPriority,
  TaskResult,
  TaskResultStatus,
  TaskStatus,
  TokenUsage,
} from "../contracts/index.js";
import { AgentRegistry } from "./agent-registry.js";
import {
  AgentDisabledError,
  AgentNotAssignedError,
  EngineBusyError,
  InvalidExecutionRecoveryError,
  InvalidTaskTransitionError,
  PermissionDeniedError,
  TaskNotFoundError,
  UnknownAgentError,
  UnknownProviderError,
} from "./errors.js";
import { cloneImmutable } from "./immutable.js";
import {
  PermissionAuditLog,
  assertValidMaxAuditEntries,
} from "./permission-audit-log.js";
import { PermissionEngine, normalizeSubject } from "./permission-engine.js";
import { ProviderRegistry } from "./provider-registry.js";
import {
  toReadonlyAgentRegistry,
  toReadonlyPermissionAuditLog,
  toReadonlyProviderRegistry,
  toReadonlyTaskRegistry,
  type ReadAuthorizer,
  type ReadonlyAgentRegistry,
  type ReadonlyPermissionAuditLog,
  type ReadonlyProviderRegistry,
  type ReadonlyTaskRegistry,
} from "./registry-views.js";
import {
  assertClock,
  assertIdGenerator,
  assertSafePlainObject,
  assertValidIdentifier,
  defaultIdGenerator,
  generateIdentifier,
  isIsoUtcTimestamp,
  normalizeTokenUsage,
  readClock,
  readOwnDataProperty,
  readSafeDataProperty,
  systemClock,
  type Clock,
  type IdGenerator,
} from "./runtime.js";
import {
  DEFAULT_MAX_ERROR_MESSAGE_LENGTH,
  DEFAULT_MAX_OUTPUT_LENGTH,
  REDACTED_PLACEHOLDER,
  assertValidMaxErrorMessageLength,
  assertValidMaxOutputLength,
  createSanitizedTaskError,
  sanitizeOutput,
} from "./sanitization.js";
import { TaskRegistry, type TaskTransitionUpdate } from "./task-registry.js";
import { canTransitionTaskStatus } from "./task-state-machine.js";

export const DEFAULT_EXECUTION_TIMEOUT_MS = 60_000;

export const MAX_EXECUTION_TIMEOUT_MS = 86_400_000;

export interface CreateTaskRequest {
  readonly id?: TaskId;
  readonly description: string;
  readonly priority?: TaskPriority;
  readonly parentId?: TaskId;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface StartTaskOptions {
  /** Overrides the engine default execution timeout for this run (ms). */
  readonly timeoutMs?: number;
}

export type TaskLifecycleEventType =
  | "task.created"
  | "task.queued"
  | "task.started"
  | "task.succeeded"
  | "task.failed"
  | "task.cancelled";

export type TaskTerminationReason =
  | "completed"
  | "cancelled"
  | "timeout"
  | "provider_failure"
  | "provider_error"
  | "invalid_result"
  | "internal_error";

export interface TaskLifecycleEventPayload {
  readonly status: TaskStatus;
  readonly previousStatus?: TaskStatus;
  readonly reason?: TaskTerminationReason;
  readonly errorCode?: string;
}

export type TaskLifecycleEvent = Event<TaskLifecycleEventPayload>;

export type TaskEventListener = (
  event: TaskLifecycleEvent,
) => void | Promise<void>;

export type EngineExecutionPhase = "idle" | "running" | "draining";

export type LogicalTerminationReason = "cancelled" | "timeout";

export interface EngineExecutionState {
  /** `draining` means the task finished logically (timeout/cancel) while the provider has not settled yet. */
  readonly phase: EngineExecutionPhase;
  readonly busy: boolean;
  readonly taskId?: TaskId;
  readonly logicallyFinished: boolean;
  readonly logicalTermination?: LogicalTerminationReason;
  readonly providerSettled: boolean;
  /** Number of executions abandoned via explicit recovery that have not settled yet. */
  readonly orphanedExecutions: number;
}

export interface ExecutionRecoveryResult {
  readonly recovered: boolean;
  readonly previousPhase: "idle" | "draining";
  readonly abandonedTaskId?: TaskId;
  readonly logicalTermination?: LogicalTerminationReason;
  readonly orphanedExecutions: number;
}

export interface TaskEngineOptions {
  /** Required permission engine; empty policies deny everything by default. */
  readonly permissions: PermissionEngine;
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
  readonly maxAuditEntries?: number;
  readonly executionTimeoutMs?: number;
  readonly maxOutputLength?: number;
  readonly maxErrorMessageLength?: number;
}

interface ActiveExecution {
  readonly taskId: TaskId;
  readonly agentId: AgentId;
  readonly startedAt: IsoTimestamp;
  readonly abortController: AbortController;
  timeoutTimer: ReturnType<typeof setTimeout> | undefined;
  settleDelayTimer: ReturnType<typeof setTimeout> | undefined;
  logicallyFinished: boolean;
  logicalTermination: LogicalTerminationReason | undefined;
  providerSettled: boolean;
  logicalResult: TaskResult | undefined;
  resolveLogical: ((result: TaskResult) => void) | undefined;
}

interface EventSubscription {
  readonly subject: Subject;
  readonly listener: TaskEventListener;
}

type ProviderOutcome =
  | { readonly thrown: true }
  | { readonly thrown: false; readonly value: unknown };

interface NormalizedProviderOutcome {
  readonly result: TaskResult;
  readonly reason: TaskTerminationReason;
}

const ALLOWED_START_OPTIONS_KEYS: ReadonlySet<string> = new Set(["timeoutMs"]);
const REDACTED_TIMESTAMP: IsoTimestamp = "1970-01-01T00:00:00.000Z";
const REDACTED_RESULT_ERROR_CODE = "result_redacted";

export function assertValidExecutionTimeoutMs(
  value: unknown,
  label = "executionTimeoutMs",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_EXECUTION_TIMEOUT_MS
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_EXECUTION_TIMEOUT_MS}.`,
    );
  }
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

function terminalEventType(status: TaskResultStatus): TaskLifecycleEventType {
  switch (status) {
    case "succeeded":
      return "task.succeeded";
    case "failed":
      return "task.failed";
    case "cancelled":
      return "task.cancelled";
  }
}

function maxTimestamp(
  ...candidates: readonly (IsoTimestamp | undefined)[]
): IsoTimestamp {
  let latest: IsoTimestamp | undefined;
  let latestMs = Number.NEGATIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate === undefined) {
      continue;
    }
    const ms = Date.parse(candidate);
    if (ms >= latestMs) {
      latestMs = ms;
      latest = candidate;
    }
  }
  return latest ?? systemClock();
}

/**
 * In-memory task engine (one active task per instance).
 * Every public operation checks permissions with a trusted `Subject` and logs to
 * the bounded audit log. Consequent internal transitions are not re-authorized.
 */
export class TaskEngine {
  readonly taskRegistry: ReadonlyTaskRegistry;
  readonly agentRegistry: ReadonlyAgentRegistry;
  readonly providerRegistry: ReadonlyProviderRegistry;
  readonly auditLog: ReadonlyPermissionAuditLog;

  #permissions: PermissionEngine;
  #auditLog: PermissionAuditLog;
  #clock: Clock;
  #idGenerator: IdGenerator;
  #executionTimeoutMs: number;
  #maxOutputLength: number;
  #maxErrorMessageLength: number;
  #tasks: TaskRegistry;
  #agents: AgentRegistry;
  #providers: ProviderRegistry;
  #results = new Map<TaskId, TaskResult>();
  #lastEventTimestamps = new Map<TaskId, IsoTimestamp>();
  #subscriptions = new Set<EventSubscription>();
  #pendingEvents: TaskLifecycleEvent[] = [];
  #activeExecution: ActiveExecution | undefined;
  #orphanedExecutions = new Set<ActiveExecution>();
  #fallbackEventSequence = 0;
  #emitting = false;

  constructor(options: TaskEngineOptions) {
    assertSafePlainObject(options, "TaskEngine options");
    if (!(options.permissions instanceof PermissionEngine)) {
      throw new TypeError(
        "TaskEngine permissions must be a PermissionEngine instance.",
      );
    }
    if (options.clock !== undefined) {
      assertClock(options.clock, "TaskEngine clock");
    }
    if (options.idGenerator !== undefined) {
      assertIdGenerator(options.idGenerator, "TaskEngine idGenerator");
    }
    if (options.maxAuditEntries !== undefined) {
      assertValidMaxAuditEntries(
        options.maxAuditEntries,
        "TaskEngine maxAuditEntries",
      );
    }
    if (options.executionTimeoutMs !== undefined) {
      assertValidExecutionTimeoutMs(
        options.executionTimeoutMs,
        "TaskEngine executionTimeoutMs",
      );
    }
    if (options.maxOutputLength !== undefined) {
      assertValidMaxOutputLength(
        options.maxOutputLength,
        "TaskEngine maxOutputLength",
      );
    }
    if (options.maxErrorMessageLength !== undefined) {
      assertValidMaxErrorMessageLength(
        options.maxErrorMessageLength,
        "TaskEngine maxErrorMessageLength",
      );
    }
    this.#permissions = options.permissions;
    this.#auditLog = new PermissionAuditLog(
      options.maxAuditEntries !== undefined
        ? { maxEntries: options.maxAuditEntries }
        : {},
    );
    this.#clock = options.clock ?? systemClock;
    this.#idGenerator = options.idGenerator ?? defaultIdGenerator;
    this.#executionTimeoutMs =
      options.executionTimeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS;
    this.#maxOutputLength =
      options.maxOutputLength ?? DEFAULT_MAX_OUTPUT_LENGTH;
    this.#maxErrorMessageLength =
      options.maxErrorMessageLength ?? DEFAULT_MAX_ERROR_MESSAGE_LENGTH;
    this.#tasks = new TaskRegistry({
      clock: this.#clock,
      idGenerator: this.#idGenerator,
    });
    this.#agents = new AgentRegistry();
    this.#providers = new ProviderRegistry();

    const readAuthorizer: ReadAuthorizer = Object.freeze({
      authorize: (
        subject: Subject,
        action: Action,
        resource: Resource,
        resourceScope: AuditResourceScope,
      ) => this.#authorize(subject, action, resource, resourceScope),
      isAllowed: (subject: Subject, action: Action, resource: Resource) =>
        this.#isAllowed(subject, action, resource),
    });

    this.taskRegistry = toReadonlyTaskRegistry(this.#tasks, readAuthorizer);
    this.agentRegistry = toReadonlyAgentRegistry(this.#agents, readAuthorizer);
    this.providerRegistry = toReadonlyProviderRegistry(
      this.#providers,
      readAuthorizer,
    );
    this.auditLog = toReadonlyPermissionAuditLog(
      this.#auditLog,
      readAuthorizer,
    );
  }

  registerProvider(subject: Subject, provider: Provider): Provider {
    if (
      typeof provider !== "object" ||
      provider === null ||
      Array.isArray(provider)
    ) {
      throw new TypeError("Provider must be an object.");
    }
    const id = readSafeDataProperty(provider, "id", "Provider id");
    assertValidIdentifier(id, "Provider id");
    this.#authorize(
      subject,
      "provider.register",
      {
        type: "provider",
        id,
      },
      "entity",
    );
    return this.#providers.register(provider, id);
  }

  registerAgent(subject: Subject, agent: Agent): Agent {
    assertSafePlainObject(agent, "Agent");
    const rawAgent = agent as unknown as Record<string, unknown>;
    const idProp = readOwnDataProperty(rawAgent, "id");
    const id = idProp.present && idProp.valid ? idProp.value : undefined;
    assertValidIdentifier(id, "Agent id");
    const nameProp = readOwnDataProperty(rawAgent, "name");
    const providerIdProp = readOwnDataProperty(rawAgent, "providerId");
    const roleProp = readOwnDataProperty(rawAgent, "role");
    const tierProp = readOwnDataProperty(rawAgent, "tier");
    const enabledProp = readOwnDataProperty(rawAgent, "enabled");
    const metadataProp = readOwnDataProperty(rawAgent, "metadata");
    const snapshot = {
      id,
      name: nameProp.present && nameProp.valid ? nameProp.value : undefined,
      providerId:
        providerIdProp.present && providerIdProp.valid
          ? providerIdProp.value
          : undefined,
      role: roleProp.present && roleProp.valid ? roleProp.value : undefined,
      tier: tierProp.present && tierProp.valid ? tierProp.value : undefined,
      enabled:
        enabledProp.present && enabledProp.valid ? enabledProp.value : undefined,
      ...(metadataProp.present &&
      metadataProp.valid &&
      metadataProp.value !== undefined
        ? { metadata: metadataProp.value }
        : {}),
    } as Agent;
    this.#authorize(
      subject,
      "agent.register",
      {
        type: "agent",
        id,
      },
      "entity",
    );
    return this.#agents.register(snapshot);
  }

  createTask(subject: Subject, request: CreateTaskRequest): Task {
    assertSafePlainObject(request, "CreateTaskRequest");
    const rawRequest = request as unknown as Record<string, unknown>;
    const idProp = readOwnDataProperty(rawRequest, "id");
    const explicitId =
      idProp.present && idProp.valid ? idProp.value : undefined;
    if (explicitId !== undefined) {
      assertValidIdentifier(explicitId, "Task id");
    }
    const descriptionProp = readOwnDataProperty(rawRequest, "description");
    const priorityProp = readOwnDataProperty(rawRequest, "priority");
    const parentIdProp = readOwnDataProperty(rawRequest, "parentId");
    const metadataProp = readOwnDataProperty(rawRequest, "metadata");
    const description =
      descriptionProp.present && descriptionProp.valid
        ? descriptionProp.value
        : undefined;
    const priority =
      priorityProp.present && priorityProp.valid
        ? priorityProp.value
        : undefined;
    const parentId =
      parentIdProp.present && parentIdProp.valid
        ? parentIdProp.value
        : undefined;
    const metadata =
      metadataProp.present && metadataProp.valid
        ? metadataProp.value
        : undefined;
    this.#authorize(
      subject,
      "task.create",
      {
        type: "task",
        id: explicitId ?? "new",
      },
      explicitId !== undefined ? "entity" : "singleton",
    );
    const task = this.#tasks.create({
      ...(explicitId !== undefined ? { id: explicitId } : {}),
      description: description as string,
      ...(priority !== undefined ? { priority: priority as TaskPriority } : {}),
      ...(parentId !== undefined ? { parentId: parentId as TaskId } : {}),
      ...(metadata !== undefined
        ? { metadata: metadata as Readonly<Record<string, unknown>> }
        : {}),
    });
    this.#emitTaskEvent("task.created", task, { status: "pending" });
    return task;
  }

  /**
   * Assigns an agent and moves the task to `queued`; keeps it `pending` if validation fails.
   * Redacts private task fields in the return value when the caller lacks `task.read`.
   */
  queueTask(subject: Subject, taskId: TaskId, agentId: AgentId): Task {
    assertValidIdentifier(taskId, "Task id");
    const caller = this.#authorize(
      subject,
      "task.queue",
      {
        type: "task",
        id: taskId,
      },
      "entity",
    );
    assertValidIdentifier(agentId, "Agent id");
    const task = this.#requireTask(taskId);
    if (task.status !== "pending") {
      throw new InvalidTaskTransitionError(
        this.#canReadTask(caller, taskId) ? task.status : undefined,
        "queued",
      );
    }
    const agent = this.#agents.get(agentId);
    if (agent === undefined) {
      throw new UnknownAgentError(
        this.#canReadAgent(caller, agentId) ? agentId : undefined,
      );
    }
    if (!agent.enabled) {
      throw new AgentDisabledError(
        this.#canReadAgent(caller, agent.id) ? agent.id : undefined,
      );
    }
    if (!this.#providers.has(agent.providerId)) {
      const canSeeProviderId =
        this.#canReadAgent(caller, agent.id) &&
        this.#canReadProvider(caller, agent.providerId);
      throw new UnknownProviderError(
        canSeeProviderId ? agent.providerId : undefined,
      );
    }

    const queued = this.#applyTransition(taskId, "queued", {
      assignedAgentId: agent.id,
    });
    this.#emitTaskEvent("task.queued", queued, {
      status: "queued",
      previousStatus: "pending",
    });
    return this.#projectTaskForCaller(caller, queued);
  }

  /**
   * Runs a queued task through its agent's provider with the configured timeout.
   * Redacts the returned result when the caller lacks `result.read`, while storing the full result internally.
   */
  async startTask(
    subject: Subject,
    taskId: TaskId,
    options?: StartTaskOptions,
  ): Promise<TaskResult> {
    assertValidIdentifier(taskId, "Task id");
    let timeoutMs = this.#executionTimeoutMs;
    if (options !== undefined) {
      assertSafePlainObject(options, "StartTaskOptions");
      for (const key of Object.getOwnPropertyNames(options)) {
        if (!ALLOWED_START_OPTIONS_KEYS.has(key)) {
          throw new TypeError(
            `StartTaskOptions contains unexpected property: ${key}`,
          );
        }
      }
      if (options.timeoutMs !== undefined) {
        assertValidExecutionTimeoutMs(
          options.timeoutMs,
          "StartTaskOptions timeoutMs",
        );
        timeoutMs = options.timeoutMs;
      }
    }

    const caller = this.#authorize(
      subject,
      "task.start",
      {
        type: "task",
        id: taskId,
      },
      "entity",
    );
    const task = this.#requireTask(taskId);
    if (task.status !== "queued") {
      throw new InvalidTaskTransitionError(
        this.#canReadTask(caller, taskId) ? task.status : undefined,
        "running",
      );
    }
    if (this.#activeExecution !== undefined) {
      const activeTaskId = this.#activeExecution.taskId;
      throw new EngineBusyError(
        this.#canReadTask(caller, activeTaskId) ? activeTaskId : undefined,
      );
    }

    const agentId = task.assignedAgentId;
    if (agentId === undefined) {
      throw new AgentNotAssignedError(taskId);
    }
    const agent = this.#agents.get(agentId);
    if (agent === undefined) {
      const canSeeAgent =
        this.#canReadTask(caller, taskId) &&
        this.#canReadAgent(caller, agentId);
      throw new UnknownAgentError(canSeeAgent ? agentId : undefined);
    }
    if (!agent.enabled) {
      const canSeeAgent =
        this.#canReadTask(caller, taskId) &&
        this.#canReadAgent(caller, agent.id);
      throw new AgentDisabledError(canSeeAgent ? agent.id : undefined);
    }
    const provider = this.#providers.get(agent.providerId);
    if (provider === undefined) {
      const canSeeProvider =
        this.#canReadTask(caller, taskId) &&
        this.#canReadAgent(caller, agent.id) &&
        this.#canReadProvider(caller, agent.providerId);
      throw new UnknownProviderError(
        canSeeProvider ? agent.providerId : undefined,
      );
    }

    const startedAt = readClock(
      this.#clock,
      "TaskEngine clock",
      task.createdAt,
    );
    const runningTask = this.#applyTransition(taskId, "running");

    const abortController = new AbortController();
    const execution: ActiveExecution = {
      taskId,
      agentId,
      startedAt,
      abortController,
      timeoutTimer: undefined,
      settleDelayTimer: undefined,
      logicallyFinished: false,
      logicalTermination: undefined,
      providerSettled: false,
      logicalResult: undefined,
      resolveLogical: undefined,
    };
    this.#activeExecution = execution;

    try {
      this.#emitTaskEventSafe("task.started", runningTask, {
        status: "running",
        previousStatus: "queued",
      });

      const afterStart = this.#tasks.get(taskId);
      if (afterStart === undefined || afterStart.status === "cancelled") {
        execution.logicallyFinished = true;
        execution.logicalTermination = "cancelled";
        execution.providerSettled = true;
        const cancelledResult = this.#ensureCancelledResult(
          taskId,
          agentId,
          startedAt,
        );
        this.#releaseSlotIfActive(execution);
        return this.#projectResultForCaller(caller, taskId, cancelledResult);
      }
      if (afterStart.status !== "running") {
        execution.logicallyFinished = true;
        execution.providerSettled = true;
        this.#releaseSlotIfActive(execution);
        const existing = this.#results.get(taskId);
        if (existing !== undefined) {
          return this.#projectResultForCaller(caller, taskId, existing);
        }
        return this.#projectResultForCaller(
          caller,
          taskId,
          this.#finalizeInternalError(taskId, agentId, startedAt),
        );
      }

      const logicalPromise = new Promise<TaskResult>((resolve) => {
        execution.resolveLogical = resolve;
      });

      const providerPromise = this.#invokeProvider(
        provider,
        runningTask,
        agent,
        abortController.signal,
      );

      execution.timeoutTimer = setTimeout(() => {
        this.#handleExecutionTimeout(execution, timeoutMs);
      }, timeoutMs);

      void providerPromise.then((outcome) => {
        this.#handleProviderSettled(execution, outcome);
      });

      return this.#projectResultForCaller(caller, taskId, await logicalPromise);
    } catch {
      this.#clearExecutionTimers(execution);
      execution.logicallyFinished = true;
      execution.providerSettled = true;
      this.#releaseSlotIfActive(execution);
      return this.#projectResultForCaller(
        caller,
        taskId,
        this.#finalizeInternalError(taskId, agentId, startedAt),
      );
    }
  }

  /**
   * Cancels a `pending`, `queued`, or `running` task.
   * For running tasks, aborts the signal and keeps the slot `draining` until the provider settles or `recoverExecutionSlot` is called.
   * Redacts private task fields when the caller lacks `task.read`.
   */
  cancelTask(subject: Subject, taskId: TaskId): Task {
    assertValidIdentifier(taskId, "Task id");
    const caller = this.#authorize(
      subject,
      "task.cancel",
      {
        type: "task",
        id: taskId,
      },
      "entity",
    );
    const task = this.#requireTask(taskId);
    const previousStatus = task.status;

    if (!canTransitionTaskStatus(previousStatus, "cancelled")) {
      throw new InvalidTaskTransitionError(
        this.#canReadTask(caller, taskId) ? previousStatus : undefined,
        "cancelled",
      );
    }

    const isRunningActive =
      previousStatus === "running" &&
      this.#activeExecution?.taskId === taskId;

    const cancelled = isRunningActive
      ? this.#applyTransitionSafe(taskId, "cancelled")
      : this.#applyTransition(taskId, "cancelled");

    if (isRunningActive && this.#activeExecution !== undefined) {
      const execution = this.#activeExecution;
      this.#clearExecutionTimers(execution);
      execution.logicallyFinished = true;
      execution.logicalTermination = "cancelled";
      this.#abortSafely(execution.abortController);
    }

    const payload: TaskLifecycleEventPayload = {
      status: "cancelled",
      previousStatus,
      reason: "cancelled",
    };
    if (isRunningActive) {
      this.#emitTaskEventSafe("task.cancelled", cancelled, payload);
    } else {
      this.#emitTaskEvent("task.cancelled", cancelled, payload);
    }
    return this.#projectTaskForCaller(caller, cancelled);
  }

  /** Returns engine capacity state; includes `taskId` only if the caller has `task.read`. */
  getExecutionState(subject: Subject): EngineExecutionState {
    const caller = this.#authorize(
      subject,
      "system.read",
      {
        type: "system",
        id: "execution",
      },
      "singleton",
    );

    const execution = this.#activeExecution;
    if (execution === undefined) {
      return Object.freeze({
        phase: "idle",
        busy: false,
        logicallyFinished: false,
        providerSettled: true,
        orphanedExecutions: this.#orphanedExecutions.size,
      });
    }

    const phase: EngineExecutionPhase = execution.logicallyFinished
      ? "draining"
      : "running";
    const canSeeTaskId = this.#canReadTask(caller, execution.taskId);

    return Object.freeze({
      phase,
      busy: true,
      ...(canSeeTaskId ? { taskId: execution.taskId } : {}),
      logicallyFinished: execution.logicallyFinished,
      ...(execution.logicalTermination !== undefined
        ? { logicalTermination: execution.logicalTermination }
        : {}),
      providerSettled: execution.providerSettled,
      orphanedExecutions: this.#orphanedExecutions.size,
    });
  }

  /**
   * Releases a slot stuck in `draining` when a provider ignored `AbortSignal`.
   * Rejects recovery if the task is still actively running.
   */
  recoverExecutionSlot(subject: Subject): ExecutionRecoveryResult {
    const caller = this.#authorize(
      subject,
      "system.recover",
      {
        type: "system",
        id: "execution",
      },
      "singleton",
    );

    const execution = this.#activeExecution;
    if (execution === undefined) {
      return Object.freeze({
        recovered: false,
        previousPhase: "idle",
        orphanedExecutions: this.#orphanedExecutions.size,
      });
    }

    const canSeeExecutionTaskId =
      this.#canReadTask(caller, execution.taskId) ||
      this.#isAllowed(caller, "system.read", {
        type: "system",
        id: "execution",
      });

    if (!execution.logicallyFinished) {
      throw new InvalidExecutionRecoveryError(
        canSeeExecutionTaskId ? execution.taskId : undefined,
      );
    }

    this.#clearExecutionTimers(execution);
    this.#abortSafely(execution.abortController);
    this.#activeExecution = undefined;
    if (!execution.providerSettled) {
      this.#orphanedExecutions.add(execution);
    }

    if (execution.logicalTermination === "cancelled") {
      const cancelledResult = this.#ensureCancelledResult(
        execution.taskId,
        execution.agentId,
        execution.startedAt,
      );
      this.#resolveLogicalOnce(execution, cancelledResult);
    } else if (execution.logicalResult !== undefined) {
      this.#resolveLogicalOnce(execution, execution.logicalResult);
    }

    return Object.freeze({
      recovered: true,
      previousPhase: "draining",
      ...(canSeeExecutionTaskId ? { abandonedTaskId: execution.taskId } : {}),
      ...(execution.logicalTermination !== undefined
        ? { logicalTermination: execution.logicalTermination }
        : {}),
      orphanedExecutions: this.#orphanedExecutions.size,
    });
  }

  getTask(subject: Subject, taskId: TaskId): Task | undefined {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(subject, "task.read", { type: "task", id: taskId }, "entity");
    return this.#tasks.get(taskId);
  }

  getResult(subject: Subject, taskId: TaskId): TaskResult | undefined {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(
      subject,
      "result.read",
      { type: "result", id: taskId },
      "entity",
    );
    return this.#results.get(taskId);
  }

  /** Subscribes to events for tasks the caller can read; returns an idempotent unsubscribe function. */
  subscribe(subject: Subject, listener: TaskEventListener): () => void {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }
    const normalizedSubject = this.#authorize(
      subject,
      "event.subscribe",
      {
        type: "event",
        id: "task",
      },
      "singleton",
    );
    const subscription: EventSubscription = Object.freeze({
      subject: normalizedSubject,
      listener,
    });
    this.#subscriptions.add(subscription);
    let active = true;
    return () => {
      if (!active) {
        return;
      }
      active = false;
      this.#subscriptions.delete(subscription);
    };
  }

  #authorize(
    subject: Subject,
    action: Action,
    resource: Resource,
    resourceScope: AuditResourceScope,
  ): Subject {
    const normalizedSubject = normalizeSubject(subject);
    const decision = this.#permissions.authorize({
      subject: normalizedSubject,
      action,
      resource,
    });
    this.#auditLog.record(decision, normalizedSubject.kind, resourceScope);
    if (!decision.allowed) {
      throw new PermissionDeniedError(decision);
    }
    return normalizedSubject;
  }

  #isAllowed(subject: Subject, action: Action, resource: Resource): boolean {
    const decision = this.#permissions.authorize({
      subject,
      action,
      resource,
    });
    return decision.allowed;
  }

  #canReadTask(subject: Subject, taskId: TaskId): boolean {
    return this.#isAllowed(subject, "task.read", { type: "task", id: taskId });
  }

  #canReadResult(subject: Subject, taskId: TaskId): boolean {
    return this.#isAllowed(subject, "result.read", {
      type: "result",
      id: taskId,
    });
  }

  #canReadAgent(subject: Subject, agentId: AgentId): boolean {
    return this.#isAllowed(subject, "agent.read", {
      type: "agent",
      id: agentId,
    });
  }

  #canReadProvider(subject: Subject, providerId: ProviderId): boolean {
    return this.#isAllowed(subject, "provider.read", {
      type: "provider",
      id: providerId,
    });
  }

  #projectTaskForCaller(caller: Subject, task: Task): Task {
    if (this.#canReadTask(caller, task.id)) {
      return task;
    }
    return Object.freeze({
      id: task.id,
      description: REDACTED_PLACEHOLDER,
      status: task.status,
      priority: "normal",
      createdAt: REDACTED_TIMESTAMP,
    });
  }

  #projectResultForCaller(
    caller: Subject,
    taskId: TaskId,
    result: TaskResult,
  ): TaskResult {
    if (this.#canReadResult(caller, taskId)) {
      return result;
    }
    return Object.freeze({
      taskId: result.taskId,
      agentId: REDACTED_PLACEHOLDER,
      status: result.status,
      output: result.status === "succeeded" ? REDACTED_PLACEHOLDER : null,
      error:
        result.status === "failed"
          ? Object.freeze({
              code: REDACTED_RESULT_ERROR_CODE,
              message: REDACTED_PLACEHOLDER,
              retryable: false,
            })
          : null,
      startedAt: REDACTED_TIMESTAMP,
      finishedAt: REDACTED_TIMESTAMP,
    });
  }

  #handleExecutionTimeout(execution: ActiveExecution, timeoutMs: number): void {
    this.#clearTimeoutTimer(execution);
    if (execution.logicallyFinished || execution.providerSettled) {
      return;
    }

    execution.logicallyFinished = true;
    execution.logicalTermination = "timeout";

    this.#abortSafely(execution.abortController);

    const timeoutResult = this.#createFailureResultSafe(
      execution.taskId,
      execution.agentId,
      execution.startedAt,
      "execution_timeout",
      `Task execution timed out after ${timeoutMs}ms.`,
      true,
    );

    const finalized = this.#finalizeResultSafe(
      execution.taskId,
      timeoutResult,
      "timeout",
    );
    execution.logicalResult = finalized;

    // Let a cooperative provider settle on the next turn before resolving `startTask`.
    if (execution.providerSettled) {
      this.#resolveLogicalOnce(execution, finalized);
      return;
    }

    execution.settleDelayTimer = setTimeout(() => {
      execution.settleDelayTimer = undefined;
      this.#resolveLogicalOnce(execution, finalized);
    }, 0);
  }

  #handleProviderSettled(
    execution: ActiveExecution,
    outcome: ProviderOutcome,
  ): void {
    this.#clearExecutionTimers(execution);
    execution.providerSettled = true;
    this.#orphanedExecutions.delete(execution);
    this.#releaseSlotIfActive(execution);

    if (execution.logicallyFinished) {
      if (execution.logicalTermination === "cancelled") {
        const cancelledResult = this.#ensureCancelledResult(
          execution.taskId,
          execution.agentId,
          execution.startedAt,
        );
        this.#resolveLogicalOnce(execution, cancelledResult);
      } else if (execution.logicalResult !== undefined) {
        this.#resolveLogicalOnce(execution, execution.logicalResult);
      }
      return;
    }

    execution.logicallyFinished = true;
    try {
      const current = this.#tasks.get(execution.taskId);
      if (current === undefined || current.status !== "running") {
        const existing = this.#results.get(execution.taskId);
        if (existing !== undefined) {
          this.#resolveLogicalOnce(execution, existing);
          return;
        }
        const fallback = this.#finalizeInternalError(
          execution.taskId,
          execution.agentId,
          execution.startedAt,
        );
        this.#resolveLogicalOnce(execution, fallback);
        return;
      }

      const normalized: NormalizedProviderOutcome = outcome.thrown
        ? {
            result: this.#createFailureResultSafe(
              execution.taskId,
              execution.agentId,
              execution.startedAt,
              "provider_error",
              "Provider execution failed.",
              false,
            ),
            reason: "provider_error",
          }
        : this.#normalizeProviderResult(
            outcome.value,
            execution.taskId,
            execution.agentId,
            execution.startedAt,
          );

      const finalized = this.#finalizeResultSafe(
        execution.taskId,
        normalized.result,
        normalized.reason,
      );
      execution.logicalResult = finalized;
      this.#resolveLogicalOnce(execution, finalized);
    } catch {
      const fallback = this.#finalizeInternalError(
        execution.taskId,
        execution.agentId,
        execution.startedAt,
      );
      execution.logicalResult = fallback;
      this.#resolveLogicalOnce(execution, fallback);
    }
  }

  #resolveLogicalOnce(execution: ActiveExecution, result: TaskResult): void {
    const resolve = execution.resolveLogical;
    if (resolve === undefined) {
      return;
    }
    execution.resolveLogical = undefined;
    resolve(result);
  }

  #releaseSlotIfActive(execution: ActiveExecution): void {
    if (this.#activeExecution === execution) {
      this.#activeExecution = undefined;
    }
  }

  #clearTimeoutTimer(execution: ActiveExecution): void {
    if (execution.timeoutTimer !== undefined) {
      clearTimeout(execution.timeoutTimer);
      execution.timeoutTimer = undefined;
    }
  }

  #clearExecutionTimers(execution: ActiveExecution): void {
    this.#clearTimeoutTimer(execution);
    if (execution.settleDelayTimer !== undefined) {
      clearTimeout(execution.settleDelayTimer);
      execution.settleDelayTimer = undefined;
    }
  }

  #abortSafely(abortController: AbortController): void {
    if (abortController.signal.aborted) {
      return;
    }
    try {
      abortController.abort();
    } catch {
      // Isolate faulty abort listeners so cancellation and timeouts still complete.
    }
  }

  #safeReadClock(minTimestamp: IsoTimestamp): IsoTimestamp {
    try {
      return readClock(this.#clock, "TaskEngine clock", minTimestamp);
    } catch {
      return minTimestamp;
    }
  }

  #safeGenerateEventId(): string {
    try {
      return generateIdentifier(this.#idGenerator, "Event id");
    } catch {
      this.#fallbackEventSequence += 1;
      return `evt-fallback-${this.#fallbackEventSequence}`;
    }
  }

  #minTaskTimestamp(taskId: TaskId, floor?: IsoTimestamp): IsoTimestamp {
    const task = this.#tasks.get(taskId);
    return maxTimestamp(
      task?.createdAt,
      this.#tasks.getLastTimestamp(taskId),
      this.#lastEventTimestamps.get(taskId),
      floor,
    );
  }

  #applyTransition(
    taskId: TaskId,
    toStatus: TaskStatus,
    update?: TaskTransitionUpdate,
  ): Task {
    return this.#tasks.transition(taskId, toStatus, update);
  }

  #applyTransitionSafe(
    taskId: TaskId,
    toStatus: TaskStatus,
    update?: TaskTransitionUpdate,
    floor?: IsoTimestamp,
  ): Task {
    const minTimestamp = this.#minTaskTimestamp(taskId, floor);
    const timestamp = this.#safeReadClock(minTimestamp);
    return this.#tasks.transition(taskId, toStatus, update, timestamp);
  }

  #requireTask(taskId: TaskId): Task {
    const task = this.#tasks.get(taskId);
    if (task === undefined) {
      throw new TaskNotFoundError(taskId);
    }
    return task;
  }

  async #invokeProvider(
    provider: Provider,
    task: Task,
    agent: Agent,
    signal: AbortSignal,
  ): Promise<ProviderOutcome> {
    try {
      const value: unknown = await provider.execute(task, agent, { signal });
      return { thrown: false, value };
    } catch {
      return { thrown: true };
    }
  }

  #finalizeResultSafe(
    taskId: TaskId,
    result: TaskResult,
    reason: TaskTerminationReason,
  ): TaskResult {
    const existing = this.#results.get(taskId);
    const current = this.#tasks.get(taskId);
    if (existing !== undefined || current === undefined || current.status !== "running") {
      return existing ?? result;
    }

    const updated = this.#applyTransitionSafe(
      taskId,
      result.status,
      undefined,
      result.startedAt,
    );
    this.#results.set(taskId, result);

    const payload: TaskLifecycleEventPayload = {
      status: result.status,
      previousStatus: "running",
      reason,
      ...(result.status === "failed" && result.error !== null
        ? { errorCode: result.error.code }
        : {}),
    };
    this.#emitTaskEventSafe(terminalEventType(result.status), updated, payload);
    return result;
  }

  #finalizeInternalError(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
  ): TaskResult {
    const existing = this.#results.get(taskId);
    if (existing !== undefined) {
      return existing;
    }
    const failure = this.#createFailureResultSafe(
      taskId,
      agentId,
      startedAt,
      "internal_error",
      "Internal runtime error during task execution.",
      false,
    );
    return this.#finalizeResultSafe(taskId, failure, "internal_error");
  }

  #ensureCancelledResult(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
  ): TaskResult {
    const existing = this.#results.get(taskId);
    if (existing !== undefined) {
      return existing;
    }
    const finishedAt = this.#safeReadClock(
      this.#minTaskTimestamp(taskId, startedAt),
    );
    const result: TaskResult = Object.freeze({
      taskId,
      agentId,
      status: "cancelled",
      output: null,
      error: null,
      startedAt,
      finishedAt,
    });
    this.#results.set(taskId, result);
    return result;
  }

  #createFailureResultSafe(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
    code: string,
    message: string,
    retryable: boolean,
  ): TaskResult {
    const finishedAt = this.#safeReadClock(
      this.#minTaskTimestamp(taskId, startedAt),
    );
    const error = createSanitizedTaskError(
      code,
      message,
      retryable,
      this.#maxErrorMessageLength,
    );
    return Object.freeze({
      taskId,
      agentId,
      status: "failed",
      output: null,
      error,
      startedAt,
      finishedAt,
    });
  }

  #normalizeProviderResult(
    raw: unknown,
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
  ): NormalizedProviderOutcome {
    const invalid = (): NormalizedProviderOutcome => ({
      result: this.#createFailureResultSafe(
        taskId,
        agentId,
        startedAt,
        "invalid_result",
        "Provider returned an invalid TaskResult.",
        false,
      ),
      reason: "invalid_result",
    });

    try {
      assertSafePlainObject(raw, "Provider result");

      const rawTaskId = readOwnDataProperty(raw, "taskId");
      const rawAgentId = readOwnDataProperty(raw, "agentId");
      if (
        !rawTaskId.present ||
        !rawTaskId.valid ||
        rawTaskId.value !== taskId ||
        !rawAgentId.present ||
        !rawAgentId.valid ||
        rawAgentId.value !== agentId
      ) {
        return invalid();
      }

      const rawStatus = readOwnDataProperty(raw, "status");
      if (!rawStatus.present || !rawStatus.valid) {
        return invalid();
      }
      const status = rawStatus.value;
      if (
        status !== "succeeded" &&
        status !== "failed" &&
        status !== "cancelled"
      ) {
        return invalid();
      }

      const rawStartedAt = readOwnDataProperty(raw, "startedAt");
      const rawFinishedAt = readOwnDataProperty(raw, "finishedAt");
      if (
        !rawStartedAt.present ||
        !rawStartedAt.valid ||
        !rawFinishedAt.present ||
        !rawFinishedAt.valid
      ) {
        return invalid();
      }
      const resultStartedAt = rawStartedAt.value;
      const finishedAt = rawFinishedAt.value;
      if (
        !isIsoUtcTimestamp(resultStartedAt) ||
        !isIsoUtcTimestamp(finishedAt) ||
        Date.parse(finishedAt) < Date.parse(resultStartedAt)
      ) {
        return invalid();
      }

      let usage: TokenUsage | undefined;
      const rawUsageProp = readOwnDataProperty(raw, "usage");
      if (rawUsageProp.present) {
        if (!rawUsageProp.valid) {
          return invalid();
        }
        if (rawUsageProp.value !== undefined) {
          usage = normalizeTokenUsage(
            rawUsageProp.value,
            "Provider result usage",
          );
        }
      }

      const rawOutputProp = readOwnDataProperty(raw, "output");
      const rawErrorProp = readOwnDataProperty(raw, "error");
      if (
        !rawOutputProp.present ||
        !rawOutputProp.valid ||
        !rawErrorProp.present ||
        !rawErrorProp.valid
      ) {
        return invalid();
      }
      const output = rawOutputProp.value;
      const rawError = rawErrorProp.value;
      const common = {
        taskId,
        agentId,
        startedAt: resultStartedAt,
        finishedAt,
        ...(usage !== undefined ? { usage } : {}),
      };

      if (status === "succeeded") {
        if (typeof output !== "string" || rawError !== null) {
          return invalid();
        }
        return {
          result: Object.freeze({
            ...common,
            status,
            output: sanitizeOutput(output, this.#maxOutputLength),
            error: null,
          }),
          reason: "completed",
        };
      }

      if (status === "failed") {
        if (output !== null) {
          return invalid();
        }
        assertSafePlainObject(rawError, "Provider result error");
        const codeProp = readOwnDataProperty(rawError, "code");
        const messageProp = readOwnDataProperty(rawError, "message");
        const retryableProp = readOwnDataProperty(rawError, "retryable");
        if (
          !codeProp.present ||
          !codeProp.valid ||
          !messageProp.present ||
          !messageProp.valid ||
          !retryableProp.present ||
          !retryableProp.valid
        ) {
          return invalid();
        }
        const code = codeProp.value;
        const message = messageProp.value;
        const retryable = retryableProp.value;
        if (
          typeof code !== "string" ||
          code.trim().length === 0 ||
          typeof message !== "string" ||
          typeof retryable !== "boolean"
        ) {
          return invalid();
        }
        const error = createSanitizedTaskError(
          code,
          message,
          retryable,
          this.#maxErrorMessageLength,
        );
        return {
          result: Object.freeze({
            ...common,
            status,
            output: null,
            error,
          }),
          reason: "provider_failure",
        };
      }

      if (output !== null || rawError !== null) {
        return invalid();
      }
      return {
        result: Object.freeze({
          ...common,
          status,
          output: null,
          error: null,
        }),
        reason: "cancelled",
      };
    } catch {
      return invalid();
    }
  }

  #emitTaskEvent(
    type: TaskLifecycleEventType,
    task: Task,
    payload: TaskLifecycleEventPayload,
  ): void {
    const minTimestamp =
      this.#lastEventTimestamps.get(task.id) ?? task.createdAt;
    const timestamp = readClock(this.#clock, "TaskEngine clock", minTimestamp);
    const id = generateIdentifier(this.#idGenerator, "Event id");
    this.#enqueueTaskEvent(type, task, payload, id, timestamp);
  }

  #emitTaskEventSafe(
    type: TaskLifecycleEventType,
    task: Task,
    payload: TaskLifecycleEventPayload,
  ): void {
    const minTimestamp = this.#minTaskTimestamp(task.id);
    const timestamp = this.#safeReadClock(minTimestamp);
    const id = this.#safeGenerateEventId();
    this.#enqueueTaskEvent(type, task, payload, id, timestamp);
  }

  #enqueueTaskEvent(
    type: TaskLifecycleEventType,
    task: Task,
    payload: TaskLifecycleEventPayload,
    id: string,
    timestamp: IsoTimestamp,
  ): void {
    this.#lastEventTimestamps.set(task.id, timestamp);

    const event: TaskLifecycleEvent = Object.freeze({
      id,
      type,
      timestamp,
      taskId: task.id,
      ...(task.assignedAgentId !== undefined
        ? { agentId: task.assignedAgentId }
        : {}),
      payload: cloneImmutable(payload),
    });

    this.#pendingEvents.push(event);
    if (this.#emitting) {
      return;
    }

    this.#emitting = true;
    try {
      while (this.#pendingEvents.length > 0) {
        const next = this.#pendingEvents.shift();
        if (next !== undefined) {
          this.#dispatchEvent(next);
        }
      }
    } finally {
      this.#emitting = false;
    }
  }

  #dispatchEvent(event: TaskLifecycleEvent): void {
    for (const subscription of [...this.#subscriptions]) {
      if (
        event.taskId === undefined ||
        !this.#canReadTask(subscription.subject, event.taskId)
      ) {
        continue;
      }
      const deliveredEvent: TaskLifecycleEvent =
        event.payload.errorCode !== undefined &&
        !this.#canReadResult(subscription.subject, event.taskId)
          ? Object.freeze({
              ...event,
              payload: Object.freeze({
                status: event.payload.status,
                ...(event.payload.previousStatus !== undefined
                  ? { previousStatus: event.payload.previousStatus }
                  : {}),
                ...(event.payload.reason !== undefined
                  ? { reason: event.payload.reason }
                  : {}),
              }),
            })
          : event;
      try {
        const outcome = subscription.listener(deliveredEvent);
        if (isPromiseLike(outcome)) {
          void Promise.resolve(outcome).catch(() => {
            // Isolate async listener rejections.
          });
        }
      } catch {
        // Isolate sync listener errors.
      }
    }
  }
}
