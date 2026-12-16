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
  classifyErrorText,
  createUnknownQuotaReport,
  parseAntigravityUsageJson,
} from "../quota.js";
import { assertNoForbiddenCliArgs, truncateSafe } from "../security.js";

export interface AntigravityAdapterOptions {
  readonly binary?: string;
  readonly extraPrefixArgs?: readonly string[];
  readonly killGraceMs?: number;
}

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

  constructor(options: AntigravityAdapterOptions = {}) {
    this.#binary = options.binary ?? "agy";
    this.#extraPrefixArgs = options.extraPrefixArgs ?? [];
    this.#killGraceMs = options.killGraceMs ?? 2000;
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
      ...(request.signal ? { signal: request.signal } : {}),
    });

    const emptyTokens: ObservableTokenMetrics = {
      inputTokens: null,
      outputTokens: null,
      cachedTokens: null,
      reasoningTokens: null,
    };

    if (run.spawnError !== null) {
      return {
        provider: this.provider,
        ok: false,
        exitCode: null,
        timedOut: false,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: "execution_error",
        outputText: "",
        errorMessage: truncateSafe(`Failed to spawn Antigravity CLI: ${run.spawnError}`, 1000),
        sessionId: request.sessionId ?? null,
        tokens: emptyTokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
      };
    }

    if (run.cancelled) {
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: false,
        cancelled: true,
        durationMs: run.durationMs,
        failureCategory: "cancelled",
        outputText: "",
        errorMessage: "Antigravity CLI execution was cancelled.",
        sessionId: request.sessionId ?? null,
        tokens: emptyTokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
      };
    }

    if (run.timedOut) {
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: true,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: "timeout",
        outputText: "",
        errorMessage: `Antigravity CLI timed out after ${request.timeoutMs}ms.`,
        sessionId: request.sessionId ?? null,
        tokens: emptyTokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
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

    if (run.exitCode !== 0) {
      const parsedErr =
        readStr(parsed, ["error", "message", "detail"]) ??
        readStr(asRecord(parsed?.["error"]), ["message", "code"]);
      const combined = [parsedErr ?? "", run.stderr, trimmedStdout].filter(Boolean).join("\n");
      const category = classifyErrorText(combined);
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: false,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: category,
        outputText: "",
        errorMessage: truncateSafe(
          parsedErr ?? (run.stderr.trim() || `Antigravity CLI exited with code ${String(run.exitCode)}`),
          1000,
        ),
        sessionId:
          readStr(parsed, ["conversationId", "conversation_id", "sessionId", "session_id"]) ??
          request.sessionId ??
          null,
        tokens: parsed ? extractTokens(parsed) : emptyTokens,
        contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
        rawCommand: [this.#binary, ...args],
      };
    }

    if (!parsed) {
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: false,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage: "Antigravity CLI returned non-JSON or empty output in --output-format json mode.",
        sessionId: request.sessionId ?? null,
        tokens: emptyTokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
      };
    }

    const errorField =
      readStr(parsed, ["error"]) ?? readStr(asRecord(parsed["error"]), ["message", "code"]);
    if (parsed["is_error"] === true || errorField !== null) {
      const category: FailureCategory = classifyErrorText(errorField ?? run.stderr);
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: false,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: category,
        outputText: "",
        errorMessage: truncateSafe(errorField ?? "Antigravity CLI reported an error payload.", 1000),
        sessionId:
          readStr(parsed, ["conversationId", "conversation_id", "sessionId", "session_id"]) ??
          request.sessionId ??
          null,
        tokens: extractTokens(parsed),
        contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
        rawCommand: [this.#binary, ...args],
      };
    }

    const outputText =
      readStr(parsed, ["response", "result", "output", "text", "content", "message"]) ?? "";
    const sessionId =
      readStr(parsed, ["conversationId", "conversation_id", "sessionId", "session_id"]) ??
      request.sessionId ??
      null;

    return {
      provider: this.provider,
      ok: true,
      exitCode: run.exitCode,
      timedOut: false,
      cancelled: false,
      durationMs: run.durationMs,
      failureCategory: "none",
      outputText: truncateSafe(outputText, 16_384),
      errorMessage: null,
      sessionId,
      tokens: extractTokens(parsed),
      contextWindowTokens: readNum(parsed, ["contextWindowTokens", "context_window_tokens"]),
      rawCommand: [this.#binary, ...args],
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

    if (run.exitCode !== 0) {
      const combined = `${run.stderr}\n${run.stdout}`;
      const category = classifyErrorText(combined);
      if (category === "quota_exhausted") {
        return {
          provider: this.provider,
          status: "exhausted",
          remainingPercent: 0,
          contextWindowTokens: null,
          usedTokens: null,
          paidCreditsUsed: false,
          failureCategory: "quota_exhausted",
          source: "runtime_error",
          detail: truncateSafe(combined.trim() || "Quota exhausted reported by `agy usage --json`.", 500),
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
  ): Promise<CompactionResult> {
    const args = [...this.#extraPrefixArgs, "conversations", "compact", "--yes", sessionId];
    assertNoForbiddenCliArgs(args);

    const run = await runProcess({
      command: this.#binary,
      args,
      cwd,
      timeoutMs,
      killGraceMs: this.#killGraceMs,
    });

    if (run.spawnError !== null || run.exitCode !== 0 || run.timedOut) {
      return {
        supported: true,
        compacted: false,
        detail: truncateSafe(
          run.spawnError ?? (run.stderr.trim() || `Compact exited with code ${String(run.exitCode)}`),
          400,
        ),
      };
    }

    return {
      supported: true,
      compacted: true,
      detail: truncateSafe(run.stdout.trim() || `Compacted conversation ${sessionId}`, 400),
    };
  }
}
