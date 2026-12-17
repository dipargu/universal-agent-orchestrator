import type { AgentId, IsoTimestamp, TaskId } from "./common.js";

export type SubjectId = string;

export type SubjectKind = "agent" | "system" | "operator";

/**
 * Caller identity from a trust boundary (host, auth, or agent runtime).
 * Never derive a Subject from task content, descriptions, or metadata.
 */
export interface Subject {
  readonly id: SubjectId;
  readonly kind: SubjectKind;
  /** Required when `kind` is `agent`. */
  readonly agentId?: AgentId;
  readonly taskId?: TaskId;
}

/** Action identifier, e.g. `task.create` or `task.start`. */
export type Action = string;

export type PermissionAction = Action;

export type ResourceType =
  | "task"
  | "agent"
  | "provider"
  | "result"
  | "policy"
  | "audit"
  | "event"
  | "system"
  | "context";

export interface Resource {
  readonly type: ResourceType;
  readonly id: string;
}

export type Effect = "allow" | "deny";

/**
 * Authorization rule using `*` wildcards.
 * Specificity is based on literal character count; `deny` overrides `allow`.
 */
export interface Policy {
  readonly id: string;
  readonly effect: Effect;
  readonly subjects: readonly string[];
  readonly actions: readonly string[];
  /** Resource patterns in `type:id` format or `*`. */
  readonly resources: readonly string[];
  readonly description?: string;
}

export type PermissionDecisionReason =
  | "explicit-deny"
  | "explicit-allow"
  | "default-deny";

export interface PermissionDecision {
  readonly allowed: boolean;
  readonly effect: Effect;
  readonly reasonCode: PermissionDecisionReason;
  readonly reason: string;
  readonly policyId?: string;
  readonly subjectId: SubjectId;
  readonly action: Action;
  readonly resource: Resource;
  readonly evaluatedAt: IsoTimestamp;
}

export interface PermissionRequest {
  readonly subject: Subject;
  readonly action: Action;
  readonly resource: Resource;
}

export type AuditActionCategory =
  | "mutate"
  | "read"
  | "list"
  | "event"
  | "audit"
  | "system";

export type AuditResourceScope = "entity" | "collection" | "singleton";

/**
 * Minimized permission audit entry.
 * Stores only predefined safe fields and opaque refs; never stores payloads, free text, or secrets.
 */
export interface PermissionAuditEntry {
  readonly sequence: number;
  readonly timestamp: IsoTimestamp;
  readonly subjectId: SubjectId;
  readonly subjectKind: SubjectKind;
  readonly action: Action;
  readonly actionCategory?: AuditActionCategory;
  readonly resource: Resource;
  readonly resourceScope?: AuditResourceScope;
  readonly allowed: boolean;
  readonly effect: Effect;
  readonly reasonCode: PermissionDecisionReason;
  readonly policyId?: string;
}

export interface PermissionAuditSnapshot {
  readonly entries: readonly PermissionAuditEntry[];
  readonly maxEntries: number;
  readonly totalRecorded: number;
  readonly droppedEntries: number;
}
