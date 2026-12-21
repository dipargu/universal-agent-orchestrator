import { isForbiddenKey, isPlainObject } from "../../core/runtime.js";

export const ACP_PROTOCOL_VERSION = 1;
export const JSONRPC_VERSION = "2.0";

export const JSONRPC_ERROR_INVALID_REQUEST = -32600;
export const JSONRPC_ERROR_METHOD_NOT_FOUND = -32601;

export const DEFAULT_MAX_MESSAGE_BYTES = 262_144;
export const MAX_MESSAGE_BYTES_LIMIT = 4_194_304;
export const DEFAULT_MAX_OUTGOING_QUEUE_BYTES = 262_144;
export const DEFAULT_MAX_PENDING_REQUESTS = 16;
export const MAX_PENDING_REQUESTS_LIMIT = 64;
export const DEFAULT_MAX_STDERR_BYTES = 16_384;

export const ACP_STOP_REASONS = Object.freeze([
  "end_turn",
  "max_tokens",
  "max_turn_requests",
  "refusal",
  "cancelled",
] as const);

export type AcpStopReason = (typeof ACP_STOP_REASONS)[number];

const ACP_STOP_REASON_SET: ReadonlySet<string> = new Set(ACP_STOP_REASONS);

const MAX_OBJECT_DEPTH = 32;

export type JsonRpcId = number | string;

export interface JsonRpcErrorObject {
  readonly code: number;
  readonly message: string;
  readonly data?: unknown;
}

export interface AcpJsonRpcRequest {
  readonly kind: "request";
  readonly id: JsonRpcId;
  readonly method: string;
  readonly params?: unknown;
}

export interface AcpJsonRpcNotification {
  readonly kind: "notification";
  readonly method: string;
  readonly params?: unknown;
}

export interface AcpJsonRpcResponse {
  readonly kind: "response";
  readonly id: JsonRpcId;
  readonly result?: unknown;
  readonly error?: JsonRpcErrorObject;
}

export type AcpParsedMessage =
  | AcpJsonRpcRequest
  | AcpJsonRpcNotification
  | AcpJsonRpcResponse;

export interface AcpInitializeResult {
  readonly protocolVersion: number;
  readonly agentCapabilities?: Readonly<Record<string, unknown>>;
  readonly agentInfo?: {
    readonly name?: string;
    readonly title?: string;
    readonly version?: string;
  };
}

export interface AcpNewSessionResult {
  readonly sessionId: string;
}

export interface AcpPromptResult {
  readonly stopReason: AcpStopReason;
}

export interface AcpPermissionContext {
  readonly activeSessionId: string | undefined;
  readonly turnActive: boolean;
  readonly turnCancelled: boolean;
}

export type AcpPermissionOutcome =
  | { readonly outcome: "selected"; readonly optionId: string }
  | { readonly outcome: "cancelled" };

export class AcpProtocolError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "AcpProtocolError";
    this.code = code;
  }
}

function assertNoForbiddenKeys(value: unknown, depth = 0): void {
  if (depth > MAX_OBJECT_DEPTH) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP JSON-RPC message exceeds maximum nesting depth.",
    );
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoForbiddenKeys(item, depth + 1);
    }
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const key of Object.keys(value)) {
      if (isForbiddenKey(key)) {
        throw new AcpProtocolError(
          "acp_malformed_message",
          `ACP JSON-RPC message contains forbidden key: ${key}`,
        );
      }
      assertNoForbiddenKeys(
        (value as Record<string, unknown>)[key],
        depth + 1,
      );
    }
  }
}

function isValidJsonRpcId(value: unknown): value is JsonRpcId {
  if (typeof value === "number") {
    return Number.isSafeInteger(value);
  }
  return typeof value === "string" && value.length > 0 && value.length <= 256;
}

function parseJsonRpcError(value: unknown): JsonRpcErrorObject {
  if (!isPlainObject(value)) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP JSON-RPC error field must be an object.",
    );
  }
  const code = value["code"];
  const message = value["message"];
  if (
    typeof code !== "number" ||
    !Number.isSafeInteger(code) ||
    typeof message !== "string"
  ) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP JSON-RPC error must contain integer code and string message.",
    );
  }
  return Object.freeze({
    code,
    message,
    ...(Object.prototype.hasOwnProperty.call(value, "data")
      ? { data: value["data"] }
      : {}),
  });
}

/**
 * Serializes a JSON-RPC 2.0 message into a single newline-delimited UTF-8 frame.
 * Enforces ACP stdio framing rules: no embedded raw newlines and bounded byte length.
 */
export function serializeJsonRpcLine(
  message: Readonly<Record<string, unknown>>,
  maxBytes: number,
): Buffer {
  const serialized = JSON.stringify(message);
  if (typeof serialized !== "string") {
    throw new AcpProtocolError(
      "acp_serialization_error",
      "Unable to serialize ACP JSON-RPC message.",
    );
  }
  if (serialized.includes("\n") || serialized.includes("\r")) {
    throw new AcpProtocolError(
      "acp_serialization_error",
      "ACP JSON-RPC message must not contain raw newline characters.",
    );
  }
  const frame = Buffer.from(`${serialized}\n`, "utf8");
  if (frame.byteLength > maxBytes) {
    throw new AcpProtocolError(
      "acp_message_too_large",
      `Outgoing ACP message exceeds limit of ${maxBytes} bytes.`,
    );
  }
  return frame;
}

/** Parses and validates a single newline-delimited JSON-RPC 2.0 frame. */
export function parseJsonRpcLine(line: string): AcpParsedMessage {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP message is not valid JSON.",
    );
  }
  if (!isPlainObject(parsed)) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP JSON-RPC message must be a JSON object.",
    );
  }
  assertNoForbiddenKeys(parsed);

  if (parsed["jsonrpc"] !== JSONRPC_VERSION) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP message must specify jsonrpc version 2.0.",
    );
  }

  const hasId = Object.prototype.hasOwnProperty.call(parsed, "id");
  const hasMethod = Object.prototype.hasOwnProperty.call(parsed, "method");
  const hasResult = Object.prototype.hasOwnProperty.call(parsed, "result");
  const hasError = Object.prototype.hasOwnProperty.call(parsed, "error");

  if (hasMethod) {
    const method = parsed["method"];
    if (typeof method !== "string" || method.trim().length === 0) {
      throw new AcpProtocolError(
        "acp_malformed_message",
        "ACP JSON-RPC method must be a non-empty string.",
      );
    }
    if (hasResult || hasError) {
      throw new AcpProtocolError(
        "acp_malformed_message",
        "ACP JSON-RPC request/notification must not include result or error.",
      );
    }
    const params = Object.prototype.hasOwnProperty.call(parsed, "params")
      ? parsed["params"]
      : undefined;
    if (hasId) {
      const id = parsed["id"];
      if (!isValidJsonRpcId(id)) {
        throw new AcpProtocolError(
          "acp_malformed_message",
          "ACP JSON-RPC request id must be a safe integer or non-empty string.",
        );
      }
      return Object.freeze({
        kind: "request",
        id,
        method,
        ...(params !== undefined ? { params } : {}),
      });
    }
    return Object.freeze({
      kind: "notification",
      method,
      ...(params !== undefined ? { params } : {}),
    });
  }

  if (!hasId || !isValidJsonRpcId(parsed["id"])) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP JSON-RPC response must include a valid id.",
    );
  }
  if (hasResult === hasError) {
    throw new AcpProtocolError(
      "acp_malformed_message",
      "ACP JSON-RPC response must include exactly one of result or error.",
    );
  }
  if (hasError) {
    return Object.freeze({
      kind: "response",
      id: parsed["id"],
      error: parseJsonRpcError(parsed["error"]),
    });
  }
  return Object.freeze({
    kind: "response",
    id: parsed["id"],
    result: parsed["result"],
  });
}

/** Validates an ACP `initialize` response and enforces supported protocol version. */
export function validateInitializeResult(value: unknown): AcpInitializeResult {
  if (!isPlainObject(value)) {
    throw new AcpProtocolError(
      "acp_invalid_initialize",
      "ACP initialize response must be an object.",
    );
  }
  const version = value["protocolVersion"];
  if (typeof version !== "number" || !Number.isSafeInteger(version)) {
    throw new AcpProtocolError(
      "acp_invalid_initialize",
      "ACP initialize response must include an integer protocolVersion.",
    );
  }
  if (version !== ACP_PROTOCOL_VERSION) {
    throw new AcpProtocolError(
      "acp_incompatible_protocol_version",
      `Unsupported ACP protocolVersion: ${version} (expected ${ACP_PROTOCOL_VERSION}).`,
    );
  }

  const rawCapabilities = value["agentCapabilities"];
  let agentCapabilities: Readonly<Record<string, unknown>> | undefined;
  if (rawCapabilities !== undefined) {
    if (!isPlainObject(rawCapabilities)) {
      throw new AcpProtocolError(
        "acp_invalid_initialize",
        "ACP agentCapabilities must be an object when present.",
      );
    }
    agentCapabilities = Object.freeze({ ...rawCapabilities });
  }

  const rawInfo = value["agentInfo"];
  let agentInfo: AcpInitializeResult["agentInfo"];
  if (rawInfo !== undefined) {
    if (!isPlainObject(rawInfo)) {
      throw new AcpProtocolError(
        "acp_invalid_initialize",
        "ACP agentInfo must be an object when present.",
      );
    }
    const name = typeof rawInfo["name"] === "string" ? rawInfo["name"] : undefined;
    const title = typeof rawInfo["title"] === "string" ? rawInfo["title"] : undefined;
    const infoVersion =
      typeof rawInfo["version"] === "string" ? rawInfo["version"] : undefined;
    agentInfo = Object.freeze({
      ...(name !== undefined ? { name } : {}),
      ...(title !== undefined ? { title } : {}),
      ...(infoVersion !== undefined ? { version: infoVersion } : {}),
    });
  }

  return Object.freeze({
    protocolVersion: version,
    ...(agentCapabilities !== undefined ? { agentCapabilities } : {}),
    ...(agentInfo !== undefined ? { agentInfo } : {}),
  });
}

/** Validates an ACP `session/new` response. */
export function validateNewSessionResult(value: unknown): AcpNewSessionResult {
  if (!isPlainObject(value)) {
    throw new AcpProtocolError(
      "acp_invalid_session",
      "ACP session/new response must be an object.",
    );
  }
  const sessionId = value["sessionId"];
  if (typeof sessionId !== "string" || sessionId.trim().length === 0) {
    throw new AcpProtocolError(
      "acp_invalid_session",
      "ACP session/new response must include a non-empty sessionId.",
    );
  }
  return Object.freeze({ sessionId });
}

/** Validates an ACP `session/prompt` response against supported ACP stop reasons. */
export function validatePromptResult(value: unknown): AcpPromptResult {
  if (!isPlainObject(value)) {
    throw new AcpProtocolError(
      "acp_invalid_prompt_result",
      "ACP session/prompt response must be an object.",
    );
  }
  const stopReason = value["stopReason"];
  if (typeof stopReason !== "string" || !ACP_STOP_REASON_SET.has(stopReason)) {
    throw new AcpProtocolError(
      "acp_invalid_prompt_result",
      "ACP session/prompt response contains an unsupported stopReason.",
    );
  }
  return Object.freeze({ stopReason: stopReason as AcpStopReason });
}

/**
 * Extracts text from an ACP `session/update` notification for the active session.
 * Returns `matchedSession: false` for malformed or unrelated session updates.
 */
export function extractSessionUpdateText(
  params: unknown,
  expectedSessionId: string,
): { readonly matchedSession: boolean; readonly text?: string } {
  if (!isPlainObject(params)) {
    return { matchedSession: false };
  }
  if (params["sessionId"] !== expectedSessionId) {
    return { matchedSession: false };
  }
  const update = params["update"];
  if (!isPlainObject(update)) {
    return { matchedSession: true };
  }
  if (update["sessionUpdate"] !== "agent_message_chunk") {
    return { matchedSession: true };
  }
  const content = update["content"];
  if (!isPlainObject(content)) {
    return { matchedSession: true };
  }
  if (content["type"] === "text" && typeof content["text"] === "string") {
    return { matchedSession: true, text: content["text"] };
  }
  return { matchedSession: true };
}

/**
 * Fail-closed handler for `session/request_permission`.
 * Validates active session/turn and option integrity; selects `reject_once`
 * only when unambiguous and the turn is active, otherwise returns `cancelled`.
 */
export function buildPermissionDenialResponse(
  params: unknown,
  context: AcpPermissionContext,
): { readonly outcome: AcpPermissionOutcome } {
  const cancelled = Object.freeze({
    outcome: Object.freeze({
      outcome: "cancelled" as const,
    }),
  });

  if (
    !context.turnActive ||
    context.turnCancelled ||
    context.activeSessionId === undefined
  ) {
    return cancelled;
  }
  if (!isPlainObject(params)) {
    return cancelled;
  }
  if (params["sessionId"] !== context.activeSessionId) {
    return cancelled;
  }
  const options = params["options"];
  if (!Array.isArray(options)) {
    return cancelled;
  }

  const seenIds = new Set<string>();
  const rejectOnceIds: string[] = [];

  for (const option of options) {
    if (!isPlainObject(option)) {
      return cancelled;
    }
    const optionId = option["optionId"];
    const kind = option["kind"];
    if (
      typeof optionId !== "string" ||
      optionId.trim().length === 0 ||
      typeof kind !== "string" ||
      kind.trim().length === 0
    ) {
      return cancelled;
    }
    if (seenIds.has(optionId)) {
      return cancelled;
    }
    seenIds.add(optionId);
    if (kind === "reject_once") {
      rejectOnceIds.push(optionId);
    }
  }

  if (rejectOnceIds.length === 1) {
    return Object.freeze({
      outcome: Object.freeze({
        outcome: "selected",
        optionId: rejectOnceIds[0]!,
      }),
    });
  }

  return cancelled;
}
