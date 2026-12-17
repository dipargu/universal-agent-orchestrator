import type {
  Action,
  Agent,
  AgentId,
  AuditResourceScope,
  ContextId,
  ContextRecord,
  ContextScopeId,
  PermissionAuditEntry,
  PermissionAuditSnapshot,
  ProviderId,
  Resource,
  Subject,
  Task,
  TaskId,
  TaskStatus,
} from "../contracts/index.js";
import type { AgentRegistry } from "./agent-registry.js";
import type { PermissionAuditLog } from "./permission-audit-log.js";
import type { ProviderRegistry, ProviderSummary } from "./provider-registry.js";
import { assertValidIdentifier } from "./runtime.js";
import {
  assertValidContextId,
  assertValidContextScopeId,
  assertValidContextVersion,
  normalizeContextListFilter,
  toContextResourceId,
  type ContextListFilter,
  type SharedContextStore,
} from "./shared-context-store.js";
import type { TaskRegistry } from "./task-registry.js";

export type { ContextListFilter, ProviderSummary };

/** Internal authorization boundary used by read-only registry views. */
export interface ReadAuthorizer {
  readonly authorize: (
    subject: Subject,
    action: Action,
    resource: Resource,
    resourceScope: AuditResourceScope,
  ) => Subject;
  readonly isAllowed: (
    subject: Subject,
    action: Action,
    resource: Resource,
  ) => boolean;
}

export interface ReadonlyTaskRegistry {
  get(subject: Subject, id: TaskId): Task | undefined;
  has(subject: Subject, id: TaskId): boolean;
  list(subject: Subject): readonly Task[];
  listByStatus(subject: Subject, status: TaskStatus): readonly Task[];
}

export interface ReadonlyAgentRegistry {
  get(subject: Subject, id: AgentId): Agent | undefined;
  has(subject: Subject, id: AgentId): boolean;
  list(subject: Subject): readonly Agent[];
}

export interface ReadonlyProviderRegistry {
  get(subject: Subject, id: ProviderId): ProviderSummary | undefined;
  has(subject: Subject, id: ProviderId): boolean;
  list(subject: Subject): readonly ProviderSummary[];
}

export interface ReadonlyPermissionAuditLog {
  list(subject: Subject): readonly PermissionAuditEntry[];
  snapshot(subject: Subject): PermissionAuditSnapshot;
}

export interface ReadonlyContextStore {
  get(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): ContextRecord | undefined;
  getVersion(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
    version: number,
  ): ContextRecord | undefined;
  getHistory(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): readonly ContextRecord[] | undefined;
  has(
    subject: Subject,
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): boolean;
  list(
    subject: Subject,
    scopeId: ContextScopeId,
    filter?: ContextListFilter,
  ): readonly ContextRecord[];
}

// Wrap internal registries in frozen read-only views so callers cannot mutate or bypass checks.
export function toReadonlyTaskRegistry(
  registry: TaskRegistry,
  authorizer: ReadAuthorizer,
): ReadonlyTaskRegistry {
  return Object.freeze({
    get: (subject: Subject, id: TaskId): Task | undefined => {
      assertValidIdentifier(id, "Task id");
      authorizer.authorize(subject, "task.read", { type: "task", id }, "entity");
      return registry.get(id);
    },
    has: (subject: Subject, id: TaskId): boolean => {
      assertValidIdentifier(id, "Task id");
      authorizer.authorize(subject, "task.read", { type: "task", id }, "entity");
      return registry.has(id);
    },
    list: (subject: Subject): readonly Task[] => {
      const caller = authorizer.authorize(
        subject,
        "task.list",
        {
          type: "task",
          id: "all",
        },
        "collection",
      );
      return Object.freeze(
        registry
          .list()
          .filter((task) =>
            authorizer.isAllowed(caller, "task.read", {
              type: "task",
              id: task.id,
            }),
          ),
      );
    },
    listByStatus: (subject: Subject, status: TaskStatus): readonly Task[] => {
      const caller = authorizer.authorize(
        subject,
        "task.list",
        {
          type: "task",
          id: "all",
        },
        "collection",
      );
      return Object.freeze(
        registry
          .listByStatus(status)
          .filter((task) =>
            authorizer.isAllowed(caller, "task.read", {
              type: "task",
              id: task.id,
            }),
          ),
      );
    },
  });
}

export function toReadonlyAgentRegistry(
  registry: AgentRegistry,
  authorizer: ReadAuthorizer,
): ReadonlyAgentRegistry {
  return Object.freeze({
    get: (subject: Subject, id: AgentId): Agent | undefined => {
      assertValidIdentifier(id, "Agent id");
      authorizer.authorize(
        subject,
        "agent.read",
        { type: "agent", id },
        "entity",
      );
      return registry.get(id);
    },
    has: (subject: Subject, id: AgentId): boolean => {
      assertValidIdentifier(id, "Agent id");
      authorizer.authorize(
        subject,
        "agent.read",
        { type: "agent", id },
        "entity",
      );
      return registry.has(id);
    },
    list: (subject: Subject): readonly Agent[] => {
      const caller = authorizer.authorize(
        subject,
        "agent.list",
        {
          type: "agent",
          id: "all",
        },
        "collection",
      );
      return Object.freeze(
        registry
          .list()
          .filter((agent) =>
            authorizer.isAllowed(caller, "agent.read", {
              type: "agent",
              id: agent.id,
            }),
          ),
      );
    },
  });
}

// Exposes frozen provider summaries only, hiding `execute` and internal state.
export function toReadonlyProviderRegistry(
  registry: ProviderRegistry,
  authorizer: ReadAuthorizer,
): ReadonlyProviderRegistry {
  return Object.freeze({
    get: (subject: Subject, id: ProviderId): ProviderSummary | undefined => {
      assertValidIdentifier(id, "Provider id");
      authorizer.authorize(
        subject,
        "provider.read",
        { type: "provider", id },
        "entity",
      );
      return registry.getSummary(id);
    },
    has: (subject: Subject, id: ProviderId): boolean => {
      assertValidIdentifier(id, "Provider id");
      authorizer.authorize(
        subject,
        "provider.read",
        { type: "provider", id },
        "entity",
      );
      return registry.has(id);
    },
    list: (subject: Subject): readonly ProviderSummary[] => {
      const caller = authorizer.authorize(
        subject,
        "provider.list",
        {
          type: "provider",
          id: "all",
        },
        "collection",
      );
      return Object.freeze(
        registry
          .listSummaries()
          .filter((summary) =>
            authorizer.isAllowed(caller, "provider.read", {
              type: "provider",
              id: summary.id,
            }),
          ),
      );
    },
  });
}

export function toReadonlyPermissionAuditLog(
  auditLog: PermissionAuditLog,
  authorizer: ReadAuthorizer,
): ReadonlyPermissionAuditLog {
  return Object.freeze({
    list: (subject: Subject): readonly PermissionAuditEntry[] => {
      authorizer.authorize(
        subject,
        "audit.read",
        {
          type: "audit",
          id: "permissions",
        },
        "singleton",
      );
      return auditLog.list();
    },
    snapshot: (subject: Subject): PermissionAuditSnapshot => {
      authorizer.authorize(
        subject,
        "audit.read",
        {
          type: "audit",
          id: "permissions",
        },
        "singleton",
      );
      return auditLog.snapshot();
    },
  });
}

// Exposes read-only, scope-bound, permission-filtered access to shared context.
export function toReadonlyContextStore(
  store: SharedContextStore,
  authorizer: ReadAuthorizer,
  project: (caller: Subject, record: ContextRecord) => ContextRecord,
): ReadonlyContextStore {
  function authorizeRead(subject: Subject, scopeId: ContextScopeId, contextId: ContextId) {
    return authorizer.authorize(
      subject,
      "context.read",
      { type: "context", id: toContextResourceId(scopeId, contextId) },
      "entity",
    );
  }

  return Object.freeze({
    get: (
      subject: Subject,
      scopeId: ContextScopeId,
      contextId: ContextId,
    ): ContextRecord | undefined => {
      assertValidContextScopeId(scopeId, "Context scopeId");
      assertValidContextId(contextId, "Context id");
      const caller = authorizeRead(subject, scopeId, contextId);
      const record = store.get(scopeId, contextId);
      return record && project(caller, record);
    },
    getVersion: (
      subject: Subject,
      scopeId: ContextScopeId,
      contextId: ContextId,
      version: number,
    ): ContextRecord | undefined => {
      assertValidContextScopeId(scopeId, "Context scopeId");
      assertValidContextId(contextId, "Context id");
      assertValidContextVersion(version, "Context version");
      const caller = authorizeRead(subject, scopeId, contextId);
      const record = store.getVersion(scopeId, contextId, version);
      return record && project(caller, record);
    },
    getHistory: (
      subject: Subject,
      scopeId: ContextScopeId,
      contextId: ContextId,
    ): readonly ContextRecord[] | undefined => {
      assertValidContextScopeId(scopeId, "Context scopeId");
      assertValidContextId(contextId, "Context id");
      const caller = authorizeRead(subject, scopeId, contextId);
      const history = store.getHistory(scopeId, contextId);
      return history && Object.freeze(history.map((record) => project(caller, record)));
    },
    has: (
      subject: Subject,
      scopeId: ContextScopeId,
      contextId: ContextId,
    ): boolean => {
      assertValidContextScopeId(scopeId, "Context scopeId");
      assertValidContextId(contextId, "Context id");
      authorizeRead(subject, scopeId, contextId);
      return store.has(scopeId, contextId);
    },
    list: (
      subject: Subject,
      scopeId: ContextScopeId,
      filter?: ContextListFilter,
    ): readonly ContextRecord[] => {
      assertValidContextScopeId(scopeId, "Context scopeId");
      const { kind, status, tag, sourceTaskId } = normalizeContextListFilter(filter) ?? {};
      const caller = authorizer.authorize(
        subject,
        "context.list",
        {
          type: "context",
          id: `${scopeId}:all`,
        },
        "collection",
      );
      // Apply provenance filters only to fields this reader can see.
      const records: ContextRecord[] = [];
      for (const record of store.listByScope(scopeId)) {
        if (!authorizer.isAllowed(caller, "context.read", {
          type: "context",
          id: toContextResourceId(scopeId, record.id),
        })) continue;
        const visible = project(caller, record);
        if (kind !== undefined && visible.kind !== kind) continue;
        if (status !== undefined && visible.status !== status) continue;
        if (tag !== undefined && !visible.provenance.tags?.includes(tag)) continue;
        if (sourceTaskId !== undefined && visible.provenance.sourceTaskId !== sourceTaskId) continue;
        records.push(visible);
      }
      return Object.freeze(records);
    },
  });
}
