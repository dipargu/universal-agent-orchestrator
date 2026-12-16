import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Agent, Provider, TaskResult } from "../src/contracts/index.js";
import {
  AgentDisabledError,
  AgentNotAssignedError,
  EngineBusyError,
  InvalidTaskTransitionError,
  TaskEngine,
  TaskNotFoundError,
  UnknownAgentError,
  UnknownProviderError,
} from "../src/core/index.js";

const T0 = "2026-12-16T10:00:00.000Z";
const T1 = "2026-12-16T10:00:01.000Z";

const agentFixture: Agent = {
  id: "agent-1",
  name: "Agente de prueba",
  providerId: "fake",
  role: "worker",
  tier: "free",
  enabled: true,
};

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T | PromiseLike<T>) => void;
  readonly reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function successResult(
  taskId: string,
  agentId = agentFixture.id,
  output = "resultado",
): TaskResult {
  return {
    taskId,
    agentId,
    status: "succeeded",
    output,
    error: null,
    startedAt: T0,
    finishedAt: T1,
  };
}

function failedResult(
  taskId: string,
  agentId = agentFixture.id,
): TaskResult {
  return {
    taskId,
    agentId,
    status: "failed",
    output: null,
    error: {
      code: "rate_limited",
      message: "Cuota agotada",
      retryable: true,
    },
    startedAt: T0,
    finishedAt: T1,
  };
}

function createEngine(provider: Provider): {
  readonly engine: TaskEngine;
  readonly events: string[];
} {
  let sequence = 0;
  const engine = new TaskEngine({
    clock: () => T0,
    idGenerator: () => `id-${++sequence}`,
  });
  engine.providerRegistry.register(provider);
  engine.agentRegistry.register(agentFixture);
  const events: string[] = [];
  engine.subscribe((event) => {
    events.push(event.type);
  });
  return { engine, events };
}

describe("TaskEngine — ejecución y resultados", () => {
  it("ejecuta una tarea exitosa, conserva el resultado y emite el ciclo de vida", async () => {
    let receivedSignal: AbortSignal | undefined;
    let receivedTaskStatus: string | undefined;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task, agent, options) {
        receivedTaskStatus = task.status;
        receivedSignal = options?.signal;
        assert.equal(agent.id, "agent-1");
        return successResult(task.id, agent.id, "resultado de prueba");
      },
    };
    const { engine, events } = createEngine(provider);

    const task = engine.createTask({ description: "Ejecutar" });
    assert.equal(task.status, "pending");
    const queued = engine.queueTask(task.id, "agent-1");
    assert.equal(queued.status, "queued");
    assert.equal(queued.assignedAgentId, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "resultado de prueba");
    assert.equal(engine.getTask(task.id)?.status, "succeeded");
    assert.equal(engine.getResult(task.id), result);
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.succeeded",
    ]);
    assert.equal(receivedTaskStatus, "running");
    assert.equal(receivedSignal?.aborted, false);
  });

  it("conserva un resultado fallido devuelto por el proveedor", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task, agent) {
        return failedResult(task.id, agent.id);
      },
    };
    const { engine, events } = createEngine(provider);
    const task = engine.createTask({ description: "Fallar controlado" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "failed");
    assert.equal(result.output, null);
    assert.equal(result.error?.code, "rate_limited");
    assert.equal(result.error?.retryable, true);
    assert.equal(engine.getTask(task.id)?.status, "failed");
    assert.deepEqual(engine.getResult(task.id), result);
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.failed",
    ]);
  });

  it("convierte una excepción síncrona en fallo controlado sin filtrar secretos", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      execute(): Promise<TaskResult> {
        throw new Error("secret-token-123456");
      },
    };
    const { engine, events } = createEngine(provider);
    const task = engine.createTask({ description: "Excepción síncrona" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "provider_error");
    assert.equal(result.error?.message.includes("secret-token"), false);
    assert.equal(engine.getTask(task.id)?.status, "failed");
    assert.equal(events.at(-1), "task.failed");
  });

  it("convierte una promesa rechazada en fallo controlado sin filtrar secretos", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(): Promise<TaskResult> {
        throw new Error("api-key-secreta");
      },
    };
    const { engine, events } = createEngine(provider);
    const task = engine.createTask({ description: "Rechazo" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "provider_error");
    assert.equal(result.error?.message.includes("api-key"), false);
    assert.equal(engine.getTask(task.id)?.status, "failed");
    assert.equal(events.filter((type) => type === "task.failed").length, 1);
  });

  it("rechaza resultados inválidos o incompatibles como fallo controlado", async () => {
    const responses: unknown[] = [
      successResult("otra-tarea"),
      {
        ...successResult("placeholder"),
        output: null,
      },
      {
        ...successResult("placeholder"),
        status: "unknown",
      },
      {
        ...successResult("placeholder"),
        startedAt: "no-es-fecha",
      },
    ];
    let call = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task, agent) {
        const response = responses[call++] as Record<string, unknown>;
        return {
          ...response,
          taskId:
            response["taskId"] === "otra-tarea" ? "otra-tarea" : task.id,
          agentId: agent.id,
        } as unknown as TaskResult;
      },
    };
    const { engine } = createEngine(provider);

    for (let index = 0; index < responses.length; index += 1) {
      const task = engine.createTask({ description: `Inválido ${index}` });
      engine.queueTask(task.id, "agent-1");
      const result = await engine.startTask(task.id);
      assert.equal(result.status, "failed");
      assert.equal(result.error?.code, "invalid_result");
      assert.equal(engine.getTask(task.id)?.status, "failed");
    }
  });

  it("protege el resultado almacenado frente a mutaciones externas", async () => {
    const rawResult = successResult("placeholder", "agent-1", "original");
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task, agent) {
        return { ...rawResult, taskId: task.id, agentId: agent.id };
      },
    };
    const { engine } = createEngine(provider);
    const task = engine.createTask({ description: "Inmutabilidad" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    (rawResult as { output: string | null }).output = "mutado";

    assert.equal(result.output, "original");
    assert.equal(Object.isFrozen(result), true);
    assert.equal(Object.isFrozen(result.error), true);
    assert.throws(() => {
      (result as { output: string | null }).output = "otro";
    }, TypeError);
    assert.equal(engine.getResult(task.id)?.output, "original");
  });
});

describe("TaskEngine — concurrencia e impedimento de dobles ejecuciones", () => {
  it("rechaza inicios duplicados y respeta el límite de una ejecución simultánea", async () => {
    const gates = new Map<string, Deferred<TaskResult>>();
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      execute(task) {
        calls += 1;
        const gate = deferred<TaskResult>();
        gates.set(task.id, gate);
        return gate.promise;
      },
    };
    const { engine } = createEngine(provider);
    const first = engine.createTask({ description: "Primera" });
    const second = engine.createTask({ description: "Segunda" });
    engine.queueTask(first.id, "agent-1");
    engine.queueTask(second.id, "agent-1");

    const firstPromise = engine.startTask(first.id);
    assert.equal(engine.getTask(first.id)?.status, "running");
    assert.equal(calls, 1);

    await assert.rejects(
      () => engine.startTask(first.id),
      InvalidTaskTransitionError,
    );
    await assert.rejects(
      () => engine.startTask(second.id),
      (error: unknown) =>
        error instanceof EngineBusyError &&
        error.activeTaskId === first.id,
    );
    assert.equal(engine.getTask(second.id)?.status, "queued");
    assert.equal(calls, 1);

    gates.get(first.id)?.resolve(successResult(first.id));
    assert.equal((await firstPromise).status, "succeeded");

    const secondPromise = engine.startTask(second.id);
    assert.equal(calls, 2);
    gates.get(second.id)?.resolve(successResult(second.id));
    assert.equal((await secondPromise).status, "succeeded");
  });

  it("libera el turno tras un fallo del proveedor", async () => {
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        calls += 1;
        if (calls === 1) {
          throw new Error("fallo temporal");
        }
        return successResult(task.id);
      },
    };
    const { engine } = createEngine(provider);
    const first = engine.createTask({ description: "Falla" });
    const second = engine.createTask({ description: "Siguiente" });
    engine.queueTask(first.id, "agent-1");
    engine.queueTask(second.id, "agent-1");

    const failed = await engine.startTask(first.id);
    assert.equal(failed.status, "failed");
    const succeeded = await engine.startTask(second.id);
    assert.equal(succeeded.status, "succeeded");
    assert.equal(calls, 2);
  });

  it("rechaza referencias inválidas y estados incompatibles", async () => {
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        calls += 1;
        return successResult(task.id);
      },
    };
    const { engine, events } = createEngine(provider);

    const task = engine.createTask({ description: "Validaciones" });
    assert.throws(
      () => engine.queueTask(task.id, "agente-inexistente"),
      UnknownAgentError,
    );
    assert.equal(engine.getTask(task.id)?.status, "pending");

    engine.agentRegistry.register({
      id: "agent-sin-proveedor",
      name: "Huérfano",
      providerId: "proveedor-inexistente",
      role: "worker",
      tier: "free",
      enabled: true,
    });
    assert.throws(
      () => engine.queueTask(task.id, "agent-sin-proveedor"),
      UnknownProviderError,
    );
    assert.equal(engine.getTask(task.id)?.status, "pending");

    engine.agentRegistry.register({
      id: "agent-deshabilitado",
      name: "Deshabilitado",
      providerId: "fake",
      role: "worker",
      tier: "free",
      enabled: false,
    });
    assert.throws(
      () => engine.queueTask(task.id, "agent-deshabilitado"),
      AgentDisabledError,
    );
    assert.equal(engine.getTask(task.id)?.status, "pending");

    await assert.rejects(
      () => engine.startTask(task.id),
      InvalidTaskTransitionError,
    );
    await assert.rejects(
      () => engine.startTask("tarea-inexistente"),
      TaskNotFoundError,
    );
    assert.throws(
      () => engine.queueTask("tarea-inexistente", "agent-1"),
      TaskNotFoundError,
    );

    const unassigned = engine.createTask({ description: "Sin agente" });
    engine.taskRegistry.transition(unassigned.id, "queued");
    await assert.rejects(
      () => engine.startTask(unassigned.id),
      AgentNotAssignedError,
    );
    assert.equal(calls, 0);
    assert.equal(
      events.filter((type) => type === "task.queued").length,
      0,
    );
  });

  it("rechaza encolar una tarea que no está pendiente", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        return successResult(task.id);
      },
    };
    const { engine } = createEngine(provider);
    const task = engine.createTask({ description: "Una sola vez" });
    engine.queueTask(task.id, "agent-1");

    assert.throws(
      () => engine.queueTask(task.id, "agent-1"),
      InvalidTaskTransitionError,
    );
  });
});

describe("TaskEngine — cancelación segura", () => {
  it("cancela antes de iniciar y bloquea cualquier transición posterior", async () => {
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        calls += 1;
        return successResult(task.id);
      },
    };
    const { engine, events } = createEngine(provider);
    const pending = engine.createTask({ description: "Pendiente" });

    const cancelledPending = engine.cancelTask(pending.id);
    assert.equal(cancelledPending.status, "cancelled");
    assert.equal(engine.getResult(pending.id), undefined);
    assert.throws(
      () => engine.cancelTask(pending.id),
      InvalidTaskTransitionError,
    );
    assert.throws(
      () => engine.queueTask(pending.id, "agent-1"),
      InvalidTaskTransitionError,
    );
    await assert.rejects(
      () => engine.startTask(pending.id),
      InvalidTaskTransitionError,
    );

    const queued = engine.createTask({ description: "En cola" });
    engine.queueTask(queued.id, "agent-1");
    engine.cancelTask(queued.id);
    await assert.rejects(
      () => engine.startTask(queued.id),
      InvalidTaskTransitionError,
    );
    assert.equal(calls, 0);
    assert.deepEqual(events, [
      "task.created",
      "task.cancelled",
      "task.created",
      "task.queued",
      "task.cancelled",
    ]);
    assert.equal(
      events.filter((type) => type === "task.cancelled").length,
      2,
    );
  });

  it("cancela durante la ejecución, aborta la señal e ignora una respuesta exitosa tardía", async () => {
    const gate = deferred<TaskResult>();
    let receivedSignal: AbortSignal | undefined;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      execute(task, _agent, options) {
        receivedSignal = options?.signal;
        return gate.promise.then((result) => ({
          ...result,
          taskId: task.id,
        }));
      },
    };
    const { engine, events } = createEngine(provider);
    const task = engine.createTask({ description: "Cancelable" });
    engine.queueTask(task.id, "agent-1");

    const execution = engine.startTask(task.id);
    const cancelled = engine.cancelTask(task.id);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(receivedSignal?.aborted, true);
    assert.equal(engine.getTask(task.id)?.status, "cancelled");
    assert.throws(
      () => engine.cancelTask(task.id),
      InvalidTaskTransitionError,
    );

    gate.resolve(successResult(task.id, "agent-1", "demasiado tarde"));
    const result = await execution;
    assert.equal(result.status, "cancelled");
    assert.equal(result.output, null);
    assert.equal(result.error, null);
    assert.equal(engine.getTask(task.id)?.status, "cancelled");
    assert.equal(engine.getResult(task.id)?.status, "cancelled");
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.cancelled",
    ]);
    assert.equal(
      events.filter(
        (type) => type === "task.succeeded" || type === "task.failed",
      ).length,
      0,
    );
  });

  it("ignora un error tardío después de cancelar", async () => {
    const gate = deferred<TaskResult>();
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      execute() {
        return gate.promise;
      },
    };
    const { engine, events } = createEngine(provider);
    const task = engine.createTask({ description: "Error tardío" });
    engine.queueTask(task.id, "agent-1");

    const execution = engine.startTask(task.id);
    engine.cancelTask(task.id);
    gate.reject(new Error("fallo posterior con secreto"));

    const result = await execution;
    assert.equal(result.status, "cancelled");
    assert.equal(engine.getTask(task.id)?.status, "cancelled");
    assert.equal(events.includes("task.failed"), false);
    assert.equal(events.filter((type) => type === "task.cancelled").length, 1);
  });

  it("acepta un resultado cancelado devuelto por el proveedor", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task, agent) {
        return {
          taskId: task.id,
          agentId: agent.id,
          status: "cancelled",
          output: null,
          error: null,
          startedAt: T0,
          finishedAt: T1,
        };
      },
    };
    const { engine, events } = createEngine(provider);
    const task = engine.createTask({ description: "Cancelada por proveedor" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "cancelled");
    assert.equal(engine.getTask(task.id)?.status, "cancelled");
    assert.equal(engine.getResult(task.id)?.status, "cancelled");
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.cancelled",
    ]);
  });

  it("soporta cancelación reentrante durante task.started sin invocar al proveedor", async () => {
    let calls = 0;
    let cancelled = false;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(task) {
        calls += 1;
        return successResult(task.id);
      },
    };
    const { engine, events } = createEngine(provider);
    engine.subscribe((event) => {
      if (
        event.type === "task.started" &&
        event.taskId !== undefined &&
        !cancelled
      ) {
        cancelled = true;
        engine.cancelTask(event.taskId);
      }
    });
    const task = engine.createTask({ description: "Cancelar al arrancar" });
    engine.queueTask(task.id, "agent-1");

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "cancelled");
    assert.equal(calls, 0);
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.cancelled",
    ]);

    const next = engine.createTask({ description: "Siguiente" });
    engine.queueTask(next.id, "agent-1");
    assert.equal((await engine.startTask(next.id)).status, "succeeded");
    assert.equal(calls, 1);
  });

  it("mantiene ocupado el turno si el proveedor ignora la señal de aborto", async () => {
    const gates = new Map<string, Deferred<TaskResult>>();
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      execute(task) {
        calls += 1;
        const gate = deferred<TaskResult>();
        gates.set(task.id, gate);
        return gate.promise;
      },
    };
    const { engine } = createEngine(provider);
    const first = engine.createTask({ description: "Ignora aborto" });
    const second = engine.createTask({ description: "Siguiente" });
    engine.queueTask(first.id, "agent-1");
    engine.queueTask(second.id, "agent-1");

    const firstExecution = engine.startTask(first.id);
    engine.cancelTask(first.id);
    assert.equal(engine.getTask(first.id)?.status, "cancelled");

    await assert.rejects(
      () => engine.startTask(second.id),
      EngineBusyError,
    );
    assert.equal(engine.getTask(second.id)?.status, "queued");
    assert.equal(calls, 1);

    gates.get(first.id)?.resolve(successResult(first.id));
    const cancelledResult = await firstExecution;
    assert.equal(cancelledResult.status, "cancelled");

    const secondExecution = engine.startTask(second.id);
    assert.equal(calls, 2);
    gates.get(second.id)?.resolve(successResult(second.id));
    assert.equal((await secondExecution).status, "succeeded");
  });
});
