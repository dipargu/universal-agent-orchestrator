import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Agent, Provider, Task, TaskResult } from "../src/contracts/index.js";
import { MockProvider } from "../src/adapters/index.js";
import {
  PermissionEngine,
  TaskEngine,
  isIsoUtcTimestamp,
  transitionTask,
} from "../src/core/index.js";
import { cloneImmutable, MAX_IMMUTABLE_DEPTH } from "../src/core/immutable.js";
import { HOST_SUBJECT, createTestPermissions } from "./support/permissions.js";
import { HostTaskEngine } from "./support/test-engine.js";

const T0 = "2026-12-16T10:00:00.000Z";
const T1 = "2026-12-16T10:00:01.000Z";
const T_BEFORE = "2026-12-16T09:59:59.000Z";

const baseAgent: Agent = {
  id: "agent-1",
  name: "Agente de endurecimiento",
  providerId: "fake",
  role: "worker",
  tier: "free",
  enabled: true,
};

function validResult(taskId: string, agentId = "agent-1"): TaskResult {
  return {
    taskId,
    agentId,
    status: "succeeded",
    output: "ok",
    error: null,
    startedAt: T0,
    finishedAt: T1,
  };
}

function createHostEngineWithProvider(provider: Provider): {
  readonly engine: HostTaskEngine;
  readonly events: string[];
} {
  let seq = 0;
  const engine = new HostTaskEngine({
    clock: () => T0,
    idGenerator: () => `id-${++seq}`,
  });
  engine.registerProvider(provider);
  engine.registerAgent(baseAgent);
  const events: string[] = [];
  engine.subscribe((event) => {
    events.push(event.type);
  });
  return { engine, events };
}

describe("Fase 0.4-B1 (P-04) — resultados defectuosos del proveedor no dejan tareas en running", () => {
  it("convierte getters que lanzan y Proxies hostiles en fallo controlado y libera el turno", async () => {
    let getterExecuted = false;
    const throwingGetterResult: Record<string, unknown> = {
      taskId: "placeholder",
      agentId: "agent-1",
    };
    Object.defineProperty(throwingGetterResult, "status", {
      enumerable: true,
      get() {
        getterExecuted = true;
        throw new Error("boom-from-getter");
      },
    });

    const hostileProxy = new Proxy(
      {},
      {
        getPrototypeOf() {
          throw new Error("boom-proxy-proto");
        },
        getOwnPropertyDescriptor() {
          throw new Error("boom-proxy-desc");
        },
        get(_target, prop) {
          if (prop === "then") {
            return undefined;
          }
          throw new Error("boom-proxy-get");
        },
      },
    );

    let silentGetterCalled = false;
    const silentGetterResult: Record<string, unknown> = {
      agentId: "agent-1",
      status: "succeeded",
      output: "ok",
      error: null,
      startedAt: T0,
      finishedAt: T1,
    };
    Object.defineProperty(silentGetterResult, "taskId", {
      enumerable: true,
      get() {
        silentGetterCalled = true;
        return "task-3";
      },
    });

    const badPayloads: Array<(task: Task) => unknown> = [
      () => throwingGetterResult,
      () => hostileProxy,
      () => silentGetterResult,
      () => null,
      () => [],
      () => new Date(),
      (task) => ({
        ...validResult(task.id),
        usage: { inputTokens: 1.5, outputTokens: 2 },
      }),
      (task) => ({
        ...validResult(task.id),
        usage: { inputTokens: 1, outputTokens: 2, extra: 3 },
      }),
      (task) => ({
        ...validResult(task.id),
        startedAt: "2026-02-30T10:00:00.000Z",
        finishedAt: "2026-02-30T10:00:01.000Z",
      }),
      (task) => ({
        taskId: task.id,
        agentId: "agent-1",
        status: "failed",
        output: null,
        error: { code: "   ", message: "bad", retryable: false },
        startedAt: T0,
        finishedAt: T1,
      }),
    ];

    let call = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor hostil",
      async execute(task) {
        const factory = badPayloads[call++];
        if (factory === undefined) {
          return validResult(task.id);
        }
        return factory(task) as TaskResult;
      },
    };

    const { engine, events } = createHostEngineWithProvider(provider);

    for (let index = 0; index < badPayloads.length; index += 1) {
      const task = engine.createTask({
        id: `task-${index + 1}`,
        description: `Caso defectuoso ${index + 1}`,
      });
      engine.queueTask(task.id, "agent-1");
      const result = await engine.startTask(task.id);

      assert.equal(result.status, "failed");
      assert.equal(result.error?.code, "invalid_result");
      assert.equal(engine.getTask(task.id)?.status, "failed");
      assert.equal(engine.getResult(task.id), result);
      assert.equal(events.at(-1), "task.failed");
    }

    assert.equal(getterExecuted, false);
    assert.equal(silentGetterCalled, false);

    // El turno quedó liberado y una tarea posterior válida se ejecuta con normalidad.
    const recovery = engine.createTask({
      id: "task-recovery",
      description: "Recuperación",
    });
    engine.queueTask(recovery.id, "agent-1");
    const okResult = await engine.startTask(recovery.id);
    assert.equal(okResult.status, "succeeded");
    assert.equal(engine.getTask(recovery.id)?.status, "succeeded");
  });

  it("convierte un thenable con getter .then defectuoso en fallo controlado", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor thenable",
      execute() {
        const hostileThenable: Record<string, unknown> = {};
        Object.defineProperty(hostileThenable, "then", {
          get() {
            throw new Error("secret-then-failure");
          },
        });
        return hostileThenable as unknown as Promise<TaskResult>;
      },
    };
    const { engine } = createHostEngineWithProvider(provider);
    const task = engine.createTask({ description: "Thenable hostil" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "provider_error");
    assert.equal(result.error?.message.includes("secret-then"), false);
    assert.equal(engine.getTask(task.id)?.status, "failed");
  });
});

describe("Fase 0.4-B1 (P-01) — endurecimiento de cloneImmutable", () => {
  it("rechaza claves peligrosas (__proto__, constructor, prototype) sin contaminar prototipos", () => {
    const protoPayload = JSON.parse('{"__proto__":{"polluted":true}}') as Record<
      string,
      unknown
    >;
    assert.throws(() => cloneImmutable(protoPayload), TypeError);
    assert.equal(
      ({} as Record<string, unknown>)["polluted"],
      undefined,
    );

    const constructorPayload: Record<string, unknown> = {};
    Object.defineProperty(constructorPayload, "constructor", {
      value: { evil: true },
      enumerable: true,
    });
    assert.throws(() => cloneImmutable(constructorPayload), TypeError);

    const prototypePayload: Record<string, unknown> = { prototype: { a: 1 } };
    assert.throws(() => cloneImmutable(prototypePayload), TypeError);
  });

  it("rechaza getters y setters en objetos y arrays sin invocarlos", () => {
    let called = false;
    const withGetter: Record<string, unknown> = {};
    Object.defineProperty(withGetter, "trap", {
      enumerable: true,
      get() {
        called = true;
        return "value";
      },
    });
    assert.throws(() => cloneImmutable(withGetter), TypeError);
    assert.equal(called, false);

    const arrayWithGetter: unknown[] = [];
    Object.defineProperty(arrayWithGetter, 0, {
      enumerable: true,
      get() {
        called = true;
        return 1;
      },
    });
    assert.throws(() => cloneImmutable(arrayWithGetter), TypeError);
    assert.equal(called, false);
  });

  it("rechaza referencias circulares en objetos y arrays", () => {
    const cycleObj: Record<string, unknown> = { a: 1 };
    cycleObj["self"] = cycleObj;
    assert.throws(() => cloneImmutable(cycleObj), TypeError);

    const cycleArr: unknown[] = [];
    cycleArr.push(cycleArr);
    assert.throws(() => cloneImmutable(cycleArr), TypeError);
  });

  it("rechaza profundidad excesiva y acepta estructuras dentro del límite", () => {
    let validNested: Record<string, unknown> = { leaf: true };
    for (let depth = 0; depth < MAX_IMMUTABLE_DEPTH; depth += 1) {
      validNested = { child: validNested };
    }
    const cloned = cloneImmutable(validNested);
    assert.equal(Object.isFrozen(cloned), true);

    const tooDeep: Record<string, unknown> = { child: validNested };
    assert.throws(() => cloneImmutable(tooDeep), TypeError);
  });

  it("rechaza valores no planos, símbolos, funciones y números no finitos", () => {
    assert.throws(() => cloneImmutable({ date: new Date() }), TypeError);
    assert.throws(() => cloneImmutable({ map: new Map() }), TypeError);
    assert.throws(() => cloneImmutable({ fn: () => 1 }), TypeError);
    assert.throws(() => cloneImmutable({ bad: Number.NaN }), TypeError);
    assert.throws(() => cloneImmutable({ bad: Number.POSITIVE_INFINITY }), TypeError);

    const withSymbol: Record<PropertyKey, unknown> = { ok: 1 };
    withSymbol[Symbol("s")] = "hidden";
    assert.throws(() => cloneImmutable(withSymbol), TypeError);
  });
});

describe("Fase 0.4-B1 (P-06) — validación en runtime de identificadores, metadata, usage y objetos", () => {
  it("valida opciones y objetos de entrada en constructores y fronteras públicas", () => {
    assert.throws(() => new TaskEngine(null as never), TypeError);
    assert.throws(
      () => new TaskEngine({ permissions: {} as never }),
      TypeError,
    );
    assert.throws(() => new PermissionEngine(null as never), TypeError);
    assert.throws(() => new MockProvider(null as never), TypeError);
    assert.throws(
      () => new MockProvider({ responses: "no-array" as never }),
      TypeError,
    );

    const engine = new TaskEngine({
      permissions: createTestPermissions(),
      clock: () => T0,
    });

    assert.throws(
      () => engine.registerProvider(HOST_SUBJECT, null as never),
      TypeError,
    );
    assert.throws(
      () => engine.registerAgent(HOST_SUBJECT, null as never),
      TypeError,
    );
    assert.throws(
      () => engine.createTask(HOST_SUBJECT, null as never),
      TypeError,
    );
    assert.throws(
      () => engine.createTask(HOST_SUBJECT, [] as never),
      TypeError,
    );
  });

  it("rechaza identificadores inválidos y autorreferencia de parentId", () => {
    const engine = new HostTaskEngine({ clock: () => T0 });
    const badIds = ["", "   ", "bad id", "task/*", "../escape", "a".repeat(129)];

    for (const badId of badIds) {
      assert.throws(
        () => engine.createTask({ id: badId, description: "Inválido" }),
        TypeError,
      );
      assert.throws(
        () => engine.createTask({ description: "Padre malo", parentId: badId }),
        TypeError,
      );
      assert.throws(
        () =>
          engine.registerAgent({
            ...baseAgent,
            id: badId,
          }),
        TypeError,
      );
      assert.throws(
        () =>
          engine.registerProvider({
            id: badId,
            name: "Proveedor",
            async execute(task) {
              return validResult(task.id);
            },
          }),
        TypeError,
      );
      assert.throws(() => engine.getTask(badId), TypeError);
      assert.throws(() => engine.getResult(badId), TypeError);
      assert.throws(() => engine.taskRegistry.get(badId), TypeError);
      assert.throws(() => engine.agentRegistry.has(badId), TypeError);
      assert.throws(() => engine.providerRegistry.get(badId), TypeError);
    }

    assert.throws(
      () =>
        engine.createTask({
          id: "self-task",
          parentId: "self-task",
          description: "Autorreferencia",
        }),
      TypeError,
    );
  });

  it("rechaza metadata no plana o peligrosa en tareas y agentes", () => {
    const engine = new HostTaskEngine({ clock: () => T0 });
    const badMetadataValues: unknown[] = [
      null,
      "texto",
      42,
      ["a", "b"],
      new Date(),
      JSON.parse('{"__proto__":{"x":1}}'),
    ];

    for (const badMetadata of badMetadataValues) {
      assert.throws(
        () =>
          engine.createTask({
            description: "Metadata mala",
            metadata: badMetadata as Record<string, unknown>,
          }),
        TypeError,
      );
      assert.throws(
        () =>
          engine.registerAgent({
            ...baseAgent,
            metadata: badMetadata as Record<string, unknown>,
          }),
        TypeError,
      );
    }
  });

  it("rechaza usage inválido en MockProvider y getters en provider.id", () => {
    assert.throws(
      () =>
        new MockProvider({
          defaultResponse: {
            kind: "success",
            usage: { inputTokens: 1.5, outputTokens: 2 },
          },
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new MockProvider({
          defaultResponse: {
            kind: "success",
            usage: null as never,
          },
        }),
      TypeError,
    );

    const engine = new HostTaskEngine({ clock: () => T0 });
    const accessorProvider: Record<string, unknown> = {
      name: "Getter provider",
      execute: async (task: Task) => validResult(task.id),
    };
    let toggle = false;
    Object.defineProperty(accessorProvider, "id", {
      enumerable: true,
      get() {
        toggle = !toggle;
        return toggle ? "fake" : "evil";
      },
    });
    assert.throws(
      () => engine.registerProvider(accessorProvider as unknown as Provider),
      TypeError,
    );
  });
});

describe("Fase 0.4-B1 (P-16) — validación de clock, idGenerator y coherencia de timestamps", () => {
  it("rechaza fechas ISO UTC inexistentes en calendario", () => {
    assert.equal(isIsoUtcTimestamp(T0), true);
    assert.equal(isIsoUtcTimestamp("2026-02-28T23:59:59Z"), true);
    assert.equal(isIsoUtcTimestamp("2026-02-30T10:00:00.000Z"), false);
    assert.equal(isIsoUtcTimestamp("2026-04-31T00:00:00.000Z"), false);
    assert.equal(isIsoUtcTimestamp("2026-13-01T00:00:00.000Z"), false);
    assert.equal(isIsoUtcTimestamp("2026-12-16T24:00:00.000Z"), false);
  });

  it("rechaza clock e idGenerator que no sean funciones o devuelvan valores inválidos", () => {
    assert.throws(
      () =>
        new TaskEngine({
          permissions: createTestPermissions(),
          clock: "no-fn" as never,
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new TaskEngine({
          permissions: createTestPermissions(),
          idGenerator: 123 as never,
        }),
      TypeError,
    );
    assert.throws(
      () => new PermissionEngine({ clock: "no-fn" as never }),
      TypeError,
    );

    const badClockEngine = new HostTaskEngine({
      clock: () => "2026-02-30T10:00:00.000Z",
    });
    assert.throws(
      () => badClockEngine.createTask({ description: "Reloj inválido" }),
      TypeError,
    );

    const badIdEngine = new HostTaskEngine({
      clock: () => T0,
      idGenerator: () => "invalid id with spaces",
    });
    assert.throws(
      () => badIdEngine.createTask({ description: "ID inválido" }),
      TypeError,
    );
  });

  it("exige coherencia temporal en transiciones, motor y MockProvider", async () => {
    const task: Task = {
      id: "task-1",
      description: "Coherencia",
      status: "pending",
      priority: "normal",
      createdAt: T1,
    };
    assert.throws(
      () => transitionTask(task, "queued", T_BEFORE),
      TypeError,
    );

    // Reloj que retrocede al encolar.
    const ticks = [T1, T1, T_BEFORE];
    let index = 0;
    const backwardEngine = new HostTaskEngine({
      clock: () => ticks[index++] ?? T1,
    });
    backwardEngine.registerProvider(new MockProvider({ id: "fake", clock: () => T1 }));
    backwardEngine.registerAgent(baseAgent);
    const created = backwardEngine.createTask({ description: "Retroceso" });
    assert.throws(
      () => backwardEngine.queueTask(created.id, "agent-1"),
      TypeError,
    );
    assert.equal(backwardEngine.getTask(created.id)?.status, "pending");

    // MockProvider con reloj que retrocede entre inicio y fin.
    const mockTicks = [T1, T_BEFORE];
    let mockIndex = 0;
    const backwardMock = new MockProvider({
      clock: () => mockTicks[mockIndex++] ?? T_BEFORE,
    });
    await assert.rejects(
      async () => backwardMock.execute(task, baseAgent),
      TypeError,
    );
  });
});
