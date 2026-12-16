import type { AgentId, EventId, IsoTimestamp, TaskId } from "./common.js";

/** Eventos del dominio que el núcleo emitirá y el dashboard consumirá. */
export type EventType =
  | "task.created"
  | "task.queued"
  | "task.started"
  | "task.succeeded"
  | "task.failed"
  | "task.cancelled"
  | "agent.connected"
  | "agent.disconnected";

/**
 * Evento inmutable del orquestador.
 *
 * El payload es genérico para permitir datos específicos de cada tipo sin
 * perder el contrato común. Los consumidores deben validar el payload según
 * `type` antes de usarlo.
 */
export interface Event<TPayload = unknown> {
  /** Identificador único del evento. */
  readonly id: EventId;
  /** Tipo de evento del dominio. */
  readonly type: EventType;
  /** Momento de emisión en ISO 8601 UTC. */
  readonly timestamp: IsoTimestamp;
  /** Tarea relacionada, si aplica. */
  readonly taskId?: TaskId;
  /** Agente relacionado, si aplica. */
  readonly agentId?: AgentId;
  /** Datos específicos del evento. */
  readonly payload: TPayload;
}
