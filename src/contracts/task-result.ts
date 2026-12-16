import type { AgentId, IsoTimestamp, TaskId } from "./common.js";

/** Resultado final de la ejecución de una tarea. */
export type TaskResultStatus = "succeeded" | "failed" | "cancelled";

/** Error estructurado producido por un proveedor o por el núcleo. */
export interface TaskError {
  /** Código estable y legible por máquina, por ejemplo `rate_limited`. */
  readonly code: string;
  /** Mensaje legible para humanos. */
  readonly message: string;
  /** Indica si tiene sentido reintentar la tarea. */
  readonly retryable: boolean;
}

/** Consumo de tokens reportado por el proveedor, si está disponible. */
export interface TokenUsage {
  /** Tokens enviados al proveedor. */
  readonly inputTokens: number;
  /** Tokens generados por el proveedor. */
  readonly outputTokens: number;
}

/**
 * Resultado de ejecutar una tarea con un agente concreto.
 *
 * Invariantes:
 * - `status === "succeeded"` implica `output !== null` y `error === null`.
 * - `status === "failed"` implica `error !== null` y `output === null`.
 * - `status === "cancelled"` implica `output === null` y `error === null`.
 */
export interface TaskResult {
  /** Tarea ejecutada. */
  readonly taskId: TaskId;
  /** Agente que ejecutó la tarea. */
  readonly agentId: AgentId;
  /** Estado final de la ejecución. */
  readonly status: TaskResultStatus;
  /** Salida textual en caso de éxito; `null` en otro caso. */
  readonly output: string | null;
  /** Error estructurado en caso de fallo; `null` en otro caso. */
  readonly error: TaskError | null;
  /** Momento de inicio en ISO 8601 UTC. */
  readonly startedAt: IsoTimestamp;
  /** Momento de finalización en ISO 8601 UTC. */
  readonly finishedAt: IsoTimestamp;
  /** Consumo de tokens, si el proveedor lo reporta. */
  readonly usage?: TokenUsage;
}
