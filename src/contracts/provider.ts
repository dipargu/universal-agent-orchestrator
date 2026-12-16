import type { Agent } from "./agent.js";
import type { ProviderId } from "./common.js";
import type { Task } from "./task.js";
import type { TaskResult } from "./task-result.js";

export interface ProviderExecuteOptions {
  /** Cooperative abort signal; if ignored, the engine keeps the slot draining until execution settles. */
  readonly signal: AbortSignal;
}

/** Adapter contract that hides provider-specific APIs or CLIs from the core. */
export interface Provider {
  readonly id: ProviderId;
  readonly name: string;
  /**
   * Returns a normalized `TaskResult`, including controlled failures.
   * Unrecoverable errors may throw; `options` may be ignored if cancellation is unsupported.
   */
  execute(
    task: Task,
    agent: Agent,
    options?: ProviderExecuteOptions,
  ): Promise<TaskResult>;
}
