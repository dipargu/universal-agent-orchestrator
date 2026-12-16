import type {
  Action,
  Agent,
  AgentId,
  Event,
  IsoTimestamp,
  Provider,
  Resource,
  Subject,
  Task,
  TaskError,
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
  systemClock,
  type Clock,
  type IdGenerator,
} from "./runtime.js";
import { TaskRegistry, type TaskTransitionUpdate } from "./task-registry.js";

/** Datos para crear una tarea desde el motor. */
export interface CreateTaskRequest {
  /** Identificador explícito opcional; si falta, se genera uno. */
  readonly id?: TaskId;
  readonly description: string;
  readonly priority?: TaskPriority;
  readonly parentId?: TaskId;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Eventos de ciclo de vida emitidos por el motor en esta fase. */
export type TaskLifecycleEventType =
  | "task.created"
  | "task.queued"
  | "task.started"
  | "task.succeeded"
  | "task.failed"
  | "task.cancelled";

/** Payload mínimo de un evento de ciclo de vida. */
export interface TaskLifecycleEventPayload {
  readonly status: TaskStatus;
  readonly previousStatus?: TaskStatus;
}

/** Evento de ciclo de vida de una tarea. */
export type TaskLifecycleEvent = Event<TaskLifecycleEventPayload>;

/** Observador síncrono o asíncrono de eventos del motor. */
export type TaskEventListener = (
  event: TaskLifecycleEvent,
) => void | Promise<void>;

/** Opciones del motor; el reloj y el generador de IDs son inyectables. */
export interface TaskEngineOptions {
  /** Motor de permisos obligatorio; sin políticas todo queda denegado. */
  readonly permissions: PermissionEngine;
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
  /** Capacidad máxima del registro de auditoría en memoria (por defecto 1000). */
  readonly maxAuditEntries?: number;
}

interface ActiveExecution {
  readonly taskId: TaskId;
  readonly abortController: AbortController;
}

interface EventSubscription {
  readonly subject: Subject;
  readonly listener: TaskEventListener;
}

type ProviderOutcome =
  | { readonly thrown: true }
  | { readonly thrown: false; readonly value: unknown };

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

/**
 * Motor de tareas en memoria.
 *
 * Ejecuta como máximo una tarea simultánea por instancia. Todas las
 * operaciones públicas (mutantes, de lectura, de suscripción a eventos y de
 * auditoría) exigen un `Subject` procedente de una frontera de confianza y
 * pasan por `PermissionEngine` con registro en auditoría acotada en memoria.
 * Las transiciones internas consecuentes no se reautorizan y no son accesibles
 * desde fuera.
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
  #tasks: TaskRegistry;
  #agents: AgentRegistry;
  #providers: ProviderRegistry;
  #results = new Map<TaskId, TaskResult>();
  #lastEventTimestamps = new Map<TaskId, IsoTimestamp>();
  #subscriptions = new Set<EventSubscription>();
  #pendingEvents: TaskLifecycleEvent[] = [];
  #activeExecution: ActiveExecution | undefined;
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
    this.#permissions = options.permissions;
    this.#auditLog = new PermissionAuditLog(
      options.maxAuditEntries !== undefined
        ? { maxEntries: options.maxAuditEntries }
        : {},
    );
    this.#clock = options.clock ?? systemClock;
    this.#idGenerator = options.idGenerator ?? defaultIdGenerator;
    this.#tasks = new TaskRegistry({
      clock: this.#clock,
      idGenerator: this.#idGenerator,
    });
    this.#agents = new AgentRegistry();
    this.#providers = new ProviderRegistry();

    const readAuthorizer: ReadAuthorizer = Object.freeze({
      authorize: (subject: Subject, action: Action, resource: Resource) =>
        this.#authorize(subject, action, resource),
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

  /** Registra un proveedor tras comprobar `provider.register`. */
  registerProvider(subject: Subject, provider: Provider): Provider {
    if (
      typeof provider !== "object" ||
      provider === null ||
      Array.isArray(provider)
    ) {
      throw new TypeError("Provider must be an object.");
    }
    const idDescriptor = Object.getOwnPropertyDescriptor(provider, "id");
    if (
      idDescriptor !== undefined &&
      (idDescriptor.get !== undefined || idDescriptor.set !== undefined)
    ) {
      throw new TypeError("Provider id must not be an accessor property.");
    }
    assertValidIdentifier(provider.id, "Provider id");
    this.#authorize(subject, "provider.register", {
      type: "provider",
      id: provider.id,
    });
    return this.#providers.register(provider);
  }

  /** Registra un agente tras comprobar `agent.register`. */
  registerAgent(subject: Subject, agent: Agent): Agent {
    assertSafePlainObject(agent, "Agent");
    assertValidIdentifier(agent.id, "Agent id");
    this.#authorize(subject, "agent.register", {
      type: "agent",
      id: agent.id,
    });
    return this.#agents.register(agent);
  }

  /** Crea una tarea en `pending` y emite `task.created`. */
  createTask(subject: Subject, request: CreateTaskRequest): Task {
    assertSafePlainObject(request, "CreateTaskRequest");
    if (request.id !== undefined) {
      assertValidIdentifier(request.id, "Task id");
    }
    this.#authorize(subject, "task.create", {
      type: "task",
      id: request.id ?? "new",
    });
    const task = this.#tasks.create({
      ...(request.id !== undefined ? { id: request.id } : {}),
      description: request.description,
      ...(request.priority !== undefined ? { priority: request.priority } : {}),
      ...(request.parentId !== undefined ? { parentId: request.parentId } : {}),
      ...(request.metadata !== undefined ? { metadata: request.metadata } : {}),
    });
    this.#emitTaskEvent("task.created", task, { status: "pending" });
    return task;
  }

  /**
   * Valida agente y proveedor, asigna el agente y pasa la tarea a `queued`.
   * La tarea permanece `pending` si la validación falla.
   */
  queueTask(subject: Subject, taskId: TaskId, agentId: AgentId): Task {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(subject, "task.queue", { type: "task", id: taskId });
    assertValidIdentifier(agentId, "Agent id");
    const task = this.#requireTask(taskId);
    if (task.status !== "pending") {
      throw new InvalidTaskTransitionError(task.status, "queued");
    }
    const agent = this.#agents.get(agentId);
    if (agent === undefined) {
      throw new UnknownAgentError(agentId);
    }
    if (!agent.enabled) {
      throw new AgentDisabledError(agent.id);
    }
    if (!this.#providers.has(agent.providerId)) {
      throw new UnknownProviderError(agent.providerId);
    }

    const queued = this.#applyTransition(taskId, "queued", {
      assignedAgentId: agent.id,
    });
    this.#emitTaskEvent("task.queued", queued, {
      status: "queued",
      previousStatus: "pending",
    });
    return queued;
  }

  /**
   * Ejecuta una tarea en cola con el proveedor de su agente asignado.
   *
   * Resuelve con el `TaskResult` final normalizado (incluidos fallos del
   * proveedor). Rechaza errores de uso: permiso denegado, tarea inexistente,
   * estado inválido, agente/proveedor inválido o motor ocupado.
   */
  async startTask(subject: Subject, taskId: TaskId): Promise<TaskResult> {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(subject, "task.start", { type: "task", id: taskId });
    const task = this.#requireTask(taskId);
    if (task.status !== "queued") {
      throw new InvalidTaskTransitionError(task.status, "running");
    }
    if (this.#activeExecution !== undefined) {
      throw new EngineBusyError(this.#activeExecution.taskId);
    }

    const agentId = task.assignedAgentId;
    if (agentId === undefined) {
      throw new AgentNotAssignedError(taskId);
    }
    const agent = this.#agents.get(agentId);
    if (agent === undefined) {
      throw new UnknownAgentError(agentId);
    }
    if (!agent.enabled) {
      throw new AgentDisabledError(agent.id);
    }
    const provider = this.#providers.get(agent.providerId);
    if (provider === undefined) {
      throw new UnknownProviderError(agent.providerId);
    }

    const startedAt = readClock(
      this.#clock,
      "TaskEngine clock",
      task.createdAt,
    );
    const abortController = new AbortController();
    const execution: ActiveExecution = { taskId, abortController };
    this.#activeExecution = execution;

    try {
      const runningTask = this.#applyTransition(taskId, "running");
      this.#emitTaskEvent("task.started", runningTask, {
        status: "running",
        previousStatus: "queued",
      });

      const afterStart = this.#requireTask(taskId);
      if (afterStart.status === "cancelled") {
        return this.#completeCancelledExecution(taskId, agentId, startedAt);
      }
      if (afterStart.status !== "running") {
        throw new InvalidTaskTransitionError(afterStart.status, "running");
      }

      const outcome = await this.#invokeProvider(
        provider,
        runningTask,
        agent,
        abortController.signal,
      );

      const afterProvider = this.#requireTask(taskId);
      if (afterProvider.status === "cancelled") {
        return this.#completeCancelledExecution(taskId, agentId, startedAt);
      }
      if (afterProvider.status !== "running") {
        const existing = this.#results.get(taskId);
        if (existing !== undefined) {
          return existing;
        }
        throw new InvalidTaskTransitionError(afterProvider.status, "running");
      }

      const result = outcome.thrown
        ? this.#createFailureResult(
            taskId,
            agentId,
            startedAt,
            "provider_error",
            "Provider execution failed.",
          )
        : this.#normalizeProviderResult(
            outcome.value,
            taskId,
            agentId,
            startedAt,
          );

      return this.#finalizeResult(taskId, result);
    } finally {
      if (this.#activeExecution === execution) {
        this.#activeExecution = undefined;
      }
    }
  }

  /**
   * Cancela lógicamente una tarea en `pending`, `queued` o `running`.
   *
   * Si está en ejecución, solicita la interrupción cooperativa mediante
   * `AbortSignal` y mantiene ocupado el turno hasta que el proveedor termine.
   * Los estados terminales rechazan cualquier cancelación posterior.
   */
  cancelTask(subject: Subject, taskId: TaskId): Task {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(subject, "task.cancel", { type: "task", id: taskId });
    const task = this.#requireTask(taskId);
    const previousStatus = task.status;
    const cancelled = this.#applyTransition(taskId, "cancelled");

    if (
      previousStatus === "running" &&
      this.#activeExecution?.taskId === taskId
    ) {
      try {
        this.#activeExecution.abortController.abort();
      } catch {
        // Un oyente de abort defectuoso no debe romper la cancelación lógica.
      }
    }

    this.#emitTaskEvent("task.cancelled", cancelled, {
      status: "cancelled",
      previousStatus,
    });
    return cancelled;
  }

  /** Devuelve la tarea o `undefined` si no existe, tras comprobar `task.read`. */
  getTask(subject: Subject, taskId: TaskId): Task | undefined {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(subject, "task.read", { type: "task", id: taskId });
    return this.#tasks.get(taskId);
  }

  /** Devuelve el resultado o `undefined` si no existe, tras comprobar `result.read`. */
  getResult(subject: Subject, taskId: TaskId): TaskResult | undefined {
    assertValidIdentifier(taskId, "Task id");
    this.#authorize(subject, "result.read", { type: "result", id: taskId });
    return this.#results.get(taskId);
  }

  /**
   * Suscribe un observador autorizado a los eventos del motor.
   * Solo recibe eventos de tareas sobre las que el sujeto tiene `task.read`.
   * Devuelve una función idempotente para cancelar la suscripción.
   */
  subscribe(subject: Subject, listener: TaskEventListener): () => void {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }
    const normalizedSubject = this.#authorize(subject, "event.subscribe", {
      type: "event",
      id: "task",
    });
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

  #authorize(subject: Subject, action: Action, resource: Resource): Subject {
    const normalizedSubject = normalizeSubject(subject);
    const decision = this.#permissions.authorize({
      subject: normalizedSubject,
      action,
      resource,
    });
    this.#auditLog.record(decision, normalizedSubject.kind);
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

  #applyTransition(
    taskId: TaskId,
    toStatus: TaskStatus,
    update?: TaskTransitionUpdate,
  ): Task {
    return this.#tasks.transition(taskId, toStatus, update);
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

  #finalizeResult(taskId: TaskId, result: TaskResult): TaskResult {
    const updated = this.#applyTransition(taskId, result.status);
    this.#results.set(taskId, result);
    this.#emitTaskEvent(terminalEventType(result.status), updated, {
      status: result.status,
      previousStatus: "running",
    });
    return result;
  }

  #completeCancelledExecution(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
  ): TaskResult {
    const existing = this.#results.get(taskId);
    if (existing !== undefined) {
      return existing;
    }
    const finishedAt = readClock(this.#clock, "TaskEngine clock", startedAt);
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

  #createFailureResult(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
    code: string,
    message: string,
  ): TaskResult {
    const finishedAt = readClock(this.#clock, "TaskEngine clock", startedAt);
    const error: TaskError = Object.freeze({
      code,
      message,
      retryable: false,
    });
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
  ): TaskResult {
    const invalid = (): TaskResult =>
      this.#createFailureResult(
        taskId,
        agentId,
        startedAt,
        "invalid_result",
        "Provider returned an invalid TaskResult.",
      );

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
        return Object.freeze({
          ...common,
          status,
          output,
          error: null,
        });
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
        const error: TaskError = Object.freeze({ code, message, retryable });
        return Object.freeze({
          ...common,
          status,
          output: null,
          error,
        });
      }

      if (output !== null || rawError !== null) {
        return invalid();
      }
      return Object.freeze({
        ...common,
        status,
        output: null,
        error: null,
      });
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
        !this.#isAllowed(subscription.subject, "task.read", {
          type: "task",
          id: event.taskId,
        })
      ) {
        continue;
      }
      try {
        const outcome = subscription.listener(event);
        if (isPromiseLike(outcome)) {
          void Promise.resolve(outcome).catch(() => {
            // Los rechazos asíncronos de observadores también se aíslan.
          });
        }
      } catch {
        // Una excepción de un observador no afecta al motor ni a otros.
      }
    }
  }
}
