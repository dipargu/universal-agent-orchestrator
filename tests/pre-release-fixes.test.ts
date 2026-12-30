import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  AcpProvider,
  EngineBusyError,
  LIVE_SMOKE_CONFIRMATION_PHRASE,
  LOCAL_OPERATOR_SUBJECT,
  LOCAL_SYSTEM_SUBJECT,
  PermissionDeniedError,
  PermissionEngine,
  TaskEngine,
  createControlCenterServer,
  createDefaultOperatorPolicies,
  type Agent,
  type ControlCenterStateResponse,
  type Provider,
  type Task,
  type TaskResult,
} from "../src/index.js";
import { BrowserSimulatedProvider, BrowserWorkspaceEngine } from "../src/browser/index.js";
import {
  AGENT_SUBJECT,
  HOST_SUBJECT,
  TEST_CLOCK,
  createTestPermissions,
} from "./support/permissions.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, HERE.includes("dist-test") ? path.join("..", "..") : "..");
const FAKE_SERVER = path.join(REPO_ROOT, "tests", "support", "fake-acp-server.mjs");

interface Res {
  readonly statusCode: number;
  readonly body: string;
}

function request(
  port: number,
  method: string,
  reqPath: string,
  auth: Readonly<Record<string, string>>,
  body?: unknown,
): Promise<Res> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path: reqPath,
        headers: {
          Host: `127.0.0.1:${port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () =>
          resolve({ statusCode: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }),
        );
      },
    );
    req.on("error", reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

async function waitFor(check: () => Promise<boolean> | boolean, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error("Timed out waiting for condition.");
}

function deferred<T>() {
  let resolve!: (v: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const AGENT: Agent = Object.freeze({
  id: "worker",
  name: "Worker",
  providerId: "p",
  role: "worker",
  tier: "free",
  enabled: true,
});

describe("Pre-release fix 1 — execution slot recovery with default Control Center policies", () => {
  function hangingEngine(extra: readonly import("../src/index.js").Policy[] = []): TaskEngine {
    const engine = new TaskEngine({
      permissions: new PermissionEngine({ policies: [...createDefaultOperatorPolicies(), ...extra] }),
      executionTimeoutMs: 40,
    });
    const hang: Provider = { id: "hang", name: "Hang", execute: () => new Promise<TaskResult>(() => {}) };
    engine.registerProvider(LOCAL_SYSTEM_SUBJECT, hang, { provenance: "simulated" });
    engine.registerAgent(LOCAL_SYSTEM_SUBJECT, { ...AGENT, id: "hang-agent", providerId: "hang" });
    return engine;
  }

  async function drain(engine: TaskEngine) {
    const server = createControlCenterServer({
      port: 0,
      engine,
      providerProvenance: new Map([["hang", "simulated"]]),
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();
    const created = await request(addr.port, "POST", "/api/tasks", auth, {
      agentId: "hang-agent",
      description: "hangs",
      autoStart: true,
    });
    assert.equal(created.statusCode, 201);
    await waitFor(() => engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase === "draining");
    return { server, addr, auth };
  }

  it("lets the default operator recover a draining slot", async () => {
    const engine = hangingEngine();
    const { server, addr, auth } = await drain(engine);
    try {
      const res = await request(addr.port, "POST", "/api/execution/recover", auth, {});
      assert.equal(res.statusCode, 200);
      assert.equal(engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase, "idle");
    } finally {
      await server.stop();
    }
  });

  it("still honours an explicit deny on system.recover", async () => {
    const engine = hangingEngine([
      {
        id: "deny-recover",
        effect: "deny",
        subjects: [LOCAL_OPERATOR_SUBJECT.id],
        actions: ["system.recover"],
        resources: ["system:execution"],
      },
    ]);
    const { server, addr, auth } = await drain(engine);
    try {
      const res = await request(addr.port, "POST", "/api/execution/recover", auth, {});
      assert.equal(res.statusCode, 403);
      assert.equal(engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase, "draining");
    } finally {
      await server.stop();
    }
  });

  it("denies recovery to subjects the default policies do not authorize", () => {
    const engine = hangingEngine();
    assert.throws(() => engine.recoverExecutionSlot(AGENT_SUBJECT), PermissionDeniedError);
    assert.throws(
      () => engine.recoverExecutionSlot({ id: "operator:other", kind: "operator" }),
      PermissionDeniedError,
    );
  });

  it("refuses recovery while a live runner has not confirmed termination", async () => {
    const gate = deferred<{ ok: boolean; report: Record<string, unknown> }>();
    const server = createControlCenterServer({
      port: 0,
      platform: "linux",
      liveSmokeEnabled: true,
      liveSmokeRunner: () => gate.promise,
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();
    try {
      const prep = await request(addr.port, "POST", "/api/live/smoke/prepare", auth, {});
      const { confirmationToken } = JSON.parse(prep.body) as { confirmationToken: string };
      const start = await request(addr.port, "POST", "/api/live/smoke", auth, {
        authorizeLiveExecution: true,
        confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        confirmationToken,
      });
      assert.equal(start.statusCode, 202);
      const taskId = (JSON.parse(start.body) as { task: { id: string } }).task.id;
      assert.equal((await request(addr.port, "POST", `/api/tasks/${taskId}/cancel`, auth, {})).statusCode, 200);

      const recover = await request(addr.port, "POST", "/api/execution/recover", auth, {});
      assert.equal(recover.statusCode, 409);
      assert.ok(recover.body.includes("live_settlement_unconfirmed"));
      const state = JSON.parse((await request(addr.port, "GET", "/api/state", auth)).body) as ControlCenterStateResponse;
      assert.equal(state.liveCapability.available, false);

      gate.resolve({
        ok: true,
        report: {
          processSettled: true,
          unsettledShutdown: false,
          providerSettled: true,
          orphanedExecutions: 0,
          executionPhase: "idle",
        },
      });
      await waitFor(async () => {
        const s = JSON.parse((await request(addr.port, "GET", "/api/state", auth)).body) as ControlCenterStateResponse;
        return s.executionState.phase === "idle" && s.liveCapability.available;
      });
    } finally {
      gate.resolve({ ok: true, report: { processSettled: true } });
      await server.stop();
    }
  });

  it("blocks recovery of custom real providers while termination is unconfirmed and preserves authorization checks", async () => {
    const engine = new TaskEngine({
      permissions: new PermissionEngine({ policies: createDefaultOperatorPolicies() }),
      executionTimeoutMs: 40,
    });
    const realHang: Provider = { id: "real-hang", name: "Real Hang", execute: () => new Promise<TaskResult>(() => {}) };
    engine.registerProvider(LOCAL_SYSTEM_SUBJECT, realHang, { provenance: "real" });
    engine.registerAgent(LOCAL_SYSTEM_SUBJECT, { ...AGENT, id: "real-agent", providerId: "real-hang" });
    const t = engine.createTask(LOCAL_OPERATOR_SUBJECT, { description: "real hang" });
    engine.queueTask(LOCAL_OPERATOR_SUBJECT, t.id, "real-agent");
    const run = engine.startTask(LOCAL_OPERATOR_SUBJECT, t.id);
    await waitFor(() => engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase === "draining");
    assert.equal((await run).error?.code, "execution_timeout");

    const server = createControlCenterServer({
      port: 0,
      engine,
      providerProvenance: new Map([["real-hang", "real"]]),
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();
    try {
      const res = await request(addr.port, "POST", "/api/execution/recover", auth, {});
      assert.equal(res.statusCode, 409);
      assert.ok(res.body.includes("live_settlement_unconfirmed"));
      assert.equal(engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase, "draining");
    } finally {
      await server.stop();
    }

    // Without task.read, draining task identity cannot be bypassed and returns 403.
    const blindPolicies = [
      {
        id: "allow-bootstrap",
        effect: "allow" as const,
        subjects: [LOCAL_SYSTEM_SUBJECT.id],
        actions: ["provider.register", "agent.register", "task.create", "task.queue", "task.start"],
        resources: ["*"],
      },
      {
        id: "allow-blind-recover",
        effect: "allow" as const,
        subjects: [LOCAL_OPERATOR_SUBJECT.id],
        actions: ["system.read", "system.recover"],
        resources: ["system:execution"],
      },
    ];
    const blindEngine = new TaskEngine({
      permissions: new PermissionEngine({ policies: blindPolicies }),
      executionTimeoutMs: 40,
    });
    blindEngine.registerProvider(LOCAL_SYSTEM_SUBJECT, realHang, { provenance: "real" });
    blindEngine.registerAgent(LOCAL_SYSTEM_SUBJECT, { ...AGENT, id: "real-agent", providerId: "real-hang" });
    const bt = blindEngine.createTask(LOCAL_SYSTEM_SUBJECT, { description: "blind real hang" });
    blindEngine.queueTask(LOCAL_SYSTEM_SUBJECT, bt.id, "real-agent");
    void blindEngine.startTask(LOCAL_SYSTEM_SUBJECT, bt.id);
    await waitFor(() => blindEngine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase === "draining");

    const blindServer = createControlCenterServer({
      port: 0,
      engine: blindEngine,
      providerProvenance: new Map([["real-hang", "real"]]),
    });
    const bAddr = await blindServer.start();
    const bAuth = blindServer.getAuthHeaders();
    try {
      const res = await request(bAddr.port, "POST", "/api/execution/recover", bAuth, {});
      assert.equal(res.statusCode, 403);
      assert.ok(res.body.includes("permission_denied"));
      assert.equal(blindEngine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase, "draining");
    } finally {
      await blindServer.stop();
    }
  });
});

describe("Pre-release fix 3 — ACP global deadline vs per-request timeout", () => {
  it("reports acp_timeout when a request timer fires just before the global timer", async (t) => {
    const realNow = performance.now.bind(performance);
    let calls = 0;
    // The first call fixes the deadline; later calls look 50 ms ahead so the
    // request timer is armed earlier than the global timer.
    t.mock.method(performance, "now", () => (calls++ === 0 ? realNow() : realNow() + 50));
    const provider = new AcpProvider({
      id: "acp-race",
      executable: process.execPath,
      args: [FAKE_SERVER, "hang-init"],
      cwd: os.tmpdir(),
      authorized: true,
      clock: () => TEST_CLOCK,
      timeoutMs: 300,
      shutdownGraceMs: 200,
    });
    const task: Task = Object.freeze({
      id: "t",
      description: "x",
      priority: "normal",
      status: "running",
      assignedAgentId: AGENT.id,
      createdAt: TEST_CLOCK,
    });
    const result = await provider.execute(task, AGENT);
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "acp_timeout");
    assert.equal(provider.invocations[0]?.errorCode, "acp_timeout");
    assert.equal(provider.invocations[0]?.processSettled, true);
  });

  it("preserves external cancellation without misclassifying it as timeout", async () => {
    const provider = new AcpProvider({
      id: "acp-cancel",
      executable: process.execPath,
      args: [FAKE_SERVER, "hang-init"],
      cwd: os.tmpdir(),
      authorized: true,
      clock: () => TEST_CLOCK,
      timeoutMs: 2_000,
      shutdownGraceMs: 200,
    });
    const ac = new AbortController();
    const task: Task = Object.freeze({
      id: "t-cancel",
      description: "x",
      priority: "normal",
      status: "running",
      assignedAgentId: AGENT.id,
      createdAt: TEST_CLOCK,
    });
    setTimeout(() => ac.abort(), 40);
    const result = await provider.execute(task, AGENT, { signal: ac.signal });
    assert.equal(result.status, "cancelled");
    assert.equal(result.output, null);
    assert.equal(result.error, null);
    assert.equal(provider.invocations[0]?.outcome, "cancelled");
    assert.equal(provider.invocations[0]?.errorCode, null);
    assert.equal(provider.invocations[0]?.processSettled, true);
  });

  it("preserves protocol errors without remapping them to acp_timeout", async () => {
    const provider = new AcpProvider({
      id: "acp-proto",
      executable: process.execPath,
      args: [FAKE_SERVER, "incompatible-version"],
      cwd: os.tmpdir(),
      authorized: true,
      clock: () => TEST_CLOCK,
      timeoutMs: 2_000,
      shutdownGraceMs: 200,
    });
    const task: Task = Object.freeze({
      id: "t-proto",
      description: "x",
      priority: "normal",
      status: "running",
      assignedAgentId: AGENT.id,
      createdAt: TEST_CLOCK,
    });
    const result = await provider.execute(task, AGENT);
    assert.equal(result.status, "failed");
    assert.equal(result.output, null);
    assert.equal(result.error?.code, "acp_incompatible_protocol_version");
    assert.equal(provider.invocations[0]?.errorCode, "acp_incompatible_protocol_version");
    assert.equal(provider.invocations[0]?.processSettled, true);
  });
});

describe("Pre-release fix 4 — BrowserSimulatedProvider cancelled result contract", () => {
  it("returns output null and error null when aborted before or during execution", async () => {
    const provider = new BrowserSimulatedProvider({ delayMs: 50, clock: () => TEST_CLOCK });
    const ac = new AbortController();
    ac.abort();
    const task: Task = Object.freeze({
      id: "t",
      description: "x",
      priority: "normal",
      status: "running",
      assignedAgentId: AGENT.id,
      createdAt: TEST_CLOCK,
    });
    const result = await provider.execute(task, AGENT, { signal: ac.signal });
    assert.equal(result.status, "cancelled");
    assert.equal(result.output, null);
    assert.equal(result.error, null);
    assert.equal(provider.getInvocations()[0]?.outcome, "cancelled");

    const midAbort = new AbortController();
    setTimeout(() => midAbort.abort(), 15);
    const midResult = await provider.execute(task, AGENT, { signal: midAbort.signal });
    assert.equal(midResult.status, "cancelled");
    assert.equal(midResult.output, null);
    assert.equal(midResult.error, null);
    assert.equal(provider.getInvocations()[1]?.outcome, "cancelled");
  });
});

describe("Pre-release fix 5 — cancelTask with a non-cooperative provider", () => {
  it("materializes cancelled result synchronously, resolves startTask once without orphan timers, and keeps slot draining", async () => {
    const gate = deferred<TaskResult>();
    const provider: Provider = { id: "p", name: "Stubborn", execute: () => gate.promise };
    const engine = new TaskEngine({ permissions: createTestPermissions(), clock: () => TEST_CLOCK });
    engine.registerProvider(HOST_SUBJECT, provider);
    engine.registerAgent(HOST_SUBJECT, AGENT);
    const events: string[] = [];
    engine.subscribe(HOST_SUBJECT, (e) => void events.push(e.type));
    for (const id of ["a", "b"]) {
      engine.createTask(HOST_SUBJECT, { id, description: id });
      engine.queueTask(HOST_SUBJECT, id, AGENT.id);
    }

    let settlements = 0;
    let settledWith: TaskResult | undefined;
    const run = engine.startTask(HOST_SUBJECT, "a").then((r) => {
      settlements += 1;
      settledWith = r;
      return r;
    });
    engine.cancelTask(HOST_SUBJECT, "a");

    // Result must already exist synchronously right after cancelTask returns.
    const immediateResult = engine.getResult(HOST_SUBJECT, "a");
    assert.equal(immediateResult?.status, "cancelled");
    assert.equal(immediateResult?.output, null);
    assert.equal(immediateResult?.error, null);

    await run;
    assert.equal(settlements, 1);

    assert.equal(settledWith?.status, "cancelled");
    assert.equal(settledWith?.output, null);
    assert.equal(settledWith?.error, null);
    const state = engine.getExecutionState(HOST_SUBJECT);
    assert.equal(state.phase, "draining");
    assert.equal(state.busy, true);
    assert.equal(state.providerSettled, false);
    await assert.rejects(() => engine.startTask(HOST_SUBJECT, "b"), EngineBusyError);

    gate.resolve({
      taskId: "a",
      agentId: AGENT.id,
      status: "succeeded",
      output: "late",
      error: null,
      startedAt: TEST_CLOCK,
      finishedAt: TEST_CLOCK,
    });
    await waitFor(() => engine.getExecutionState(HOST_SUBJECT).phase === "idle");
    assert.equal(settlements, 1);
    assert.equal(engine.getResult(HOST_SUBJECT, "a")?.status, "cancelled");
    assert.equal(events.filter((e) => e === "task.cancelled").length, 1);
    assert.equal(events.includes("task.succeeded"), false);
  });

  it("leaves no pending promise or orphan timer when the provider never settles and the slot is recovered", async () => {
    const provider: Provider = { id: "p", name: "Never", execute: () => new Promise<TaskResult>(() => {}) };
    const engine = new TaskEngine({ permissions: createTestPermissions(), clock: () => TEST_CLOCK });
    engine.registerProvider(HOST_SUBJECT, provider);
    engine.registerAgent(HOST_SUBJECT, AGENT);
    engine.createTask(HOST_SUBJECT, { id: "a", description: "a" });
    engine.queueTask(HOST_SUBJECT, "a", AGENT.id);
    const getActiveTimeouts = () =>
      (process as unknown as { _getActiveHandles?: () => unknown[] })
        ._getActiveHandles?.()
        .filter((h) => h?.constructor?.name === "Timeout").length ?? 0;
    const before = getActiveTimeouts();
    const run = engine.startTask(HOST_SUBJECT, "a");
    engine.cancelTask(HOST_SUBJECT, "a");
    assert.equal(engine.getResult(HOST_SUBJECT, "a")?.status, "cancelled");
    const recovery = engine.recoverExecutionSlot(HOST_SUBJECT);
    assert.equal(recovery.recovered, true);
    assert.equal(getActiveTimeouts(), before);
    assert.equal((await run).status, "cancelled");
    assert.equal(engine.getExecutionState(HOST_SUBJECT).phase, "idle");
    assert.equal(engine.getExecutionState(HOST_SUBJECT).orphanedExecutions, 1);
  });
  it("cancelling inside task.started listener does not arm an orphan timer or invoke the provider", async () => {
    let providerCalls = 0;
    const provider: Provider = {
      id: "p",
      name: "Stubborn",
      execute: () => {
        providerCalls += 1;
        return new Promise<TaskResult>(() => {});
      },
    };
    const engine = new TaskEngine({ permissions: createTestPermissions(), clock: () => TEST_CLOCK });
    engine.registerProvider(HOST_SUBJECT, provider);
    engine.registerAgent(HOST_SUBJECT, AGENT);
    engine.createTask(HOST_SUBJECT, { id: "a", description: "a" });
    engine.queueTask(HOST_SUBJECT, "a", AGENT.id);
    engine.subscribe(HOST_SUBJECT, (ev) => {
      if (ev.type === "task.started" && ev.taskId === "a") {
        engine.cancelTask(HOST_SUBJECT, "a");
      }
    });

    const getActiveTimeouts = () =>
      (process as unknown as { _getActiveHandles?: () => unknown[] })
        ._getActiveHandles?.()
        .filter((h) => h?.constructor?.name === "Timeout").length ?? 0;
    const before = getActiveTimeouts();
    const res = await engine.startTask(HOST_SUBJECT, "a");
    assert.equal(res.status, "cancelled");
    assert.equal(providerCalls, 0);
    assert.equal(getActiveTimeouts(), before);
    assert.equal(engine.getResult(HOST_SUBJECT, "a")?.status, "cancelled");
    assert.equal(engine.getExecutionState(HOST_SUBJECT).phase, "idle");
  });
});

describe("Pre-release fix 6 — live runner containment keeps the lock without proof of termination", () => {
  it("stays blocked after the runner throws", async () => {
    const server = createControlCenterServer({
      port: 0,
      platform: "linux",
      liveSmokeEnabled: true,
      liveSmokeRunner: () => Promise.reject(new Error("runner crashed")),
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();
    try {
      const prep = await request(addr.port, "POST", "/api/live/smoke/prepare", auth, {});
      const { confirmationToken } = JSON.parse(prep.body) as { confirmationToken: string };
      const run = await request(addr.port, "POST", "/api/live/smoke", auth, {
        authorizeLiveExecution: true,
        confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        confirmationToken,
      });
      assert.ok(run.statusCode === 502 || run.statusCode === 202);
      await waitFor(() => server.engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase === "idle");

      const state = JSON.parse((await request(addr.port, "GET", "/api/state", auth)).body) as ControlCenterStateResponse;
      assert.equal(state.liveCapability.available, false);
      const again = await request(addr.port, "POST", "/api/live/smoke/prepare", auth, {});
      assert.equal(again.statusCode, 409);
      const recover = await request(addr.port, "POST", "/api/execution/recover", auth, {});
      assert.equal(recover.statusCode, 409);
    } finally {
      await server.stop();
    }
  });

  it("stays blocked when runner resolves without processSettled or with containment violations", async () => {
    const badReports: readonly Record<string, unknown>[] = [
      {},
      { processSettled: false, unsettledShutdown: true },
      { processSettled: true, unsettledShutdown: true },
      { processSettled: true, providerSettled: false },
      { processSettled: true, orphanedExecutions: 1 },
      { processSettled: true, executionPhase: "draining" },
    ];
    for (const report of badReports) {
      const server = createControlCenterServer({
        port: 0,
        platform: "linux",
        liveSmokeEnabled: true,
        liveSmokeRunner: async () => ({ ok: true, report }),
      });
      const addr = await server.start();
      const auth = server.getAuthHeaders();
      try {
        const prep = await request(addr.port, "POST", "/api/live/smoke/prepare", auth, {});
        const { confirmationToken } = JSON.parse(prep.body) as { confirmationToken: string };
        const run = await request(addr.port, "POST", "/api/live/smoke", auth, {
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
          confirmationToken,
        });
        assert.ok(run.statusCode === 502 || run.statusCode === 202);
        await waitFor(() => server.engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase === "idle");

        const state = JSON.parse((await request(addr.port, "GET", "/api/state", auth)).body) as ControlCenterStateResponse;
        assert.equal(state.liveCapability.available, false);
        assert.equal(state.tasks.at(-1)?.result?.status, "failed");
        assert.equal(state.tasks.at(-1)?.result?.error?.code, "live_settlement_unconfirmed");
        assert.equal((await request(addr.port, "POST", "/api/live/smoke/prepare", auth, {})).statusCode, 409);
        assert.equal((await request(addr.port, "POST", "/api/execution/recover", auth, {})).statusCode, 409);
      } finally {
        await server.stop();
      }
    }
  });
});

describe("Pre-release fix 7 — EfficiencyLog saturation", () => {
  it("rejects the 1001st task before creation without leaving pending, cancelled, or partially committed state", async () => {
    const ws = new BrowserWorkspaceEngine({ preset: "empty", providerDelayMs: 0 });
    const engine = ws.getEngine();
    const operator = ws.getOperatorSubject();
    ws.addAgent({ name: "Writer", specialty: "Tests" });
    const agentId = ws.getSnapshot().agents.find((a) => a.id !== "orchestrator")!.id;
    const ctx = ws.publishContext({
      id: "spec",
      title: "Spec",
      text: "Shared spec",
      actorAgentId: agentId,
    });
    assert.equal(ctx.ok, true);

    for (let i = 0; i < 1_000; i++) {
      const res = await ws.createTask({ description: `task ${i}`, agentId, autoStart: false });
      assert.equal(res.ok, true, `task ${i} should succeed`);
    }

    const observedEvents: string[] = [];
    const unsubTask = engine.subscribe(operator, (ev) => void observedEvents.push(ev.type));
    const unsubCtx = engine.subscribeContext(operator, (ev) => void observedEvents.push(ev.type));

    const failure = await ws.createTask({
      description: "task 1000",
      agentId,
      contextRefs: [{ scopeId: "workspace", contextId: "spec", version: 1 }],
      autoStart: false,
    });
    unsubTask();
    unsubCtx();
    assert.equal(failure.ok, false, "the 1001st task must be rejected");
    assert.match(failure.reason, /limit/i);
    assert.deepEqual(observedEvents, []);

    const tasks = engine.taskRegistry.list(operator);
    assert.equal(tasks.length, 1_000);
    assert.equal(tasks.filter((t) => t.status === "pending").length, 0);
    assert.equal(tasks.filter((t) => t.status === "cancelled").length, 0);
    assert.equal(tasks.filter((t) => t.status === "queued").length, 1_000);
    assert.equal(
      engine.getEfficiencySummary(operator, tasks.slice(-256).map((t) => t.id)).cancelledWithoutInvocation,
      0,
    );

    // Resetting the workspace clears the counter and restores task creation capacity.
    ws.reset("empty");
    ws.addAgent({ name: "Writer", specialty: "Tests" });
    const resetAgentId = ws.getSnapshot().agents.find((a) => a.id !== "orchestrator")!.id;
    const afterReset = await ws.createTask({ description: "fresh task", agentId: resetAgentId, autoStart: false });
    assert.equal(afterReset.ok, true);
  });

  it("reflects EfficiencyLog saturation caused by direct engine.classifyTaskEffect() calls and enforces permissions", async () => {
    const ws = new BrowserWorkspaceEngine({ preset: "empty", providerDelayMs: 0 });
    const engine = ws.getEngine();
    const operator = ws.getOperatorSubject();
    ws.addAgent({ name: "Writer", specialty: "Tests" });
    const agentId = ws.getSnapshot().agents.find((a) => a.id !== "orchestrator")!.id;
    const ctx = ws.publishContext({
      id: "direct-spec",
      title: "Direct Spec",
      text: "Shared spec",
      actorAgentId: agentId,
    });
    assert.equal(ctx.ok, true);

    assert.equal(engine.canClassifyTaskEffect(operator), true);
    assert.throws(() => engine.canClassifyTaskEffect(AGENT_SUBJECT), PermissionDeniedError);
    assert.throws(
      () => engine.canClassifyTaskEffect({ id: "operator:other", kind: "operator" }),
      PermissionDeniedError,
    );

    // Saturate EfficiencyLog directly through TaskEngine, bypassing BrowserWorkspaceEngine.createTask().
    for (let i = 0; i < 1_000; i++) {
      const t = engine.createTask(operator, { description: `direct ${i}` });
      engine.classifyTaskEffect(operator, t.id, "pure_query");
    }
    assert.equal(engine.canClassifyTaskEffect(operator), false);

    const observedEvents: string[] = [];
    const unsubTask = engine.subscribe(operator, (ev) => void observedEvents.push(ev.type));
    const unsubCtx = engine.subscribeContext(operator, (ev) => void observedEvents.push(ev.type));

    const failure = await ws.createTask({
      description: "workspace task after direct saturation",
      agentId,
      contextRefs: [{ scopeId: "workspace", contextId: "direct-spec", version: 1 }],
      autoStart: false,
    });
    unsubTask();
    unsubCtx();

    assert.equal(failure.ok, false);
    assert.match(failure.reason, /limit/i);
    assert.deepEqual(observedEvents, []);

    const tasks = engine.taskRegistry.list(operator);
    assert.equal(tasks.length, 1_000);
    assert.equal(tasks.filter((t) => t.status === "cancelled").length, 0);
    assert.equal(
      engine.getEfficiencySummary(operator, tasks.slice(-256).map((t) => t.id)).cancelledWithoutInvocation,
      0,
    );
  });
});
