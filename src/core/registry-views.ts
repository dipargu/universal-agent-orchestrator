import type {
  Action,
  Agent,
  AgentId,
  AuditResourceScope,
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
import type { TaskRegistry } from "./task-registry.js";

export type { ProviderSummary };

/** Frontera interna de autorización utilizada por las vistas de solo lectura. */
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

/** Vista de solo lectura y autorizada del registro de tareas. */
export interface ReadonlyTaskRegistry {
  get(subject: Subject, id: TaskId): Task | undefined;
  has(subject: Subject, id: TaskId): boolean;
  list(subject: Subject): readonly Task[];
  listByStatus(subject: Subject, status: TaskStatus): readonly Task[];
}

/** Vista de solo lectura y autorizada del registro de agentes. */
export interface ReadonlyAgentRegistry {
  get(subject: Subject, id: AgentId): Agent | undefined;
  has(subject: Subject, id: AgentId): boolean;
  list(subject: Subject): readonly Agent[];
}

/** Vista de solo lectura y autorizada del registro de proveedores. */
export interface ReadonlyProviderRegistry {
  get(subject: Subject, id: ProviderId): ProviderSummary | undefined;
  has(subject: Subject, id: ProviderId): boolean;
  list(subject: Subject): readonly ProviderSummary[];
}

/** Vista de solo lectura y autorizada del registro de auditoría en memoria. */
export interface ReadonlyPermissionAuditLog {
  list(subject: Subject): readonly PermissionAuditEntry[];
  snapshot(subject: Subject): PermissionAuditSnapshot;
}

/** Crea una vista protegida que no expone métodos mutantes ni la instancia original. */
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

/** Crea una vista protegida que no expone métodos mutantes ni la instancia original. */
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

/**
 * Crea una vista protegida de proveedores sin exponer `execute` ni la instancia
 * mutable original.
 */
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

/** Crea una vista protegida de solo lectura sobre el registro de auditoría. */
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
