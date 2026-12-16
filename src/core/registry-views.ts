import type {
  Agent,
  AgentId,
  Provider,
  ProviderId,
  Task,
  TaskId,
  TaskStatus,
} from "../contracts/index.js";
import type { AgentRegistry } from "./agent-registry.js";
import type { ProviderRegistry } from "./provider-registry.js";
import type { TaskRegistry } from "./task-registry.js";

/** Vista de solo lectura del registro de tareas. */
export interface ReadonlyTaskRegistry {
  get(id: TaskId): Task | undefined;
  has(id: TaskId): boolean;
  list(): readonly Task[];
  listByStatus(status: TaskStatus): readonly Task[];
}

/** Vista de solo lectura del registro de agentes. */
export interface ReadonlyAgentRegistry {
  get(id: AgentId): Agent | undefined;
  has(id: AgentId): boolean;
  list(): readonly Agent[];
}

/** Vista de solo lectura del registro de proveedores. */
export interface ReadonlyProviderRegistry {
  get(id: ProviderId): Provider | undefined;
  has(id: ProviderId): boolean;
  list(): readonly Provider[];
}

/** Crea una vista que no expone métodos mutantes ni la instancia original. */
export function toReadonlyTaskRegistry(registry: TaskRegistry): ReadonlyTaskRegistry {
  return Object.freeze({
    get: (id: TaskId): Task | undefined => registry.get(id),
    has: (id: TaskId): boolean => registry.has(id),
    list: (): readonly Task[] => registry.list(),
    listByStatus: (status: TaskStatus): readonly Task[] => registry.listByStatus(status),
  });
}

/** Crea una vista que no expone métodos mutantes ni la instancia original. */
export function toReadonlyAgentRegistry(registry: AgentRegistry): ReadonlyAgentRegistry {
  return Object.freeze({
    get: (id: AgentId): Agent | undefined => registry.get(id),
    has: (id: AgentId): boolean => registry.has(id),
    list: (): readonly Agent[] => registry.list(),
  });
}

/** Crea una vista que no expone métodos mutantes ni la instancia original. */
export function toReadonlyProviderRegistry(
  registry: ProviderRegistry,
): ReadonlyProviderRegistry {
  return Object.freeze({
    get: (id: ProviderId): Provider | undefined => registry.get(id),
    has: (id: ProviderId): boolean => registry.has(id),
    list: (): readonly Provider[] => registry.list(),
  });
}
