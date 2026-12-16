import type { Agent, AgentId } from "../contracts/index.js";
import { DuplicateEntityError } from "./errors.js";
import { cloneMetadata } from "./immutable.js";
import {
  assertNonEmptyString,
  assertSafePlainObject,
  assertValidIdentifier,
} from "./runtime.js";

/** Stores frozen agent copies in memory without mutating caller inputs. */
export class AgentRegistry {
  private readonly agents = new Map<AgentId, Agent>();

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

  get(id: AgentId): Agent | undefined {
    assertValidIdentifier(id, "Agent id");
    return this.agents.get(id);
  }

  has(id: AgentId): boolean {
    assertValidIdentifier(id, "Agent id");
    return this.agents.has(id);
  }

  list(): readonly Agent[] {
    return Object.freeze([...this.agents.values()]);
  }
}
