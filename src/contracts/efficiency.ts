import type { IsoTimestamp, TaskId } from "./common.js";
import type { ContextReference } from "./context.js";

/**
 * Side-effect class of a task. Only a trusted caller may set it (`efficiency.classify`);
 * agent-declared metadata is never evidence. Only `pure_query` results can be reused.
 */
export type WorkEffect = "pure_query" | "reads_external_state" | "mutates_state" | "external_effects";

export type EfficiencyDecisionKind =
  | "execute"
  | "potential_duplicate"
  | "reusable_result"
  | "insufficient_evidence"
  | "not_eligible";

export type EfficiencyReason =
  | "no_equivalent_work"
  | "in_flight_equivalent"
  | "textual_match_only"
  | "verified_result"
  | "dimension_unverifiable"
  | "effect_unclassified"
  | "effect_not_reusable"
  | "prior_not_successful"
  | "context_invalidated"
  | "task_already_dispatched";

export type EquivalenceDimension =
  | "description"
  | "taskType"
  | "parameters"
  | "constraints"
  | "scope"
  | "contextReferences"
  | "provider";

export interface EfficiencyEvidence {
  readonly dimension: EquivalenceDimension;
  readonly outcome: "equal" | "different" | "unknown";
}

/**
 * Advisory outcome of comparing a task with earlier visible work.
 * It is a recommendation: nothing is skipped, reused or counted as saved by producing it.
 */
export interface EfficiencyDecision {
  readonly taskId: TaskId;
  readonly kind: EfficiencyDecisionKind;
  readonly reason: EfficiencyReason;
  /** Visible earlier task that supports the decision. */
  readonly candidateTaskId?: TaskId;
  /** Context versions referenced by both tasks and readable by the caller. */
  readonly sharedContext: readonly ContextReference[];
  readonly evidence: readonly EfficiencyEvidence[];
  readonly limitations: readonly string[];
  readonly applied: false;
  readonly evaluatedAt: IsoTimestamp;
  /** Visible candidates compared. */
  readonly examined: number;
  /** False when more visible candidates existed than the search limit. */
  readonly searchComplete: boolean;
}

/** Work breakdown of caller-visible tasks. Unproven buckets stay in `unknown`. */
export interface EfficiencySummary {
  readonly executed: number;
  readonly pending: number;
  readonly cancelledWithoutInvocation: number;
  readonly unknown: number;
  /** Tasks whose provider was observably invoked; valid input for `getExecutionMetrics`. */
  readonly executedTaskIds: readonly TaskId[];
  /** Retained last decisions for these tasks (historical; a lower bound unless `decisionCoverage` is complete). */
  readonly evaluated: number;
  /** Retained decisions that are still valid now (revalidated on every call). */
  readonly redundancyDetected: number;
  /** Retained reuse recommendations that are still valid now. */
  readonly reuseRecommended: number;
  /** Retained redundancy or reuse decisions that are no longer valid. */
  readonly staleRecommendations: number;
  /** `incomplete` when the decision log is full and a visible task has no retained decision. */
  readonly decisionCoverage: "complete" | "incomplete";
  /** Automatic application is not implemented, so nothing was avoided or reused. */
  readonly applied: 0;
  readonly savings: "unknown";
}
