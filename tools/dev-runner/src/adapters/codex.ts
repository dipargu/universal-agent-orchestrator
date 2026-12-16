// Codex CLI adapter using verified headless flags (`codex exec --json -C ... -s ...`).

import type {
  ObservableTokenMetrics,
  QuotaReport,
} from "../types.js";
import type {
  AdapterExecuteRequest,
  AdapterExecuteResult,
  CliAdapter,
  CompactionResult,
} from "./types.js";
import { runProcess } from "../process-runner.js";
import { classifyStructuredError, createUnknownQuotaReport } from "../quota.js";
import { assertNoForbiddenCliArgs, truncateSafe } from "../security.js";

export interface CodexAdapterOptions {
  readonly binary?: string;
  readonly extraPrefixArgs?: readonly string[];
  readonly killGraceMs?: number;
  readonly maxOutputBytes?: number;
  readonly verifyTermination?: (pid: number) => Promise<boolean>;
}

const EMPTY_TOKENS: ObservableTokenMetrics = {
  inputTokens: null,
  outputTokens: null,
  cachedTokens: null,
  reasoningTokens: null,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function readNum(obj: Record<string, unknown> | null, keys: readonly string[]): number | null {
  if (!obj) {
    return null;
  }
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "number" && Number.isSafeInteger(val) && val >= 0) {
      return val;
    }
  }
  return null;
}

function readStr(obj: Record<string, unknown> | null, keys: readonly string[]): string | null {
  if (!obj) {
    return null;
  }
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim() !== "") {
      return val;
    }
  }
  return null;
}

interface ParsedCodexStream {
  readonly validEvents: number;
  readonly invalidLines: number;
  readonly turnCompleted: boolean;
  readonly sessionId: string | null;
  readonly finalTurnText: string;
  readonly errorCode: string | null;
  readonly errorType: string | null;
  readonly errorText: string | null;
  readonly tokens: ObservableTokenMetrics;
}

function parseCodexJsonl(stdout: string): ParsedCodexStream {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

  let validEvents = 0;
  let invalidLines = 0;
  let turnCompleted = false;
  let sessionId: string | null = null;
  const messages: string[] = [];
  const errors: string[] = [];
  let errorCode: string | null = null;
  let errorType: string | null = null;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let cachedTokens: number | null = null;
  let reasoningTokens: number | null = null;

  for (const line of lines) {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = asRecord(JSON.parse(line));
    } catch {
      invalidLines += 1;
      continue;
    }
    if (!parsed || Object.keys(parsed).length === 0) {
      invalidLines += 1;
      continue;
    }
    const eventType = readStr(parsed, ["type"]);
    if (eventType === null) {
      invalidLines += 1;
      continue;
    }
    validEvents += 1;
    if (eventType === "turn.started" || turnCompleted) messages.length = 0;
    turnCompleted = eventType === "turn.completed";
    if (turnCompleted && (parsed["error"] != null ||
        ["status", "state"].some((key) => Object.hasOwn(parsed, key) && parsed[key] !== "completed"))) {
      invalidLines++;
    }

    const threadId = readStr(parsed, ["thread_id", "session_id", "conversation_id"]);
    if (threadId !== null) {
      sessionId = threadId;
    }

    if (eventType === "error" || eventType === "turn.failed") {
      const errObj = asRecord(parsed["error"]);
      errorCode = readStr(errObj, ["code"]) ?? readStr(parsed, ["code"]);
      errorType = readStr(errObj, ["type"]);
      errors.push(...[errorCode, errorType, readStr(parsed, ["message"]),
        readStr(errObj, ["message"]), "Codex error event"].filter((v): v is string => !!v));
    }

    const item = asRecord(parsed["item"]);
    if (item) {
      const itemType = readStr(item, ["type"]);
      const itemText = readStr(item, ["text", "content", "message"]);
      if (
        itemText !== null &&
        (itemType === "agent_message" || itemType === "message" || itemType === "assistant_message")
      ) {
        if (eventType === "item.completed") messages.push(itemText);
        else invalidLines++;
      }
    }

    if (turnCompleted) {
      for (const key of ["message", "output", "response"]) {
        const text = readStr(parsed, [key]);
        if (text) messages.push(text);
        else if (parsed[key] != null) invalidLines++;
      }
    }

    const usage = asRecord(parsed["usage"]);
    if (usage) {
      inputTokens = readNum(usage, ["input_tokens", "inputTokens"]) ?? inputTokens;
      outputTokens = readNum(usage, ["output_tokens", "outputTokens"]) ?? outputTokens;
      cachedTokens =
        readNum(usage, ["cached_input_tokens", "cached_tokens", "cachedTokens"]) ?? cachedTokens;
      reasoningTokens =
        readNum(usage, ["reasoning_tokens", "reasoningTokens", "reasoning_output_tokens"]) ??
        reasoningTokens;
    }
  }

  return {
    validEvents,
    invalidLines,
    turnCompleted,
    sessionId,
    finalTurnText: messages.join("\n"),
    errorCode,
    errorType,
    errorText: errors.length ? errors.join("\n") : null,
    tokens: {
      inputTokens,
      outputTokens,
      cachedTokens,
      reasoningTokens,
    },
  };
}

export class CodexCliAdapter implements CliAdapter {
  readonly provider = "codex" as const;
  readonly supportsCompaction = false;
  readonly supportsQuotaQuery = false;

  readonly #binary: string;
  readonly #extraPrefixArgs: readonly string[];
  readonly #killGraceMs: number;
  readonly #maxOutputBytes?: number;
  readonly #verifyTermination?: (pid: number) => Promise<boolean>;

  constructor(options: CodexAdapterOptions = {}) {
    this.#binary = options.binary ?? "codex";
    this.#extraPrefixArgs = options.extraPrefixArgs ?? [];
    this.#killGraceMs = options.killGraceMs ?? 2000;
    if (options.maxOutputBytes !== undefined) {
      this.#maxOutputBytes = options.maxOutputBytes;
    }
    if (options.verifyTermination !== undefined) {
      this.#verifyTermination = options.verifyTermination;
    }
  }

  async execute(request: AdapterExecuteRequest): Promise<AdapterExecuteResult> {
    const sandbox = request.accessMode === "read-only" ? "read-only" : "workspace-write";
    const reasoningOverride = `model_reasoning_effort="${request.reasoningEffort}"`;

    let args: string[];
    if (request.sessionId) {
      // `codex exec resume` does not accept `-C` or `-s`; cwd is passed via spawn options.
      args = [
        ...this.#extraPrefixArgs,
        "exec",
        "resume",
        "--json",
        "-m",
        request.model,
        "-c",
        reasoningOverride,
        request.sessionId,
        "-",
      ];
    } else {
      args = [
        ...this.#extraPrefixArgs,
        "exec",
        "--json",
        "-C",
        request.cwd,
        "-s",
        sandbox,
        "-m",
        request.model,
        "-c",
        reasoningOverride,
        "-",
      ];
    }

    assertNoForbiddenCliArgs(args);

    const run = await runProcess({
      command: this.#binary,
      args,
      cwd: request.cwd,
      stdin: request.prompt,
      timeoutMs: request.timeoutMs,
      killGraceMs: this.#killGraceMs,
      ...(this.#maxOutputBytes !== undefined ? { maxOutputBytes: this.#maxOutputBytes } : {}),
      ...(this.#verifyTermination ? { verifyTermination: this.#verifyTermination } : {}),
      ...(request.signal ? { signal: request.signal } : {}),
    });

    const baseResult = {
      provider: this.provider,
      exitCode: run.exitCode,
      timedOut: run.timedOut,
      cancelled: run.cancelled,
      terminationConfirmed: run.terminationConfirmed,
      stdoutTruncated: run.stdoutTruncated,
      durationMs: run.durationMs,
      rawCommand: [this.#binary, ...args] as readonly string[],
    };

    if (run.spawnError !== null) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "execution_error",
        outputText: "",
        errorMessage: truncateSafe(`Failed to spawn Codex CLI: ${run.spawnError}`, 1000),
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    if (run.cancelled) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "cancelled",
        outputText: "",
        errorMessage: "Codex CLI execution was cancelled.",
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    if (run.timedOut) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "timeout",
        outputText: "",
        errorMessage: `Codex CLI timed out after ${request.timeoutMs}ms.`,
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    if (run.stdoutTruncated || run.stderrTruncated || !run.terminationConfirmed) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          "Codex CLI JSONL stdout was truncated; terminal turn.completed event cannot be verified.",
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    const parsed = parseCodexJsonl(run.stdout);
    const sessionId = parsed.sessionId ?? request.sessionId ?? null;

    const stderrCategory = classifyStructuredError({ stderr: run.stderr });
    if (run.exitCode !== 0 || parsed.errorText !== null ||
        stderrCategory === "security_denial" || stderrCategory === "auth_failure") {
      // Classify strictly from structured error events and stderr, never from agent prose.
      const category = classifyStructuredError({
        errorCode: parsed.errorCode,
        errorType: parsed.errorType,
        errorMessage: parsed.errorText,
        stderr: run.stderr,
      });
      return {
        ...baseResult,
        ok: false,
        failureCategory: category === "quota_exhausted" && (parsed.invalidLines || parsed.turnCompleted)
          ? "malformed_output" : category,
        outputText: truncateSafe(parsed.finalTurnText, 4096),
        errorMessage: truncateSafe(
          parsed.errorText ??
            (run.stderr.trim() || `Codex CLI exited with code ${String(run.exitCode)}`),
          1000,
        ),
        sessionId,
        tokens: parsed.tokens,
        contextWindowTokens: null,
      };
    }

    if (parsed.validEvents === 0 || parsed.invalidLines > 0) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          parsed.validEvents === 0
            ? "Codex CLI returned no valid JSONL events in --json mode."
            : `Codex CLI returned ${parsed.invalidLines} malformed JSONL line(s) in --json mode.`,
        sessionId,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    if (!parsed.turnCompleted) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          "Codex CLI exited 0 without emitting a terminal turn.completed event.",
        sessionId,
        tokens: parsed.tokens,
        contextWindowTokens: null,
      };
    }

    if (parsed.finalTurnText.trim() === "") {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          "Codex CLI completed without an agent message payload.",
        sessionId,
        tokens: parsed.tokens,
        contextWindowTokens: null,
      };
    }

    return {
      ...baseResult,
      ok: true,
      failureCategory: "none",
      outputText: parsed.finalTurnText,
      errorMessage: null,
      sessionId,
      tokens: parsed.tokens,
      contextWindowTokens: null,
    };
  }

  async checkQuota(_cwd: string, _lowQuotaThresholdPercent: number): Promise<QuotaReport> {
    // Codex CLI 0.178.0 does not provide an official non-interactive quota query subcommand.
    return createUnknownQuotaReport(
      this.provider,
      "Quota is unknown because no non-interactive Codex usage query is configured.",
      "none",
    );
  }

  async compactSession(
    _cwd: string,
    _sessionId: string,
    _timeoutMs: number,
    _signal?: AbortSignal,
  ): Promise<CompactionResult> {
    // Codex CLI 0.178.0 has no non-interactive compaction command; use fresh sessions with checkpoints.
    return {
      supported: false,
      terminationConfirmed: true,
      compacted: false,
      detail: "Codex CLI does not support non-interactive compaction; start a fresh session from checkpoint.",
    };
  }
}
