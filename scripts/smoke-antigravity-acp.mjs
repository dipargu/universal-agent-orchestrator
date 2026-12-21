// Explicitly opt-in live Antigravity ACP smoke test (excluded from `npm test`).
// Requires `npm run build` first and explicit owner authorization via:
//   $env:UAO_AUTHORIZE_LIVE_ACP_SMOKE = "1"; node scripts/smoke-antigravity-acp.mjs
//
// Before running, the owner must independently verify effective sandbox
// restrictions, execution mode, filesystem restrictions, account/billing
// configuration, and zero unintended charges.

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PermissionEngine,
  TaskEngine,
  createAntigravityAcpProvider,
} from "../dist/index.js";

export const DEFAULT_SMOKE_TIMEOUT_MS = 30_000;
export const EXPECTED_REPLY = "UAO_ACP_OK";

const HOST = Object.freeze({ id: "host", kind: "system" });

/**
 * Runs the single-prompt Antigravity ACP smoke orchestration.
 * Accepts an optional `providerFactory` for deterministic offline testing.
 * Never prints raw provider output, stderr, or untrusted RPC error messages.
 */
export async function runAntigravitySmokeTest(options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_SMOKE_TIMEOUT_MS;
  const tempRoot = options.tempRoot ?? os.tmpdir();
  const provenance = options.provenance ?? "real";
  const tempCwd = mkdtempSync(path.join(tempRoot, "uao-acp-smoke-"));

  let tempDirCleaned = false;
  let provider;
  let engine;

  try {
    const permissions = new PermissionEngine({
      policies: [
        {
          id: "allow-host-smoke",
          effect: "allow",
          subjects: [HOST.id],
          actions: ["*"],
          resources: ["*"],
        },
      ],
    });

    engine = new TaskEngine({
      permissions,
      executionTimeoutMs: timeoutMs,
    });

    provider =
      typeof options.providerFactory === "function"
        ? options.providerFactory(tempCwd)
        : createAntigravityAcpProvider({
            cwd: tempCwd,
            authorized: true,
            timeoutMs,
            shutdownGraceMs: 2_000,
            ...(options.executable !== undefined
              ? { executable: options.executable }
              : {}),
          });

    engine.registerProvider(HOST, provider, { provenance });
    engine.registerAgent(HOST, {
      id: "agy-smoke-agent",
      name: "Antigravity Smoke Agent",
      providerId: provider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    engine.createTask(HOST, {
      id: "smoke-task-1",
      description: `Reply with exactly: ${EXPECTED_REPLY}`,
    });
    engine.queueTask(HOST, "smoke-task-1", "agy-smoke-agent");

    const result = await engine.startTask(HOST, "smoke-task-1", {
      timeoutMs,
    });
    const executionState = engine.getExecutionState(HOST);
    const telemetry = engine.getTaskTelemetry(HOST, "smoke-task-1");
    const invocation = provider.invocations[0];

    const exactMatch =
      result.status === "succeeded" && result.output === EXPECTED_REPLY;
    const normalCompletion = invocation?.stopReason === "end_turn";
    const processSettled =
      invocation?.processSettled === true &&
      invocation?.unsettledShutdown !== true &&
      executionState.phase === "idle" &&
      executionState.providerSettled === true &&
      executionState.orphanedExecutions === 0;

    if (processSettled) {
      rmSync(tempCwd, { recursive: true, force: true });
      tempDirCleaned = true;
    }

    const ok =
      result.status === "succeeded" &&
      exactMatch &&
      normalCompletion &&
      processSettled;

    const report = Object.freeze({
      status: result.status,
      exactMatch,
      normalCompletion,
      outputLength: typeof result.output === "string" ? result.output.length : null,
      stopReason: invocation?.stopReason ?? null,
      errorCode: result.error?.code ?? invocation?.errorCode ?? null,
      processSettled,
      unsettledShutdown: invocation?.unsettledShutdown ?? false,
      executionPhase: executionState.phase,
      providerSettled: executionState.providerSettled,
      orphanedExecutions: executionState.orphanedExecutions,
      deniedPermissionRequests: invocation?.deniedPermissionRequests ?? 0,
      rejectedUnsupportedRequests: invocation?.rejectedUnsupportedRequests ?? 0,
      tempDirCleaned,
      tempDirPreserved: !tempDirCleaned,
      telemetry: telemetry
        ? Object.freeze({
            simulated: telemetry.simulated,
            executionMs: telemetry.executionMs,
            usage: telemetry.usage,
            usageSource: telemetry.usageSource,
            cost: telemetry.cost,
            quota: telemetry.quota,
          })
        : null,
    });

    return { ok, report, tempCwd };
  } catch (err) {
    const executionState = engine ? engine.getExecutionState(HOST) : null;
    const invocation = provider?.invocations?.[0];
    const shutdownConfirmed =
      executionState === null ||
      (executionState.phase === "idle" &&
        executionState.providerSettled === true &&
        executionState.orphanedExecutions === 0 &&
        (invocation === undefined || invocation.processSettled === true));

    if (shutdownConfirmed) {
      rmSync(tempCwd, { recursive: true, force: true });
      tempDirCleaned = true;
    }

    const report = Object.freeze({
      status: "failed",
      exactMatch: false,
      normalCompletion: false,
      outputLength: null,
      stopReason: invocation?.stopReason ?? null,
      errorCode:
        err && typeof err === "object" && "code" in err && typeof err.code === "string"
          ? err.code
          : "smoke_orchestration_error",
      processSettled: shutdownConfirmed,
      unsettledShutdown: !shutdownConfirmed,
      executionPhase: executionState?.phase ?? "idle",
      providerSettled: executionState?.providerSettled ?? true,
      orphanedExecutions: executionState?.orphanedExecutions ?? 0,
      deniedPermissionRequests: invocation?.deniedPermissionRequests ?? 0,
      rejectedUnsupportedRequests: invocation?.rejectedUnsupportedRequests ?? 0,
      tempDirCleaned,
      tempDirPreserved: !tempDirCleaned,
      telemetry: null,
    });

    return { ok: false, report, tempCwd };
  }
}

const isMainModule =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  if (process.env["UAO_AUTHORIZE_LIVE_ACP_SMOKE"] !== "1") {
    console.error(
      "Blocked: set UAO_AUTHORIZE_LIVE_ACP_SMOKE=1 after verifying sandbox, execution mode, filesystem restrictions, account, and billing settings.",
    );
    process.exit(1);
  }

  const { ok, report } = await runAntigravitySmokeTest({
    ...(process.env["UAO_AGY_EXECUTABLE"]
      ? { executable: process.env["UAO_AGY_EXECUTABLE"] }
      : {}),
  });

  console.log(JSON.stringify(report, null, 2));
  if (!ok) {
    process.exitCode = 1;
  }
}
