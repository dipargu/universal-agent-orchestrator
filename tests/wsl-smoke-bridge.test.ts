import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import { describe, it } from "node:test";

import {
  APPROVED_WSL_SMOKE_PROMPT,
  AntigravityWslSmokeProvider,
  DEFAULT_WSL_EXECUTABLE,
  EngineBusyError,
  EXPECTED_WSL_SMOKE_REPLY,
  PermissionEngine,
  TaskEngine,
  WSL_SETTLEMENT_FIXED_ARGS,
  WSL_SMOKE_FIXED_ARGS,
  probeWslSmokeRuntime,
  verifyWslSmokeSettlement,
  type WslSpawnFn,
} from "../src/index.js";

const HOST = Object.freeze({ id: "system:test", kind: "system" as const });

function createFakeChildProcess(options: {
  readonly pid?: number;
  readonly stdout?: string;
  readonly stderr?: string;
  readonly exitCode?: number | null;
  readonly delayMs?: number;
  readonly hangUntilKilled?: boolean;
  readonly spawnErrorCode?: string;
}): ChildProcess {
  const proc = new EventEmitter() as ChildProcess & {
    killed: boolean;
    kill: (signal?: NodeJS.Signals | number) => boolean;
  };
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  Object.defineProperty(proc, "pid", {
    value: options.spawnErrorCode ? undefined : (options.pid ?? 4242),
    configurable: true,
  });
  Object.defineProperty(proc, "stdout", { value: stdout, configurable: true });
  Object.defineProperty(proc, "stderr", { value: stderr, configurable: true });
  proc.killed = false;

  let closed = false;
  const emitClose = (code: number | null, signal: NodeJS.Signals | null) => {
    if (closed) return;
    closed = true;
    stdout.end();
    stderr.end();
    proc.emit("close", code, signal);
  };

  proc.kill = (sig?: NodeJS.Signals | number) => {
    proc.killed = true;
    setImmediate(() => {
      emitClose(null, typeof sig === "string" ? sig : "SIGTERM");
    });
    return true;
  };

  if (options.spawnErrorCode) {
    setImmediate(() => {
      const err = Object.assign(new Error("spawn failed"), {
        code: options.spawnErrorCode,
      });
      proc.emit("error", err);
    });
    return proc;
  }

  if (!options.hangUntilKilled) {
    const delay = options.delayMs ?? 5;
    setTimeout(() => {
      if (closed) return;
      if (options.stdout) stdout.write(options.stdout);
      if (options.stderr) stderr.write(options.stderr);
      emitClose(options.exitCode ?? 0, null);
    }, delay);
  }

  return proc;
}

function validSmokeReportJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    status: "succeeded",
    exactMatch: true,
    normalCompletion: true,
    outputLength: EXPECTED_WSL_SMOKE_REPLY.length,
    stopReason: "end_turn",
    errorCode: null,
    processSettled: true,
    unsettledShutdown: false,
    executionPhase: "idle",
    providerSettled: true,
    orphanedExecutions: 0,
    deniedPermissionRequests: 0,
    rejectedUnsupportedRequests: 0,
    tempDirCleaned: true,
    tempDirPreserved: false,
    telemetry: {
      simulated: false,
      executionMs: 8123.4,
      usage: "unknown",
      usageSource: "unknown",
      cost: "unknown",
      quota: "unknown",
    },
    ...overrides,
  });
}

function createTestEngine(timeoutMs = 5_000): TaskEngine {
  const permissions = new PermissionEngine({
    policies: [
      {
        id: "allow-host",
        effect: "allow",
        subjects: [HOST.id],
        actions: ["*"],
        resources: ["*"],
      },
    ],
  });
  return new TaskEngine({ permissions, executionTimeoutMs: timeoutMs });
}

describe("AntigravityWslSmokeProvider", () => {
  it("invokes fixed wsl.exe arguments with shell:false and records real provenance + distinct bridge/Linux durations", async () => {
    const spawnCalls: Array<{
      command: string;
      args: readonly string[];
      shell: boolean;
      env: Readonly<Record<string, string>>;
    }> = [];

    const spawnFn: WslSpawnFn = (command, args, opts) => {
      spawnCalls.push({ command, args, shell: opts.shell, env: opts.env });
      return createFakeChildProcess({
        stdout: validSmokeReportJson(),
        exitCode: 0,
        delayMs: 15,
      });
    };

    const provider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn,
      skipExecutableAccessCheck: true,
    });

    const engine = createTestEngine();
    engine.registerProvider(HOST, provider, { provenance: "real" });
    engine.registerAgent(HOST, {
      id: "live-agent",
      name: "Live Agent",
      providerId: provider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    engine.createTask(HOST, {
      id: "live-1",
      description: APPROVED_WSL_SMOKE_PROMPT,
    });
    engine.queueTask(HOST, "live-1", "live-agent");
    const result = await engine.startTask(HOST, "live-1");

    assert.equal(spawnCalls.length, 1);
    assert.equal(spawnCalls[0]?.command, DEFAULT_WSL_EXECUTABLE);
    assert.equal(spawnCalls[0]?.shell, false);
    assert.deepEqual(spawnCalls[0]?.args, WSL_SMOKE_FIXED_ARGS);
    assert.equal(spawnCalls[0]?.env["WSLENV"], undefined);

    assert.equal(result.status, "succeeded");
    assert.equal(result.output, EXPECTED_WSL_SMOKE_REPLY);
    assert.equal(result.usage, undefined);

    // Only one user task exists in Windows TaskEngine (nested smoke runtime is not counted twice).
    assert.equal(engine.taskRegistry.list(HOST).length, 1);

    const telemetry = engine.getTaskTelemetry(HOST, "live-1");
    assert.ok(telemetry);
    assert.equal(telemetry.simulated, false);
    assert.equal(telemetry.usage, "unknown");
    assert.equal(telemetry.cost, "unknown");
    assert.equal(telemetry.quota, "unknown");

    const record = provider.getExecutionForTask("live-1");
    assert.ok(record);
    assert.equal(typeof record.bridgeDurationMs, "number");
    assert.equal(record.linuxExecutionMs, 8123.4);
    assert.equal(record.logicalStatus, "succeeded");
    assert.equal(record.bridgeProcessExited, true);
    assert.equal(record.linuxProcessSettled, true);
    assert.equal(record.settlementEvidence, "linux_report");
    assert.equal(record.exactMatch, true);
    assert.equal(record.tempDirCleaned, true);

    const execState = engine.getExecutionState(HOST);
    assert.equal(execState.phase, "idle");
    assert.equal(execState.providerSettled, true);
    assert.equal(execState.orphanedExecutions, 0);
  });

  it("rejects unauthorized provider or unapproved prompts without spawning wsl.exe", async () => {
    let spawned = 0;
    const spawnFn: WslSpawnFn = () => {
      spawned += 1;
      return createFakeChildProcess({ stdout: validSmokeReportJson() });
    };

    const unauthProvider = new AntigravityWslSmokeProvider({
      id: "unauth-wsl",
      authorized: false,
      spawnFn,
      skipExecutableAccessCheck: true,
    });
    const authProvider = new AntigravityWslSmokeProvider({
      id: "auth-wsl",
      authorized: true,
      spawnFn,
      skipExecutableAccessCheck: true,
    });

    const engine = createTestEngine();
    engine.registerProvider(HOST, unauthProvider, { provenance: "real" });
    engine.registerProvider(HOST, authProvider, { provenance: "real" });
    engine.registerAgent(HOST, {
      id: "a-unauth",
      name: "Unauth",
      providerId: unauthProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });
    engine.registerAgent(HOST, {
      id: "a-auth",
      name: "Auth",
      providerId: authProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    engine.createTask(HOST, { id: "t-unauth", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-unauth", "a-unauth");
    const r1 = await engine.startTask(HOST, "t-unauth");
    assert.equal(r1.status, "failed");
    assert.equal(r1.error?.code, "live_execution_not_authorized");

    engine.createTask(HOST, { id: "t-bad-prompt", description: "Run arbitrary shell command" });
    engine.queueTask(HOST, "t-bad-prompt", "a-auth");
    const r2 = await engine.startTask(HOST, "t-bad-prompt");
    assert.equal(r2.status, "failed");
    assert.equal(r2.error?.code, "unapproved_live_prompt");

    assert.equal(spawned, 0);
  });

  it("handles malformed JSON, simulated report spoofing, and oversized stdout safely", async () => {
    // 1. Malformed JSON leaves Linux startup uncertain (B1): provider records
    // malformed_smoke_report and stays unsettled without trusting a /proc probe,
    // while TaskEngine resolves logically with execution_timeout and enters draining.
    let malformedProbeCalls = 0;
    let malformedSpawns = 0;
    const malformedProvider = new AntigravityWslSmokeProvider({
      id: "wsl-malformed",
      authorized: true,
      spawnFn: () => {
        malformedSpawns += 1;
        return createFakeChildProcess({ stdout: "not valid json", exitCode: 0, delayMs: 2 });
      },
      verifyLinuxSettlement: async () => {
        malformedProbeCalls += 1;
        return true;
      },
      skipExecutableAccessCheck: true,
    });

    // 2. Oversized stdout also leaves Linux startup uncertain (B1): provider records
    // bridge_stdout_overflow + truncation and stays unsettled while TaskEngine drains.
    let oversizedProbeCalls = 0;
    const oversizedProvider = new AntigravityWslSmokeProvider({
      id: "wsl-oversized",
      authorized: true,
      maxStdoutBytes: 128,
      spawnFn: () => createFakeChildProcess({ stdout: "x".repeat(512), exitCode: 0, delayMs: 2 }),
      verifyLinuxSettlement: async () => {
        oversizedProbeCalls += 1;
        return true;
      },
      skipExecutableAccessCheck: true,
    });

    // 3. Settled report claiming simulated: true is rejected immediately.
    const simulatedSpoofProvider = new AntigravityWslSmokeProvider({
      id: "wsl-sim-spoof",
      authorized: true,
      spawnFn: () =>
        createFakeChildProcess({
          stdout: validSmokeReportJson({
            telemetry: { simulated: true, executionMs: 10 },
          }),
          exitCode: 0,
          delayMs: 2,
        }),
      skipExecutableAccessCheck: true,
    });

    // 4. Valid structured Linux report with processSettled: false runs settlement probe.
    let validReportProbeCalls = 0;
    const unsettledReportProvider = new AntigravityWslSmokeProvider({
      id: "wsl-unsettled-report",
      authorized: true,
      spawnFn: () =>
        createFakeChildProcess({
          stdout: validSmokeReportJson({ processSettled: false }),
          exitCode: 1,
          delayMs: 2,
        }),
      verifyLinuxSettlement: async () => {
        validReportProbeCalls += 1;
        return true;
      },
      skipExecutableAccessCheck: true,
    });

    const engine = createTestEngine(80);
    for (const p of [
      malformedProvider,
      oversizedProvider,
      simulatedSpoofProvider,
      unsettledReportProvider,
    ]) {
      engine.registerProvider(HOST, p, { provenance: "real" });
      engine.registerAgent(HOST, {
        id: `agent-${p.id}`,
        name: p.id,
        providerId: p.id,
        role: "worker",
        tier: "free",
        enabled: true,
      });
    }

    engine.createTask(HOST, { id: "t-mal", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-mal", "agent-wsl-malformed");
    const rMal = await engine.startTask(HOST, "t-mal", { timeoutMs: 80 });
    assert.equal(rMal.status, "failed");
    assert.equal(rMal.error?.code, "execution_timeout");
    assert.equal(engine.getExecutionState(HOST).phase, "draining");
    assert.equal(engine.getExecutionState(HOST).providerSettled, false);
    assert.equal(malformedProbeCalls, 0);
    assert.equal(malformedProvider.containmentState.unsettled, true);
    const malRec = malformedProvider.getExecutionForTask("t-mal");
    assert.ok(malRec);
    assert.equal(malRec.errorCode, "malformed_smoke_report");
    assert.equal(malRec.bridgeProcessExited, true);
    assert.equal(malRec.linuxProcessSettled, false);
    assert.equal(malRec.settlementEvidence, "uncertain");

    // External TaskEngine slot recovery unblocks other providers while keeping malformedProvider blocked.
    assert.equal(engine.recoverExecutionSlot(HOST).recovered, true);
    engine.createTask(HOST, { id: "t-mal-retry", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-mal-retry", "agent-wsl-malformed");
    const rMalRetry = await engine.startTask(HOST, "t-mal-retry");
    assert.equal(rMalRetry.status, "failed");
    assert.equal(rMalRetry.error?.code, "provider_busy");
    assert.equal(malformedSpawns, 1);

    engine.createTask(HOST, { id: "t-over", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-over", "agent-wsl-oversized");
    const rOver = await engine.startTask(HOST, "t-over", { timeoutMs: 80 });
    assert.equal(rOver.status, "failed");
    assert.equal(rOver.error?.code, "execution_timeout");
    assert.equal(engine.getExecutionState(HOST).phase, "draining");
    assert.equal(oversizedProbeCalls, 0);
    assert.equal(oversizedProvider.containmentState.unsettled, true);
    const overRec = oversizedProvider.getExecutionForTask("t-over");
    assert.ok(overRec);
    assert.equal(overRec.errorCode, "bridge_stdout_overflow");
    assert.equal(overRec.stdoutTruncated, true);
    assert.equal(overRec.bridgeProcessExited, true);
    assert.equal(overRec.linuxProcessSettled, false);
    assert.equal(overRec.settlementEvidence, "uncertain");

    assert.equal(engine.recoverExecutionSlot(HOST).recovered, true);

    engine.createTask(HOST, { id: "t-spoof", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-spoof", "agent-wsl-sim-spoof");
    const rSpoof = await engine.startTask(HOST, "t-spoof");
    assert.equal(rSpoof.status, "failed");
    assert.equal(rSpoof.error?.code, "unexpected_simulated_report");
    assert.equal(simulatedSpoofProvider.getExecutionForTask("t-spoof")?.settlementEvidence, "linux_report");
    assert.equal(engine.getExecutionState(HOST).phase, "idle");

    engine.createTask(HOST, { id: "t-probe", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-probe", "agent-wsl-unsettled-report");
    const rProbe = await engine.startTask(HOST, "t-probe");
    assert.equal(rProbe.status, "failed");
    assert.equal(rProbe.error?.code, "unsettled_linux_runtime");
    assert.equal(validReportProbeCalls, 1);
    assert.equal(unsettledReportProvider.getExecutionForTask("t-probe")?.settlementEvidence, "settlement_probe");
  });

  it("keeps TaskEngine draining and blocks capacity on timeout when Linux process settlement is uncertain", async () => {
    const hangingProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      timeoutMs: 1_000,
      spawnFn: () => createFakeChildProcess({ hangUntilKilled: true }),
      // Simulate uncertain Linux settlement even after Windows wsl.exe is terminated.
      verifyLinuxSettlement: async () => false,
      skipExecutableAccessCheck: true,
    });

    const engine = createTestEngine(60);
    engine.registerProvider(HOST, hangingProvider, { provenance: "real" });
    engine.registerAgent(HOST, {
      id: "live-hang",
      name: "Live Hang",
      providerId: hangingProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    engine.createTask(HOST, { id: "t-hang", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-hang", "live-hang");

    const result = await engine.startTask(HOST, "t-hang", { timeoutMs: 60 });
    assert.equal(result.status, "failed");
    assert.equal(result.error?.code, "execution_timeout");

    // Allow the async settlement probe to run after wsl.exe termination.
    await new Promise((r) => setTimeout(r, 40));

    // Slot MUST remain draining with providerSettled: false!
    const state = engine.getExecutionState(HOST);
    assert.equal(state.phase, "draining");
    assert.equal(state.busy, true);
    assert.equal(state.logicallyFinished, true);
    assert.equal(state.providerSettled, false);

    const record = hangingProvider.getExecutionForTask("t-hang");
    assert.ok(record);
    assert.equal(record.bridgeProcessExited, true);
    assert.equal(record.linuxProcessSettled, false);
    assert.equal(record.settlementEvidence, "uncertain");

    // Subsequent task start is blocked while draining.
    engine.createTask(HOST, { id: "t-next", description: APPROVED_WSL_SMOKE_PROMPT });
    engine.queueTask(HOST, "t-next", "live-hang");
    await assert.rejects(() => engine.startTask(HOST, "t-next"), EngineBusyError);

    // Explicit authorized recovery releases the slot and tracks the orphaned execution.
    const recovery = engine.recoverExecutionSlot(HOST);
    assert.equal(recovery.recovered, true);
    assert.equal(recovery.previousPhase, "draining");
    assert.equal(recovery.orphanedExecutions, 1);
    assert.equal(engine.getExecutionState(HOST).phase, "idle");
  });

  it("probes WSL2 runtime identity and isolation prerequisites accurately", async () => {
    const okProbe = await probeWslSmokeRuntime({
      skipExecutableAccessCheck: true,
      spawnFn: () =>
        createFakeChildProcess({
          stdout: JSON.stringify({
            username: "uaosmoke",
            uid: 1001,
            runtimeDirPresent: true,
            smokeScriptPresent: true,
            agyExecutablePresent: true,
            windowsDrivesUnmounted: true,
            wslInteropDisabled: true,
          }),
          exitCode: 0,
        }),
    });
    assert.equal(okProbe.available, true);
    assert.equal(okProbe.checks.userIsUaosmoke, true);
    assert.equal(okProbe.checks.notRoot, true);
    assert.equal(okProbe.checks.windowsDrivesUnmounted, true);
    assert.equal(okProbe.checks.wslInteropDisabled, true);

    // Misconfigured runtime: Windows drives mounted & running as root
    const badProbe = await probeWslSmokeRuntime({
      skipExecutableAccessCheck: true,
      spawnFn: () =>
        createFakeChildProcess({
          stdout: JSON.stringify({
            username: "root",
            uid: 0,
            runtimeDirPresent: true,
            smokeScriptPresent: true,
            agyExecutablePresent: true,
            windowsDrivesUnmounted: false,
            wslInteropDisabled: false,
          }),
          exitCode: 0,
        }),
    });
    assert.equal(badProbe.available, false);
    assert.ok(badProbe.reason.includes("user is not uaosmoke"));
    assert.ok(badProbe.reason.includes("Windows drives mounted"));
    assert.ok(badProbe.reason.includes("WSL interop enabled"));
  });

  it("B1 regression: pre-aborted signal never spawns wsl.exe and leaves provider settled", async () => {
    let spawnCount = 0;
    const spawnFn: WslSpawnFn = () => {
      spawnCount += 1;
      return createFakeChildProcess({ stdout: validSmokeReportJson() });
    };

    const provider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn,
      skipExecutableAccessCheck: true,
    });

    const controller = new AbortController();
    controller.abort();

    const task = {
      id: "t-pre-aborted",
      description: APPROVED_WSL_SMOKE_PROMPT,
      priority: "high" as const,
      status: "running" as const,
      createdAt: "2026-12-21T18:00:00.000Z",
      updatedAt: "2026-12-21T18:00:00.000Z",
      assignedAgentId: "live-agent",
    };
    const agent = {
      id: "live-agent",
      name: "Live Agent",
      providerId: provider.id,
      role: "worker" as const,
      tier: "free" as const,
      enabled: true,
    };

    const result = await provider.execute(task, agent, {
      signal: controller.signal,
    });

    assert.equal(spawnCount, 0);
    assert.equal(result.status, "cancelled");
    assert.equal(provider.containmentState.inFlight, false);
    assert.equal(provider.containmentState.unsettled, false);
    const rec = provider.getExecutionForTask("t-pre-aborted");
    assert.ok(rec);
    assert.equal(rec.settlementEvidence, "not_started");
    assert.equal(rec.linuxProcessSettled, true);

    // Probe and settlement verifier also refuse to spawn on pre-aborted signal.
    const probeRes = await probeWslSmokeRuntime({
      spawnFn,
      signal: controller.signal,
      skipExecutableAccessCheck: true,
    });
    assert.equal(probeRes.available, false);
    const settled = await verifyWslSmokeSettlement({
      spawnFn,
      signal: controller.signal,
      skipExecutableAccessCheck: true,
    });
    assert.equal(settled, false);
    assert.equal(spawnCount, 0);
  });

  it("B1 regression: settlement verification fails closed on inspection errors, missing self PID, root identity, or lingering uaosmoke processes", async () => {
    // Verify the fixed settlement script never reads /proc/*/environ and distinguishes ENOENT/ESRCH.
    const settlementScript = WSL_SETTLEMENT_FIXED_ARGS.at(-1) ?? "";
    assert.equal(settlementScript.includes("environ"), false);
    assert.ok(settlementScript.includes("ENOENT"));
    assert.ok(settlementScript.includes("ESRCH"));
    assert.ok(settlementScript.includes("selfVisible"));

    const cases: Array<{ name: string; payload: Record<string, unknown>; expected: boolean }> = [
      {
        name: "valid clean non-root self-visible scan",
        payload: {
          username: "uaosmoke",
          uid: 1001,
          euid: 1001,
          selfVisible: true,
          otherUserProcesses: 0,
          inspectionErrors: 0,
          settled: true,
        },
        expected: true,
      },
      {
        name: "inspection error (EACCES/EPERM/EIO)",
        payload: {
          username: "uaosmoke",
          uid: 1001,
          euid: 1001,
          selfVisible: true,
          otherUserProcesses: 0,
          inspectionErrors: 1,
          settled: false,
        },
        expected: false,
      },
      {
        name: "spoofed settled:true with inspectionErrors > 0",
        payload: {
          username: "uaosmoke",
          uid: 1001,
          euid: 1001,
          selfVisible: true,
          otherUserProcesses: 0,
          inspectionErrors: 1,
          settled: true,
        },
        expected: false,
      },
      {
        name: "self PID not visible",
        payload: {
          username: "uaosmoke",
          uid: 1001,
          euid: 1001,
          selfVisible: false,
          otherUserProcesses: 0,
          inspectionErrors: 0,
          settled: true,
        },
        expected: false,
      },
      {
        name: "root uid rejected",
        payload: {
          username: "uaosmoke",
          uid: 0,
          euid: 0,
          selfVisible: true,
          otherUserProcesses: 0,
          inspectionErrors: 0,
          settled: true,
        },
        expected: false,
      },
      {
        name: "lingering helper or zombie under uaosmoke",
        payload: {
          username: "uaosmoke",
          uid: 1001,
          euid: 1001,
          selfVisible: true,
          otherUserProcesses: 1,
          inspectionErrors: 0,
          settled: true,
        },
        expected: false,
      },
    ];

    for (const c of cases) {
      const ok = await verifyWslSmokeSettlement({
        skipExecutableAccessCheck: true,
        spawnFn: () =>
          createFakeChildProcess({
            stdout: JSON.stringify(c.payload),
            exitCode: 0,
          }),
      });
      assert.equal(ok, c.expected, `case failed: ${c.name}`);
    }
  });

  it("B1 regression: Windows termination during uncertain startup preserves unsettled state even if /proc scan looks clean", async () => {
    let spawnCount = 0;
    let settlementProbeCalls = 0;

    const provider = new AntigravityWslSmokeProvider({
      authorized: true,
      timeoutMs: 1_000,
      spawnFn: () => {
        spawnCount += 1;
        return createFakeChildProcess({ hangUntilKilled: true });
      },
      // Even a clean probe cannot rule out delayed startup after Windows kills wsl.exe mid-startup.
      verifyLinuxSettlement: async () => {
        settlementProbeCalls += 1;
        return true;
      },
      skipExecutableAccessCheck: true,
    });

    const engine = createTestEngine(50);
    engine.registerProvider(HOST, provider, { provenance: "real" });
    engine.registerAgent(HOST, {
      id: "live-delayed",
      name: "Live Delayed",
      providerId: provider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    engine.createTask(HOST, {
      id: "t-delayed",
      description: APPROVED_WSL_SMOKE_PROMPT,
    });
    engine.queueTask(HOST, "t-delayed", "live-delayed");

    const r1 = await engine.startTask(HOST, "t-delayed", { timeoutMs: 50 });
    assert.equal(r1.status, "failed");
    assert.equal(r1.error?.code, "execution_timeout");

    await new Promise((r) => setTimeout(r, 30));

    assert.equal(settlementProbeCalls, 0);
    assert.equal(provider.containmentState.inFlight, true);
    assert.equal(provider.containmentState.unsettled, true);
    assert.equal(provider.containmentState.unsettledTaskId, "t-delayed");
    assert.equal(provider.getExecutionForTask("t-delayed")?.linuxProcessSettled, false);
    assert.equal(provider.getExecutionForTask("t-delayed")?.settlementEvidence, "uncertain");

    // Even if TaskEngine externally recovers its logical slot, the provider stays blocked.
    engine.recoverExecutionSlot(HOST);
    engine.createTask(HOST, {
      id: "t-after-uncertain",
      description: APPROVED_WSL_SMOKE_PROMPT,
    });
    engine.queueTask(HOST, "t-after-uncertain", "live-delayed");
    const r2 = await engine.startTask(HOST, "t-after-uncertain");
    assert.equal(r2.status, "failed");
    assert.equal(r2.error?.code, "provider_busy");
    assert.equal(spawnCount, 1);
  });

  it("B3 regression: probe fails closed on failed /proc reads, respects preflight cancellation, and rejects changed runtime without inference", async () => {
    // 1. Failed /proc/mounts read or failed interop inspection must fail closed.
    const failedMountProbe = await probeWslSmokeRuntime({
      skipExecutableAccessCheck: true,
      spawnFn: () =>
        createFakeChildProcess({
          stdout: JSON.stringify({
            username: "uaosmoke",
            uid: 1001,
            euid: 1001,
            gid: 1001,
            runtimeDirPresent: true,
            smokeScriptPresent: true,
            agyExecutablePresent: true,
            mountsReadOk: false,
            windowsDrivesUnmounted: true,
            interopCheckOk: true,
            wslInteropDisabled: true,
          }),
          exitCode: 0,
        }),
    });
    assert.equal(failedMountProbe.available, false);

    const failedInteropProbe = await probeWslSmokeRuntime({
      skipExecutableAccessCheck: true,
      spawnFn: () =>
        createFakeChildProcess({
          stdout: JSON.stringify({
            username: "uaosmoke",
            uid: 1001,
            euid: 1001,
            gid: 1001,
            runtimeDirPresent: true,
            smokeScriptPresent: true,
            agyExecutablePresent: true,
            mountsReadOk: true,
            windowsDrivesUnmounted: true,
            interopCheckOk: false,
            wslInteropDisabled: true,
          }),
          exitCode: 0,
        }),
    });
    assert.equal(failedInteropProbe.available, false);

    // 2. Fixed smoke invocation embeds isolation check before importing smoke script.
    const smokeInline = WSL_SMOKE_FIXED_ARGS.at(-1) ?? "";
    assert.ok(smokeInline.includes("live_isolation_preflight_failed"));
    assert.ok(smokeInline.includes("drvfs"));
    assert.ok(smokeInline.includes("WSLInterop"));

    // 3. Cancellation during preflight aborts cleanly without spawning wsl.exe.
    let spawnCount = 0;
    const controller = new AbortController();
    const cancelProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn: () => {
        spawnCount += 1;
        return createFakeChildProcess({ stdout: validSmokeReportJson() });
      },
      verifyRuntimeIsolation: async ({ signal }) => {
        controller.abort();
        assert.equal(signal?.aborted, true);
        return {
          available: true,
          checkedAt: "2026-12-21T18:00:00.000Z",
          reason: "ok",
          checks: {
            wslBinaryPresent: true,
            userIsUaosmoke: true,
            notRoot: true,
            runtimeDirPresent: true,
            smokeScriptPresent: true,
            agyExecutablePresent: true,
            windowsDrivesUnmounted: true,
            wslInteropDisabled: true,
          },
        };
      },
      skipExecutableAccessCheck: true,
    });

    const task = {
      id: "t-preflight-cancel",
      description: APPROVED_WSL_SMOKE_PROMPT,
      priority: "high" as const,
      status: "running" as const,
      createdAt: "2026-12-21T18:00:00.000Z",
      updatedAt: "2026-12-21T18:00:00.000Z",
      assignedAgentId: "live-agent",
    };
    const agent = {
      id: "live-agent",
      name: "Live Agent",
      providerId: cancelProvider.id,
      role: "worker" as const,
      tier: "free" as const,
      enabled: true,
    };

    const cancelRes = await cancelProvider.execute(task, agent, {
      signal: controller.signal,
    });
    assert.equal(cancelRes.status, "cancelled");
    assert.equal(spawnCount, 0);
    assert.equal(cancelProvider.containmentState.inFlight, false);
    assert.equal(cancelProvider.containmentState.unsettled, false);

    // 4. Failed preflight rejects execution without invoking wsl.exe or inference.
    const failedPreflightProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn: () => {
        spawnCount += 1;
        return createFakeChildProcess({ stdout: validSmokeReportJson() });
      },
      verifyRuntimeIsolation: async () => ({
        available: false,
        checkedAt: "2026-12-21T18:00:00.000Z",
        reason: "Windows drives mounted after WSL restart.",
        checks: {
          wslBinaryPresent: true,
          userIsUaosmoke: true,
          notRoot: true,
          runtimeDirPresent: true,
          smokeScriptPresent: true,
          agyExecutablePresent: true,
          windowsDrivesUnmounted: false,
          wslInteropDisabled: true,
        },
      }),
      skipExecutableAccessCheck: true,
    });

    const failRes = await failedPreflightProvider.execute(
      { ...task, id: "t-preflight-fail" },
      agent,
    );
    assert.equal(failRes.status, "failed");
    assert.equal(failRes.error?.code, "live_isolation_preflight_failed");
    assert.equal(spawnCount, 0);
    assert.equal(failedPreflightProvider.containmentState.unsettled, false);
  });
});
