import { platformIsProxy } from "./platform.js";
import type {
  Action,
  Agent,
  AgentId,
  AuditResourceScope,
  ContextContent,
  ContextId,
  ContextKind,
  ContextRecord,
  ContextScopeId,
  ContextVersionId,
  ContextVersionStatus,
  EfficiencyDecision,
  EfficiencySummary,
  Event,
  ExecutionMetrics,
  IsoTimestamp,
  Provider,
  ProviderId,
  Resource,
  ScopeTelemetry,
  PermissionDecision,
  Subject,
  SubjectId,
  SubjectKind,
  Task,
  TaskContextReferenceStatus,
  TaskId,
  TaskPriority,
  TaskResult,
  TaskResultStatus,
  TaskStatus,
  TaskTelemetry,
  TaskTerminationReason,
  TokenUsage,
  WorkEffect,
} from "../contracts/index.js";
import { AgentRegistry } from "./agent-registry.js";
import {
  AgentDisabledError,
  AgentNotAssignedError,
  ContextNotFoundError,
  EngineBusyError,
  InvalidExecutionRecoveryError,
  InvalidTaskTransitionError,
  PermissionDeniedError,
  TaskNotFoundError,
  UnknownAgentError,
  UnknownProviderError,
} from "./errors.js";
import { cloneImmutable, clonePlainInput } from "./immutable.js";
import {
  PermissionAuditLog,
  assertValidMaxAuditEntries,
} from "./permission-audit-log.js";
import { PermissionEngine, normalizeSubject } from "./permission-engine.js";
import {
  ProviderRegistry,
  type ProviderProvenance,
  type RegisterProviderOptions,
} from "./provider-registry.js";
import {
  toReadonlyAgentRegistry,
  toReadonlyContextStore,
  toReadonlyPermissionAuditLog,
  toReadonlyProviderRegistry,
  toReadonlyTaskRegistry,
  type ReadAuthorizer,
  type ReadonlyAgentRegistry,
  type ReadonlyContextStore,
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
  simulatedProviders,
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
  containsKnownSecret,
  createSanitizedTaskError,
  sanitizeOutput,
} from "./sanitization.js";
import {
  SharedContextStore,
  assertContextTaskId,
  assertValidContextId,
  assertValidContextScopeId,
  assertValidContextVersion,
  assertValidMaxContextContentBytes,
  assertValidMaxContextEntries,
  assertValidMaxContextVersionsPerEntry,
  normalizeContextReferenceInputs,
  snapshotContextInput,
  toContextResourceId,
  type ContextReferenceInput,
} from "./shared-context-store.js";
import { TaskRegistry, type TaskTransitionUpdate } from "./task-registry.js";
import { canTransitionTaskStatus } from "./task-state-machine.js";
import { aggregateExecutions, TelemetryLog } from "./telemetry.js";
import {
  compareWork, decisionRank, EfficiencyLog, MAX_EFFICIENCY_CANDIDATES, readProfile, referenceKey,
  WORK_EFFECTS, type WorkIdentity,
} from "./efficiency.js";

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

export type { TaskTerminationReason } from "../contracts/index.js";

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

export type ContextLifecycleEventType =
  | "context.created"
  | "context.updated"
  | "context.invalidated"
  | "context.referenced";

/**
 * Structural metadata emitted for shared context lifecycle events.
 * Never carries raw context content, titles, free-text reasons, or private metadata.
 */
export interface ContextLifecycleEventPayload {
  readonly scopeId: ContextScopeId;
  readonly contextId: ContextId;
  readonly kind: ContextKind;
  readonly version: number;
  readonly versionId: ContextVersionId;
  readonly previousVersion?: number;
  readonly previousVersionId?: ContextVersionId;
  readonly status: ContextVersionStatus;
  readonly actorSubjectId: SubjectId;
  readonly actorKind: SubjectKind;
  readonly sourceTaskId?: TaskId;
  readonly referencedByTaskId?: TaskId;
  readonly referenceCount?: number;
}

export type ContextLifecycleEvent = Event<ContextLifecycleEventPayload>;

export type ContextEventListener = (
  event: ContextLifecycleEvent,
) => void | Promise<void>;

export interface PublishContextRequest {
  readonly id?: ContextId;
  readonly scopeId: ContextScopeId;
  readonly kind: ContextKind;
  readonly title: string;
  readonly content: ContextContent;
  readonly sourceTaskId?: TaskId;
  readonly source?: string;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly references?: readonly ContextReferenceInput[];
}

export interface UpdateContextRequest {
  readonly expectedVersion: number;
  readonly title?: string;
  readonly content: ContextContent;
  readonly sourceTaskId?: TaskId;
  readonly source?: string;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly references?: readonly ContextReferenceInput[];
}

export interface InvalidateContextRequest {
  readonly expectedVersion?: number;
  readonly reason?: string;
}

export interface ReferenceTaskContextRequest {
  readonly scopeId: ContextScopeId;
  readonly contextId: ContextId;
  readonly version: number;
}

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
  readonly maxTelemetryTasks?: number;
  readonly executionTimeoutMs?: number;
  readonly maxOutputLength?: number;
  readonly maxErrorMessageLength?: number;
  readonly maxContextEntries?: number;
  readonly maxContextVersionsPerEntry?: number;
  readonly maxContextContentBytes?: number;
}

interface ActiveExecution {
  readonly providerId: ProviderId;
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

interface ContextEventSubscription {
  readonly subject: Subject;
  readonly listener: ContextEventListener;
}

type ProviderOutcome =
  | { readonly thrown: true }
  | { readonly thrown: false; readonly value: unknown };

interface NormalizedProviderOutcome {
  readonly result: TaskResult;
  readonly reason: TaskTerminationReason;
}

const ALLOWED_START_OPTIONS_KEYS: ReadonlySet<string> = new Set(["timeoutMs"]);
const ALLOWED_PUBLISH_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  "id",
  "scopeId",
  "kind",
  "title",
  "content",
  "sourceTaskId",
  "source",
  "tags",
  "metadata",
  "references",
]);
const ALLOWED_UPDATE_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  "expectedVersion",
  "title",
  "content",
  "sourceTaskId",
  "source",
  "tags",
  "metadata",
  "references",
]);
const ALLOWED_INVALIDATE_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  "expectedVersion",
  "reason",
]);
const ALLOWED_REFERENCE_TASK_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  "scopeId",
  "contextId",
  "version",
]);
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

function telemetrySubject(subject: Subject): Subject {
  try {
    return normalizeSubject(clonePlainInput(subject, "Subject"));
  } catch {
    throw new TypeError("Invalid telemetry subject.");
  }
}

function assertTelemetryTaskId(id: unknown): asserts id is TaskId {
  assertValidIdentifier(id, "Task id");
  if (containsKnownSecret(id)) throw new TypeError("Invalid telemetry task id.");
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
  readonly contextStore: ReadonlyContextStore;

  #permissions: PermissionEngine;
  #auditLog: PermissionAuditLog;
  #telemetry: TelemetryLog;
  #efficiency = new EfficiencyLog();
  #clock: Clock;
  #idGenerator: IdGenerator;
  #executionTimeoutMs: number;
  #maxOutputLength: number;
  #maxErrorMessageLength: number;
  #tasks: TaskRegistry;
  #agents: AgentRegistry;
  #providers: ProviderRegistry;
  #contextStore: SharedContextStore;
  #results = new Map<TaskId, TaskResult>();
  #lastEventTimestamps = new Map<TaskId, IsoTimestamp>();
  #lastContextEventTimestamps = new Map<string, IsoTimestamp>();
  #subscriptions = new Set<EventSubscription>();
  #contextSubscriptions = new Set<ContextEventSubscription>();
  #pendingEvents: TaskLifecycleEvent[] = [];
  #pendingContextEvents: ContextLifecycleEvent[] = [];
  #activeExecution: ActiveExecution | undefined;
  #orphanedExecutions = new Set<ActiveExecution>();
  #fallbackEventSequence = 0;
  #emitting = false;
  #emittingContext = false;
  #writingContext = false;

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
    if (options.maxContextEntries !== undefined) {
      assertValidMaxContextEntries(
        options.maxContextEntries,
        "TaskEngine maxContextEntries",
      );
    }
    if (options.maxContextVersionsPerEntry !== undefined) {
      assertValidMaxContextVersionsPerEntry(
        options.maxContextVersionsPerEntry,
        "TaskEngine maxContextVersionsPerEntry",
      );
    }
    if (options.maxContextContentBytes !== undefined) {
      assertValidMaxContextContentBytes(
        options.maxContextContentBytes,
        "TaskEngine maxContextContentBytes",
      );
    }
    this.#permissions = options.permissions;
    this.#telemetry = new TelemetryLog(options.maxTelemetryTasks);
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
    this.#contextStore = new SharedContextStore({
      clock: this.#clock,
      idGenerator: this.#idGenerator,
      ...(options.maxContextEntries !== undefined
        ? { maxEntries: options.maxContextEntries }
        : {}),
      ...(options.maxContextVersionsPerEntry !== undefined
        ? { maxVersionsPerEntry: options.maxContextVersionsPerEntry }
        : {}),
      ...(options.maxContextContentBytes !== undefined
        ? { maxContentBytes: options.maxContextContentBytes }
        : {}),
    });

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
    this.contextStore = toReadonlyContextStore(
      this.#contextStore,
      readAuthorizer,
      (caller, record) => this.#projectContextLinks(caller, record),
    );
  }

  registerProvider(
    subject: Subject,
    provider: Provider,
    options?: RegisterProviderOptions,
  ): Provider {
    if (
      typeof provider !== "object" ||
      provider === null ||
      Array.isArray(provider)
    ) {
      throw new TypeError("Provider must be an object.");
    }
    let provenance: ProviderProvenance | undefined;
    if (options !== undefined) {
      assertSafePlainObject(options, "RegisterProviderOptions");
      for (const key of Object.getOwnPropertyNames(options)) {
        if (key !== "provenance") {
          throw new TypeError(
            `RegisterProviderOptions contains unexpected property: ${key}`,
          );
        }
      }
      if (options.provenance !== undefined) {
        if (options.provenance !== "real" && options.provenance !== "simulated") {
          throw new TypeError(
            "RegisterProviderOptions provenance must be 'real' or 'simulated'.",
          );
        }
        provenance = options.provenance;
      }
    }
    const id = readSafeDataProperty(provider, "id", "Provider id");
    assertValidIdentifier(id, "Provider id");
    const resource: Resource = {
      type: "provider",
      id,
    };
    const normalizedSubject = normalizeSubject(subject);
    if (
      normalizedSubject.kind !== "system" &&
      normalizedSubject.kind !== "operator"
    ) {
      const evaluatedAt = readClock(this.#clock, "TaskEngine clock");
      const decision: PermissionDecision = Object.freeze({
        allowed: false,
        effect: "deny",
        reasonCode: "default-deny",
        reason:
          "Provider registration is restricted to authorized system or operator subjects.",
        subjectId: normalizedSubject.id,
        action: "provider.register",
        resource: Object.freeze({ ...resource }),
        evaluatedAt,
      });
      this.#auditLog.record(decision, normalizedSubject.kind, "entity");
      throw new PermissionDeniedError(decision);
    }
    this.#authorize(normalizedSubject, "provider.register", resource, "entity");
    return this.#providers.register(provider, id, provenance);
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
    const caller = this.#authorize(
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
    this.#telemetry.observe(task.id, "created", task.createdAt, caller.kind);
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
    this.#telemetry.observe(taskId, "queued", this.#tasks.getLastTimestamp(taskId), caller.kind);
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
      providerId: agent.providerId,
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
    this.#telemetry.observe(taskId, "started", this.#tasks.getLastTimestamp(taskId), caller.kind);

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

      this.#telemetry.observe(taskId, "invoked");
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
    this.#telemetry.observe(taskId, "terminal", this.#tasks.getLastTimestamp(taskId), caller.kind, "cancelled");

    if (isRunningActive && this.#activeExecution !== undefined) {
      const execution = this.#activeExecution;
      this.#clearExecutionTimers(execution);
      execution.logicallyFinished = true;
      execution.logicalTermination = "cancelled";
      // Materialize the cancelled result immediately and let a cooperative provider settle before resolving startTask once.
      const cancelledResult = this.#ensureCancelledResult(
        execution.taskId,
        execution.agentId,
        execution.startedAt,
      );
      execution.logicalResult = cancelledResult;
      this.#abortSafely(execution.abortController);
      if (execution.providerSettled || execution.resolveLogical === undefined) {
        this.#resolveLogicalOnce(execution, cancelledResult);
      } else {
        execution.settleDelayTimer = setTimeout(() => {
          execution.settleDelayTimer = undefined;
          this.#resolveLogicalOnce(execution, cancelledResult);
        }, 0);
      }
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
      this.#telemetry.observe(execution.taskId, "orphaned", undefined, caller.kind);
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

  getTaskTelemetry(subject: Subject, taskId: TaskId): TaskTelemetry | undefined {
    assertTelemetryTaskId(taskId);
    const resource = { type: "task", id: taskId } as const;
    const caller = this.#authorize(telemetrySubject(subject), "telemetry.task", resource, "entity");
    this.#authorize(caller, "task.read", resource, "entity");
    this.#authorize(caller, "result.read", { type: "result", id: taskId }, "entity");
    return this.#projectTelemetry(caller, taskId, true)?.metrics;
  }

  getExecutionMetrics(subject: Subject, taskIds: readonly TaskId[]): ExecutionMetrics {
    const caller = this.#authorize(
      telemetrySubject(subject), "telemetry.aggregate", { type: "system", id: "execution" }, "singleton",
    );
    this.#authorize(caller, "task.list", { type: "task", id: "all" }, "collection");
    this.#authorize(caller, "agent.list", { type: "agent", id: "all" }, "collection");
    const rows = [];
    for (const id of this.#readTaskIds(taskIds)) {
      if (!this.#isAllowed(caller, "telemetry.task", { type: "task", id }) ||
          !this.#canReadTask(caller, id) || !this.#canReadResult(caller, id)) continue;
      const row = this.#projectTelemetry(caller, id, false);
      if (row?.metrics.agentId !== undefined) rows.push(row);
    }
    return aggregateExecutions(rows);
  }

  #readTaskIds(taskIds: readonly TaskId[]): Set<TaskId> {
    if (platformIsProxy(taskIds) || !Array.isArray(taskIds) || taskIds.length > 256) {
      throw new TypeError("Expected at most 256 task IDs.");
    }
    const { ids } = clonePlainInput({ ids: taskIds }, "Telemetry query");
    for (const id of ids) assertTelemetryTaskId(id);
    return new Set(ids);
  }

  /** Returns true when EfficiencyLog still has capacity to record a new task effect classification. */
  canClassifyTaskEffect(subject: Subject): boolean {
    const resource = { type: "system", id: "efficiency" } as const;
    const caller = this.#authorize(
      telemetrySubject(subject),
      "efficiency.aggregate",
      resource,
      "singleton",
    );
    if (caller.kind === "agent") {
      const denied: PermissionDecision = {
        allowed: false,
        effect: "deny",
        reasonCode: "default-deny",
        reason: "Subject kind is not trusted to classify effects.",
        subjectId: caller.id,
        action: "efficiency.aggregate",
        resource,
        evaluatedAt: this.#safeReadClock("1970-01-01T00:00:00.000Z"),
      };
      this.#auditLog.record(denied, caller.kind, "singleton");
      throw new PermissionDeniedError(denied);
    }
    return !this.#efficiency.effectsFull;
  }

  /**
   * Trusted side-effect classification of a task (`efficiency.classify`).
   * It is immutable once set and is the only evidence that makes a result reusable.
   */
  classifyTaskEffect(subject: Subject, taskId: TaskId, effect: WorkEffect): void {
    assertTelemetryTaskId(taskId);
    if (typeof effect !== "string" || !WORK_EFFECTS.has(effect)) throw new TypeError("Invalid work effect.");
    const resource = { type: "task", id: taskId } as const;
    const caller = this.#authorize(telemetrySubject(subject), "efficiency.classify", resource, "entity");
    this.#authorize(caller, "task.read", resource, "entity");
    // Only trusted hosts and operators classify; an agent must never shape its own reuse eligibility.
    if (caller.kind === "agent") {
      const denied: PermissionDecision = {
        allowed: false, effect: "deny", reasonCode: "default-deny", reason: "Subject kind is not trusted to classify effects.",
        subjectId: caller.id, action: "efficiency.classify", resource, evaluatedAt: this.#safeReadClock("1970-01-01T00:00:00.000Z"),
      };
      this.#auditLog.record(denied, caller.kind, "entity");
      throw new PermissionDeniedError(denied);
    }
    this.#requireTask(taskId);
    this.#efficiency.classify(taskId, effect);
  }

  /**
   * Advisory redundancy check before dispatch. Compares the task only with earlier tasks
   * the caller can fully read, by exact declared identity (never by text similarity).
   * It changes no task state; nothing is skipped, reused or counted as saved.
   */
  evaluateEfficiency(subject: Subject, taskId: TaskId): EfficiencyDecision | undefined {
    assertTelemetryTaskId(taskId);
    const resource = { type: "task", id: taskId } as const;
    const caller = this.#authorize(telemetrySubject(subject), "efficiency.evaluate", resource, "entity");
    this.#authorize(caller, "task.read", resource, "entity");
    const task = this.#tasks.get(taskId);
    if (!task) return undefined;
    const agent = task.assignedAgentId === undefined ? undefined : this.#agents.get(task.assignedAgentId);
    if (agent) {
      this.#authorize(caller, "agent.read", { type: "agent", id: agent.id }, "entity");
      this.#authorize(caller, "provider.read", { type: "provider", id: agent.providerId }, "entity");
    }
    const evaluatedAt = this.#safeReadClock(task.createdAt);
    const make = (
      kind: EfficiencyDecision["kind"], reason: EfficiencyDecision["reason"], extra: Partial<EfficiencyDecision> = {},
    ): EfficiencyDecision => Object.freeze({
      taskId, kind, reason, sharedContext: Object.freeze([]), evidence: Object.freeze([]),
      limitations: Object.freeze(["advisory_only"]), applied: false as const, evaluatedAt,
      examined: 0, searchComplete: true, ...extra,
    });
    let decision: EfficiencyDecision;
    if (task.status !== "pending" && task.status !== "queued") {
      decision = make("not_eligible", "task_already_dispatched");
    } else {
      decision = this.#searchRedundancy(caller, task, make);
    }
    this.#efficiency.record(caller.id, decision);
    return decision;
  }

  #identify(caller: Subject, task: Task): { identity: WorkIdentity; refs: readonly TaskContextReferenceStatus[] } | undefined {
    const agent = task.assignedAgentId === undefined ? undefined : this.#agents.get(task.assignedAgentId);
    if (task.assignedAgentId !== undefined && (!agent || !this.#canReadAgent(caller, agent.id) ||
        !this.#canReadProvider(caller, agent.providerId))) return undefined;
    const refs = this.#contextStore.getTaskReferences(task.id);
    const readable = refs.every(ref => this.#canReadContext(caller, ref.scopeId, ref.contextId));
    return {
      refs,
      identity: {
        description: task.description,
        profile: readProfile(task.metadata),
        references: readable ? refs.map(referenceKey).sort() : undefined,
        providerId: agent?.providerId,
      },
    };
  }

  #searchRedundancy(
    caller: Subject,
    task: Task,
    make: (kind: EfficiencyDecision["kind"], reason: EfficiencyDecision["reason"], extra?: Partial<EfficiencyDecision>) => EfficiencyDecision,
  ): EfficiencyDecision {
    const mine = this.#identify(caller, task)!;
    const all = this.#tasks.list();
    let examined = 0;
    let searchComplete = true;
    let best: EfficiencyDecision | undefined;
    // Newest first; only tasks fully readable by the caller are ever compared or counted.
    for (let i = all.length - 1; i >= 0; i--) {
      const other = all[i]!;
      if (other.id === task.id || containsKnownSecret(other.id) || !this.#canReadTask(caller, other.id)) continue;
      const theirs = this.#identify(caller, other);
      if (!theirs || theirs.identity.references === undefined) continue;
      const result = this.#results.get(other.id);
      const done = other.status === "succeeded" || other.status === "failed" || other.status === "cancelled";
      if (done && (!result || !this.#canReadResult(caller, other.id))) continue;
      if (examined >= MAX_EFFICIENCY_CANDIDATES) { searchComplete = false; break; }
      examined++;
      const { verdict, evidence } = compareWork(mine.identity, theirs.identity);
      if (verdict === "not_equivalent") continue;
      const mineKeys = new Set(mine.identity.references ?? []);
      const shared = theirs.refs.filter(ref => mineKeys.has(referenceKey(ref)));
      const sharedContext = Object.freeze(shared.map(({ scopeId, contextId, version, versionId }) =>
        Object.freeze({ scopeId, contextId, version, versionId })));
      const limitations: string[] = ["advisory_only"];
      let kind: EfficiencyDecision["kind"];
      let reason: EfficiencyDecision["reason"];
      if (verdict === "potential") [kind, reason] = ["potential_duplicate", "textual_match_only"];
      else if (verdict === "insufficient") [kind, reason] = ["insufficient_evidence", "dimension_unverifiable"];
      else if (!done) [kind, reason] = ["potential_duplicate", "in_flight_equivalent"];
      else if (other.status !== "succeeded" || result!.status !== "succeeded" || result!.output === null ||
          result!.error !== null || result!.taskId !== other.id) [kind, reason] = ["not_eligible", "prior_not_successful"];
      else {
        const effects = [this.#efficiency.effectOf(task.id), this.#efficiency.effectOf(other.id)];
        if (effects.includes(undefined)) [kind, reason] = ["not_eligible", "effect_unclassified"];
        else if (effects.some(effect => effect !== "pure_query")) [kind, reason] = ["not_eligible", "effect_not_reusable"];
        else if (shared.some(ref => ref.status === "invalidated")) [kind, reason] = ["not_eligible", "context_invalidated"];
        else {
          [kind, reason] = ["reusable_result", "verified_result"];
          // Shared context says nothing about files or other state outside UAO.
          limitations.push("external_state_not_verified");
          if (shared.some(ref => ref.status === "superseded")) limitations.push("superseded_context_version");
        }
      }
      const next = make(kind, reason, {
        candidateTaskId: other.id, sharedContext, evidence, limitations: Object.freeze(limitations),
      });
      if (!best || decisionRank(next) < decisionRank(best)) best = next;
    }
    const final = best ?? make("execute", "no_equivalent_work");
    const limits = searchComplete ? final.limitations : Object.freeze([...final.limitations, "search_limit_reached"]);
    return Object.freeze({ ...final, limitations: limits, examined, searchComplete });
  }

  /** Cheap local revalidation of a retained recommendation; it never searches or records anything. */
  #stillValid(caller: Subject, task: Task, decision: EfficiencyDecision): boolean {
    const candidateId = decision.candidateTaskId;
    if (candidateId === undefined || (task.status !== "pending" && task.status !== "queued")) return false;
    const other = this.#tasks.get(candidateId);
    if (!other || !this.#canReadTask(caller, candidateId)) return false;
    const isInFlight = decision.reason === "in_flight_equivalent";
    if (isInFlight) {
      if (other.status !== "pending" && other.status !== "queued" && other.status !== "running") return false;
    } else {
      const result = this.#results.get(candidateId);
      if (other.status !== "succeeded" || !result || result.status !== "succeeded" || !this.#canReadResult(caller, candidateId)) {
        return false;
      }
    }
    const taskRefs = this.#contextStore.getTaskReferences(task.id);
    const candidateRefs = this.#contextStore.getTaskReferences(candidateId);
    if (taskRefs.length !== decision.sharedContext.length || candidateRefs.length !== decision.sharedContext.length) {
      return false;
    }
    if (!taskRefs.every(ref => this.#canReadContext(caller, ref.scopeId, ref.contextId)) ||
        !candidateRefs.every(ref => this.#canReadContext(caller, ref.scopeId, ref.contextId))) {
      return false;
    }
    const expected = decision.sharedContext.map(referenceKey).sort();
    const mine = taskRefs.map(referenceKey).sort();
    const theirs = candidateRefs.map(referenceKey).sort();
    if (!expected.every((key, i) => mine[i] === key && theirs[i] === key)) return false;
    return isInFlight || taskRefs.every(ref => ref.status !== "invalidated");
  }

  /** Work breakdown of visible tasks, kept separate so unexecuted work never degrades execution metrics. */
  getEfficiencySummary(subject: Subject, taskIds: readonly TaskId[]): EfficiencySummary {
    const caller = this.#authorize(
      telemetrySubject(subject), "efficiency.aggregate", { type: "system", id: "efficiency" }, "singleton",
    );
    this.#authorize(caller, "task.list", { type: "task", id: "all" }, "collection");
    const counts = { executed: 0, pending: 0, cancelledWithoutInvocation: 0, unknown: 0 };
    const executedTaskIds: TaskId[] = [];
    let evaluated = 0;
    let redundancyDetected = 0;
    let reuseRecommended = 0;
    let staleRecommendations = 0;
    let decisionCoverage: EfficiencySummary["decisionCoverage"] = "complete";
    for (const id of this.#readTaskIds(taskIds)) {
      const task = this.#tasks.get(id);
      if (!task || !this.#canReadTask(caller, id) || !this.#canReadResult(caller, id)) continue;
      const { timing } = this.#telemetry.snapshot(id);
      if (timing.observations.some(point => point.phase === "invoked")) {
        counts.executed++;
        executedTaskIds.push(id);
      } else if (timing.coverage !== "complete") counts.unknown++; // absence of observations proves nothing
      else if (task.status === "pending" || task.status === "queued" || task.status === "running") counts.pending++;
      else if (task.status === "cancelled") counts.cancelledWithoutInvocation++;
      else counts.unknown++;
      const decision = this.#efficiency.recorded(caller.id, id);
      if (!decision) {
        if (this.#efficiency.full) decisionCoverage = "incomplete";
        continue;
      }
      evaluated++;
      if (decision.reason !== "in_flight_equivalent" && decision.reason !== "verified_result") continue;
      if (!this.#stillValid(caller, task, decision)) { staleRecommendations++; continue; }
      redundancyDetected++;
      if (decision.reason === "verified_result") reuseRecommended++;
    }
    return Object.freeze({
      ...counts, executedTaskIds: Object.freeze(executedTaskIds), evaluated, redundancyDetected,
      reuseRecommended, staleRecommendations, decisionCoverage, applied: 0 as const, savings: "unknown" as const,
    });
  }

  getScopeTelemetry(subject: Subject, scopeId: ContextScopeId): ScopeTelemetry {
    assertValidContextScopeId(scopeId);
    const resource = { type: "context", id: `${scopeId}:all` } as const;
    const caller = this.#authorize(telemetrySubject(subject), "telemetry.scope", resource, "collection");
    this.#authorize(caller, "context.list", resource, "collection");
    let published = 0;
    let updated = 0;
    let invalidated = 0;
    // Each committed version after the first represents one update.
    for (const record of this.#contextStore.listByScope(scopeId)) {
      if (!this.#canMeasureContext(caller, scopeId, record.id)) continue;
      published++;
      updated += record.latestVersion - 1;
      if (record.invalidatedAt !== undefined) invalidated++;
    }
    return Object.freeze({ scopeId, published, updated, invalidated });
  }

  #canMeasureContext(caller: Subject, scopeId: ContextScopeId, contextId: ContextId): boolean {
    return this.#canReadContext(caller, scopeId, contextId) &&
      this.#isAllowed(caller, "telemetry.context", {
        type: "context", id: toContextResourceId(scopeId, contextId),
      });
  }

  #projectTelemetry(caller: Subject, taskId: TaskId, includeReferences: boolean) {
    const task = this.#tasks.get(taskId);
    if (!task) return undefined;
    const agentId = task.assignedAgentId;
    const agent = agentId === undefined ? undefined : this.#agents.get(agentId);
    if (agentId !== undefined && (!agent || containsKnownSecret(agentId) ||
        containsKnownSecret(agent.providerId) || !this.#canReadAgent(caller, agentId) ||
        !this.#isAllowed(caller, "telemetry.agent", { type: "agent", id: agentId }) ||
        !this.#canReadProvider(caller, agent.providerId))) return undefined;

    const references = includeReferences ? this.#contextStore.getTaskReferences(taskId)
      .filter(ref => this.#canMeasureContext(caller, ref.scopeId, ref.contextId))
      .map(({ scopeId, contextId, version, versionId, referencedAt }) =>
        Object.freeze({ scopeId, contextId, version, versionId, referencedAt })) : [];
    if (task !== this.#tasks.get(taskId)) return undefined;
    const provider = agent && this.#providers.get(agent.providerId);
    const simulated =
      agent !== undefined &&
      provider !== undefined &&
      (simulatedProviders.has(provider) ||
        this.#providers.getProvenance(agent.providerId) === "simulated");
    const usage = this.#results.get(taskId)?.usage;
    const { timing, interval } = this.#telemetry.snapshot(taskId);
    const metrics: TaskTelemetry = Object.freeze({
      taskId, status: task.status,
      ...(agent ? { agentId: agent.id, providerId: agent.providerId } : {}),
      simulated,
      ...timing,
      references: Object.freeze(references),
      activityMs: "unknown",
      usage: usage ?? "unknown",
      usageSource: !usage ? "unknown" : simulated ? "simulated" : "declared",
      cost: "unknown",
      quota: "unknown",
    });
    return { metrics, interval };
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

  /**
   * Publishes a new versioned context item inside an explicit scope.
   * Redacts content and provenance in the returned record if the caller lacks `context.read`.
   */
  publishContext(
    subject: Subject,
    request: PublishContextRequest,
  ): ContextRecord {
    return this.#writeContext(() => {
      const input = snapshotContextInput(request, ALLOWED_PUBLISH_CONTEXT_KEYS, "PublishContextRequest");
      const { id, scopeId } = input;
      assertValidContextScopeId(scopeId, "Context scopeId");
      if (id !== undefined) assertValidContextId(id, "Context id");
      const caller = this.#authorize(
        subject,
        "context.create",
        { type: "context", id: `${scopeId}:${id ?? "new"}` },
        "entity",
      );
      const links = this.#authorizeContextLinks(caller, scopeId, input);
      const change = this.#contextStore.prepareCreate({ ...input, ...links, actor: caller });
      return this.#commitContextRecord("context.created", change, caller);
    });
  }

  /** Appends a version only if the expected version is still current. */
  updateContext(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
    request: UpdateContextRequest,
  ): ContextRecord {
    return this.#writeContext(() => {
      const input = snapshotContextInput(request, ALLOWED_UPDATE_CONTEXT_KEYS, "UpdateContextRequest");
      assertValidContextVersion(input.expectedVersion, "Context expectedVersion");
      const { caller, canRead } = this.#authorizeContextChange(subject, "context.update", scopeId, contextId);
      const links = this.#authorizeContextLinks(caller, scopeId, input);
      const change = this.#contextStore.prepareUpdate(scopeId, contextId, {
        ...input,
        ...links,
        actor: caller,
        revealCurrentVersionOnConflict: canRead,
      });
      return this.#commitContextRecord("context.updated", change, caller);
    });
  }

  /** Invalidates the item while preserving its historical versions. */
  invalidateContext(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
    request?: InvalidateContextRequest,
  ): ContextRecord {
    return this.#writeContext(() => {
      const input = snapshotContextInput(
        request === undefined ? {} : request,
        ALLOWED_INVALIDATE_CONTEXT_KEYS,
        "InvalidateContextRequest",
      );
      const { caller, canRead } = this.#authorizeContextChange(subject, "context.invalidate", scopeId, contextId);
      const change = this.#contextStore.prepareInvalidation(scopeId, contextId, {
        ...input,
        actor: caller,
        revealCurrentVersionOnConflict: canRead,
      });
      return this.#commitContextRecord("context.invalidated", change, caller);
    });
  }

  /** Records that a task consumed a specific authorized context version. */
  referenceTaskContext(
    subject: Subject,
    taskId: TaskId,
    request: ReferenceTaskContextRequest,
  ): TaskContextReferenceStatus {
    return this.#writeContext(() => {
      assertContextTaskId(taskId);
      const { scopeId, contextId, version } = snapshotContextInput(
        request,
        ALLOWED_REFERENCE_TASK_CONTEXT_KEYS,
        "ReferenceTaskContextRequest",
      );
      assertValidContextScopeId(scopeId, "Context scopeId");
      assertValidContextId(contextId, "Context id");
      assertValidContextVersion(version, "Context version");

      // Check both resources before looking up either one.
      const resource = { type: "context", id: toContextResourceId(scopeId, contextId) } as const;
      const caller = this.#authorize(subject, "context.reference", resource, "entity");
      this.#authorize(caller, "context.read", resource, "entity");
      this.#authorize(caller, "task.read", { type: "task", id: taskId }, "entity");
      this.#requireTask(taskId);

      const { reference, kind, commit } = this.#contextStore.prepareTaskReference(
        taskId, scopeId, contextId, version, caller.id,
        (scope, id) => this.#canReadContext(caller, scope, id),
      );
      if (commit) {
        this.#commitContextReference(reference, kind, caller, commit);
      }
      return reference;
    });
  }

  #authorizeContextChange(
    subject: Subject,
    action: "context.update" | "context.invalidate",
    scopeId: ContextScopeId,
    contextId: ContextId,
  ) {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    const resource = { type: "context", id: toContextResourceId(scopeId, contextId) } as const;
    const caller = this.#authorize(subject, action, resource, "entity");
    const canRead = this.#canReadContext(caller, scopeId, contextId);
    const owner = this.#contextStore.getOwnerSubjectId(scopeId, contextId);
    // Without read access a missing item follows the same path as another owner's item.
    if (owner !== caller.id && (owner !== undefined || !canRead)) {
      this.#authorize(caller, `${action}-any`, resource, "entity");
    }
    if (owner === undefined) throw new ContextNotFoundError(scopeId, contextId);
    return { caller, canRead };
  }

  #authorizeContextLinks(
    caller: Subject,
    scopeId: ContextScopeId,
    input: PublishContextRequest | UpdateContextRequest,
  ) {
    const { sourceTaskId } = input;
    const references = normalizeContextReferenceInputs(input.references, scopeId);
    if (sourceTaskId !== undefined) {
      assertContextTaskId(sourceTaskId);
      this.#authorize(caller, "task.read", { type: "task", id: sourceTaskId }, "entity");
    }
    for (const ref of references ?? []) {
      this.#authorize(
        caller,
        "context.read",
        { type: "context", id: toContextResourceId(ref.scopeId, ref.contextId) },
        "entity",
      );
    }
    if (sourceTaskId !== undefined) this.#requireTask(sourceTaskId);
    return references === undefined ? {} : { references };
  }

  #writeContext<T>(write: () => T): T {
    if (this.#writingContext) throw new Error("Context write already in progress.");
    this.#writingContext = true;
    try {
      return write();
    } finally {
      this.#writingContext = false;
      this.#drainContextEvents();
    }
  }

  /** Returns authorized context references recorded for a task with live staleness status. */
  getTaskContextReferences(
    subject: Subject,
    taskId: TaskId,
  ): readonly TaskContextReferenceStatus[] {
    assertContextTaskId(taskId);
    const caller = this.#authorize(
      subject,
      "task.read",
      { type: "task", id: taskId },
      "entity",
    );
    if (!this.#tasks.has(taskId)) {
      return Object.freeze([]);
    }
    return Object.freeze(
      this.#contextStore
        .getTaskReferences(taskId)
        .filter((ref) =>
          this.#canReadContext(caller, ref.scopeId, ref.contextId),
        ),
    );
  }

  /** Subscribes to shared context lifecycle events for context items the caller can read. */
  subscribeContext(
    subject: Subject,
    listener: ContextEventListener,
  ): () => void {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }
    const normalizedSubject = this.#authorize(
      subject,
      "event.subscribe",
      {
        type: "event",
        id: "context",
      },
      "singleton",
    );
    const subscription: ContextEventSubscription = Object.freeze({
      subject: normalizedSubject,
      listener,
    });
    this.#contextSubscriptions.add(subscription);
    let active = true;
    return () => {
      if (!active) {
        return;
      }
      active = false;
      this.#contextSubscriptions.delete(subscription);
    };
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

  #canReadContext(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): boolean {
    return this.#isAllowed(subject, "context.read", {
      type: "context",
      id: toContextResourceId(scopeId, contextId),
    });
  }

  #visibleReferences(caller: Subject, record: ContextRecord) {
    return record.references?.filter((ref) =>
      this.#canReadContext(caller, ref.scopeId, ref.contextId),
    );
  }

  #projectContextLinks(caller: Subject, record: ContextRecord): ContextRecord {
    const { provenance } = record;
    const { sourceTaskId, producerSubjectId, producerKind, producerAgentId } = provenance;
    const visible = this.#visibleReferences(caller, record);
    const taskVisible = sourceTaskId === undefined || this.#canReadTask(caller, sourceTaskId);
    if (taskVisible && visible?.length === record.references?.length) return record;

    // Free-form provenance can repeat private identifiers. Keep only structural attribution.
    const { references: _omitted, ...base } = record;
    return Object.freeze({
      ...base,
      provenance: Object.freeze({
        producerSubjectId,
        producerKind,
        ...(producerAgentId !== undefined ? { producerAgentId } : {}),
        ...(taskVisible && sourceTaskId !== undefined ? { sourceTaskId } : {}),
      }),
      ...(visible?.length ? { references: Object.freeze(visible) } : {}),
    });
  }

  #projectContextForCaller(
    caller: Subject,
    record: ContextRecord,
  ): ContextRecord {
    if (this.#canReadContext(caller, record.scopeId, record.id)) {
      return this.#projectContextLinks(caller, record);
    }
    return Object.freeze({
      id: record.id,
      scopeId: record.scopeId,
      kind: record.kind,
      title: REDACTED_PLACEHOLDER,
      content: Object.freeze({ kind: "text", text: REDACTED_PLACEHOLDER }),
      version: record.version,
      versionId: record.versionId,
      createdAt: REDACTED_TIMESTAMP,
      ownerSubjectId: REDACTED_PLACEHOLDER,
      provenance: Object.freeze({
        producerSubjectId: REDACTED_PLACEHOLDER,
        producerKind: "system",
      }),
      status: record.status,
      isCurrent: record.isCurrent,
      latestVersion: record.latestVersion,
      latestVersionId: record.latestVersionId,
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
    this.#telemetry.observe(execution.taskId, "settled");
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
            execution.providerId,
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

    this.#telemetry.observe(taskId, "terminal", this.#tasks.getLastTimestamp(taskId), "system", reason);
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
    providerId: ProviderId,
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
      const rawProviderId = readOwnDataProperty(raw, "providerId");
      if (
        (rawProviderId.present && (!rawProviderId.valid || rawProviderId.value !== providerId)) ||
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

  #commitContextRecord(
    type: "context.created" | "context.updated" | "context.invalidated",
    change: { readonly record: ContextRecord; readonly commit: () => void },
    actor: Subject,
  ): ContextRecord {
    const { record, commit } = change;
    const response = this.#projectContextForCaller(actor, record);
    const resourceKey = toContextResourceId(record.scopeId, record.id);
    const minTimestamp = maxTimestamp(
      this.#lastContextEventTimestamps.get(resourceKey),
      record.createdAt,
      record.invalidatedAt,
    );
    const timestamp = readClock(this.#clock, "TaskEngine clock", minTimestamp);
    const id = generateIdentifier(this.#idGenerator, "Event id");
    const payload: ContextLifecycleEventPayload = {
      scopeId: record.scopeId,
      contextId: record.id,
      kind: record.kind,
      version: record.version,
      versionId: record.versionId,
      ...(record.version > 1 ? { previousVersion: record.version - 1 } : {}),
      ...(record.previousVersionId !== undefined
        ? { previousVersionId: record.previousVersionId }
        : {}),
      status: record.status,
      actorSubjectId: actor.id,
      actorKind: actor.kind,
      ...(record.provenance.sourceTaskId !== undefined &&
      type !== "context.invalidated"
        ? { sourceTaskId: record.provenance.sourceTaskId }
        : {}),
      ...(record.references !== undefined && type !== "context.invalidated"
        ? { referenceCount: record.references.length }
        : {}),
    };
    const event: ContextLifecycleEvent = Object.freeze({
      id,
      type,
      timestamp,
      ...(payload.sourceTaskId !== undefined
        ? { taskId: payload.sourceTaskId }
        : {}),
      ...(actor.agentId !== undefined ? { agentId: actor.agentId } : {}),
      payload: cloneImmutable(payload),
    });
    this.#commitContextEvent(resourceKey, event, commit);
    return response;
  }

  #commitContextReference(
    reference: TaskContextReferenceStatus,
    kind: ContextKind,
    actor: Subject,
    commit: () => void,
  ): void {
    const resourceKey = toContextResourceId(
      reference.scopeId,
      reference.contextId,
    );
    const minTimestamp = maxTimestamp(
      this.#lastContextEventTimestamps.get(resourceKey),
      reference.referencedAt,
    );
    const timestamp = readClock(this.#clock, "TaskEngine clock", minTimestamp);
    const id = generateIdentifier(this.#idGenerator, "Event id");
    const payload: ContextLifecycleEventPayload = {
      scopeId: reference.scopeId,
      contextId: reference.contextId,
      kind,
      version: reference.version,
      versionId: reference.versionId,
      status: reference.status,
      actorSubjectId: actor.id,
      actorKind: actor.kind,
      referencedByTaskId: reference.taskId,
    };
    const event: ContextLifecycleEvent = Object.freeze({
      id,
      type: "context.referenced",
      timestamp,
      taskId: reference.taskId,
      ...(actor.agentId !== undefined ? { agentId: actor.agentId } : {}),
      payload: cloneImmutable(payload),
    });
    this.#commitContextEvent(resourceKey, event, commit);
  }

  #commitContextEvent(
    resourceKey: string,
    event: ContextLifecycleEvent,
    commit: () => void,
  ): void {
    // All fallible collaborators have finished. Publish state and queue together.
    commit();
    this.#lastContextEventTimestamps.set(resourceKey, event.timestamp);
    this.#pendingContextEvents.push(event);
  }

  #drainContextEvents(): void {
    if (this.#emittingContext) {
      return;
    }

    this.#emittingContext = true;
    try {
      while (this.#pendingContextEvents.length > 0) {
        const next = this.#pendingContextEvents.shift();
        if (next !== undefined) {
          this.#dispatchContextEvent(next);
        }
      }
    } finally {
      this.#emittingContext = false;
    }
  }

  #dispatchContextEvent(event: ContextLifecycleEvent): void {
    const { sourceTaskId, referenceCount, ...fields } = event.payload;
    const { scopeId, contextId, referencedByTaskId } = fields;
    for (const { subject, listener } of [...this.#contextSubscriptions]) {
      try {
        if (!this.#canReadContext(subject, scopeId, contextId)) continue;
        if (referencedByTaskId !== undefined && !this.#canReadTask(subject, referencedByTaskId)) {
          continue;
        }

        let delivered = event;
        if (sourceTaskId !== undefined || referenceCount !== undefined) {
          const task = sourceTaskId !== undefined && this.#canReadTask(subject, sourceTaskId)
            ? sourceTaskId : undefined;
          // A previous observer may already have published a newer version.
          const record = referenceCount === undefined ? undefined :
            this.#contextStore.getVersion(scopeId, contextId, fields.version);
          const count = record && this.#visibleReferences(subject, record)?.length;
          delivered = Object.freeze({
            id: event.id,
            type: event.type,
            timestamp: event.timestamp,
            ...(event.agentId !== undefined ? { agentId: event.agentId } : {}),
            ...(task !== undefined ? { taskId: task } : {}),
            payload: Object.freeze({
              ...fields,
              ...(task !== undefined ? { sourceTaskId: task } : {}),
              ...(count ? { referenceCount: count } : {}),
            }),
          });
        }
        const outcome = listener(delivered);
        if (isPromiseLike(outcome)) {
          void Promise.resolve(outcome).catch(() => {
            // Isolate async listener rejections.
          });
        }
      } catch {
        // A failed authorization check or listener affects only this delivery.
      }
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
