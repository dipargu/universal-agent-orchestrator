import type {
  AgentId,
  ContextId,
  ContextScopeId,
  ContextVersionId,
  IsoTimestamp,
  TaskId,
} from "./common.js";
import type { SubjectId, SubjectKind } from "./permission.js";

/** Supported categories for compact, reusable shared context entries. */
export type ContextKind =
  | "requirement"
  | "technical_decision"
  | "finding"
  | "task_result"
  | "component_contract"
  | "file_reference"
  | "progress_summary"
  | "continuity_summary"
  | "constraint";

export interface TextContextContent {
  readonly kind: "text";
  readonly text: string;
}

export interface StructuredContextContent {
  readonly kind: "structured";
  readonly data: Readonly<Record<string, unknown>>;
}

export interface ReferenceContextContent {
  readonly kind: "reference";
  readonly uri: string;
  readonly label?: string;
  readonly digest?: string;
}

/** Discriminated payload for shared context values or external references. */
export type ContextContent =
  | TextContextContent
  | StructuredContextContent
  | ReferenceContextContent;

/** Stable reference to a specific version of a context item within a scope. */
export interface ContextReference {
  readonly scopeId: ContextScopeId;
  readonly contextId: ContextId;
  readonly version: number;
  readonly versionId: ContextVersionId;
}

/** Provenance metadata recorded for each published or updated context version. */
export interface ContextProvenance {
  readonly producerSubjectId: SubjectId;
  readonly producerKind: SubjectKind;
  readonly producerAgentId?: AgentId;
  readonly sourceTaskId?: TaskId;
  readonly source?: string;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export type ContextVersionStatus = "active" | "superseded" | "invalidated";

/**
 * Immutable snapshot of a shared context version together with its current
 * validity status relative to the latest state of the context entry.
 */
export interface ContextRecord {
  readonly id: ContextId;
  readonly scopeId: ContextScopeId;
  readonly kind: ContextKind;
  readonly title: string;
  readonly content: ContextContent;
  readonly version: number;
  readonly versionId: ContextVersionId;
  readonly createdAt: IsoTimestamp;
  readonly ownerSubjectId: SubjectId;
  readonly provenance: ContextProvenance;
  readonly status: ContextVersionStatus;
  readonly isCurrent: boolean;
  readonly latestVersion: number;
  readonly latestVersionId: ContextVersionId;
  readonly previousVersionId?: ContextVersionId;
  readonly references?: readonly ContextReference[];
  readonly invalidatedAt?: IsoTimestamp;
  readonly invalidationReason?: string;
}

/** Task reference to a specific context version with live staleness information. */
export interface TaskContextReferenceStatus {
  readonly taskId: TaskId;
  readonly scopeId: ContextScopeId;
  readonly contextId: ContextId;
  readonly version: number;
  readonly versionId: ContextVersionId;
  readonly referencedAt: IsoTimestamp;
  readonly referencedBySubjectId: SubjectId;
  readonly status: ContextVersionStatus;
  readonly stale: boolean;
  readonly latestVersion: number;
  readonly latestVersionId: ContextVersionId;
}
