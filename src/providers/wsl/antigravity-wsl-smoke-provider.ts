import { spawn, type ChildProcess } from "node:child_process";
import { accessSync, constants as fsConstants } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import type {
  Agent,
  IsoTimestamp,
  Provider,
  ProviderExecuteOptions,
  ProviderId,
  Task,
  TaskId,
  TaskResult,
} from "../../contracts/index.js";
import {
  assertClock,
  assertSafePlainObject,
  assertValidIdentifier,
  readClock,
  systemClock,
  type Clock,
} from "../../core/runtime.js";
import { createSanitizedTaskError } from "../../core/sanitization.js";
import { assertValidExecutionTimeoutMs } from "../../core/task-engine.js";

export const DEFAULT_WSL_EXECUTABLE = "C:\\Windows\\System32\\wsl.exe";
export const WSL_DISTRO = "Ubuntu";
export const WSL_USER = "uaosmoke";
export const WSL_RUNTIME_DIR = "/home/uaosmoke/uao-smoke";
export const WSL_NODE_EXECUTABLE = "/usr/bin/node";
export const WSL_AGY_EXECUTABLE = "/usr/local/bin/agy";
export const WSL_SMOKE_SCRIPT =
  "/home/uaosmoke/uao-smoke/scripts/smoke-antigravity-acp.mjs";

export const APPROVED_WSL_SMOKE_PROMPT = "Reply with exactly: UAO_ACP_OK";
export const EXPECTED_WSL_SMOKE_REPLY = "UAO_ACP_OK";

export const DEFAULT_WSL_SMOKE_TIMEOUT_MS = 45_000;
export const DEFAULT_WSL_PROBE_TIMEOUT_MS = 8_000;
export const DEFAULT_MAX_BRIDGE_STDOUT_BYTES = 65_536;
export const DEFAULT_MAX_BRIDGE_STDERR_BYTES = 16_384;
export const DEFAULT_MAX_EXECUTION_RECORDS = 100;

// Read-only Node snippet to verify uaosmoke identity, runtime files, and WSL isolation.
// Fails closed on any /proc read or inspection error. Never modifies files or invokes `agy`.
const WSL_ISOLATION_CHECK_BODY = [
  'const fs = require("node:fs");',
  'const os = require("node:os");',
  "const info = os.userInfo();",
  "const uid = typeof process.getuid === 'function' ? process.getuid() : -1;",
  "const euid = typeof process.geteuid === 'function' ? process.geteuid() : uid;",
  "const gid = typeof process.getgid === 'function' ? process.getgid() : -1;",
  "let mountsReadOk = false;",
  "let hasWindowsDriveMount = true;",
  "try {",
  "  const mounts = fs.readFileSync('/proc/mounts', 'utf8');",
  "  if (mounts.trim().length > 0) {",
  "    mountsReadOk = true;",
  "    hasWindowsDriveMount = mounts.split('\\n').some((line) => {",
  "      const parts = line.trim().split(/\\s+/);",
  "      if (parts.length < 3) return false;",
  "      const src = parts[0] || '';",
  "      const dst = parts[1] || '';",
  "      const fst = (parts[2] || '').toLowerCase();",
  "      const opts = (parts[3] || '').toLowerCase();",
  "      return /^\\/mnt\\/[a-z](\\/|$)/i.test(dst) || fst === 'drvfs' || fst === '9p' || src.toLowerCase() === 'drvfs' || /^[a-z]:[\\\\/]/i.test(src) || opts.includes('aname=drvfs');",
  "    });",
  "  }",
  "} catch { mountsReadOk = false; hasWindowsDriveMount = true; }",
  "let interopCheckOk = false;",
  "let interopDisabled = false;",
  "try {",
  "  const interop = fs.readFileSync('/proc/sys/fs/binfmt_misc/WSLInterop', 'utf8');",
  "  interopCheckOk = true;",
  "  interopDisabled = !/^enabled$/m.test(interop);",
  "} catch (err) {",
  "  if (err && err.code === 'ENOENT') {",
  "    try { fs.readdirSync('/proc/sys/fs/binfmt_misc'); interopCheckOk = true; interopDisabled = true; }",
  "    catch (dirErr) {",
  "      if (dirErr && dirErr.code === 'ENOENT') {",
  "        try { fs.readdirSync('/proc/sys/fs'); interopCheckOk = true; interopDisabled = true; } catch {}",
  "      }",
  "    }",
  "  }",
  "}",
  "const checks = {",
  "  username: info.username,",
  "  uid,",
  "  euid,",
  "  gid,",
  `  runtimeDirPresent: fs.existsSync(${JSON.stringify(WSL_RUNTIME_DIR)}),`,
  `  smokeScriptPresent: fs.existsSync(${JSON.stringify(WSL_SMOKE_SCRIPT)}),`,
  `  agyExecutablePresent: fs.existsSync(${JSON.stringify(WSL_AGY_EXECUTABLE)}),`,
  "  mountsReadOk,",
  "  windowsDrivesUnmounted: mountsReadOk && !hasWindowsDriveMount,",
  "  interopCheckOk,",
  "  wslInteropDisabled: interopCheckOk && interopDisabled,",
  "};",
].join(" ");

const WSL_PROBE_INLINE_SCRIPT = [
  WSL_ISOLATION_CHECK_BODY,
  "process.stdout.write(JSON.stringify(checks));",
].join(" ");

// Executes the mandatory isolation check inside the same fixed Linux invocation
// immediately before importing and running the staged smoke script.
// Fails closed with a settled JSON report without invoking `agy` if any check fails.
const WSL_PREFLIGHT_AND_SMOKE_SCRIPT = [
  "(async () => {",
  WSL_ISOLATION_CHECK_BODY,
  "const isolationOk =",
  `  checks.username === ${JSON.stringify(WSL_USER)} &&`,
  "  Number.isInteger(checks.uid) && checks.uid > 0 &&",
  "  checks.euid === checks.uid &&",
  "  Number.isInteger(checks.gid) && checks.gid > 0 &&",
  "  checks.runtimeDirPresent === true &&",
  "  checks.smokeScriptPresent === true &&",
  "  checks.agyExecutablePresent === true &&",
  "  checks.windowsDrivesUnmounted === true &&",
  "  checks.wslInteropDisabled === true;",
  "if (!isolationOk) {",
  "  process.stdout.write(JSON.stringify({",
  "    status: 'failed', exactMatch: false, normalCompletion: false,",
  "    outputLength: null, stopReason: null, errorCode: 'live_isolation_preflight_failed',",
  "    processSettled: true, unsettledShutdown: false, executionPhase: 'idle',",
  "    providerSettled: true, orphanedExecutions: 0,",
  "    deniedPermissionRequests: 0, rejectedUnsupportedRequests: 0,",
  "    tempDirCleaned: false, tempDirPreserved: false, telemetry: null,",
  "  }));",
  "  process.exit(1);",
  "}",
  `const mod = await import(${JSON.stringify(`file://${WSL_SMOKE_SCRIPT}`)});`,
  "const res = await mod.runAntigravitySmokeTest({",
  "  executable: process.env.UAO_AGY_EXECUTABLE,",
  "});",
  "process.stdout.write(JSON.stringify(res.report, null, 2));",
  "if (!res.ok) process.exitCode = 1;",
  "})().catch(() => { process.exit(1); });",
].join(" ");

/**
 * Fixed argument list for running the staged smoke script inside the isolated
 * WSL2 Ubuntu runtime as `uaosmoke` with a clean environment (`env -i`).
 * Rechecks mandatory runtime isolation conditions in the same Linux invocation
 * immediately before running the smoke script.
 * No user input, task description, or arbitrary environment variable is ever interpolated.
 */
export const WSL_SMOKE_FIXED_ARGS: readonly string[] = Object.freeze([
  "-d",
  WSL_DISTRO,
  "-u",
  WSL_USER,
  "--cd",
  WSL_RUNTIME_DIR,
  "--",
  "/usr/bin/env",
  "-i",
  `HOME=/home/${WSL_USER}`,
  `USER=${WSL_USER}`,
  `LOGNAME=${WSL_USER}`,
  "PATH=/usr/local/bin:/usr/bin:/bin",
  "LANG=C.UTF-8",
  "TMPDIR=/tmp",
  "UAO_AUTHORIZE_LIVE_ACP_SMOKE=1",
  `UAO_AGY_EXECUTABLE=${WSL_AGY_EXECUTABLE}`,
  WSL_NODE_EXECUTABLE,
  "-e",
  WSL_PREFLIGHT_AND_SMOKE_SCRIPT,
]);

// Read-only Node snippet that inspects /proc using minimal process metadata (stat uid only).
// Never reads process environments or credentials.
// Requires valid non-root uaosmoke identity, visibility of its own PID, zero inspection errors
// (only ENOENT/ESRCH are treated as disappearing PIDs), and zero other uaosmoke processes
// (conservatively covering smoke, agy, helpers, exiting processes, and zombies).
const WSL_SETTLEMENT_CHECK_SCRIPT = [
  'const fs = require("node:fs");',
  'const os = require("node:os");',
  "const info = os.userInfo();",
  "const selfPid = process.pid;",
  "const myUid = typeof process.getuid === 'function' ? process.getuid() : -1;",
  "const myEuid = typeof process.geteuid === 'function' ? process.geteuid() : myUid;",
  "let selfVisible = false;",
  "let otherUserProcesses = 0;",
  "let inspectionErrors = 0;",
  "try {",
  "  const selfStat = fs.statSync('/proc/' + selfPid);",
  "  selfVisible = Number.isInteger(myUid) && myUid > 0 && selfStat.uid === myUid;",
  "} catch {",
  "  selfVisible = false;",
  "  inspectionErrors += 1;",
  "}",
  "try {",
  "  for (const entry of fs.readdirSync('/proc')) {",
  "    if (!/^[0-9]+$/.test(entry)) continue;",
  "    const pid = Number(entry);",
  "    if (pid === selfPid) continue;",
  "    try {",
  "      const st = fs.statSync('/proc/' + entry);",
  "      if (myUid > 0 && st.uid === myUid) otherUserProcesses += 1;",
  "    } catch (err) {",
  "      const code = err && typeof err === 'object' ? err.code : null;",
  "      if (code !== 'ENOENT' && code !== 'ESRCH') inspectionErrors += 1;",
  "    }",
  "  }",
  "} catch {",
  "  inspectionErrors += 1;",
  "}",
  `const validIdentity = info.username === ${JSON.stringify(WSL_USER)} && Number.isInteger(myUid) && myUid > 0 && myEuid === myUid;`,
  "const settled = validIdentity && selfVisible && otherUserProcesses === 0 && inspectionErrors === 0;",
  "process.stdout.write(JSON.stringify({ username: info.username, uid: myUid, euid: myEuid, selfVisible, otherUserProcesses, inspectionErrors, settled }));",
].join(" ");

export const WSL_PROBE_FIXED_ARGS: readonly string[] = Object.freeze([
  "-d",
  WSL_DISTRO,
  "-u",
  WSL_USER,
  "--cd",
  WSL_RUNTIME_DIR,
  "--",
  "/usr/bin/env",
  "-i",
  `HOME=/home/${WSL_USER}`,
  `USER=${WSL_USER}`,
  "PATH=/usr/local/bin:/usr/bin:/bin",
  WSL_NODE_EXECUTABLE,
  "-e",
  WSL_PROBE_INLINE_SCRIPT,
]);

export const WSL_SETTLEMENT_FIXED_ARGS: readonly string[] = Object.freeze([
  "-d",
  WSL_DISTRO,
  "-u",
  WSL_USER,
  "--",
  "/usr/bin/env",
  "-i",
  `HOME=/home/${WSL_USER}`,
  `USER=${WSL_USER}`,
  "PATH=/usr/local/bin:/usr/bin:/bin",
  WSL_NODE_EXECUTABLE,
  "-e",
  WSL_SETTLEMENT_CHECK_SCRIPT,
]);

export type WslSpawnFn = (
  command: string,
  args: readonly string[],
  options: {
    readonly shell: false;
    readonly windowsHide: true;
    readonly env: Readonly<Record<string, string>>;
    readonly stdio: ["ignore", "pipe", "pipe"];
  },
) => ChildProcess;

export interface WslRuntimeChecks {
  readonly wslBinaryPresent: boolean;
  readonly userIsUaosmoke: boolean;
  readonly notRoot: boolean;
  readonly runtimeDirPresent: boolean;
  readonly smokeScriptPresent: boolean;
  readonly agyExecutablePresent: boolean;
  readonly windowsDrivesUnmounted: boolean;
  readonly wslInteropDisabled: boolean;
}

export interface WslRuntimeProbeResult {
  readonly available: boolean;
  readonly checkedAt: IsoTimestamp;
  readonly reason: string;
  readonly checks: WslRuntimeChecks;
}

export interface WslSmokeReportTelemetry {
  readonly simulated: boolean;
  readonly executionMs: number | null;
}

export interface WslSmokeReport {
  readonly status: "succeeded" | "failed" | "cancelled";
  readonly exactMatch: boolean;
  readonly normalCompletion: boolean;
  readonly outputLength: number | null;
  readonly stopReason: string | null;
  readonly errorCode: string | null;
  readonly processSettled: boolean;
  readonly unsettledShutdown: boolean;
  readonly executionPhase: string;
  readonly providerSettled: boolean;
  readonly orphanedExecutions: number;
  readonly deniedPermissionRequests: number;
  readonly rejectedUnsupportedRequests: number;
  readonly tempDirCleaned: boolean;
  readonly tempDirPreserved: boolean;
  readonly telemetry: WslSmokeReportTelemetry | null;
}

export type WslSettlementEvidence =
  | "linux_report"
  | "settlement_probe"
  | "not_started"
  | "uncertain";

export interface WslSmokeExecutionRecord {
  readonly taskId: TaskId;
  readonly startedAt: IsoTimestamp;
  readonly finishedAt: IsoTimestamp | null;
  readonly bridgeDurationMs: number | null;
  readonly linuxExecutionMs: number | null;
  readonly logicalStatus: "running" | "succeeded" | "failed" | "cancelled";
  readonly exactMatch: boolean;
  readonly normalCompletion: boolean;
  readonly stopReason: string | null;
  readonly errorCode: string | null;
  readonly bridgeProcessExited: boolean;
  readonly linuxProcessSettled: boolean;
  readonly settlementEvidence: WslSettlementEvidence;
  readonly deniedPermissionRequests: number;
  readonly rejectedUnsupportedRequests: number;
  readonly tempDirCleaned: boolean | null;
  readonly stdoutBytes: number;
  readonly stderrBytes: number;
  readonly stdoutTruncated: boolean;
  readonly stderrTruncated: boolean;
}

export interface WslProbeOptions {
  readonly wslExecutable?: string;
  readonly timeoutMs?: number;
  readonly spawnFn?: WslSpawnFn;
  readonly clock?: Clock;
  readonly signal?: AbortSignal;
  /** Skip checking the Windows filesystem for wslExecutable (used with injected test doubles). */
  readonly skipExecutableAccessCheck?: boolean;
}

export interface LiveProviderContainmentState {
  readonly inFlight: boolean;
  readonly unsettled: boolean;
  readonly activeTaskId: TaskId | null;
  readonly unsettledTaskId: TaskId | null;
  readonly reason: string | null;
}

export interface LiveExecutionContainmentProvider extends Provider {
  readonly containmentState: LiveProviderContainmentState;
}

export interface AntigravityWslSmokeProviderOptions {
  readonly id?: ProviderId;
  readonly name?: string;
  /** Must be explicitly `true` by the trusted host. */
  readonly authorized: boolean;
  /** Trusted absolute path to `wsl.exe` (defaults to `C:\Windows\System32\wsl.exe`). */
  readonly wslExecutable?: string;
  readonly timeoutMs?: number;
  readonly maxStdoutBytes?: number;
  readonly maxStderrBytes?: number;
  readonly maxExecutionRecords?: number;
  readonly clock?: Clock;
  /** Injectable subprocess launcher for deterministic offline testing. */
  readonly spawnFn?: WslSpawnFn;
  /** Injectable read-only Linux settlement verifier; defaults to `verifyWslSmokeSettlement`. */
  readonly verifyLinuxSettlement?: () => Promise<boolean>;
  /** Optional pre-dispatch runtime isolation verifier that runs before spawning the smoke invocation. */
  readonly verifyRuntimeIsolation?: (options: {
    readonly signal?: AbortSignal;
    readonly timeoutMs: number;
  }) => Promise<WslRuntimeProbeResult>;
  /** Skip checking the Windows filesystem for wslExecutable (used with injected test doubles). */
  readonly skipExecutableAccessCheck?: boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function buildMinimalWindowsEnv(): Readonly<Record<string, string>> {
  // Never pass WSLENV, user credentials, or arbitrary host environment variables.
  const env: Record<string, string> = {};
  for (const key of ["SystemRoot", "SYSTEMROOT", "WINDIR", "windir"]) {
    const val = process.env[key];
    if (typeof val === "string" && val.length > 0) {
      env[key] = val;
    }
  }
  return Object.freeze(env);
}

function defaultSpawn(
  command: string,
  args: readonly string[],
  options: {
    readonly shell: false;
    readonly windowsHide: true;
    readonly env: Readonly<Record<string, string>>;
    readonly stdio: ["ignore", "pipe", "pipe"];
  },
): ChildProcess {
  return spawn(command, [...args], {
    shell: options.shell,
    windowsHide: options.windowsHide,
    env: { ...options.env },
    stdio: options.stdio,
  });
}

function assertTrustedWslExecutable(executable: string): string {
  if (typeof executable !== "string" || executable.trim().length === 0) {
    throw new TypeError("wslExecutable must be a non-empty absolute path.");
  }
  const isWinAbs = /^[A-Za-z]:\\/.test(executable);
  const isPosixAbs = path.isAbsolute(executable);
  if (!isWinAbs && !isPosixAbs) {
    throw new TypeError("wslExecutable must be an absolute path.");
  }
  return executable;
}

function checkExecutableAccessible(executable: string): boolean {
  try {
    accessSync(executable, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function validateSmokeReportJson(
  raw: string,
):
  | { readonly ok: true; readonly report: WslSmokeReport }
  | { readonly ok: false; readonly code: string; readonly reason: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: "empty_smoke_report",
      reason: "WSL smoke bridge returned empty stdout.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      code: "malformed_smoke_report",
      reason: "WSL smoke bridge stdout is not valid JSON.",
    };
  }

  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      code: "malformed_smoke_report",
      reason: "WSL smoke report must be a JSON object.",
    };
  }

  const status = parsed["status"];
  if (status !== "succeeded" && status !== "failed" && status !== "cancelled") {
    return {
      ok: false,
      code: "malformed_smoke_report",
      reason: "WSL smoke report has invalid status.",
    };
  }

  const exactMatch = parsed["exactMatch"];
  const normalCompletion = parsed["normalCompletion"];
  const outputLength = parsed["outputLength"];
  const stopReason = parsed["stopReason"];
  const errorCode = parsed["errorCode"];
  const processSettled = parsed["processSettled"];
  const unsettledShutdown = parsed["unsettledShutdown"];
  const executionPhase = parsed["executionPhase"];
  const providerSettled = parsed["providerSettled"];
  const orphanedExecutions = parsed["orphanedExecutions"];
  const deniedPermissionRequests = parsed["deniedPermissionRequests"];
  const rejectedUnsupportedRequests = parsed["rejectedUnsupportedRequests"];
  const tempDirCleaned = parsed["tempDirCleaned"];
  const tempDirPreserved = parsed["tempDirPreserved"];
  const rawTelemetry = parsed["telemetry"];

  if (
    typeof exactMatch !== "boolean" ||
    typeof normalCompletion !== "boolean" ||
    (outputLength !== null &&
      (typeof outputLength !== "number" ||
        !Number.isInteger(outputLength) ||
        outputLength < 0)) ||
    (stopReason !== null && typeof stopReason !== "string") ||
    (errorCode !== null && typeof errorCode !== "string") ||
    typeof processSettled !== "boolean" ||
    typeof unsettledShutdown !== "boolean" ||
    typeof executionPhase !== "string" ||
    typeof providerSettled !== "boolean" ||
    typeof orphanedExecutions !== "number" ||
    !Number.isInteger(orphanedExecutions) ||
    orphanedExecutions < 0 ||
    typeof deniedPermissionRequests !== "number" ||
    !Number.isInteger(deniedPermissionRequests) ||
    deniedPermissionRequests < 0 ||
    typeof rejectedUnsupportedRequests !== "number" ||
    !Number.isInteger(rejectedUnsupportedRequests) ||
    rejectedUnsupportedRequests < 0 ||
    typeof tempDirCleaned !== "boolean" ||
    typeof tempDirPreserved !== "boolean"
  ) {
    return {
      ok: false,
      code: "malformed_smoke_report",
      reason: "WSL smoke report failed strict structural validation.",
    };
  }

  let telemetry: WslSmokeReportTelemetry | null = null;
  if (rawTelemetry !== null && rawTelemetry !== undefined) {
    if (!isPlainRecord(rawTelemetry)) {
      return {
        ok: false,
        code: "malformed_smoke_report",
        reason: "WSL smoke report telemetry must be an object or null.",
      };
    }
    const simulated = rawTelemetry["simulated"];
    const executionMs = rawTelemetry["executionMs"];
    if (
      typeof simulated !== "boolean" ||
      (executionMs !== null &&
        executionMs !== undefined &&
        (typeof executionMs !== "number" ||
          !Number.isFinite(executionMs) ||
          executionMs < 0))
    ) {
      return {
        ok: false,
        code: "malformed_smoke_report",
        reason: "WSL smoke report telemetry fields are invalid.",
      };
    }
    telemetry = Object.freeze({
      simulated,
      executionMs: typeof executionMs === "number" ? executionMs : null,
    });
  }

  return {
    ok: true,
    report: Object.freeze({
      status,
      exactMatch,
      normalCompletion,
      outputLength,
      stopReason,
      errorCode,
      processSettled,
      unsettledShutdown,
      executionPhase,
      providerSettled,
      orphanedExecutions,
      deniedPermissionRequests,
      rejectedUnsupportedRequests,
      tempDirCleaned,
      tempDirPreserved,
      telemetry,
    }),
  };
}

function runBoundedSubprocess(options: {
  readonly executable: string;
  readonly args: readonly string[];
  readonly spawnFn: WslSpawnFn;
  readonly timeoutMs: number;
  readonly maxStdoutBytes: number;
  readonly maxStderrBytes: number;
  readonly signal?: AbortSignal;
}): Promise<{
  readonly started: boolean;
  readonly exitCode: number | null;
  readonly exitSignal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stdoutBytes: number;
  readonly stderrBytes: number;
  readonly stdoutTruncated: boolean;
  readonly stderrTruncated: boolean;
  readonly aborted: boolean;
  readonly timedOut: boolean;
  readonly spawnErrorCode: string | null;
  readonly durationMs: number;
}> {
  return new Promise((resolve) => {
    // Never spawn a subprocess if the caller's AbortSignal is already aborted.
    if (options.signal?.aborted) {
      resolve({
        started: false,
        exitCode: null,
        exitSignal: null,
        stdout: "",
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
        aborted: true,
        timedOut: false,
        spawnErrorCode: null,
        durationMs: 0,
      });
      return;
    }

    const startMono = performance.now();
    let child: ChildProcess;
    try {
      child = options.spawnFn(options.executable, options.args, {
        shell: false,
        windowsHide: true,
        env: buildMinimalWindowsEnv(),
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      resolve({
        started: false,
        exitCode: null,
        exitSignal: null,
        stdout: "",
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
        aborted: false,
        timedOut: false,
        spawnErrorCode:
          err && typeof err === "object" && "code" in err && typeof err.code === "string"
            ? err.code
            : "wsl_spawn_failed",
        durationMs: performance.now() - startMono,
      });
      return;
    }

    const started = typeof child.pid === "number" && child.pid > 0;
    const stdoutChunks: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let aborted = false;
    let timedOut = false;
    let finished = false;
    let spawnErrorCode: string | null = null;

    const terminateChild = () => {
      try {
        if (!child.killed) {
          child.kill("SIGTERM");
        }
      } catch {
        // Best-effort termination; never assumes Linux settlement.
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      if (options.signal) {
        options.signal.removeEventListener("abort", onAbort);
      }
    };

    const finish = (
      exitCode: number | null,
      exitSignal: NodeJS.Signals | null,
    ) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve({
        started: started || stdoutBytes > 0 || stderrBytes > 0 || exitCode !== null,
        exitCode,
        exitSignal,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stdoutBytes,
        stderrBytes,
        stdoutTruncated,
        stderrTruncated,
        aborted,
        timedOut,
        spawnErrorCode,
        durationMs: performance.now() - startMono,
      });
    };

    const onAbort = () => {
      aborted = true;
      terminateChild();
    };

    if (options.signal) {
      if (options.signal.aborted) {
        aborted = true;
        terminateChild();
      } else {
        options.signal.addEventListener("abort", onAbort, { once: true });
      }
    }

    const timer = setTimeout(() => {
      timedOut = true;
      terminateChild();
    }, options.timeoutMs);

    child.stdout?.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, "utf8");
      if (stdoutTruncated) return;
      if (stdoutBytes + buf.length > options.maxStdoutBytes) {
        const remaining = Math.max(0, options.maxStdoutBytes - stdoutBytes);
        if (remaining > 0) {
          stdoutChunks.push(buf.subarray(0, remaining));
          stdoutBytes += remaining;
        }
        stdoutTruncated = true;
        terminateChild();
        return;
      }
      stdoutChunks.push(buf);
      stdoutBytes += buf.length;
    });

    child.stderr?.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, "utf8");
      if (stderrTruncated) return;
      if (stderrBytes + buf.length > options.maxStderrBytes) {
        stderrBytes = options.maxStderrBytes;
        stderrTruncated = true;
        return;
      }
      stderrBytes += buf.length;
    });

    child.once("error", (err) => {
      spawnErrorCode =
        err && typeof err === "object" && "code" in err && typeof err.code === "string"
          ? err.code
          : "wsl_spawn_error";
      finish(null, null);
    });

    child.once("close", (code, sig) => {
      finish(code, sig);
    });
  });
}

/**
 * Validates the isolated WSL2 Ubuntu (`uaosmoke`) runtime identity, staged files,
 * unmounted Windows drives, and disabled WSL interoperability without executing AI inference.
 */
export async function probeWslSmokeRuntime(
  options: WslProbeOptions = {},
): Promise<WslRuntimeProbeResult> {
  const clock = options.clock ?? systemClock;
  const checkedAt = readClock(clock, "WSL probe clock");
  const wslExecutable = assertTrustedWslExecutable(
    options.wslExecutable ?? DEFAULT_WSL_EXECUTABLE,
  );
  const timeoutMs = options.timeoutMs ?? DEFAULT_WSL_PROBE_TIMEOUT_MS;
  const spawnFn = options.spawnFn ?? defaultSpawn;

  const emptyChecks: WslRuntimeChecks = Object.freeze({
    wslBinaryPresent: false,
    userIsUaosmoke: false,
    notRoot: false,
    runtimeDirPresent: false,
    smokeScriptPresent: false,
    agyExecutablePresent: false,
    windowsDrivesUnmounted: false,
    wslInteropDisabled: false,
  });

  if (options.signal?.aborted) {
    return Object.freeze({
      available: false,
      checkedAt,
      reason: "WSL2 runtime probe was cancelled before execution.",
      checks: emptyChecks,
    });
  }

  if (
    !options.skipExecutableAccessCheck &&
    !checkExecutableAccessible(wslExecutable)
  ) {
    return Object.freeze({
      available: false,
      checkedAt,
      reason: `Trusted wsl.exe binary not found at ${wslExecutable}.`,
      checks: emptyChecks,
    });
  }

  const outcome = await runBoundedSubprocess({
    executable: wslExecutable,
    args: WSL_PROBE_FIXED_ARGS,
    spawnFn,
    timeoutMs,
    maxStdoutBytes: 8_192,
    maxStderrBytes: 4_096,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (
    outcome.aborted ||
    outcome.spawnErrorCode !== null ||
    outcome.timedOut ||
    outcome.exitCode !== 0 ||
    outcome.stdoutTruncated
  ) {
    return Object.freeze({
      available: false,
      checkedAt,
      reason: outcome.aborted
        ? "WSL2 runtime probe was cancelled."
        : outcome.timedOut
          ? "Timed out probing isolated WSL2 uaosmoke runtime."
          : "Isolated WSL2 uaosmoke runtime probe failed.",
      checks: Object.freeze({ ...emptyChecks, wslBinaryPresent: true }),
    });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(outcome.stdout.trim());
  } catch {
    return Object.freeze({
      available: false,
      checkedAt,
      reason: "WSL2 runtime probe returned malformed JSON.",
      checks: Object.freeze({ ...emptyChecks, wslBinaryPresent: true }),
    });
  }

  if (!isPlainRecord(parsed)) {
    return Object.freeze({
      available: false,
      checkedAt,
      reason: "WSL2 runtime probe returned invalid payload.",
      checks: Object.freeze({ ...emptyChecks, wslBinaryPresent: true }),
    });
  }

  const uid = parsed["uid"];
  const euid = parsed["euid"];
  const gid = parsed["gid"];
  const validUid =
    typeof uid === "number" &&
    Number.isInteger(uid) &&
    uid > 0 &&
    (euid === undefined || euid === uid) &&
    (gid === undefined ||
      (typeof gid === "number" && Number.isInteger(gid) && gid > 0));
  const mountsOk =
    parsed["mountsReadOk"] !== false &&
    parsed["windowsDrivesUnmounted"] === true;
  const interopOk =
    parsed["interopCheckOk"] !== false &&
    parsed["wslInteropDisabled"] === true;

  const checks: WslRuntimeChecks = Object.freeze({
    wslBinaryPresent: true,
    userIsUaosmoke: parsed["username"] === WSL_USER,
    notRoot: validUid,
    runtimeDirPresent: parsed["runtimeDirPresent"] === true,
    smokeScriptPresent: parsed["smokeScriptPresent"] === true,
    agyExecutablePresent: parsed["agyExecutablePresent"] === true,
    windowsDrivesUnmounted: mountsOk,
    wslInteropDisabled: interopOk,
  });

  const failures: string[] = [];
  if (!checks.userIsUaosmoke) failures.push("user is not uaosmoke");
  if (!checks.notRoot) failures.push("uid must be non-root");
  if (!checks.runtimeDirPresent) failures.push("runtime dir missing");
  if (!checks.smokeScriptPresent) failures.push("smoke script missing");
  if (!checks.agyExecutablePresent) failures.push("agy binary missing");
  if (!checks.windowsDrivesUnmounted) failures.push("Windows drives mounted or mount inspection failed");
  if (!checks.wslInteropDisabled) failures.push("WSL interop enabled or inspection failed");

  const available = failures.length === 0;
  return Object.freeze({
    available,
    checkedAt,
    reason: available
      ? "Isolated WSL2 uaosmoke runtime prerequisites verified (drives unmounted, interop disabled, staged smoke ready)."
      : `WSL2 isolation prerequisites failed: ${failures.join(", ")}.`,
    checks,
  });
}

/**
 * Performs a read-only check inside WSL2 (`uaosmoke`) using minimal `/proc` metadata
 * to confirm valid non-root identity, self-PID visibility, zero inspection errors,
 * and zero other processes under `uaosmoke` (including zombies and helpers).
 * Returns `false` on any error, incomplete inspection, or uncertainty.
 */
export async function verifyWslSmokeSettlement(
  options: WslProbeOptions = {},
): Promise<boolean> {
  if (options.signal?.aborted) {
    return false;
  }

  const wslExecutable = assertTrustedWslExecutable(
    options.wslExecutable ?? DEFAULT_WSL_EXECUTABLE,
  );
  const timeoutMs = options.timeoutMs ?? DEFAULT_WSL_PROBE_TIMEOUT_MS;
  const spawnFn = options.spawnFn ?? defaultSpawn;

  if (
    !options.skipExecutableAccessCheck &&
    !checkExecutableAccessible(wslExecutable)
  ) {
    return false;
  }

  const outcome = await runBoundedSubprocess({
    executable: wslExecutable,
    args: WSL_SETTLEMENT_FIXED_ARGS,
    spawnFn,
    timeoutMs,
    maxStdoutBytes: 4_096,
    maxStderrBytes: 4_096,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (
    outcome.aborted ||
    outcome.spawnErrorCode !== null ||
    outcome.timedOut ||
    outcome.exitCode !== 0 ||
    outcome.stdoutTruncated
  ) {
    return false;
  }

  try {
    const parsed: unknown = JSON.parse(outcome.stdout.trim());
    if (!isPlainRecord(parsed)) {
      return false;
    }
    const uid = parsed["uid"];
    const euid = parsed["euid"];
    return (
      parsed["settled"] === true &&
      parsed["username"] === WSL_USER &&
      typeof uid === "number" &&
      Number.isInteger(uid) &&
      uid > 0 &&
      (euid === undefined || euid === uid) &&
      parsed["selfVisible"] === true &&
      parsed["otherUserProcesses"] === 0 &&
      parsed["inspectionErrors"] === 0
    );
  } catch {
    return false;
  }
}

/**
 * Restricted Windows-to-WSL Provider adapter for the isolated Antigravity ACP smoke runtime.
 *
 * Security invariants:
 * - Invokes a trusted absolute `wsl.exe` path with `shell: false` and fixed arguments only.
 * - Never interpolates task descriptions, user arguments, paths, or env vars.
 * - Permits only `Reply with exactly: UAO_ACP_OK`.
 * - Never falls back to native Windows Antigravity and never retries.
 * - Never resolves an execution as settled while Linux process settlement remains uncertain.
 */
export class AntigravityWslSmokeProvider
  implements LiveExecutionContainmentProvider
{
  readonly id: ProviderId;
  readonly name: string;

  readonly #authorized: boolean;
  readonly #wslExecutable: string;
  readonly #timeoutMs: number;
  readonly #maxStdoutBytes: number;
  readonly #maxStderrBytes: number;
  readonly #maxExecutionRecords: number;
  readonly #clock: Clock;
  readonly #spawnFn: WslSpawnFn;
  readonly #verifyLinuxSettlement: () => Promise<boolean>;
  readonly #verifyRuntimeIsolation:
    | ((options: {
        readonly signal?: AbortSignal;
        readonly timeoutMs: number;
      }) => Promise<WslRuntimeProbeResult>)
    | null;
  readonly #skipExecutableAccessCheck: boolean;
  readonly #records: WslSmokeExecutionRecord[] = [];
  readonly #recordsByTask = new Map<TaskId, WslSmokeExecutionRecord>();
  #inFlight = false;
  #unsettled = false;
  #activeTaskId: TaskId | null = null;
  #unsettledTaskId: TaskId | null = null;
  #unsettledReason: string | null = null;

  constructor(options: AntigravityWslSmokeProviderOptions) {
    assertSafePlainObject(options, "AntigravityWslSmokeProviderOptions");
    const id = options.id ?? "antigravity-wsl-smoke";
    assertValidIdentifier(id, "Provider id");
    if (typeof options.authorized !== "boolean") {
      throw new TypeError("authorized must be a boolean.");
    }
    if (options.clock !== undefined) {
      assertClock(options.clock, "AntigravityWslSmokeProvider clock");
    }
    if (options.timeoutMs !== undefined) {
      assertValidExecutionTimeoutMs(
        options.timeoutMs,
        "AntigravityWslSmokeProvider timeoutMs",
      );
    }

    this.id = id;
    this.name = options.name ?? "Antigravity ACP (Isolated WSL2)";
    this.#authorized = options.authorized;
    this.#wslExecutable = assertTrustedWslExecutable(
      options.wslExecutable ?? DEFAULT_WSL_EXECUTABLE,
    );
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_WSL_SMOKE_TIMEOUT_MS;
    this.#maxStdoutBytes =
      options.maxStdoutBytes ?? DEFAULT_MAX_BRIDGE_STDOUT_BYTES;
    this.#maxStderrBytes =
      options.maxStderrBytes ?? DEFAULT_MAX_BRIDGE_STDERR_BYTES;
    this.#maxExecutionRecords =
      options.maxExecutionRecords ?? DEFAULT_MAX_EXECUTION_RECORDS;
    this.#clock = options.clock ?? systemClock;
    this.#spawnFn = options.spawnFn ?? defaultSpawn;
    this.#skipExecutableAccessCheck = options.skipExecutableAccessCheck === true;
    this.#verifyRuntimeIsolation = options.verifyRuntimeIsolation ?? null;
    this.#verifyLinuxSettlement =
      options.verifyLinuxSettlement ??
      (() =>
        verifyWslSmokeSettlement({
          wslExecutable: this.#wslExecutable,
          spawnFn: this.#spawnFn,
          skipExecutableAccessCheck: this.#skipExecutableAccessCheck,
        }));
  }

  get containmentState(): LiveProviderContainmentState {
    return Object.freeze({
      inFlight: this.#inFlight,
      unsettled: this.#unsettled,
      activeTaskId: this.#activeTaskId,
      unsettledTaskId: this.#unsettledTaskId,
      reason: this.#unsettledReason,
    });
  }

  get executions(): readonly WslSmokeExecutionRecord[] {
    return Object.freeze([...this.#records]);
  }

  getExecutionForTask(taskId: TaskId): WslSmokeExecutionRecord | undefined {
    return this.#recordsByTask.get(taskId);
  }

  #recordExecution(record: WslSmokeExecutionRecord): void {
    const frozen = Object.freeze({ ...record });
    const existingIndex = this.#records.findIndex(
      (r) => r.taskId === record.taskId,
    );
    if (existingIndex >= 0) {
      this.#records[existingIndex] = frozen;
    } else {
      this.#records.push(frozen);
      if (this.#records.length > this.#maxExecutionRecords) {
        const removed = this.#records.shift();
        if (removed) {
          this.#recordsByTask.delete(removed.taskId);
        }
      }
    }
    this.#recordsByTask.set(record.taskId, frozen);
  }

  async execute(
    task: Task,
    agent: Agent,
    options?: ProviderExecuteOptions,
  ): Promise<TaskResult> {
    const startedAt = readClock(this.#clock, "AntigravityWslSmokeProvider clock");

    if (!this.#authorized) {
      const finishedAt = readClock(this.#clock, "AntigravityWslSmokeProvider clock", startedAt);
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: 0,
        linuxExecutionMs: null,
        logicalStatus: "failed",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "live_execution_not_authorized",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: createSanitizedTaskError(
          "live_execution_not_authorized",
          "Live WSL Antigravity provider is not authorized by the host.",
          false,
        ),
        startedAt,
        finishedAt,
      });
    }

    if (task.description !== APPROVED_WSL_SMOKE_PROMPT) {
      const finishedAt = readClock(this.#clock, "AntigravityWslSmokeProvider clock", startedAt);
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: 0,
        linuxExecutionMs: null,
        logicalStatus: "failed",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "unapproved_live_prompt",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: createSanitizedTaskError(
          "unapproved_live_prompt",
          "Only the approved fixed smoke prompt is permitted for live execution.",
          false,
        ),
        startedAt,
        finishedAt,
      });
    }

    if (this.#inFlight || this.#unsettled) {
      const finishedAt = readClock(this.#clock, "AntigravityWslSmokeProvider clock", startedAt);
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: createSanitizedTaskError(
          "provider_busy",
          "Antigravity WSL smoke provider already has an active or unsettled execution.",
          false,
        ),
        startedAt,
        finishedAt,
      });
    }

    // Check AbortSignal before any preflight or subprocess spawn.
    if (options?.signal?.aborted) {
      const finishedAt = readClock(this.#clock, "AntigravityWslSmokeProvider clock", startedAt);
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: 0,
        linuxExecutionMs: null,
        logicalStatus: "cancelled",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "live_execution_cancelled",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "cancelled",
        output: null,
        error: null,
        startedAt,
        finishedAt,
      });
    }

    if (
      !this.#skipExecutableAccessCheck &&
      !checkExecutableAccessible(this.#wslExecutable)
    ) {
      const finishedAt = readClock(this.#clock, "AntigravityWslSmokeProvider clock", startedAt);
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: 0,
        linuxExecutionMs: null,
        logicalStatus: "failed",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "wsl_binary_not_found",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: createSanitizedTaskError(
          "wsl_binary_not_found",
          "Trusted wsl.exe binary is unavailable on this host.",
          false,
        ),
        startedAt,
        finishedAt,
      });
    }

    const execStartMono = performance.now();
    this.#inFlight = true;
    this.#activeTaskId = task.id;
    this.#recordExecution({
      taskId: task.id,
      startedAt,
      finishedAt: null,
      bridgeDurationMs: null,
      linuxExecutionMs: null,
      logicalStatus: "running",
      exactMatch: false,
      normalCompletion: false,
      stopReason: null,
      errorCode: null,
      bridgeProcessExited: false,
      linuxProcessSettled: false,
      settlementEvidence: "uncertain",
      deniedPermissionRequests: 0,
      rejectedUnsupportedRequests: 0,
      tempDirCleaned: null,
      stdoutBytes: 0,
      stderrBytes: 0,
      stdoutTruncated: false,
      stderrTruncated: false,
    });

    // Optional pre-dispatch runtime isolation verifier (respects cancellation and execution deadline).
    if (this.#verifyRuntimeIsolation !== null) {
      const remainingBeforePreflight = Math.max(
        1,
        Math.ceil(this.#timeoutMs - (performance.now() - execStartMono)),
      );
      let preflightResult: WslRuntimeProbeResult | null = null;
      let preflightError = false;
      try {
        preflightResult = await this.#verifyRuntimeIsolation({
          ...(options?.signal ? { signal: options.signal } : {}),
          timeoutMs: remainingBeforePreflight,
        });
      } catch {
        preflightError = true;
      }

      if (options?.signal?.aborted) {
        this.#inFlight = false;
        this.#activeTaskId = null;
        const finishedAt = readClock(
          this.#clock,
          "AntigravityWslSmokeProvider clock",
          startedAt,
        );
        this.#recordExecution({
          taskId: task.id,
          startedAt,
          finishedAt,
          bridgeDurationMs: performance.now() - execStartMono,
          linuxExecutionMs: null,
          logicalStatus: "cancelled",
          exactMatch: false,
          normalCompletion: false,
          stopReason: null,
          errorCode: "live_execution_cancelled",
          bridgeProcessExited: true,
          linuxProcessSettled: true,
          settlementEvidence: "not_started",
          deniedPermissionRequests: 0,
          rejectedUnsupportedRequests: 0,
          tempDirCleaned: null,
          stdoutBytes: 0,
          stderrBytes: 0,
          stdoutTruncated: false,
          stderrTruncated: false,
        });
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "cancelled",
          output: null,
          error: null,
          startedAt,
          finishedAt,
        });
      }

      if (preflightError || preflightResult === null || preflightResult.available !== true) {
        this.#inFlight = false;
        this.#activeTaskId = null;
        const finishedAt = readClock(
          this.#clock,
          "AntigravityWslSmokeProvider clock",
          startedAt,
        );
        const preflightReason =
          preflightResult?.reason ??
          "WSL2 isolation preflight failed before execution.";
        this.#recordExecution({
          taskId: task.id,
          startedAt,
          finishedAt,
          bridgeDurationMs: performance.now() - execStartMono,
          linuxExecutionMs: null,
          logicalStatus: "failed",
          exactMatch: false,
          normalCompletion: false,
          stopReason: null,
          errorCode: "live_isolation_preflight_failed",
          bridgeProcessExited: true,
          linuxProcessSettled: true,
          settlementEvidence: "not_started",
          deniedPermissionRequests: 0,
          rejectedUnsupportedRequests: 0,
          tempDirCleaned: null,
          stdoutBytes: 0,
          stderrBytes: 0,
          stdoutTruncated: false,
          stderrTruncated: false,
        });
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "failed",
          output: null,
          error: createSanitizedTaskError(
            "live_isolation_preflight_failed",
            preflightReason,
            false,
          ),
          startedAt,
          finishedAt,
        });
      }
    }

    // Re-check AbortSignal and remaining deadline immediately before dispatch.
    if (options?.signal?.aborted) {
      this.#inFlight = false;
      this.#activeTaskId = null;
      const finishedAt = readClock(
        this.#clock,
        "AntigravityWslSmokeProvider clock",
        startedAt,
      );
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: performance.now() - execStartMono,
        linuxExecutionMs: null,
        logicalStatus: "cancelled",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "live_execution_cancelled",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "cancelled",
        output: null,
        error: null,
        startedAt,
        finishedAt,
      });
    }

    const remainingTimeoutMs = Math.floor(
      this.#timeoutMs - (performance.now() - execStartMono),
    );
    if (remainingTimeoutMs <= 0) {
      this.#inFlight = false;
      this.#activeTaskId = null;
      const finishedAt = readClock(
        this.#clock,
        "AntigravityWslSmokeProvider clock",
        startedAt,
      );
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: performance.now() - execStartMono,
        linuxExecutionMs: null,
        logicalStatus: "failed",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "bridge_timeout",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: createSanitizedTaskError(
          "bridge_timeout",
          "Execution deadline expired before WSL smoke dispatch.",
          false,
        ),
        startedAt,
        finishedAt,
      });
    }

    const outcome = await runBoundedSubprocess({
      executable: this.#wslExecutable,
      args: WSL_SMOKE_FIXED_ARGS,
      spawnFn: this.#spawnFn,
      timeoutMs: remainingTimeoutMs,
      maxStdoutBytes: this.#maxStdoutBytes,
      maxStderrBytes: this.#maxStderrBytes,
      ...(options?.signal ? { signal: options.signal } : {}),
    });

    const finishedAt = readClock(
      this.#clock,
      "AntigravityWslSmokeProvider clock",
      startedAt,
    );

    // Genuinely not started: pre-aborted before spawn or wsl.exe failed before pid creation.
    if (!outcome.started && outcome.aborted) {
      this.#inFlight = false;
      this.#activeTaskId = null;
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: outcome.durationMs,
        linuxExecutionMs: null,
        logicalStatus: "cancelled",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "live_execution_cancelled",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: 0,
        stderrBytes: 0,
        stdoutTruncated: false,
        stderrTruncated: false,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "cancelled",
        output: null,
        error: null,
        startedAt,
        finishedAt,
      });
    }

    if (!outcome.started && outcome.spawnErrorCode !== null) {
      this.#inFlight = false;
      this.#activeTaskId = null;
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt,
        bridgeDurationMs: outcome.durationMs,
        linuxExecutionMs: null,
        logicalStatus: "failed",
        exactMatch: false,
        normalCompletion: false,
        stopReason: null,
        errorCode: "wsl_spawn_failed",
        bridgeProcessExited: true,
        linuxProcessSettled: true,
        settlementEvidence: "not_started",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        tempDirCleaned: null,
        stdoutBytes: outcome.stdoutBytes,
        stderrBytes: outcome.stderrBytes,
        stdoutTruncated: outcome.stdoutTruncated,
        stderrTruncated: outcome.stderrTruncated,
      });
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: createSanitizedTaskError(
          "wsl_spawn_failed",
          "Failed to launch isolated WSL2 smoke bridge.",
          false,
        ),
        startedAt,
        finishedAt,
      });
    }

    // Attempt structural validation when stdout was not truncated and execution was not aborted/timed out.
    const validation =
      !outcome.aborted && !outcome.timedOut && !outcome.stdoutTruncated
        ? validateSmokeReportJson(outcome.stdout)
        : null;

    if (validation !== null && validation.ok) {
      const report = validation.report;
      const reportConfirmsSettlement =
        report.processSettled === true &&
        report.unsettledShutdown === false &&
        report.providerSettled === true &&
        report.orphanedExecutions === 0;

      if (reportConfirmsSettlement) {
        this.#inFlight = false;
        this.#activeTaskId = null;

        if (report.telemetry?.simulated === true) {
          this.#recordExecution({
            taskId: task.id,
            startedAt,
            finishedAt,
            bridgeDurationMs: outcome.durationMs,
            linuxExecutionMs: report.telemetry.executionMs,
            logicalStatus: "failed",
            exactMatch: false,
            normalCompletion: report.normalCompletion,
            stopReason: report.stopReason,
            errorCode: "unexpected_simulated_report",
            bridgeProcessExited: true,
            linuxProcessSettled: true,
            settlementEvidence: "linux_report",
            deniedPermissionRequests: report.deniedPermissionRequests,
            rejectedUnsupportedRequests: report.rejectedUnsupportedRequests,
            tempDirCleaned: report.tempDirCleaned,
            stdoutBytes: outcome.stdoutBytes,
            stderrBytes: outcome.stderrBytes,
            stdoutTruncated: outcome.stdoutTruncated,
            stderrTruncated: outcome.stderrTruncated,
          });
          return Object.freeze({
            taskId: task.id,
            agentId: agent.id,
            status: "failed",
            output: null,
            error: createSanitizedTaskError(
              "unexpected_simulated_report",
              "Live smoke bridge rejected a report marked as simulated.",
              false,
            ),
            startedAt,
            finishedAt,
          });
        }

        const succeeded =
          outcome.exitCode === 0 &&
          report.status === "succeeded" &&
          report.exactMatch === true &&
          report.normalCompletion === true;

        this.#recordExecution({
          taskId: task.id,
          startedAt,
          finishedAt,
          bridgeDurationMs: outcome.durationMs,
          linuxExecutionMs: report.telemetry?.executionMs ?? null,
          logicalStatus: succeeded ? "succeeded" : "failed",
          exactMatch: report.exactMatch,
          normalCompletion: report.normalCompletion,
          stopReason: report.stopReason,
          errorCode: succeeded
            ? null
            : (report.errorCode ?? "live_smoke_failed"),
          bridgeProcessExited: true,
          linuxProcessSettled: true,
          settlementEvidence: "linux_report",
          deniedPermissionRequests: report.deniedPermissionRequests,
          rejectedUnsupportedRequests: report.rejectedUnsupportedRequests,
          tempDirCleaned: report.tempDirCleaned,
          stdoutBytes: outcome.stdoutBytes,
          stderrBytes: outcome.stderrBytes,
          stdoutTruncated: outcome.stdoutTruncated,
          stderrTruncated: outcome.stderrTruncated,
        });

        if (succeeded) {
          // Do not fabricate token usage, cost, or quota; leave `usage` omitted (unknown).
          return Object.freeze({
            taskId: task.id,
            agentId: agent.id,
            status: "succeeded",
            output: EXPECTED_WSL_SMOKE_REPLY,
            error: null,
            startedAt,
            finishedAt,
          });
        }

        const failCode = report.errorCode ?? "live_smoke_failed";
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "failed",
          output: null,
          error: createSanitizedTaskError(
            failCode,
            `Isolated WSL2 Antigravity smoke did not succeed (${failCode}).`,
            false,
          ),
          startedAt,
          finishedAt,
        });
      }
    }

    // Require a valid Linux report before checking settlement.
    const startupUncertain = validation === null || !validation.ok;

    let probeConfirmedSettled = false;
    if (!startupUncertain) {
      try {
        probeConfirmedSettled = (await this.#verifyLinuxSettlement()) === true;
      } catch {
        probeConfirmedSettled = false;
      }
    }

    const failureCode = outcome.aborted
      ? "live_execution_cancelled"
      : outcome.timedOut
        ? "bridge_timeout"
        : outcome.stdoutTruncated
          ? "bridge_stdout_overflow"
          : validation !== null && !validation.ok
            ? validation.code
            : "unsettled_linux_runtime";

    const failureMessage = outcome.aborted
      ? "Live WSL execution was cancelled."
      : outcome.timedOut
        ? "WSL smoke bridge timed out."
        : outcome.stdoutTruncated
          ? "WSL smoke bridge stdout exceeded maximum allowed bytes."
          : validation !== null && !validation.ok
            ? validation.reason
            : "Linux Antigravity runtime reported unsettled shutdown.";

    if (!probeConfirmedSettled) {
      // Do NOT resolve as settled when Linux startup or process settlement remains uncertain.
      // Preserve unsettled provider state to block further live execution even if TaskEngine's
      // logical slot is externally recovered.
      this.#unsettled = true;
      this.#unsettledTaskId = task.id;
      this.#unsettledReason = startupUncertain
        ? "WSL bridge terminated while Linux startup remained uncertain; settlement cannot be proven."
        : "Linux process settlement under uaosmoke remains unconfirmed.";
      this.#recordExecution({
        taskId: task.id,
        startedAt,
        finishedAt: null,
        bridgeDurationMs: outcome.durationMs,
        linuxExecutionMs:
          validation !== null && validation.ok
            ? (validation.report.telemetry?.executionMs ?? null)
            : null,
        logicalStatus: outcome.aborted ? "cancelled" : "failed",
        exactMatch: false,
        normalCompletion: false,
        stopReason:
          validation !== null && validation.ok ? validation.report.stopReason : null,
        errorCode: failureCode,
        bridgeProcessExited: true,
        linuxProcessSettled: false,
        settlementEvidence: "uncertain",
        deniedPermissionRequests:
          validation !== null && validation.ok
            ? validation.report.deniedPermissionRequests
            : 0,
        rejectedUnsupportedRequests:
          validation !== null && validation.ok
            ? validation.report.rejectedUnsupportedRequests
            : 0,
        tempDirCleaned:
          validation !== null && validation.ok
            ? validation.report.tempDirCleaned
            : null,
        stdoutBytes: outcome.stdoutBytes,
        stderrBytes: outcome.stderrBytes,
        stdoutTruncated: outcome.stdoutTruncated,
        stderrTruncated: outcome.stderrTruncated,
      });

      return new Promise<TaskResult>(() => {
        // Intentionally unsettled: Linux process startup or termination has not been proven.
      });
    }

    this.#inFlight = false;
    this.#activeTaskId = null;
    this.#recordExecution({
      taskId: task.id,
      startedAt,
      finishedAt,
      bridgeDurationMs: outcome.durationMs,
      linuxExecutionMs:
        validation !== null && validation.ok
          ? (validation.report.telemetry?.executionMs ?? null)
          : null,
      logicalStatus: outcome.aborted ? "cancelled" : "failed",
      exactMatch: false,
      normalCompletion: false,
      stopReason:
        validation !== null && validation.ok ? validation.report.stopReason : null,
      errorCode: failureCode,
      bridgeProcessExited: true,
      linuxProcessSettled: true,
      settlementEvidence: "settlement_probe",
      deniedPermissionRequests:
        validation !== null && validation.ok
          ? validation.report.deniedPermissionRequests
          : 0,
      rejectedUnsupportedRequests:
        validation !== null && validation.ok
          ? validation.report.rejectedUnsupportedRequests
          : 0,
      tempDirCleaned:
        validation !== null && validation.ok
          ? validation.report.tempDirCleaned
          : null,
      stdoutBytes: outcome.stdoutBytes,
      stderrBytes: outcome.stderrBytes,
      stdoutTruncated: outcome.stdoutTruncated,
      stderrTruncated: outcome.stderrTruncated,
    });

    if (outcome.aborted) {
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "cancelled",
        output: null,
        error: null,
        startedAt,
        finishedAt,
      });
    }

    return Object.freeze({
      taskId: task.id,
      agentId: agent.id,
      status: "failed",
      output: null,
      error: createSanitizedTaskError(failureCode, failureMessage, false),
      startedAt,
      finishedAt,
    });
  }
}
