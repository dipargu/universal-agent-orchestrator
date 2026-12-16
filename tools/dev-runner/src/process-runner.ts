// Safe child process execution without shell interpolation, with process-group termination and truncation tracking.

import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

export interface ProcessRunOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly stdin?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
  readonly maxOutputBytes?: number;
  readonly killGraceMs?: number;
  readonly confirmTerminationMs?: number;
  readonly verifyTermination?: (pid: number) => Promise<boolean>;
}

export interface ProcessRunResult {
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly stdoutTruncated: boolean;
  readonly stderrTruncated: boolean;
  readonly timedOut: boolean;
  readonly cancelled: boolean;
  readonly terminationConfirmed: boolean;
  readonly durationMs: number;
  readonly spawnError: string | null;
}

export class UnconfirmedTerminationError extends Error {}

export function requireTermination(confirmed: boolean, operation: string): void {
  if (confirmed !== true) {
    throw new UnconfirmedTerminationError(`Cannot confirm termination of ${operation}. Manual intervention required.`);
  }
}

const DEFAULT_MAX_OUTPUT_BYTES = 1024 * 1024;
const DEFAULT_KILL_GRACE_MS = 2000;
const DEFAULT_CONFIRM_TERMINATION_MS = 1500;

function readLinuxProcStateAndPgrp(pid: number): { readonly state: string; readonly pgrp: number } | null {
  try {
    const raw = readFileSync(`/proc/${pid}/stat`, "utf8");
    const closeParen = raw.lastIndexOf(")");
    if (closeParen < 0) {
      return null;
    }
    const fields = raw.slice(closeParen + 2).trim().split(/\s+/);
    const state = fields[0];
    const pgrp = Number.parseInt(fields[2] ?? "", 10);
    if (!state || !Number.isInteger(pgrp)) {
      return null;
    }
    return { state, pgrp };
  } catch {
    return null;
  }
}

function isProcessGroupAlive(pgid: number): boolean {
  if (!Number.isInteger(pgid) || pgid <= 0) {
    return false;
  }
  try {
    process.kill(-pgid, 0);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }

  // On Linux, kill(-pgid, 0) still succeeds for terminated zombie ('Z'/'X') descendants until reaped.
  if (process.platform === "linux") {
    try {
      const entries = readdirSync("/proc");
      for (const entry of entries) {
        if (!/^\d+$/.test(entry)) {
          continue;
        }
        const info = readLinuxProcStateAndPgrp(Number.parseInt(entry, 10));
        if (info && info.pgrp === pgid && info.state !== "Z" && info.state !== "X") {
          return true;
        }
      }
      return false;
    } catch {
      return true;
    }
  }
  return true;
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }
  if (process.platform === "linux") {
    const info = readLinuxProcStateAndPgrp(pid);
    if (info && (info.state === "Z" || info.state === "X")) {
      return false;
    }
  }
  return true;
}

async function confirmProcessGroupDead(
  pid: number,
  useProcessGroup: boolean,
  confirmMs: number,
): Promise<boolean> {
  const deadline = Date.now() + confirmMs;
  while (Date.now() <= deadline) {
    const alive = useProcessGroup ? isProcessGroupAlive(pid) || isPidAlive(pid) : isPidAlive(pid);
    if (!alive) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  return useProcessGroup ? !isProcessGroupAlive(pid) && !isPidAlive(pid) : !isPidAlive(pid);
}

export async function runProcess(options: ProcessRunOptions): Promise<ProcessRunResult> {
  const startedAt = Date.now();
  const maxBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const killGraceMs = options.killGraceMs ?? DEFAULT_KILL_GRACE_MS;
  const confirmMs = options.confirmTerminationMs ?? DEFAULT_CONFIRM_TERMINATION_MS;
  const useProcessGroup = process.platform === "linux";

  if (options.signal?.aborted) {
    return {
      exitCode: null,
      signal: null,
      stdout: "",
      stderr: "",
      stdoutTruncated: false,
      stderrTruncated: false,
      timedOut: false,
      cancelled: true,
      terminationConfirmed: true,
      durationMs: 0,
      spawnError: null,
    };
  }

  return await new Promise<ProcessRunResult>((resolvePromise) => {
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;
    let cancelled = false;
    let settled = false;
    let terminating = false;
    let killTimer: NodeJS.Timeout | undefined;
    let timeoutTimer: NodeJS.Timeout | undefined;
    let confirmTimer: NodeJS.Timeout | undefined;

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ...options.env,
      UAO_DEV_RUNNER_ACTIVE: "1",
    };

    const child = spawn(options.command, [...options.args], {
      cwd: options.cwd,
      env: childEnv,
      shell: false,
      detached: useProcessGroup,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const cleanup = (): void => {
      if (timeoutTimer !== undefined) {
        clearTimeout(timeoutTimer);
        timeoutTimer = undefined;
      }
      if (killTimer !== undefined) {
        clearTimeout(killTimer);
        killTimer = undefined;
      }
      if (confirmTimer !== undefined) {
        clearTimeout(confirmTimer);
        confirmTimer = undefined;
      }
      if (options.signal) {
        options.signal.removeEventListener("abort", onAbort);
      }
    };

    const sendSignalToTree = (sig: NodeJS.Signals): void => {
      const pid = child.pid;
      if (useProcessGroup && pid !== undefined && pid > 0) {
        try {
          process.kill(-pid, sig);
          return;
        } catch {
          // Process group may already have exited; fall back to direct child signal.
        }
      }
      try {
        child.kill(sig);
      } catch {
        // Process already exited.
      }
    };

    const finalize = async (
      exitCode: number | null,
      signal: NodeJS.Signals | null,
      spawnError: string | null,
    ): Promise<void> => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();

      let terminationConfirmed = true;
      const pid = child.pid;
      if (pid !== undefined && pid > 0) {
        if (options.verifyTermination) {
          terminationConfirmed = await options.verifyTermination(pid).catch(() => false);
        } else if (timedOut || cancelled || useProcessGroup) {
          // Ensure no descendants in the process group outlive the parent process.
          if (useProcessGroup && isProcessGroupAlive(pid)) {
            sendSignalToTree("SIGTERM");
            await new Promise((r) => setTimeout(r, Math.min(200, killGraceMs)));
            if (isProcessGroupAlive(pid)) {
              sendSignalToTree("SIGKILL");
            }
          }
          terminationConfirmed = await confirmProcessGroupDead(pid, useProcessGroup, confirmMs);
        }
      }

      resolvePromise({
        exitCode,
        signal,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
        stdoutTruncated,
        stderrTruncated,
        timedOut,
        cancelled,
        terminationConfirmed,
        durationMs: Date.now() - startedAt,
        spawnError,
      });
    };

    const terminateChild = (): void => {
      if (settled || terminating) {
        return;
      }
      terminating = true;
      sendSignalToTree("SIGTERM");
      killTimer = setTimeout(() => {
        if (!settled) {
          sendSignalToTree("SIGKILL");
          // If close still does not fire after SIGKILL + confirmMs, settle with unconfirmed termination.
          confirmTimer = setTimeout(() => {
            if (!settled) {
              void finalize(null, "SIGKILL", null);
            }
          }, confirmMs);
        }
      }, killGraceMs);
    };

    const onAbort = (): void => {
      cancelled = true;
      terminateChild();
    };

    if (options.signal) {
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    if (options.timeoutMs > 0) {
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        terminateChild();
      }, options.timeoutMs);
    }

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdoutBytes >= maxBytes) {
        stdoutTruncated = true;
        return;
      }
      const remaining = maxBytes - stdoutBytes;
      if (chunk.length > remaining) {
        stdoutTruncated = true;
        stdout.push(chunk.subarray(0, remaining));
        stdoutBytes += remaining;
      } else {
        stdout.push(chunk);
        stdoutBytes += chunk.length;
      }
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderrBytes >= maxBytes) {
        stderrTruncated = true;
        return;
      }
      const remaining = maxBytes - stderrBytes;
      if (chunk.length > remaining) {
        stderrTruncated = true;
        stderr.push(chunk.subarray(0, remaining));
        stderrBytes += remaining;
      } else {
        stderr.push(chunk);
        stderrBytes += chunk.length;
      }
    });

    child.on("error", (err) => {
      void finalize(null, null, err.message);
    });

    child.on("close", (exitCode, signal) => {
      void finalize(exitCode, signal, null);
    });

    child.stdin?.on("error", (err) => { void finalize(null, null, err.message); });
    if (options.stdin !== undefined) {
      child.stdin?.write(options.stdin, "utf8");
    }
    child.stdin?.end();
  });
}
