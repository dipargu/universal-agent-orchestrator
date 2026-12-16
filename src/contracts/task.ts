import type { AgentId, IsoTimestamp, TaskId } from "./common.js";

export type TaskStatus =
  | "pending"
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type TaskPriority = "low" | "normal" | "high";

/** Pure data contract for a unit of work; state transitions are managed by TaskEngine. */
export interface Task {
  readonly id: TaskId;
  readonly description: string;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly createdAt: IsoTimestamp;
  readonly parentId?: TaskId;
  readonly assignedAgentId?: AgentId;
  /** Extension data; not used by core logic. */
  readonly metadata?: Readonly<Record<string, unknown>>;
}
