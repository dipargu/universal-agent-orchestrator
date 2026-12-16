import type {
  Agent,
  AgentId,
  Event,
  IsoTimestamp,
  Provider,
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
  TaskNotFoundError,
  UnknownAgentError,
  UnknownProviderError,
} from "./errors.js";
import { cloneImmutable } from "./immutable.js";
import { ProviderRegistry } from "./provider-registry.js";
import {
  defaultIdGenerator,
  isIsoUtcTimestamp,
  systemClock,
  type Clock,
  type IdGenerator,
} from "./runtime.js";
import { TaskRegistry } from "./task-registry.js";

/** Datos para crear una tarea desde el motor. */
export interface CreateTaskRequest {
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

/** Opciones del motor; los registros y el reloj son inyectables. */
export interface TaskEngineOptions {
  readonly taskRegistry?: TaskRegistry;
  readonly agentRegistry?: AgentRegistry;
  readonly providerRegistry?: ProviderRegistry;
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
}

interface ActiveExecution {
  readonly taskId: TaskId;
  readonly abortController: AbortController;
}

type ProviderOutcome =
  | { readonly thrown: true }
  | { readonly thrown: false; readonly value: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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

/**
 * Motor de tareas en memoria.
 *
 * Ejecuta como máximo una tarea simultánea por instancia. La comprobación y
 * adquisición del turno son síncronas antes de cualquier espera al proveedor.
 */
export class TaskEngine {
  readonly taskRegistry: TaskRegistry;
  readonly agentRegistry: AgentRegistry;
  readonly providerRegistry: ProviderRegistry;

  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;
  private readonly results = new Map<TaskId, TaskResult>();
  private readonly listeners = new Set<TaskEventListener>();
  private readonly pendingEvents: TaskLifecycleEvent[] = [];
  private activeExecution: ActiveExecution | undefined;
  private emitting = false;

  constructor(options: TaskEngineOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.idGenerator = options.idGenerator ?? defaultIdGenerator;
    this.taskRegistry =
      options.taskRegistry ??
      new TaskRegistry({ clock: this.clock, idGenerator: this.idGenerator });
    this.agentRegistry = options.agentRegistry ?? new AgentRegistry();
    this.providerRegistry = options.providerRegistry ?? new ProviderRegistry();
  }

  /** Crea una tarea en `pending` y emite `task.created`. */
  createTask(request: CreateTaskRequest): Task {
    const task = this.taskRegistry.create({
      description: request.description,
      ...(request.priority !== undefined ? { priority: request.priority } : {}),
      ...(request.parentId !== undefined ? { parentId: request.parentId } : {}),
      ...(request.metadata !== undefined ? { metadata: request.metadata } : {}),
    });
    this.emitTaskEvent("task.created", task, { status: "pending" });
    return task;
  }

  /**
   * Valida agente y proveedor, asigna el agente y pasa la tarea a `queued`.
   * La tarea permanece `pending` si la validación falla.
   */
  queueTask(taskId: TaskId, agentId: AgentId): Task {
    const task = this.requireTask(taskId);
    if (task.status !== "pending") {
      throw new InvalidTaskTransitionError(task.status, "queued");
    }
    const agent = this.agentRegistry.get(agentId);
    if (agent === undefined) {
      throw new UnknownAgentError(agentId);
    }
    if (!agent.enabled) {
      throw new AgentDisabledError(agent.id);
    }
    if (!this.providerRegistry.has(agent.providerId)) {
      throw new UnknownProviderError(agent.providerId);
    }

    const queued = this.taskRegistry.transition(taskId, "queued", {
      assignedAgentId: agent.id,
    });
    this.emitTaskEvent("task.queued", queued, {
      status: "queued",
      previousStatus: "pending",
    });
    return queued;
  }

  /**
   * Ejecuta una tarea en cola con el proveedor de su agente asignado.
   *
   * Resuelve con el `TaskResult` final normalizado (incluidos fallos del
   * proveedor). Rechaza errores de uso: tarea inexistente, estado inválido,
   * agente/proveedor inválido o motor ocupado.
   */
  async startTask(taskId: TaskId): Promise<TaskResult> {
    const task = this.requireTask(taskId);
    if (task.status !== "queued") {
      throw new InvalidTaskTransitionError(task.status, "running");
    }
    if (this.activeExecution !== undefined) {
      throw new EngineBusyError(this.activeExecution.taskId);
    }

    const agentId = task.assignedAgentId;
    if (agentId === undefined) {
      throw new AgentNotAssignedError(taskId);
    }
    const agent = this.agentRegistry.get(agentId);
    if (agent === undefined) {
      throw new UnknownAgentError(agentId);
    }
    if (!agent.enabled) {
      throw new AgentDisabledError(agent.id);
    }
    const provider = this.providerRegistry.get(agent.providerId);
    if (provider === undefined) {
      throw new UnknownProviderError(agent.providerId);
    }

    const startedAt = this.clock();
    const abortController = new AbortController();
    const execution: ActiveExecution = { taskId, abortController };
    this.activeExecution = execution;

    try {
      const runningTask = this.taskRegistry.transition(taskId, "running");
      this.emitTaskEvent("task.started", runningTask, {
        status: "running",
        previousStatus: "queued",
      });

      const afterStart = this.requireTask(taskId);
      if (afterStart.status === "cancelled") {
        return this.completeCancelledExecution(taskId, agentId, startedAt);
      }
      if (afterStart.status !== "running") {
        throw new InvalidTaskTransitionError(afterStart.status, "running");
      }

      const outcome = await this.invokeProvider(
        provider,
        runningTask,
        agent,
        abortController.signal,
      );

      const afterProvider = this.requireTask(taskId);
      if (afterProvider.status === "cancelled") {
        return this.completeCancelledExecution(taskId, agentId, startedAt);
      }
      if (afterProvider.status !== "running") {
        const existing = this.results.get(taskId);
        if (existing !== undefined) {
          return existing;
        }
        throw new InvalidTaskTransitionError(afterProvider.status, "running");
      }

      const result = outcome.thrown
        ? this.createFailureResult(
            taskId,
            agentId,
            startedAt,
            "provider_error",
            "Provider execution failed.",
          )
        : this.normalizeProviderResult(
            outcome.value,
            taskId,
            agentId,
            startedAt,
          );

      return this.finalizeResult(taskId, result);
    } finally {
      if (this.activeExecution === execution) {
        this.activeExecution = undefined;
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
  cancelTask(taskId: TaskId): Task {
    const task = this.requireTask(taskId);
    const previousStatus = task.status;
    const cancelled = this.taskRegistry.transition(taskId, "cancelled");

    if (
      previousStatus === "running" &&
      this.activeExecution?.taskId === taskId
    ) {
      try {
        this.activeExecution.abortController.abort();
      } catch {
        // Un oyente de abort defectuoso no debe romper la cancelación lógica.
      }
    }

    this.emitTaskEvent("task.cancelled", cancelled, {
      status: "cancelled",
      previousStatus,
    });
    return cancelled;
  }

  /** Devuelve la tarea o `undefined` si no existe. */
  getTask(taskId: TaskId): Task | undefined {
    return this.taskRegistry.get(taskId);
  }

  /** Devuelve el resultado conservado o `undefined` si aún no existe. */
  getResult(taskId: TaskId): TaskResult | undefined {
    return this.results.get(taskId);
  }

  /**
   * Suscribe un observador a los eventos del motor.
   * Devuelve una función idempotente para cancelar la suscripción.
   */
  subscribe(listener: TaskEventListener): () => void {
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }
    this.listeners.add(listener);
    let active = true;
    return () => {
      if (!active) {
        return;
      }
      active = false;
      this.listeners.delete(listener);
    };
  }

  private requireTask(taskId: TaskId): Task {
    const task = this.taskRegistry.get(taskId);
    if (task === undefined) {
      throw new TaskNotFoundError(taskId);
    }
    return task;
  }

  private async invokeProvider(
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

  private finalizeResult(taskId: TaskId, result: TaskResult): TaskResult {
    const updated = this.taskRegistry.transition(taskId, result.status);
    this.results.set(taskId, result);
    this.emitTaskEvent(terminalEventType(result.status), updated, {
      status: result.status,
      previousStatus: "running",
    });
    return result;
  }

  private completeCancelledExecution(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
  ): TaskResult {
    const existing = this.results.get(taskId);
    if (existing !== undefined) {
      return existing;
    }
    const result: TaskResult = Object.freeze({
      taskId,
      agentId,
      status: "cancelled",
      output: null,
      error: null,
      startedAt,
      finishedAt: this.clock(),
    });
    this.results.set(taskId, result);
    return result;
  }

  private createFailureResult(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
    code: string,
    message: string,
  ): TaskResult {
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
      finishedAt: this.clock(),
    });
  }

  private normalizeProviderResult(
    raw: unknown,
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
  ): TaskResult {
    const invalid = (): TaskResult =>
      this.createFailureResult(
        taskId,
        agentId,
        startedAt,
        "invalid_result",
        "Provider returned an invalid TaskResult.",
      );

    if (!isRecord(raw)) {
      return invalid();
    }
    if (raw["taskId"] !== taskId || raw["agentId"] !== agentId) {
      return invalid();
    }

    const status = raw["status"];
    if (
      status !== "succeeded" &&
      status !== "failed" &&
      status !== "cancelled"
    ) {
      return invalid();
    }

    const resultStartedAt = raw["startedAt"];
    const finishedAt = raw["finishedAt"];
    if (
      !isIsoUtcTimestamp(resultStartedAt) ||
      !isIsoUtcTimestamp(finishedAt) ||
      Date.parse(finishedAt) < Date.parse(resultStartedAt)
    ) {
      return invalid();
    }

    let usage: TokenUsage | undefined;
    const rawUsage = raw["usage"];
    if (rawUsage !== undefined) {
      if (!isRecord(rawUsage)) {
        return invalid();
      }
      const inputTokens = rawUsage["inputTokens"];
      const outputTokens = rawUsage["outputTokens"];
      if (
        typeof inputTokens !== "number" ||
        !Number.isFinite(inputTokens) ||
        inputTokens < 0 ||
        typeof outputTokens !== "number" ||
        !Number.isFinite(outputTokens) ||
        outputTokens < 0
      ) {
        return invalid();
      }
      usage = Object.freeze({ inputTokens, outputTokens });
    }

    const output = raw["output"];
    const rawError = raw["error"];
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
      if (output !== null || !isRecord(rawError)) {
        return invalid();
      }
      const code = rawError["code"];
      const message = rawError["message"];
      const retryable = rawError["retryable"];
      if (
        typeof code !== "string" ||
        code.length === 0 ||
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
  }

  private emitTaskEvent(
    type: TaskLifecycleEventType,
    task: Task,
    payload: TaskLifecycleEventPayload,
  ): void {
    const event: TaskLifecycleEvent = Object.freeze({
      id: this.idGenerator(),
      type,
      timestamp: this.clock(),
      taskId: task.id,
      ...(task.assignedAgentId !== undefined
        ? { agentId: task.assignedAgentId }
        : {}),
      payload: cloneImmutable(payload),
    });

    this.pendingEvents.push(event);
    if (this.emitting) {
      return;
    }

    this.emitting = true;
    try {
      while (this.pendingEvents.length > 0) {
        const next = this.pendingEvents.shift();
        if (next !== undefined) {
          this.dispatchEvent(next);
        }
      }
    } finally {
      this.emitting = false;
    }
  }

  private dispatchEvent(event: TaskLifecycleEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        const outcome = listener(event);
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
