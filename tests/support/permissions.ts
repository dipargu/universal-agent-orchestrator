import type { Policy, Subject } from "../../src/contracts/index.js";
import { PermissionEngine } from "../../src/core/index.js";

export const TEST_CLOCK = "2026-12-16T10:00:00.000Z";

export const HOST_SUBJECT: Subject = {
  id: "system:test-host",
  kind: "system",
};

export const AGENT_SUBJECT: Subject = {
  id: "agent:agent-1",
  kind: "agent",
  agentId: "agent-1",
};

export const OTHER_AGENT_SUBJECT: Subject = {
  id: "agent:agent-2",
  kind: "agent",
  agentId: "agent-2",
};

export const HOST_POLICY: Policy = {
  id: "test-host-allow-all",
  effect: "allow",
  subjects: ["system:*"],
  actions: ["*"],
  resources: ["*"],
};

export const AGENT_POLICY: Policy = {
  id: "test-agent-allow-tasks",
  effect: "allow",
  subjects: ["agent:agent-1"],
  actions: ["task.*"],
  resources: ["task:*"],
};

export function createTestPermissions(
  extra: readonly Policy[] = [],
): PermissionEngine {
  return new PermissionEngine({
    policies: [HOST_POLICY, AGENT_POLICY, ...extra],
    clock: () => TEST_CLOCK,
  });
}
