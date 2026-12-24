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
} from "../contracts/index.js";
import {
  assertClock,
  assertNonEmptyString,
  assertValidIdentifier,
  readClock,
  simulatedProviders,
  systemClock,
} from "../core/runtime.js";

export interface BrowserSimulatedProviderOptions {
  readonly id?: ProviderId;
  readonly name?: string;
  readonly delayMs?: number;
  readonly clock?: () => IsoTimestamp;
}

export interface BrowserProviderInvocation {
  readonly sequence: number;
  readonly taskId: TaskId;
  readonly agentId: AgentId;
  readonly startedAt: IsoTimestamp;
  readonly finishedAt: IsoTimestamp;
  readonly outcome: "succeeded" | "failed" | "cancelled";
}

function classifyPromptDomain(description: string): string {
  const lower = description.toLowerCase();
  if (/(api|endpoint|schema|contract|backend|server|auth)/.test(lower)) {
    return "API & service specification";
  }
  if (/(ui|form|layout|css|panel|component|frontend|accessibility)/.test(lower)) {
    return "UI & interaction plan";
  }
  if (/(test|qa|bug|review|audit|verify|security|permission)/.test(lower)) {
    return "Verification & risk review";
  }
  if (/(refactor|clean|optimize|cache|reuse|context)/.test(lower)) {
    return "Architecture & reuse analysis";
  }
  return "Task execution breakdown";
}

function readMetadataString(
  metadata: Readonly<Record<string, unknown>> | undefined,
  key: string,
): string | undefined {
  if (!metadata) return undefined;
  const val = metadata[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function buildDeterministicOutput(task: Task, agent: Agent): string {
  const specialty = readMetadataString(agent.metadata, "specialty") ?? agent.role;
  const contextNote = readMetadataString(task.metadata, "contextSummary");
  const domain = classifyPromptDomain(task.description);
  const words = task.description.trim().split(/\s+/).filter(Boolean).length;

  const lines = [
    `[Simulated · Deterministic browser provider — not real LLM inference]`,
    `Agent: ${agent.name} (${specialty})`,
    `Focus: ${domain} · Priority: ${task.priority}`,
    `Input summary: "${task.description.trim()}" (${words} word${words === 1 ? "" : "s"})`,
  ];

  if (contextNote) {
    lines.push(`Referenced shared context: ${contextNote}`);
  }

  lines.push(
    `Deterministic result: Produced a structured ${domain.toLowerCase()} artifact for "${task.description.trim().slice(0, 80)}".`,
  );
  return lines.join("\n");
}

function waitWithAbort(
  delayMs: number,
  signal: AbortSignal | undefined,
): Promise<boolean> {
  if (signal?.aborted) {
    return Promise.resolve(true);
  }
  if (delayMs <= 0) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(false);
    }, delayMs);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Deterministic browser-compatible simulated provider.
 * Registered in `simulatedProviders` so TaskEngine telemetry marks executions as simulated
 * and keeps unknown token usage, cost, and quota values honestly unknown.
 */
export class BrowserSimulatedProvider implements Provider {
  readonly id: ProviderId;
  readonly name: string;
  readonly #delayMs: number;
  readonly #clock: () => IsoTimestamp;
  readonly #invocations: BrowserProviderInvocation[] = [];

  constructor(options: BrowserSimulatedProviderOptions = {}) {
    const id = options.id ?? "browser-sim";
    const name = options.name ?? "Deterministic Browser Provider (Simulated)";
    assertValidIdentifier(id, "BrowserSimulatedProvider id");
    assertNonEmptyString(name, "BrowserSimulatedProvider name");

    const delayMs = options.delayMs ?? 380;
    if (typeof delayMs !== "number" || !Number.isFinite(delayMs) || delayMs < 0) {
      throw new TypeError("BrowserSimulatedProvider delayMs must be a non-negative finite number.");
    }
    const clock = options.clock ?? systemClock;
    assertClock(clock, "BrowserSimulatedProvider clock");

    this.id = id;
    this.name = name;
    this.#delayMs = delayMs;
    this.#clock = clock;
    simulatedProviders.add(this);
  }

  getInvocations(): readonly BrowserProviderInvocation[] {
    return Object.freeze([...this.#invocations]);
  }

  async execute(
    task: Task,
    agent: Agent,
    options?: ProviderExecuteOptions,
  ): Promise<TaskResult> {
    const startedAt = readClock(this.#clock, "BrowserSimulatedProvider clock");
    const sequence = this.#invocations.length + 1;
    const aborted = await waitWithAbort(this.#delayMs, options?.signal);
    const finishedAt = readClock(this.#clock, "BrowserSimulatedProvider clock");

    if (aborted || options?.signal?.aborted) {
      this.#invocations.push(
        Object.freeze({
          sequence,
          taskId: task.id,
          agentId: agent.id,
          startedAt,
          finishedAt,
          outcome: "cancelled",
        }),
      );
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "cancelled",
        output: null,
        error: Object.freeze({
          code: "task_cancelled",
          message: "Simulated execution cancelled via AbortSignal.",
          retryable: false,
        }),
        startedAt,
        finishedAt,
      });
    }

    const forceFail =
      task.description.includes("[simulate:fail]") ||
      task.metadata?.["simulateOutcome"] === "fail";

    if (forceFail) {
      this.#invocations.push(
        Object.freeze({
          sequence,
          taskId: task.id,
          agentId: agent.id,
          startedAt,
          finishedAt,
          outcome: "failed",
        }),
      );
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "failed",
        output: null,
        error: Object.freeze({
          code: "simulated_task_failure",
          message: `Simulated failure triggered for "${task.description.trim().slice(0, 80)}".`,
          retryable: true,
        }),
        startedAt,
        finishedAt,
      });
    }

    this.#invocations.push(
      Object.freeze({
        sequence,
        taskId: task.id,
        agentId: agent.id,
        startedAt,
        finishedAt,
        outcome: "succeeded",
      }),
    );

    return Object.freeze({
      taskId: task.id,
      agentId: agent.id,
      status: "succeeded",
      output: buildDeterministicOutput(task, agent),
      error: null,
      startedAt,
      finishedAt,
    });
  }
}
