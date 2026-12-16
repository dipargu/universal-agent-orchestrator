import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Policy, Resource, Subject } from "../src/contracts/index.js";
import { PermissionEngine } from "../src/core/index.js";

const CLOCK = (): string => "2026-12-16T10:00:00.000Z";

const AGENT: Subject = {
  id: "agent:worker-1",
  kind: "agent",
  agentId: "worker-1",
};

const TASK_RESOURCE: Resource = { type: "task", id: "task-1" };

function allow(
  id: string,
  subjects: readonly string[],
  actions: readonly string[],
  resources: readonly string[],
): Policy {
  return { id, effect: "allow", subjects, actions, resources };
}

function deny(
  id: string,
  subjects: readonly string[],
  actions: readonly string[],
  resources: readonly string[],
): Policy {
  return { id, effect: "deny", subjects, actions, resources };
}

function createEngine(policies: readonly Policy[]): PermissionEngine {
  return new PermissionEngine({ policies, clock: CLOCK });
}

describe("PermissionEngine — decisión determinista", () => {
  it("deniega por defecto cuando no hay políticas", () => {
    const permissions = createEngine([]);
    const decision = permissions.authorize({
      subject: AGENT,
      action: "task.create",
      resource: TASK_RESOURCE,
    });

    assert.equal(decision.allowed, false);
    assert.equal(decision.effect, "deny");
    assert.equal(decision.reasonCode, "default-deny");
    assert.equal(decision.policyId, undefined);
    assert.equal(decision.subjectId, AGENT.id);
    assert.equal(decision.action, "task.create");
    assert.deepEqual(decision.resource, TASK_RESOURCE);
    assert.equal(decision.evaluatedAt, "2026-12-16T10:00:00.000Z");
    assert.equal(Object.isFrozen(decision), true);
    assert.equal(Object.isFrozen(decision.resource), true);
  });

  it("permite con una política explícita y conserva el motivo verificable", () => {
    const permissions = createEngine([
      allow("allow-create", ["agent:*"], ["task.create"], ["task:*"]),
    ]);
    const decision = permissions.authorize({
      subject: AGENT,
      action: "task.create",
      resource: TASK_RESOURCE,
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.effect, "allow");
    assert.equal(decision.reasonCode, "explicit-allow");
    assert.equal(decision.policyId, "allow-create");
    assert.match(decision.reason, /allow-create/);
  });

  it("hace prevalecer un deny explícito sobre un allow más específico", () => {
    const permissions = createEngine([
      allow("allow-specific", ["agent:worker-1"], ["task.cancel"], ["task:task-1"]),
      deny("deny-general", ["agent:*"], ["task.*"], ["task:*"]),
    ]);
    const decision = permissions.authorize({
      subject: AGENT,
      action: "task.cancel",
      resource: TASK_RESOURCE,
    });

    assert.equal(decision.allowed, false);
    assert.equal(decision.reasonCode, "explicit-deny");
    assert.equal(decision.policyId, "deny-general");
  });

  it("elige la política más específica del mismo efecto y desempata por identificador", () => {
    const specific = createEngine([
      allow("allow-general", ["agent:*"], ["task.*"], ["task:*"]),
      allow("allow-specific", ["agent:worker-1"], ["task.create"], ["task:task-1"]),
    ]);
    const specificDecision = specific.authorize({
      subject: AGENT,
      action: "task.create",
      resource: TASK_RESOURCE,
    });
    assert.equal(specificDecision.policyId, "allow-specific");

    const tie = createEngine([
      allow("b-policy", ["agent:*"], ["task.create"], ["task:*"]),
      allow("a-policy", ["agent:*"], ["task.create"], ["task:*"]),
    ]);
    const tieDecision = tie.authorize({
      subject: AGENT,
      action: "task.create",
      resource: TASK_RESOURCE,
    });
    assert.equal(tieDecision.policyId, "a-policy");
  });

  it("deniega agentes y recursos no autorizados", () => {
    const permissions = createEngine([
      allow("allow-task-1", ["agent:worker-1"], ["task.start"], ["task:task-1"]),
    ]);

    const wrongResource = permissions.authorize({
      subject: AGENT,
      action: "task.start",
      resource: { type: "task", id: "task-2" },
    });
    assert.equal(wrongResource.allowed, false);
    assert.equal(wrongResource.reasonCode, "default-deny");

    const wrongAgent = permissions.authorize({
      subject: { id: "agent:worker-2", kind: "agent", agentId: "worker-2" },
      action: "task.start",
      resource: TASK_RESOURCE,
    });
    assert.equal(wrongAgent.allowed, false);
    assert.equal(wrongAgent.reasonCode, "default-deny");
  });

  it("acepta comodines completos solo cuando una política los concede", () => {
    const permissions = createEngine([allow("allow-all", ["*"], ["*"], ["*"])]);
    const decision = permissions.authorize({
      subject: AGENT,
      action: "task.cancel",
      resource: TASK_RESOURCE,
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.policyId, "allow-all");
  });
});

describe("PermissionEngine — validación e inmutabilidad", () => {
  it("rechaza sujetos, acciones y recursos inválidos", () => {
    const permissions = createEngine([]);

    assert.throws(
      () =>
        permissions.authorize({
          subject: { id: "", kind: "system" },
          action: "task.create",
          resource: TASK_RESOURCE,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: { id: "agent:x", kind: "agent" },
          action: "task.create",
          resource: TASK_RESOURCE,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: { id: "system:x", kind: "system", agentId: "x" },
          action: "task.create",
          resource: TASK_RESOURCE,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: AGENT,
          action: "Task.Create",
          resource: TASK_RESOURCE,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: AGENT,
          action: "task",
          resource: TASK_RESOURCE,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: AGENT,
          action: "task.create",
          resource: { type: "unknown" as never, id: "x" },
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: AGENT,
          action: "task.create",
          resource: { type: "task", id: " " },
        }),
      TypeError,
    );
  });

  it("rechaza políticas con identificadores, efectos o patrones inválidos", () => {
    const base: Policy = {
      id: "p",
      effect: "allow",
      subjects: ["*"],
      actions: ["*"],
      resources: ["*"],
    };

    assert.throws(
      () =>
        new PermissionEngine({
          policies: [
            { ...base },
            { ...base },
          ],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new PermissionEngine({
          policies: [{ ...base, id: "bad id" }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new PermissionEngine({
          policies: [{ ...base, effect: "permit" as never }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new PermissionEngine({
          policies: [{ ...base, subjects: [] }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new PermissionEngine({
          policies: [{ ...base, actions: ["task"] }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new PermissionEngine({
          policies: [{ ...base, resources: ["task"] }],
        }),
      TypeError,
    );
  });

  it("congela políticas y decisiones sin permitir mutaciones externas", () => {
    const policies: Policy[] = [
      allow("allow-create", ["agent:*"], ["task.create"], ["task:*"]),
    ];
    const permissions = new PermissionEngine({ policies, clock: CLOCK });
    const original = policies[0];
    assert.ok(original);
    policies.push(allow("allow-cancel", ["agent:*"], ["task.cancel"], ["task:*"]));

    const listed = permissions.listPolicies();
    assert.equal(listed.length, 1);
    assert.equal(Object.isFrozen(listed), true);
    const [firstPolicy] = listed;
    assert.ok(firstPolicy);
    assert.equal(Object.isFrozen(firstPolicy), true);
    assert.throws(() => {
      (listed as Policy[]).push(original);
    }, TypeError);
  });

  it("autoriza de forma síncrona y determinista", () => {
    const permissions = createEngine([
      allow("allow-create", ["agent:*"], ["task.create"], ["task:*"]),
    ]);
    const request = {
      subject: AGENT,
      action: "task.create",
      resource: TASK_RESOURCE,
    } as const;
    const first = permissions.authorize(request);
    const second = permissions.authorize(request);

    assert.deepEqual(first, second);
    assert.equal("then" in first, false);
  });

  it("acepta recursos audit y event y rechaza propiedades inesperadas en solicitudes y recursos", () => {
    const permissions = createEngine([
      allow("allow-audit-event", ["operator:*"], ["audit.read", "event.subscribe"], ["audit:*", "event:*"]),
    ]);
    const operator: Subject = { id: "operator:viewer", kind: "operator" };

    assert.equal(
      permissions.authorize({
        subject: operator,
        action: "audit.read",
        resource: { type: "audit", id: "permissions" },
      }).allowed,
      true,
    );
    assert.equal(
      permissions.authorize({
        subject: operator,
        action: "event.subscribe",
        resource: { type: "event", id: "task" },
      }).allowed,
      true,
    );

    assert.throws(
      () =>
        permissions.authorize({
          subject: operator,
          action: "audit.read",
          resource: { type: "audit", id: "permissions", extra: 1 } as never,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        permissions.authorize({
          subject: operator,
          action: "audit.read",
          resource: { type: "audit", id: "permissions" },
          secret: "no-permitido",
        } as never),
      TypeError,
    );
  });
});
