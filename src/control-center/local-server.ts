import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MockProvider } from "../adapters/mock-provider.js";
import type {
  Agent,
  Event,
  ExecutionMetrics,
  Policy,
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

export const DEFAULT_CONTROL_CENTER_HOST = "127.0.0.1";
export const DEFAULT_CONTROL_CENTER_PORT = 4173;
export const MAX_REQUEST_BYTES = 16_384;
export const MAX_RESPONSE_BYTES = 512_000;
export const MAX_DESCRIPTION_LENGTH = 2_000;
export const MAX_STORED_EVENTS = 200;
export const MAX_RETURNED_TASKS = 100;

export const APPROVED_LIVE_SMOKE_PROMPT = "Reply with exactly: UAO_ACP_OK";
export const LIVE_SMOKE_CONFIRMATION_PHRASE = "RUN_UAO_ACP_SMOKE";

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
    "/src/dom-utils.js",
    { relPath: "src/dom-utils.js", contentType: "text/javascript; charset=utf-8" },
  ],
  [
    "/src/model.js",
    { relPath: "src/model.js", contentType: "text/javascript; charset=utf-8" },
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

export interface LiveSmokeCapability {
  readonly available: boolean;
  readonly platform: string;
  readonly reason: string;
  readonly approvedPrompt: string;
  readonly requiredConfirmation: string;
  readonly runtimeHint: string;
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
}

export interface ControlCenterStateResponse {
  readonly mode: "local";
  readonly workspace: string;
  readonly liveCapability: LiveSmokeCapability;
  readonly executionState: EngineExecutionState;
  readonly providers: readonly ControlCenterProviderInfo[];
  readonly agents: readonly Agent[];
  readonly tasks: readonly ControlCenterTaskView[];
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
  readonly providerProvenance: ReadonlyMap<ProviderId, ProviderProvenance>;
}

export interface ControlCenterServerOptions {
  readonly host?: string;
  readonly port?: number;
  readonly engine?: TaskEngine;
  readonly operatorSubject?: Subject;
  readonly providerProvenance?: ReadonlyMap<ProviderId, ProviderProvenance>;
  readonly mockDelayMs?: number;
  readonly dashboardDir?: string;
  readonly workspaceLabel?: string;
  readonly liveSmokeEnabled?: boolean;
  readonly liveSmokeRunner?: LiveSmokeRunner;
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
  // Works from both dist/control-center and dist-test/src/control-center.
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

function computeLiveCapability(
  platform: NodeJS.Platform,
  liveSmokeEnabled: boolean,
): LiveSmokeCapability {
  if (platform === "win32") {
    return Object.freeze({
      available: false,
      platform,
      reason:
        "Blocked on native Windows: insufficient OS isolation. Live smoke must run under isolated WSL2 user uaosmoke.",
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint:
        "WSL2 user uaosmoke (/home/uaosmoke/uao-smoke, /usr/local/bin/agy)",
    });
  }
  if (!liveSmokeEnabled) {
    return Object.freeze({
      available: false,
      platform,
      reason:
        "Live smoke execution is disabled by default. Host must explicitly enable it before per-request authorization.",
      approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
      requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
      runtimeHint:
        "WSL2 user uaosmoke (/home/uaosmoke/uao-smoke, /usr/local/bin/agy)",
    });
  }
  return Object.freeze({
    available: true,
    platform,
    reason:
      "Ready for approved fixed text-only smoke task (requires explicit per-request confirmation).",
    approvedPrompt: APPROVED_LIVE_SMOKE_PROMPT,
    requiredConfirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
    runtimeHint:
      "WSL2 user uaosmoke (/home/uaosmoke/uao-smoke, /usr/local/bin/agy)",
  });
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
): void {
  const body = JSON.stringify(payload);
  const bytes = Buffer.byteLength(body, "utf8");
  if (bytes > MAX_RESPONSE_BYTES) {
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
    err instanceof AgentDisabledError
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

  const runtime =
    options.engine !== undefined
      ? {
          engine: options.engine,
          operatorSubject: options.operatorSubject ?? LOCAL_OPERATOR_SUBJECT,
          providerProvenance:
            options.providerProvenance ??
            new Map<ProviderId, ProviderProvenance>(),
        }
      : createDefaultLocalRuntime({
          ...(options.mockDelayMs !== undefined
            ? { mockDelayMs: options.mockDelayMs }
            : {}),
        });

  const engine = runtime.engine;
  const operatorSubject = runtime.operatorSubject;
  const providerProvenance = runtime.providerProvenance;
  const dashboardDir = options.dashboardDir ?? defaultDashboardDir();
  const workspaceLabel = options.workspaceLabel ?? "local / TaskEngine";
  const platform = options.platform ?? process.platform;
  const liveSmokeEnabled = options.liveSmokeEnabled === true;
  const liveSmokeRunner = options.liveSmokeRunner;

  const authToken = options.authToken ?? randomBytes(32).toString("hex");
  const csrfToken = options.csrfToken ?? randomBytes(32).toString("hex");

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
    const recentTasks = allTasks.slice(-MAX_RETURNED_TASKS);
    const taskIds = recentTasks.map((t) => t.id);

    const tasks: ControlCenterTaskView[] = recentTasks.map((task) => {
      let result: TaskResult | null = null;
      let telemetry: TaskTelemetry | null = null;
      try {
        result = engine.getResult(operatorSubject, task.id) ?? null;
      } catch (err) {
        if (!(err instanceof PermissionDeniedError)) {
          throw err;
        }
      }
      try {
        telemetry = engine.getTaskTelemetry(operatorSubject, task.id) ?? null;
      } catch (err) {
        if (!(err instanceof PermissionDeniedError)) {
          throw err;
        }
      }
      return Object.freeze({ task, result, telemetry });
    });

    const metrics = engine.getExecutionMetrics(operatorSubject, taskIds);

    return Object.freeze({
      mode: "local",
      workspace: workspaceLabel,
      liveCapability: computeLiveCapability(platform, liveSmokeEnabled),
      executionState,
      providers,
      agents,
      tasks,
      metrics,
      events: recordedEvents.slice(),
    });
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
  ): Promise<
    | { readonly state: "running"; readonly task: Task | undefined }
    | { readonly state: "settled"; readonly result: TaskResult; readonly task: Task | undefined }
  > {
    const startPromise = engine.startTask(operatorSubject, taskId);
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
      const parsedUrl = new URL(req.url ?? "/", `http://${host}`);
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
        sendJson(res, 200, buildStateResponse());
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

        const created = engine.createTask(operatorSubject, {
          description: description.trim(),
          priority,
        });
        const queued = engine.queueTask(operatorSubject, created.id, agentId);

        if (autoStart) {
          const started = await kickOffTaskStart(queued.id);
          sendJson(res, 201, {
            task: started.task ?? queued,
            started: true,
            ...(started.state === "settled" ? { result: started.result } : {}),
          });
          return;
        }

        sendJson(res, 201, { task: queued, started: false });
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
        const outcome = await kickOffTaskStart(taskId);
        sendJson(res, outcome.state === "settled" ? 200 : 202, {
          task: outcome.task ?? null,
          started: true,
          ...(outcome.state === "settled" ? { result: outcome.result } : {}),
        });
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
        sendJson(res, 200, { task: cancelled });
        return;
      }

      if (method === "POST" && pathname === "/api/live/smoke") {
        const body = await readJsonBody(req);
        const allowedKeys = new Set(["authorizeLiveExecution", "confirmation"]);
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

        if (platform === "win32") {
          sendError(
            res,
            403,
            "windows_isolation_blocked",
            "Native Windows live execution is blocked by insufficient isolation. Use isolated WSL2 user uaosmoke.",
          );
          return;
        }
        if (!liveSmokeEnabled) {
          sendError(
            res,
            403,
            "live_not_authorized",
            "Live smoke route is disabled by host configuration.",
          );
          return;
        }
        if (
          body["authorizeLiveExecution"] !== true ||
          body["confirmation"] !== LIVE_SMOKE_CONFIRMATION_PHRASE
        ) {
          sendError(
            res,
            403,
            "live_confirmation_required",
            `Explicit per-request authorization is required (confirmation: ${LIVE_SMOKE_CONFIRMATION_PHRASE}).`,
          );
          return;
        }
        if (typeof liveSmokeRunner !== "function") {
          sendError(
            res,
            501,
            "live_runner_not_configured",
            "No isolated live smoke runner is wired to this host instance.",
          );
          return;
        }

        const result = await liveSmokeRunner();
        sendJson(res, result.ok ? 200 : 502, {
          ok: result.ok,
          report: result.report,
        });
        return;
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
