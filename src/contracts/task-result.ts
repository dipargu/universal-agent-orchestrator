import type { AgentId, IsoTimestamp, TaskId } from "./common.js";

export type TaskResultStatus = "succeeded" | "failed" | "cancelled";

export interface TaskError {
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
}

export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/**
 * Invariants:
 * - `succeeded`: `output !== null` and `error === null`.
 * - `failed`: `error !== null` and `output === null`.
 * - `cancelled`: `output === null` and `error === null`.
 */
export interface TaskResult {
  readonly taskId: TaskId;
  readonly agentId: AgentId;
  readonly status: TaskResultStatus;
  readonly output: string | null;
  readonly error: TaskError | null;
  readonly startedAt: IsoTimestamp;
  readonly finishedAt: IsoTimestamp;
  readonly usage?: TokenUsage;
}
