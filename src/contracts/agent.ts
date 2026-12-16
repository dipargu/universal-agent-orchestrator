import type { AgentId, ProviderId } from "./common.js";

/** Papel del agente dentro de la orquestación. */
export type AgentRole = "orchestrator" | "worker";

/** Nivel de coste del agente. */
export type AgentTier = "free" | "premium";

/**
 * Agente registrado en la plataforma.
 *
 * Un agente pertenece a un proveedor y puede actuar como orquestador o
 * trabajador. La configuración concreta (modelo, credenciales, etc.) vive en
 * el adaptador del proveedor, no en este contrato.
 */
export interface Agent {
  /** Identificador único del agente. */
  readonly id: AgentId;
  /** Nombre legible para humanos. */
  readonly name: string;
  /** Proveedor al que pertenece el agente. */
  readonly providerId: ProviderId;
  /** Papel dentro de la orquestación. */
  readonly role: AgentRole;
  /** Nivel de coste del agente. */
  readonly tier: AgentTier;
  /** Indica si el agente puede recibir tareas. */
  readonly enabled: boolean;
  /** Datos libres para extensiones futuras; no para lógica central. */
  readonly metadata?: Readonly<Record<string, unknown>>;
}
