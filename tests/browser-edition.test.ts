import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import {
  platformHmacSha256Hex,
  platformIsProxy,
  platformNowMs,
  platformRandomBytes,
  platformRandomUUID,
  platformUtf8ByteLength,
} from "../src/core/platform.browser.js";
import {
  BrowserSimulatedProvider,
  BrowserWorkspaceEngine,
} from "../src/browser/index.js";

describe("Browser platform adapter — cryptographic and runtime fidelity", () => {
  it("produces bit-for-bit identical HMAC-SHA256 hex digests to node:crypto across RFC 4231 and UAO opaque ref vectors", () => {
    const vectors: readonly { readonly key: Uint8Array; readonly msg: string }[] = [
      // RFC 4231 Test Case 2 (Jefe)
      {
        key: Buffer.from("Jefe", "utf8"),
        msg: "what do ya want for nothing?",
      },
      // Short key + UAO opaque ref format with NUL delimiter
      {
        key: Buffer.from("0123456789abcdef0123456789abcdef", "utf8"),
        msg: "subject\0operator:workspace",
      },
      // Key longer than SHA-256 block size (64 bytes)
      {
        key: Buffer.alloc(131, 0xaa),
        msg: "entity\0context:workspace:ui-spec:v2",
      },
      // UTF-8 multibyte characters
      {
        key: Buffer.from("clave-secreta-de-instancia-uao-2026", "utf8"),
        msg: "policy\0política-español-αβγ",
      },
      // Empty message
      {
        key: Buffer.alloc(32, 0x42),
        msg: "",
      },
    ];

    for (const { key, msg } of vectors) {
      const expected = createHmac("sha256", key).update(msg).digest("hex");
      const actual = platformHmacSha256Hex(key, msg);
      assert.equal(actual, expected);
    }
  });

  it("uses Web Crypto CSPRNG for random bytes and UUID v4, and fails closed if CSPRNG is unavailable", () => {
    const bytes = platformRandomBytes(32);
    assert.equal(bytes.length, 32);
    assert.ok(bytes.some((b) => b !== 0));

    const uuid = platformRandomUUID();
    assert.match(
      uuid,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );

    const now = platformNowMs();
    assert.equal(typeof now, "number");
    assert.ok(Number.isFinite(now));
    assert.equal(platformIsProxy({}), false);
    for (const sample of ["", "ascii", "política-αβγ", "🚀", "lone-\uD800-tail", "low-\uDC00-head"]) {
      assert.equal(platformUtf8ByteLength(sample), Buffer.byteLength(sample, "utf8"));
      const key = Buffer.from("utf8-fidelity-key", "utf8");
      assert.equal(
        platformHmacSha256Hex(key, sample),
        createHmac("sha256", key).update(sample).digest("hex"),
      );
    }

    // Verify RFC 4122 v4 fallback when randomUUID is absent (e.g. file://) and fail-closed when CSPRNG is missing.
    const origCrypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    const origTextEncoder = Object.getOwnPropertyDescriptor(globalThis, "TextEncoder");
    try {
      const realGetRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
      Object.defineProperty(globalThis, "crypto", {
        value: { getRandomValues: realGetRandomValues },
        configurable: true,
      });
      const fallbackUuid = platformRandomUUID();
      assert.match(
        fallbackUuid,
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );

      Object.defineProperty(globalThis, "crypto", {
        value: undefined,
        configurable: true,
      });
      assert.throws(() => platformRandomBytes(16), /Web Crypto CSPRNG/);
      assert.throws(() => platformRandomUUID(), /Web Crypto CSPRNG/);

      // Verify manual UTF-8 encoder fallback handles astral code points and lone surrogates identically to Node.js.
      Object.defineProperty(globalThis, "TextEncoder", {
        value: undefined,
        configurable: true,
      });
      for (const sample of ["política-αβγ", "🚀", "lone-\uD800-tail", "low-\uDC00-head"]) {
        assert.equal(platformUtf8ByteLength(sample), Buffer.byteLength(sample, "utf8"));
      }
    } finally {
      if (origCrypto) Object.defineProperty(globalThis, "crypto", origCrypto);
      if (origTextEncoder) Object.defineProperty(globalThis, "TextEncoder", origTextEncoder);
    }
  });
});

describe("BrowserWorkspaceEngine — authentic TaskEngine, PermissionEngine, Context & Efficiency", () => {
  it("executes tasks through real TaskEngine with deterministic simulated output and honest telemetry", async () => {
    const transits: { from: string; to: string }[] = [];
    const ws = new BrowserWorkspaceEngine({
      preset: "example",
      providerDelayMs: 5,
      onTransit: (t) => transits.push({ from: t.from, to: t.to }),
    });

    const created = await ws.createTask({
      description: "Audit API endpoint headers for workspace",
      agentId: "backend",
      priority: "high",
      workEffect: "pure_query",
      autoStart: true,
    });

    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.task.status, "succeeded");
    assert.ok(created.result?.output?.includes("Simulated"));
    assert.ok(created.result?.output?.includes("Audit API endpoint headers for workspace"));

    // Transit animations must correspond strictly to real dispatch + completion.
    assert.deepEqual(transits, [
      { from: "orchestrator", to: "backend" },
      { from: "backend", to: "orchestrator" },
    ]);

    const snap = ws.getSnapshot();
    const taskView = snap.tasks.find((t) => t.task.id === created.task.id);
    assert.ok(taskView?.telemetry);
    assert.equal(taskView.telemetry.simulated, true);
    assert.equal(typeof taskView.telemetry.executionMs, "number");
    assert.equal(taskView.telemetry.usage, "unknown");
    assert.equal(taskView.telemetry.cost, "unknown");
    assert.equal(taskView.telemetry.quota, "unknown");
    assert.equal(taskView.telemetry.activityMs, "unknown");
    assert.equal(snap.executionMetrics.includesSimulations, true);
    assert.equal(snap.executionMetrics.activityMs, "unknown");
    assert.equal(snap.efficiencySummary.executed, 1);
    assert.equal(snap.efficiencySummary.savings, "unknown");
  });

  it("supports queued cancellation (cancelledWithoutInvocation), active cancellation, and duplicate start prevention", async () => {
    const ws = new BrowserWorkspaceEngine({
      preset: "example",
      providerDelayMs: 80,
    });

    // 1. Cancel before invocation increments cancelledWithoutInvocation.
    const queued = await ws.createTask({
      description: "Task cancelled while queued",
      agentId: "frontend",
      autoStart: false,
    });
    assert.equal(queued.ok, true);
    if (!queued.ok) return;

    const cancelled = ws.cancelTask(queued.task.id);
    assert.equal(cancelled.ok, true);
    assert.equal(ws.getSnapshot().efficiencySummary.cancelledWithoutInvocation, 1);
    assert.equal(ws.getSnapshot().efficiencySummary.executed, 0);

    // Starting a cancelled task is rejected.
    const restartCancelled = await ws.startTask(queued.task.id);
    assert.equal(restartCancelled.ok, false);

    // 2. Duplicate start prevention + cooperative running cancellation.
    const slow = await ws.createTask({
      description: "Slow task to cancel mid-flight",
      agentId: "backend",
      autoStart: false,
    });
    assert.equal(slow.ok, true);
    if (!slow.ok) return;

    const runPromise = ws.startTask(slow.task.id);
    const dupStart = await ws.startTask(slow.task.id);
    assert.equal(dupStart.ok, false);

    const midCancel = ws.cancelTask(slow.task.id);
    assert.equal(midCancel.ok, true);

    const runResult = await runPromise;
    assert.equal(runResult.ok, true);
    if (runResult.ok) {
      assert.equal(runResult.result.status, "cancelled");
    }
  });

  it("enforces communication permissions via PermissionEngine and context restrictions with opaque audit refs", () => {
    const ws = new BrowserWorkspaceEngine({ preset: "example", providerDelayMs: 0 });

    // Default denied route: Frontend -> Designer.
    const deniedMsg = ws.sendAgentMessage({
      from: "frontend",
      to: "design",
      text: "Direct request",
    });
    assert.equal(deniedMsg.ok, false);
    if (!deniedMsg.ok) {
      assert.equal(deniedMsg.denied, true);
      assert.equal(deniedMsg.reasonCode, "default-deny");
    }

    // Enabling the route makes the exact same message succeed via explicit-allow.
    const routes = [...ws.getSnapshot().directedRoutes, "frontend->design"];
    ws.setDirectedRoutes(routes);
    const allowedMsg = ws.sendAgentMessage({
      from: "frontend",
      to: "design",
      text: "Direct request after policy update",
    });
    assert.equal(allowedMsg.ok, true);
    if (allowedMsg.ok) {
      assert.equal(allowedMsg.decision.reasonCode, "explicit-allow");
    }

    // Read-only Bug reviewer is denied context writes by TaskEngine/PermissionEngine.
    const deniedWrite = ws.publishContext({
      id: "blocked-qa-write",
      title: "QA overwrite",
      text: "Should be blocked",
      actorAgentId: "review",
    });
    assert.equal(deniedWrite.ok, false);
    if (!deniedWrite.ok) {
      assert.equal(deniedWrite.denied, true);
      assert.equal(deniedWrite.reasonCode, "explicit-deny");
    }

    // Audit log preserves HMAC-SHA256 opaque refs without raw identifiers.
    const audit = ws.getSnapshot().auditSnapshot;
    assert.ok(audit.totalRecorded > 0);
    const deniedEntry = audit.entries.find((e) => !e.allowed && e.action === "context.create");
    assert.ok(deniedEntry);
    assert.match(deniedEntry.subjectId, /^opaque:subject:[0-9a-f]{16}$/);
    assert.match(deniedEntry.resource.id, /^opaque:entity:[0-9a-f]{16}$/);
  });

  it("supports shared context versioning, staleness detection, invalidation, and secret rejection", async () => {
    const ws = new BrowserWorkspaceEngine({ preset: "example", providerDelayMs: 0 });

    // Secret patterns must be rejected by core SharedContextStore validation.
    const secretAttempt = ws.publishContext({
      id: "secret-leak",
      title: "Leaked key",
      text: "api_key=sk-1234567890abcdefghijklmnop",
      actorAgentId: "design",
    });
    assert.equal(secretAttempt.ok, false);

    // Publish v1 -> reference in task -> update to v2 -> task ref becomes stale.
    const v1 = ws.publishContext({
      id: "spec-1",
      kind: "component_contract",
      title: "Layout spec",
      text: "Initial two-column spec",
      actorAgentId: "design",
    });
    assert.equal(v1.ok, true);
    if (!v1.ok) return;

    const task = await ws.createTask({
      description: "Build layout from spec-1",
      agentId: "frontend",
      contextRefs: [{ scopeId: "workspace", contextId: "spec-1", version: 1 }],
      autoStart: true,
    });
    assert.equal(task.ok, true);
    if (!task.ok) return;

    const v2 = ws.updateContext({
      contextId: "spec-1",
      expectedVersion: 1,
      title: "Layout spec v2",
      text: "Revised layout spec",
      actorAgentId: "design",
    });
    assert.equal(v2.ok, true);

    const taskView = ws.getSnapshot().tasks.find((t) => t.task.id === task.task.id);
    assert.equal(taskView?.contextRefs.length, 1);
    assert.equal(taskView?.contextRefs[0]?.stale, true);
    assert.equal(taskView?.contextRefs[0]?.status, "superseded");

    const inv = ws.invalidateContext({
      contextId: "spec-1",
      expectedVersion: 2,
      reason: "Superseded by redesign",
    });
    assert.equal(inv.ok, true);
    const afterInv = ws.getSnapshot().tasks.find((t) => t.task.id === task.task.id);
    assert.equal(afterInv?.contextRefs[0]?.status, "invalidated");
  });

  it("detects redundancy via EfficiencyEngine while keeping recommendations strictly advisory", async () => {
    const ws = new BrowserWorkspaceEngine({ preset: "example", providerDelayMs: 0 });

    const first = await ws.createTask({
      description: "Analyze settings schema",
      agentId: "backend",
      workEffect: "pure_query",
      autoStart: true,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;

    const duplicate = await ws.createTask({
      description: "Analyze settings schema",
      agentId: "backend",
      workEffect: "pure_query",
      autoStart: false,
    });
    assert.equal(duplicate.ok, true);
    if (!duplicate.ok) return;

    assert.equal(duplicate.decision?.kind, "reusable_result");
    assert.equal(duplicate.decision?.reason, "verified_result");
    assert.equal(duplicate.decision?.candidateTaskId, first.task.id);
    assert.equal(duplicate.decision?.applied, false);

    const summary = ws.getSnapshot().efficiencySummary;
    assert.equal(summary.executed, 1);
    assert.equal(summary.pending, 1);
    assert.equal(summary.evaluated, 2);
    assert.equal(summary.redundancyDetected, 1);
    assert.equal(summary.reuseRecommended, 1);
    assert.equal(summary.applied, 0);
    assert.equal(summary.savings, "unknown");

    // Mutating tasks are honestly marked not_eligible (effect_not_reusable).
    const mut1 = await ws.createTask({
      description: "Write migration script",
      agentId: "backend",
      workEffect: "mutates_state",
      autoStart: true,
    });
    assert.equal(mut1.ok, true);
    const mut2 = await ws.createTask({
      description: "Write migration script",
      agentId: "backend",
      workEffect: "mutates_state",
      autoStart: false,
    });
    assert.equal(mut2.ok, true);
    if (mut2.ok) {
      assert.equal(mut2.decision?.kind, "not_eligible");
      assert.equal(mut2.decision?.reason, "effect_not_reusable");
    }
  });

  it("manages dynamic agents, reset modes, and modifiable example workflow end-to-end", async () => {
    const ws = new BrowserWorkspaceEngine({ preset: "empty", providerDelayMs: 0 });
    assert.equal(ws.getSnapshot().agents.length, 1);
    assert.equal(ws.getSnapshot().agents[0]?.id, "orchestrator");

    // Cannot remove orchestrator.
    const badRemove = ws.removeAgent("orchestrator");
    assert.equal(badRemove.ok, false);

    // Add a custom read-only worker agent.
    const added = ws.addAgent({
      name: "Security Auditor",
      specialty: "Static audit",
      icon: "check",
      contextWriteAllowed: false,
    });
    assert.equal(added.ok, true);
    if (!added.ok) return;
    assert.equal(ws.getSnapshot().agents.length, 2);
    assert.equal(ws.evaluateCommunication("orchestrator", added.agent.id).allowed, true);
    assert.equal(ws.evaluateCommunication(added.agent.id, "orchestrator").allowed, true);

    // Read-only custom agent is denied context publish by PermissionEngine.
    const deniedCtx = ws.publishContext({
      title: "Should fail",
      text: "Blocked write",
      actorAgentId: added.agent.id,
    });
    assert.equal(deniedCtx.ok, false);

    // Queue a task on custom agent then remove agent -> queued task cancelled cleanly.
    const q = await ws.createTask({
      description: "Queued task on custom worker",
      agentId: added.agent.id,
      autoStart: false,
    });
    assert.equal(q.ok, true);
    const removed = ws.removeAgent(added.agent.id);
    assert.equal(removed.ok, true);
    if (removed.ok) {
      assert.equal(removed.cancelledTaskIds.length, 1);
    }
    assert.equal(ws.getSnapshot().agents.length, 1);

    // Run full example workflow (default permissions -> Frontend -> Designer denied).
    const ex1 = await ws.runExampleWorkflow();
    assert.equal(ex1.ok, true);
    if (!ex1.ok) return;
    assert.equal(ex1.snapshot.efficiencySummary.executed, 2);
    assert.equal(ex1.snapshot.efficiencySummary.pending, 1);
    assert.equal(ex1.snapshot.efficiencySummary.reuseRecommended, 1);
    assert.equal(ex1.snapshot.efficiencySummary.applied, 0);
    assert.equal(ex1.snapshot.efficiencySummary.savings, "unknown");
    const exTask1 = ex1.snapshot.tasks[0];
    const exTask2 = ex1.snapshot.tasks[1];
    const exDup = ex1.snapshot.tasks[2];
    assert.ok(exTask1?.contextRefs.some((r) => r.contextId === "ui-spec" && r.version === 1 && r.stale));
    assert.ok(exTask2?.contextRefs.every((r) => !r.stale && r.status === "active"));
    assert.equal(exDup?.task.status, "queued");
    assert.equal(exDup?.efficiencyDecision?.kind, "reusable_result");
    assert.equal(exDup?.efficiencyDecision?.candidateTaskId, exTask2?.task.id);
    assert.equal(exDup?.efficiencyDecision?.limitations.includes("superseded_context_version"), false);
    assert.ok(exDup?.contextRefs.every((r) => !r.stale && r.status === "active"));
    assert.ok(ex1.snapshot.counts.denied >= 2);
    assert.ok(
      ex1.snapshot.events.some(
        (e) => e.type === "communication.denied" && e.from === "frontend" && e.to === "design",
      ),
    );

    // Modify permission (allow Frontend -> Designer) and re-run example -> outcome changes!
    ws.setDirectedRoutes([...ex1.snapshot.directedRoutes, "frontend->design"]);
    const ex2 = await ws.runExampleWorkflow();
    assert.equal(ex2.ok, true);
    if (!ex2.ok) return;
    assert.ok(
      ex2.snapshot.events.some(
        (e) => e.type === "communication.delivered" && e.from === "frontend" && e.to === "design",
      ),
    );

    // Simulated failure marker produces real task.failed status.
    const provider = new BrowserSimulatedProvider({ delayMs: 0 });
    assert.equal(provider.id, "browser-sim");
    const failed = await ws.createTask({
      description: "Check error handling [simulate:fail]",
      agentId: "backend",
      autoStart: true,
    });
    assert.equal(failed.ok, true);
    if (failed.ok) {
      assert.equal(failed.task.status, "failed");
      assert.equal(failed.result?.error?.code, "simulated_task_failure");
    }
  });
});

describe("Browser workspace integrity", () => {
  it("only accepts active context actors and preserves operator and agent permissions", () => {
    const ws = new BrowserWorkspaceEngine();
    const entry = { id: "policy", title: "Policy", text: "original" };
    const change = { contextId: entry.id, expectedVersion: 1, text: "changed" };
    assert.ok(ws.publishContext({ ...entry, actorAgentId: "design" }).ok);
    assert.ok(ws.removeAgent("design").ok);
    const before = ws.getSnapshot().contexts;
    for (const actorAgentId of ["unknown", "design", "", "review"]) {
      assert.equal(ws.publishContext({ title: "Extra", text: "extra", actorAgentId }).ok, false);
      assert.equal(ws.updateContext({ ...change, actorAgentId }).ok, false);
      assert.equal(ws.invalidateContext({ ...change, actorAgentId }).ok, false);
      assert.deepEqual(ws.getSnapshot().contexts, before);
    }
    assert.ok(ws.updateContext(change).ok);
    assert.ok(ws.invalidateContext({ contextId: entry.id, expectedVersion: 2 }).ok);
    assert.ok(ws.publishContext({ title: "Operator", text: "allowed" }).ok);
  });

  it("keeps pinned versions reusable until invalidation, preserving historical evidence", async () => {
    const ws = new BrowserWorkspaceEngine({ providerDelayMs: 0 });
    assert.ok(ws.publishContext({ id: "a", title: "title", text: "text" }).ok);
    const input = { description: "Check", agentId: "frontend",
      contextRefs: [{ scopeId: "workspace", contextId: "a", version: 1 }] };
    assert.ok((await ws.createTask({ ...input, autoStart: true })).ok);
    const copy = await ws.createTask({ ...input, autoStart: false });
    assert.ok(copy.ok);
    assert.equal(copy.decision?.kind, "reusable_result");
    assert.ok(ws.updateContext({ contextId: "a", expectedVersion: 1, text: "new" }).ok);
    assert.equal(ws.getSnapshot().tasks[1]?.efficiencyDecision?.kind, "reusable_result");
    assert.equal(ws.getSnapshot().efficiencySummary.reuseRecommended, 1);
    assert.ok(ws.invalidateContext({ contextId: "a", expectedVersion: 2 }).ok);
    const snap = ws.getSnapshot();
    assert.equal(snap.tasks[1]?.task.status, "queued");
    assert.equal(snap.tasks[1]?.efficiencyDecision, null);
    assert.equal(snap.tasks[1]?.expiredRecommendation?.kind, "reusable_result");
    assert.equal(snap.efficiencySummary.reuseRecommended, 0);
    assert.equal(snap.efficiencySummary.staleRecommendations, 1);
    const check = ws.evaluateTaskEfficiency(copy.task.id);
    assert.ok(check.ok);
    assert.equal(check.decision?.reason, "context_invalidated");
  });

  it("tracks candidate cancellation, success and explicit disposition of recommended tasks", async () => {
    const ws = new BrowserWorkspaceEngine({ providerDelayMs: 0 });
    const input = { description: "Inspect", agentId: "frontend", autoStart: false };
    const first = await ws.createTask(input);
    const second = await ws.createTask(input);
    assert.ok(first.ok && second.ok);
    assert.equal(second.decision?.kind, "potential_duplicate");
    assert.ok(ws.cancelTask(first.task.id).ok);
    assert.equal(ws.getSnapshot().efficiencySummary.redundancyDetected, 0);
    const third = await ws.createTask(input);
    assert.ok(third.ok);
    assert.equal(third.decision?.kind, "potential_duplicate");
    assert.ok((await ws.startTask(second.task.id)).ok);
    assert.equal(ws.getSnapshot().tasks[2]?.efficiencyDecision?.kind, "reusable_result");
    assert.ok(ws.cancelTask(third.task.id).ok);
    assert.equal(ws.getSnapshot().tasks[2]?.efficiencyDecision, null);
    const fourth = await ws.createTask(input);
    assert.ok(fourth.ok);
    assert.equal(fourth.decision?.kind, "reusable_result");
    assert.ok((await ws.startTask(fourth.task.id)).ok);
    assert.equal(ws.getSnapshot().tasks[3]?.efficiencyDecision, null);
    assert.equal(ws.getSnapshot().efficiencySummary.reuseRecommended, 0);
  });

  it("avoids prototype-sensitive worker IDs and rejects known secrets in agent descriptions", () => {
    const ws = new BrowserWorkspaceEngine({ preset: "empty", providerDelayMs: 0 });
    const protoAgent = ws.addAgent({
      name: "Prototype",
      specialty: "Design exploration",
      icon: "design",
    });
    assert.equal(protoAgent.ok, true);
    if (protoAgent.ok) {
      assert.notEqual(protoAgent.agent.id, "prototype");
      assert.equal(protoAgent.agent.id, "worker");
    }

    const secretDesc = ws.addAgent({
      name: "Helper",
      specialty: "Review",
      description: "Uses sk-proj-1234567890abcdef1234567890 internally",
    });
    assert.equal(secretDesc.ok, false);
    if (!secretDesc.ok) {
      assert.match(secretDesc.reason, /credentials/i);
    }
  });
});
