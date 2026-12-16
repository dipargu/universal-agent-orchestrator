import type {
  Agent,
  AgentId,
  IsoTimestamp,
  Provider,
  ProviderExecuteOptions,
  ProviderId,
  Task,
  TaskError,
  TaskId,
  TaskResult,
  TokenUsage,
} from "../contracts/index.js";

/** Respuesta simulada de éxito. */
export interface MockSuccessResponse {
  readonly kind: "success";
  /** Salida textual; por defecto `mock:<taskId>:<agentId>`. */
  readonly output?: string;
  /** Consumo opcional de tokens simulado. */
  readonly usage?: TokenUsage;
  /** Retraso artificial antes de responder, en milisegundos. */
  readonly delayMs?: number;
  /** Si es `false`, ignora el `AbortSignal` y responde tarde. */
  readonly respectAbort?: boolean;
}

/** Respuesta simulada de fallo controlado. */
export interface MockFailureResponse {
  readonly kind: "failure";
  readonly code?: string;
  readonly message?: string;
  readonly retryable?: boolean;
  readonly usage?: TokenUsage;
  readonly delayMs?: number;
  readonly respectAbort?: boolean;
}

/** Respuesta simulada que lanza una excepción. */
export interface MockExceptionResponse {
  readonly kind: "exception";
  readonly message?: string;
  readonly delayMs?: number;
  readonly respectAbort?: boolean;
}

/** Respuesta configurable de `MockProvider`. */
export type MockProviderResponse =
  | MockSuccessResponse
  | MockFailureResponse
  | MockExceptionResponse;

/** Estado observable de una invocación registrada. */
export type MockProviderInvocationOutcome =
  | "pending"
  | "succeeded"
  | "failed"
  | "exception"
  | "cancelled";

/** Instantánea inmutable de una invocación al proveedor. */
export interface MockProviderInvocation {
  readonly sequence: number;
  readonly taskId: TaskId;
  readonly agentId: AgentId;
  readonly startedAt: IsoTimestamp;
  readonly finishedAt: IsoTimestamp | null;
  readonly outcome: MockProviderInvocationOutcome;
  readonly aborted: boolean;
}

/** Opciones de construcción de `MockProvider`. */
export interface MockProviderOptions {
  readonly id?: ProviderId;
  readonly name?: string;
  /** Respuestas consumidas en orden; al agotarse se usa `defaultResponse`. */
  readonly responses?: readonly MockProviderResponse[];
  readonly defaultResponse?: MockProviderResponse;
  /** Reloj inyectable para resultados deterministas. */
  readonly clock?: () => IsoTimestamp;
}

interface MutableInvocation {
  readonly sequence: number;
  readonly taskId: TaskId;
  readonly agentId: AgentId;
  readonly startedAt: IsoTimestamp;
  finishedAt: IsoTimestamp | null;
  outcome: MockProviderInvocationOutcome;
  aborted: boolean;
}

type FinalOutcome = Exclude<MockProviderInvocationOutcome, "pending">;

const DEFAULT_SUCCESS_RESPONSE: MockSuccessResponse = Object.freeze({
  kind: "success",
});

function assertNonEmptyString(
  value: unknown,
  label: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

function normalizeDelay(
  value: number | undefined,
  label: string,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${label} must be a non-negative finite number.`);
  }
  return value;
}

function normalizeUsage(
  usage: TokenUsage | undefined,
  label: string,
): TokenUsage | undefined {
  if (usage === undefined) {
    return undefined;
  }
  if (
    typeof usage.inputTokens !== "number" ||
    !Number.isFinite(usage.inputTokens) ||
    usage.inputTokens < 0 ||
    typeof usage.outputTokens !== "number" ||
    !Number.isFinite(usage.outputTokens) ||
    usage.outputTokens < 0
  ) {
    throw new TypeError(
      `${label} must contain non-negative finite token counts.`,
    );
  }
  return Object.freeze({
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
  });
}

function normalizeResponse(
  response: MockProviderResponse,
  label: string,
): MockProviderResponse {
  const delayMs = normalizeDelay(response.delayMs, `${label}.delayMs`);
  const respectAbort = response.respectAbort;
  if (respectAbort !== undefined && typeof respectAbort !== "boolean") {
    throw new TypeError(`${label}.respectAbort must be a boolean.`);
  }
  const timing = {
    ...(delayMs !== undefined ? { delayMs } : {}),
    ...(respectAbort !== undefined ? { respectAbort } : {}),
  };

  switch (response.kind) {
    case "success": {
      const output = response.output;
      if (output !== undefined && typeof output !== "string") {
        throw new TypeError(`${label}.output must be a string.`);
      }
      const usage = normalizeUsage(response.usage, `${label}.usage`);
      return Object.freeze({
        kind: "success",
        ...(output !== undefined ? { output } : {}),
        ...(usage !== undefined ? { usage } : {}),
        ...timing,
      });
    }
    case "failure": {
      const code = response.code ?? "mock_failure";
      const message = response.message ?? "Simulated provider failure.";
      const retryable = response.retryable ?? false;
      if (typeof code !== "string" || code.trim().length === 0) {
        throw new TypeError(`${label}.code must be a non-empty string.`);
      }
      if (typeof message !== "string") {
        throw new TypeError(`${label}.message must be a string.`);
      }
      if (typeof retryable !== "boolean") {
        throw new TypeError(`${label}.retryable must be a boolean.`);
      }
      const usage = normalizeUsage(response.usage, `${label}.usage`);
      return Object.freeze({
        kind: "failure",
        code,
        message,
        retryable,
        ...(usage !== undefined ? { usage } : {}),
        ...timing,
      });
    }
    case "exception": {
      const message = response.message ?? "Simulated provider exception.";
      if (typeof message !== "string") {
        throw new TypeError(`${label}.message must be a string.`);
      }
      return Object.freeze({
        kind: "exception",
        message,
        ...timing,
      });
    }
    default:
      throw new TypeError(`${label}.kind is invalid.`);
  }
}

/**
 * Proveedor mock determinista, configurable y completamente offline.
 *
 * No usa red, créditos ni dependencias externas. Respeta `AbortSignal` por
 * defecto, permite ignorarlo de forma explícita para simular respuestas
 * tardías y registra cada invocación para pruebas.
 */
export class MockProvider implements Provider {
  readonly id: ProviderId;
  readonly name: string;

  private readonly clock: () => IsoTimestamp;
  private readonly responses: readonly MockProviderResponse[];
  private readonly defaultResponse: MockProviderResponse;
  private readonly log: MutableInvocation[] = [];
  private sequence = 0;

  constructor(options: MockProviderOptions = {}) {
    const id = options.id ?? "mock";
    const name = options.name ?? "Mock Provider";
    assertNonEmptyString(id, "MockProvider id");
    assertNonEmptyString(name, "MockProvider name");
    if (options.clock !== undefined && typeof options.clock !== "function") {
      throw new TypeError("MockProvider clock must be a function.");
    }

    this.id = id;
    this.name = name;
    this.clock = options.clock ?? (() => new Date().toISOString());
    this.responses = Object.freeze(
      (options.responses ?? []).map((response, index) =>
        normalizeResponse(response, `MockProvider responses[${index}]`),
      ),
    );
    this.defaultResponse =
      options.defaultResponse === undefined
        ? DEFAULT_SUCCESS_RESPONSE
        : normalizeResponse(
            options.defaultResponse,
            "MockProvider defaultResponse",
          );
  }

  /** Instantánea congelada del registro de invocaciones en orden de llamada. */
  get invocations(): readonly MockProviderInvocation[] {
    return Object.freeze(
      this.log.map((entry) => Object.freeze({ ...entry })),
    );
  }

  execute(
    task: Task,
    agent: Agent,
    options?: ProviderExecuteOptions,
  ): Promise<TaskResult> {
    const signal = options?.signal;
    const sequence = ++this.sequence;
    const response = this.responses[sequence - 1] ?? this.defaultResponse;
    const startedAt = this.clock();
    const invocation: MutableInvocation = {
      sequence,
      taskId: task.id,
      agentId: agent.id,
      startedAt,
      finishedAt: null,
      outcome: "pending",
      aborted: signal?.aborted ?? false,
    };
    this.log.push(invocation);

    const delayMs = response.delayMs ?? 0;
    const respectAbort = response.respectAbort ?? true;

    if (respectAbort && signal?.aborted === true) {
      const finishedAt = this.finish(invocation, "cancelled", signal);
      return Promise.resolve(
        this.cancelledResult(task.id, agent.id, startedAt, finishedAt),
      );
    }

    if (delayMs === 0) {
      if (response.kind === "exception") {
        this.finish(invocation, "exception", signal);
        throw new Error(response.message ?? "Simulated provider exception.");
      }
      return Promise.resolve(
        this.completeResponse(
          response,
          task,
          agent,
          invocation,
          startedAt,
          signal,
        ),
      );
    }

    return this.wait(delayMs, signal, respectAbort).then((waitOutcome) => {
      if (waitOutcome === "aborted") {
        const finishedAt = this.finish(invocation, "cancelled", signal);
        return this.cancelledResult(task.id, agent.id, startedAt, finishedAt);
      }
      if (response.kind === "exception") {
        this.finish(invocation, "exception", signal);
        throw new Error(response.message ?? "Simulated provider exception.");
      }
      return this.completeResponse(
        response,
        task,
        agent,
        invocation,
        startedAt,
        signal,
      );
    });
  }

  private wait(
    delayMs: number,
    signal: AbortSignal | undefined,
    respectAbort: boolean,
  ): Promise<"completed" | "aborted"> {
    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let onAbort: (() => void) | undefined;

      const cleanup = (): void => {
        if (timer !== undefined) {
          clearTimeout(timer);
        }
        if (onAbort !== undefined && signal !== undefined) {
          signal.removeEventListener("abort", onAbort);
        }
      };

      const finish = (outcome: "completed" | "aborted"): void => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        resolve(outcome);
      };

      timer = setTimeout(() => finish("completed"), delayMs);
      if (respectAbort && signal !== undefined) {
        onAbort = () => finish("aborted");
        if (signal.aborted) {
          finish("aborted");
        } else {
          signal.addEventListener("abort", onAbort, { once: true });
        }
      }
    });
  }

  private finish(
    invocation: MutableInvocation,
    outcome: FinalOutcome,
    signal: AbortSignal | undefined,
  ): IsoTimestamp {
    const finishedAt = this.clock();
    invocation.finishedAt = finishedAt;
    invocation.outcome = outcome;
    invocation.aborted = signal?.aborted ?? false;
    return finishedAt;
  }

  private completeResponse(
    response: Exclude<MockProviderResponse, MockExceptionResponse>,
    task: Task,
    agent: Agent,
    invocation: MutableInvocation,
    startedAt: IsoTimestamp,
    signal: AbortSignal | undefined,
  ): TaskResult {
    const outcome: FinalOutcome =
      response.kind === "success" ? "succeeded" : "failed";
    const finishedAt = this.finish(invocation, outcome, signal);
    const usage = normalizeUsage(response.usage, "MockProvider response.usage");

    if (response.kind === "success") {
      return Object.freeze({
        taskId: task.id,
        agentId: agent.id,
        status: "succeeded",
        output: response.output ?? `mock:${task.id}:${agent.id}`,
        error: null,
        startedAt,
        finishedAt,
        ...(usage !== undefined ? { usage } : {}),
      });
    }

    const error: TaskError = Object.freeze({
      code: response.code ?? "mock_failure",
      message: response.message ?? "Simulated provider failure.",
      retryable: response.retryable ?? false,
    });
    return Object.freeze({
      taskId: task.id,
      agentId: agent.id,
      status: "failed",
      output: null,
      error,
      startedAt,
      finishedAt,
      ...(usage !== undefined ? { usage } : {}),
    });
  }

  private cancelledResult(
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
}
