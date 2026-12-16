import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Agent, Provider, TaskResult } from "../src/contracts/index.js";
import {
  AgentRegistry,
  DuplicateEntityError,
  InvalidTaskTransitionError,
  ProviderRegistry,
  TaskNotFoundError,
  TaskRegistry,
} from "../src/core/index.js";

const TIMESTAMP = "2026-12-16T10:00:00.000Z";

const agentFixture: Agent = {
  id: "agent-1",
  name: "Agente de prueba",
  providerId: "fake",
  role: "worker",
  tier: "free",
  enabled: true,
};

const providerFixture: Provider = {
  id: "fake",
  name: "Proveedor falso",
  async execute(): Promise<TaskResult> {
    return {
      taskId: "task-1",
      agentId: "agent-1",
      status: "succeeded",
      output: "ok",
      error: null,
      startedAt: TIMESTAMP,
      finishedAt: TIMESTAMP,
    };
  },
};

describe("TaskRegistry en memoria", () => {
  it("crea tareas pendientes con identificadores únicos y las consulta", () => {
    let id = 0;
    const registry = new TaskRegistry({
      clock: () => TIMESTAMP,
      idGenerator: () => `task-${++id}`,
    });

    const first = registry.create({ description: "Primera" });
    const second = registry.create({
      description: "Segunda",
      priority: "high",
      metadata: { nested: { value: 1 } },
    });

    assert.equal(first.id, "task-1");
    assert.equal(first.status, "pending");
    assert.equal(first.priority, "normal");
    assert.equal(first.createdAt, TIMESTAMP);
    assert.equal(second.id, "task-2");
    assert.equal(second.priority, "high");
    assert.equal(registry.get("task-1")?.description, "Primera");
    assert.equal(registry.get("missing"), undefined);
    assert.equal(registry.has("task-2"), true);
    assert.deepEqual(registry.list(), [first, second]);
  });

  it("rechaza identificadores duplicados e identificadores inválidos", () => {
    const registry = new TaskRegistry({ clock: () => TIMESTAMP });
    registry.create({ id: "task-1", description: "Original" });

    assert.throws(
      () => registry.create({ id: "task-1", description: "Duplicada" }),
      (error: unknown) =>
        error instanceof DuplicateEntityError &&
        error.entity === "task" &&
        error.entityId === "task-1",
    );
    assert.throws(
      () => registry.create({ description: "   " }),
      TypeError,
    );
  });

  it("enumera y filtra tareas por estado", () => {
    let id = 0;
    const registry = new TaskRegistry({
      clock: () => TIMESTAMP,
      idGenerator: () => `task-${++id}`,
    });
    const one = registry.create({ description: "Uno" });
    const two = registry.create({ description: "Dos" });
    const three = registry.create({ description: "Tres" });
    registry.transition(one.id, "queued");
    registry.transition(two.id, "cancelled");

    assert.deepEqual(
      registry.listByStatus("pending").map((task) => task.id),
      [three.id],
    );
    assert.deepEqual(
      registry.listByStatus("queued").map((task) => task.id),
      [one.id],
    );
    assert.deepEqual(
      registry.listByStatus("cancelled").map((task) => task.id),
      [two.id],
    );
    assert.deepEqual(registry.listByStatus("running"), []);
  });

  it("actualiza solo mediante transiciones válidas y rechaza inexistentes", () => {
    let id = 0;
    const registry = new TaskRegistry({
      clock: () => TIMESTAMP,
      idGenerator: () => `task-${++id}`,
    });
    const task = registry.create({ description: "Transición" });

    const queued = registry.transition(task.id, "queued", {
      assignedAgentId: "agent-1",
    });
    assert.equal(queued.status, "queued");
    assert.equal(queued.assignedAgentId, "agent-1");

    assert.throws(
      () => registry.transition(task.id, "succeeded"),
      InvalidTaskTransitionError,
    );
    assert.equal(registry.get(task.id)?.status, "queued");

    const cancelled = registry.transition(task.id, "cancelled");
    assert.equal(cancelled.status, "cancelled");
    assert.throws(
      () => registry.transition(task.id, "running"),
      InvalidTaskTransitionError,
    );
    assert.throws(
      () => registry.transition("missing", "queued"),
      TaskNotFoundError,
    );
  });

  it("protege las tareas frente a mutaciones externas accidentales", () => {
    const metadata = { nested: { value: 1 } };
    const registry = new TaskRegistry({ clock: () => TIMESTAMP });
    const task = registry.create({
      id: "task-1",
      description: "Inmutable",
      metadata,
    });

    metadata.nested.value = 2;
    assert.deepEqual(task.metadata, { nested: { value: 1 } });
    assert.equal(Object.isFrozen(task), true);
    assert.equal(Object.isFrozen(task.metadata), true);
    assert.equal(Object.isFrozen(task.metadata?.nested), true);
    assert.throws(() => {
      (task as { status: string }).status = "cancelled";
    }, TypeError);
    assert.throws(() => {
      const nested = task.metadata?.["nested"] as { value: number };
      nested.value = 99;
    }, TypeError);
    const listed = registry.list();
    assert.equal(Object.isFrozen(listed), true);
    assert.throws(() => {
      (listed as unknown[]).push(task);
    }, TypeError);
    assert.equal(registry.get("task-1")?.status, "pending");
  });
});

describe("AgentRegistry y ProviderRegistry en memoria", () => {
  it("registra, consulta y enumera agentes evitando duplicados", () => {
    const registry = new AgentRegistry();
    const stored = registry.register({
      ...agentFixture,
      metadata: { tag: "uno" },
    });

    assert.equal(registry.get("agent-1")?.name, "Agente de prueba");
    assert.equal(registry.has("agent-1"), true);
    assert.deepEqual(registry.list(), [stored]);
    assert.equal(registry.get("missing"), undefined);
    assert.equal(Object.isFrozen(stored), true);
    assert.equal(Object.isFrozen(stored.metadata), true);
    assert.throws(() => registry.register(agentFixture), DuplicateEntityError);
  });

  it("registra, consulta y enumera proveedores evitando duplicados", () => {
    const registry = new ProviderRegistry();
    const stored = registry.register(providerFixture);

    assert.equal(stored, providerFixture);
    assert.equal(registry.get("fake"), providerFixture);
    assert.equal(registry.has("fake"), true);
    assert.deepEqual(registry.list(), [providerFixture]);
    assert.equal(Object.isFrozen(registry.list()), true);
    assert.equal(registry.get("missing"), undefined);
    assert.throws(
      () => registry.register(providerFixture),
      (error: unknown) =>
        error instanceof DuplicateEntityError && error.entity === "provider",
    );
  });
});
