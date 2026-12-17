import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MockProvider, PermissionDeniedError, TaskEngine,
  type EfficiencyDecision, type Policy, type TaskEngineOptions,
} from "../src/index.js";
import { canonicalize, MAX_EFFICIENCY_CANDIDATES } from "../src/core/efficiency.js";
import {
  AGENT_SUBJECT as reader, createTestPermissions, HOST_SUBJECT as host, TEST_CLOCK as utc,
} from "./support/permissions.js";

const usage = { inputTokens: 100, outputTokens: 50 };
const profile = { taskType: "analysis", parameters: { depth: 2, tags: ["a", "b"] }, constraints: { readOnly: true }, scopeId: "area" };

function setup(provider = new MockProvider({ defaultResponse: { kind: "success", output: "done", usage } }),
  options: Partial<TaskEngineOptions> = {}) {
  const engine = new TaskEngine({ permissions: createTestPermissions(), clock: () => utc, ...options });
  engine.registerProvider(host, provider);
  engine.registerProvider(host, new MockProvider({ id: "other", defaultResponse: { kind: "success", output: "done", usage } }));
  for (const [id, providerId] of [["worker", provider.id], ["worker2", "other"], ["worker3", provider.id]] as const) {
    engine.registerAgent(host, { id, name: id, role: "worker", tier: "free", enabled: true, providerId });
  }
  return { engine, provider };
}

type Engine = ReturnType<typeof setup>["engine"];

function add(engine: Engine, id: string, over: { description?: string; equivalence?: unknown; agent?: string | null } = {}) {
  const equivalence = "equivalence" in over ? over.equivalence : profile;
  engine.createTask(host, {
    id, description: over.description ?? "analyze module",
    ...(equivalence !== undefined ? { metadata: { equivalence } } : {}),
  });
  if (over.agent !== null) engine.queueTask(host, id, over.agent ?? "worker");
}

async function done(engine: Engine, id: string, over: Parameters<typeof add>[2] = {}, pure = true) {
  add(engine, id, over);
  await engine.startTask(host, id);
  if (pure) engine.classifyTaskEffect(host, id, "pure_query");
}

function decide(engine: Engine, id: string, who = host): EfficiencyDecision {
  return engine.evaluateEfficiency(who, id)!;
}

const allow: Policy = { id: "read", effect: "allow", subjects: [reader.id], actions: ["*"], resources: ["*"] };
function restricted(resources: string[], actions = ["*"]) {
  return createTestPermissions([allow, { ...allow, id: "deny", effect: "deny", resources, actions }]);
}

describe("Efficiency engine", () => {
  it("recommends reuse of a verified result without invoking, completing or counting anything", async () => {
    const { engine, provider } = setup();
    await done(engine, "old");
    add(engine, "new");
    engine.classifyTaskEffect(host, "new", "pure_query");
    const calls = provider.invocations.length;
    const first = decide(engine, "new");
    assert.equal(first.kind, "reusable_result");
    assert.equal(first.reason, "verified_result");
    assert.equal(first.candidateTaskId, "old");
    assert.equal(first.applied, false);
    assert.ok(first.limitations.includes("external_state_not_verified"));
    assert.ok(Object.isFrozen(first) && Object.isFrozen(first.evidence) && Object.isFrozen(first.evidence[0]));
    assert.deepEqual(decide(engine, "new"), first);
    assert.equal(provider.invocations.length, calls);
    assert.equal(engine.getTask(host, "new")?.status, "queued");
    assert.equal(engine.getResult(host, "new"), undefined);
    const summary = engine.getEfficiencySummary(host, ["old", "new"]);
    assert.deepEqual([summary.evaluated, summary.redundancyDetected, summary.reuseRecommended, summary.applied], [1, 1, 1, 0]);
    assert.equal(summary.savings, "unknown");
    assert.equal(engine.getResult(host, "old")?.usage?.outputTokens, 50);
  });

  it("treats similar but different work as not equivalent without normalizing text", async () => {
    const { engine } = setup();
    await done(engine, "old");
    const variants: Record<string, Parameters<typeof add>[2]> = {
      case: { description: "Analyze module" },
      space: { description: "analyze module " },
      params: { equivalence: { ...profile, parameters: { depth: 3, tags: ["a", "b"] } } },
      order: { equivalence: { ...profile, parameters: { depth: 2, tags: ["b", "a"] } } },
      constraints: { equivalence: { ...profile, constraints: { readOnly: false } } },
      constraintsAbsent: { equivalence: { taskType: "analysis", parameters: profile.parameters, scopeId: "area" } },
      scope: { equivalence: { ...profile, scopeId: "other" } },
      type: { equivalence: { ...profile, taskType: "review" } },
      provider: { agent: "worker2" },
    };
    for (const [name, over] of Object.entries(variants)) {
      add(engine, name, over);
      const decision = decide(engine, name);
      assert.equal(decision.kind, "execute", name);
    }
    add(engine, "keys", { equivalence: { scopeId: "area", constraints: { readOnly: true }, parameters: { tags: ["a", "b"], depth: 2 }, taskType: "analysis" } });
    engine.classifyTaskEffect(host, "keys", "pure_query");
    assert.equal(decide(engine, "keys").kind, "reusable_result");
  });

  it("separates textual matches and unverifiable dimensions from exact equivalence", async () => {
    const { engine } = setup();
    await done(engine, "old", { equivalence: undefined });
    add(engine, "plain", { equivalence: undefined });
    const textual = decide(engine, "plain");
    assert.equal(textual.kind, "potential_duplicate");
    assert.equal(textual.reason, "textual_match_only");
    for (const bad of [{ taskType: "" }, { taskType: "x", extra: 1 }, { taskType: "x", parameters: [1] }, "text"]) {
      add(engine, `bad${JSON.stringify(bad).length}`, { equivalence: bad });
    }
    await done(engine, "typed");
    add(engine, "unassigned", { agent: null });
    const unknown = decide(engine, "unassigned");
    assert.equal(unknown.kind, "insufficient_evidence");
    assert.ok(unknown.evidence.some(e => e.dimension === "provider" && e.outcome === "unknown"));
    assert.equal(canonicalize({ a: undefined }), undefined);
    assert.equal(canonicalize({ n: Infinity }), undefined);
    assert.equal(canonicalize("x".repeat(9000)), undefined);
    assert.equal(canonicalize({ a: [{ b: { c: { d: { e: { f: { g: { h: { i: 1 } } } } } } } }] }), undefined);
    assert.equal(canonicalize({ b: 1, a: "x" }), '{"a":"x","b":1}');
  });

  it("only reuses results of trusted pure queries and never effectful or unknown work", async () => {
    const { engine } = setup();
    await done(engine, "unclassified", {}, false);
    add(engine, "next");
    assert.equal(decide(engine, "next").reason, "effect_unclassified");
    engine.classifyTaskEffect(host, "unclassified", "pure_query");
    assert.equal(decide(engine, "next").reason, "effect_unclassified");
    engine.classifyTaskEffect(host, "next", "mutates_state");
    assert.equal(decide(engine, "next").reason, "effect_not_reusable");
    assert.throws(() => engine.classifyTaskEffect(host, "next", "pure_query"), /already classified/);
    engine.classifyTaskEffect(host, "next", "mutates_state");
    for (const effect of ["reads_external_state", "external_effects"] as const) {
      const other = setup().engine;
      other.createTask(host, { id: "e", description: "d" });
      other.classifyTaskEffect(host, "e", effect);
      assert.throws(() => other.classifyTaskEffect(host, "e", "pure_query"));
    }
    assert.throws(() => engine.classifyTaskEffect(host, "next", "safe" as never), TypeError);
    assert.throws(() => engine.classifyTaskEffect(reader, "next", "pure_query"), PermissionDeniedError);
    // Agent-controlled metadata is not classification evidence.
    add(engine, "claim", { equivalence: { ...profile, effect: "pure_query" } });
    assert.notEqual(decide(engine, "claim").kind, "reusable_result");
  });

  it("does not reuse failed, cancelled or still-running prior work", async () => {
    const { engine } = setup(new MockProvider({ responses: [{ kind: "failure", usage }, { kind: "success", output: "ok", usage }] }));
    await done(engine, "failed");
    add(engine, "next");
    engine.classifyTaskEffect(host, "next", "pure_query");
    assert.equal(decide(engine, "next").reason, "prior_not_successful");
    add(engine, "queued");
    const inflight = decide(engine, "next");
    assert.equal(inflight.kind, "potential_duplicate");
    assert.equal(inflight.reason, "in_flight_equivalent");
    assert.equal(inflight.candidateTaskId, "queued");
    engine.cancelTask(host, "queued");
    assert.equal(decide(engine, "next").reason, "prior_not_successful");
    await engine.startTask(host, "next");
    assert.equal(engine.getTask(host, "queued")?.status, "cancelled");
    assert.equal(decide(engine, "next").reason, "task_already_dispatched");
  });

  it("checks context validity of shared versions", async () => {
    const { engine } = setup();
    const content = { kind: "text", text: "data" } as const;
    engine.publishContext(host, { id: "item", scopeId: "area", kind: "finding", title: "t", content });
    const ref = { scopeId: "area", contextId: "item", version: 1 };
    add(engine, "old");
    engine.referenceTaskContext(host, "old", ref);
    await engine.startTask(host, "old");
    engine.classifyTaskEffect(host, "old", "pure_query");
    add(engine, "plain");
    engine.classifyTaskEffect(host, "plain", "pure_query");
    assert.equal(decide(engine, "plain").kind, "execute");
    add(engine, "new");
    engine.classifyTaskEffect(host, "new", "pure_query");
    engine.referenceTaskContext(host, "new", ref);
    const current = decide(engine, "new");
    assert.equal(current.kind, "reusable_result");
    assert.equal(current.sharedContext[0]?.versionId, "item:v1");
    engine.updateContext(host, "area", "item", { expectedVersion: 1, content });
    const historical = decide(engine, "new");
    assert.equal(historical.kind, "reusable_result");
    assert.ok(historical.limitations.includes("superseded_context_version"));
    engine.invalidateContext(host, "area", "item", { expectedVersion: 2 });
    assert.equal(decide(engine, "new").reason, "context_invalidated");
  });

  it("filters candidates by permission before comparing and reveals no hidden work", async () => {
    const baseline = setup(undefined, { permissions: restricted(["task:none"]) });
    add(baseline.engine, "new");
    const expected = decide(baseline.engine, "new", reader);
    assert.equal(expected.kind, "execute");
    const content = { kind: "text", text: "d" } as const;
    for (const resource of ["task:hidden", "result:hidden", "agent:worker3", "context:area:item"]) {
      const { engine } = setup(undefined, { permissions: restricted([resource]) });
      engine.publishContext(host, { id: "item", scopeId: "area", kind: "finding", title: "t", content });
      const link = { scopeId: "area", contextId: "item", version: 1 };
      add(engine, "hidden", { agent: resource === "agent:worker3" ? "worker3" : "worker" });
      add(engine, "new");
      for (const id of ["hidden", "new"]) {
        if (resource.startsWith("context")) engine.referenceTaskContext(host, id, link);
        engine.classifyTaskEffect(host, id, "pure_query");
      }
      await engine.startTask(host, "hidden");
      const seen = decide(engine, "new", reader);
      assert.deepEqual(seen, { ...expected, taskId: "new" }, resource);
      assert.equal(decide(engine, "new", host).kind, "reusable_result", resource);
      const executed = resource.startsWith("task") || resource.startsWith("result") ? [] : ["hidden"];
      assert.deepEqual(engine.getEfficiencySummary(reader, ["hidden", "new"]).executedTaskIds, executed, resource);
    }
    assert.throws(() => setup(undefined, { permissions: restricted(["*"], ["efficiency.evaluate"]) }).engine.evaluateEfficiency(reader, "x"), PermissionDeniedError);
    assert.throws(() => setup().engine.evaluateEfficiency(reader, "x"), PermissionDeniedError);
    for (const action of ["efficiency.aggregate", "task.list"]) {
      assert.throws(() => setup(undefined, { permissions: restricted(["*"], [action]) }).engine.getEfficiencySummary(reader, []), PermissionDeniedError);
    }
    const limited = setup(undefined, { permissions: restricted(["task:new"], ["task.read"]) }).engine;
    add(limited, "new");
    assert.throws(() => limited.evaluateEfficiency(reader, "new"), PermissionDeniedError);
    assert.equal(limited.evaluateEfficiency(host, "absent"), undefined);
  });

  it("bounds the search and keeps core state unchanged on invalid input", async () => {
    const { engine } = setup();
    for (let i = 0; i < MAX_EFFICIENCY_CANDIDATES + 2; i++) add(engine, `t${i}`, { description: `d${i}` });
    add(engine, "probe", { description: "probe" });
    const limited = decide(engine, "probe");
    assert.equal(limited.examined, MAX_EFFICIENCY_CANDIDATES);
    assert.equal(limited.searchComplete, false);
    assert.ok(limited.limitations.includes("search_limit_reached"));
    const before = engine.taskRegistry.list(host).map(t => [t.id, t.status]);
    for (const id of ["", "bad id!", "sk-abcdefghijklmnopqrst", 1 as never]) {
      assert.throws(() => engine.evaluateEfficiency(host, id), TypeError);
      assert.throws(() => engine.classifyTaskEffect(host, id, "pure_query"), TypeError);
    }
    assert.throws(() => engine.getEfficiencySummary(host, Array(257).fill("a")), TypeError);
    assert.deepEqual(engine.taskRegistry.list(host).map(t => [t.id, t.status]), before);
  });

  it("keeps executed work separate from pending, unexecuted and unknown work", async () => {
    const { engine, provider } = setup();
    await done(engine, "ran");
    add(engine, "waiting");
    add(engine, "dropped");
    engine.cancelTask(host, "dropped");
    engine.createTask(host, { id: "fresh", description: "x" });
    const summary = engine.getEfficiencySummary(host, ["ran", "waiting", "dropped", "fresh", "fresh", "absent"]);
    assert.deepEqual([summary.executed, summary.pending, summary.cancelledWithoutInvocation, summary.unknown], [1, 2, 1, 0]);
    assert.deepEqual(summary.executedTaskIds, ["ran"]);
    assert.equal(provider.invocations.length, 1);
    assert.equal(engine.getExecutionMetrics(host, summary.executedTaskIds).coverage, "complete");
    assert.equal(engine.getExecutionMetrics(host, ["ran", "dropped"]).coverage, "incomplete");
    assert.deepEqual([summary.evaluated, summary.redundancyDetected, summary.reuseRecommended], [0, 0, 0]);
    assert.ok(Object.isFrozen(summary) && Object.isFrozen(summary.executedTaskIds));
  });
});
