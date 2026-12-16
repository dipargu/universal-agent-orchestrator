import type { AgentId, IsoTimestamp, TaskId } from "./common.js";

/** Estados posibles del ciclo de vida de una tarea. */
export type TaskStatus =
  | "pending"
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

/** Prioridad relativa usada por el futuro motor de tareas. */
export type TaskPriority = "low" | "normal" | "high";

/**
 * Unidad de trabajo que el orquestador puede delegar a un agente.
 *
 * Contrato de datos puro: no contiene lógica de ejecución ni transiciones de
 * estado. El motor de tareas será responsable de gestionarlas.
 */
export interface Task {
  /** Identificador único de la tarea. */
  readonly id: TaskId;
  /** Instrucción o descripción de lo que debe hacerse. */
  readonly description: string;
  /** Estado actual dentro del ciclo de vida. */
  readonly status: TaskStatus;
  /** Prioridad de planificación. */
  readonly priority: TaskPriority;
  /** Momento de creación en ISO 8601 UTC. */
  readonly createdAt: IsoTimestamp;
  /** Tarea padre, si esta tarea fue delegada como subtarea. */
  readonly parentId?: TaskId;
  /** Agente asignado actualmente, si lo hay. */
  readonly assignedAgentId?: AgentId;
  /** Datos libres para extensiones futuras; no para lógica central. */
  readonly metadata?: Readonly<Record<string, unknown>>;
}
