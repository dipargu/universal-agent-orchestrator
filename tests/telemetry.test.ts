import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { describe, it } from "node:test";
import {
  MockProvider, PermissionDeniedError, TaskEngine,
  type Policy, type Provider, type TaskEngineOptions, type TaskResult,
} from "../src/index.js";
import { aggregateExecutions, measureIntervals, TelemetryLog } from "../src/core/telemetry.js";
import {
  AGENT_SUBJECT as reader, createTestPermissions, HOST_SUBJECT as host, TEST_CLOCK as utc,
} from "./support/permissions.js";

const usage = { inputTokens: 0, outputTokens: 7 };
const secret = "sk-abcdefghijklmnopqrst";
const agent = {
  id: "worker", name: "Worker", role: "worker", tier: "free", enabled: true,
} as const;

function setup(provider: Provider = new MockProvider(), options: Partial<TaskEngineOptions> = {}) {
  const engine = new TaskEngine({ permissions: createTestPermissions(), clock: () => utc, ...options });
  engine.registerProvider(host, provider);
  engine.registerAgent(host, { ...agent, providerId: provider.id });
  return engine;
}

function queue(engine: TaskEngine, id = "task", agentId = "worker") {
  engine.createTask(host, { id, description: secret, metadata: { prompt: secret } });
  engine.queueTask(host, id, agentId);
}

function result(taskId = "task"): TaskResult {
  return {
    taskId, agentId: agent.id, startedAt: utc, finishedAt: utc,
    status: "succeeded", output: secret, error: null, usage,
  };
}

function adapter(execute: Provider["execute"]): Provider {
  return { id: "mock", name: "Mock Provider", execute };
}

const allow: Policy = {
  id: "read", effect: "allow", subjects: [reader.id], actions: ["*"], resources: ["*"],
};

function restricted(resources: string[], actions = ["*"]) {
  return createTestPermissions([allow, { ...allow, id: "deny", effect: "deny", resources, actions }]);
}

describe("Trusted telemetry", () => {
  it("uses runtime ticks across calendar jumps and separates simulated usage from activity", async t => {
    let now = 0;
    let calendar = utc;
    t.mock.method(performance, "now", () => now);
    const engine = setup(new MockProvider({
      id: "custom", defaultResponse: { kind: "success", output: secret, usage },
    }), { clock: () => calendar });
    engine.createTask(host, { id: "task", description: secret });
    now = 3;
    engine.queueTask(host, "task", agent.id);
    calendar = "2030-01-01T00:00:00Z";
    now = 10;
    const run = engine.startTask(host, "task");
    const open = engine.getTaskTelemetry(host, "task")!;
    assert.equal(open.coverage, "incomplete");
    assert.equal(open.executionMs, "unknown");
    assert.equal(open.lifetimeMs, "unknown");
    calendar = utc;
    now = 25;
    await run;
    const data = engine.getTaskTelemetry(host, "task")!;
    assert.equal(data.coverage, "complete");
    assert.equal(data.lifetimeMs, 25);
    assert.equal(data.queueMs, 7);
    assert.equal(data.executionMs, 15);
    assert.equal(data.status, "succeeded");
    assert.equal(data.providerId, "custom");
    assert.equal(data.simulated, true);
    assert.deepEqual(data.usage, usage);
    assert.equal(data.usageSource, "simulated");
    assert.deepEqual([data.activityMs, data.cost, data.quota], ["unknown", "unknown", "unknown"]);
    assert.deepEqual(data.observations.map(p => p.phase),
      ["created", "queued", "started", "invoked", "settled", "terminal"]);
    assert.equal(data.observations[0]?.timestamp, utc);
    assert.equal(open.observations.length, 4);
    assert.ok(!JSON.stringify(data).includes(secret));
    for (const value of [data, data.usage, data.observations, ...data.observations]) {
      assert.ok(Object.isFrozen(value));
    }
  });

  it("uses registered identity and validated declarations even when the adapter is named mock", async () => {
    const engine = setup(adapter(async () => ({ ...result(), simulated: true })));
    queue(engine);
    await engine.startTask(host, "task");
    const data = engine.getTaskTelemetry(host, "task")!;
    assert.equal(data.simulated, false);
    assert.equal(data.usageSource, "declared");
    assert.deepEqual(data.usage, usage);
    assert.equal(engine.getTaskTelemetry(host, "absent"), undefined);
    assert.ok(!JSON.stringify(data).includes(secret));
  });

  it("rejects mismatched identities and unsafe usage without crediting tokens", async () => {
    for (const change of [
      { taskId: "absent" }, { agentId: "other" }, { providerId: "other" },
      ...[-1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1].map(inputTokens =>
        ({ usage: { ...usage, inputTokens } })),
      { usage: { ...usage, [secret]: 1 } }, { output: null },
    ]) {
      const engine = setup(adapter(async () => ({ ...result(), ...change })));
      queue(engine);
      assert.equal((await engine.startTask(host, "task")).error?.code, "invalid_result");
      const data = engine.getTaskTelemetry(host, "task")!;
      assert.equal(data.usage, "unknown");
      assert.equal(data.observations.at(-1)?.reason, "invalid_result");
      assert.ok(!JSON.stringify(data).includes(secret));
    }
  });

  it("counts two equal results once each, including controlled failure and known zero", async () => {
    const engine = setup(new MockProvider({ responses: [
      { kind: "success", usage }, { kind: "failure", usage }, { kind: "exception" },
    ] }));
    for (const id of ["a", "b", "c"]) {
      queue(engine, id);
      await engine.startTask(host, id);
    }
    const before = engine.getExecutionMetrics(host, ["a", "b"]);
    const summary = before.agents[0]!;
    assert.equal(summary.tasks, 2);
    assert.equal(summary.completed, 2);
    assert.equal(summary.simulated, true);
    assert.equal(before.includesSimulations, true);
    assert.deepEqual(summary.usage, { inputTokens: 0, outputTokens: 14 });
    assert.ok(Object.isFrozen(before) && Object.isFrozen(summary) && Object.isFrozen(summary.usage));
    await assert.rejects(engine.startTask(host, "b"));
    assert.throws(() => engine.cancelTask(host, "a"));
    assert.deepEqual(engine.getExecutionMetrics(host, ["a", "a", "b", "b"]), before);
    assert.equal(engine.getExecutionMetrics(host, ["a", "c"]).agents[0]?.usage, "unknown");
    assert.equal(engine.getTaskTelemetry(host, "c")?.observations.at(-1)?.reason, "provider_error");
  });

  it("ignores a second settlement and refuses unsafe token sums", async () => {
    const engine = setup(adapter(task => new Promise(resolve => {
      resolve({ ...result(task.id), usage: { ...usage, inputTokens: Number.MAX_SAFE_INTEGER } });
      resolve(result(task.id));
    })));
    for (const id of ["first", "second"]) {
      queue(engine, id);
      await engine.startTask(host, id);
      const data = engine.getTaskTelemetry(host, id)!;
      assert.equal(data.observations.filter(p => p.phase === "terminal").length, 1);
      assert.deepEqual(data.usage, { inputTokens: Number.MAX_SAFE_INTEGER, outputTokens: 7 });
    }
    assert.equal(engine.getExecutionMetrics(host, ["first", "second"]).agents[0]?.usage, "unknown");
  });

  it("detects conflicting replays without overwriting the first terminal fact", t => {
    t.mock.method(performance, "now", () => 1);
    const log = new TelemetryLog(1);
    log.observe("a", "created", utc);
    log.observe("a", "terminal", utc, "system", "completed");
    const original = log.snapshot("a");
    log.observe("a", "terminal", utc, "system", "completed");
    log.observe("b", "created", utc);
    assert.deepEqual(log.snapshot("a"), original);
    assert.equal(log.snapshot("b").timing.coverage, "incomplete");
    log.observe("a", "terminal", utc, "system", "timeout");
    assert.equal(log.snapshot("a").timing.coverage, "conflict");
    assert.deepEqual(log.snapshot("a").timing.observations, original.timing.observations);
  });

  it("keeps bounded retention without eviction, double counting or lost task state", async () => {
    for (const maxTelemetryTasks of [0, -1, 1.5, 10_001, NaN]) {
      assert.throws(() => setup(undefined, { maxTelemetryTasks }), TypeError);
    }
    const engine = setup(new MockProvider({ defaultResponse: { kind: "success", usage } }),
      { maxTelemetryTasks: 1 });
    queue(engine, "a");
    queue(engine, "b");
    for (const id of ["a", "b"]) await engine.startTask(host, id);
    assert.equal(engine.getTaskTelemetry(host, "a")?.coverage, "complete");
    const lost = engine.getTaskTelemetry(host, "b")!;
    assert.equal(lost.status, "succeeded");
    assert.equal(lost.coverage, "incomplete");
    assert.equal(lost.executionMs, "unknown");
    assert.deepEqual(lost.observations, []);
    const metrics = engine.getExecutionMetrics(host, ["a", "b", "b"]);
    assert.equal(metrics.coverage, "incomplete");
    assert.equal(metrics.summedExecutionMs, "unknown");
    assert.deepEqual(metrics.agents[0]?.usage, { inputTokens: 0, outputTokens: 14 });
    assert.throws(() => engine.getExecutionMetrics(host, Array(257).fill("a")));
  });

  it("isolates throwing, invalid and backwards clocks from task commits", async t => {
    let tick = 4;
    t.mock.method(performance, "now", () => {
      if (tick === Infinity) throw new Error(secret);
      return tick;
    });
    for (const bad of [Infinity, NaN, -1, 2]) {
      const engine = setup();
      tick = 4;
      queue(engine);
      tick = bad;
      assert.equal((await engine.startTask(host, "task")).status, "succeeded");
      const data = engine.getTaskTelemetry(host, "task")!;
      assert.equal(data.coverage, "incomplete");
      assert.equal(data.queueMs, "unknown");
      assert.equal(data.executionMs, "unknown");
      assert.ok(!JSON.stringify(data).includes(secret));
    }
  });

  it("measures cancellation before invocation without inventing provider occupancy", async () => {
    const mock = new MockProvider();
    const engine = setup(mock);
    queue(engine);
    engine.subscribe(host, event => {
      if (event.type === "task.started") engine.cancelTask(host, "task");
    });
    await engine.startTask(host, "task");
    const data = engine.getTaskTelemetry(host, "task")!;
    assert.equal(data.executionMs, "unknown");
    assert.equal(mock.invocations.length, 0);
    assert.deepEqual(data.observations.map(p => p.phase), ["created", "queued", "started", "terminal"]);
  });

  for (const reason of ["timeout", "cancelled"]) {
    it(`separates ${reason}, slot recovery and late settlement`, async t => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      let tick = 0;
      t.mock.method(performance, "now", () => tick);
      const engine = setup(new MockProvider({ defaultResponse: {
        kind: "success", delayMs: 100, respectAbort: false, usage,
      } }));
      queue(engine);
      const run = engine.startTask(host, "task", { timeoutMs: 10 });
      tick = 10;
      if (reason === "timeout") t.mock.timers.tick(11);
      else engine.cancelTask(host, "task");
      const during = engine.getTaskTelemetry(host, "task")!;
      assert.equal(engine.getExecutionState(host).phase, "draining");
      assert.equal(during.lifetimeMs, 10);
      assert.equal(during.executionMs, "unknown");
      assert.equal(during.observations.at(-1)?.reason, reason);
      assert.equal(engine.getExecutionMetrics(host, ["task"]).coverage, "incomplete");
      engine.recoverExecutionSlot(host);
      await run;
      assert.equal(engine.getTaskTelemetry(host, "task")?.observations.at(-1)?.phase, "orphaned");
      tick = 100;
      t.mock.timers.tick(100);
      await new Promise<void>(resolve => setImmediate(resolve));
      const after = engine.getTaskTelemetry(host, "task")!;
      assert.equal(after.status, during.status);
      assert.equal(after.executionMs, 100);
      assert.equal(after.lifetimeMs, 10);
      assert.equal(after.observations.at(-1)?.phase, "settled");
      assert.equal(after.usage, "unknown");
      assert.equal(after.coverage, "complete");
      assert.equal(engine.getExecutionState(host).orphanedExecutions, 0);
    });
  }

  it("distinguishes sum, occupancy and elapsed spans on synthetic intervals", () => {
    assert.deepEqual(measureIntervals([[5, 15], [0, 10]]), { sum: 20, union: 15, elapsed: 15 });
    assert.deepEqual(measureIntervals([[0, 10], [0, 10]]), { sum: 20, union: 10, elapsed: 10 });
    assert.deepEqual(measureIntervals([[0, 10], [2, 6], [10, 15]]), { sum: 19, union: 15, elapsed: 15 });
    assert.deepEqual(measureIntervals([[1, 4], [6, 9]]), { sum: 6, union: 6, elapsed: 8 });
    assert.deepEqual(measureIntervals([[1, 1]]), { sum: 0, union: 0, elapsed: 0 });
    assert.equal(measureIntervals([]), undefined);
    for (const bad of [NaN, Infinity, -1, 0]) assert.equal(measureIntervals([[1, bad]]), undefined);
  });

  it("denies by default and protects registered agents, results and aggregates independently", async () => {
    const engine = setup();
    queue(engine);
    assert.throws(() => engine.getTaskTelemetry(reader, "task"), PermissionDeniedError);
    assert.throws(() => engine.getTaskTelemetry(reader, "absent"), PermissionDeniedError);
    assert.throws(() => engine.getExecutionMetrics(reader, ["task"]), PermissionDeniedError);
    assert.throws(() => engine.getScopeTelemetry(reader, "private"), PermissionDeniedError);
    for (const [action, resource] of [
      ["task.read", "task:task"], ["telemetry.task", "task:task"], ["result.read", "result:task"],
      ["agent.read", "agent:worker"], ["telemetry.agent", "agent:worker"], ["provider.read", "provider:mock"],
    ] as const) {
      const limited = setup(undefined, { permissions: restricted([resource], [action]) });
      queue(limited);
      await limited.startTask(host, "task");
      assert.deepEqual(limited.getExecutionMetrics(reader, ["task"]), limited.getExecutionMetrics(reader, []));
      if (resource.startsWith("task:") || resource.startsWith("result:")) {
        assert.throws(() => limited.getTaskTelemetry(reader, "task"), PermissionDeniedError);
      } else {
        assert.equal(limited.getTaskTelemetry(reader, "task"), undefined);
      }
    }
  });

  it("filters hidden tasks and agents before grouping and calculating coverage", async () => {
    const engine = setup(new MockProvider({ defaultResponse: { kind: "success", usage } }), {
      permissions: restricted(["task:hidden", "agent:private"]), maxTelemetryTasks: 1,
    });
    engine.registerAgent(host, { ...agent, id: "private", providerId: "mock" });
    for (const id of ["visible", "hidden", "other"]) {
      queue(engine, id, id === "other" ? "private" : "worker");
      await engine.startTask(host, id);
    }
    const ids = ["visible", "hidden", "other", "absent"];
    const visible = engine.getExecutionMetrics(reader, ids);
    assert.deepEqual(visible, engine.getExecutionMetrics(reader, ["visible"]));
    assert.equal(visible.coverage, "complete");
    assert.deepEqual(visible.agents[0]?.usage, usage);
    assert.equal(engine.getExecutionMetrics(host, ids).agents.length, 2);
    assert.equal(engine.getTaskTelemetry(reader, "visible")?.agentId, "worker");
    assert.ok(!JSON.stringify(engine.auditLog.list(host)).includes("visible"));
  });

  it("projects committed context versions and unique links without hidden provenance", () => {
    let fail = false;
    const engine = setup(undefined, {
      permissions: restricted(["context:area:hidden", "context:private:*", "task:hidden"]),
      idGenerator: () => { if (fail) throw new Error("unavailable"); return "event"; },
    });
    queue(engine);
    queue(engine, "hidden");
    const content = { kind: "text", text: "private-content" } as const;
    const ref = { contextId: "item", scopeId: "area", version: 1 };
    const seen: number[] = [];
    engine.subscribeContext(host, () => { seen.push(engine.getScopeTelemetry(host, "area").updated); });
    for (const id of ["hidden", "item"]) {
      engine.publishContext(host, {
        id, scopeId: "area", kind: "finding", title: "title", content, sourceTaskId: "hidden",
      });
      const link = { ...ref, contextId: id };
      engine.referenceTaskContext(host, "task", link);
      engine.referenceTaskContext(host, "task", link);
    }
    const before = engine.getScopeTelemetry(reader, "area");
    assert.deepEqual(before, { scopeId: "area", published: 1, updated: 0, invalidated: 0 });
    fail = true;
    assert.throws(() => engine.updateContext(host, "area", "item", { expectedVersion: 1, content }));
    assert.deepEqual(engine.getScopeTelemetry(reader, "area"), before);
    fail = false;
    engine.updateContext(host, "area", "item", { expectedVersion: 1, content });
    engine.invalidateContext(host, "area", "item", { expectedVersion: 2 });
    assert.throws(() => engine.referenceTaskContext(host, "task", { ...ref, version: 2 }));
    assert.deepEqual(seen, [0, 0, 0, 0, 1, 1]);
    assert.deepEqual(engine.getScopeTelemetry(reader, "area"),
      { scopeId: "area", published: 1, updated: 1, invalidated: 1 });
    const data = engine.getTaskTelemetry(reader, "task")!;
    assert.equal(data.references.length, 1);
    assert.equal(data.references[0]?.versionId, "item:v1");
    assert.ok(Object.isFrozen(data.references[0]));
    assert.doesNotMatch(JSON.stringify(data), /hidden|private-content|title/);
    assert.equal(engine.getTaskTelemetry(host, "task")?.references.length, 2);
    assert.throws(() => engine.getScopeTelemetry(reader, "private"), PermissionDeniedError);
  });

  it("reports per-agent totals and separates idle gaps from occupancy in a mixed selection", async t => {
    let now = 0;
    t.mock.method(performance, "now", () => now);
    const engine = setup(new MockProvider({ id: "offline", defaultResponse: { kind: "success", usage } }));
    engine.registerProvider(host, adapter(async () => ({ ...result("b"), agentId: "second" })));
    engine.registerAgent(host, { ...agent, id: "second", providerId: "mock" });
    queue(engine, "a");
    queue(engine, "b", "second");
    const first = engine.startTask(host, "a");
    now = 3;
    await first;
    now = 8;
    const second = engine.startTask(host, "b");
    now = 12;
    await second;
    const data = engine.getExecutionMetrics(host, ["a", "b"]);
    assert.deepEqual(data.agents.map(row => [row.agentId, row.simulated, row.executionMs]),
      [["worker", true, 3], ["second", false, 4]]);
    assert.equal(data.includesSimulations, true);
    assert.equal(data.summedExecutionMs, 7);
    assert.equal(data.occupiedMs, 7);
    assert.equal(data.elapsedExecutionMs, 12);
    assert.equal(data.activityMs, "unknown");
  });

  it("checks listing and telemetry permissions separately from ordinary reads", () => {
    for (const action of ["agent.list", "task.list", "telemetry.aggregate"]) {
      const engine = setup(undefined, { permissions: restricted(["*"], [action]) });
      assert.throws(() => engine.getExecutionMetrics(reader, []), PermissionDeniedError);
    }
    const engine = setup(undefined, { permissions: restricted(["context:area:item"], ["telemetry.context"]) });
    queue(engine);
    engine.publishContext(host, {
      id: "item", scopeId: "area", kind: "finding", title: "title", content: { kind: "text", text: "data" },
    });
    engine.referenceTaskContext(host, "task", { scopeId: "area", contextId: "item", version: 1 });
    assert.equal(engine.getTaskContextReferences(reader, "task").length, 1);
    assert.deepEqual(engine.getTaskTelemetry(reader, "task")?.references, []);
    assert.equal(engine.getScopeTelemetry(reader, "area").published, 0);
    assert.equal(engine.getScopeTelemetry(host, "area").published, 1);
    assert.ok(!JSON.stringify(engine.auditLog.list(host)).includes("area"));
  });

  it("attributes only the observed operator action and keeps queue cancellation separate", t => {
    const operator = { kind: "operator", id: "operator:owner" } as const;
    const permissions = createTestPermissions([{ ...allow, id: "operator", subjects: [operator.id] }]);
    let tick = 0;
    t.mock.method(performance, "now", () => tick);
    const engine = setup(undefined, { permissions });
    queue(engine);
    tick = 5;
    engine.cancelTask(operator, "task");
    const data = engine.getTaskTelemetry(host, "task")!;
    assert.equal(data.queueMs, 5);
    assert.equal(data.activityMs, "unknown");
    assert.equal(data.executionMs, "unknown");
    assert.equal(data.observations.at(-1)?.actorKind, "operator");
    assert.ok(!JSON.stringify(data).includes(operator.id));
  });

  it("avoids secret echoes, accessor execution and private scope disclosure", () => {
    const engine = setup(undefined, { permissions: restricted(["context:private:*"]) });
    queue(engine);
    engine.publishContext(host, {
      id: "item", scopeId: "private", kind: "finding", title: "title", content: { kind: "text", text: "data" },
    });
    engine.referenceTaskContext(host, "task", { contextId: "item", scopeId: "private", version: 1 });
    assert.deepEqual(engine.getTaskTelemetry(reader, "task")?.references, []);
    let calls = 0;
    const ids = Object.defineProperty(["task"], "0", { get() { calls++; return "task"; } });
    assert.throws(() => engine.getExecutionMetrics(host, ids), TypeError);
    assert.throws(() => engine.getExecutionMetrics(host, new Proxy([], {
      get() { calls++; throw new Error(secret); },
    })), TypeError);
    assert.equal(calls, 0);
    for (const read of [
      () => engine.getTaskTelemetry({ ...host, ...{ [secret]: 1 } }, "task"),
      () => engine.getTaskTelemetry(host, secret),
      () => engine.getExecutionMetrics(host, [secret]),
      () => engine.getScopeTelemetry(host, secret),
    ]) assert.throws(read, error => error instanceof TypeError && !error.message.includes(secret));
  });

  it("keeps a transient clock failure during started as incomplete without losing later facts", t => {
    let tick = 0;
    let fail = false;
    t.mock.method(performance, "now", () => { if (fail) throw new Error(secret); return tick; });
    const log = new TelemetryLog();
    log.observe("a", "created", utc);
    tick = 2;
    log.observe("a", "queued", utc);
    tick = 5;
    fail = true;
    log.observe("a", "started", utc);
    fail = false;
    tick = 6;
    log.observe("a", "invoked", utc);
    tick = 9;
    log.observe("a", "settled", utc);
    log.observe("a", "terminal", utc, "system", "completed");
    const { timing, interval } = log.snapshot("a");
    assert.equal(timing.coverage, "incomplete");
    assert.deepEqual(timing.observations.map(p => p.phase), ["created", "queued", "invoked", "settled", "terminal"]);
    assert.equal(timing.queueMs, "unknown");
    assert.equal(timing.executionMs, 3);
    assert.deepEqual(interval, [6, 9]);
  });

  it("gives conflict precedence over incomplete in aggregates", () => {
    const row = (coverage: "incomplete" | "conflict" | "complete", interval?: [number, number]) => ({
      metrics: { agentId: "worker", providerId: "mock", simulated: false, status: "succeeded", coverage, usage: "unknown" },
      interval,
    }) as unknown as Parameters<typeof aggregateExecutions>[0][number];
    for (const rows of [
      [row("incomplete"), row("conflict", [0, 1])],
      [row("conflict", [0, 1]), row("incomplete")],
    ]) {
      const data = aggregateExecutions(rows);
      assert.equal(data.coverage, "conflict");
      assert.equal(data.agents[0]?.coverage, "conflict");
      assert.equal(data.summedExecutionMs, "unknown");
    }
    assert.equal(aggregateExecutions([row("incomplete", [0, 1])]).coverage, "incomplete");
  });

  it("returns unknown instead of unsafe totals when intervals exceed Number.MAX_SAFE_INTEGER", () => {
    const max = Number.MAX_SAFE_INTEGER;
    assert.equal(measureIntervals([[0, max], [0, max]]), undefined);
    assert.equal(measureIntervals([[0, max + 1]]), undefined);
    assert.deepEqual(measureIntervals([[0, max]]), { sum: max, union: max, elapsed: max });
    const row = { metrics: { agentId: "w", providerId: "p", simulated: false, status: "succeeded", coverage: "complete", usage: "unknown" }, interval: [0, max] };
    const data = aggregateExecutions([row, row] as unknown as Parameters<typeof aggregateExecutions>[0]);
    assert.equal(data.coverage, "incomplete");
    assert.deepEqual([data.summedExecutionMs, data.occupiedMs, data.elapsedExecutionMs], ["unknown", "unknown", "unknown"]);
  });

  it("denies telemetry.scope and context.list independently", () => {
    const resource = ["context:area:all"];
    for (const action of ["telemetry.scope", "context.list"]) {
      assert.throws(() => setup(undefined, { permissions: restricted(resource, [action]) }).getScopeTelemetry(reader, "area"), PermissionDeniedError);
    }
    assert.equal(setup(undefined, { permissions: restricted(["context:other:all"]) }).getScopeTelemetry(reader, "area").published, 0);
  });});
