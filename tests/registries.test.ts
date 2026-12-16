import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Agent, Provider, TaskResult } from "../src/contracts/index.js";
import {
  DuplicateEntityError,
  InvalidTaskTransitionError,
  TaskNotFoundError,
} from "../src/core/index.js";
import { HostTaskEngine } from "./support/test-engine.js";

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
    let sequence = 0;
    const engine = new HostTaskEngine({
      clock: () => TIMESTAMP,
      idGenerator: () => `id-${++sequence}`,
    });

    const first = engine.createTask({ description: "Primera" });
    const second = engine.createTask({
      description: "Segunda",
      priority: "high",
      metadata: { nested: { value: 1 } },
    });

    assert.notEqual(first.id, second.id);
    assert.equal(first.status, "pending");
    assert.equal(first.priority, "normal");
    assert.equal(first.createdAt, TIMESTAMP);
    assert.equal(second.priority, "high");
    assert.equal(engine.taskRegistry.get(first.id)?.description, "Primera");
    assert.equal(engine.taskRegistry.get("missing"), undefined);
    assert.equal(engine.taskRegistry.has(second.id), true);
    assert.deepEqual(engine.taskRegistry.list(), [first, second]);
  });

  it("rechaza identificadores duplicados e identificadores inválidos", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });
    engine.createTask({ id: "task-1", description: "Original" });

    assert.throws(
      () => engine.createTask({ id: "task-1", description: "Duplicada" }),
      (error: unknown) =>
        error instanceof DuplicateEntityError &&
        error.entity === "task" &&
        error.entityId === "task-1",
    );
    assert.throws(
      () => engine.createTask({ description: "   " }),
      TypeError,
    );
    assert.throws(
      () =>
        engine.createTask({
          description: "Prioridad inválida",
          priority: "urgent" as never,
        }),
      TypeError,
    );
  });

  it("enumera y filtra tareas por estado", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });
    engine.registerProvider(providerFixture);
    engine.registerAgent(agentFixture);
    const one = engine.createTask({ description: "Uno" });
    const two = engine.createTask({ description: "Dos" });
    const three = engine.createTask({ description: "Tres" });
    engine.queueTask(one.id, "agent-1");
    engine.cancelTask(two.id);

    assert.deepEqual(
      engine.taskRegistry.listByStatus("pending").map((task) => task.id),
      [three.id],
    );
    assert.deepEqual(
      engine.taskRegistry.listByStatus("queued").map((task) => task.id),
      [one.id],
    );
    assert.deepEqual(
      engine.taskRegistry.listByStatus("cancelled").map((task) => task.id),
      [two.id],
    );
    assert.deepEqual(engine.taskRegistry.listByStatus("running"), []);
  });

  it("actualiza solo mediante transiciones válidas y rechaza inexistentes", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });
    engine.registerProvider(providerFixture);
    engine.registerAgent(agentFixture);
    const task = engine.createTask({ description: "Transición" });

    const queued = engine.queueTask(task.id, "agent-1");
    assert.equal(queued.status, "queued");
    assert.equal(queued.assignedAgentId, "agent-1");

    assert.throws(
      () => engine.queueTask(task.id, "agent-1"),
      InvalidTaskTransitionError,
    );
    assert.equal(engine.getTask(task.id)?.status, "queued");

    const cancelled = engine.cancelTask(task.id);
    assert.equal(cancelled.status, "cancelled");
    assert.throws(
      () => engine.queueTask(task.id, "agent-1"),
      InvalidTaskTransitionError,
    );
    assert.throws(
      () => engine.cancelTask("missing"),
      TaskNotFoundError,
    );
  });

  it("protege las tareas frente a mutaciones externas accidentales", () => {
    const metadata = { nested: { value: 1 } };
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });
    const task = engine.createTask({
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
    const listed = engine.taskRegistry.list();
    assert.equal(Object.isFrozen(listed), true);
    assert.throws(() => {
      (listed as unknown[]).push(task);
    }, TypeError);
    assert.equal(engine.getTask("task-1")?.status, "pending");
  });
});

describe("AgentRegistry y ProviderRegistry en memoria", () => {
  it("registra, consulta y enumera agentes evitando duplicados", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });
    const stored = engine.registerAgent({
      ...agentFixture,
      metadata: { tag: "uno" },
    });

    assert.equal(engine.agentRegistry.get("agent-1")?.name, "Agente de prueba");
    assert.equal(engine.agentRegistry.has("agent-1"), true);
    assert.deepEqual(engine.agentRegistry.list(), [stored]);
    assert.equal(engine.agentRegistry.get("missing"), undefined);
    assert.equal(Object.isFrozen(stored), true);
    assert.equal(Object.isFrozen(stored.metadata), true);
    assert.throws(() => engine.registerAgent(agentFixture), DuplicateEntityError);
  });

  it("rechaza agentes con campos inválidos", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });

    assert.throws(
      () => engine.registerAgent({ ...agentFixture, id: "   " }),
      TypeError,
    );
    assert.throws(
      () => engine.registerAgent({ ...agentFixture, name: "" }),
      TypeError,
    );
    assert.throws(
      () => engine.registerAgent({ ...agentFixture, providerId: "  " }),
      TypeError,
    );
    assert.throws(
      () => engine.registerAgent({ ...agentFixture, role: "admin" as never }),
      TypeError,
    );
    assert.throws(
      () => engine.registerAgent({ ...agentFixture, tier: "enterprise" as never }),
      TypeError,
    );
    assert.throws(
      () =>
        engine.registerAgent({
          ...agentFixture,
          enabled: "yes" as unknown as boolean,
        }),
      TypeError,
    );
  });

  it("registra, consulta y enumera proveedores evitando duplicados", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });
    const stored = engine.registerProvider(providerFixture);

    assert.equal(stored, providerFixture);
    const summary = engine.providerRegistry.get("fake");
    assert.deepEqual(summary, { id: "fake", name: "Proveedor falso" });
    assert.equal(Object.isFrozen(summary), true);
    assert.equal(summary !== undefined && "execute" in summary, false);
    assert.equal(engine.providerRegistry.has("fake"), true);
    assert.deepEqual(engine.providerRegistry.list(), [
      { id: "fake", name: "Proveedor falso" },
    ]);
    assert.equal(Object.isFrozen(engine.providerRegistry.list()), true);
    assert.equal(engine.providerRegistry.get("missing"), undefined);
    assert.throws(
      () => engine.registerProvider(providerFixture),
      (error: unknown) =>
        error instanceof DuplicateEntityError && error.entity === "provider",
    );
  });

  it("rechaza proveedores con campos inválidos", () => {
    const engine = new HostTaskEngine({ clock: () => TIMESTAMP });

    assert.throws(
      () => engine.registerProvider({ ...providerFixture, id: "   " }),
      TypeError,
    );
    assert.throws(
      () => engine.registerProvider({ ...providerFixture, name: "" }),
      TypeError,
    );
    assert.throws(
      () =>
        engine.registerProvider({
          ...providerFixture,
          execute: null as unknown as Provider["execute"],
        }),
      TypeError,
    );
  });
});
