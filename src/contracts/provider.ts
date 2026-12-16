import type { Agent } from "./agent.js";
import type { ProviderId } from "./common.js";
import type { Task } from "./task.js";
import type { TaskResult } from "./task-result.js";

/**
 * Contrato que debe implementar todo adaptador de proveedor.
 *
 * Un proveedor traduce una tarea y un agente a su API o CLI concreta y
 * devuelve un resultado normalizado. El núcleo nunca debe conocer detalles
 * específicos de un proveedor.
 */
export interface Provider {
  /** Identificador único del proveedor, por ejemplo `opencode`. */
  readonly id: ProviderId;
  /** Nombre legible para humanos. */
  readonly name: string;
  /**
   * Ejecuta una tarea con un agente de este proveedor.
   *
   * Debe devolver un `TaskResult` normalizado, incluidos los fallos
   * controlados. Los errores de programación o de red irrecuperables pueden
   * propagarse como excepciones.
   */
  execute(task: Task, agent: Agent): Promise<TaskResult>;
}
