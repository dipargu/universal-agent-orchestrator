import type {
  AgentId,
  IsoTimestamp,
  Task,
  TaskId,
  TaskPriority,
  TaskStatus,
} from "../contracts/index.js";
import { DuplicateEntityError, TaskNotFoundError } from "./errors.js";
import { cloneMetadata } from "./immutable.js";
import {
  assertClock,
  assertIdGenerator,
  assertNonEmptyString,
  assertSafePlainObject,
  assertValidIdentifier,
  defaultIdGenerator,
  generateIdentifier,
  isIsoUtcTimestamp,
  readClock,
  systemClock,
  type Clock,
  type IdGenerator,
} from "./runtime.js";
import { isTaskStatus, transitionTask } from "./task-state-machine.js";

export interface CreateTaskInput {
  readonly id?: TaskId;
  readonly description: string;
  /** Defaults to `normal`. */
  readonly priority?: TaskPriority;
  readonly parentId?: TaskId;
  readonly assignedAgentId?: AgentId;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface TaskRegistryOptions {
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
}

export interface TaskTransitionUpdate {
  readonly assignedAgentId?: AgentId;
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return value === "low" || value === "normal" || value === "high";
}

/** Stores frozen tasks in memory; updates happen only through validated transitions. */
export class TaskRegistry {
  private readonly tasks = new Map<TaskId, Task>();
  private readonly lastTimestamps = new Map<TaskId, IsoTimestamp>();
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor(options: TaskRegistryOptions = {}) {
    assertSafePlainObject(options, "TaskRegistry options");
    if (options.clock !== undefined) {
      assertClock(options.clock, "TaskRegistry clock");
    }
    if (options.idGenerator !== undefined) {
      assertIdGenerator(options.idGenerator, "TaskRegistry idGenerator");
    }
    this.clock = options.clock ?? systemClock;
    this.idGenerator = options.idGenerator ?? defaultIdGenerator;
  }

  create(input: CreateTaskInput): Task {
    assertSafePlainObject(input, "Task input");
    assertNonEmptyString(input.description, "Task description");
    const priority = input.priority ?? "normal";
    if (!isTaskPriority(priority)) {
      throw new TypeError(`Unknown task priority: ${String(priority)}`);
    }

    let id: TaskId;
    if (input.id !== undefined) {
      assertValidIdentifier(input.id, "Task id");
      id = input.id;
    } else {
      id = generateIdentifier(this.idGenerator, "Task id");
    }

    if (this.tasks.has(id)) {
      throw new DuplicateEntityError("task", id);
    }

    if (input.parentId !== undefined) {
      assertValidIdentifier(input.parentId, "Task parentId");
      if (input.parentId === id) {
        throw new TypeError("Task parentId cannot reference the task itself.");
      }
    }

    if (input.assignedAgentId !== undefined) {
      assertValidIdentifier(input.assignedAgentId, "Task assignedAgentId");
    }

    const metadata =
      input.metadata !== undefined
        ? cloneMetadata(input.metadata, "Task metadata")
        : undefined;

    const createdAt = readClock(this.clock, "TaskRegistry clock");

    const task: Task = Object.freeze({
      id,
      description: input.description,
      status: "pending",
      priority,
      createdAt,
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      ...(input.assignedAgentId !== undefined
        ? { assignedAgentId: input.assignedAgentId }
        : {}),
      ...(metadata !== undefined ? { metadata } : {}),
    });

    this.tasks.set(id, task);
    this.lastTimestamps.set(id, createdAt);
    return task;
  }

  get(id: TaskId): Task | undefined {
    assertValidIdentifier(id, "Task id");
    return this.tasks.get(id);
  }

  has(id: TaskId): boolean {
    assertValidIdentifier(id, "Task id");
    return this.tasks.has(id);
  }

  list(): readonly Task[] {
    return Object.freeze([...this.tasks.values()]);
  }

  listByStatus(status: TaskStatus): readonly Task[] {
    if (!isTaskStatus(status)) {
      throw new TypeError(`Unknown task status: ${String(status)}`);
    }
    return Object.freeze(
      [...this.tasks.values()].filter((task) => task.status === status),
    );
  }

  getLastTimestamp(id: TaskId): IsoTimestamp | undefined {
    assertValidIdentifier(id, "Task id");
    return this.lastTimestamps.get(id) ?? this.tasks.get(id)?.createdAt;
  }

  transition(
    id: TaskId,
    toStatus: TaskStatus,
    update?: TaskTransitionUpdate,
    explicitTimestamp?: IsoTimestamp,
  ): Task {
    assertValidIdentifier(id, "Task id");
    const current = this.tasks.get(id);
    if (current === undefined) {
      throw new TaskNotFoundError(id);
    }
    if (!isTaskStatus(toStatus)) {
      throw new TypeError(`Unknown task status: ${String(toStatus)}`);
    }
    if (update !== undefined) {
      assertSafePlainObject(update, "Task transition update");
      if (update.assignedAgentId !== undefined) {
        assertValidIdentifier(update.assignedAgentId, "Task assignedAgentId");
      }
    }

    const lastTimestamp = this.lastTimestamps.get(id) ?? current.createdAt;
    let timestamp: IsoTimestamp;
    if (explicitTimestamp !== undefined) {
      if (!isIsoUtcTimestamp(explicitTimestamp)) {
        throw new TypeError(
          "TaskRegistry transition timestamp must be a valid ISO UTC timestamp.",
        );
      }
      if (Date.parse(explicitTimestamp) < Date.parse(lastTimestamp)) {
        throw new TypeError(
          "TaskRegistry transition timestamp cannot precede the previous reference.",
        );
      }
      timestamp = explicitTimestamp;
    } else {
      timestamp = readClock(
        this.clock,
        "TaskRegistry clock",
        lastTimestamp,
      );
    }

    const transition = transitionTask(current, toStatus, timestamp, update);
    this.tasks.set(id, transition.task);
    this.lastTimestamps.set(id, timestamp);
    return transition.task;
  }
}
