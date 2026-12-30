import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type {
  Agent,
  Provider,
  MockProviderResponse,
  Task,
} from "../src/index.js";
import { EngineBusyError, MockProvider } from "../src/index.js";
import { HostTaskEngine } from "./support/test-engine.js";

const T0 = "2026-12-16T10:00:00.000Z";

const agentFixture: Agent = {
  id: "agent-mock",
  name: "Agente mock",
  providerId: "mock",
  role: "worker",
  tier: "free",
  enabled: true,
};

const taskFixture: Task = {
  id: "task-1",
  description: "Tarea de prueba",
  status: "running",
  priority: "normal",
  createdAt: T0,
  assignedAgentId: agentFixture.id,
};

function sequentialClock(start = T0, stepMs = 1000): () => string {
  const base = Date.parse(start);
  let tick = 0;
  return () => new Date(base + stepMs * tick++).toISOString();
}

function setupEngine(provider: Provider): {
  readonly engine: HostTaskEngine;
  readonly events: string[];
} {
  let sequence = 0;
  const engine = new HostTaskEngine({
    clock: () => T0,
    idGenerator: () => `id-${++sequence}`,
  });
  engine.registerProvider(provider);
  engine.registerAgent(agentFixture);
  const events: string[] = [];
  engine.subscribe((event) => {
    events.push(event.type);
  });
  return { engine, events };
}

describe("MockProvider — configuración y respuestas", () => {
  it("expone valores por defecto y genera un éxito determinista", async () => {
    const provider = new MockProvider({ clock: () => T0 });
    assert.equal(provider.id, "mock");
    assert.equal(provider.name, "Mock Provider");

    const result = await provider.execute(taskFixture, agentFixture);

    assert.equal(result.taskId, taskFixture.id);
    assert.equal(result.agentId, agentFixture.id);
    assert.equal(result.status, "succeeded");
    assert.equal(result.output, `mock:${taskFixture.id}:${agentFixture.id}`);
    assert.equal(result.error, null);
    assert.equal(result.startedAt, T0);
    assert.equal(result.finishedAt, T0);
    assert.equal(result.usage, undefined);
    assert.equal(Object.isFrozen(result), true);
    assert.equal(provider.invocations.length, 1);
    assert.deepEqual(provider.invocations[0], {
      sequence: 1,
      taskId: taskFixture.id,
      agentId: agentFixture.id,
      startedAt: T0,
      finishedAt: T0,
      outcome: "succeeded",
      aborted: false,
    });
  });

  it("consume respuestas configuradas en orden y registra cada resultado", async () => {
    const provider = new MockProvider({
      id: "mock-secuencia",
      name: "Proveedor de secuencia",
      clock: sequentialClock(),
      responses: [
        {
          kind: "success",
          output: "respuesta configurada",
          usage: { inputTokens: 3, outputTokens: 5 },
        },
        {
          kind: "failure",
          code: "rate_limited",
          message: "Cuota simulada",
          retryable: true,
        },
        { kind: "exception", message: "excepción simulada" },
      ],
    });

    const success = await provider.execute(taskFixture, agentFixture);
    assert.equal(success.status, "succeeded");
    assert.equal(success.output, "respuesta configurada");
    assert.deepEqual(success.usage, { inputTokens: 3, outputTokens: 5 });

    const failure = await provider.execute(taskFixture, agentFixture);
    assert.equal(failure.status, "failed");
    assert.equal(failure.output, null);
    assert.deepEqual(failure.error, {
      code: "rate_limited",
      message: "Cuota simulada",
      retryable: true,
    });
    assert.equal(Object.isFrozen(failure.error), true);

    assert.throws(
      () => provider.execute(taskFixture, agentFixture),
      /excepción simulada/,
    );

    const log = provider.invocations;
    assert.deepEqual(
      log.map((entry) => entry.sequence),
      [1, 2, 3],
    );
    assert.deepEqual(
      log.map((entry) => entry.outcome),
      ["succeeded", "failed", "exception"],
    );
    for (const entry of log) {
      assert.equal(entry.taskId, taskFixture.id);
      assert.equal(entry.agentId, agentFixture.id);
      assert.notEqual(entry.finishedAt, null);
      assert.equal(Object.isFrozen(entry), true);
    }
    assert.equal(Object.isFrozen(log), true);
    assert.throws(() => {
      (log as unknown[]).push(log[0]);
    }, TypeError);
  });

  it("usa defaultResponse cuando se agota la secuencia", async () => {
    const provider = new MockProvider({
      clock: () => T0,
      responses: [{ kind: "failure", code: "fallo_primero" }],
      defaultResponse: { kind: "success", output: "por defecto" },
    });

    const first = await provider.execute(taskFixture, agentFixture);
    const second = await provider.execute(taskFixture, agentFixture);

    assert.equal(first.status, "failed");
    assert.equal(first.error?.code, "fallo_primero");
    assert.equal(second.status, "succeeded");
    assert.equal(second.output, "por defecto");
    assert.equal(provider.invocations[1]?.sequence, 2);
  });

  it("rechaza configuración inválida con errores de tipo claros", () => {
    assert.throws(() => new MockProvider({ id: "   " }), TypeError);
    assert.throws(
      () =>
        new MockProvider({
          responses: [{ kind: "success", delayMs: -1 }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new MockProvider({
          responses: [{ kind: "success", delayMs: Number.NaN }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new MockProvider({
          responses: [
            {
              kind: "success",
              usage: { inputTokens: -1, outputTokens: 0 },
            },
          ],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new MockProvider({
          responses: [{ kind: "failure", code: "  " }],
        }),
      TypeError,
    );
    assert.throws(
      () =>
        new MockProvider({
          responses: [
            { kind: "desconocido" } as unknown as MockProviderResponse,
          ],
        }),
      TypeError,
    );
  });

  it("respeta delayMs antes de resolver y rechaza excepciones retardadas", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        { kind: "success", output: "con retraso", delayMs: 15 },
        { kind: "exception", message: "fallo retardado", delayMs: 5 },
      ],
    });

    let settled = false;
    const pending = provider
      .execute(taskFixture, agentFixture)
      .then((result) => {
        settled = true;
        return result;
      });

    assert.equal(provider.invocations[0]?.outcome, "pending");
    assert.equal(provider.invocations[0]?.finishedAt, null);
    await Promise.resolve();
    assert.equal(settled, false);

    const result = await pending;
    assert.equal(settled, true);
    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "con retraso");
    assert.equal(provider.invocations[0]?.outcome, "succeeded");

    await assert.rejects(
      () => provider.execute(taskFixture, agentFixture),
      /fallo retardado/,
    );
    assert.equal(provider.invocations[1]?.outcome, "exception");
  });

  it("cancela cooperativamente con señal previa o durante el retraso", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        { kind: "success", output: "nunca", delayMs: 20 },
        { kind: "success", output: "tampoco", delayMs: 20 },
      ],
    });

    const preAborted = new AbortController();
    preAborted.abort();
    const first = await provider.execute(taskFixture, agentFixture, {
      signal: preAborted.signal,
    });
    assert.equal(first.status, "cancelled");
    assert.equal(first.output, null);
    assert.equal(first.error, null);

    const controller = new AbortController();
    const pending = provider.execute(taskFixture, agentFixture, {
      signal: controller.signal,
    });
    controller.abort();
    const second = await pending;
    assert.equal(second.status, "cancelled");
    assert.equal(second.output, null);
    assert.equal(second.error, null);

    const log = provider.invocations;
    assert.deepEqual(
      log.map((entry) => entry.outcome),
      ["cancelled", "cancelled"],
    );
    assert.deepEqual(
      log.map((entry) => entry.aborted),
      [true, true],
    );
  });

  it("puede ignorar la cancelación y devolver una respuesta tardía", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        {
          kind: "success",
          output: "respuesta tardía",
          delayMs: 15,
          respectAbort: false,
        },
      ],
    });
    const controller = new AbortController();
    const pending = provider.execute(taskFixture, agentFixture, {
      signal: controller.signal,
    });
    controller.abort();

    const result = await pending;
    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "respuesta tardía");
    assert.equal(provider.invocations[0]?.outcome, "succeeded");
    assert.equal(provider.invocations[0]?.aborted, true);
  });

  it("asigna respuestas y secuencia de forma determinista en llamadas concurrentes", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        { kind: "success", output: "primera", delayMs: 15 },
        { kind: "success", output: "segunda", delayMs: 1 },
      ],
    });

    const first = provider.execute(taskFixture, agentFixture);
    const second = provider.execute(taskFixture, agentFixture);
    const [firstResult, secondResult] = await Promise.all([first, second]);

    assert.equal(firstResult.output, "primera");
    assert.equal(secondResult.output, "segunda");
    assert.deepEqual(
      provider.invocations.map((entry) => entry.sequence),
      [1, 2],
    );
    assert.deepEqual(
      provider.invocations.map((entry) => entry.outcome),
      ["succeeded", "succeeded"],
    );
  });
});

describe("MockProvider — integración con TaskEngine", () => {
  it("integra un éxito configurable con eventos y resultado normalizado", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      defaultResponse: {
        kind: "success",
        output: "integración correcta",
        usage: { inputTokens: 4, outputTokens: 7 },
      },
    });
    const { engine, events } = setupEngine(provider);
    const task = engine.createTask({ description: "Integración" });
    engine.queueTask(task.id, agentFixture.id);

    const result = await engine.startTask(task.id);

    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "integración correcta");
    assert.deepEqual(result.usage, { inputTokens: 4, outputTokens: 7 });
    assert.equal(engine.getTask(task.id)?.status, "succeeded");
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.succeeded",
    ]);
    assert.equal(provider.invocations.length, 1);
    assert.equal(provider.invocations[0]?.taskId, task.id);
    assert.equal(provider.invocations[0]?.outcome, "succeeded");
  });

  it("integra fallos controlados y conserva el error estructurado", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      defaultResponse: {
        kind: "failure",
        code: "rate_limited",
        message: "Cuota simulada",
        retryable: true,
      },
    });
    const { engine, events } = setupEngine(provider);
    const task = engine.createTask({ description: "Fallo" });
    engine.queueTask(task.id, agentFixture.id);

    const result = await engine.startTask(task.id);

    assert.equal(result.status, "failed");
    assert.equal(result.output, null);
    assert.deepEqual(result.error, {
      code: "rate_limited",
      message: "Cuota simulada",
      retryable: true,
    });
    assert.equal(engine.getTask(task.id)?.status, "failed");
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.failed",
    ]);
    assert.equal(provider.invocations[0]?.outcome, "failed");
  });

  it("convierte excepciones simuladas en fallo del motor sin filtrar secretos", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        {
          kind: "exception",
          message: "secret-token-123456",
          delayMs: 5,
        },
        { kind: "success", output: "después del fallo" },
      ],
    });
    const { engine, events } = setupEngine(provider);

    const first = engine.createTask({ description: "Excepción" });
    engine.queueTask(first.id, agentFixture.id);
    const failed = await engine.startTask(first.id);

    assert.equal(failed.status, "failed");
    assert.equal(failed.error?.code, "provider_error");
    assert.equal(failed.error?.message.includes("secret-token"), false);
    assert.equal(engine.getTask(first.id)?.status, "failed");

    const second = engine.createTask({ description: "Siguiente" });
    engine.queueTask(second.id, agentFixture.id);
    const succeeded = await engine.startTask(second.id);

    assert.equal(succeeded.status, "succeeded");
    assert.equal(succeeded.output, "después del fallo");
    assert.deepEqual(provider.invocations.map((entry) => entry.outcome), [
      "exception",
      "succeeded",
    ]);
    assert.equal(events.filter((type) => type === "task.failed").length, 1);
  });

  it("cancela cooperativamente durante el retraso y libera el turno", async () => {
    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        { kind: "success", output: "nunca", delayMs: 25 },
        { kind: "success", output: "después" },
      ],
    });
    const { engine, events } = setupEngine(provider);
    const first = engine.createTask({ description: "Cancelable" });
    engine.queueTask(first.id, agentFixture.id);

    const execution = engine.startTask(first.id);
    engine.cancelTask(first.id);
    const result = await execution;

    assert.equal(result.status, "cancelled");
    assert.equal(result.output, null);
    assert.equal(result.error, null);
    assert.equal(engine.getTask(first.id)?.status, "cancelled");
    assert.deepEqual(events, [
      "task.created",
      "task.queued",
      "task.started",
      "task.cancelled",
    ]);
    assert.equal(provider.invocations[0]?.outcome, "cancelled");
    assert.equal(provider.invocations[0]?.aborted, true);

    const second = engine.createTask({ description: "Siguiente" });
    engine.queueTask(second.id, agentFixture.id);
    const next = await engine.startTask(second.id);
    assert.equal(next.status, "succeeded");
    assert.equal(next.output, "después");
  });

  it("mantiene el turno ocupado ante una respuesta tardía que ignora el aborto", async () => {
    const waitForCondition = async (
      predicate: () => boolean,
      timeoutMs = 2_000,
    ): Promise<void> => {
      const deadline = Date.now() + timeoutMs;
      while (!predicate()) {
        if (Date.now() >= deadline) {
          throw new Error("Timed out waiting for execution state transition.");
        }
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 5);
        });
      }
    };

    const provider = new MockProvider({
      clock: sequentialClock(),
      responses: [
        {
          kind: "success",
          output: "demasiado tarde",
          delayMs: 40,
          respectAbort: false,
        },
        { kind: "success", output: "siguiente" },
      ],
    });
    const { engine, events } = setupEngine(provider);
    const first = engine.createTask({ description: "Ignora aborto" });
    const second = engine.createTask({ description: "Siguiente" });
    engine.queueTask(first.id, agentFixture.id);
    engine.queueTask(second.id, agentFixture.id);

    const firstExecution = engine.startTask(first.id);
    engine.cancelTask(first.id);
    assert.equal(engine.getTask(first.id)?.status, "cancelled");

    // Logical cancellation resolves startTask promptly while the non-cooperative provider keeps draining.
    const cancelledResult = await firstExecution;
    assert.equal(cancelledResult.status, "cancelled");
    assert.equal(cancelledResult.output, null);
    assert.equal(cancelledResult.error, null);
    assert.equal(engine.getResult(first.id)?.status, "cancelled");

    const drainingState = engine.getExecutionState();
    assert.equal(drainingState.phase, "draining");
    assert.equal(drainingState.busy, true);
    assert.equal(drainingState.providerSettled, false);
    assert.equal(provider.invocations[0]?.outcome, "pending");

    await assert.rejects(
      () => engine.startTask(second.id),
      EngineBusyError,
    );
    assert.equal(engine.getTask(second.id)?.status, "queued");

    // Wait for physical settlement of the late provider based on engine state.
    await waitForCondition(() => engine.getExecutionState().phase === "idle");

    const idleState = engine.getExecutionState();
    assert.equal(idleState.phase, "idle");
    assert.equal(idleState.busy, false);
    assert.equal(provider.invocations[0]?.outcome, "succeeded");
    assert.equal(provider.invocations[0]?.aborted, true);

    // Late provider completion must not overwrite the cancelled task or emit another terminal event.
    assert.equal(engine.getTask(first.id)?.status, "cancelled");
    assert.equal(engine.getResult(first.id)?.status, "cancelled");
    assert.equal(engine.getResult(first.id)?.output, null);
    assert.equal(engine.getResult(first.id)?.error, null);
    assert.deepEqual(events, [
      "task.created",
      "task.created",
      "task.queued",
      "task.queued",
      "task.started",
      "task.cancelled",
    ]);

    const next = await engine.startTask(second.id);
    assert.equal(next.status, "succeeded");
    assert.equal(next.output, "siguiente");
    assert.equal(provider.invocations[1]?.outcome, "succeeded");
  });
});
