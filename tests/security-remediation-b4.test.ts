import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type {
  Agent,
  PermissionDecision,
  Policy,
  Provider,
  Subject,
  Task,
  TaskResult,
} from "../src/contracts/index.js";
import { MockProvider } from "../src/adapters/index.js";
import {
  AgentDisabledError,
  EngineBusyError,
  InvalidExecutionRecoveryError,
  InvalidTaskTransitionError,
  PermissionDeniedError,
  PermissionEngine,
  REDACTED_PLACEHOLDER,
  TaskEngine,
  UnknownAgentError,
  UnknownProviderError,
  type TaskLifecycleEvent,
} from "../src/core/index.js";
import { PermissionAuditLog } from "../src/core/permission-audit-log.js";
import { HOST_SUBJECT } from "./support/permissions.js";

const T0 = "2026-12-16T10:00:00.000Z";
const T1 = "2026-12-16T10:00:01.000Z";
const REDACTED_EPOCH = "1970-01-01T00:00:00.000Z";

const HOST_ALL_POLICY: Policy = {
  id: "host-all",
  effect: "allow",
  subjects: [HOST_SUBJECT.id],
  actions: ["*"],
  resources: ["*"],
};

const AUDITOR_SUBJECT: Subject = {
  id: "operator:auditor",
  kind: "operator",
};

const AUDITOR_POLICY: Policy = {
  id: "allow-auditor",
  effect: "allow",
  subjects: [AUDITOR_SUBJECT.id],
  actions: ["audit.read"],
  resources: ["audit:permissions"],
};

const BASE_AGENT: Agent = {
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

function validSuccess(
  taskId: string,
  output = "SECRET_OUTPUT_PAYLOAD_987",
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
    usage: { inputTokens: 42, outputTokens: 17 },
  };
}

function createFixture(
  extraPolicies: readonly Policy[],
  provider?: Provider,
  executionTimeoutMs = 5_000,
): TaskEngine {
  let seq = 0;
  const engine = new TaskEngine({
    permissions: new PermissionEngine({
      policies: [HOST_ALL_POLICY, AUDITOR_POLICY, ...extraPolicies],
      clock: () => T0,
    }),
    clock: () => T0,
    idGenerator: () => `id-${++seq}`,
    executionTimeoutMs,
  });

  engine.registerProvider(
    HOST_SUBJECT,
    provider ?? {
      id: "fake",
      name: "Proveedor seguro",
      async execute(task, agent) {
        return validSuccess(task.id, "SECRET_OUTPUT_PAYLOAD_987", agent.id);
      },
    },
  );
  engine.registerAgent(HOST_SUBJECT, BASE_AGENT);
  return engine;
}

describe("Fase 0.4-B4 — separación de permisos de operación y lectura en respuestas y errores", () => {
  it("redacta respuestas de queueTask y cancelTask cuando el sujeto carece de task.read y devuelve la tarea completa si lo tiene", () => {
    const opOnly: Subject = { id: "operator:queue-cancel-only", kind: "operator" };
    const selective: Subject = { id: "operator:selective-reader", kind: "operator" };

    const engine = createFixture([
      {
        id: "op-only-queue-cancel",
        effect: "allow",
        subjects: [opOnly.id],
        actions: ["task.queue", "task.cancel"],
        resources: ["task:*"],
      },
      {
        id: "selective-allow-tasks",
        effect: "allow",
        subjects: [selective.id],
        actions: ["task.*"],
        resources: ["task:*"],
      },
      {
        id: "selective-deny-secret-read",
        effect: "deny",
        subjects: [selective.id],
        actions: ["task.read"],
        resources: ["task:secret-*"],
      },
    ]);

    const parent = engine.createTask(HOST_SUBJECT, {
      id: "parent-conf",
      description: "Parent confidential",
    });
    engine.createTask(HOST_SUBJECT, {
      id: "secret-1",
      description: "TOP_SECRET_TASK_DESCRIPTION",
      priority: "high",
      parentId: parent.id,
      metadata: { secretField: "TOP_SECRET_METADATA_VALUE" },
    });
    engine.createTask(HOST_SUBJECT, {
      id: "public-1",
      description: "PUBLIC_TASK_DESCRIPTION",
      priority: "low",
      parentId: parent.id,
      metadata: { label: "public" },
    });
    engine.createTask(HOST_SUBJECT, {
      id: "secret-2",
      description: "EXPLICIT_DENY_DESCRIPTION",
      priority: "high",
      metadata: { secretField: "EXPLICIT_DENY_META" },
    });

    // Negativo: sujeto sin task.read puede encolar y cancelar, pero no recibe campos confidenciales.
    const queuedRedacted = engine.queueTask(opOnly, "secret-1", BASE_AGENT.id);
    assert.equal(Object.isFrozen(queuedRedacted), true);
    assert.equal(queuedRedacted.id, "secret-1");
    assert.equal(queuedRedacted.status, "queued");
    assert.equal(queuedRedacted.description, REDACTED_PLACEHOLDER);
    assert.equal(queuedRedacted.priority, "normal");
    assert.equal(queuedRedacted.createdAt, REDACTED_EPOCH);
    assert.equal(queuedRedacted.parentId, undefined);
    assert.equal(queuedRedacted.assignedAgentId, undefined);
    assert.equal(queuedRedacted.metadata, undefined);
    const queuedJson = JSON.stringify(queuedRedacted);
    assert.equal(queuedJson.includes("TOP_SECRET"), false);
    assert.equal(queuedJson.includes(parent.id), false);
    assert.equal(queuedJson.includes(BASE_AGENT.id), false);

    // Internamente la tarea sí se actualizó con todos sus datos intactos para lectores autorizados.
    const hostViewQueued = engine.getTask(HOST_SUBJECT, "secret-1");
    assert.equal(hostViewQueued?.status, "queued");
    assert.equal(hostViewQueued?.description, "TOP_SECRET_TASK_DESCRIPTION");
    assert.equal(hostViewQueued?.assignedAgentId, BASE_AGENT.id);

    const cancelledRedacted = engine.cancelTask(opOnly, "secret-1");
    assert.equal(Object.isFrozen(cancelledRedacted), true);
    assert.equal(cancelledRedacted.id, "secret-1");
    assert.equal(cancelledRedacted.status, "cancelled");
    assert.equal(cancelledRedacted.description, REDACTED_PLACEHOLDER);
    assert.equal(cancelledRedacted.assignedAgentId, undefined);
    assert.equal(cancelledRedacted.parentId, undefined);
    assert.equal(cancelledRedacted.metadata, undefined);
    assert.equal(JSON.stringify(cancelledRedacted).includes("TOP_SECRET"), false);

    // Positivo: sujeto con task.read recibe la tarea completa en queueTask y cancelTask.
    const queuedFull = engine.queueTask(selective, "public-1", BASE_AGENT.id);
    assert.equal(queuedFull.description, "PUBLIC_TASK_DESCRIPTION");
    assert.equal(queuedFull.priority, "low");
    assert.equal(queuedFull.parentId, parent.id);
    assert.equal(queuedFull.assignedAgentId, BASE_AGENT.id);
    assert.deepEqual(queuedFull.metadata, { label: "public" });

    const cancelledFull = engine.cancelTask(selective, "public-1");
    assert.equal(cancelledFull.description, "PUBLIC_TASK_DESCRIPTION");
    assert.equal(cancelledFull.status, "cancelled");
    assert.equal(cancelledFull.assignedAgentId, BASE_AGENT.id);

    // Negativo con deny explícito sobre task.read: queueTask/cancelTask redactan la respuesta.
    const deniedReadQueued = engine.queueTask(selective, "secret-2", BASE_AGENT.id);
    assert.equal(deniedReadQueued.status, "queued");
    assert.equal(deniedReadQueued.description, REDACTED_PLACEHOLDER);
    assert.equal(deniedReadQueued.metadata, undefined);
    assert.equal(JSON.stringify(deniedReadQueued).includes("EXPLICIT_DENY"), false);
  });

  it("separa task.start de result.read en respuestas de startTask (éxito, fallo, timeout, cancelación y mutación de Subject)", async () => {
    const starterOnly: Subject = { id: "operator:starter-only", kind: "operator" };
    const starterWithRead: Subject = {
      id: "operator:starter-reader",
      kind: "operator",
    };

    const mock = new MockProvider({
      id: "fake",
      clock: () => T0,
      responses: [
        {
          kind: "success",
          output: "CONFIDENTIAL_SUCCESS_OUTPUT",
          usage: { inputTokens: 100, outputTokens: 50 },
        },
        {
          kind: "failure",
          code: "secret_provider_code",
          message: "CONFIDENTIAL_FAILURE_MESSAGE",
          retryable: true,
        },
        {
          kind: "success",
          output: "SLOW_SECRET_OUTPUT",
          delayMs: 200,
          respectAbort: true,
        },
        {
          kind: "success",
          output: "CANCELLED_SECRET_OUTPUT",
          delayMs: 200,
          respectAbort: true,
        },
        {
          kind: "success",
          output: "FULL_VISIBLE_OUTPUT",
          usage: { inputTokens: 10, outputTokens: 5 },
        },
        {
          kind: "success",
          output: "EXPLICIT_DENY_RESULT_OUTPUT",
        },
      ],
    });

    const engine = createFixture(
      [
        {
          id: "starter-only-policy",
          effect: "allow",
          subjects: [starterOnly.id],
          actions: ["task.start", "task.read", "task.cancel"],
          resources: ["task:*"],
        },
        {
          id: "starter-with-read-policy",
          effect: "allow",
          subjects: [starterWithRead.id],
          actions: ["task.start", "result.read"],
          resources: ["task:*", "result:*"],
        },
        {
          id: "deny-secret-result-read",
          effect: "deny",
          subjects: [starterWithRead.id],
          actions: ["result.read"],
          resources: ["result:secret-*"],
        },
      ],
      mock,
      25,
    );

    const makeQueued = (id: string): void => {
      engine.createTask(HOST_SUBJECT, { id, description: `Desc ${id}` });
      engine.queueTask(HOST_SUBJECT, id, BASE_AGENT.id);
    };

    // 1. Éxito sin result.read (incluso teniendo task.read y mutando el Subject durante la espera).
    makeQueued("t-ok");
    const mutableStarter: { id: string; kind: "operator" | "system" } = {
      id: starterOnly.id,
      kind: "operator",
    };
    const okPromise = engine.startTask(mutableStarter as Subject, "t-ok");
    mutableStarter.id = HOST_SUBJECT.id;
    mutableStarter.kind = "system";

    const okRedacted = await okPromise;
    assert.equal(Object.isFrozen(okRedacted), true);
    assert.equal(okRedacted.taskId, "t-ok");
    assert.equal(okRedacted.status, "succeeded");
    assert.equal(okRedacted.agentId, REDACTED_PLACEHOLDER);
    assert.equal(okRedacted.output, REDACTED_PLACEHOLDER);
    assert.equal(okRedacted.error, null);
    assert.equal(okRedacted.usage, undefined);
    assert.equal(okRedacted.startedAt, REDACTED_EPOCH);
    assert.equal(okRedacted.finishedAt, REDACTED_EPOCH);
    assert.equal(
      JSON.stringify(okRedacted).includes("CONFIDENTIAL_SUCCESS_OUTPUT"),
      false,
    );
    // El resultado completo sigue disponible para sujetos con result.read.
    const hostOk = engine.getResult(HOST_SUBJECT, "t-ok");
    assert.equal(hostOk?.output, "CONFIDENTIAL_SUCCESS_OUTPUT");
    assert.deepEqual(hostOk?.usage, { inputTokens: 100, outputTokens: 50 });

    // 2. Fallo del proveedor sin result.read -> error redactado, invariantes preservadas.
    makeQueued("t-fail");
    const failRedacted = await engine.startTask(starterOnly, "t-fail");
    assert.equal(failRedacted.status, "failed");
    assert.equal(failRedacted.output, null);
    assert.equal(Object.isFrozen(failRedacted.error), true);
    assert.deepEqual(failRedacted.error, {
      code: "result_redacted",
      message: REDACTED_PLACEHOLDER,
      retryable: false,
    });
    assert.equal(JSON.stringify(failRedacted).includes("secret_provider_code"), false);
    assert.equal(
      JSON.stringify(failRedacted).includes("CONFIDENTIAL_FAILURE_MESSAGE"),
      false,
    );
    assert.equal(
      engine.getResult(HOST_SUBJECT, "t-fail")?.error?.code,
      "secret_provider_code",
    );

    // 3. Timeout sin result.read -> tampoco filtra detalles del error.
    makeQueued("t-timeout");
    const timeoutRedacted = await engine.startTask(starterOnly, "t-timeout");
    assert.equal(timeoutRedacted.status, "failed");
    assert.equal(timeoutRedacted.error?.code, "result_redacted");
    assert.equal(timeoutRedacted.error?.retryable, false);
    assert.equal(
      engine.getResult(HOST_SUBJECT, "t-timeout")?.error?.code,
      "execution_timeout",
    );

    // 4. Cancelación sin result.read -> agentId y timestamps redactados.
    makeQueued("t-cancel");
    const cancelPromise = engine.startTask(starterOnly, "t-cancel", {
      timeoutMs: 2_000,
    });
    engine.cancelTask(starterOnly, "t-cancel");
    const cancelRedacted = await cancelPromise;
    assert.equal(cancelRedacted.status, "cancelled");
    assert.equal(cancelRedacted.agentId, REDACTED_PLACEHOLDER);
    assert.equal(cancelRedacted.output, null);
    assert.equal(cancelRedacted.error, null);

    // 4b. Cancelación reentrante durante task.started sin result.read -> también redactada.
    makeQueued("t-reentrant-cancel");
    let reentrantTriggered = false;
    const unsubscribe = engine.subscribe(HOST_SUBJECT, (event) => {
      if (
        event.type === "task.started" &&
        event.taskId === "t-reentrant-cancel" &&
        !reentrantTriggered
      ) {
        reentrantTriggered = true;
        engine.cancelTask(HOST_SUBJECT, event.taskId);
      }
    });
    const reentrantRedacted = await engine.startTask(
      starterOnly,
      "t-reentrant-cancel",
    );
    unsubscribe();
    assert.equal(reentrantRedacted.status, "cancelled");
    assert.equal(reentrantRedacted.agentId, REDACTED_PLACEHOLDER);
    assert.equal(reentrantRedacted.startedAt, REDACTED_EPOCH);

    // 5. Positivo: sujeto con task.start y result.read recibe el resultado íntegro.
    makeQueued("public-full");
    const fullResult = await engine.startTask(starterWithRead, "public-full");
    assert.equal(fullResult.output, "FULL_VISIBLE_OUTPUT");
    assert.equal(fullResult.agentId, BASE_AGENT.id);
    assert.deepEqual(fullResult.usage, { inputTokens: 10, outputTokens: 5 });
    assert.equal(fullResult, engine.getResult(starterWithRead, "public-full"));

    // 6. Negativo: deny explícito sobre result.read redacta la respuesta de startTask.
    makeQueued("secret-denied-result");
    const deniedResult = await engine.startTask(
      starterWithRead,
      "secret-denied-result",
    );
    assert.equal(deniedResult.status, "succeeded");
    assert.equal(deniedResult.output, REDACTED_PLACEHOLDER);
    assert.equal(
      JSON.stringify(deniedResult).includes("EXPLICIT_DENY_RESULT_OUTPUT"),
      false,
    );
  });

  it("evita fugas de confidencialidad en errores de queueTask, cancelTask y startTask", async () => {
    const gate = deferred<TaskResult>();
    const opWithoutRead: Subject = { id: "operator:blind-op", kind: "operator" };
    const opWithRead: Subject = { id: "operator:full-reader-op", kind: "operator" };

    const engine = createFixture(
      [
        {
          id: "blind-op-policy",
          effect: "allow",
          subjects: [opWithoutRead.id],
          actions: ["task.queue", "task.start", "task.cancel"],
          resources: ["task:*"],
        },
        {
          id: "full-reader-op-policy",
          effect: "allow",
          subjects: [opWithRead.id],
          actions: [
            "task.queue",
            "task.start",
            "task.cancel",
            "task.read",
            "agent.read",
            "provider.read",
          ],
          resources: ["*"],
        },
      ],
      {
        id: "fake",
        name: "Proveedor diferido",
        execute() {
          return gate.promise;
        },
      },
    );

    engine.registerAgent(HOST_SUBJECT, {
      id: "agent-disabled-secret",
      name: "Deshabilitado",
      providerId: "fake",
      role: "worker",
      tier: "free",
      enabled: false,
    });
    engine.registerAgent(HOST_SUBJECT, {
      id: "agent-missing-prov",
      name: "Sin proveedor",
      providerId: "secret-internal-provider-404",
      role: "worker",
      tier: "free",
      enabled: true,
    });

    // 1. EngineBusyError: no filtra activeTaskId sin task.read sobre la tarea activa.
    engine.createTask(HOST_SUBJECT, {
      id: "task-secret-running",
      description: "Ejecución confidencial",
    });
    engine.createTask(HOST_SUBJECT, {
      id: "task-public-next",
      description: "Siguiente",
    });
    engine.queueTask(HOST_SUBJECT, "task-secret-running", BASE_AGENT.id);
    engine.queueTask(HOST_SUBJECT, "task-public-next", BASE_AGENT.id);

    const activeExec = engine.startTask(HOST_SUBJECT, "task-secret-running");

    await assert.rejects(
      () => engine.startTask(opWithoutRead, "task-public-next"),
      (error: unknown) => {
        assert.ok(error instanceof EngineBusyError);
        assert.equal(error.activeTaskId, undefined);
        assert.equal(error.message.includes("task-secret-running"), false);
        return true;
      },
    );

    await assert.rejects(
      () => engine.startTask(opWithRead, "task-public-next"),
      (error: unknown) => {
        assert.ok(error instanceof EngineBusyError);
        assert.equal(error.activeTaskId, "task-secret-running");
        return true;
      },
    );

    gate.resolve(validSuccess("task-secret-running"));
    await activeExec;

    // 2. InvalidTaskTransitionError: no filtra el estado actual (`from`) sin task.read.
    assert.throws(
      () => engine.queueTask(opWithoutRead, "task-secret-running", BASE_AGENT.id),
      (error: unknown) => {
        assert.ok(error instanceof InvalidTaskTransitionError);
        assert.equal(error.from, undefined);
        assert.equal(error.to, "queued");
        assert.equal(error.message.includes("succeeded"), false);
        return true;
      },
    );
    assert.throws(
      () => engine.cancelTask(opWithoutRead, "task-secret-running"),
      (error: unknown) => {
        assert.ok(error instanceof InvalidTaskTransitionError);
        assert.equal(error.from, undefined);
        assert.equal(error.to, "cancelled");
        assert.equal(error.message.includes("succeeded"), false);
        return true;
      },
    );
    await assert.rejects(
      () => engine.startTask(opWithoutRead, "task-secret-running"),
      (error: unknown) => {
        assert.ok(error instanceof InvalidTaskTransitionError);
        assert.equal(error.from, undefined);
        assert.equal(error.to, "running");
        assert.equal(error.message.includes("succeeded"), false);
        return true;
      },
    );

    // Con task.read sí expone el estado origen.
    assert.throws(
      () => engine.cancelTask(opWithRead, "task-secret-running"),
      (error: unknown) =>
        error instanceof InvalidTaskTransitionError &&
        error.from === "succeeded" &&
        error.to === "cancelled",
    );

    // 3. UnknownProviderError / UnknownAgentError / AgentDisabledError en queueTask.
    engine.createTask(HOST_SUBJECT, { id: "t-pending", description: "Pendiente" });
    assert.throws(
      () => engine.queueTask(opWithoutRead, "t-pending", "agent-missing-prov"),
      (error: unknown) => {
        assert.ok(error instanceof UnknownProviderError);
        assert.equal(error.providerId, undefined);
        assert.equal(
          error.message.includes("secret-internal-provider-404"),
          false,
        );
        return true;
      },
    );
    assert.throws(
      () => engine.queueTask(opWithoutRead, "t-pending", "agent-disabled-secret"),
      (error: unknown) => {
        assert.ok(error instanceof AgentDisabledError);
        assert.equal(error.agentId, undefined);
        assert.equal(error.message.includes("agent-disabled-secret"), false);
        return true;
      },
    );
    assert.throws(
      () => engine.queueTask(opWithoutRead, "t-pending", "unknown-agent-id"),
      (error: unknown) => {
        assert.ok(error instanceof UnknownAgentError);
        assert.equal(error.agentId, undefined);
        assert.equal(error.message.includes("unknown-agent-id"), false);
        return true;
      },
    );

    // Con permisos de lectura sí incluye los identificadores.
    assert.throws(
      () => engine.queueTask(opWithRead, "t-pending", "agent-missing-prov"),
      (error: unknown) =>
        error instanceof UnknownProviderError &&
        error.providerId === "secret-internal-provider-404",
    );
  });

  it("mantiene política consistente en operaciones relacionadas (getExecutionState, recoverExecutionSlot y subscribe)", async () => {
    const hungGate = deferred<TaskResult>();
    const sysReadOnly: Subject = { id: "operator:sys-read-only", kind: "operator" };
    const sysRecoverOnly: Subject = {
      id: "operator:sys-recover-only",
      kind: "operator",
    };
    const taskEventViewer: Subject = {
      id: "operator:task-events-no-result",
      kind: "operator",
    };
    const fullEventViewer: Subject = {
      id: "operator:task-events-full",
      kind: "operator",
    };

    let calls = 0;
    const engine = createFixture(
      [
        {
          id: "sys-read-only-policy",
          effect: "allow",
          subjects: [sysReadOnly.id],
          actions: ["system.read"],
          resources: ["system:execution"],
        },
        {
          id: "sys-recover-only-policy",
          effect: "allow",
          subjects: [sysRecoverOnly.id],
          actions: ["system.recover"],
          resources: ["system:execution"],
        },
        {
          id: "events-no-result-policy",
          effect: "allow",
          subjects: [taskEventViewer.id],
          actions: ["event.subscribe", "task.read"],
          resources: ["event:task", "task:*"],
        },
        {
          id: "events-full-policy",
          effect: "allow",
          subjects: [fullEventViewer.id],
          actions: ["event.subscribe", "task.read", "result.read"],
          resources: ["event:task", "task:*", "result:*"],
        },
      ],
      {
        id: "fake",
        name: "Proveedor mixto",
        execute(task, agent) {
          calls += 1;
          if (calls === 1) {
            return hungGate.promise;
          }
          return Promise.resolve({
            taskId: task.id,
            agentId: agent.id,
            status: "failed",
            output: null,
            error: {
              code: "internal_provider_error_code",
              message: "Fallo controlado",
              retryable: false,
            },
            startedAt: T0,
            finishedAt: T1,
          });
        },
      },
      15,
    );

    const restrictedEvents: TaskLifecycleEvent[] = [];
    const fullEvents: TaskLifecycleEvent[] = [];
    engine.subscribe(taskEventViewer, (event) => {
      restrictedEvents.push(event);
    });
    engine.subscribe(fullEventViewer, (event) => {
      fullEvents.push(event);
    });

    engine.createTask(HOST_SUBJECT, {
      id: "secret-exec-task",
      description: "Confidencial",
    });
    engine.queueTask(HOST_SUBJECT, "secret-exec-task", BASE_AGENT.id);
    const hungExec = engine.startTask(HOST_SUBJECT, "secret-exec-task", {
      timeoutMs: 20,
    });

    // getExecutionState sin task.read omite taskId; con task.read (HOST) lo incluye.
    const blindState = engine.getExecutionState(sysReadOnly);
    assert.equal(blindState.phase, "running");
    assert.equal(blindState.busy, true);
    assert.equal(blindState.taskId, undefined);
    assert.equal(
      engine.getExecutionState(HOST_SUBJECT).taskId,
      "secret-exec-task",
    );

    // recoverExecutionSlot sin system.read ni task.read no filtra activeTaskId al rechazar en running.
    assert.throws(
      () => engine.recoverExecutionSlot(sysRecoverOnly),
      (error: unknown) => {
        assert.ok(error instanceof InvalidExecutionRecoveryError);
        assert.equal(error.activeTaskId, undefined);
        assert.equal(error.message.includes("secret-exec-task"), false);
        return true;
      },
    );

    await hungExec;
    assert.equal(engine.getExecutionState(sysReadOnly).phase, "draining");
    assert.equal(engine.getExecutionState(sysReadOnly).taskId, undefined);

    // Recuperar en draining sin system.read ni task.read omite abandonedTaskId.
    const blindRecovery = engine.recoverExecutionSlot(sysRecoverOnly);
    assert.equal(blindRecovery.recovered, true);
    assert.equal(blindRecovery.previousPhase, "draining");
    assert.equal(blindRecovery.abandonedTaskId, undefined);
    assert.equal(blindRecovery.orphanedExecutions, 1);

    // Eventos de fallo: errorCode se omite a suscriptores sin result.read y se entrega a quienes sí lo tienen.
    engine.createTask(HOST_SUBJECT, {
      id: "t-failed-event",
      description: "Fallo con código",
    });
    engine.queueTask(HOST_SUBJECT, "t-failed-event", BASE_AGENT.id);
    await engine.startTask(HOST_SUBJECT, "t-failed-event");

    const restrictedFail = restrictedEvents.find(
      (event) => event.taskId === "t-failed-event" && event.type === "task.failed",
    );
    const fullFail = fullEvents.find(
      (event) => event.taskId === "t-failed-event" && event.type === "task.failed",
    );
    assert.ok(restrictedFail !== undefined);
    assert.equal(restrictedFail.payload.errorCode, undefined);
    assert.equal(restrictedFail.payload.reason, "provider_failure");
    assert.equal(fullFail?.payload.errorCode, "internal_provider_error_code");

    hungGate.resolve(validSuccess("secret-exec-task"));
  });
});

describe("Fase 0.4-B4 — identidad de recurso consistente en autorización y registro", () => {
  it("rechaza getters heredados en prototipo y evita bypass TOCTOU con Proxy en registerProvider", () => {
    const providerRegistrar: Subject = {
      id: "operator:provider-reg",
      kind: "operator",
    };

    const engine = createFixture([
      {
        id: "allow-only-allowed-provider",
        effect: "allow",
        subjects: [providerRegistrar.id],
        actions: ["provider.register", "provider.read", "provider.list"],
        resources: ["provider:allowed-*", "provider:all"],
      },
    ]);

    // 1. Getter heredado en prototipo para id, name y execute -> rechazado sin ejecutarse.
    let inheritedIdGetterCalled = false;
    const idProto = {};
    Object.defineProperty(idProto, "id", {
      enumerable: true,
      get() {
        inheritedIdGetterCalled = true;
        return "allowed-1";
      },
    });
    const inheritedIdProvider = Object.assign(Object.create(idProto), {
      name: "Proveedor con getter heredado",
      execute: async (task: Task) => validSuccess(task.id),
    });
    assert.throws(
      () =>
        engine.registerProvider(
          providerRegistrar,
          inheritedIdProvider as unknown as Provider,
        ),
      TypeError,
    );
    assert.equal(inheritedIdGetterCalled, false);

    let inheritedNameGetterCalled = false;
    const nameProto = {};
    Object.defineProperty(nameProto, "name", {
      enumerable: true,
      get() {
        inheritedNameGetterCalled = true;
        return "Nombre";
      },
    });
    const inheritedNameProvider = Object.assign(Object.create(nameProto), {
      id: "allowed-name-getter",
      execute: async (task: Task) => validSuccess(task.id),
    });
    assert.throws(
      () =>
        engine.registerProvider(
          providerRegistrar,
          inheritedNameProvider as unknown as Provider,
        ),
      TypeError,
    );
    assert.equal(inheritedNameGetterCalled, false);

    let inheritedExecGetterCalled = false;
    const execProto = {};
    Object.defineProperty(execProto, "execute", {
      enumerable: true,
      get() {
        inheritedExecGetterCalled = true;
        return async (task: Task) => validSuccess(task.id);
      },
    });
    const inheritedExecProvider = Object.assign(Object.create(execProto), {
      id: "allowed-exec-getter",
      name: "Exec getter",
    });
    assert.throws(
      () =>
        engine.registerProvider(
          providerRegistrar,
          inheritedExecProvider as unknown as Provider,
        ),
      TypeError,
    );
    assert.equal(inheritedExecGetterCalled, false);

    // 2. Proxy TOCTOU que cambia el descriptor de `id` entre lecturas: solo se lee una vez.
    let idDescriptorReads = 0;
    const toctouProvider = new Proxy(
      {
        id: "allowed-toctou",
        name: "Proveedor TOCTOU",
        execute: async (task: Task) => validSuccess(task.id),
      },
      {
        getOwnPropertyDescriptor(target, prop) {
          if (prop === "id") {
            idDescriptorReads += 1;
            return {
              value:
                idDescriptorReads === 1 ? "allowed-toctou" : "forbidden-admin",
              writable: true,
              enumerable: true,
              configurable: true,
            };
          }
          return Reflect.getOwnPropertyDescriptor(target, prop);
        },
        get(target, prop, receiver) {
          if (prop === "id") {
            return "forbidden-admin";
          }
          return Reflect.get(target, prop, receiver);
        },
      },
    );

    engine.registerProvider(providerRegistrar, toctouProvider);
    assert.equal(idDescriptorReads, 1);
    assert.equal(
      engine.providerRegistry.has(HOST_SUBJECT, "forbidden-admin"),
      false,
    );
    assert.deepEqual(
      engine.providerRegistry.get(providerRegistrar, "allowed-toctou"),
      { id: "allowed-toctou", name: "Proveedor TOCTOU" },
    );

    // 3. Proxy cuyo descriptor reporta un ID no autorizado aunque el trap `get` devuelva uno permitido.
    const lyingGetProvider = new Proxy(
      {
        id: "forbidden-secret",
        name: "Mentiroso",
        execute: async (task: Task) => validSuccess(task.id),
      },
      {
        get(target, prop, receiver) {
          if (prop === "id") {
            return "allowed-decoy";
          }
          return Reflect.get(target, prop, receiver);
        },
      },
    );
    assert.throws(
      () => engine.registerProvider(providerRegistrar, lyingGetProvider),
      (error: unknown) =>
        error instanceof PermissionDeniedError &&
        error.decision.resource.id === "forbidden-secret",
    );
    assert.equal(
      engine.providerRegistry.has(HOST_SUBJECT, "forbidden-secret"),
      false,
    );
    assert.equal(
      engine.providerRegistry.has(HOST_SUBJECT, "allowed-decoy"),
      false,
    );
  });

  it("congela el resumen de identidad del proveedor frente a mutaciones posteriores y protege registerAgent/createTask frente a TOCTOU", () => {
    const registrar: Subject = { id: "operator:registrar", kind: "operator" };
    const engine = createFixture([
      {
        id: "registrar-allowed-only",
        effect: "allow",
        subjects: [registrar.id],
        actions: [
          "provider.register",
          "provider.read",
          "provider.list",
          "agent.register",
          "agent.read",
          "task.create",
          "task.read",
        ],
        resources: [
          "provider:allowed-*",
          "provider:all",
          "agent:allowed-*",
          "task:allowed-*",
        ],
      },
    ]);

    // Mutar provider.id y provider.name tras el registro no altera el registro ni las vistas.
    const mutableProvider: {
      id: string;
      name: string;
      execute: Provider["execute"];
    } = {
      id: "allowed-mutable",
      name: "Nombre original",
      execute: async (task) => validSuccess(task.id),
    };
    engine.registerProvider(registrar, mutableProvider);
    mutableProvider.id = "forbidden-mutated";
    mutableProvider.name = "Nombre alterado";

    assert.deepEqual(
      engine.providerRegistry.get(registrar, "allowed-mutable"),
      { id: "allowed-mutable", name: "Nombre original" },
    );
    assert.deepEqual(engine.providerRegistry.list(registrar), [
      { id: "allowed-mutable", name: "Nombre original" },
    ]);
    assert.equal(
      engine.providerRegistry.has(HOST_SUBJECT, "forbidden-mutated"),
      false,
    );

    // Consistencia TOCTOU en registerAgent con Proxy.
    let agentIdReads = 0;
    const proxyAgent = new Proxy(
      {
        id: "allowed-agent",
        name: "Agente proxy",
        providerId: "fake",
        role: "worker" as const,
        tier: "free" as const,
        enabled: true,
      },
      {
        getOwnPropertyDescriptor(target, prop) {
          if (prop === "id") {
            agentIdReads += 1;
            return {
              value: agentIdReads <= 2 ? "allowed-agent" : "forbidden-agent",
              writable: true,
              enumerable: true,
              configurable: true,
            };
          }
          return Reflect.getOwnPropertyDescriptor(target, prop);
        },
      },
    );
    const storedAgent = engine.registerAgent(registrar, proxyAgent);
    assert.equal(storedAgent.id, "allowed-agent");
    assert.equal(engine.agentRegistry.has(HOST_SUBJECT, "forbidden-agent"), false);

    // Consistencia TOCTOU en createTask con Proxy.
    let taskIdReads = 0;
    const proxyTaskReq = new Proxy(
      {
        id: "allowed-task",
        description: "Tarea proxy",
      },
      {
        getOwnPropertyDescriptor(target, prop) {
          if (prop === "id") {
            taskIdReads += 1;
            return {
              value: taskIdReads <= 2 ? "allowed-task" : "forbidden-task",
              writable: true,
              enumerable: true,
              configurable: true,
            };
          }
          return Reflect.getOwnPropertyDescriptor(target, prop);
        },
      },
    );
    const createdTask = engine.createTask(registrar, proxyTaskReq);
    assert.equal(createdTask.id, "allowed-task");
    assert.equal(engine.taskRegistry.has(HOST_SUBJECT, "forbidden-task"), false);
  });
});

describe("Fase 0.4-B4 — minimización de datos y categorías seguras predefinidas en auditoría", () => {
  it("almacena únicamente campos y categorías seguras predefinidas (actionCategory y resourceScope)", () => {
    const engine = createFixture([]);
    engine.createTask(HOST_SUBJECT, { description: "Autogenerada" });
    engine.createTask(HOST_SUBJECT, { id: "task-normal-1", description: "Normal" });
    engine.taskRegistry.list(HOST_SUBJECT);
    engine.getTask(HOST_SUBJECT, "task-normal-1");
    engine.subscribe(HOST_SUBJECT, () => {});
    engine.getExecutionState(HOST_SUBJECT);

    const entries = engine.auditLog.list(AUDITOR_SUBJECT);
    const allowedKeys = new Set([
      "sequence",
      "timestamp",
      "subjectId",
      "subjectKind",
      "action",
      "actionCategory",
      "resource",
      "resourceScope",
      "allowed",
      "effect",
      "reasonCode",
      "policyId",
    ]);

    for (const entry of entries) {
      for (const key of Object.getOwnPropertyNames(entry)) {
        assert.equal(
          allowedKeys.has(key),
          true,
          `Campo inesperado en entrada de auditoría: ${key}`,
        );
      }
      assert.equal("reason" in entry, false);
      assert.equal(Object.isFrozen(entry), true);
      assert.equal(Object.isFrozen(entry.resource), true);
    }

    const byAction = (action: string, resourceId?: string) =>
      entries.find(
        (entry) =>
          entry.action === action &&
          (resourceId === undefined || entry.resource.id === resourceId),
      );

    assert.equal(byAction("task.create", "new")?.actionCategory, "mutate");
    assert.equal(byAction("task.create", "new")?.resourceScope, "singleton");

    const entityCreate = entries.find(
      (entry) =>
        entry.action === "task.create" && entry.resourceScope === "entity",
    );
    assert.equal(entityCreate?.actionCategory, "mutate");
    assert.equal(entityCreate?.resourceScope, "entity");
    assert.match(entityCreate?.resource.id ?? "", /^opaque:entity:[0-9a-f]{16}$/);

    assert.equal(byAction("task.list", "all")?.actionCategory, "list");
    assert.equal(byAction("task.list", "all")?.resourceScope, "collection");

    const entityRead = entries.find(
      (entry) =>
        entry.action === "task.read" && entry.resourceScope === "entity",
    );
    assert.equal(entityRead?.actionCategory, "read");
    assert.equal(entityRead?.resourceScope, "entity");
    assert.equal(entityRead?.resource.id, entityCreate?.resource.id);

    assert.equal(byAction("event.subscribe", "task")?.actionCategory, "event");
    assert.equal(byAction("event.subscribe", "task")?.resourceScope, "singleton");

    assert.equal(byAction("system.read", "execution")?.actionCategory, "system");
    assert.equal(byAction("system.read", "execution")?.resourceScope, "singleton");

    assert.equal(byAction("audit.read", "permissions")?.actionCategory, "audit");
    assert.equal(byAction("audit.read", "permissions")?.resourceScope, "singleton");
  });

  it("redacta patrones de secretos incrustados en identificadores de recurso, sujeto o política en auditoría", () => {
    const secretResourceIds = [
      "sk-proj-1234567890abcdef12345678",
      "AIzaSyA123456789012345678901234",
      "ghp_1234567890123456789012345",
      "AKIA1234567890ABCDEF",
      "api_key:supersecretvalue999",
      "password:hunter2secret",
    ];
    const secretSubject: Subject = {
      id: "operator:token:supersecretoperator999",
      kind: "operator",
    };
    const secretPolicyId = "allow-ghp_9999999999999999999999999";

    const engine = createFixture([
      {
        id: secretPolicyId,
        effect: "allow",
        subjects: [secretSubject.id],
        actions: ["task.read"],
        resources: ["task:safe-task"],
      },
    ]);

    engine.createTask(HOST_SUBJECT, { id: "safe-task", description: "Segura" });
    assert.equal(engine.getTask(secretSubject, "safe-task")?.id, "safe-task");

    for (const secretId of secretResourceIds) {
      assert.throws(
        () => engine.getTask(secretSubject, secretId),
        PermissionDeniedError,
      );
    }

    const entries = engine.auditLog.list(AUDITOR_SUBJECT);
    const serialized = JSON.stringify(entries);

    for (const secret of [
      ...secretResourceIds,
      secretSubject.id,
      "supersecretoperator999",
      secretPolicyId,
      "9999999999999999999999999",
    ]) {
      assert.equal(
        serialized.includes(secret),
        false,
        `La auditoría no debe almacenar el secreto: ${secret}`,
      );
    }

    const allowedEntry = entries.find(
      (entry) =>
        entry.action === "task.read" &&
        entry.resourceScope === "entity" &&
        entry.allowed === true,
    );
    assert.ok(allowedEntry !== undefined);
    assert.match(allowedEntry.subjectId, /^opaque:subject:[0-9a-f]{16}$/);
    assert.match(allowedEntry.resource.id, /^opaque:entity:[0-9a-f]{16}$/);
    assert.match(allowedEntry.policyId ?? "", /^opaque:policy:[0-9a-f]{16}$/);

    const opaqueDenied = entries.filter(
      (entry) =>
        entry.action === "task.read" &&
        entry.allowed === false &&
        /^opaque:entity:[0-9a-f]{16}$/.test(entry.resource.id),
    );
    assert.equal(opaqueDenied.length, secretResourceIds.length);
  });

  it("sustituye identificadores confidenciales arbitrarios sin patrón de secreto por referencias opacas trazables (0.4-B5)", async () => {
    const confidentialSubject: Subject = {
      id: "operator:ana.perez-nomina-directiva",
      kind: "operator",
    };
    const confidentialPolicyId = "allow-fusion-proyecto-apollo-2026";
    const confidentialTaskId = "task-nomina-consejo-2026";
    const confidentialDeniedTaskId = "cliente-confidencial-acme-fusion";

    const engine = createFixture([
      {
        id: confidentialPolicyId,
        effect: "allow",
        subjects: [confidentialSubject.id],
        actions: ["task.read", "result.read"],
        resources: [`task:${confidentialTaskId}`, `result:${confidentialTaskId}`],
      },
    ]);

    engine.createTask(HOST_SUBJECT, {
      id: confidentialTaskId,
      description: "Tarea confidencial",
    });
    engine.queueTask(HOST_SUBJECT, confidentialTaskId, BASE_AGENT.id);
    await engine.startTask(HOST_SUBJECT, confidentialTaskId);

    assert.equal(
      engine.getTask(confidentialSubject, confidentialTaskId)?.id,
      confidentialTaskId,
    );
    assert.equal(
      engine.getResult(confidentialSubject, confidentialTaskId)?.taskId,
      confidentialTaskId,
    );
    assert.throws(
      () => engine.getTask(confidentialSubject, confidentialDeniedTaskId),
      PermissionDeniedError,
    );

    const snapshot = engine.auditLog.snapshot(AUDITOR_SUBJECT);
    const serialized = JSON.stringify(snapshot);

    // Ningún identificador confidencial arbitrario (ni fragmentos) debe conservarse en auditoría.
    for (const sensitive of [
      confidentialSubject.id,
      "ana.perez",
      "nomina-directiva",
      confidentialPolicyId,
      "proyecto-apollo",
      confidentialTaskId,
      "nomina-consejo",
      confidentialDeniedTaskId,
      "acme-fusion",
    ]) {
      assert.equal(
        serialized.includes(sensitive),
        false,
        `La auditoría no debe conservar el dato confidencial arbitrario: ${sensitive}`,
      );
    }

    // Trazabilidad preservada: el mismo sujeto, la misma entidad (task y result) y la misma política
    // comparten referencias opacas estables dentro de la instancia.
    const taskReadAllow = snapshot.entries.find(
      (entry) =>
        entry.subjectKind === "operator" &&
        entry.action === "task.read" &&
        entry.allowed === true,
    );
    const resultReadAllow = snapshot.entries.find(
      (entry) =>
        entry.subjectKind === "operator" &&
        entry.action === "result.read" &&
        entry.allowed === true,
    );
    const taskReadDeny = snapshot.entries.find(
      (entry) =>
        entry.subjectKind === "operator" &&
        entry.action === "task.read" &&
        entry.allowed === false,
    );

    assert.ok(taskReadAllow !== undefined);
    assert.ok(resultReadAllow !== undefined);
    assert.ok(taskReadDeny !== undefined);

    assert.equal(taskReadAllow.subjectId, resultReadAllow.subjectId);
    assert.equal(taskReadAllow.subjectId, taskReadDeny.subjectId);
    assert.equal(taskReadAllow.resource.id, resultReadAllow.resource.id);
    assert.notEqual(taskReadAllow.resource.id, taskReadDeny.resource.id);
    assert.equal(taskReadAllow.policyId, resultReadAllow.policyId);
    assert.equal(taskReadDeny.policyId, undefined);

    // Clave efímera por instancia: dos registros distintos no producen el mismo digest para el mismo ID.
    const logA = new PermissionAuditLog();
    const logB = new PermissionAuditLog();
    const sampleDecision: PermissionDecision = {
      allowed: true,
      effect: "allow",
      reasonCode: "explicit-allow",
      reason: "ok",
      policyId: confidentialPolicyId,
      subjectId: confidentialSubject.id,
      action: "task.read",
      resource: { type: "task", id: confidentialTaskId },
      evaluatedAt: T0,
    };
    const entryA = logA.record(sampleDecision, "operator");
    const entryB = logB.record(sampleDecision, "operator");
    assert.notEqual(entryA.subjectId, entryB.subjectId);
    assert.notEqual(entryA.resource.id, entryB.resource.id);
    assert.notEqual(entryA.policyId, entryB.policyId);
  });

  it("distingue el alcance por operación y evita colisiones con identificadores all/new/singleton (0.4-B6)", async () => {
    const engine = createFixture([]);

    // 1. Creación sin id explícito -> singleton "new".
    engine.createTask(HOST_SUBJECT, { description: "Autogenerada sin id" });

    // 2. Entidades cuyos IDs colisionan con identificadores predefinidos ("all", "new", "execution", "permissions", "task").
    engine.registerProvider(HOST_SUBJECT, {
      id: "all",
      name: "Proveedor llamado all",
      async execute(task, agent) {
        return validSuccess(task.id, "ok-all", agent.id);
      },
    });
    engine.providerRegistry.get(HOST_SUBJECT, "all");
    engine.providerRegistry.list(HOST_SUBJECT);

    engine.registerAgent(HOST_SUBJECT, {
      id: "all",
      name: "Agente llamado all",
      providerId: "all",
      role: "worker",
      tier: "free",
      enabled: true,
    });
    engine.agentRegistry.get(HOST_SUBJECT, "all");
    engine.agentRegistry.list(HOST_SUBJECT);

    engine.createTask(HOST_SUBJECT, { id: "all", description: "Tarea llamada all" });
    engine.queueTask(HOST_SUBJECT, "all", "all");
    await engine.startTask(HOST_SUBJECT, "all");
    engine.getTask(HOST_SUBJECT, "all");
    engine.getResult(HOST_SUBJECT, "all");
    engine.taskRegistry.list(HOST_SUBJECT);

    engine.createTask(HOST_SUBJECT, { id: "new", description: "Tarea llamada new" });
    engine.queueTask(HOST_SUBJECT, "new", "all");
    await engine.startTask(HOST_SUBJECT, "new");
    engine.getTask(HOST_SUBJECT, "new");
    engine.getResult(HOST_SUBJECT, "new");

    engine.createTask(HOST_SUBJECT, {
      id: "execution",
      description: "Tarea llamada execution",
    });
    engine.cancelTask(HOST_SUBJECT, "execution");
    engine.getTask(HOST_SUBJECT, "permissions");
    engine.getTask(HOST_SUBJECT, "task");

    engine.subscribe(HOST_SUBJECT, () => {});
    engine.getExecutionState(HOST_SUBJECT);

    const entries = engine.auditLog.list(AUDITOR_SUBJECT);
    const opaqueEntityPattern = /^opaque:entity:[0-9a-f]{16}$/;

    // Colecciones y singletons predefinidos se clasifican correctamente y conservan su identificador seguro.
    for (const [action, expectedId] of [
      ["provider.list", "all"],
      ["agent.list", "all"],
      ["task.list", "all"],
    ] as const) {
      const entry = entries.find((item) => item.action === action);
      assert.ok(entry !== undefined, `Falta entrada para ${action}`);
      assert.equal(entry.resourceScope, "collection");
      assert.equal(entry.resource.id, expectedId);
    }

    for (const [action, expectedId] of [
      ["task.create", "new"],
      ["event.subscribe", "task"],
      ["system.read", "execution"],
      ["audit.read", "permissions"],
    ] as const) {
      const entry = entries.find(
        (item) => item.action === action && item.resourceScope === "singleton",
      );
      assert.ok(entry !== undefined, `Falta singleton para ${action}`);
      assert.equal(entry.resource.id, expectedId);
    }

    // Ninguna operación de entidad almacena "all", "new", "execution", "permissions" ni "task" en claro.
    const entityEntries = entries.filter(
      (entry) =>
        entry.action !== "provider.list" &&
        entry.action !== "agent.list" &&
        entry.action !== "task.list" &&
        entry.action !== "event.subscribe" &&
        entry.action !== "system.read" &&
        entry.action !== "audit.read" &&
        !(entry.action === "task.create" && entry.resourceScope === "singleton"),
    );
    assert.ok(entityEntries.length > 0);
    for (const entry of entityEntries) {
      assert.equal(
        entry.resourceScope,
        "entity",
        `La operación ${entry.action} sobre entidad debe clasificarse como entity`,
      );
      assert.match(
        entry.resource.id,
        opaqueEntityPattern,
        `La operación ${entry.action} no debe exponer resource.id en claro: ${entry.resource.id}`,
      );
    }

    // Correlación exacta task <-> result para las tareas con id "all" y "new".
    const taskEntityCreates = entries.filter(
      (entry) => entry.action === "task.create" && entry.resourceScope === "entity",
    );
    assert.equal(taskEntityCreates.length, 3); // "all", "new", "execution"
    const [allCreate, newCreate, execCreate] = taskEntityCreates;
    assert.ok(allCreate && newCreate && execCreate);

    const allResultRead = entries.find(
      (entry) =>
        entry.action === "result.read" &&
        entry.resource.id === allCreate.resource.id,
    );
    const newResultRead = entries.find(
      (entry) =>
        entry.action === "result.read" &&
        entry.resource.id === newCreate.resource.id,
    );
    const execCancel = entries.find(
      (entry) =>
        entry.action === "task.cancel" &&
        entry.resource.id === execCreate.resource.id,
    );
    assert.ok(allResultRead !== undefined);
    assert.ok(newResultRead !== undefined);
    assert.ok(execCancel !== undefined);
    assert.notEqual(allCreate.resource.id, newCreate.resource.id);
    assert.notEqual(newCreate.resource.id, execCreate.resource.id);

    // Validación estricta directa en PermissionAuditLog.record frente a alcances/tipos incompatibles.
    const log = new PermissionAuditLog();
    const makeDecision = (
      action: string,
      type: PermissionDecision["resource"]["type"],
      id: string,
    ): PermissionDecision => ({
      allowed: true,
      effect: "allow",
      reasonCode: "explicit-allow",
      reason: "ok",
      policyId: "allow-op",
      subjectId: "operator:test",
      action,
      resource: { type, id },
      evaluatedAt: T0,
    });

    // Positivo directo: task.read sobre "all" y "new" siempre produce entity opaco.
    const directReadAll = log.record(makeDecision("task.read", "task", "all"), "operator");
    const directResultAll = log.record(
      makeDecision("result.read", "result", "all"),
      "operator",
    );
    const directReadNew = log.record(makeDecision("task.read", "task", "new"), "operator");
    const directCreateExplicitNew = log.record(
      makeDecision("task.create", "task", "new"),
      "operator",
      "entity",
    );
    assert.equal(directReadAll.resourceScope, "entity");
    assert.equal(directResultAll.resourceScope, "entity");
    assert.equal(directReadAll.resource.id, directResultAll.resource.id);
    assert.equal(directReadNew.resourceScope, "entity");
    assert.equal(directCreateExplicitNew.resourceScope, "entity");
    assert.equal(directReadNew.resource.id, directCreateExplicitNew.resource.id);

    // Negativo directo: rechaza alcances, tipos o identificadores predefinidos incoherentes.
    const invalidScopeCases: Array<() => unknown> = [
      () => log.record(makeDecision("task.read", "task", "all"), "operator", "collection"),
      () => log.record(makeDecision("task.read", "task", "new"), "operator", "singleton"),
      () => log.record(makeDecision("task.list", "task", "all"), "operator", "entity"),
      () => log.record(makeDecision("task.list", "task", "custom"), "operator", "collection"),
      () => log.record(makeDecision("system.read", "system", "other"), "operator", "singleton"),
      () => log.record(makeDecision("task.create", "task", "custom"), "operator", "singleton"),
      () => log.record(makeDecision("task.create", "task", "all"), "operator", "collection"),
      () => log.record(makeDecision("task.read", "result", "task-1"), "operator", "entity"),
      () => log.record(makeDecision("task.read", "task", "task-1"), "operator", "bogus" as never),
    ];
    for (const invalidCall of invalidScopeCases) {
      assert.throws(invalidCall, TypeError);
    }
  });

  it("rechaza decisiones con categorías/acciones no predefinidas o incoherentes y descarta campos extra en PermissionAuditLog", () => {
    const log = new PermissionAuditLog();

    const validDecision: PermissionDecision = {
      allowed: true,
      effect: "allow",
      reasonCode: "explicit-allow",
      reason: "FREE_TEXT_REASON_MUST_NOT_BE_STORED",
      policyId: "allow-read",
      subjectId: "operator:auditor",
      action: "task.read",
      resource: { type: "task", id: "task-1" },
      evaluatedAt: T0,
    };

    const recorded = log.record(
      {
        ...validDecision,
        extraLeak: "SHOULD_BE_DROPPED",
      } as unknown as PermissionDecision,
      "operator",
    );
    assert.equal("reason" in recorded, false);
    assert.equal("extraLeak" in recorded, false);
    assert.equal(recorded.actionCategory, "read");
    assert.equal(recorded.resourceScope, "entity");

    const invalidCases: Array<() => unknown> = [
      // Acción no predefinida
      () =>
        log.record({ ...validDecision, action: "custom.unknown" }, "operator"),
      // Tipo de sujeto inválido
      () => log.record(validDecision, "admin" as never),
      // Tipo de recurso inválido
      () =>
        log.record(
          { ...validDecision, resource: { type: "secret" as never, id: "x" } },
          "operator",
        ),
      // Efecto incoherente con allowed
      () => log.record({ ...validDecision, allowed: false }, "operator"),
      // Allow con reasonCode incorrecto
      () =>
        log.record(
          {
            allowed: true,
            effect: "allow",
            reasonCode: "default-deny",
            reason: "bad",
            subjectId: "operator:auditor",
            action: "task.read",
            resource: { type: "task", id: "task-1" },
            evaluatedAt: T0,
          },
          "operator",
        ),
      // default-deny con policyId
      () =>
        log.record(
          {
            ...validDecision,
            allowed: false,
            effect: "deny",
            reasonCode: "default-deny",
            policyId: "should-not-exist",
          },
          "operator",
        ),
      // explicit-allow sin policyId
      () =>
        log.record(
          {
            allowed: true,
            effect: "allow",
            reasonCode: "explicit-allow",
            reason: "ok",
            subjectId: "operator:auditor",
            action: "task.read",
            resource: { type: "task", id: "task-1" },
            evaluatedAt: T0,
          },
          "operator",
        ),
      // Timestamp no ISO UTC
      () => log.record({ ...validDecision, evaluatedAt: "not-a-date" }, "operator"),
    ];

    for (const invalidCall of invalidCases) {
      assert.throws(invalidCall, TypeError);
    }
  });
});
