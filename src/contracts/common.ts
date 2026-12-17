// Shared opaque identifier types; format is decided by the core or adapters.
export type TaskId = string;
export type AgentId = string;
export type ProviderId = string;
export type EventId = string;
export type ContextId = string;
export type ContextScopeId = string;
export type ContextVersionId = string;

/** ISO 8601 UTC timestamp, e.g. `2026-12-16T10:00:00.000Z`. */
export type IsoTimestamp = string;
