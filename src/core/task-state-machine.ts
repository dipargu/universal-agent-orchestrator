import type { AgentId, IsoTimestamp, Task, TaskStatus } from "../contracts/index.js";
import { InvalidTaskTransitionError } from "./errors.js";
import {
  assertSafePlainObject,
  assertValidIdentifier,
  isIsoUtcTimestamp,
} from "./runtime.js";

export const TASK_STATUSES: readonly TaskStatus[] = Object.freeze([
  "pending",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);

/** Terminal statuses cannot transition to any other status. */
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

export function isTaskStatus(value: unknown): value is TaskStatus {
  return (
    typeof value === "string" &&
    (TASK_STATUSES as readonly string[]).includes(value)
  );
}

export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return TERMINAL_TASK_STATUSES.includes(status);
}

export function getAllowedTaskTransitions(
  status: TaskStatus,
): readonly TaskStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function canTransitionTaskStatus(
  from: TaskStatus,
  to: TaskStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTaskTransition(
  from: TaskStatus,
  to: TaskStatus,
): void {
  if (!canTransitionTaskStatus(from, to)) {
    throw new InvalidTaskTransitionError(from, to);
  }
}

export interface TaskStateTransition {
  readonly task: Task;
  readonly from: TaskStatus;
  readonly to: TaskStatus;
  readonly timestamp: IsoTimestamp;
}

export interface TaskTransitionOptions {
  readonly assignedAgentId?: AgentId;
}

/** Applies a validated transition and returns a frozen copy; leaves the original task unchanged. */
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
