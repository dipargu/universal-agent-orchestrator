// Antigravity CLI adapter using verified headless flags (`agy -p --output-format json --sandbox`).

import type {
  FailureCategory,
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
import {
  classifyStructuredError,
  createUnknownQuotaReport,
  parseAntigravityUsageJson,
} from "../quota.js";
import { assertNoForbiddenCliArgs, truncateSafe } from "../security.js";

export interface AntigravityAdapterOptions {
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

const INCOMPLETE_STATUSES = new Set([
  "error",
  "failed",
  "incomplete",
  "cancelled",
  "canceled",
  "aborted",
  "timeout",
  "running",
  "pending",
]);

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
    if (typeof val === "number" && Number.isFinite(val)) {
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

function extractTokens(root: Record<string, unknown>): ObservableTokenMetrics {
  const usage = asRecord(root["usage"]) ?? asRecord(root["tokenUsage"]) ?? root;
  return {
    inputTokens: readNum(usage, ["input_tokens", "inputTokens", "prompt_tokens", "promptTokens"]),
    outputTokens: readNum(usage, [
      "output_tokens",
      "outputTokens",
      "completion_tokens",
      "completionTokens",
    ]),
    cachedTokens: readNum(usage, [
      "cached_input_tokens",
      "cached_tokens",
      "cachedTokens",
      "cache_read_input_tokens",
    ]),
    reasoningTokens: readNum(usage, [
      "reasoning_tokens",
      "reasoningTokens",
      "thinking_tokens",
      "thinkingTokens",
    ]),
  };
}

export class AntigravityCliAdapter implements CliAdapter {
  readonly provider = "antigravity" as const;
  readonly supportsCompaction = true;
  readonly supportsQuotaQuery = true;

  readonly #binary: string;
  readonly #extraPrefixArgs: readonly string[];
  readonly #killGraceMs: number;
  readonly #maxOutputBytes?: number;
  readonly #verifyTermination?: (pid: number) => Promise<boolean>;

  constructor(options: AntigravityAdapterOptions = {}) {
    this.#binary = options.binary ?? "agy";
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
    const mode = request.accessMode === "read-only" ? "plan" : "accept-edits";
    const timeoutSeconds = Math.max(1, Math.ceil(request.timeoutMs / 1000));

    const args: string[] = [
      ...this.#extraPrefixArgs,
      "-p",
      request.prompt,
      "--output-format",
      "json",
      "--sandbox",
      "--disable-slash-commands",
      "--mode",
      mode,
      "--model",
      request.model,
      "--effort",
      request.reasoningEffort,
      "--print-timeout",
      `${timeoutSeconds}s`,
    ];

    if (request.sessionId) {
      args.push("--conversation", request.sessionId);
    }

    assertNoForbiddenCliArgs(args);

    const run = await runProcess({
      command: this.#binary,
      args,
      cwd: request.cwd,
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
        errorMessage: truncateSafe(`Failed to spawn Antigravity CLI: ${run.spawnError}`, 1000),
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
        errorMessage: "Antigravity CLI execution was cancelled.",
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
        errorMessage: `Antigravity CLI timed out after ${request.timeoutMs}ms.`,
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    if (run.stdoutTruncated) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          "Antigravity CLI stdout was truncated; terminal response state cannot be verified.",
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    const trimmedStdout = run.stdout.trim();
    let parsed: Record<string, unknown> | null = null;
    if (trimmedStdout !== "") {
      try {
        parsed = asRecord(JSON.parse(trimmedStdout));
      } catch {
        parsed = null;
      }
    }

    const errorObj = asRecord(parsed?.["error"]);
    const errorCode =
      readStr(errorObj, ["code", "type"]) ?? readStr(parsed, ["error_code", "errorCode"]);
    const errorMessage =
      readStr(parsed, ["error"]) ??
      readStr(errorObj, ["message", "detail"]) ??
      readStr(parsed, ["detail"]);
    const sessionId =
      readStr(parsed, ["conversationId", "conversation_id", "sessionId", "session_id"]) ??
      request.sessionId ??
      null;

    if (run.exitCode !== 0) {
      const category = classifyStructuredError({
        errorCode,
        errorType: readStr(errorObj, ["type"]),
        errorMessage: errorMessage ?? readStr(parsed, ["message"]),
        stderr: run.stderr,
      });
      return {
        ...baseResult,
        ok: false,
        failureCategory: category,
        outputText: "",
        errorMessage: truncateSafe(
          errorMessage ?? (run.stderr.trim() || `Antigravity CLI exited with code ${String(run.exitCode)}`),
          1000,
        ),
        sessionId,
        tokens: parsed ? extractTokens(parsed) : EMPTY_TOKENS,
        contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
      };
    }

    if (!parsed || Object.keys(parsed).length === 0) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          "Antigravity CLI returned empty or non-JSON object output in --output-format json mode.",
        sessionId: request.sessionId ?? null,
        tokens: EMPTY_TOKENS,
        contextWindowTokens: null,
      };
    }

    if (parsed["is_error"] === true || errorMessage !== null || errorObj !== null) {
      const category: FailureCategory = classifyStructuredError({
        errorCode,
        errorType: readStr(errorObj, ["type"]),
        errorMessage: errorMessage ?? "Antigravity CLI reported an error payload.",
        stderr: run.stderr,
      });
      return {
        ...baseResult,
        ok: false,
        failureCategory: category,
        outputText: "",
        errorMessage: truncateSafe(errorMessage ?? "Antigravity CLI reported an error payload.", 1000),
        sessionId,
        tokens: extractTokens(parsed),
        contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
      };
    }

    const statusField = readStr(parsed, ["status", "state"])?.toLowerCase();
    if (statusField !== undefined && INCOMPLETE_STATUSES.has(statusField)) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage: `Antigravity CLI returned non-terminal or failed status "${statusField}".`,
        sessionId,
        tokens: extractTokens(parsed),
        contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
      };
    }

    const outputText = readStr(parsed, ["response", "result", "output", "text", "content", "message"]);
    if (outputText === null) {
      return {
        ...baseResult,
        ok: false,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage:
          "Antigravity CLI JSON response is missing a recognizable non-empty completion payload.",
        sessionId,
        tokens: extractTokens(parsed),
        contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
      };
    }

    return {
      ...baseResult,
      ok: true,
      failureCategory: "none",
      outputText: truncateSafe(outputText, 16_384),
      errorMessage: null,
      sessionId,
      tokens: extractTokens(parsed),
      contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
    };
  }

  async checkQuota(cwd: string, lowQuotaThresholdPercent: number): Promise<QuotaReport> {
    const args = [...this.#extraPrefixArgs, "usage", "--json"];
    assertNoForbiddenCliArgs(args);

    const run = await runProcess({
      command: this.#binary,
      args,
      cwd,
      timeoutMs: 15_000,
      killGraceMs: this.#killGraceMs,
    });

    if (run.spawnError !== null) {
      return createUnknownQuotaReport(
        this.provider,
        `Could not run \`agy usage --json\`: ${run.spawnError}`,
        "execution_error",
      );
    }

    if (run.stdoutTruncated) {
      return createUnknownQuotaReport(
        this.provider,
        "`agy usage --json` output was truncated.",
        "malformed_output",
      );
    }

    if (run.exitCode !== 0) {
      const category = classifyStructuredError({
        stderr: run.stderr,
        errorMessage: run.stdout.trim(),
      });
      if (category === "quota_exhausted") {
        return {
          provider: this.provider,
          status: "exhausted",
          remainingPercent: 0,
          contextWindowTokens: null,
          usedTokens: null,
          paidCreditsUsed: "unknown",
          failureCategory: "quota_exhausted",
          source: "runtime_error",
          detail: truncateSafe(
            run.stderr.trim() || "Quota exhausted reported by `agy usage --json`.",
            500,
          ),
          checkedAt: new Date().toISOString(),
        };
      }
      return createUnknownQuotaReport(
        this.provider,
        run.stderr.trim() || `agy usage --json exited with code ${String(run.exitCode)}`,
        category,
      );
    }

    return parseAntigravityUsageJson(run.stdout.trim(), lowQuotaThresholdPercent);
  }

  async compactSession(
    cwd: string,
    sessionId: string,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<CompactionResult> {
    const args = [...this.#extraPrefixArgs, "conversations", "compact", "--yes", sessionId];
    assertNoForbiddenCliArgs(args);

    const run = await runProcess({
      command: this.#binary,
      args,
      cwd,
      timeoutMs,
      killGraceMs: this.#killGraceMs,
      ...(signal ? { signal } : {}),
    });

    if (run.cancelled) {
      return {
        supported: true,
        compacted: false,
        cancelled: true,
        terminationConfirmed: run.terminationConfirmed,
        detail: "Session compaction was cancelled.",
      };
    }

    if (run.spawnError !== null || run.exitCode !== 0 || run.timedOut) {
      return {
        supported: true,
        compacted: false,
        terminationConfirmed: run.terminationConfirmed,
        detail: truncateSafe(
          run.spawnError ?? (run.stderr.trim() || `Compact exited with code ${String(run.exitCode)}`),
          400,
        ),
      };
    }

    return {
      supported: true,
      compacted: true,
      terminationConfirmed: run.terminationConfirmed,
      detail: truncateSafe(run.stdout.trim() || `Compacted conversation ${sessionId}`, 400),
    };
  }
}
