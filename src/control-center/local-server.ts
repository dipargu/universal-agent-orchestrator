import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MockProvider } from "../adapters/mock-provider.js";
import type {
  Agent,
  AgentId,
  Event,
  ExecutionMetrics,
  Policy,
  ProviderExecuteOptions,
  ProviderId,
  Subject,
  Task,
  TaskId,
  TaskResult,
  TaskTelemetry,
} from "../contracts/index.js";
import {
  AgentDisabledError,
  EngineBusyError,
  InvalidExecutionRecoveryError,
  InvalidTaskTransitionError,
  PermissionDeniedError,
  PermissionEngine,
  TaskEngine,
  TaskNotFoundError,
  UnknownAgentError,
  UnknownProviderError,
  type EngineExecutionState,
  type ProviderProvenance,
  type ProviderSummary,
} from "../core/index.js";
import { createSanitizedTaskError } from "../core/sanitization.js";
import {
  APPROVED_WSL_SMOKE_PROMPT,
  AntigravityWslSmokeProvider,
  DEFAULT_WSL_SMOKE_TIMEOUT_MS,
  type LiveExecutionContainmentProvider,
  type LiveProviderContainmentState,
  type WslProbeOptions,
  type WslRuntimeChecks,
  type WslRuntimeProbeResult,
  type WslSmokeExecutionRecord,
} from "../providers/wsl/index.js";

export const DEFAULT_CONTROL_CENTER_HOST = "127.0.0.1";
export const DEFAULT_CONTROL_CENTER_PORT = 4173;
export const MAX_REQUEST_BYTES = 16_384;
export const MAX_RESPONSE_BYTES = 512_000;
export const MAX_TASK_PREVIEW_JSON_BYTES = 4_096;
export const MAX_DESCRIPTION_LENGTH = 2_000;
export const MAX_STORED_EVENTS = 200;
export const MAX_RETURNED_TASKS = 100;

export const APPROVED_LIVE_SMOKE_PROMPT = APPROVED_WSL_SMOKE_PROMPT;
export const LIVE_SMOKE_CONFIRMATION_PHRASE = "RUN_UAO_ACP_SMOKE";
export const LIVE_SMOKE_AGENT_ID: AgentId = "antigravity-live-smoke";
export const LIVE_SMOKE_PROVIDER_ID: ProviderId = "antigravity-wsl-smoke";
export const LIVE_SMOKE_CONFIRMATION_TTL_MS = 120_000;

export const LOCAL_SYSTEM_SUBJECT: Subject = Object.freeze({
  id: "system:local-control-center",
  kind: "system",
});

export const LOCAL_OPERATOR_SUBJECT: Subject = Object.freeze({
  id: "operator:local-control-center",
  kind: "operator",
});

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

const STATIC_ASSET_ALLOWLIST: ReadonlyMap<
  string,
  { readonly relPath: string; readonly contentType: string }
> = new Map([
  [
    "/styles/dashboard.css",
    { relPath: "styles/dashboard.css", contentType: "text/css; charset=utf-8" },
  ],
  [
    "/styles/local.css",
    { relPath: "styles/local.css", contentType: "text/css; charset=utf-8" },
  ],
  [
    "/src/dom-utils.js",
    { relPath: "src/dom-utils.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/model.js",
    { relPath: "src/model.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/graph-layout.js",
    { relPath: "src/graph-layout.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/policy-store.js",
    { relPath: "src/policy-store.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/geometry.js",
    { relPath: "src/geometry.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/animator.js",
    { relPath: "src/animator.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/graph-view.js",
    { relPath: "src/graph-view.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/inspector-view.js",
    { relPath: "src/inspector-view.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/matrix-view.js",
    { relPath: "src/matrix-view.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/activity-view.js",
    { relPath: "src/activity-view.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/summary-view.js",
    { relPath: "src/summary-view.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/core-data-source.js",
    { relPath: "src/core-data-source.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/local-main.js",
    { relPath: "src/local-main.js", contentType: "text/javascript; charset=utf-8" },
  ],
]);

export type LiveSmokeMode =
  | "disabled"
  | "blocked-native-windows"
  | "wsl-bridge"
  | "linux-local";

export interface LiveSmokeCapability {
  readonly available: boolean;
  readonly mode: LiveSmokeMode;
  readonly platform: string;
  readonly reason: string;
  readonly approvedPrompt: string;
  readonly requiredConfirmation: string;
  readonly runtimeHint: string;
  readonly checks: WslRuntimeChecks | null;
}

export interface LiveSmokeRunResult {
  readonly ok: boolean;
  readonly report: Readonly<Record<string, unknown>>;
}

export type LiveSmokeRunner = () => Promise<LiveSmokeRunResult>;

export interface ControlCenterProviderInfo extends ProviderSummary {
  readonly provenance: ProviderProvenance;
}

export interface ControlCenterTaskView {
  readonly task: Task;
  readonly result: TaskResult | null;
  readonly telemetry: TaskTelemetry | null;
  readonly previewTruncated: boolean;
  readonly liveExecution: WslSmokeExecutionRecord | null;
}

export interface ControlCenterStateResponse {
  readonly mode: "local";
  readonly workspace: string;
  readonly liveCapability: LiveSmokeCapability;
  readonly executionState: EngineExecutionState;
  readonly providers: readonly ControlCenterProviderInfo[];
  readonly agents: readonly Agent[];
  readonly tasks: readonly ControlCenterTaskView[];
  readonly omittedTaskCount: number;
  readonly metrics: ExecutionMetrics;
  readonly events: readonly Event[];
}

export interface DefaultLocalRuntimeOptions {
  readonly mockDelayMs?: number;
  readonly operatorPolicies?: readonly Policy[];
  readonly executionTimeoutMs?: number;
}

export interface DefaultLocalRuntime {
  readonly engine: TaskEngine;
  readonly provider: MockProvider;
  readonly operatorSubject: Subject;
  readonly providerProvenance: Map<ProviderId, ProviderProvenance>;
}

export interface ControlCenterServerOptions {
  readonly host?: string;
  readonly port?: number;
  readonly engine?: TaskEngine;
  readonly operatorSubject?: Subject;
  readonly systemSubject?: Subject;
  readonly providerProvenance?: ReadonlyMap<ProviderId, ProviderProvenance>;
  readonly mockDelayMs?: number;
  readonly dashboardDir?: string;
  readonly workspaceLabel?: string;
  /** Legacy/Linux explicit opt-in for injected live smoke runner. Disabled by default. */
  readonly liveSmokeEnabled?: boolean;
  readonly liveSmokeRunner?: LiveSmokeRunner;
  /** Explicit host opt-in for the restricted Windows-to-WSL2 Antigravity smoke bridge. Disabled by default. */
  readonly liveSmokeBridgeEnabled?: boolean;
  readonly wslSmokeProvider?: AntigravityWslSmokeProvider;
  readonly wslRuntimeProbe?: WslRuntimeProbeResult;
  /** Optional read-only runtime probe used to re-verify WSL2 isolation before prepare/execute. */
  readonly probeWslRuntime?: (
    options?: WslProbeOptions,
  ) => Promise<WslRuntimeProbeResult>;
  readonly liveSmokeTimeoutMs?: number;
  readonly maxResponseBytes?: number;
  readonly maxTaskPreviewBytes?: number;
  readonly platform?: NodeJS.Platform;
  readonly authToken?: string;
  readonly csrfToken?: string;
}

export interface ControlCenterAddress {
  readonly host: string;
  readonly port: number;
  readonly url: string;
}

export interface ControlCenterServer {
  readonly engine: TaskEngine;
  readonly address: ControlCenterAddress | null;
  start(): Promise<ControlCenterAddress>;
  stop(): Promise<void>;
  getAuthHeaders(): Readonly<Record<string, string>>;
}

const DEFAULT_LOCAL_AGENTS: readonly Agent[] = Object.freeze([
  Object.freeze({
    id: "design",
    name: "Designer",
    providerId: "mock-local",
    role: "worker",
    tier: "free",
    enabled: true,
    metadata: Object.freeze({ specialty: "UI specification" }),
  }),
  Object.freeze({
    id: "frontend",
    name: "Frontend",
    providerId: "mock-local",
    role: "worker",
    tier: "free",
    enabled: true,
    metadata: Object.freeze({ specialty: "Interface implementation" }),
  }),
  Object.freeze({
    id: "backend",
    name: "Backend",
    providerId: "mock-local",
    role: "worker",
    tier: "free",
    enabled: true,
    metadata: Object.freeze({ specialty: "API implementation" }),
  }),
  Object.freeze({
    id: "review",
    name: "Bug reviewer",
    providerId: "mock-local",
    role: "worker",
    tier: "free",
    enabled: true,
    metadata: Object.freeze({ specialty: "QA inspection" }),
  }),
]);

export function createDefaultOperatorPolicies(): readonly Policy[] {
  return Object.freeze([
    Object.freeze({
      id: "allow-local-system-bootstrap",
      effect: "allow",
      subjects: [LOCAL_SYSTEM_SUBJECT.id],
      actions: ["provider.register", "agent.register"],
      resources: ["provider:*", "agent:*"],
      description: "Host bootstrap registration of providers and agents.",
    }),
    Object.freeze({
      id: "allow-local-operator-control-center",
      effect: "allow",
      subjects: [LOCAL_OPERATOR_SUBJECT.id],
      actions: [
        "agent.list",
        "agent.read",
        "provider.list",
        "provider.read",
        "task.create",
        "task.queue",
        "task.start",
        "task.cancel",
        "task.list",
        "task.read",
        "result.read",
        "event.subscribe",
        "system.read",
        "system.recover",
        "telemetry.task",
        "telemetry.agent",
        "telemetry.aggregate",
      ],
      resources: [
        "agent:*",
        "provider:*",
        "task:*",
        "result:*",
        "event:task",
        "system:execution",
      ],
      description: "Authorized local control center operator actions.",
    }),
  ]);
}

export function createDefaultLocalRuntime(
  options: DefaultLocalRuntimeOptions = {},
): DefaultLocalRuntime {
  const mockDelayMs = options.mockDelayMs ?? 350;
  const policies = options.operatorPolicies ?? createDefaultOperatorPolicies();
  const permissions = new PermissionEngine({ policies });
  const engine = new TaskEngine({
    permissions,
    ...(options.executionTimeoutMs !== undefined
      ? { executionTimeoutMs: options.executionTimeoutMs }
      : {}),
  });

  const provider = new MockProvider({
    id: "mock-local",
    name: "Mock Provider (Local Simulated)",
    defaultResponse: {
      kind: "success",
      delayMs: mockDelayMs,
      respectAbort: true,
    },
  });

  engine.registerProvider(LOCAL_SYSTEM_SUBJECT, provider, {
    provenance: "simulated",
  });
  for (const agent of DEFAULT_LOCAL_AGENTS) {
    engine.registerAgent(LOCAL_SYSTEM_SUBJECT, agent);
  }

  const providerProvenance = new Map<ProviderId, ProviderProvenance>([
    [provider.id, "simulated"],
  ]);

  return {
    engine,
    provider,
    operatorSubject: LOCAL_OPERATOR_SUBJECT,
    providerProvenance,
  };
}

function safeTokenEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertLoopbackHost(host: string): void {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new RangeError(
      `Control center must bind only to a loopback host (127.0.0.1, localhost, or ::1). Received: ${host}`,
    );
  }
}

function defaultDashboardDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "..", "..", "dashboard"),
    path.resolve(here, "..", "..", "..", "dashboard"),
  ];
  for (const candidate of candidates) {
    try {
      readFileSync(path.join(candidate, "index.html"), "utf8");
      return candidate;
    } catch {
      // Try next candidate.
    }
  }
  return path.resolve(process.cwd(), "dashboard");
}

/**
 * Truncates a string so its JSON-serialized UTF-8 representation fits within
 * `maxJsonBytes`, accounting for multi-byte UTF-8 characters and JSON escaping
 * without splitting UTF-16 surrogate pairs.
 */
export function truncateJsonStringToBytes(
  value: string,
  maxJsonBytes: number,
): { readonly value: string; readonly truncated: boolean } {
  const budget = Math.max(2, Math.floor(maxJsonBytes));
  if (Buffer.byteLength(JSON.stringify(value), "utf8") <= budget) {
    return { value, truncated: false };
  }

  let lo = 0;
  let hi = value.length;
  while (lo < hi) {
    let mid = Math.ceil((lo + hi) / 2);
    if (mid > 0 && mid < value.length) {
      const code = value.charCodeAt(mid - 1);
      if (code >= 0xd800 && code <= 0xdbff) {
        mid -= 1;
      }
    }
    if (mid <= lo) {
      break;
    }
    const candidate = value.slice(0, mid);
    if (Buffer.byteLength(JSON.stringify(candidate), "utf8") <= budget) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  let end = lo;
  if (end > 0) {
    const code = value.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      end -= 1;
    }
  }
  return { value: value.slice(0, end), truncated: true };
}

function isValidPositiveRuntimeProbe(
  probe: WslRuntimeProbeResult | undefined,
): boolean {
  if (probe === undefined || probe === null || typeof probe !== "object") {
    return false;
  }
  if (probe.available !== true || !probe.checks || typeof probe.checks !== "object") {
    return false;
  }
  const c = probe.checks;
  return (
    c.wslBinaryPresent === true &&
    c.userIsUaosmoke === true &&
    c.notRoot === true &&
    c.runtimeDirPresent === true &&
    c.smokeScriptPresent === true &&
    c.agyExecutablePresent === true &&
    c.windowsDrivesUnmounted === true &&
    c.wslInteropDisabled === true
  );
}

function computeLiveCapability(options: {
  readonly platform: NodeJS.Platform;
  readonly liveSmokeEnabled: boolean;
  readonly liveSmokeBridgeEnabled: boolean;
  readonly wslRuntimeProbe: WslRuntimeProbeResult | undefined;
  readonly hasLiveProvider: boolean;
  readonly liveContainment: LiveProviderContainmentState | null;
  readonly liveStartInProgress: boolean;
}): LiveSmokeCapability {
  const runtimeHint =
    "WSL2 Ubuntu · user uaosmoke (/home/uaosmoke/uao-smoke, /usr/local/bin/agy)";

  if (options.liveSmokeBridgeEnabled) {
    const probe = options.wslRuntimeProbe;
    if (!isValidPositiveRuntimeProbe(probe) || probe === undefined) {
      return Object.freeze({
        available: false,
        mode: "wsl-bridge",
        platform: options.platform,
        reason:
          probe?.reason ??
          "Isolated WSL2 runtime probe is missing, incomplete, or failed positive verification.",
        approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
        requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        runtimeHint,
        checks: probe?.checks ?? null,
      });
    }
    if (!options.hasLiveProvider) {
      return Object.freeze({
        available: false,
        mode: "wsl-bridge",
        platform: options.platform,
        reason: "Isolated WSL2 bridge provider is not registered on this host.",
        approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
        requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        runtimeHint,
        checks: probe.checks,
      });
    }
    if (
      options.liveStartInProgress ||
      (options.liveContainment !== null &&
        (options.liveContainment.inFlight || options.liveContainment.unsettled))
    ) {
      return Object.freeze({
        available: false,
        mode: "wsl-bridge",
        platform: options.platform,
        reason:
          options.liveContainment?.reason ??
          "Live execution is blocked while a previous live execution remains active or unsettled.",
        approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
        requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        runtimeHint,
        checks: probe.checks,
      });
    }
    return Object.freeze({
      available: true,
      mode: "wsl-bridge",
      platform: options.platform,
      reason: probe.reason,
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint,
      checks: probe.checks,
    });
  }

  if (options.platform === "win32") {
    return Object.freeze({
      available: false,
      mode: "blocked-native-windows",
      platform: options.platform,
      reason:
        "Blocked on native Windows: insufficient OS isolation. Start with UAO_ENABLE_LIVE_WSL_SMOKE=1 to opt in via isolated WSL2 user uaosmoke.",
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint,
      checks: options.wslRuntimeProbe?.checks ?? null,
    });
  }

  if (!options.liveSmokeEnabled) {
    return Object.freeze({
      available: false,
      mode: "disabled",
      platform: options.platform,
      reason:
        "Live smoke execution is disabled by default. Host must explicitly enable it before per-request authorization.",
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint,
      checks: null,
    });
  }

  if (!options.hasLiveProvider) {
    return Object.freeze({
      available: false,
      mode: "linux-local",
      platform: options.platform,
      reason: "No isolated live smoke runner is wired to this host instance.",
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint,
      checks: null,
    });
  }

  if (
    options.liveStartInProgress ||
    (options.liveContainment !== null &&
      (options.liveContainment.inFlight || options.liveContainment.unsettled))
  ) {
    return Object.freeze({
      available: false,
      mode: "linux-local",
      platform: options.platform,
      reason:
        options.liveContainment?.reason ??
        "Live execution is blocked while a previous live execution remains active or unsettled.",
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint,
      checks: null,
    });
  }

  return Object.freeze({
    available: true,
    mode: "linux-local",
    platform: options.platform,
    reason:
      "Ready for approved fixed text-only smoke task (requires explicit per-request confirmation).",
    approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
    requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
    runtimeHint,
    checks: null,
  });
}

function runnerReportConfirmsTermination(outcome: unknown): boolean {
  if (!isPlainRecord(outcome) || !isPlainRecord(outcome["report"])) {
    return false;
  }
  const report = outcome["report"];
  return (
    report["processSettled"] === true &&
    (report["unsettledShutdown"] === undefined ||
      report["unsettledShutdown"] === false) &&
    (report["providerSettled"] === undefined ||
      report["providerSettled"] === true) &&
    (report["orphanedExecutions"] === undefined ||
      report["orphanedExecutions"] === 0) &&
    (report["executionPhase"] === undefined ||
      report["executionPhase"] === "idle")
  );
}

function createLiveRunnerProviderAdapter(
  runner: LiveSmokeRunner,
): LiveExecutionContainmentProvider {
  let inFlight = false;
  let unsettled = false;
  let activeTaskId: TaskId | null = null;
  let unsettledTaskId: TaskId | null = null;
  let unsettledReason: string | null = null;

  return {
    id: LIVE_SMOKE_PROVIDER_ID,
    name: "Antigravity ACP (Isolated Live Runner)",
    get containmentState(): LiveProviderContainmentState {
      return Object.freeze({
        inFlight,
        unsettled,
        activeTaskId,
        unsettledTaskId,
        reason: unsettledReason,
      });
    },
    async execute(
      task: Task,
      agent: Agent,
      options?: ProviderExecuteOptions,
    ): Promise<TaskResult> {
      const startedAt = new Date().toISOString();
      if (task.description !== APPROVED_LIVE_SMOKE_PROMPT) {
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "failed",
          output: null,
          error: createSanitizedTaskError(
            "unapproved_live_prompt",
            "Only the approved fixed smoke prompt is permitted for live execution.",
            false,
          ),
          startedAt,
          finishedAt: new Date().toISOString(),
        });
      }
      if (inFlight || unsettled) {
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "failed",
          output: null,
          error: createSanitizedTaskError(
            "provider_busy",
            "Live smoke runner already has an active or unsettled execution.",
            false,
          ),
          startedAt,
          finishedAt: new Date().toISOString(),
        });
      }
      if (options?.signal?.aborted) {
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "cancelled",
          output: null,
          error: null,
          startedAt,
          finishedAt: new Date().toISOString(),
        });
      }

      inFlight = true;
      activeTaskId = task.id;
      const onAbort = () => {
        if (inFlight) {
          unsettled = true;
          unsettledTaskId = task.id;
          unsettledReason =
            "Live runner execution was cancelled while still in flight; settlement remains unconfirmed.";
        }
      };
      options?.signal?.addEventListener("abort", onAbort, { once: true });

      // Termination requires explicit processSettled and containment proof in the report.
      let terminationConfirmed = false;
      try {
        const outcome = await runner();
        terminationConfirmed = runnerReportConfirmsTermination(outcome);
        const finishedAt = new Date().toISOString();
        if (outcome.ok && terminationConfirmed) {
          return Object.freeze({
            taskId: task.id,
            agentId: agent.id,
            status: "succeeded",
            output: "UAO_ACP_OK",
            error: null,
            startedAt,
            finishedAt,
          });
        }
        return Object.freeze({
          taskId: task.id,
          agentId: agent.id,
          status: "failed",
          output: null,
          error: createSanitizedTaskError(
            terminationConfirmed ? "live_smoke_failed" : "live_settlement_unconfirmed",
            terminationConfirmed
              ? "Live smoke runner reported failure."
              : "Live smoke runner did not confirm process settlement.",
            false,
          ),
          startedAt,
          finishedAt,
        });
      } finally {
        options?.signal?.removeEventListener("abort", onAbort);
        inFlight = false;
        activeTaskId = null;
        if (terminationConfirmed) {
          unsettled = false;
          unsettledTaskId = null;
          unsettledReason = null;
        } else {
          unsettled = true;
          unsettledTaskId = task.id;
          unsettledReason =
            "Live runner did not confirm termination; execution stays blocked until the host is restarted.";
        }
      }
    },
  };
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
  maxResponseBytes = MAX_RESPONSE_BYTES,
): void {
  const body = JSON.stringify(payload);
  const bytes = Buffer.byteLength(body, "utf8");
  if (bytes > maxResponseBytes) {
    const fallback = JSON.stringify({
      error: {
        code: "response_too_large",
        message: "Response exceeded maximum allowed size.",
      },
    });
    res.writeHead(500, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": String(Buffer.byteLength(fallback, "utf8")),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(fallback);
    return;
  }

  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(bytes),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  });
  res.end(body);
}

function sendError(
  res: ServerResponse,
  statusCode: number,
  code: string,
  message: string,
): void {
  sendJson(res, statusCode, { error: { code, message } });
}

class RequestBodyError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function readJsonBody(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  const contentType = req.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new RequestBodyError(
      415,
      "unsupported_media_type",
      "Content-Type must be application/json.",
    );
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_REQUEST_BYTES) {
      throw new RequestBodyError(
        413,
        "payload_too_large",
        "Request body exceeded maximum allowed size.",
      );
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (raw.length === 0) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new RequestBodyError(
      400,
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }

  if (!isPlainRecord(parsed)) {
    throw new RequestBodyError(
      400,
      "invalid_request",
      "Request body must be a JSON object.",
    );
  }

  // Reject any attempt to supply a trusted Subject identity from the client.
  if (Object.prototype.hasOwnProperty.call(parsed, "subject")) {
    throw new RequestBodyError(
      400,
      "untrusted_subject_rejected",
      "Client-supplied subject identities are not accepted.",
    );
  }

  return parsed;
}

function mapCoreError(err: unknown): {
  readonly statusCode: number;
  readonly code: string;
  readonly message: string;
} {
  if (err instanceof RequestBodyError) {
    return { statusCode: err.statusCode, code: err.code, message: err.message };
  }
  if (err instanceof PermissionDeniedError) {
    return {
      statusCode: 403,
      code: "permission_denied",
      message: "Operation denied by PermissionEngine.",
    };
  }
  if (
    err instanceof TaskNotFoundError ||
    err instanceof UnknownAgentError ||
    err instanceof UnknownProviderError
  ) {
    return {
      statusCode: 404,
      code: "not_found",
      message: err.message,
    };
  }
  if (err instanceof EngineBusyError) {
    return {
      statusCode: 409,
      code: "engine_busy",
      message: err.message,
    };
  }
  if (
    err instanceof InvalidTaskTransitionError ||
    err instanceof AgentDisabledError ||
    err instanceof InvalidExecutionRecoveryError
  ) {
    return {
      statusCode: 409,
      code: "invalid_state",
      message: err.message,
    };
  }
  if (err instanceof TypeError || err instanceof RangeError) {
    return {
      statusCode: 400,
      code: "invalid_request",
      message: err.message,
    };
  }
  return {
    statusCode: 500,
    code: "internal_error",
    message: "Internal control center error.",
  };
}

export function createControlCenterServer(
  options: ControlCenterServerOptions = {},
): ControlCenterServer {
  const host = options.host ?? DEFAULT_CONTROL_CENTER_HOST;
  assertLoopbackHost(host);

  const requestedPort = options.port ?? DEFAULT_CONTROL_CENTER_PORT;
  if (
    !Number.isInteger(requestedPort) ||
    requestedPort < 0 ||
    requestedPort > 65_535
  ) {
    throw new RangeError("Port must be an integer between 0 and 65535.");
  }

  const maxResponseBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  const maxTaskPreviewBytes =
    options.maxTaskPreviewBytes ?? MAX_TASK_PREVIEW_JSON_BYTES;

  const runtime =
    options.engine !== undefined
      ? {
          engine: options.engine,
          operatorSubject: options.operatorSubject ?? LOCAL_OPERATOR_SUBJECT,
          providerProvenance: new Map<ProviderId, ProviderProvenance>(
            options.providerProvenance ?? [],
          ),
        }
      : createDefaultLocalRuntime({
          ...(options.mockDelayMs !== undefined
            ? { mockDelayMs: options.mockDelayMs }
            : {}),
        });

  const engine = runtime.engine;
  const operatorSubject = runtime.operatorSubject;
  const systemSubject = options.systemSubject ?? LOCAL_SYSTEM_SUBJECT;
  const providerProvenance = runtime.providerProvenance;
  const dashboardDir = options.dashboardDir ?? defaultDashboardDir();
  const workspaceLabel = options.workspaceLabel ?? "local / TaskEngine";
  const platform = options.platform ?? process.platform;
  const liveSmokeEnabled = options.liveSmokeEnabled === true;
  const liveSmokeBridgeEnabled = options.liveSmokeBridgeEnabled === true;
  const liveSmokeTimeoutMs =
    options.liveSmokeTimeoutMs ?? DEFAULT_WSL_SMOKE_TIMEOUT_MS;
  let currentWslRuntimeProbe: WslRuntimeProbeResult | undefined =
    options.wslRuntimeProbe;
  const probeWslRuntime = options.probeWslRuntime ?? null;

  // Wire live smoke provider into TaskEngine so ALL live runs share the single execution slot.
  // Containment state is enforced in-memory per Control Center process / provider instance
  // and does not provide cross-process or post-restart guarantees across server restarts or multiple instances.
  let wslSmokeProvider: AntigravityWslSmokeProvider | null = null;
  let liveContainmentProvider: LiveExecutionContainmentProvider | null = null;
  let liveProviderId: ProviderId | null = null;
  const liveProviderIds = new Set<ProviderId>([LIVE_SMOKE_PROVIDER_ID]);
  if (options.wslSmokeProvider !== undefined) {
    liveProviderIds.add(options.wslSmokeProvider.id);
  }

  const registerLiveProviderAndAgent = (
    provider: LiveExecutionContainmentProvider,
  ): void => {
    try {
      engine.registerProvider(systemSubject, provider, { provenance: "real" });
    } catch {
      // Allow pre-registered provider in custom engine setups.
    }
    providerProvenance.set(provider.id, "real");
    liveProviderIds.add(provider.id);
    try {
      engine.registerAgent(systemSubject, {
        id: LIVE_SMOKE_AGENT_ID,
        name: "Antigravity Live Smoke (WSL2)",
        providerId: provider.id,
        role: "worker",
        tier: "free",
        enabled: true,
        metadata: Object.freeze({
          isolatedRuntime: "wsl2-ubuntu-uaosmoke",
          fixedPromptOnly: true,
        }),
      });
    } catch {
      // Allow pre-registered live smoke agent in custom engine setups.
    }
    liveContainmentProvider = provider;
    liveProviderId = provider.id;
  };

  if (
    liveSmokeBridgeEnabled &&
    isValidPositiveRuntimeProbe(currentWslRuntimeProbe)
  ) {
    wslSmokeProvider =
      options.wslSmokeProvider ??
      new AntigravityWslSmokeProvider({
        id: LIVE_SMOKE_PROVIDER_ID,
        authorized: true,
        timeoutMs: liveSmokeTimeoutMs,
        ...(probeWslRuntime !== null
          ? {
              verifyRuntimeIsolation: async (opts) => {
                const latest = await probeWslRuntime({
                  timeoutMs: opts.timeoutMs,
                  ...(opts.signal ? { signal: opts.signal } : {}),
                });
                currentWslRuntimeProbe = latest;
                return latest;
              },
            }
          : {}),
      });
    registerLiveProviderAndAgent(wslSmokeProvider);
  } else if (
    !liveSmokeBridgeEnabled &&
    platform !== "win32" &&
    liveSmokeEnabled &&
    typeof options.liveSmokeRunner === "function"
  ) {
    const adapter = createLiveRunnerProviderAdapter(options.liveSmokeRunner);
    registerLiveProviderAndAgent(adapter);
  }

  const authToken = options.authToken ?? randomBytes(32).toString("hex");
  const csrfToken = options.csrfToken ?? randomBytes(32).toString("hex");

  // Single-use per-execution confirmation token state (never reusable).
  let pendingLiveConfirmation: {
    readonly token: string;
    readonly expiresAt: number;
  } | null = null;
  let liveStartInProgress = false;

  const recordedEvents: Event[] = [];
  let unsubscribeEvents: (() => void) | null = null;
  try {
    unsubscribeEvents = engine.subscribe(operatorSubject, (ev) => {
      recordedEvents.push(ev);
      if (recordedEvents.length > MAX_STORED_EVENTS) {
        recordedEvents.splice(0, recordedEvents.length - MAX_STORED_EVENTS);
      }
    });
  } catch (err) {
    // Allow read-restricted operator policies without failing server creation.
    if (!(err instanceof PermissionDeniedError)) {
      throw err;
    }
  }

  let boundAddress: ControlCenterAddress | null = null;
  let allowedHosts = new Set<string>();
  let allowedOrigins = new Set<string>();

  function updateAllowedHostsAndOrigins(actualPort: number): void {
    const hosts = new Set<string>();
    const origins = new Set<string>();
    if (host === "::1") {
      hosts.add(`[::1]:${actualPort}`);
      hosts.add(`localhost:${actualPort}`);
      origins.add(`http://[::1]:${actualPort}`);
      origins.add(`http://localhost:${actualPort}`);
    } else {
      hosts.add(`127.0.0.1:${actualPort}`);
      hosts.add(`localhost:${actualPort}`);
      origins.add(`http://127.0.0.1:${actualPort}`);
      origins.add(`http://localhost:${actualPort}`);
    }
    allowedHosts = hosts;
    allowedOrigins = origins;
  }

  function validateBoundaryHeaders(
    req: IncomingMessage,
    res: ServerResponse,
  ): boolean {
    const reqHost = req.headers.host;
    if (typeof reqHost !== "string" || !allowedHosts.has(reqHost.toLowerCase())) {
      sendError(res, 403, "invalid_host", "Host header is not allowed.");
      return false;
    }

    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (typeof origin !== "string" || !allowedOrigins.has(origin.toLowerCase())) {
        sendError(res, 403, "invalid_origin", "Origin is not allowed.");
        return false;
      }
    }

    const fetchSite = req.headers["sec-fetch-site"];
    if (
      typeof fetchSite === "string" &&
      fetchSite !== "same-origin" &&
      fetchSite !== "none"
    ) {
      sendError(
        res,
        403,
        "cross_site_request",
        "Cross-site requests are denied.",
      );
      return false;
    }

    return true;
  }

  function validateApiAuth(
    req: IncomingMessage,
    res: ServerResponse,
    requireCsrf: boolean,
  ): boolean {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
      sendError(res, 401, "unauthorized", "Authentication is required.");
      return false;
    }
    const providedToken = authHeader.slice("Bearer ".length);
    if (!safeTokenEqual(providedToken, authToken)) {
      sendError(res, 401, "unauthorized", "Invalid authentication token.");
      return false;
    }

    if (requireCsrf) {
      const providedCsrf = req.headers["x-uao-csrf"];
      if (
        typeof providedCsrf !== "string" ||
        !safeTokenEqual(providedCsrf, csrfToken)
      ) {
        sendError(res, 403, "csrf_failed", "Missing or invalid CSRF token.");
        return false;
      }
    }

    return true;
  }

  function boundTaskResult(
    rawResult: TaskResult | null,
    previewBudgetBytes: number,
  ): { readonly result: TaskResult | null; readonly previewTruncated: boolean } {
    if (rawResult === null) {
      return { result: null, previewTruncated: false };
    }
    if (typeof rawResult.output === "string") {
      const clipped = truncateJsonStringToBytes(
        rawResult.output,
        previewBudgetBytes,
      );
      if (clipped.truncated) {
        return {
          result: Object.freeze({
            ...rawResult,
            output: clipped.value,
          }),
          previewTruncated: true,
        };
      }
      return { result: rawResult, previewTruncated: false };
    }
    if (rawResult.error !== null) {
      const clippedMsg = truncateJsonStringToBytes(
        rawResult.error.message,
        previewBudgetBytes,
      );
      if (clippedMsg.truncated) {
        return {
          result: Object.freeze({
            ...rawResult,
            error: Object.freeze({
              ...rawResult.error,
              message: clippedMsg.value,
            }),
          }),
          previewTruncated: true,
        };
      }
    }
    return { result: rawResult, previewTruncated: false };
  }

  function buildBoundedTaskView(
    task: Task,
    previewBudgetBytes: number,
    includeObservations = true,
  ): ControlCenterTaskView {
    let rawResult: TaskResult | null = null;
    let rawTelemetry: TaskTelemetry | null = null;
    try {
      rawResult = engine.getResult(operatorSubject, task.id) ?? null;
    } catch (err) {
      if (!(err instanceof PermissionDeniedError)) {
        throw err;
      }
    }
    try {
      rawTelemetry = engine.getTaskTelemetry(operatorSubject, task.id) ?? null;
    } catch (err) {
      if (!(err instanceof PermissionDeniedError)) {
        throw err;
      }
    }

    const { result: boundedResult, previewTruncated } = boundTaskResult(
      rawResult,
      previewBudgetBytes,
    );

    let boundedTelemetry: TaskTelemetry | null = rawTelemetry;
    if (
      rawTelemetry !== null &&
      !includeObservations &&
      rawTelemetry.observations.length > 0
    ) {
      boundedTelemetry = Object.freeze({
        ...rawTelemetry,
        observations: Object.freeze([]),
      });
    }

    const liveExecution =
      wslSmokeProvider?.getExecutionForTask(task.id) ?? null;

    return Object.freeze({
      task,
      result: boundedResult,
      telemetry: boundedTelemetry,
      previewTruncated,
      liveExecution,
    });
  }

  function buildStateResponse(): ControlCenterStateResponse {
    const executionState = engine.getExecutionState(operatorSubject);
    const providers = engine.providerRegistry
      .list(operatorSubject)
      .map((p) =>
        Object.freeze({
          id: p.id,
          name: p.name,
          provenance: providerProvenance.get(p.id) ?? "real",
        }),
      );
    const agents = engine.agentRegistry.list(operatorSubject);
    const allTasks = engine.taskRegistry.list(operatorSubject);
    const activeTaskId =
      executionState.taskId ??
      allTasks.find((t) => t.status === "running")?.id;

    let selectedTasks = allTasks.slice(-MAX_RETURNED_TASKS);
    if (
      activeTaskId !== undefined &&
      !selectedTasks.some((t) => t.id === activeTaskId)
    ) {
      const activeTask = allTasks.find((t) => t.id === activeTaskId);
      if (activeTask !== undefined) {
        if (selectedTasks.length >= MAX_RETURNED_TASKS) {
          selectedTasks = [activeTask, ...selectedTasks.slice(1)];
        } else {
          selectedTasks = [activeTask, ...selectedTasks];
        }
      }
    }

    const metricTaskIds = selectedTasks.map((t) => t.id);
    const metrics = engine.getExecutionMetrics(operatorSubject, metricTaskIds);

    const taskViews: ControlCenterTaskView[] = selectedTasks.map((task) =>
      buildBoundedTaskView(task, maxTaskPreviewBytes, true),
    );
    const events: Event[] = recordedEvents.slice();
    let omittedTaskCount = Math.max(0, allTasks.length - taskViews.length);

    const liveCapability = computeLiveCapability({
      platform,
      liveSmokeEnabled,
      liveSmokeBridgeEnabled,
      wslRuntimeProbe: currentWslRuntimeProbe,
      hasLiveProvider: liveProviderId !== null,
      liveContainment: getLiveContainmentState(),
      liveStartInProgress,
    });

    const assemble = (
      currentTasks: readonly ControlCenterTaskView[],
      currentEvents: readonly Event[],
      currentOmitted: number,
    ): ControlCenterStateResponse =>
      Object.freeze({
        mode: "local",
        workspace: workspaceLabel,
        liveCapability,
        executionState,
        providers,
        agents,
        tasks: currentTasks,
        omittedTaskCount: currentOmitted,
        metrics,
        events: currentEvents,
      });

    let response = assemble(taskViews, events, omittedTaskCount);
    const fits = (candidate: ControlCenterStateResponse): boolean =>
      Buffer.byteLength(JSON.stringify(candidate), "utf8") <= maxResponseBytes;

    // 1. Trim oldest non-active tasks first while preserving the active task and newest task.
    const newestTaskId =
      taskViews.length > 0 ? taskViews[taskViews.length - 1]!.task.id : undefined;
    while (!fits(response) && taskViews.length > 1) {
      const dropIndex = taskViews.findIndex(
        (entry) =>
          entry.task.id !== activeTaskId && entry.task.id !== newestTaskId,
      );
      if (dropIndex === -1) {
        break;
      }
      taskViews.splice(dropIndex, 1);
      omittedTaskCount += 1;
      response = assemble(taskViews, events, omittedTaskCount);
    }

    // 2. Trim oldest events before dropping the newest/active task.
    while (!fits(response) && events.length > 0) {
      const dropCount = Math.max(1, Math.ceil(events.length / 4));
      events.splice(0, dropCount);
      response = assemble(taskViews, events, omittedTaskCount);
    }

    // 3. If still over budget, drop non-active task(s) so only the active task remains.
    while (!fits(response) && taskViews.length > 0) {
      const dropIndex = taskViews.findIndex(
        (entry) => entry.task.id !== activeTaskId,
      );
      if (dropIndex === -1) {
        break;
      }
      taskViews.splice(dropIndex, 1);
      omittedTaskCount += 1;
      response = assemble(taskViews, events, omittedTaskCount);
    }

    // 4. If a single remaining task still exceeds budget, shrink its preview aggressively.
    if (!fits(response) && taskViews.length === 1) {
      const sole = taskViews[0]!;
      const shrunk = buildBoundedTaskView(sole.task, 128, false);
      taskViews[0] = shrunk;
      response = assemble(taskViews, events, omittedTaskCount);
    }

    return response;
  }

  function serveLocalIndexHtml(res: ServerResponse): void {
    const htmlPath = path.join(dashboardDir, "index.html");
    const rawHtml = readFileSync(htmlPath, "utf8");
    const localConfig = JSON.stringify({
      mode: "local",
      apiBase: "/api",
      authToken,
      csrfToken,
    }).replace(/</g, "\\u003c");

    const injected = rawHtml
      .replace(
        '<link rel="stylesheet" href="./styles/dashboard.css">',
        '<link rel="stylesheet" href="./styles/dashboard.css">\n  <link rel="stylesheet" href="./styles/local.css">',
      )
      .replace(
        '<script type="module" src="./src/main.js"></script>',
        `<script type="application/json" id="uao-local-config">${localConfig}</script>\n  <script type="module" src="./src/local-main.js"></script>`,
      );

    const bytes = Buffer.byteLength(injected, "utf8");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": String(bytes),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
    });
    res.end(injected);
  }

  function serveStaticAsset(pathname: string, res: ServerResponse): boolean {
    const entry = STATIC_ASSET_ALLOWLIST.get(pathname);
    if (!entry) {
      return false;
    }
    const filePath = path.join(dashboardDir, entry.relPath);
    const content = readFileSync(filePath);
    res.writeHead(200, {
      "Content-Type": entry.contentType,
      "Content-Length": String(content.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    });
    res.end(content);
    return true;
  }

  async function kickOffTaskStart(
    taskId: TaskId,
    timeoutMs?: number,
  ): Promise<
    | { readonly state: "running"; readonly task: Task | undefined }
    | { readonly state: "settled"; readonly result: TaskResult; readonly task: Task | undefined }
  > {
    const startPromise = engine.startTask(
      operatorSubject,
      taskId,
      timeoutMs !== undefined ? { timeoutMs } : undefined,
    );
    // Attach a handler so background rejections never become unhandled rejections.
    const safeOutcome = startPromise.then(
      (result) => ({ kind: "settled" as const, result }),
      (error: unknown) => ({ kind: "rejected" as const, error }),
    );

    const raceResult = await Promise.race([
      safeOutcome,
      new Promise<{ readonly kind: "pending" }>((resolve) =>
        setImmediate(() => resolve({ kind: "pending" })),
      ),
    ]);

    if (raceResult.kind === "rejected") {
      throw raceResult.error;
    }
    if (raceResult.kind === "settled") {
      let updatedTask: Task | undefined;
      try {
        updatedTask = engine.getTask(operatorSubject, taskId);
      } catch {
        updatedTask = undefined;
      }
      return {
        state: "settled",
        result: raceResult.result,
        task: updatedTask,
      };
    }

    let runningTask: Task | undefined;
    try {
      runningTask = engine.getTask(operatorSubject, taskId);
    } catch {
      runningTask = undefined;
    }
    return { state: "running", task: runningTask };
  }

  function getLiveContainmentState(): LiveProviderContainmentState | null {
    return liveContainmentProvider?.containmentState ?? null;
  }

  function isLiveExecutionUnresolved(): boolean {
    const containment = getLiveContainmentState();
    return (
      liveStartInProgress ||
      (containment !== null && (containment.inFlight || containment.unsettled))
    );
  }

  function isLiveProviderId(providerId: ProviderId): boolean {
    return (
      liveProviderIds.has(providerId) ||
      providerProvenance.get(providerId) === "real"
    );
  }

  async function refreshWslRuntimeProbeIfConfigured(): Promise<void> {
    if (!liveSmokeBridgeEnabled || probeWslRuntime === null) {
      return;
    }
    try {
      currentWslRuntimeProbe = await probeWslRuntime();
    } catch {
      currentWslRuntimeProbe = Object.freeze({
        available: false,
        checkedAt: new Date().toISOString(),
        reason: "WSL2 runtime isolation re-verification failed.",
        checks: Object.freeze({
          wslBinaryPresent: false,
          userIsUaosmoke: false,
          notRoot: false,
          runtimeDirPresent: false,
          smokeScriptPresent: false,
          agyExecutablePresent: false,
          windowsDrivesUnmounted: false,
          wslInteropDisabled: false,
        }),
      });
    }
  }

  function verifyOrdinaryAgentAllowed(
    agentId: AgentId,
    res: ServerResponse,
  ): boolean {
    if (agentId === LIVE_SMOKE_AGENT_ID) {
      sendError(
        res,
        403,
        "live_authorization_required",
        "Live Antigravity agent cannot be invoked through ordinary task routes. Use the authorized live smoke flow.",
      );
      return false;
    }

    // Never swallow PermissionDeniedError: unreadable agent or provider identity
    // must be rejected conservatively rather than bypassing live-execution controls.
    const targetAgent = engine.agentRegistry.get(operatorSubject, agentId);
    if (targetAgent === undefined) {
      sendError(res, 404, "not_found", `Unknown agent: ${agentId}`);
      return false;
    }
    if (!targetAgent.enabled) {
      sendError(res, 409, "invalid_state", `Agent is disabled: ${agentId}`);
      return false;
    }

    const targetProvider = engine.providerRegistry.get(
      operatorSubject,
      targetAgent.providerId,
    );
    if (targetProvider === undefined) {
      sendError(
        res,
        403,
        "live_authorization_required",
        "Unable to verify provider identity for agent; execution denied conservatively.",
      );
      return false;
    }

    if (isLiveProviderId(targetAgent.providerId)) {
      sendError(
        res,
        403,
        "live_authorization_required",
        "Agents backed by a live provider require the authorized live smoke flow.",
      );
      return false;
    }

    return true;
  }

  function validateLiveAvailability(
    res: ServerResponse,
    options: { readonly ignoreLiveStartInProgress?: boolean } = {},
  ): boolean {
    const containment = getLiveContainmentState();
    const unresolved =
      (!options.ignoreLiveStartInProgress && liveStartInProgress) ||
      (containment !== null && (containment.inFlight || containment.unsettled));
    if (unresolved) {
      pendingLiveConfirmation = null;
      sendError(
        res,
        409,
        "live_execution_unsettled",
        containment?.reason ??
          "Live execution is blocked while a previous live execution remains active or unsettled.",
      );
      return false;
    }
    if (!liveSmokeBridgeEnabled && platform === "win32") {
      sendError(
        res,
        403,
        "windows_isolation_blocked",
        "Native Windows live execution is blocked by insufficient isolation. Enable the isolated WSL2 uaosmoke bridge explicitly on host startup.",
      );
      return false;
    }
    if (!liveSmokeBridgeEnabled && !liveSmokeEnabled) {
      sendError(
        res,
        403,
        "live_not_authorized",
        "Live smoke route is disabled by host configuration.",
      );
      return false;
    }
    if (
      liveSmokeBridgeEnabled &&
      !isValidPositiveRuntimeProbe(currentWslRuntimeProbe)
    ) {
      pendingLiveConfirmation = null;
      sendError(
        res,
        503,
        "live_runtime_unavailable",
        currentWslRuntimeProbe?.reason ??
          "Isolated WSL2 runtime probe is missing, incomplete, or failed positive verification.",
      );
      return false;
    }
    if (liveProviderId === null) {
      sendError(
        res,
        501,
        "live_runner_not_configured",
        "No isolated live smoke provider is wired to this host instance.",
      );
      return false;
    }
    return true;
  }

  async function handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    if (!validateBoundaryHeaders(req, res)) {
      return;
    }

    const method = (req.method ?? "GET").toUpperCase();
    let pathname: string;
    try {
      const urlHost = host === "::1" ? "[::1]" : host;
      const parsedUrl = new URL(req.url ?? "/", `http://${urlHost}`);
      pathname = parsedUrl.pathname;
    } catch {
      sendError(res, 400, "invalid_url", "Malformed request URL.");
      return;
    }

    // Static dashboard shell & allowlisted frontend modules
    if (!pathname.startsWith("/api/") && pathname !== "/api") {
      if (method !== "GET") {
        sendError(res, 405, "method_not_allowed", "Method not allowed.");
        return;
      }
      if (pathname === "/" || pathname === "/index.html") {
        serveLocalIndexHtml(res);
        return;
      }
      if (serveStaticAsset(pathname, res)) {
        return;
      }
      sendError(res, 404, "not_found", "Resource not found.");
      return;
    }

    // API routes require host-generated authentication.
    const isMutation = method !== "GET" && method !== "HEAD";
    if (!validateApiAuth(req, res, isMutation)) {
      return;
    }

    try {
      if (method === "GET" && pathname === "/api/state") {
        sendJson(res, 200, buildStateResponse(), maxResponseBytes);
        return;
      }

      if (method === "POST" && pathname === "/api/tasks") {
        const body = await readJsonBody(req);
        const allowedKeys = new Set([
          "agentId",
          "description",
          "priority",
          "autoStart",
        ]);
        for (const key of Object.keys(body)) {
          if (!allowedKeys.has(key)) {
            sendError(
              res,
              400,
              "invalid_request",
              `Unexpected field: ${key}`,
            );
            return;
          }
        }

        const agentId = body["agentId"];
        const description = body["description"];
        const priority = body["priority"] ?? "normal";
        const autoStart = body["autoStart"] ?? false;

        if (typeof agentId !== "string" || agentId.trim().length === 0) {
          sendError(res, 400, "invalid_request", "agentId must be a non-empty string.");
          return;
        }
        if (
          typeof description !== "string" ||
          description.trim().length === 0 ||
          description.length > MAX_DESCRIPTION_LENGTH
        ) {
          sendError(
            res,
            400,
            "invalid_request",
            `description must be 1..${MAX_DESCRIPTION_LENGTH} characters.`,
          );
          return;
        }
        if (priority !== "low" && priority !== "normal" && priority !== "high") {
          sendError(
            res,
            400,
            "invalid_request",
            "priority must be low, normal, or high.",
          );
          return;
        }
        if (typeof autoStart !== "boolean") {
          sendError(res, 400, "invalid_request", "autoStart must be a boolean.");
          return;
        }

        // Never allow ordinary task creation to bypass the live authorization path,
        // and never swallow PermissionDeniedError when verifying agent/provider identity.
        if (!verifyOrdinaryAgentAllowed(agentId, res)) {
          return;
        }

        if (autoStart) {
          if (isLiveExecutionUnresolved()) {
            sendError(
              res,
              409,
              "live_execution_unsettled",
              "Cannot auto-start tasks while a live execution remains active or unsettled.",
            );
            return;
          }
          const execState = engine.getExecutionState(operatorSubject);
          if (execState.busy) {
            sendError(
              res,
              409,
              "engine_busy",
              "TaskEngine is currently busy; cannot create and auto-start a new task.",
            );
            return;
          }
        }

        const created = engine.createTask(operatorSubject, {
          description: description.trim(),
          priority,
        });
        const queued = engine.queueTask(operatorSubject, created.id, agentId);

        if (autoStart) {
          const started = await kickOffTaskStart(queued.id);
          const bounded =
            started.state === "settled"
              ? boundTaskResult(started.result, maxTaskPreviewBytes)
              : null;
          sendJson(
            res,
            201,
            {
              task: started.task ?? queued,
              started: true,
              ...(bounded !== null
                ? {
                    result: bounded.result,
                    previewTruncated: bounded.previewTruncated,
                  }
                : {}),
            },
            maxResponseBytes,
          );
          return;
        }

        sendJson(res, 201, { task: queued, started: false }, maxResponseBytes);
        return;
      }

      const startMatch = /^\/api\/tasks\/([A-Za-z0-9._-]+)\/start$/.exec(pathname);
      if (method === "POST" && startMatch !== null) {
        const taskId = startMatch[1]!;
        const body = await readJsonBody(req);
        if (Object.keys(body).length > 0) {
          sendError(res, 400, "invalid_request", "Unexpected fields in start request.");
          return;
        }
        if (isLiveExecutionUnresolved()) {
          sendError(
            res,
            409,
            "live_execution_unsettled",
            "Cannot start tasks while a live execution remains active or unsettled.",
          );
          return;
        }
        // Verify task and agent/provider identity conservatively before starting.
        const existingTask = engine.getTask(operatorSubject, taskId);
        if (existingTask === undefined) {
          sendError(res, 404, "not_found", `Task not found: ${taskId}`);
          return;
        }
        if (
          existingTask.assignedAgentId === undefined ||
          existingTask.assignedAgentId === null
        ) {
          sendError(
            res,
            409,
            "invalid_state",
            "Task has no assigned agent and cannot be started.",
          );
          return;
        }
        if (!verifyOrdinaryAgentAllowed(existingTask.assignedAgentId, res)) {
          return;
        }
        const outcome = await kickOffTaskStart(taskId);
        const bounded =
          outcome.state === "settled"
            ? boundTaskResult(outcome.result, maxTaskPreviewBytes)
            : null;
        sendJson(
          res,
          outcome.state === "settled" ? 200 : 202,
          {
            task: outcome.task ?? null,
            started: true,
            ...(bounded !== null
              ? {
                  result: bounded.result,
                  previewTruncated: bounded.previewTruncated,
                }
              : {}),
          },
          maxResponseBytes,
        );
        return;
      }

      const cancelMatch = /^\/api\/tasks\/([A-Za-z0-9._-]+)\/cancel$/.exec(pathname);
      if (method === "POST" && cancelMatch !== null) {
        const taskId = cancelMatch[1]!;
        const body = await readJsonBody(req);
        if (Object.keys(body).length > 0) {
          sendError(res, 400, "invalid_request", "Unexpected fields in cancel request.");
          return;
        }
        const cancelled = engine.cancelTask(operatorSubject, taskId);
        sendJson(res, 200, { task: cancelled }, maxResponseBytes);
        return;
      }

      if (method === "POST" && pathname === "/api/execution/recover") {
        const body = await readJsonBody(req);
        if (Object.keys(body).length > 0) {
          sendError(res, 400, "invalid_request", "Unexpected fields in recover request.");
          return;
        }
        if (isLiveExecutionUnresolved()) {
          sendError(
            res,
            409,
            "live_settlement_unconfirmed",
            "Execution slot recovery is blocked while live process settlement remains unconfirmed.",
          );
          return;
        }
        // Never swallow PermissionDeniedError when inspecting draining task/agent/provider identity,
        // and block recovery of any real provider whose termination is not confirmed.
        const execState = engine.getExecutionState(operatorSubject);
        if (execState.phase === "draining" && !execState.providerSettled) {
          if (execState.taskId === undefined) {
            sendError(
              res,
              403,
              "permission_denied",
              "Operation denied by PermissionEngine.",
            );
            return;
          }
          const drainingTask = engine.getTask(operatorSubject, execState.taskId);
          if (drainingTask?.assignedAgentId === undefined) {
            sendError(
              res,
              409,
              "live_settlement_unconfirmed",
              "Unable to verify draining task provider termination before execution slot recovery.",
            );
            return;
          }
          const drainingAgent = engine.agentRegistry.get(
            operatorSubject,
            drainingTask.assignedAgentId,
          );
          if (drainingAgent === undefined) {
            sendError(
              res,
              409,
              "live_settlement_unconfirmed",
              "Unable to verify draining agent identity before execution slot recovery.",
            );
            return;
          }
          const drainingProvider = engine.providerRegistry.get(
            operatorSubject,
            drainingAgent.providerId,
          );
          if (drainingProvider === undefined) {
            sendError(
              res,
              409,
              "live_settlement_unconfirmed",
              "Unable to verify draining provider identity before execution slot recovery.",
            );
            return;
          }
          if (isLiveProviderId(drainingAgent.providerId)) {
            sendError(
              res,
              409,
              "live_settlement_unconfirmed",
              "Execution slot recovery is blocked while real provider termination remains unconfirmed.",
            );
            return;
          }
        }
        const recovery = engine.recoverExecutionSlot(operatorSubject);
        sendJson(res, 200, { recovery }, maxResponseBytes);
        return;
      }

      if (method === "POST" && pathname === "/api/live/smoke/prepare") {
        const body = await readJsonBody(req);
        if (Object.keys(body).length > 0) {
          sendError(res, 400, "invalid_request", "Unexpected fields in prepare request.");
          return;
        }
        if (isLiveExecutionUnresolved()) {
          pendingLiveConfirmation = null;
          sendError(
            res,
            409,
            "live_execution_unsettled",
            getLiveContainmentState()?.reason ??
              "Cannot prepare a live smoke run while a previous live execution remains active or unsettled.",
          );
          return;
        }
        await refreshWslRuntimeProbeIfConfigured();
        if (!validateLiveAvailability(res)) {
          return;
        }
        const execState = engine.getExecutionState(operatorSubject);
        if (execState.busy || isLiveExecutionUnresolved()) {
          sendError(
            res,
            409,
            "engine_busy",
            "TaskEngine execution slot is busy; cannot prepare a live smoke run.",
          );
          return;
        }
        const token = randomBytes(16).toString("hex");
        const expiresAt = Date.now() + LIVE_SMOKE_CONFIRMATION_TTL_MS;
        pendingLiveConfirmation = Object.freeze({ token, expiresAt });
        sendJson(
          res,
          200,
          {
            confirmationToken: token,
            approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
            requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
            expiresAt: new Date(expiresAt).toISOString(),
          },
          maxResponseBytes,
        );
        return;
      }

      if (method === "POST" && pathname === "/api/live/smoke") {
        const body = await readJsonBody(req);
        const allowedKeys = new Set([
          "authorizeLiveExecution",
          "confirmation",
          "confirmationToken",
        ]);
        for (const key of Object.keys(body)) {
          if (!allowedKeys.has(key)) {
            sendError(
              res,
              400,
              "invalid_request",
              `Unexpected field: ${key}`,
            );
            return;
          }
        }

        if (!validateLiveAvailability(res)) {
          return;
        }

        const providedToken = body["confirmationToken"];
        if (
          body["authorizeLiveExecution"] !== true ||
          body["confirmation"] !== LIVE_SMOKE_CONFIRMATION_PHRASE ||
          typeof providedToken !== "string" ||
          providedToken.length === 0
        ) {
          sendError(
            res,
            403,
            "live_confirmation_required",
            `Explicit per-execution authorization and single-use confirmation token are required (confirmation: ${LIVE_SMOKE_CONFIRMATION_PHRASE}).`,
          );
          return;
        }

        // Validate and immediately consume the single-use confirmation token atomically
        // before any asynchronous work so concurrent submissions cannot reuse it.
        const currentPending = pendingLiveConfirmation;
        if (
          currentPending === null ||
          Date.now() > currentPending.expiresAt ||
          !safeTokenEqual(providedToken, currentPending.token)
        ) {
          sendError(
            res,
            403,
            "live_confirmation_invalid",
            "Confirmation token is missing, expired, or already used. Prepare a new confirmation.",
          );
          return;
        }
        pendingLiveConfirmation = null;

        // Route through TaskEngine's single-slot lifecycle; never run concurrently.
        const execStateBefore = engine.getExecutionState(operatorSubject);
        if (execStateBefore.busy || isLiveExecutionUnresolved()) {
          sendError(
            res,
            409,
            "engine_busy",
            "TaskEngine execution slot is busy or draining; concurrent live execution is denied.",
          );
          return;
        }

        liveStartInProgress = true;
        try {
          await refreshWslRuntimeProbeIfConfigured();
          if (
            !validateLiveAvailability(res, {
              ignoreLiveStartInProgress: true,
            })
          ) {
            return;
          }
          const execStateAfterProbe = engine.getExecutionState(operatorSubject);
          if (execStateAfterProbe.busy) {
            sendError(
              res,
              409,
              "engine_busy",
              "TaskEngine execution slot became busy during preflight; live execution denied.",
            );
            return;
          }

          const created = engine.createTask(operatorSubject, {
            description: APPROVED_LIVE_SMOKE_PROMPT,
            priority: "high",
          });
          const queued = engine.queueTask(
            operatorSubject,
            created.id,
            LIVE_SMOKE_AGENT_ID,
          );
          let outcome:
            | { readonly state: "running"; readonly task: Task | undefined }
            | {
                readonly state: "settled";
                readonly result: TaskResult;
                readonly task: Task | undefined;
              };
          try {
            outcome = await kickOffTaskStart(queued.id, liveSmokeTimeoutMs);
          } catch (dispatchErr) {
            // Never leave an orphaned queued live task behind if dispatch fails.
            try {
              engine.cancelTask(operatorSubject, queued.id);
            } catch {
              // Best-effort cleanup if task already transitioned.
            }
            throw dispatchErr;
          }
          const liveExecution =
            wslSmokeProvider?.getExecutionForTask(queued.id) ?? null;

          if (outcome.state === "running") {
            sendJson(
              res,
              202,
              {
                ok: true,
                started: true,
                task: outcome.task ?? queued,
                liveExecution,
              },
              maxResponseBytes,
            );
            return;
          }

          const ok = outcome.result.status === "succeeded";
          const bounded = boundTaskResult(outcome.result, maxTaskPreviewBytes);
          sendJson(
            res,
            ok ? 200 : 502,
            {
              ok,
              started: true,
              task: outcome.task ?? queued,
              result: bounded.result,
              previewTruncated: bounded.previewTruncated,
              liveExecution,
            },
            maxResponseBytes,
          );
          return;
        } finally {
          liveStartInProgress = false;
        }
      }

      sendError(res, 404, "not_found", "API route not found.");
    } catch (err) {
      const mapped = mapCoreError(err);
      sendError(res, mapped.statusCode, mapped.code, mapped.message);
    }
  }

  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  return {
    engine,
    get address(): ControlCenterAddress | null {
      return boundAddress;
    },
    start(): Promise<ControlCenterAddress> {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(requestedPort, host, () => {
          server.off("error", reject);
          const addr = server.address();
          if (!addr || typeof addr === "string") {
            reject(new Error("Unable to determine bound control center address."));
            return;
          }
          updateAllowedHostsAndOrigins(addr.port);
          const displayHost = host === "::1" ? "[::1]" : host;
          boundAddress = Object.freeze({
            host,
            port: addr.port,
            url: `http://${displayHost}:${addr.port}/`,
          });
          resolve(boundAddress);
        });
      });
    },
    stop(): Promise<void> {
      if (unsubscribeEvents) {
        unsubscribeEvents();
        unsubscribeEvents = null;
      }
      return new Promise((resolve, reject) => {
        if (!server.listening) {
          boundAddress = null;
          resolve();
          return;
        }
        server.close((err) => {
          boundAddress = null;
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });
    },
    getAuthHeaders(): Readonly<Record<string, string>> {
      return Object.freeze({
        Authorization: `Bearer ${authToken}`,
        "X-UAO-CSRF": csrfToken,
      });
    },
  };
}
