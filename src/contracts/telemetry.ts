import type { AgentId, ContextScopeId, IsoTimestamp, ProviderId, TaskId } from "./common.js";
import type { ContextReference } from "./context.js";
import type { SubjectKind } from "./permission.js";
import type { TaskStatus } from "./task.js";
import type { TokenUsage } from "./task-result.js";

export type TaskTerminationReason =
  | "completed"
  | "cancelled"
  | "timeout"
  | "provider_failure"
  | "provider_error"
  | "invalid_result"
  | "internal_error";

export interface RuntimeObservation {
  readonly phase: "created" | "queued" | "started" | "invoked" | "terminal" | "orphaned" | "settled";
  readonly timestamp: IsoTimestamp;
  readonly actorKind: SubjectKind;
  readonly reason?: TaskTerminationReason;
}

export type Duration = number | "unknown";
export type TelemetryCoverage = "complete" | "incomplete" | "conflict";

// Only a trusted adapter with a documented source can supply these values.
export type AdditionalCost =
  | "unknown"
  | { readonly kind: "confirmed-zero" }
  | { readonly kind: "confirmed" | "estimated"; readonly amount: number; readonly currency: string };

export type ProviderQuota =
  | "unknown"
  | { readonly kind: "exhausted"; readonly resetsAt?: IsoTimestamp }
  | { readonly kind: "known"; readonly remaining: number; readonly unit: string; readonly resetsAt?: IsoTimestamp };

export interface TaskTelemetry {
  readonly taskId: TaskId;
  readonly status: TaskStatus;
  readonly agentId?: AgentId;
  readonly providerId?: ProviderId;
  readonly simulated: boolean;
  readonly coverage: TelemetryCoverage;
  readonly observations: readonly RuntimeObservation[];
  readonly references: readonly (ContextReference & { readonly referencedAt: IsoTimestamp })[];
  readonly lifetimeMs: Duration;
  readonly queueMs: Duration;
  readonly executionMs: Duration;
  readonly activityMs: "unknown";
  readonly usage: TokenUsage | "unknown";
  readonly usageSource: "declared" | "simulated" | "unknown";
  readonly cost: AdditionalCost;
  readonly quota: ProviderQuota;
}

export interface AgentMetrics {
  readonly agentId: AgentId;
  readonly providerId: ProviderId;
  readonly simulated: boolean;
  readonly tasks: number;
  readonly completed: number;
  readonly executionMs: Duration;
  readonly usage: TokenUsage | "unknown";
  readonly coverage: TelemetryCoverage;
}

export interface ExecutionMetrics {
  readonly includesSimulations: boolean;
  readonly agents: readonly AgentMetrics[];
  readonly summedExecutionMs: Duration;
  readonly elapsedExecutionMs: Duration;
  readonly occupiedMs: Duration;
  readonly activityMs: "unknown";
  readonly coverage: TelemetryCoverage;
}

export interface ScopeTelemetry {
  readonly scopeId: ContextScopeId;
  readonly published: number;
  readonly updated: number;
  readonly invalidated: number;
}
