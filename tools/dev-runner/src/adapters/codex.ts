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
import { classifyErrorText, createUnknownQuotaReport } from "../quota.js";
import { assertNoForbiddenCliArgs, truncateSafe } from "../security.js";

export interface CodexAdapterOptions {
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

interface ParsedCodexStream {
  readonly validEvents: number;
  readonly invalidLines: number;
  readonly sessionId: string | null;
  readonly lastAgentMessage: string;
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
  let sessionId: string | null = null;
  let lastAgentMessage = "";
  let errorText: string | null = null;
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
    if (!parsed) {
      invalidLines += 1;
      continue;
    }
    validEvents += 1;

    const eventType = readStr(parsed, ["type"]) ?? "";
    const threadId = readStr(parsed, ["thread_id", "session_id", "conversation_id"]);
    if (threadId !== null) {
      sessionId = threadId;
    }

    if (eventType === "error" || eventType === "turn.failed") {
      const errObj = asRecord(parsed["error"]);
      errorText =
        readStr(parsed, ["message"]) ??
        readStr(errObj, ["message", "code"]) ??
        "Codex reported an error event.";
    }

    const item = asRecord(parsed["item"]);
    if (item) {
      const itemType = readStr(item, ["type"]);
      const itemText = readStr(item, ["text", "content", "message"]);
      if (
        itemText !== null &&
        (itemType === "agent_message" || itemType === "message" || itemType === "assistant_message")
      ) {
        lastAgentMessage = itemText;
      }
    }

    const directMessage = readStr(parsed, ["message", "output", "response"]);
    if (directMessage !== null && eventType === "turn.completed" && lastAgentMessage === "") {
      lastAgentMessage = directMessage;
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
    sessionId,
    lastAgentMessage,
    errorText,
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

  constructor(options: CodexAdapterOptions = {}) {
    this.#binary = options.binary ?? "codex";
    this.#extraPrefixArgs = options.extraPrefixArgs ?? [];
    this.#killGraceMs = options.killGraceMs ?? 2000;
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
        errorMessage: truncateSafe(`Failed to spawn Codex CLI: ${run.spawnError}`, 1000),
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
        errorMessage: "Codex CLI execution was cancelled.",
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
        errorMessage: `Codex CLI timed out after ${request.timeoutMs}ms.`,
        sessionId: request.sessionId ?? null,
        tokens: emptyTokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
      };
    }

    const parsed = parseCodexJsonl(run.stdout);
    const sessionId = parsed.sessionId ?? request.sessionId ?? null;

    if (run.exitCode !== 0 || parsed.errorText !== null) {
      const combined = [parsed.errorText ?? "", run.stderr, run.stdout].filter(Boolean).join("\n");
      const category = classifyErrorText(combined);
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: false,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: category,
        outputText: truncateSafe(parsed.lastAgentMessage, 4096),
        errorMessage: truncateSafe(
          parsed.errorText ??
            (run.stderr.trim() || `Codex CLI exited with code ${String(run.exitCode)}`),
          1000,
        ),
        sessionId,
        tokens: parsed.tokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
      };
    }

    if (parsed.validEvents === 0) {
      return {
        provider: this.provider,
        ok: false,
        exitCode: run.exitCode,
        timedOut: false,
        cancelled: false,
        durationMs: run.durationMs,
        failureCategory: "malformed_output",
        outputText: "",
        errorMessage: "Codex CLI returned no valid JSONL events in --json mode.",
        sessionId,
        tokens: emptyTokens,
        contextWindowTokens: null,
        rawCommand: [this.#binary, ...args],
      };
    }

    return {
      provider: this.provider,
      ok: true,
      exitCode: run.exitCode,
      timedOut: false,
      cancelled: false,
      durationMs: run.durationMs,
      failureCategory: "none",
      outputText: truncateSafe(parsed.lastAgentMessage, 16_384),
      errorMessage: null,
      sessionId,
      tokens: parsed.tokens,
      contextWindowTokens: null,
      rawCommand: [this.#binary, ...args],
    };
  }

  async checkQuota(_cwd: string, _lowQuotaThresholdPercent: number): Promise<QuotaReport> {
    // Codex CLI 0.178.0 does not provide an official non-interactive quota query subcommand.
    return createUnknownQuotaReport(
      this.provider,
      "Codex CLI has no official non-interactive quota query command; quota is declared unknown until a runtime quota error occurs.",
      "none",
    );
  }

  async compactSession(
    _cwd: string,
    _sessionId: string,
    _timeoutMs: number,
  ): Promise<CompactionResult> {
    // Codex CLI 0.178.0 has no non-interactive compaction command; use fresh sessions with checkpoints.
    return {
      supported: false,
      compacted: false,
      detail: "Codex CLI does not support non-interactive compaction; start a fresh session from checkpoint.",
    };
  }
}
