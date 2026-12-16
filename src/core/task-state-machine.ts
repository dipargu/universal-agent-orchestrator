import type { AgentId, IsoTimestamp, Task, TaskStatus } from "../contracts/index.js";
import { InvalidTaskTransitionError } from "./errors.js";
import {
  assertSafePlainObject,
  assertValidIdentifier,
  isIsoUtcTimestamp,
} from "./runtime.js";

/** Todos los estados válidos del ciclo de vida de una tarea. */
export const TASK_STATUSES: readonly TaskStatus[] = Object.freeze([
  "pending",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);

/** Estados terminales: no admiten transiciones posteriores. */
export const TERMINAL_TASK_STATUSES: readonly TaskStatus[] = Object.freeze([
  "succeeded",
  "failed",
  "cancelled",
]);

function allow(...statuses: TaskStatus[]): readonly TaskStatus[] {
  return Object.freeze(statuses);
}

const ALLOWED_TRANSITIONS: Readonly<Record<TaskStatus, readonly TaskStatus[]>> =
  Object.freeze({
    pending: allow("queued", "cancelled"),
    queued: allow("running", "cancelled"),
    running: allow("succeeded", "failed", "cancelled"),
    succeeded: allow(),
    failed: allow(),
    cancelled: allow(),
  });

/** Comprueba en runtime si un valor es un estado de tarea conocido. */
export function isTaskStatus(value: unknown): value is TaskStatus {
  return (
    typeof value === "string" &&
    (TASK_STATUSES as readonly string[]).includes(value)
  );
}

/** Indica si el estado es terminal. */
export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return TERMINAL_TASK_STATUSES.includes(status);
}

/** Devuelve las transiciones permitidas desde un estado. */
export function getAllowedTaskTransitions(
  status: TaskStatus,
): readonly TaskStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

/** Indica si la transición está permitida sin lanzar errores. */
export function canTransitionTaskStatus(
  from: TaskStatus,
  to: TaskStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** Valida una transición y lanza si no está permitida. */
export function assertTaskTransition(
  from: TaskStatus,
  to: TaskStatus,
): void {
  if (!canTransitionTaskStatus(from, to)) {
    throw new InvalidTaskTransitionError(from, to);
  }
}

/** Resultado inmutable de aplicar una transición válida. */
export interface TaskStateTransition {
  readonly task: Task;
  readonly from: TaskStatus;
  readonly to: TaskStatus;
  readonly timestamp: IsoTimestamp;
}

/** Campos mutables que pueden acompañar a una transición controlada. */
export interface TaskTransitionOptions {
  readonly assignedAgentId?: AgentId;
}

/**
 * Aplica una transición validada y devuelve una copia congelada de la tarea.
 * Los estados terminales no admiten cambios.
 */
export function transitionTask(
  task: Task,
  to: TaskStatus,
  timestamp: IsoTimestamp,
  options?: TaskTransitionOptions,
): TaskStateTransition {
  assertSafePlainObject(task, "Task");
  if (!isTaskStatus(task.status)) {
    throw new TypeError(`Unknown task status: ${String(task.status)}`);
  }
  if (!isTaskStatus(to)) {
    throw new TypeError(`Unknown task status: ${String(to)}`);
  }
  if (!isIsoUtcTimestamp(task.createdAt)) {
    throw new TypeError("Task createdAt must be a valid ISO UTC timestamp.");
  }
  if (!isIsoUtcTimestamp(timestamp)) {
    throw new TypeError("Transition timestamp must be a valid ISO UTC timestamp.");
  }
  if (Date.parse(timestamp) < Date.parse(task.createdAt)) {
    throw new TypeError(
      "Transition timestamp cannot precede task creation timestamp.",
    );
  }
  if (options !== undefined) {
    assertSafePlainObject(options as unknown, "Task transition options");
    if (options.assignedAgentId !== undefined) {
      assertValidIdentifier(options.assignedAgentId, "Task assignedAgentId");
    }
  }

  assertTaskTransition(task.status, to);

  const nextTask: Task = Object.freeze({
    ...task,
    status: to,
    ...(options?.assignedAgentId !== undefined
      ? { assignedAgentId: options.assignedAgentId }
      : {}),
  });

  return Object.freeze({
    task: nextTask,
    from: task.status,
    to,
    timestamp,
  });
}
