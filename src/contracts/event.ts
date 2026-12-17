import type { AgentId, EventId, IsoTimestamp, TaskId } from "./common.js";

export type EventType =
  | "task.created"
  | "task.queued"
  | "task.started"
  | "task.succeeded"
  | "task.failed"
  | "task.cancelled"
  | "agent.connected"
  | "agent.disconnected"
  | "context.created"
  | "context.updated"
  | "context.invalidated"
  | "context.referenced";

/** Consumers must validate `payload` according to `type` before using it. */
export interface Event<TPayload = unknown> {
  readonly id: EventId;
  readonly type: EventType;
  readonly timestamp: IsoTimestamp;
  readonly taskId?: TaskId;
  readonly agentId?: AgentId;
  readonly payload: TPayload;
}
