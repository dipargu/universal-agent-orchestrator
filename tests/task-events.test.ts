import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Agent, Provider, TaskResult } from "../src/contracts/index.js";
import {
  isIsoUtcTimestamp,
  type TaskLifecycleEvent,
} from "../src/core/index.js";
import { HostTaskEngine } from "./support/test-engine.js";

const BASE_TIME = Date.parse("2026-12-16T10:00:00.000Z");

const agentFixture: Agent = {
  id: "agent-1",
  name: "Agente de prueba",
  providerId: "fake",
  role: "worker",
  tier: "free",
  enabled: true,
};

function successResult(taskId: string): TaskResult {
  return {
    taskId,
    agentId: "agent-1",
    status: "succeeded",
    output: "ok",
    error: null,
    startedAt: "2026-12-16T10:00:00.000Z",
    finishedAt: "2026-12-16T10:00:01.000Z",
  };
}

function setup(provider: Provider): {
  readonly engine: HostTaskEngine;
  readonly events: TaskLifecycleEvent[];
} {
  let sequence = 0;
  let tick = 0;
  const engine = new HostTaskEngine({
    clock: () => new Date(BASE_TIME + 1000 * tick++).toISOString(),
    idGenerator: () => `id-${++sequence}`,
  });
  engine.registerProvider(provider);
  engine.registerAgent(agentFixture);
  const events: TaskLifecycleEvent[] = [];
  engine.subscribe((event) => {
    events.push(event);
  });
  return { engine, events };
}

describe("eventos del motor de tareas", () => {
  it("emite eventos ordenados, con timestamps coherentes y protección frente a mutaciones", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        return successResult(task.id);
      },
    };
    const { engine, events } = setup(provider);
    const task = engine.createTask({ description: "Eventos" });
    engine.queueTask(task.id, "agent-1");
    await engine.startTask(task.id);

    assert.deepEqual(
      events.map((event) => event.type),
      ["task.created", "task.queued", "task.started", "task.succeeded"],
    );
    assert.equal(
      new Set(events.map((event) => event.id)).size,
      events.length,
    );
    for (const event of events) {
      assert.equal(event.taskId, task.id);
      assert.equal(isIsoUtcTimestamp(event.timestamp), true);
      assert.equal(Object.isFrozen(event), true);
      assert.equal(Object.isFrozen(event.payload), true);
    }
    for (let index = 1; index < events.length; index += 1) {
      const previous = events[index - 1];
      const current = events[index];
      assert.ok(previous !== undefined && current !== undefined);
      assert.ok(
        Date.parse(current.timestamp) >= Date.parse(previous.timestamp),
        "Los timestamps deben ser no decrecientes",
      );
    }
    assert.deepEqual(
      events.map((event) => event.payload.status),
      ["pending", "queued", "running", "succeeded"],
    );
    assert.deepEqual(
      events.map((event) => event.agentId),
      [undefined, "agent-1", "agent-1", "agent-1"],
    );
    assert.throws(() => {
      (events[0] as { type: string }).type = "task.failed";
    }, TypeError);
    assert.throws(() => {
      (events[0]?.payload as { status: string }).status = "failed";
    }, TypeError);
  });

  it("aísla excepciones y rechazos de los observadores", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        return successResult(task.id);
      },
    };
    const { engine } = setup(provider);
    const received: string[] = [];

    engine.subscribe(() => {
      throw new Error("observador defectuoso");
    });
    engine.subscribe(async () => {
      throw new Error("rechazo asíncrono del observador");
    });
    engine.subscribe((event) => {
      received.push(event.type);
    });

    const task = engine.createTask({ description: "Aislamiento" });
    engine.queueTask(task.id, "agent-1");
    const result = await engine.startTask(task.id);

    assert.equal(result.status, "succeeded");
    assert.equal(engine.getTask(task.id)?.status, "succeeded");
    assert.deepEqual(received, [
      "task.created",
      "task.queued",
      "task.started",
      "task.succeeded",
    ]);
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  });

  it("permite cancelar la suscripción de forma idempotente", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        return successResult(task.id);
      },
    };
    const { engine } = setup(provider);
    const received: string[] = [];
    const unsubscribe = engine.subscribe((event) => {
      received.push(event.type);
    });

    const task = engine.createTask({ description: "Suscripción" });
    unsubscribe();
    unsubscribe();
    engine.queueTask(task.id, "agent-1");
    await engine.startTask(task.id);

    assert.deepEqual(received, ["task.created"]);
  });

  it("conserva el orden por tarea ante reentrada de un observador", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        return successResult(task.id);
      },
    };
    let sequence = 0;
    const engine = new HostTaskEngine({
      clock: () => new Date(BASE_TIME).toISOString(),
      idGenerator: () => `id-${++sequence}`,
    });
    engine.registerProvider(provider);
    engine.registerAgent(agentFixture);

    const received: string[] = [];
    let queued = false;
    engine.subscribe((event) => {
      if (event.type === "task.created" && event.taskId !== undefined) {
        if (!queued) {
          queued = true;
          engine.queueTask(event.taskId, "agent-1");
        }
      }
    });
    engine.subscribe((event) => {
      received.push(event.type);
    });

    const task = engine.createTask({ description: "Reentrada" });
    assert.deepEqual(received, ["task.created", "task.queued"]);
    assert.equal(engine.getTask(task.id)?.status, "queued");
  });

  it("no emite eventos terminales duplicados ni incompatibles tras un fallo", async () => {
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute() {
        calls += 1;
        throw new Error("fallo");
      },
    };
    const { engine, events } = setup(provider);
    const task = engine.createTask({ description: "Terminal única" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "failed");
    assert.equal(calls, 1);
    assert.equal(events.filter((event) => event.type === "task.failed").length, 1);
    assert.equal(
      events.some((event) => event.type === "task.succeeded"),
      false,
    );
    assert.equal(
      events.some((event) => event.type === "task.cancelled"),
      false,
    );
    assert.throws(() => engine.cancelTask(task.id));
    assert.equal(
      events.filter((event) => event.type === "task.cancelled").length,
      0,
    );
  });
});
