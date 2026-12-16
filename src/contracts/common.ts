/**
 * Tipos primitivos compartidos por los contratos.
 *
 * Los identificadores son cadenas opacas: esta fase no impone un formato
 * concreto. El núcleo o los adaptadores decidirán cómo generarlos.
 */

/** Identificador único de una tarea. */
export type TaskId = string;

/** Identificador único de un agente. */
export type AgentId = string;

/** Identificador único de un proveedor. */
export type ProviderId = string;

/** Identificador único de un evento. */
export type EventId = string;

/**
 * Marca temporal en formato ISO 8601 con zona horaria UTC,
 * por ejemplo `2026-12-16T10:00:00.000Z`.
 */
export type IsoTimestamp = string;
