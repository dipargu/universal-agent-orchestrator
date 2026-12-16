// Safe child process execution without shell interpolation, with deterministic timeouts and cancellation.

import { spawn } from "node:child_process";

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
}

export interface ProcessRunResult {
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly cancelled: boolean;
  readonly durationMs: number;
  readonly spawnError: string | null;
}

const DEFAULT_MAX_OUTPUT_BYTES = 1024 * 1024;
const DEFAULT_KILL_GRACE_MS = 2000;

export async function runProcess(options: ProcessRunOptions): Promise<ProcessRunResult> {
  const startedAt = Date.now();
  const maxBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const killGraceMs = options.killGraceMs ?? DEFAULT_KILL_GRACE_MS;

  if (options.signal?.aborted) {
    return {
      exitCode: null,
      signal: null,
      stdout: "",
      stderr: "",
      timedOut: false,
      cancelled: true,
      durationMs: 0,
      spawnError: null,
    };
  }

  return await new Promise<ProcessRunResult>((resolvePromise) => {
    let stdout = "";
    let stderr = "";
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let cancelled = false;
    let settled = false;
    let killTimer: NodeJS.Timeout | undefined;
    let timeoutTimer: NodeJS.Timeout | undefined;

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ...options.env,
      UAO_DEV_RUNNER_ACTIVE: "1",
    };

    const child = spawn(options.command, [...options.args], {
      cwd: options.cwd,
      env: childEnv,
      shell: false,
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
      if (options.signal) {
        options.signal.removeEventListener("abort", onAbort);
      }
    };

    const terminateChild = (): void => {
      if (settled || child.killed) {
        return;
      }
      try {
        child.kill("SIGTERM");
      } catch {
        // Process already exited.
      }
      killTimer = setTimeout(() => {
        if (!settled) {
          try {
            child.kill("SIGKILL");
          } catch {
            // Ignore if already dead.
          }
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
        return;
      }
      const remaining = maxBytes - stdoutBytes;
      const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      stdout += slice.toString("utf8");
      stdoutBytes += slice.length;
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderrBytes >= maxBytes) {
        return;
      }
      const remaining = maxBytes - stderrBytes;
      const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      stderr += slice.toString("utf8");
      stderrBytes += slice.length;
    });

    child.on("error", (err) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolvePromise({
        exitCode: null,
        signal: null,
        stdout,
        stderr,
        timedOut,
        cancelled,
        durationMs: Date.now() - startedAt,
        spawnError: err.message,
      });
    });

    child.on("close", (exitCode, signal) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolvePromise({
        exitCode,
        signal,
        stdout,
        stderr,
        timedOut,
        cancelled,
        durationMs: Date.now() - startedAt,
        spawnError: null,
      });
    });

    if (options.stdin !== undefined) {
      child.stdin?.write(options.stdin, "utf8");
    }
    child.stdin?.end();
  });
}
