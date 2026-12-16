import type { Agent, AgentId } from "../contracts/index.js";
import { DuplicateEntityError } from "./errors.js";
import { cloneMetadata } from "./immutable.js";
import {
  assertNonEmptyString,
  assertSafePlainObject,
  assertValidIdentifier,
} from "./runtime.js";

/**
 * Registro en memoria de agentes.
 *
 * Cada agente se guarda como copia congelada; el registro no modifica los
 * objetos de entrada ni resuelve proveedores por sí mismo.
 */
export class AgentRegistry {
  private readonly agents = new Map<AgentId, Agent>();

  /** Registra un agente y rechaza identificadores duplicados. */
  register(agent: Agent): Agent {
    assertSafePlainObject(agent, "Agent");
    assertValidIdentifier(agent.id, "Agent id");
    assertNonEmptyString(agent.name, "Agent name");
    assertValidIdentifier(agent.providerId, "Agent providerId");
    if (agent.role !== "orchestrator" && agent.role !== "worker") {
      throw new TypeError(`Unknown agent role: ${String(agent.role)}`);
    }
    if (agent.tier !== "free" && agent.tier !== "premium") {
      throw new TypeError(`Unknown agent tier: ${String(agent.tier)}`);
    }
    if (typeof agent.enabled !== "boolean") {
      throw new TypeError("Agent enabled must be a boolean.");
    }
    if (this.agents.has(agent.id)) {
      throw new DuplicateEntityError("agent", agent.id);
    }

    const metadata =
      agent.metadata !== undefined
        ? cloneMetadata(agent.metadata, "Agent metadata")
        : undefined;

    const stored: Agent = Object.freeze({
      id: agent.id,
      name: agent.name,
      providerId: agent.providerId,
      role: agent.role,
      tier: agent.tier,
      enabled: agent.enabled,
      ...(metadata !== undefined ? { metadata } : {}),
    });

    this.agents.set(agent.id, stored);
    return stored;
  }

  /** Devuelve el agente o `undefined` si no existe. */
  get(id: AgentId): Agent | undefined {
    assertValidIdentifier(id, "Agent id");
    return this.agents.get(id);
  }

  /** Indica si existe un agente con ese identificador. */
  has(id: AgentId): boolean {
    assertValidIdentifier(id, "Agent id");
    return this.agents.has(id);
  }

  /** Devuelve una lista congelada de agentes en orden de inserción. */
  list(): readonly Agent[] {
    return Object.freeze([...this.agents.values()]);
  }
}
