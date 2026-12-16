import type { AgentId, ProviderId } from "./common.js";

export type AgentRole = "orchestrator" | "worker";

export type AgentTier = "free" | "premium";

/** Provider-specific settings (model, credentials) live in the adapter, not here. */
export interface Agent {
  readonly id: AgentId;
  readonly name: string;
  readonly providerId: ProviderId;
  readonly role: AgentRole;
  readonly tier: AgentTier;
  readonly enabled: boolean;
  /** Extension data; not used by core logic. */
  readonly metadata?: Readonly<Record<string, unknown>>;
}
