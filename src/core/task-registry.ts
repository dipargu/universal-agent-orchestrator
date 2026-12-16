import type {
  AgentId,
  Task,
  TaskId,
  TaskPriority,
  TaskStatus,
} from "../contracts/index.js";
import { DuplicateEntityError, TaskNotFoundError } from "./errors.js";
import { cloneImmutable } from "./immutable.js";
import {
  defaultIdGenerator,
  systemClock,
  type Clock,
  type IdGenerator,
} from "./runtime.js";
import { isTaskStatus, transitionTask } from "./task-state-machine.js";

/** Datos de entrada para crear una tarea en estado `pending`. */
export interface CreateTaskInput {
  /** Identificador explícito opcional; si falta, se genera uno. */
  readonly id?: TaskId;
  /** Descripción no vacía del trabajo. */
  readonly description: string;
  /** Prioridad; por defecto `normal`. */
  readonly priority?: TaskPriority;
  /** Tarea padre opcional. */
  readonly parentId?: TaskId;
  /** Agente asignado inicial opcional. */
  readonly assignedAgentId?: AgentId;
  /** Metadatos libres; se clonan y congelan. */
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Opciones de inyección para pruebas deterministas. */
export interface TaskRegistryOptions {
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
}

/** Campos que pueden actualizarse junto a una transición. */
export interface TaskTransitionUpdate {
  readonly assignedAgentId?: AgentId;
}

function assertNonEmptyString(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return value === "low" || value === "normal" || value === "high";
}

/**
 * Registro en memoria de tareas.
 *
 * Las tareas se almacenan congeladas y se devuelven como referencias
 * inmutables; las mutaciones solo ocurren mediante transiciones validadas.
 */
export class TaskRegistry {
  private readonly tasks = new Map<TaskId, Task>();
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor(options: TaskRegistryOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.idGenerator = options.idGenerator ?? defaultIdGenerator;
  }

  /** Crea una tarea en estado `pending` y rechaza IDs duplicados. */
  create(input: CreateTaskInput): Task {
    assertNonEmptyString(input.description, "Task description");
    const priority = input.priority ?? "normal";
    if (!isTaskPriority(priority)) {
      throw new TypeError(`Unknown task priority: ${String(priority)}`);
    }

    const id = input.id ?? this.idGenerator();
    assertNonEmptyString(id, "Task id");
    if (this.tasks.has(id)) {
      throw new DuplicateEntityError("task", id);
    }

    const metadata =
      input.metadata !== undefined ? cloneImmutable(input.metadata) : undefined;

    const task: Task = Object.freeze({
      id,
      description: input.description,
      status: "pending",
      priority,
      createdAt: this.clock(),
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      ...(input.assignedAgentId !== undefined
        ? { assignedAgentId: input.assignedAgentId }
        : {}),
      ...(metadata !== undefined ? { metadata } : {}),
    });

    this.tasks.set(id, task);
    return task;
  }

  /** Devuelve la tarea o `undefined` si no existe. */
  get(id: TaskId): Task | undefined {
    return this.tasks.get(id);
  }

  /** Indica si existe una tarea con ese identificador. */
  has(id: TaskId): boolean {
    return this.tasks.has(id);
  }

  /** Devuelve una lista congelada de todas las tareas en orden de inserción. */
  list(): readonly Task[] {
    return Object.freeze([...this.tasks.values()]);
  }

  /** Devuelve una lista congelada de tareas filtradas por estado. */
  listByStatus(status: TaskStatus): readonly Task[] {
    if (!isTaskStatus(status)) {
      throw new TypeError(`Unknown task status: ${String(status)}`);
    }
    return Object.freeze(
      [...this.tasks.values()].filter((task) => task.status === status),
    );
  }

  /** Aplica una transición validada a una tarea existente. */
  transition(
    id: TaskId,
    toStatus: TaskStatus,
    update?: TaskTransitionUpdate,
  ): Task {
    const current = this.tasks.get(id);
    if (current === undefined) {
      throw new TaskNotFoundError(id);
    }
    if (!isTaskStatus(toStatus)) {
      throw new TypeError(`Unknown task status: ${String(toStatus)}`);
    }

    const transition = transitionTask(
      current,
      toStatus,
      this.clock(),
      update,
    );
    this.tasks.set(id, transition.task);
    return transition.task;
  }
}
