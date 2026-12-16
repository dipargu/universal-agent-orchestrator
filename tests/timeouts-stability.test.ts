import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type {
  Agent,
  Policy,
  Provider,
  Subject,
  TaskResult,
} from "../src/contracts/index.js";
import { MockProvider } from "../src/adapters/index.js";
import {
  EngineBusyError,
  InvalidExecutionRecoveryError,
  InvalidTaskTransitionError,
  MAX_ERROR_MESSAGE_LENGTH_LIMIT,
  MAX_EXECUTION_TIMEOUT_MS,
  MAX_OUTPUT_LENGTH_LIMIT,
  PermissionDeniedError,
  PermissionEngine,
  REDACTED_PLACEHOLDER,
  TRUNCATED_SUFFIX,
  TaskEngine,
  isIsoUtcTimestamp,
  redactSecrets,
  sanitizeErrorCode,
  sanitizeErrorMessage,
  sanitizeOutput,
  type TaskLifecycleEvent,
} from "../src/core/index.js";
import { HOST_SUBJECT, OTHER_AGENT_SUBJECT } from "./support/permissions.js";
import { HostTaskEngine } from "./support/test-engine.js";

const T0 = "2026-12-16T10:00:00.000Z";
const T1 = "2026-12-16T10:00:01.000Z";
const T_BEFORE = "2026-12-16T09:59:59.000Z";

const BASE_AGENT: Agent = {
  id: "agent-1",
  name: "Agente estable",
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

function validSuccess(
  taskId: string,
  output = "ok",
  agentId = BASE_AGENT.id,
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

describe("Fase 0.4-B3 — timeout configurable, diferenciación y limpieza de temporizadores", () => {
  it("valida executionTimeoutMs en TaskEngineOptions y timeoutMs en StartTaskOptions", async () => {
    const permissions = new PermissionEngine({
      policies: [
        {
          id: "host-all",
          effect: "allow",
          subjects: [HOST_SUBJECT.id],
          actions: ["*"],
          resources: ["*"],
        },
      ],
      clock: () => T0,
    });

    const badTimeouts: unknown[] = [
      0,
      -5,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      MAX_EXECUTION_TIMEOUT_MS + 1,
      "100",
      null,
    ];
    for (const bad of badTimeouts) {
      assert.throws(
        () =>
          new TaskEngine({
            permissions,
            executionTimeoutMs: bad as number,
          }),
        TypeError,
      );
    }

    const engine = new HostTaskEngine({ clock: () => T0 });
    engine.registerProvider(new MockProvider({ id: "fake", clock: () => T0 }));
    engine.registerAgent(BASE_AGENT);
    const task = engine.createTask({ description: "Validar opciones start" });
    engine.queueTask(task.id, BASE_AGENT.id);

    for (const bad of badTimeouts) {
      await assert.rejects(
        () => engine.startTask(task.id, { timeoutMs: bad as number }),
        TypeError,
      );
    }
    await assert.rejects(
      () => engine.startTask(task.id, null as never),
      TypeError,
    );
    await assert.rejects(
      () => engine.startTask(task.id, { timeoutMs: 10, extra: 1 } as never),
      TypeError,
    );
  });

  it("diferencia timeout, cancelación y fallo del proveedor con una única transición y evento terminal", async () => {
    const provider = new MockProvider({
      id: "fake",
      clock: () => T0,
      responses: [
        // 1. Timeout cooperativo
        { kind: "success", output: "lento", delayMs: 200, respectAbort: true },
        // 2. Cancelación cooperativa antes del timeout
        { kind: "success", output: "cancelable", delayMs: 200, respectAbort: true },
        // 3. Fallo controlado del proveedor
        { kind: "failure", code: "rate_limited", message: "Cuota", retryable: true },
        // 4. Excepción del proveedor
        { kind: "exception", message: "boom interno" },
      ],
    });
    const engine = new HostTaskEngine({
      clock: () => T0,
      executionTimeoutMs: 25,
    });
    engine.registerProvider(provider);
    engine.registerAgent(BASE_AGENT);

    const events: TaskLifecycleEvent[] = [];
    engine.subscribe((event) => {
      events.push(event);
    });

    // 1. Timeout
    const tTimeout = engine.createTask({ id: "t-timeout", description: "Timeout" });
    engine.queueTask(tTimeout.id, BASE_AGENT.id);
    const rTimeout = await engine.startTask(tTimeout.id);
    assert.equal(rTimeout.status, "failed");
    assert.equal(rTimeout.error?.code, "execution_timeout");
    assert.equal(rTimeout.error?.retryable, true);
    assert.equal(engine.getTask(tTimeout.id)?.status, "failed");
    assert.throws(
      () => engine.cancelTask(tTimeout.id),
      InvalidTaskTransitionError,
    );
    const timeoutTerminal = events.filter(
      (e) =>
        e.taskId === tTimeout.id &&
        (e.type === "task.succeeded" ||
          e.type === "task.failed" ||
          e.type === "task.cancelled"),
    );
    assert.equal(timeoutTerminal.length, 1);
    assert.equal(timeoutTerminal[0]?.type, "task.failed");
    assert.equal(timeoutTerminal[0]?.payload.reason, "timeout");
    assert.equal(timeoutTerminal[0]?.payload.errorCode, "execution_timeout");
    assert.equal(provider.invocations[0]?.aborted, true);
    assert.equal(engine.getExecutionState().phase, "idle");

    // 2. Cancelación antes de expirar el timeout (sobrescrito a 150ms)
    const tCancel = engine.createTask({ id: "t-cancel", description: "Cancelar" });
    engine.queueTask(tCancel.id, BASE_AGENT.id);
    const cancelPromise = engine.startTask(tCancel.id, { timeoutMs: 150 });
    engine.cancelTask(tCancel.id);
    const rCancel = await cancelPromise;
    assert.equal(rCancel.status, "cancelled");
    assert.equal(rCancel.error, null);
    const cancelTerminal = events.filter(
      (e) =>
        e.taskId === tCancel.id &&
        (e.type === "task.succeeded" ||
          e.type === "task.failed" ||
          e.type === "task.cancelled"),
    );
    assert.equal(cancelTerminal.length, 1);
    assert.equal(cancelTerminal[0]?.type, "task.cancelled");
    assert.equal(cancelTerminal[0]?.payload.reason, "cancelled");

    // 3. Fallo controlado del proveedor
    const tFail = engine.createTask({ id: "t-fail", description: "Fallo controlado" });
    engine.queueTask(tFail.id, BASE_AGENT.id);
    const rFail = await engine.startTask(tFail.id);
    assert.equal(rFail.status, "failed");
    assert.equal(rFail.error?.code, "rate_limited");
    const failTerminal = events.find(
      (e) => e.taskId === tFail.id && e.type === "task.failed",
    );
    assert.equal(failTerminal?.payload.reason, "provider_failure");
    assert.equal(failTerminal?.payload.errorCode, "rate_limited");

    // 4. Excepción del proveedor
    const tErr = engine.createTask({ id: "t-err", description: "Excepción" });
    engine.queueTask(tErr.id, BASE_AGENT.id);
    const rErr = await engine.startTask(tErr.id);
    assert.equal(rErr.status, "failed");
    assert.equal(rErr.error?.code, "provider_error");
    const errTerminal = events.find(
      (e) => e.taskId === tErr.id && e.type === "task.failed",
    );
    assert.equal(errTerminal?.payload.reason, "provider_error");
    assert.equal(errTerminal?.payload.errorCode, "provider_error");
  });
});

describe("Fase 0.4-B3 — capacidad en draining, resultados tardíos y recuperación segura", () => {
  it("mantiene capacidad ocupada en draining si el proveedor ignora AbortSignal, ignora resultado tardío y libera al detenerse", async () => {
    const gate = deferred<TaskResult>();
    let calls = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor no cooperativo",
      execute(task) {
        calls += 1;
        if (calls === 1) {
          return gate.promise;
        }
        return Promise.resolve(validSuccess(task.id, "segunda-ok"));
      },
    };

    const engine = new HostTaskEngine({
      clock: () => T0,
      executionTimeoutMs: 15,
    });
    engine.registerProvider(provider);
    engine.registerAgent(BASE_AGENT);

    const events: TaskLifecycleEvent[] = [];
    engine.subscribe((event) => {
      events.push(event);
    });

    const first = engine.createTask({ id: "t-late", description: "Ignora abort" });
    const second = engine.createTask({ id: "t-next", description: "Siguiente" });
    engine.queueTask(first.id, BASE_AGENT.id);
    engine.queueTask(second.id, BASE_AGENT.id);

    const timedOut = await engine.startTask(first.id);
    assert.equal(timedOut.status, "failed");
    assert.equal(timedOut.error?.code, "execution_timeout");

    // Finalización lógica alcanzada, pero detención efectiva pendiente -> draining.
    const drainingState = engine.getExecutionState();
    assert.equal(drainingState.phase, "draining");
    assert.equal(drainingState.busy, true);
    assert.equal(drainingState.taskId, first.id);
    assert.equal(drainingState.logicallyFinished, true);
    assert.equal(drainingState.logicalTermination, "timeout");
    assert.equal(drainingState.providerSettled, false);
    assert.equal(drainingState.orphanedExecutions, 0);
    assert.equal(Object.isFrozen(drainingState), true);

    // No se libera capacidad prematuramente.
    await assert.rejects(() => engine.startTask(second.id), EngineBusyError);
    assert.equal(engine.getTask(second.id)?.status, "queued");
    assert.equal(calls, 1);

    // El proveedor responde tarde -> se ignora el resultado y ahora sí se libera la capacidad.
    gate.resolve(validSuccess(first.id, "tardio-ignorado"));
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 10);
    });

    assert.equal(engine.getTask(first.id)?.status, "failed");
    assert.equal(engine.getResult(first.id)?.error?.code, "execution_timeout");
    assert.equal(
      events.filter((e) => e.taskId === first.id && e.type === "task.succeeded")
        .length,
      0,
    );
    assert.equal(
      events.filter((e) => e.taskId === first.id && e.type === "task.failed")
        .length,
      1,
    );

    const idleState = engine.getExecutionState();
    assert.equal(idleState.phase, "idle");
    assert.equal(idleState.busy, false);
    assert.equal(idleState.providerSettled, true);

    // Ahora la siguiente tarea ejecuta normalmente.
    const nextResult = await engine.startTask(second.id);
    assert.equal(nextResult.status, "succeeded");
    assert.equal(nextResult.output, "segunda-ok");
  });

  it("ignora un rechazo tardío tras timeout y completa limpiamente aunque clock falle al vencer el timeout", async () => {
    const gate = deferred<TaskResult>();
    let failClock = false;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor rechazo tardío",
      execute() {
        return gate.promise;
      },
    };

    const engine = new HostTaskEngine({
      clock: () => {
        if (failClock) {
          throw new Error("clock broke on timeout");
        }
        return T0;
      },
      executionTimeoutMs: 15,
    });
    engine.registerProvider(provider);
    engine.registerAgent(BASE_AGENT);

    const events: TaskLifecycleEvent[] = [];
    engine.subscribe((event) => {
      events.push(event);
    });

    const task = engine.createTask({ id: "t-late-rej", description: "Rechazo tardío" });
    engine.queueTask(task.id, BASE_AGENT.id);

    const execution = engine.startTask(task.id);
    failClock = true;
    const result = await execution;
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "execution_timeout");
    assert.equal(engine.getTask(task.id)?.status, "failed");
    assert.equal(engine.getExecutionState().phase, "draining");

    gate.reject(new Error("late provider rejection with sk-1234567890abcdef1234567890"));
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 10);
    });

    assert.equal(engine.getExecutionState().phase, "idle");
    assert.equal(engine.getResult(task.id)?.error?.code, "execution_timeout");
    assert.equal(
      events.filter((e) => e.taskId === task.id && e.type === "task.failed")
        .length,
      1,
    );
  });

  it("exige autorización para getExecutionState y recoverExecutionSlot, impide recuperar tareas en curso y recupera de forma segura un proveedor colgado", async () => {
    const hungGate = deferred<TaskResult>();
    const activeGate = deferred<TaskResult>();
    let call = 0;
    const provider: Provider = {
      id: "fake",
      name: "Proveedor colgado",
      execute(task) {
        call += 1;
        if (call === 1) {
          return activeGate.promise;
        }
        if (call === 2) {
          return hungGate.promise;
        }
        return Promise.resolve(validSuccess(task.id, "recuperado-ok"));
      },
    };

    const operator: Subject = { id: "operator:ops", kind: "operator" };
    const policies: readonly Policy[] = [
      {
        id: "host-all",
        effect: "allow",
        subjects: [HOST_SUBJECT.id],
        actions: ["*"],
        resources: ["*"],
      },
      {
        id: "ops-read-recover",
        effect: "allow",
        subjects: [operator.id],
        actions: ["system.read", "system.recover", "audit.read"],
        resources: ["system:execution", "audit:permissions"],
      },
    ];
    const engine = new TaskEngine({
      permissions: new PermissionEngine({ policies, clock: () => T0 }),
      clock: () => T0,
      executionTimeoutMs: 15,
    });
    engine.registerProvider(HOST_SUBJECT, provider);
    engine.registerAgent(HOST_SUBJECT, BASE_AGENT);

    // Deny-by-default en getExecutionState y recoverExecutionSlot.
    assert.throws(
      () => engine.getExecutionState(OTHER_AGENT_SUBJECT),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.recoverExecutionSlot(OTHER_AGENT_SUBJECT),
      PermissionDeniedError,
    );

    // Recuperar en idle es un no-op seguro.
    const noopRecovery = engine.recoverExecutionSlot(operator);
    assert.deepEqual(noopRecovery, {
      recovered: false,
      previousPhase: "idle",
      orphanedExecutions: 0,
    });

    // No se permite recuperar mientras una tarea está activamente en running.
    const tActive = engine.createTask(HOST_SUBJECT, {
      id: "t-active",
      description: "Activa",
    });
    engine.queueTask(HOST_SUBJECT, tActive.id, BASE_AGENT.id);
    const activeExec = engine.startTask(HOST_SUBJECT, tActive.id, {
      timeoutMs: 5_000,
    });
    assert.equal(engine.getExecutionState(operator).phase, "running");
    assert.throws(
      () => engine.recoverExecutionSlot(operator),
      InvalidExecutionRecoveryError,
    );
    activeGate.resolve(validSuccess(tActive.id, "activa-ok"));
    assert.equal((await activeExec).status, "succeeded");

    // Proveedor colgado tras timeout -> draining -> recuperación autorizada.
    const tHung = engine.createTask(HOST_SUBJECT, {
      id: "t-hung",
      description: "Colgada",
    });
    engine.queueTask(HOST_SUBJECT, tHung.id, BASE_AGENT.id);
    const hungTimeout = await engine.startTask(HOST_SUBJECT, tHung.id);
    assert.equal(hungTimeout.error?.code, "execution_timeout");
    assert.equal(engine.getExecutionState(operator).phase, "draining");

    const recovered = engine.recoverExecutionSlot(operator);
    assert.deepEqual(recovered, {
      recovered: true,
      previousPhase: "draining",
      abandonedTaskId: tHung.id,
      logicalTermination: "timeout",
      orphanedExecutions: 1,
    });
    assert.equal(Object.isFrozen(recovered), true);

    // El motor vuelve a idle con 1 ejecución huérfana rastreada y acepta nuevas tareas.
    assert.equal(engine.getExecutionState(operator).phase, "idle");
    assert.equal(engine.getExecutionState(operator).orphanedExecutions, 1);

    const tNext = engine.createTask(HOST_SUBJECT, {
      id: "t-after-recovery",
      description: "Tras recuperación",
    });
    engine.queueTask(HOST_SUBJECT, tNext.id, BASE_AGENT.id);
    const nextResult = await engine.startTask(HOST_SUBJECT, tNext.id);
    assert.equal(nextResult.status, "succeeded");
    assert.equal(nextResult.output, "recuperado-ok");

    // Si la promesa huérfana se resuelve más tarde, se ignora y se limpia del contador.
    hungGate.resolve(validSuccess(tHung.id, "huérfano-tardío"));
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 10);
    });
    assert.equal(engine.getExecutionState(operator).orphanedExecutions, 0);
    assert.equal(
      engine.getResult(HOST_SUBJECT, tHung.id)?.error?.code,
      "execution_timeout",
    );

    // Auditoría registró tanto los deny como el allow de system.recover con sujetos opacos distintos.
    const audit = engine.auditLog.list(operator);
    const deniedRecover = audit.find(
      (entry) =>
        entry.subjectKind === "agent" &&
        entry.action === "system.recover" &&
        entry.effect === "deny",
    );
    const allowedRecover = audit.find(
      (entry) =>
        entry.subjectKind === "operator" &&
        entry.action === "system.recover" &&
        entry.effect === "allow",
    );
    assert.ok(deniedRecover !== undefined);
    assert.ok(allowedRecover !== undefined);
    assert.notEqual(deniedRecover.subjectId, allowedRecover.subjectId);
  });

  it("permite recuperar una tarea cancelada cuyo proveedor nunca se detiene", async () => {
    const hungGate = deferred<TaskResult>();
    const provider: Provider = {
      id: "fake",
      name: "Proveedor colgado en cancelación",
      execute() {
        return hungGate.promise;
      },
    };

    const engine = new HostTaskEngine({
      clock: () => T0,
      executionTimeoutMs: 5_000,
    });
    engine.registerProvider(provider);
    engine.registerAgent(BASE_AGENT);

    const task = engine.createTask({ id: "t-cancel-hung", description: "Colgada" });
    engine.queueTask(task.id, BASE_AGENT.id);
    const execution = engine.startTask(task.id);
    engine.cancelTask(task.id);

    assert.equal(engine.getExecutionState().phase, "draining");
    assert.equal(engine.getExecutionState().logicalTermination, "cancelled");

    const recovery = engine.recoverExecutionSlot();
    assert.equal(recovery.recovered, true);
    assert.equal(recovery.logicalTermination, "cancelled");
    assert.equal(recovery.orphanedExecutions, 1);

    const result = await execution;
    assert.equal(result.status, "cancelled");
    assert.equal(engine.getResult(task.id)?.status, "cancelled");
    assert.equal(engine.getExecutionState().phase, "idle");

    hungGate.reject(new Error("late failure ignored"));
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 10);
    });
    assert.equal(engine.getExecutionState().orphanedExecutions, 0);
  });
});

describe("Fase 0.4-B3 — estabilidad ante fallos de clock e idGenerator durante la ejecución", () => {
  it("no deja tareas en running si clock lanza, devuelve fecha inválida o retrocede durante la ejecución", async () => {
    let clockCalls = 0;
    const engine = new HostTaskEngine({
      clock: () => {
        clockCalls += 1;
        // 1: createTask, 2: task.created, 3: queueTask, 4: task.queued,
        // 5: startTask startedAt, 6: transition running -> a partir de aquí falla.
        if (clockCalls <= 6) {
          return T1;
        }
        if (clockCalls === 7) {
          throw new Error("clock exploded with sk-1234567890abcdef1234567890");
        }
        if (clockCalls === 8) {
          return "2026-02-30T10:00:00.000Z";
        }
        return T_BEFORE;
      },
    });
    engine.registerProvider(
      new MockProvider({
        id: "fake",
        clock: () => T1,
        defaultResponse: { kind: "success", output: "ok-con-clock-roto" },
      }),
    );
    engine.registerAgent(BASE_AGENT);

    const events: TaskLifecycleEvent[] = [];
    engine.subscribe((event) => {
      events.push(event);
    });

    const task = engine.createTask({ id: "t-clock", description: "Reloj roto" });
    engine.queueTask(task.id, BASE_AGENT.id);

    const result = await engine.startTask(task.id);
    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "ok-con-clock-roto");
    assert.equal(engine.getTask(task.id)?.status, "succeeded");
    assert.equal(engine.getExecutionState().phase, "idle");
    assert.deepEqual(
      events.map((e) => e.type),
      ["task.created", "task.queued", "task.started", "task.succeeded"],
    );
    for (const event of events) {
      assert.equal(isIsoUtcTimestamp(event.timestamp), true);
    }
  });

  it("no deja tareas en running si idGenerator falla durante la ejecución ni al cancelar en running", async () => {
    let idCalls = 0;
    const engine = new HostTaskEngine({
      clock: () => T0,
      idGenerator: () => {
        idCalls += 1;
        // 1: event task.created, 2: event task.queued -> a partir de ahí falla.
        if (idCalls <= 2) {
          return `evt-${idCalls}`;
        }
        if (idCalls === 3) {
          throw new Error("id generator failure");
        }
        return "id invalido con espacios";
      },
    });
    engine.registerProvider(
      new MockProvider({
        id: "fake",
        clock: () => T0,
        responses: [
          { kind: "success", output: "ok-sin-idgen" },
          { kind: "success", output: "cancelable", delayMs: 200, respectAbort: true },
        ],
      }),
    );
    engine.registerAgent(BASE_AGENT);

    const events: TaskLifecycleEvent[] = [];
    engine.subscribe((event) => {
      events.push(event);
    });

    const first = engine.createTask({ id: "t-idgen-1", description: "ID roto 1" });
    engine.queueTask(first.id, BASE_AGENT.id);
    const r1 = await engine.startTask(first.id);
    assert.equal(r1.status, "succeeded");
    assert.equal(engine.getTask(first.id)?.status, "succeeded");
    assert.equal(engine.getExecutionState().phase, "idle");
    assert.equal(events.at(-1)?.type, "task.succeeded");
    assert.match(events.at(-1)?.id ?? "", /^evt-fallback-\d+$/);

    // Fuera de una ejecución activa, idGenerator inválido sigue rechazando (preserva 0.4-B1).
    assert.throws(
      () => engine.createTask({ description: "Debe seguir rechazando fuera de ejecución" }),
      TypeError,
    );
  });

  it("completa cancelTask de forma segura si clock e idGenerator fallan mientras la tarea está running", async () => {
    let failNow = false;
    let seq = 0;
    const engine = new HostTaskEngine({
      clock: () => {
        if (failNow) {
          throw new Error("clock broke during running");
        }
        return T0;
      },
      idGenerator: () => {
        if (failNow) {
          throw new Error("idGenerator broke during running");
        }
        return `id-${++seq}`;
      },
    });
    engine.registerProvider(
      new MockProvider({
        id: "fake",
        clock: () => T0,
        defaultResponse: { kind: "success", delayMs: 200, respectAbort: true },
      }),
    );
    engine.registerAgent(BASE_AGENT);

    const events: TaskLifecycleEvent[] = [];
    engine.subscribe((event) => {
      events.push(event);
    });

    const task = engine.createTask({ id: "t-cancel-broken", description: "Cancelar" });
    engine.queueTask(task.id, BASE_AGENT.id);
    const execution = engine.startTask(task.id);

    failNow = true;
    const cancelled = engine.cancelTask(task.id);
    assert.equal(cancelled.status, "cancelled");

    const result = await execution;
    assert.equal(result.status, "cancelled");
    assert.equal(engine.getTask(task.id)?.status, "cancelled");
    assert.equal(engine.getExecutionState().phase, "idle");
    assert.equal(events.at(-1)?.type, "task.cancelled");
    assert.match(events.at(-1)?.id ?? "", /^evt-fallback-\d+$/);
  });
});

describe("Fase 0.4-B3 — redacción centralizada de secretos y límite de tamaño de salidas/errores", () => {
  it("redacta secretos conocidos de forma determinista y sin falsos positivos en salidas normales", () => {
    const sample = [
      "openai=sk-proj-1234567890abcdefghij123456",
      "google=AIzaSyA1234567890abcdefghij123456",
      "github=ghp_1234567890abcdefghij1234567890",
      "github2=github_pat_1234567890_abcdefghij1234567890",
      "aws=AKIAIOSFODNN7EXAMPLE",
      "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.signature123456",
      "url=https://alice:SuperSecretPass99@example.com/api",
      "API_KEY=my-secret-value-123",
      "password: \"top-secret-pass\"",
      "-----BEGIN PRIVATE KEY-----\nMIIBVQIBADANBgkqhkiG9w0\n-----END PRIVATE KEY-----",
    ].join("\n");

    const redacted = redactSecrets(sample);
    for (const forbidden of [
      "sk-proj-1234567890abcdefghij123456",
      "AIzaSyA1234567890abcdefghij123456",
      "ghp_1234567890abcdefghij1234567890",
      "github_pat_1234567890_abcdefghij1234567890",
      "AKIAIOSFODNN7EXAMPLE",
      "eyJhbGciOiJIUzI1NiJ9",
      "SuperSecretPass99",
      "my-secret-value-123",
      "top-secret-pass",
      "MIIBVQIBADANBgkqhkiG9w0",
    ]) {
      assert.equal(
        redacted.includes(forbidden),
        false,
        `No debe conservar el secreto ${forbidden}`,
      );
    }
    assert.ok(redacted.includes(REDACTED_PLACEHOLDER));

    // Texto normal sin secretos permanece intacto.
    assert.equal(
      redactSecrets("mock:task-1:agent-1 — resultado correcto"),
      "mock:task-1:agent-1 — resultado correcto",
    );
    assert.equal(sanitizeErrorCode("rate_limited"), "rate_limited");
    assert.equal(
      sanitizeErrorCode("sk-proj-1234567890abcdefghij123456"),
      "provider_failure",
    );
    assert.equal(sanitizeOutput("a".repeat(100), 30).length, 30);
    assert.ok(sanitizeOutput("a".repeat(100), 30).endsWith(TRUNCATED_SUFFIX));
    assert.equal(sanitizeErrorMessage("e".repeat(100), 25).length, 25);
  });

  it("aplica redacción y límites de tamaño a salidas y errores del proveedor en TaskEngine", async () => {
    const permissions = new PermissionEngine({
      policies: [
        {
          id: "host-all",
          effect: "allow",
          subjects: [HOST_SUBJECT.id],
          actions: ["*"],
          resources: ["*"],
        },
      ],
      clock: () => T0,
    });

    // Valida límites en constructor.
    for (const bad of [0, -1, 1.5, MAX_OUTPUT_LENGTH_LIMIT + 1, "50"]) {
      assert.throws(
        () => new TaskEngine({ permissions, maxOutputLength: bad as number }),
        TypeError,
      );
    }
    for (const bad of [0, -1, 1.5, MAX_ERROR_MESSAGE_LENGTH_LIMIT + 1, "50"]) {
      assert.throws(
        () =>
          new TaskEngine({
            permissions,
            maxErrorMessageLength: bad as number,
          }),
        TypeError,
      );
    }

    const provider = new MockProvider({
      id: "fake",
      clock: () => T0,
      responses: [
        // 1. Salida con secreto y longitud superior al límite
        {
          kind: "success",
          output: `ok key=sk-proj-1234567890abcdefghij123456 ${"x".repeat(200)}`,
        },
        // 2. Fallo controlado con secreto en mensaje y longitud superior al límite
        {
          kind: "failure",
          code: "auth_error",
          message: `Denied Bearer mysecrettokenvalue1234567890 ${"y".repeat(200)}`,
          retryable: false,
        },
        // 3. Fallo controlado con secreto en el propio código
        {
          kind: "failure",
          code: "ghp_1234567890abcdefghij1234567890",
          message: "token=secret-abc-999",
          retryable: false,
        },
      ],
    });

    const engine = new HostTaskEngine({
      clock: () => T0,
      maxOutputLength: 48,
      maxErrorMessageLength: 40,
    });
    engine.registerProvider(provider);
    engine.registerAgent(BASE_AGENT);

    // 1. Output redactado y truncado
    const t1 = engine.createTask({ id: "t-out", description: "Salida grande" });
    engine.queueTask(t1.id, BASE_AGENT.id);
    const r1 = await engine.startTask(t1.id);
    assert.equal(r1.status, "succeeded");
    assert.ok(r1.output !== null);
    assert.equal(r1.output.length, 48);
    assert.equal(r1.output.includes("sk-proj-"), false);
    assert.ok(r1.output.includes(REDACTED_PLACEHOLDER));
    assert.ok(r1.output.endsWith(TRUNCATED_SUFFIX));

    // 2. Error redactado y truncado
    const t2 = engine.createTask({ id: "t-err-msg", description: "Error grande" });
    engine.queueTask(t2.id, BASE_AGENT.id);
    const r2 = await engine.startTask(t2.id);
    assert.equal(r2.status, "failed");
    assert.equal(r2.error?.code, "auth_error");
    assert.ok(r2.error !== null);
    assert.equal(r2.error.message.length, 40);
    assert.equal(r2.error.message.includes("mysecrettokenvalue"), false);
    assert.ok(r2.error.message.includes(REDACTED_PLACEHOLDER));
    assert.ok(r2.error.message.endsWith(TRUNCATED_SUFFIX));

    // 3. Código con secreto normalizado
    const t3 = engine.createTask({ id: "t-err-code", description: "Código secreto" });
    engine.queueTask(t3.id, BASE_AGENT.id);
    const r3 = await engine.startTask(t3.id);
    assert.equal(r3.status, "failed");
    assert.equal(r3.error?.code, "provider_failure");
    assert.equal(r3.error?.message.includes("secret-abc-999"), false);
    assert.ok(r3.error?.message.includes(REDACTED_PLACEHOLDER));
  });
});
