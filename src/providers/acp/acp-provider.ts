import { statSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import type {
  Agent,
  AgentId,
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
  assertIdGenerator,
  assertNonEmptyString,
  assertSafePlainObject,
  assertValidIdentifier,
  defaultIdGenerator,
  generateIdentifier,
  readClock,
  systemClock,
  type Clock,
  type IdGenerator,
} from "../../core/runtime.js";
import {
  DEFAULT_MAX_ERROR_MESSAGE_LENGTH,
  DEFAULT_MAX_OUTPUT_LENGTH,
  assertValidMaxErrorMessageLength,
  assertValidMaxOutputLength,
  createSanitizedTaskError,
  sanitizeOutput,
} from "../../core/sanitization.js";
import {
  MAX_EXECUTION_TIMEOUT_MS,
  assertValidExecutionTimeoutMs,
} from "../../core/task-engine.js";
import {
  AcpClient,
  type AcpProcessSettlement,
  type AcpSpawnFn,
} from "./acp-client.js";
import {
  AcpProtocolError,
  DEFAULT_MAX_MESSAGE_BYTES,
  DEFAULT_MAX_OUTGOING_QUEUE_BYTES,
  DEFAULT_MAX_PENDING_REQUESTS,
  DEFAULT_MAX_STDERR_BYTES,
  MAX_MESSAGE_BYTES_LIMIT,
  MAX_PENDING_REQUESTS_LIMIT,
  type AcpStopReason,
} from "./acp-protocol.js";

const DEFAULT_ACP_TIMEOUT_MS = 60_000;
const DEFAULT_SHUTDOWN_GRACE_MS = 1_500;
const MAX_SHUTDOWN_GRACE_MS = 30_000;
const MIN_MESSAGE_BYTES = 1_024;
const DEFAULT_MAX_INVOCATIONS = 100;
const MAX_INVOCATIONS_LIMIT = 10_000;

// Minimal OS/runtime environment allowlist inherited when no explicit env map is passed.
// Avoids leaking arbitrary host secrets (e.g. API keys) into subprocesses.
const SAFE_INHERITED_ENV_KEYS: ReadonlySet<string> = new Set([
  "path",
  "pathext",
  "systemroot",
  "comspec",
  "windir",
  "temp",
  "tmp",
  "tmpdir",
  "home",
  "userprofile",
  "homedrive",
  "homepath",
  "appdata",
  "localappdata",
  "xdg_config_home",
  "xdg_data_home",
  "xdg_cache_home",
  "lang",
  "lc_all",
  "term",
  "no_color",
]);

function buildConstrainedInheritedEnv(): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (
      typeof value === "string" &&
      SAFE_INHERITED_ENV_KEYS.has(key.toLowerCase())
    ) {
      result[key] = value;
    }
  }
  return Object.freeze(result);
}

// Permission-bypass or sandbox-disabling flags are unconditionally rejected as defense in depth.
const FORBIDDEN_ARG_PREFIXES: readonly string[] = Object.freeze([
  "--dangerously-skip-permissions",
  "--yolo",
  "--allow-all-tools",
  "--allow-all-paths",
  "--allow-all-urls",
  "--no-sandbox",
  "--disable-sandbox",
]);

export interface AcpProviderOptions {
  readonly id?: ProviderId;
  readonly name?: string;
  /** Trusted-host executable (absolute path or bare command name); never read from task or agent metadata. */
  readonly executable: string;
  /** Fixed argument list configured by the trusted host. */
  readonly args?: readonly string[];
  /** Absolute working directory for the subprocess and ACP session. */
  readonly cwd: string;
  /** Must be explicitly set to `true` by the trusted host before real execution is allowed. */
  readonly authorized: boolean;
  /** Optional explicit environment map; defaults to a constrained OS/runtime allowlist. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
  readonly shutdownGraceMs?: number;
  readonly maxMessageBytes?: number;
  readonly maxOutgoingQueueBytes?: number;
  readonly maxPendingRequests?: number;
  readonly maxStderrBytes?: number;
  readonly maxOutputLength?: number;
  readonly maxErrorMessageLength?: number;
  readonly maxInvocations?: number;
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
}

export type AcpProviderInvocationOutcome =
  | "succeeded"
  | "failed"
  | "cancelled";

/**
 * Structural execution record (never stores raw prompts, outputs, external session IDs, or secrets).
 * `processSettled` confirms direct-child exit only, not descendant process-tree containment on Windows.
 */
export interface AcpProviderInvocation {
  readonly executionId: string;
  readonly taskId: TaskId;
  readonly agentId: AgentId;
  readonly sessionCreated: boolean;
  readonly startedAt: IsoTimestamp;
  readonly finishedAt: IsoTimestamp;
  readonly outcome: AcpProviderInvocationOutcome;
  readonly stopReason: AcpStopReason | null;
  readonly errorCode: string | null;
  readonly deniedPermissionRequests: number;
  readonly rejectedUnsupportedRequests: number;
  readonly lateResponses: number;
  readonly sessionUpdates: number;
  /** True only when direct-child process exit was confirmed (or no process spawned). */
  readonly processSettled: boolean;
  /** True when bounded shutdown attempts timed out and settlement had to wait for eventual exit. */
  readonly unsettledShutdown: boolean;
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
}

function assertSafePathOrCommand(value: unknown, label: string): asserts value is string {
  assertNonEmptyString(value, label);
  if (value.includes("\0") || value.includes("\r") || value.includes("\n")) {
    throw new TypeError(`${label} must not contain NUL or newline characters.`);
  }
}

function assertTrustedExecutable(value: unknown): asserts value is string {
  assertSafePathOrCommand(value, "AcpProvider executable");
  const hasSeparator = value.includes("/") || value.includes("\\");
  if (hasSeparator && !path.isAbsolute(value)) {
    throw new TypeError(
      "AcpProvider executable must be an absolute path or a bare command name without path separators.",
    );
  }
}

function assertSafeArgs(value: unknown): readonly string[] {
  if (value === undefined) {
    return Object.freeze([]);
  }
  if (!Array.isArray(value)) {
    throw new TypeError("AcpProvider args must be an array of strings.");
  }
  const result: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const arg: unknown = value[i];
    if (typeof arg !== "string") {
      throw new TypeError(`AcpProvider args[${i}] must be a string.`);
    }
    if (arg.includes("\0")) {
      throw new TypeError(`AcpProvider args[${i}] must not contain NUL bytes.`);
    }
    const normalized = arg.trim().toLowerCase();
    for (const forbidden of FORBIDDEN_ARG_PREFIXES) {
      if (normalized === forbidden || normalized.startsWith(`${forbidden}=`)) {
        throw new TypeError(
          `AcpProvider forbids permission-bypass or sandbox-disabling argument: ${arg}`,
        );
      }
    }
    result.push(arg);
  }
  return Object.freeze(result);
}

function assertSafeIntegerInRange(
  value: unknown,
  min: number,
  max: number,
  label: string,
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new TypeError(
      `${label} must be a safe integer between ${min} and ${max}.`,
    );
  }
  return value;
}

/**
 * Reusable ACP provider adapter implementing UAO's `Provider` contract.
 * Runs one isolated subprocess and one ACP session per execution, denying all
 * ACP permission requests by default and requiring confirmed process settlement.
 */
export class AcpProvider implements Provider {
  readonly id: ProviderId;
  readonly name: string;

  readonly #executable: string;
  readonly #args: readonly string[];
  readonly #cwd: string;
  readonly #authorized: boolean;
  readonly #env: Readonly<Record<string, string | undefined>> | undefined;
  readonly #timeoutMs: number;
  readonly #shutdownGraceMs: number;
  readonly #maxMessageBytes: number;
  readonly #maxOutgoingQueueBytes: number;
  readonly #maxPendingRequests: number;
  readonly #maxStderrBytes: number;
  readonly #maxOutputLength: number;
  readonly #maxErrorMessageLength: number;
  readonly #maxInvocations: number;
  readonly #clock: Clock;
  readonly #idGenerator: IdGenerator;

  readonly #invocations: AcpProviderInvocation[] = [];
  #inFlight = false;

  constructor(options: AcpProviderOptions) {
    assertSafePlainObject(options as unknown, "AcpProvider options");

    const id = options.id ?? "acp";
    const name = options.name ?? "ACP Provider";
    assertValidIdentifier(id, "AcpProvider id");
    assertNonEmptyString(name, "AcpProvider name");

    assertTrustedExecutable(options.executable);
    const args = assertSafeArgs(options.args);
    assertSafePathOrCommand(options.cwd, "AcpProvider cwd");
    if (!path.isAbsolute(options.cwd)) {
      throw new TypeError("AcpProvider cwd must be an absolute path.");
    }
    if (typeof options.authorized !== "boolean") {
      throw new TypeError("AcpProvider authorized must be a boolean.");
    }

    let env: Readonly<Record<string, string | undefined>> | undefined;
    if (options.env !== undefined) {
      assertSafePlainObject(options.env as unknown, "AcpProvider env");
      const copy: Record<string, string | undefined> = {};
      for (const [key, val] of Object.entries(options.env)) {
        if (val !== undefined && typeof val !== "string") {
          throw new TypeError(`AcpProvider env.${key} must be a string or undefined.`);
        }
        copy[key] = val;
      }
      env = Object.freeze(copy);
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_ACP_TIMEOUT_MS;
    assertValidExecutionTimeoutMs(timeoutMs, "AcpProvider timeoutMs");

    const shutdownGraceMs =
      options.shutdownGraceMs === undefined
        ? DEFAULT_SHUTDOWN_GRACE_MS
        : assertSafeIntegerInRange(
            options.shutdownGraceMs,
            0,
            MAX_SHUTDOWN_GRACE_MS,
            "AcpProvider shutdownGraceMs",
          );

    const maxMessageBytes =
      options.maxMessageBytes === undefined
        ? DEFAULT_MAX_MESSAGE_BYTES
        : assertSafeIntegerInRange(
            options.maxMessageBytes,
            MIN_MESSAGE_BYTES,
            MAX_MESSAGE_BYTES_LIMIT,
            "AcpProvider maxMessageBytes",
          );

    const maxOutgoingQueueBytes =
      options.maxOutgoingQueueBytes === undefined
        ? DEFAULT_MAX_OUTGOING_QUEUE_BYTES
        : assertSafeIntegerInRange(
            options.maxOutgoingQueueBytes,
            MIN_MESSAGE_BYTES,
            MAX_MESSAGE_BYTES_LIMIT,
            "AcpProvider maxOutgoingQueueBytes",
          );

    const maxPendingRequests =
      options.maxPendingRequests === undefined
        ? DEFAULT_MAX_PENDING_REQUESTS
        : assertSafeIntegerInRange(
            options.maxPendingRequests,
            1,
            MAX_PENDING_REQUESTS_LIMIT,
            "AcpProvider maxPendingRequests",
          );

    const maxStderrBytes =
      options.maxStderrBytes === undefined
        ? DEFAULT_MAX_STDERR_BYTES
        : assertSafeIntegerInRange(
            options.maxStderrBytes,
            256,
            MAX_MESSAGE_BYTES_LIMIT,
            "AcpProvider maxStderrBytes",
          );

    const maxOutputLength = options.maxOutputLength ?? DEFAULT_MAX_OUTPUT_LENGTH;
    assertValidMaxOutputLength(maxOutputLength, "AcpProvider maxOutputLength");

    const maxErrorMessageLength =
      options.maxErrorMessageLength ?? DEFAULT_MAX_ERROR_MESSAGE_LENGTH;
    assertValidMaxErrorMessageLength(
      maxErrorMessageLength,
      "AcpProvider maxErrorMessageLength",
    );

    const maxInvocations =
      options.maxInvocations === undefined
        ? DEFAULT_MAX_INVOCATIONS
        : assertSafeIntegerInRange(
            options.maxInvocations,
            1,
            MAX_INVOCATIONS_LIMIT,
            "AcpProvider maxInvocations",
          );

    if (options.clock !== undefined) {
      assertClock(options.clock, "AcpProvider clock");
    }
    if (options.idGenerator !== undefined) {
      assertIdGenerator(options.idGenerator, "AcpProvider idGenerator");
    }

    this.id = id;
    this.name = name;
    this.#executable = options.executable;
    this.#args = args;
    this.#cwd = options.cwd;
    this.#authorized = options.authorized;
    this.#env = env;
    this.#timeoutMs = Math.min(timeoutMs, MAX_EXECUTION_TIMEOUT_MS);
    this.#shutdownGraceMs = shutdownGraceMs;
    this.#maxMessageBytes = maxMessageBytes;
    this.#maxOutgoingQueueBytes = maxOutgoingQueueBytes;
    this.#maxPendingRequests = maxPendingRequests;
    this.#maxStderrBytes = maxStderrBytes;
    this.#maxOutputLength = maxOutputLength;
    this.#maxErrorMessageLength = maxErrorMessageLength;
    this.#maxInvocations = maxInvocations;
    this.#clock = options.clock ?? systemClock;
    this.#idGenerator = options.idGenerator ?? defaultIdGenerator;
  }

  /** Frozen snapshot of bounded structural execution records (never contains raw prompts, outputs, or session IDs). */
  get invocations(): readonly AcpProviderInvocation[] {
    return Object.freeze([...this.#invocations]);
  }

  /** True while an execution or direct-child settlement wait is in progress. */
  get busy(): boolean {
    return this.#inFlight;
  }

  async execute(
    task: Task,
    agent: Agent,
    options?: ProviderExecuteOptions,
  ): Promise<TaskResult> {
    const startedAt = readClock(this.#clock, "AcpProvider clock");
    const executionId = generateIdentifier(
      this.#idGenerator,
      "AcpProvider executionId",
    );

    if (!this.#authorized) {
      const finishedAt = readClock(this.#clock, "AcpProvider clock", startedAt);
      this.#recordInvocation({
        executionId,
        taskId: task.id,
        agentId: agent.id,
        sessionCreated: false,
        startedAt,
        finishedAt,
        outcome: "failed",
        stopReason: null,
        errorCode: "acp_not_authorized",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        lateResponses: 0,
        sessionUpdates: 0,
        processSettled: true,
        unsettledShutdown: false,
        exitCode: null,
        signal: null,
      });
      return this.#failedResult(
        task.id,
        agent.id,
        startedAt,
        finishedAt,
        "acp_not_authorized",
        "ACP provider execution requires explicit trusted-host authorization.",
      );
    }

    if (this.#inFlight) {
      const finishedAt = readClock(this.#clock, "AcpProvider clock", startedAt);
      this.#recordInvocation({
        executionId,
        taskId: task.id,
        agentId: agent.id,
        sessionCreated: false,
        startedAt,
        finishedAt,
        outcome: "failed",
        stopReason: null,
        errorCode: "acp_provider_busy",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        lateResponses: 0,
        sessionUpdates: 0,
        processSettled: true,
        unsettledShutdown: false,
        exitCode: null,
        signal: null,
      });
      return this.#failedResult(
        task.id,
        agent.id,
        startedAt,
        finishedAt,
        "acp_provider_busy",
        "ACP provider already has an execution in progress.",
      );
    }

    const externalSignal = options?.signal;
    if (externalSignal?.aborted === true) {
      const finishedAt = readClock(this.#clock, "AcpProvider clock", startedAt);
      this.#recordInvocation({
        executionId,
        taskId: task.id,
        agentId: agent.id,
        sessionCreated: false,
        startedAt,
        finishedAt,
        outcome: "cancelled",
        stopReason: "cancelled",
        errorCode: null,
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        lateResponses: 0,
        sessionUpdates: 0,
        processSettled: true,
        unsettledShutdown: false,
        exitCode: null,
        signal: null,
      });
      return this.#cancelledResult(task.id, agent.id, startedAt, finishedAt);
    }

    try {
      const stats = statSync(this.#cwd);
      if (!stats.isDirectory()) {
        throw new Error("not_a_directory");
      }
    } catch {
      const finishedAt = readClock(this.#clock, "AcpProvider clock", startedAt);
      this.#recordInvocation({
        executionId,
        taskId: task.id,
        agentId: agent.id,
        sessionCreated: false,
        startedAt,
        finishedAt,
        outcome: "failed",
        stopReason: null,
        errorCode: "acp_invalid_cwd",
        deniedPermissionRequests: 0,
        rejectedUnsupportedRequests: 0,
        lateResponses: 0,
        sessionUpdates: 0,
        processSettled: true,
        unsettledShutdown: false,
        exitCode: null,
        signal: null,
      });
      return this.#failedResult(
        task.id,
        agent.id,
        startedAt,
        finishedAt,
        "acp_invalid_cwd",
        "Configured ACP working directory does not exist or is not a directory.",
      );
    }

    this.#inFlight = true;
    const linkedAbort = new AbortController();
    const deadlineMs = performance.now() + this.#timeoutMs;
    const remainingTimeoutMs = (): number =>
      Math.max(0, Math.ceil(deadlineMs - performance.now()));
    let timedOut = false;

    const onExternalAbort = (): void => {
      linkedAbort.abort();
    };
    if (externalSignal !== undefined) {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }

    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      linkedAbort.abort();
    }, this.#timeoutMs);

    const effectiveEnv = this.#env ?? buildConstrainedInheritedEnv();
    const spawnProcess = TEST_SPAWN_OVERRIDES.get(this);

    const client = new AcpClient({
      executable: this.#executable,
      args: this.#args,
      cwd: this.#cwd,
      env: effectiveEnv,
      maxMessageBytes: this.#maxMessageBytes,
      maxOutgoingQueueBytes: this.#maxOutgoingQueueBytes,
      maxPendingRequests: this.#maxPendingRequests,
      maxStderrBytes: this.#maxStderrBytes,
      requestTimeoutMs: this.#timeoutMs,
      ...(spawnProcess !== undefined ? { spawnProcess } : {}),
    });

    let sessionCreated = false;
    let outcome: AcpProviderInvocationOutcome = "failed";
    let stopReason: AcpStopReason | null = null;
    let output: string | null = null;
    let errorCode: string | null = null;
    let errorMessage: string | null = null;
    let unsettledShutdown = false;
    let settlement: AcpProcessSettlement = Object.freeze({
      settled: false,
      exitCode: null,
      signal: null,
      forcedKill: false,
    });

    try {
      client.start();
      await client.initialize({
        timeoutMs: remainingTimeoutMs(),
        signal: linkedAbort.signal,
      });

      if (linkedAbort.signal.aborted) {
        if (timedOut) {
          outcome = "failed";
          errorCode = "acp_timeout";
          errorMessage = `ACP execution timed out after ${this.#timeoutMs} ms.`;
        } else {
          outcome = "cancelled";
          stopReason = "cancelled";
        }
      } else {
        const session = await client.createSession(this.#cwd, {
          timeoutMs: remainingTimeoutMs(),
          signal: linkedAbort.signal,
        });
        sessionCreated = true;

        if (linkedAbort.signal.aborted) {
          client.sendCancelNotification(session.sessionId);
          if (timedOut) {
            outcome = "failed";
            errorCode = "acp_timeout";
            errorMessage = `ACP execution timed out after ${this.#timeoutMs} ms.`;
          } else {
            outcome = "cancelled";
            stopReason = "cancelled";
          }
        } else {
          const promptResult = await client.prompt(
            session.sessionId,
            task.description,
            {
              maxOutputLength: this.#maxOutputLength,
              timeoutMs: remainingTimeoutMs(),
              signal: linkedAbort.signal,
            },
          );
          stopReason = promptResult.stopReason;

          if (timedOut) {
            outcome = "failed";
            errorCode = "acp_timeout";
            errorMessage = `ACP execution timed out after ${this.#timeoutMs} ms.`;
          } else if (promptResult.cancelled) {
            outcome = "cancelled";
          } else if (promptResult.outputTruncated) {
            outcome = "failed";
            errorCode = "acp_output_truncated";
            errorMessage =
              "ACP prompt output exceeded the configured maximum length.";
          } else if (promptResult.stopReason === "end_turn") {
            outcome = "succeeded";
            output = sanitizeOutput(promptResult.output, this.#maxOutputLength);
          } else {
            outcome = "failed";
            errorCode = `acp_stop_reason_${promptResult.stopReason}`;
            errorMessage = `ACP prompt did not complete normally (stopReason=${promptResult.stopReason}).`;
          }
        }
      }
    } catch (err) {
      // Every request uses the remaining global deadline, so a request timeout here is the global timeout
      // even when its timer wins the race against the provider-level timer.
      if (
        timedOut ||
        (err instanceof AcpProtocolError && err.code === "acp_request_timeout")
      ) {
        outcome = "failed";
        errorCode = "acp_timeout";
        errorMessage = `ACP execution timed out after ${this.#timeoutMs} ms.`;
      } else if (
        options?.signal?.aborted === true &&
        err instanceof AcpProtocolError &&
        err.code === "acp_cancelled"
      ) {
        outcome = "cancelled";
        stopReason = "cancelled";
      } else if (err instanceof AcpProtocolError) {
        outcome = "failed";
        errorCode = err.code;
        errorMessage = err.message;
      } else {
        outcome = "failed";
        errorCode = "acp_execution_error";
        errorMessage =
          err instanceof Error ? err.message : "Unexpected ACP execution error.";
      }
    } finally {
      clearTimeout(timeoutTimer);
      if (externalSignal !== undefined) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
      settlement = await client.close(this.#shutdownGraceMs);
      if (!settlement.settled) {
        // Retain busy state and keep execute() pending until direct-child exit is actually confirmed,
        // preserving TaskEngine's draining and authorized recovery semantics.
        unsettledShutdown = true;
        settlement = await client.waitForSettlement();
      }
      this.#inFlight = false;
    }

    const finishedAt = readClock(this.#clock, "AcpProvider clock", startedAt);
    const stats = client.stats;

    // Never invent clean completion or cancellation if bounded shutdown left termination uncertain.
    if (unsettledShutdown || !settlement.settled) {
      outcome = "failed";
      output = null;
      errorCode = "acp_process_unsettled";
      errorMessage =
        "ACP subprocess termination remained uncertain after bounded shutdown attempts.";
    }

    this.#recordInvocation({
      executionId,
      taskId: task.id,
      agentId: agent.id,
      sessionCreated,
      startedAt,
      finishedAt,
      outcome,
      stopReason,
      errorCode,
      deniedPermissionRequests: stats.deniedPermissionRequests,
      rejectedUnsupportedRequests: stats.rejectedUnsupportedRequests,
      lateResponses: stats.lateResponses,
      sessionUpdates: stats.sessionUpdates,
      processSettled: settlement.settled,
      unsettledShutdown,
      exitCode: settlement.exitCode,
      signal: settlement.signal,
    });

    if (outcome === "succeeded") {
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "succeeded",
        output: output ?? "",
        error: null,
        startedAt,
        finishedAt,
      });
    }

    if (outcome === "cancelled") {
      return this.#cancelledResult(task.id, agent.id, startedAt, finishedAt);
    }

    return this.#failedResult(
      task.id,
      agent.id,
      startedAt,
      finishedAt,
      errorCode ?? "acp_execution_error",
      errorMessage ?? "ACP execution failed.",
    );
  }

  #recordInvocation(record: AcpProviderInvocation): void {
    this.#invocations.push(Object.freeze(record));
    while (this.#invocations.length > this.#maxInvocations) {
      this.#invocations.shift();
    }
  }

  #cancelledResult(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
    finishedAt: IsoTimestamp,
  ): TaskResult {
    return Object.freeze({
      taskId,
      agentId,
      status: "cancelled",
      output: null,
      error: null,
      startedAt,
      finishedAt,
    });
  }

  #failedResult(
    taskId: TaskId,
    agentId: AgentId,
    startedAt: IsoTimestamp,
    finishedAt: IsoTimestamp,
    code: string,
    message: string,
  ): TaskResult {
    return Object.freeze({
      taskId,
      agentId,
      status: "failed",
      output: null,
      error: createSanitizedTaskError(
        code,
        message,
        false,
        this.#maxErrorMessageLength,
      ),
      startedAt,
      finishedAt,
    });
  }
}

const TEST_SPAWN_OVERRIDES = new WeakMap<AcpProvider, AcpSpawnFn>();

/** Internal test helper; not re-exported from src/providers/acp/index.ts or src/index.ts. */
export function createAcpProviderForTest(
  options: AcpProviderOptions,
  spawnProcess: AcpSpawnFn,
): AcpProvider {
  const provider = new AcpProvider(options);
  TEST_SPAWN_OVERRIDES.set(provider, spawnProcess);
  return provider;
}
