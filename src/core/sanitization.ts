import type { TaskError } from "../contracts/index.js";

/** Límite por defecto en caracteres para salidas de proveedor (`TaskResult.output`). */
export const DEFAULT_MAX_OUTPUT_LENGTH = 65_536;

/** Límite superior configurable para salidas de proveedor. */
export const MAX_OUTPUT_LENGTH_LIMIT = 1_048_576;

/** Límite por defecto en caracteres para mensajes de error (`TaskError.message`). */
export const DEFAULT_MAX_ERROR_MESSAGE_LENGTH = 1_024;

/** Límite superior configurable para mensajes de error. */
export const MAX_ERROR_MESSAGE_LENGTH_LIMIT = 16_384;

/** Marcador determinista usado al redactar secretos conocidos. */
export const REDACTED_PLACEHOLDER = "[REDACTED]";

/** Sufijo determinista añadido cuando un texto excede el límite configurado. */
export const TRUNCATED_SUFFIX = "...[truncated]";

const MAX_ERROR_CODE_LENGTH = 128;
const REDACTION_SCAN_MARGIN = 4_096;

interface RedactionRule {
  readonly pattern: RegExp;
  readonly replace: string;
}

/**
 * Reglas lineales (sin cuantificadores anidados) para redactar secretos
 * conocidos y credenciales habituales sin introducir dependencias externas.
 */
const SECRET_REDACTION_RULES: readonly RedactionRule[] = Object.freeze([
  // Bloques PEM de claves privadas (cerrados o truncados).
  {
    pattern:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Credenciales embebidas en URLs (http/https).
  {
    pattern: /(\bhttps?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
    replace: `$1${REDACTED_PLACEHOLDER}:${REDACTED_PLACEHOLDER}@`,
  },
  // Cabeceras Authorization Bearer / Basic.
  {
    pattern: /\b(Bearer|Basic)([ \t]+)[A-Za-z0-9._~+/=-]{8,}/gi,
    replace: `$1$2${REDACTED_PLACEHOLDER}`,
  },
  // JWT (tres segmentos base64url comenzando por eyJ).
  {
    pattern: /\beyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Claves estilo OpenAI / Anthropic (sk-..., sk-proj-..., sk-ant-...).
  {
    pattern: /\bsk-(?:proj-|ant-[a-z0-9-]+-)?[A-Za-z0-9_-]{16,}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Claves de Google / Gemini (AIza...).
  {
    pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Tokens de GitHub (clásicos y fine-grained).
  {
    pattern: /\b(?:(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Identificadores de clave de acceso AWS.
  {
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Asignaciones clave=valor o clave: valor para secretos/tokens/contraseñas.
  {
    pattern:
      /(\b(?:[A-Za-z0-9_]*_)?(?:api[-_]?key|access[-_]?token|refresh[-_]?token|auth[-_]?token|secret[-_]?key|client[-_]?secret|private[-_]?key|password|passwd|secret|token)\b[ \t]*[:=][ \t]*)(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s,;}"']+)/gi,
    replace: `$1${REDACTED_PLACEHOLDER}`,
  },
]);

/** Valida el límite máximo de longitud de salida. */
export function assertValidMaxOutputLength(
  value: unknown,
  label = "maxOutputLength",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_OUTPUT_LENGTH_LIMIT
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_OUTPUT_LENGTH_LIMIT}.`,
    );
  }
}

/** Valida el límite máximo de longitud de mensaje de error. */
export function assertValidMaxErrorMessageLength(
  value: unknown,
  label = "maxErrorMessageLength",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_ERROR_MESSAGE_LENGTH_LIMIT
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_ERROR_MESSAGE_LENGTH_LIMIT}.`,
    );
  }
}

/** Redacta patrones de secretos conocidos en una cadena de texto. */
export function redactSecrets(text: string): string {
  let result = text;
  for (const rule of SECRET_REDACTION_RULES) {
    result = result.replace(rule.pattern, rule.replace);
  }
  return result;
}

/** Limita la longitud de un texto añadiendo un sufijo determinista si se trunca. */
export function limitTextLength(
  text: string,
  maxLength: number,
  forceTruncated = false,
): string {
  if (!forceTruncated && text.length <= maxLength) {
    return text;
  }
  if (maxLength <= TRUNCATED_SUFFIX.length) {
    return text.slice(0, maxLength);
  }
  const keep = maxLength - TRUNCATED_SUFFIX.length;
  return `${text.slice(0, keep)}${TRUNCATED_SUFFIX}`;
}

function sanitizeBoundedText(text: string, maxLength: number): string {
  const preTruncated = text.length > maxLength + REDACTION_SCAN_MARGIN;
  const boundedInput = preTruncated
    ? text.slice(0, maxLength + REDACTION_SCAN_MARGIN)
    : text;
  const redacted = redactSecrets(boundedInput);
  return limitTextLength(redacted, maxLength, preTruncated);
}

/** Redacta secretos conocidos y limita el tamaño de `TaskResult.output`. */
export function sanitizeOutput(
  text: string,
  maxLength = DEFAULT_MAX_OUTPUT_LENGTH,
): string {
  assertValidMaxOutputLength(maxLength, "maxOutputLength");
  return sanitizeBoundedText(text, maxLength);
}

/** Redacta secretos conocidos y limita el tamaño de `TaskError.message`. */
export function sanitizeErrorMessage(
  text: string,
  maxLength = DEFAULT_MAX_ERROR_MESSAGE_LENGTH,
): string {
  assertValidMaxErrorMessageLength(maxLength, "maxErrorMessageLength");
  return sanitizeBoundedText(text, maxLength);
}

/** Normaliza y redacta un código de error devuelto por un proveedor. */
export function sanitizeErrorCode(code: string): string {
  const trimmed = code.trim();
  const redacted = redactSecrets(trimmed);
  if (redacted !== trimmed || redacted.length === 0) {
    return "provider_failure";
  }
  return redacted.length > MAX_ERROR_CODE_LENGTH
    ? redacted.slice(0, MAX_ERROR_CODE_LENGTH)
    : redacted;
}

/** Construye un `TaskError` congelado, redactado y acotado en tamaño. */
export function createSanitizedTaskError(
  code: string,
  message: string,
  retryable: boolean,
  maxMessageLength = DEFAULT_MAX_ERROR_MESSAGE_LENGTH,
): TaskError {
  return Object.freeze({
    code: sanitizeErrorCode(code),
    message: sanitizeErrorMessage(message, maxMessageLength),
    retryable,
  });
}
