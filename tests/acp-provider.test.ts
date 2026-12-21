import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as publicApi from "../src/index.js";
import {
  ANTIGRAVITY_ACP_ARGS,
  AcpProvider,
  EngineBusyError,
  MockProvider,
  PermissionDeniedError,
  PermissionEngine,
  REDACTED_PLACEHOLDER,
  TaskEngine,
  createAntigravityAcpProvider,
  type Agent,
  type Subject,
  type Task,
} from "../src/index.js";
import { createAcpProviderForTest } from "../src/providers/acp/acp-provider.js";
import {
  HOST_SUBJECT,
  TEST_CLOCK,
  createTestPermissions,
} from "./support/permissions.js";

const SUPPORT_DIR = path.dirname(fileURLToPath(import.meta.url));
// Works whether executed from tests/ or compiled into dist-test/tests/.
const REPO_ROOT = path.resolve(
  SUPPORT_DIR,
  SUPPORT_DIR.includes("dist-test") ? path.join("..", "..") : "..",
);
const FAKE_SERVER = path.join(REPO_ROOT, "tests", "support", "fake-acp-server.mjs");
const TEMP_CWD = os.tmpdir();

const TEST_AGENT: Agent = Object.freeze({
  id: "acp-worker",
  name: "ACP Worker",
  providerId: "acp-fake",
  role: "worker",
  tier: "free",
  enabled: true,
});

function makeTask(id: string, description = "Reply with UAO_ACP_OK"): Task {
  return Object.freeze({
    id,
    description,
    priority: "normal",
    status: "running",
    assignedAgentId: TEST_AGENT.id,
    createdAt: TEST_CLOCK,
    updatedAt: TEST_CLOCK,
  });
}

function makeFakeProvider(
  mode: string,
  overrides: Partial<ConstructorParameters<typeof AcpProvider>[0]> = {},
): AcpProvider {
  return new AcpProvider({
    id: "acp-fake",
    name: "Fake ACP Provider",
    executable: process.execPath,
    args: [FAKE_SERVER, mode],
    cwd: TEMP_CWD,
    authorized: true,
    clock: () => TEST_CLOCK,
    timeoutMs: 5_000,
    shutdownGraceMs: 300,
    ...overrides,
  });
}

describe("AcpProvider and minimal ACP stdio client (offline)", () => {
  it("completes initialize, session/new, and session/prompt over real stdio", async () => {
    const provider = makeFakeProvider("normal");
    const result = await provider.execute(
      makeTask("task-1", "UAO_ACP_OK"),
      TEST_AGENT,
    );

    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "echo:UAO_ACP_OK");
    assert.equal(result.error, null);
    assert.equal(result.usage, undefined);

    assert.equal(provider.invocations.length, 1);
    const inv = provider.invocations[0]!;
    assert.equal(inv.taskId, "task-1");
    assert.equal(inv.sessionCreated, true);
    assert.equal("sessionId" in inv, false);
    assert.equal(inv.outcome, "succeeded");
    assert.equal(inv.stopReason, "end_turn");
    assert.equal(inv.processSettled, true);
    assert.equal(inv.unsettledShutdown, false);
    assert.equal(inv.sessionUpdates, 1);
  });

  it("reassembles fragmented frames and ignores unrelated session updates", async () => {
    const provider = makeFakeProvider("fragmented-stream");
    const result = await provider.execute(makeTask("task-frag"), TEST_AGENT);

    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "Hello ACP");
    assert.equal(provider.invocations[0]?.sessionUpdates, 2);
    assert.equal(provider.invocations[0]?.processSettled, true);
  });

  it("rejects incompatible ACP protocolVersion during initialize", async () => {
    const provider = makeFakeProvider("incompatible-version");
    const result = await provider.execute(makeTask("task-ver"), TEST_AGENT);

    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "acp_incompatible_protocol_version");
    assert.equal(provider.invocations[0]?.processSettled, true);
  });

  it("rejects malformed and oversized frames safely", async () => {
    const malformedProvider = makeFakeProvider("malformed");
    const malformed = await malformedProvider.execute(
      makeTask("task-malformed"),
      TEST_AGENT,
    );
    assert.equal(malformed.status, "failed");
    assert.equal(malformed.error?.code, "acp_malformed_message");
    assert.equal(malformedProvider.invocations[0]?.processSettled, true);

    const oversizedProvider = makeFakeProvider("oversized", {
      maxMessageBytes: 1_024,
    });
    const oversized = await oversizedProvider.execute(
      makeTask("task-oversized"),
      TEST_AGENT,
    );
    assert.equal(oversized.status, "failed");
    assert.equal(oversized.error?.code, "acp_message_too_large");
    assert.equal(oversizedProvider.invocations[0]?.processSettled, true);
  });

  it("denies all session/request_permission callbacks fail-closed", async () => {
    const rejectProvider = makeFakeProvider("permission-deny-reject");
    const rejectResult = await rejectProvider.execute(
      makeTask("task-perm-reject"),
      TEST_AGENT,
    );
    assert.equal(rejectResult.status, "succeeded");
    assert.equal(
      rejectResult.output,
      'perm:{"outcome":"selected","optionId":"reject_1"}',
    );
    assert.equal(rejectProvider.invocations[0]?.deniedPermissionRequests, 1);

    const cancelProvider = makeFakeProvider("permission-deny-cancel");
    const cancelResult = await cancelProvider.execute(
      makeTask("task-perm-cancel"),
      TEST_AGENT,
    );
    assert.equal(cancelResult.status, "succeeded");
    assert.equal(cancelResult.output, 'perm:{"outcome":"cancelled"}');
    assert.equal(cancelProvider.invocations[0]?.deniedPermissionRequests, 1);
  });

  it("rejects unsupported server requests with JSON-RPC Method not found (-32601)", async () => {
    const provider = makeFakeProvider("unsupported-request");
    const result = await provider.execute(makeTask("task-unsup"), TEST_AGENT);

    assert.equal(result.status, "succeeded");
    assert.equal(result.output, "unsupported:-32601");
    assert.equal(provider.invocations[0]?.rejectedUnsupportedRequests, 1);
  });

  it("handles startup failure and unexpected process exit cleanly", async () => {
    const missingExeProvider = new AcpProvider({
      id: "acp-missing",
      name: "Missing Exe",
      executable: path.join(TEMP_CWD, "uao-nonexistent-acp-binary-99999.exe"),
      args: [],
      cwd: TEMP_CWD,
      authorized: true,
      clock: () => TEST_CLOCK,
    });
    const spawnFail = await missingExeProvider.execute(
      makeTask("task-spawn-fail"),
      TEST_AGENT,
    );
    assert.equal(spawnFail.status, "failed");
    assert.equal(spawnFail.error?.code, "acp_spawn_failed");
    assert.equal(missingExeProvider.invocations[0]?.processSettled, true);

    const crashProvider = makeFakeProvider("unexpected-exit");
    const crashResult = await crashProvider.execute(
      makeTask("task-crash"),
      TEST_AGENT,
    );
    assert.equal(crashResult.status, "failed");
    assert.equal(crashResult.error?.code, "acp_process_exited");
    assert.equal(crashProvider.invocations[0]?.processSettled, true);
  });

  it("handles cancellation, timeout, late responses, and confirmed process settlement", async () => {
    // Late response for unknown ID is ignored safely and counted.
    const lateProvider = makeFakeProvider("late-response");
    const lateResult = await lateProvider.execute(
      makeTask("task-late"),
      TEST_AGENT,
    );
    assert.equal(lateResult.status, "succeeded");
    assert.equal(lateResult.output, "after-late");
    assert.equal(lateProvider.invocations[0]?.lateResponses, 1);

    // Timeout aborts and confirms subprocess exit.
    const timeoutProvider = makeFakeProvider("hang", {
      timeoutMs: 120,
      shutdownGraceMs: 100,
    });
    const timeoutResult = await timeoutProvider.execute(
      makeTask("task-timeout"),
      TEST_AGENT,
    );
    assert.equal(timeoutResult.status, "failed");
    assert.equal(timeoutResult.error?.code, "acp_timeout");
    assert.equal(timeoutProvider.invocations[0]?.processSettled, true);

    // Cancellation ack alone is not enough; provider waits for confirmed process kill/exit.
    const cancelProvider = makeFakeProvider("cancel-ack-and-hang", {
      timeoutMs: 5_000,
      shutdownGraceMs: 100,
    });
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 80);
    const cancelResult = await cancelProvider.execute(
      makeTask("task-cancel"),
      TEST_AGENT,
      { signal: ac.signal },
    );
    assert.equal(cancelResult.status, "cancelled");
    assert.equal(cancelProvider.invocations[0]?.processSettled, true);
  });

  it("redacts secrets in streamed output and RPC errors", async () => {
    const outProvider = makeFakeProvider("secret-output");
    const outResult = await outProvider.execute(
      makeTask("task-secret-out"),
      TEST_AGENT,
    );
    assert.equal(outResult.status, "succeeded");
    assert.ok(outResult.output?.includes(REDACTED_PLACEHOLDER));
    assert.ok(!outResult.output?.includes("sk-abcdefghijklmnopqrst123456"));

    const errProvider = makeFakeProvider("secret-rpc-error");
    const errResult = await errProvider.execute(
      makeTask("task-secret-err"),
      TEST_AGENT,
    );
    assert.equal(errResult.status, "failed");
    assert.ok(errResult.error?.message.includes(REDACTED_PLACEHOLDER));
    assert.ok(!errResult.error?.message.includes("secret_token_1234567890"));
  });

  it("enforces explicit trusted-host authorization and forbids permission-bypass flags", async () => {
    const unauthorized = makeFakeProvider("normal", { authorized: false });
    const denied = await unauthorized.execute(
      makeTask("task-unauth"),
      TEST_AGENT,
    );
    assert.equal(denied.status, "failed");
    assert.equal(denied.error?.code, "acp_not_authorized");

    assert.throws(
      () =>
        makeFakeProvider("normal", {
          args: ["--dangerously-skip-permissions"],
        }),
      TypeError,
    );
    assert.throws(
      () => makeFakeProvider("normal", { args: ["--no-sandbox"] }),
      TypeError,
    );

    // Verify Antigravity preset uses verified safe arguments without spawning agy.
    const agyPreset = createAntigravityAcpProvider({
      cwd: TEMP_CWD,
      authorized: false,
    });
    assert.deepEqual(ANTIGRAVITY_ACP_ARGS, [
      "acp",
      "--stdio",
      "--sandbox",
      "--disable-telemetry",
      "--include-default-customizations=false",
    ]);
    // Explicit Windows (`agy.exe`) and Linux (`agy`) absolute executable basenames remain valid on the host OS.
    for (const binName of ["agy", "agy.exe"]) {
      const explicitPreset = createAntigravityAcpProvider({
        executable: path.join(TEMP_CWD, binName),
        cwd: TEMP_CWD,
        authorized: false,
      });
      assert.equal(explicitPreset.id, "antigravity-acp");
    }
    const presetDenied = await agyPreset.execute(
      makeTask("task-agy-unauth"),
      TEST_AGENT,
    );
    assert.equal(presetDenied.status, "failed");
    assert.equal(presetDenied.error?.code, "acp_not_authorized");
  });

  it("integrates with TaskEngine preserving unknown usage and trusted provenance (B-03)", async () => {
    const engine = new TaskEngine({
      permissions: createTestPermissions(),
      clock: () => TEST_CLOCK,
    });

    // Real provenance (default for AcpProvider).
    const realProvider = makeFakeProvider("normal", { id: "acp-real" });
    engine.registerProvider(HOST_SUBJECT, realProvider, { provenance: "real" });
    engine.registerAgent(HOST_SUBJECT, {
      ...TEST_AGENT,
      id: "agent-real",
      providerId: "acp-real",
    });

    // Explicit simulated provenance for an offline test double.
    const simAcpProvider = makeFakeProvider("normal", { id: "acp-sim" });
    engine.registerProvider(HOST_SUBJECT, simAcpProvider, {
      provenance: "simulated",
    });
    engine.registerAgent(HOST_SUBJECT, {
      ...TEST_AGENT,
      id: "agent-sim",
      providerId: "acp-sim",
    });

    // MockProvider cannot be upgraded to real provenance.
    assert.throws(
      () =>
        engine.registerProvider(HOST_SUBJECT, new MockProvider({ id: "m1" }), {
          provenance: "real",
        }),
      TypeError,
    );

    engine.createTask(HOST_SUBJECT, {
      id: "task-engine-real",
      description: "UAO_ACP_OK",
    });
    engine.queueTask(HOST_SUBJECT, "task-engine-real", "agent-real");
    const realRes = await engine.startTask(HOST_SUBJECT, "task-engine-real");
    assert.equal(realRes.status, "succeeded");
    assert.equal(realRes.output, "echo:UAO_ACP_OK");

    const realTelemetry = engine.getTaskTelemetry(
      HOST_SUBJECT,
      "task-engine-real",
    )!;
    assert.equal(realTelemetry.simulated, false);
    assert.equal(realTelemetry.usage, "unknown");
    assert.equal(realTelemetry.usageSource, "unknown");
    assert.equal(realTelemetry.cost, "unknown");
    assert.equal(realTelemetry.quota, "unknown");

    engine.createTask(HOST_SUBJECT, {
      id: "task-engine-sim",
      description: "UAO_ACP_OK",
    });
    engine.queueTask(HOST_SUBJECT, "task-engine-sim", "agent-sim");
    await engine.startTask(HOST_SUBJECT, "task-engine-sim");
    const simTelemetry = engine.getTaskTelemetry(
      HOST_SUBJECT,
      "task-engine-sim",
    )!;
    assert.equal(simTelemetry.simulated, true);
    assert.equal(simTelemetry.usage, "unknown");
    assert.equal(simTelemetry.usageSource, "unknown");
  });

  it("retains execution capacity on kill EPERM until direct-child exit is observed (B1, B2)", async () => {
    class StubChildProcess extends EventEmitter {
      readonly pid = 424242;
      readonly stdin = new PassThrough();
      readonly stdout = new PassThrough();
      readonly stderr = new PassThrough();
      killCalls = 0;

      kill(): boolean {
        this.killCalls++;
        const err = Object.assign(new Error("kill EPERM"), { code: "EPERM" });
        // Emit async post-spawn error as Node can on failed termination.
        queueMicrotask(() => this.emit("error", err));
        throw err;
      }

      emitExit(code: number | null = 0, signal: NodeJS.Signals | null = null): void {
        this.emit("exit", code, signal);
      }
    }

    let stubChild: StubChildProcess | undefined;
    const provider = createAcpProviderForTest(
      {
        id: "acp-unsettled",
        name: "Unsettled ACP",
        executable: process.execPath,
        args: [],
        cwd: TEMP_CWD,
        authorized: true,
        clock: () => TEST_CLOCK,
        timeoutMs: 80,
        shutdownGraceMs: 40,
      },
      (() => {
        stubChild = new StubChildProcess();
        queueMicrotask(() => stubChild!.emit("spawn"));
        return stubChild as unknown as ChildProcess;
      }) as never,
    );

    const engine = new TaskEngine({
      permissions: createTestPermissions(),
      clock: () => TEST_CLOCK,
    });
    engine.registerProvider(HOST_SUBJECT, provider, { provenance: "real" });
    engine.registerAgent(HOST_SUBJECT, {
      ...TEST_AGENT,
      id: "agent-unsettled",
      providerId: "acp-unsettled",
    });

    engine.createTask(HOST_SUBJECT, { id: "t-unsettled", description: "hang" });
    engine.queueTask(HOST_SUBJECT, "t-unsettled", "agent-unsettled");

    // TaskEngine times out logically at 80ms, while child refuses to die and throws kill EPERM.
    const logicalResult = await engine.startTask(HOST_SUBJECT, "t-unsettled", {
      timeoutMs: 80,
    });
    assert.equal(logicalResult.status, "failed");

    // Wait longer than bounded shutdown attempts (grace + killGrace + finalSettle).
    await new Promise((r) => setTimeout(r, 1_350));

    // B1 & B2: EPERM must NOT be treated as exit; provider and TaskEngine must remain busy/draining.
    assert.ok(stubChild !== undefined && stubChild.killCalls >= 2);
    assert.equal(provider.busy, true);
    const drainingState = engine.getExecutionState(HOST_SUBJECT);
    assert.equal(drainingState.phase, "draining");
    assert.equal(drainingState.busy, true);
    assert.equal(drainingState.providerSettled, false);

    // Concurrent direct execution is rejected while busy, and TaskEngine rejects new tasks.
    const busyDirect = await provider.execute(
      makeTask("t-direct-busy"),
      TEST_AGENT,
    );
    assert.equal(busyDirect.status, "failed");
    assert.equal(busyDirect.error?.code, "acp_provider_busy");

    engine.createTask(HOST_SUBJECT, { id: "t-next", description: "next" });
    engine.queueTask(HOST_SUBJECT, "t-next", "agent-unsettled");
    await assert.rejects(
      () => engine.startTask(HOST_SUBJECT, "t-next"),
      EngineBusyError,
    );

    // Once direct child finally exits, capacity is released and unsettledShutdown is recorded.
    stubChild.emitExit(null, "SIGKILL");
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(provider.busy, false);
    const idleState = engine.getExecutionState(HOST_SUBJECT);
    assert.equal(idleState.phase, "idle");
    assert.equal(idleState.providerSettled, true);

    const lastInv = provider.invocations[provider.invocations.length - 1]!;
    assert.equal(lastInv.outcome, "failed");
    assert.equal(lastInv.errorCode, "acp_process_unsettled");
    assert.equal(lastInv.unsettledShutdown, true);
    assert.equal(lastInv.processSettled, true);
  });

  it("propagates cancellation during initialize and session/new handshakes (I1)", async () => {
    for (const mode of ["hang-init", "hang-session-new"]) {
      const provider = makeFakeProvider(mode, {
        timeoutMs: 5_000,
        shutdownGraceMs: 100,
      });
      const ac = new AbortController();
      setTimeout(() => ac.abort(), 80);
      const result = await provider.execute(
        makeTask(`task-${mode}`),
        TEST_AGENT,
        { signal: ac.signal },
      );
      assert.equal(result.status, "cancelled");
      assert.equal(provider.invocations[0]?.processSettled, true);
    }
  });

  it("restricts provider registration to authorized system/operator subjects even with wildcard agent policies (B3)", () => {
    const agentSubject: Subject = Object.freeze({
      id: "rogue-worker",
      kind: "agent",
      agentId: "rogue-worker",
    });
    const operatorSubject: Subject = Object.freeze({
      id: "operator:admin",
      kind: "operator",
    });

    const permissions = new PermissionEngine({
      policies: [
        {
          id: "allow-all-wildcard",
          effect: "allow",
          subjects: ["*"],
          actions: ["*"],
          resources: ["*"],
        },
      ],
    });
    const engine = new TaskEngine({ permissions, clock: () => TEST_CLOCK });

    const p1 = makeFakeProvider("normal", { id: "p-explicit-real" });
    const p2 = makeFakeProvider("normal", { id: "p-omitted-prov" });
    const p3 = makeFakeProvider("normal", { id: "p-explicit-sim" });

    // Agent subject denied for explicit real, omitted provenance, and simulated provenance.
    assert.throws(
      () => engine.registerProvider(agentSubject, p1, { provenance: "real" }),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.registerProvider(agentSubject, p2),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.registerProvider(agentSubject, p3, { provenance: "simulated" }),
      PermissionDeniedError,
    );

    // Structural audit entries recorded for all three denials (subjectId is pseudonymized by auditLog).
    const auditEntries = engine.auditLog.list(HOST_SUBJECT);
    const deniedRegistrations = auditEntries.filter(
      (e) =>
        e.subjectKind === "agent" &&
        e.action === "provider.register" &&
        e.allowed === false,
    );
    assert.equal(deniedRegistrations.length, 3);

    // Authorized operator and system subjects still succeed.
    engine.registerProvider(operatorSubject, p1, { provenance: "real" });
    engine.registerProvider(HOST_SUBJECT, p2);
    assert.equal(engine.providerRegistry.has(HOST_SUBJECT, "p-explicit-real"), true);
    assert.equal(engine.providerRegistry.has(HOST_SUBJECT, "p-omitted-prov"), true);
  });

  it("hides low-level AcpClient, restricts executables, and constrains inherited env (I2)", async () => {
    // Low-level AcpClient is internal, not publicly exported.
    assert.equal("AcpClient" in publicApi, false);

    // Relative executable paths are rejected.
    assert.throws(
      () =>
        new AcpProvider({
          executable: "./relative-acp",
          cwd: TEMP_CWD,
          authorized: true,
        }),
      TypeError,
    );

    // Antigravity preset rejects non-agy executables.
    assert.throws(
      () =>
        createAntigravityAcpProvider({
          executable: process.execPath,
          cwd: TEMP_CWD,
          authorized: false,
        }),
      TypeError,
    );

    // Constrained default env does not inherit arbitrary secret env variables.
    const prevSecret = process.env["UAO_TEST_DUMMY_SECRET"];
    process.env["UAO_TEST_DUMMY_SECRET"] = "do_not_leak_me";
    try {
      const envProvider = makeFakeProvider("env-check");
      const res = await envProvider.execute(makeTask("task-env"), TEST_AGENT);
      assert.equal(res.status, "succeeded");
      assert.equal(res.output, "env_val:none");
    } finally {
      if (prevSecret === undefined) {
        delete process.env["UAO_TEST_DUMMY_SECRET"];
      } else {
        process.env["UAO_TEST_DUMMY_SECRET"] = prevSecret;
      }
    }
  });

  it("validates stop reasons, rejects unsupported values, and enforces resource bounds (I3, I4)", async () => {
    // Unsupported stopReason is rejected without echoing arbitrary untrusted text.
    const badStopProvider = makeFakeProvider("stop-reason:secret_leak_reason");
    const badStop = await badStopProvider.execute(
      makeTask("task-bad-stop"),
      TEST_AGENT,
    );
    assert.equal(badStop.status, "failed");
    assert.equal(badStop.error?.code, "acp_invalid_prompt_result");
    assert.ok(!badStop.error?.message.includes("secret_leak_reason"));
    assert.equal(badStopProvider.invocations[0]?.stopReason, null);

    // Empty streamed chunks are ignored cleanly.
    const emptyChunkProvider = makeFakeProvider("empty-chunks");
    const emptyRes = await emptyChunkProvider.execute(
      makeTask("task-empty-chunks"),
      TEST_AGENT,
    );
    assert.equal(emptyRes.status, "succeeded");
    assert.equal(emptyRes.output, "non-empty");

    // Invocation history is capped to maxInvocations.
    const cappedProvider = makeFakeProvider("normal", {
      authorized: false,
      maxInvocations: 2,
    });
    for (let i = 1; i <= 4; i++) {
      await cappedProvider.execute(makeTask(`task-cap-${i}`), TEST_AGENT);
    }
    assert.equal(cappedProvider.invocations.length, 2);
    assert.equal(cappedProvider.invocations[0]?.taskId, "task-cap-3");
    assert.equal(cappedProvider.invocations[1]?.taskId, "task-cap-4");

    // Outgoing backpressure fails closed when stdin buffer exceeds maxOutgoingQueueBytes.
    class BackpressuredChild extends EventEmitter {
      readonly pid = 515151;
      readonly stdin = (() => {
        const s = new PassThrough();
        Object.defineProperty(s, "writableLength", { get: () => 4_096 });
        return s;
      })();
      readonly stdout = new PassThrough();
      readonly stderr = new PassThrough();
      kill(): boolean {
        queueMicrotask(() => this.emit("exit", 0, null));
        return true;
      }
    }
    const bpProvider = createAcpProviderForTest(
      {
        id: "acp-bp",
        name: "Backpressure ACP",
        executable: process.execPath,
        args: [],
        cwd: TEMP_CWD,
        authorized: true,
        clock: () => TEST_CLOCK,
        maxOutgoingQueueBytes: 1_024,
        shutdownGraceMs: 50,
      },
      (() => {
        const child = new BackpressuredChild();
        queueMicrotask(() => child.emit("spawn"));
        return child as unknown as ChildProcess;
      }) as never,
    );
    const bpRes = await bpProvider.execute(makeTask("task-bp"), TEST_AGENT);
    assert.equal(bpRes.status, "failed");
    assert.equal(bpRes.error?.code, "acp_backpressure_limit");
  });

  it("enforces synchronous prompt completion, UTF-8 validity, truncation, and non-success stop reasons (I5)", async () => {
    // Valid multi-byte UTF-8 fragmented across raw chunks.
    const utf8Ok = await makeFakeProvider("utf8-fragmented").execute(
      makeTask("task-utf8-ok"),
      TEST_AGENT,
    );
    assert.equal(utf8Ok.status, "succeeded");
    assert.equal(utf8Ok.output, "hola 🚀 ACP");

    // Invalid UTF-8 bytes are rejected fail-closed.
    const utf8Bad = await makeFakeProvider("invalid-utf8").execute(
      makeTask("task-utf8-bad"),
      TEST_AGENT,
    );
    assert.equal(utf8Bad.status, "failed");
    assert.equal(utf8Bad.error?.code, "acp_invalid_utf8");

    // Trailing session/update in the same stdout buffer after prompt response cannot mutate output.
    const postUpdate = await makeFakeProvider("post-completion-update").execute(
      makeTask("task-post-update"),
      TEST_AGENT,
    );
    assert.equal(postUpdate.status, "succeeded");
    assert.equal(postUpdate.output, "BEFORE");

    // Trailing malformed frame in the same stdout buffer cannot be overwritten by end_turn success.
    const postMalformed = await makeFakeProvider(
      "post-completion-malformed",
    ).execute(makeTask("task-post-malformed"), TEST_AGENT);
    assert.equal(postMalformed.status, "failed");
    assert.equal(postMalformed.error?.code, "acp_malformed_message");

    // Truncated output is not presented as complete.
    const truncated = await makeFakeProvider("long-output", {
      maxOutputLength: 50,
    }).execute(makeTask("task-trunc"), TEST_AGENT);
    assert.equal(truncated.status, "failed");
    assert.equal(truncated.error?.code, "acp_output_truncated");

    // Non-success stop reasons are distinguished from normal completion.
    for (const reason of ["max_tokens", "max_turn_requests", "refusal"]) {
      const res = await makeFakeProvider(`stop-reason:${reason}`).execute(
        makeTask(`task-stop-${reason}`),
        TEST_AGENT,
      );
      assert.equal(res.status, "failed");
      assert.equal(res.error?.code, `acp_stop_reason_${reason}`);
    }
  });

  it("validates permission requests against active session, option uniqueness, and cancellation (I6)", async () => {
    const dupRes = await makeFakeProvider("perm-duplicate-ids").execute(
      makeTask("task-perm-dup"),
      TEST_AGENT,
    );
    assert.equal(dupRes.status, "succeeded");
    assert.equal(dupRes.output, 'perm:{"outcome":"cancelled"}');

    const wrongSessionRes = await makeFakeProvider("perm-wrong-session").execute(
      makeTask("task-perm-wrong"),
      TEST_AGENT,
    );
    assert.equal(wrongSessionRes.status, "succeeded");
    assert.equal(wrongSessionRes.output, 'perm:{"outcome":"cancelled"}');

    // Permission request arriving after cancellation receives cancelled outcome.
    const cancelPermProvider = makeFakeProvider("perm-after-cancel", {
      timeoutMs: 5_000,
      shutdownGraceMs: 200,
    });
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 80);
    const afterCancelRes = await cancelPermProvider.execute(
      makeTask("task-perm-after-cancel"),
      TEST_AGENT,
      { signal: ac.signal },
    );
    assert.equal(afterCancelRes.status, "cancelled");
    assert.equal(cancelPermProvider.invocations[0]?.processSettled, true);
  });

  it("exercises full smoke orchestration offline with strict match, structural report, and safe temp cleanup (B4)", async () => {
    const smokeModuleUrl = pathToFileURL(
      path.join(REPO_ROOT, "scripts", "smoke-antigravity-acp.mjs"),
    ).href;
    const { runAntigravitySmokeTest } = (await import(smokeModuleUrl)) as {
      runAntigravitySmokeTest: (options: {
        providerFactory: (cwd: string) => AcpProvider;
        timeoutMs?: number;
        provenance?: "real" | "simulated";
      }) => Promise<{
        ok: boolean;
        report: Record<string, unknown>;
        tempCwd: string;
      }>;
    };

    // 1. Exact reply passes, cleans temp dir, and omits raw output/stderr/sessionId.
    const okRun = await runAntigravitySmokeTest({
      provenance: "simulated",
      timeoutMs: 5_000,
      providerFactory: (cwd) => makeFakeProvider("exact-ok", { cwd }),
    });
    assert.equal(okRun.ok, true);
    assert.equal(okRun.report["status"], "succeeded");
    assert.equal(okRun.report["exactMatch"], true);
    assert.equal(okRun.report["normalCompletion"], true);
    assert.equal(okRun.report["processSettled"], true);
    assert.equal(okRun.report["tempDirCleaned"], true);
    assert.equal(okRun.report["tempDirPreserved"], false);
    assert.equal("output" in okRun.report, false);
    assert.equal("stderr" in okRun.report, false);
    assert.equal("sessionId" in okRun.report, false);
    assert.equal(existsSync(okRun.tempCwd), false);

    // 2. Whitespace-padded output fails strict exact comparison (no trim()).
    const paddedRun = await runAntigravitySmokeTest({
      provenance: "simulated",
      timeoutMs: 5_000,
      providerFactory: (cwd) => makeFakeProvider("padded-ok", { cwd }),
    });
    assert.equal(paddedRun.ok, false);
    assert.equal(paddedRun.report["exactMatch"], false);
    assert.equal(paddedRun.report["tempDirCleaned"], true);

    // 3. Non-normal stop reason fails smoke test.
    const maxTokensRun = await runAntigravitySmokeTest({
      provenance: "simulated",
      timeoutMs: 5_000,
      providerFactory: (cwd) =>
        makeFakeProvider("stop-reason:max_tokens", { cwd }),
    });
    assert.equal(maxTokensRun.ok, false);
    assert.equal(maxTokensRun.report["normalCompletion"], false);
    assert.equal(maxTokensRun.report["errorCode"], "acp_stop_reason_max_tokens");

    // 4. Unsettled shutdown preserves temp directory and reports uncertainty.
    class HangingChild extends EventEmitter {
      readonly pid = 616161;
      readonly stdin = new PassThrough();
      readonly stdout = new PassThrough();
      readonly stderr = new PassThrough();
      kill(): boolean {
        return false;
      }
      finish(): void {
        this.emit("exit", null, "SIGKILL");
      }
    }
    let hangingChild: HangingChild | undefined;
    const unsettledRun = await runAntigravitySmokeTest({
      provenance: "simulated",
      timeoutMs: 80,
      providerFactory: (cwd) =>
        createAcpProviderForTest(
          {
            id: "acp-smoke-hang",
            name: "Smoke Hang",
            executable: process.execPath,
            args: [],
            cwd,
            authorized: true,
            clock: () => TEST_CLOCK,
            timeoutMs: 80,
            shutdownGraceMs: 30,
          },
          (() => {
            hangingChild = new HangingChild();
            queueMicrotask(() => hangingChild!.emit("spawn"));
            return hangingChild as unknown as ChildProcess;
          }) as never,
        ),
    });
    try {
      assert.equal(unsettledRun.ok, false);
      assert.equal(unsettledRun.report["processSettled"], false);
      assert.equal(unsettledRun.report["tempDirCleaned"], false);
      assert.equal(unsettledRun.report["tempDirPreserved"], true);
      assert.equal(existsSync(unsettledRun.tempCwd), true);
    } finally {
      hangingChild?.finish();
      await new Promise((r) => setTimeout(r, 20));
      rmSync(unsettledRun.tempCwd, { recursive: true, force: true });
    }
  });
});
