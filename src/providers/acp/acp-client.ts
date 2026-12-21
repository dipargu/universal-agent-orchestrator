import { spawn, type ChildProcess } from "node:child_process";

import { redactSecrets } from "../../core/sanitization.js";
import {
  ACP_PROTOCOL_VERSION,
  AcpProtocolError,
  DEFAULT_MAX_MESSAGE_BYTES,
  DEFAULT_MAX_OUTGOING_QUEUE_BYTES,
  DEFAULT_MAX_PENDING_REQUESTS,
  DEFAULT_MAX_STDERR_BYTES,
  JSONRPC_ERROR_METHOD_NOT_FOUND,
  JSONRPC_VERSION,
  buildPermissionDenialResponse,
  extractSessionUpdateText,
  parseJsonRpcLine,
  serializeJsonRpcLine,
  validateInitializeResult,
  validateNewSessionResult,
  validatePromptResult,
  type AcpInitializeResult,
  type AcpNewSessionResult,
  type AcpParsedMessage,
  type AcpStopReason,
  type JsonRpcId,
} from "./acp-protocol.js";

export type AcpSpawnFn = typeof spawn;

export interface AcpClientOptions {
  readonly executable: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maxMessageBytes?: number;
  readonly maxOutgoingQueueBytes?: number;
  readonly maxPendingRequests?: number;
  readonly maxStderrBytes?: number;
  readonly requestTimeoutMs?: number;
  readonly clientName?: string;
  readonly clientVersion?: string;
  /** Internal test seam for injecting a deterministic ChildProcess double. */
  readonly spawnProcess?: AcpSpawnFn;
}

/**
 * Direct-child process settlement record.
 * `settled: true` confirms the direct child exited (or failed before spawning);
 * it does not guarantee containment of arbitrary Windows descendant processes.
 */
export interface AcpProcessSettlement {
  readonly settled: boolean;
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly forcedKill: boolean;
}

export interface AcpClientStats {
  readonly deniedPermissionRequests: number;
  readonly rejectedUnsupportedRequests: number;
  readonly lateResponses: number;
  readonly sessionUpdates: number;
}

export interface AcpPromptExecutionResult {
  readonly stopReason: AcpStopReason;
  readonly output: string;
  readonly outputTruncated: boolean;
  readonly cancelled: boolean;
}

export interface AcpRequestOptions {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

interface PendingRequest {
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_SHUTDOWN_GRACE_MS = 1_500;
const DEFAULT_KILL_GRACE_MS = 1_000;
const FINAL_KILL_SETTLE_MS = 200;
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

export class AcpClient {
  readonly #executable: string;
  readonly #args: readonly string[];
  readonly #cwd: string;
  readonly #env: Readonly<Record<string, string | undefined>> | undefined;
  readonly #maxMessageBytes: number;
  readonly #maxOutgoingQueueBytes: number;
  readonly #maxPendingRequests: number;
  readonly #maxStderrBytes: number;
  readonly #requestTimeoutMs: number;
  readonly #clientName: string;
  readonly #clientVersion: string;
  readonly #spawnProcess: AcpSpawnFn;

  #child: ChildProcess | undefined;
  #spawned = false;
  #nextId = 1;
  #pending = new Map<JsonRpcId, PendingRequest>();
  #stdoutBuffer: Buffer = Buffer.alloc(0);
  #stderrBytes = 0;
  #exited = false;
  #exitCode: number | null = null;
  #exitSignal: NodeJS.Signals | null = null;
  #forcedKill = false;
  #exitWaiters: Array<() => void> = [];
  #fatalError: Error | undefined;
  #closingPromise: Promise<AcpProcessSettlement> | undefined;

  #activeSessionId: string | undefined;
  #activePromptRequestId: JsonRpcId | undefined;
  #activeTurnCancelled = false;
  #onSessionTextChunk: ((chunk: string) => void) | undefined;

  #deniedPermissionRequests = 0;
  #rejectedUnsupportedRequests = 0;
  #lateResponses = 0;
  #sessionUpdates = 0;

  constructor(options: AcpClientOptions) {
    this.#executable = options.executable;
    this.#args = Object.freeze([...options.args]);
    this.#cwd = options.cwd;
    this.#env = options.env;
    this.#maxMessageBytes = options.maxMessageBytes ?? DEFAULT_MAX_MESSAGE_BYTES;
    this.#maxOutgoingQueueBytes =
      options.maxOutgoingQueueBytes ?? DEFAULT_MAX_OUTGOING_QUEUE_BYTES;
    this.#maxPendingRequests =
      options.maxPendingRequests ?? DEFAULT_MAX_PENDING_REQUESTS;
    this.#maxStderrBytes = options.maxStderrBytes ?? DEFAULT_MAX_STDERR_BYTES;
    this.#requestTimeoutMs =
      options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.#clientName = options.clientName ?? "uao";
    this.#clientVersion = options.clientVersion ?? "0.1.0";
    this.#spawnProcess = options.spawnProcess ?? spawn;
  }

  get settled(): boolean {
    return this.#exited;
  }

  get stats(): AcpClientStats {
    return Object.freeze({
      deniedPermissionRequests: this.#deniedPermissionRequests,
      rejectedUnsupportedRequests: this.#rejectedUnsupportedRequests,
      lateResponses: this.#lateResponses,
      sessionUpdates: this.#sessionUpdates,
    });
  }

  /** Spawns the configured ACP subprocess without shell interpolation. */
  start(): void {
    if (this.#child !== undefined) {
      throw new AcpProtocolError(
        "acp_already_started",
        "ACP client subprocess has already been started.",
      );
    }

    const child = this.#spawnProcess(this.#executable, [...this.#args], {
      cwd: this.#cwd,
      stdio: ["pipe", "pipe", "pipe"],
      shell: false,
      windowsHide: true,
      ...(this.#env !== undefined ? { env: { ...this.#env } } : {}),
    });

    this.#child = child;

    child.once("spawn", () => {
      this.#spawned = true;
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      // Only treat as exited if the process never spawned; post-spawn errors
      // (such as failed kill EPERM) are never proof of direct-child exit.
      if (!this.#spawned && !this.#exited && child.pid === undefined) {
        this.#exited = true;
        this.#failAll(
          new AcpProtocolError(
            "acp_spawn_failed",
            `Failed to start ACP subprocess: ${redactSecrets(err.code ?? err.message)}`,
          ),
        );
        this.#notifyExitWaiters();
        return;
      }
      this.#failAll(
        new AcpProtocolError(
          "acp_process_error",
          `ACP subprocess error: ${redactSecrets(err.code ?? err.message)}`,
        ),
      );
    });

    child.once("exit", (code, signal) => {
      this.#exited = true;
      this.#exitCode = code;
      this.#exitSignal = signal;
      this.#clearActivePromptState();
      this.#failAll(
        new AcpProtocolError(
          "acp_process_exited",
          `ACP subprocess exited unexpectedly (code=${String(code)}, signal=${String(signal)}).`,
        ),
      );
      this.#notifyExitWaiters();
    });

    child.stdin?.on("error", () => {
      // Broken pipe errors during shutdown or unexpected exit are handled by process exit/pending rejection.
    });

    child.stdout?.on("data", (chunk: Buffer) => {
      this.#handleStdoutChunk(chunk);
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      this.#handleStderrChunk(chunk);
    });
  }

  async initialize(options?: AcpRequestOptions): Promise<AcpInitializeResult> {
    const result = await this.#sendRequest(
      "initialize",
      {
        protocolVersion: ACP_PROTOCOL_VERSION,
        clientCapabilities: {
          fs: {
            readTextFile: false,
            writeTextFile: false,
          },
          terminal: false,
        },
        clientInfo: {
          name: this.#clientName,
          title: "Universal Agent Orchestrator",
          version: this.#clientVersion,
        },
      },
      options?.timeoutMs,
      options?.signal,
    );
    if (this.#fatalError !== undefined) {
      throw this.#fatalError;
    }
    return validateInitializeResult(result);
  }

  async createSession(
    cwd: string,
    options?: AcpRequestOptions,
  ): Promise<AcpNewSessionResult> {
    const result = await this.#sendRequest(
      "session/new",
      {
        cwd,
        mcpServers: [],
      },
      options?.timeoutMs,
      options?.signal,
    );
    if (this.#fatalError !== undefined) {
      throw this.#fatalError;
    }
    const validated = validateNewSessionResult(result);
    this.#activeSessionId = validated.sessionId;
    return validated;
  }

  async prompt(
    sessionId: string,
    promptText: string,
    options: {
      readonly maxOutputLength: number;
      readonly timeoutMs?: number;
      readonly signal?: AbortSignal;
    },
  ): Promise<AcpPromptExecutionResult> {
    if (options.signal?.aborted === true) {
      return Object.freeze({
        stopReason: "cancelled",
        output: "",
        outputTruncated: false,
        cancelled: true,
      });
    }

    this.#activeSessionId = sessionId;
    this.#activeTurnCancelled = false;
    const chunks: string[] = [];
    let collectedLength = 0;
    let outputTruncated = false;

    this.#onSessionTextChunk = (text: string) => {
      if (text.length === 0 || outputTruncated) {
        return;
      }
      const remaining = options.maxOutputLength - collectedLength;
      if (remaining <= 0) {
        outputTruncated = true;
        return;
      }
      if (text.length > remaining) {
        chunks.push(text.slice(0, remaining));
        collectedLength += remaining;
        outputTruncated = true;
        return;
      }
      chunks.push(text);
      collectedLength += text.length;
    };

    let cancelSent = false;
    const sendCancelOnce = (): void => {
      this.#activeTurnCancelled = true;
      if (cancelSent || this.#exited) {
        return;
      }
      cancelSent = true;
      this.sendCancelNotification(sessionId);
    };

    const signal = options.signal;
    const onAbort = (): void => {
      sendCancelOnce();
    };
    if (signal !== undefined) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const promptPromise = this.#sendRequest(
        "session/prompt",
        {
          sessionId,
          prompt: [{ type: "text", text: promptText }],
        },
        options.timeoutMs,
        signal,
        true,
      );

      const rawResult = await promptPromise;
      if (this.#fatalError !== undefined) {
        throw this.#fatalError;
      }
      const validated = validatePromptResult(rawResult);
      const cancelled =
        validated.stopReason === "cancelled" || signal?.aborted === true;

      return Object.freeze({
        stopReason: validated.stopReason,
        output: chunks.join(""),
        outputTruncated,
        cancelled,
      });
    } finally {
      this.#clearActivePromptState();
      if (signal !== undefined) {
        signal.removeEventListener("abort", onAbort);
      }
    }
  }

  /** Sends a best-effort `session/cancel` notification. Does not confirm process exit. */
  sendCancelNotification(sessionId: string): void {
    this.#activeTurnCancelled = true;
    const stdin = this.#child?.stdin;
    if (this.#exited || stdin === undefined || stdin === null || stdin.destroyed) {
      return;
    }
    try {
      const frame = serializeJsonRpcLine(
        {
          jsonrpc: JSONRPC_VERSION,
          method: "session/cancel",
          params: { sessionId },
        },
        this.#maxMessageBytes,
      );
      this.#writeFrame(frame);
    } catch {
      // Best-effort cancellation notification; direct-child settlement is enforced in close().
    }
  }

  /**
   * Closes stdin and waits for confirmed direct-child exit, escalating to termination signals if needed.
   * Never reports `settled: true` unless the child process exit event was actually observed (or spawn failed).
   */
  close(
    graceMs = DEFAULT_SHUTDOWN_GRACE_MS,
    killGraceMs = DEFAULT_KILL_GRACE_MS,
  ): Promise<AcpProcessSettlement> {
    if (this.#closingPromise !== undefined) {
      return this.#closingPromise;
    }
    this.#closingPromise = this.#performClose(graceMs, killGraceMs);
    return this.#closingPromise;
  }

  /**
   * Resolves only when direct-child termination is actually confirmed via `exit`
   * (or spawn never succeeded). Used to keep execution capacity reserved while unsettled.
   */
  waitForSettlement(): Promise<AcpProcessSettlement> {
    if (this.#child === undefined || this.#exited) {
      return Promise.resolve(this.#currentSettlement(true));
    }
    return new Promise<AcpProcessSettlement>((resolve) => {
      this.#exitWaiters.push(() => {
        resolve(this.#currentSettlement(true));
      });
    });
  }

  #currentSettlement(settled: boolean): AcpProcessSettlement {
    return Object.freeze({
      settled,
      exitCode: this.#exitCode,
      signal: this.#exitSignal,
      forcedKill: this.#forcedKill,
    });
  }

  #clearActivePromptState(): void {
    this.#activePromptRequestId = undefined;
    this.#onSessionTextChunk = undefined;
  }

  async #performClose(
    graceMs: number,
    killGraceMs: number,
  ): Promise<AcpProcessSettlement> {
    const child = this.#child;
    if (child === undefined || this.#exited) {
      return this.#currentSettlement(true);
    }

    try {
      if (child.stdin !== null && !child.stdin.destroyed) {
        child.stdin.end();
      }
    } catch {
      // Ignore stdin close errors during shutdown.
    }

    if (await this.#waitForExit(graceMs)) {
      return this.#currentSettlement(true);
    }

    try {
      if (child.kill("SIGTERM")) {
        this.#forcedKill = true;
      }
    } catch {
      // Failed kill is never treated as proof of exit.
    }

    if (await this.#waitForExit(killGraceMs)) {
      return this.#currentSettlement(true);
    }

    try {
      if (child.kill("SIGKILL")) {
        this.#forcedKill = true;
      }
    } catch {
      // Failed kill is never treated as proof of exit.
    }

    const settled = await this.#waitForExit(FINAL_KILL_SETTLE_MS);
    return this.#currentSettlement(settled);
  }

  #waitForExit(timeoutMs: number): Promise<boolean> {
    if (this.#exited) {
      return Promise.resolve(true);
    }
    if (timeoutMs <= 0) {
      return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      let done = false;
      const onExit = (): void => {
        if (done) {
          return;
        }
        done = true;
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        if (done) {
          return;
        }
        done = true;
        this.#exitWaiters = this.#exitWaiters.filter((fn) => fn !== onExit);
        resolve(this.#exited);
      }, timeoutMs);
      this.#exitWaiters.push(onExit);
    });
  }

  #notifyExitWaiters(): void {
    const waiters = this.#exitWaiters;
    this.#exitWaiters = [];
    for (const waiter of waiters) {
      waiter();
    }
  }

  #sendRequest(
    method: string,
    params: Readonly<Record<string, unknown>>,
    timeoutMs?: number,
    signal?: AbortSignal,
    isPromptRequest = false,
  ): Promise<unknown> {
    if (this.#fatalError !== undefined) {
      return Promise.reject(this.#fatalError);
    }
    if (signal?.aborted === true) {
      return Promise.reject(
        new AcpProtocolError("acp_cancelled", `ACP request '${method}' was cancelled.`),
      );
    }
    const effectiveTimeoutMs = timeoutMs ?? this.#requestTimeoutMs;
    if (effectiveTimeoutMs <= 0) {
      return Promise.reject(
        new AcpProtocolError(
          "acp_request_timeout",
          `ACP request '${method}' timed out before dispatch.`,
        ),
      );
    }
    if (this.#child === undefined || this.#exited) {
      return Promise.reject(
        new AcpProtocolError(
          "acp_not_running",
          "ACP subprocess is not running.",
        ),
      );
    }
    if (this.#pending.size >= this.#maxPendingRequests) {
      return Promise.reject(
        new AcpProtocolError(
          "acp_too_many_pending_requests",
          `Pending ACP requests exceeded limit of ${this.#maxPendingRequests}.`,
        ),
      );
    }

    const id = this.#nextId++;
    let frame: Buffer;
    try {
      frame = serializeJsonRpcLine(
        {
          jsonrpc: JSONRPC_VERSION,
          id,
          method,
          params,
        },
        this.#maxMessageBytes,
      );
    } catch (err) {
      return Promise.reject(
        err instanceof Error ? err : new Error("Failed to serialize ACP request."),
      );
    }

    return new Promise<unknown>((resolve, reject) => {
      const cleanupAbort = (): void => {
        if (signal !== undefined) {
          signal.removeEventListener("abort", onAbort);
        }
      };

      const timer = setTimeout(() => {
        this.#pending.delete(id);
        if (this.#activePromptRequestId === id) {
          this.#clearActivePromptState();
        }
        cleanupAbort();
        reject(
          new AcpProtocolError(
            "acp_request_timeout",
            `ACP request '${method}' timed out after ${effectiveTimeoutMs} ms.`,
          ),
        );
      }, effectiveTimeoutMs);

      const onAbort = (): void => {
        const entry = this.#pending.get(id);
        if (entry === undefined) {
          return;
        }
        this.#pending.delete(id);
        if (this.#activePromptRequestId === id) {
          this.#clearActivePromptState();
        }
        clearTimeout(entry.timer);
        cleanupAbort();
        reject(
          new AcpProtocolError(
            "acp_cancelled",
            `ACP request '${method}' was cancelled.`,
          ),
        );
      };

      if (isPromptRequest) {
        this.#activePromptRequestId = id;
      }

      this.#pending.set(id, {
        resolve: (value: unknown) => {
          clearTimeout(timer);
          cleanupAbort();
          resolve(value);
        },
        reject: (reason: Error) => {
          clearTimeout(timer);
          cleanupAbort();
          reject(reason);
        },
        timer,
      });

      if (signal !== undefined) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }

      const stdin = this.#child?.stdin;
      if (stdin === undefined || stdin === null || stdin.destroyed) {
        this.#pending.delete(id);
        if (this.#activePromptRequestId === id) {
          this.#clearActivePromptState();
        }
        clearTimeout(timer);
        cleanupAbort();
        reject(
          new AcpProtocolError(
            "acp_stdin_closed",
            "ACP subprocess stdin is not writable.",
          ),
        );
        return;
      }

      if (!this.#writeFrame(frame)) {
        // #writeFrame already invoked #failProtocol which rejected pending requests.
        return;
      }
    });
  }

  #writeFrame(frame: Buffer): boolean {
    const stdin = this.#child?.stdin;
    if (this.#exited || stdin === undefined || stdin === null || stdin.destroyed) {
      return false;
    }
    if (stdin.writableLength + frame.byteLength > this.#maxOutgoingQueueBytes) {
      this.#failProtocol(
        new AcpProtocolError(
          "acp_backpressure_limit",
          `Outgoing ACP stdin buffer exceeded limit of ${this.#maxOutgoingQueueBytes} bytes.`,
        ),
      );
      return false;
    }
    try {
      stdin.write(frame);
      if (stdin.writableLength > this.#maxOutgoingQueueBytes) {
        this.#failProtocol(
          new AcpProtocolError(
            "acp_backpressure_limit",
            `Outgoing ACP stdin buffer exceeded limit of ${this.#maxOutgoingQueueBytes} bytes.`,
          ),
        );
        return false;
      }
      return true;
    } catch {
      this.#failProtocol(
        new AcpProtocolError(
          "acp_write_failed",
          "Failed to write ACP frame to subprocess stdin.",
        ),
      );
      return false;
    }
  }

  #writeMessage(message: Readonly<Record<string, unknown>>): void {
    const stdin = this.#child?.stdin;
    if (this.#exited || stdin === undefined || stdin === null || stdin.destroyed) {
      return;
    }
    try {
      const frame = serializeJsonRpcLine(message, this.#maxMessageBytes);
      this.#writeFrame(frame);
    } catch {
      // Ignore serialization errors for best-effort server replies during shutdown.
    }
  }

  #handleStdoutChunk(chunk: Buffer): void {
    if (this.#fatalError !== undefined) {
      return;
    }

    this.#stdoutBuffer =
      this.#stdoutBuffer.byteLength === 0
        ? chunk
        : Buffer.concat([this.#stdoutBuffer, chunk]);

    let newlineIndex = this.#stdoutBuffer.indexOf(0x0a);
    while (newlineIndex !== -1) {
      if (newlineIndex + 1 > this.#maxMessageBytes) {
        this.#failProtocol(
          new AcpProtocolError(
            "acp_message_too_large",
            `Incoming ACP message exceeded limit of ${this.#maxMessageBytes} bytes.`,
          ),
        );
        return;
      }

      const rawLine = this.#stdoutBuffer.subarray(0, newlineIndex);
      this.#stdoutBuffer = this.#stdoutBuffer.subarray(newlineIndex + 1);

      const lineWithoutCr =
        rawLine.byteLength > 0 && rawLine[rawLine.byteLength - 1] === 0x0d
          ? rawLine.subarray(0, rawLine.byteLength - 1)
          : rawLine;

      let lineText: string;
      try {
        lineText = UTF8_DECODER.decode(lineWithoutCr);
      } catch {
        this.#failProtocol(
          new AcpProtocolError(
            "acp_invalid_utf8",
            "Incoming ACP frame contains invalid UTF-8.",
          ),
        );
        return;
      }

      if (lineText.length === 0) {
        this.#failProtocol(
          new AcpProtocolError(
            "acp_malformed_message",
            "Received empty frame on ACP stdout.",
          ),
        );
        return;
      }

      let message: AcpParsedMessage;
      try {
        message = parseJsonRpcLine(lineText);
      } catch (err) {
        this.#failProtocol(
          err instanceof AcpProtocolError
            ? err
            : new AcpProtocolError(
                "acp_malformed_message",
                "Failed to parse incoming ACP JSON-RPC message.",
              ),
        );
        return;
      }

      this.#dispatchMessage(message);
      if (this.#fatalError !== undefined) {
        return;
      }
      newlineIndex = this.#stdoutBuffer.indexOf(0x0a);
    }

    if (this.#stdoutBuffer.byteLength > this.#maxMessageBytes) {
      this.#failProtocol(
        new AcpProtocolError(
          "acp_message_too_large",
          `Incomplete incoming ACP frame exceeded limit of ${this.#maxMessageBytes} bytes.`,
        ),
      );
    }
  }

  #handleStderrChunk(chunk: Buffer): void {
    // Discard stderr safely while bounding accounted bytes; stderr is never echoed into task output.
    if (this.#stderrBytes < this.#maxStderrBytes) {
      this.#stderrBytes = Math.min(
        this.#maxStderrBytes,
        this.#stderrBytes + chunk.byteLength,
      );
    }
  }

  #dispatchMessage(message: AcpParsedMessage): void {
    if (message.kind === "response") {
      const pending = this.#pending.get(message.id);
      if (pending === undefined) {
        this.#lateResponses++;
        return;
      }
      this.#pending.delete(message.id);
      // Stop output collection synchronously before processing subsequent frames in the same stdout chunk.
      if (this.#activePromptRequestId === message.id) {
        this.#clearActivePromptState();
      }
      if (message.error !== undefined) {
        pending.reject(
          new AcpProtocolError(
            "acp_rpc_error",
            `ACP RPC error ${message.error.code}: ${redactSecrets(message.error.message)}`,
          ),
        );
        return;
      }
      pending.resolve(message.result);
      return;
    }

    if (message.kind === "request") {
      if (message.method === "session/request_permission") {
        // Fail-closed: deny every permission request, validating active session/turn and option integrity.
        this.#deniedPermissionRequests++;
        const result = buildPermissionDenialResponse(message.params, {
          activeSessionId: this.#activeSessionId,
          turnActive: this.#activePromptRequestId !== undefined,
          turnCancelled: this.#activeTurnCancelled,
        });
        this.#writeMessage({
          jsonrpc: JSONRPC_VERSION,
          id: message.id,
          result,
        });
        return;
      }

      // Reject all unsupported server->client requests (e.g. fs/*, terminal/*).
      this.#rejectedUnsupportedRequests++;
      this.#writeMessage({
        jsonrpc: JSONRPC_VERSION,
        id: message.id,
        error: {
          code: JSONRPC_ERROR_METHOD_NOT_FOUND,
          message: `Unsupported client method: ${message.method}`,
        },
      });
      return;
    }

    // Notification: only collect output while a prompt turn is active.
    if (
      message.method === "session/update" &&
      this.#activeSessionId !== undefined &&
      this.#activePromptRequestId !== undefined
    ) {
      const extracted = extractSessionUpdateText(
        message.params,
        this.#activeSessionId,
      );
      if (extracted.matchedSession) {
        this.#sessionUpdates++;
        if (extracted.text !== undefined && this.#onSessionTextChunk !== undefined) {
          this.#onSessionTextChunk(extracted.text);
        }
      }
    }
  }

  #failProtocol(error: Error): void {
    this.#clearActivePromptState();
    this.#failAll(error);
    void this.close(0, DEFAULT_KILL_GRACE_MS);
  }

  #failAll(error: Error): void {
    if (this.#fatalError === undefined) {
      this.#fatalError = error;
    }
    this.#clearActivePromptState();
    const entries = [...this.#pending.values()];
    this.#pending.clear();
    for (const entry of entries) {
      entry.reject(error);
    }
  }
}
