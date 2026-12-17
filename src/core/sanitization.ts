import type { TaskError } from "../contracts/index.js";

export const DEFAULT_MAX_OUTPUT_LENGTH = 65_536;

export const MAX_OUTPUT_LENGTH_LIMIT = 1_048_576;

export const DEFAULT_MAX_ERROR_MESSAGE_LENGTH = 1_024;

export const MAX_ERROR_MESSAGE_LENGTH_LIMIT = 16_384;

export const REDACTED_PLACEHOLDER = "[REDACTED]";

export const TRUNCATED_SUFFIX = "...[truncated]";

const MAX_ERROR_CODE_LENGTH = 128;
const REDACTION_SCAN_MARGIN = 4_096;

interface RedactionRule {
  readonly pattern: RegExp;
  readonly replace: string;
}

// Linear regexes (no nested quantifiers) to avoid ReDoS while redacting common secrets.
const SECRET_REDACTION_RULES: readonly RedactionRule[] = Object.freeze([
  // PEM private key blocks (complete or truncated).
  {
    pattern:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Credentials in http/https URLs.
  {
    pattern: /(\bhttps?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
    replace: `$1${REDACTED_PLACEHOLDER}:${REDACTED_PLACEHOLDER}@`,
  },
  // Bearer and Basic auth headers.
  {
    pattern: /\b(Bearer|Basic)([ \t]+)[A-Za-z0-9._~+/=-]{8,}/gi,
    replace: `$1$2${REDACTED_PLACEHOLDER}`,
  },
  // JWT tokens.
  {
    pattern: /\beyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // OpenAI and Anthropic keys.
  {
    pattern: /\bsk-(?:proj-|ant-[a-z0-9-]+-)?[A-Za-z0-9_-]{16,}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Google API keys.
  {
    pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // GitHub tokens (classic and fine-grained).
  {
    pattern: /\b(?:(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // AWS access key IDs.
  {
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replace: REDACTED_PLACEHOLDER,
  },
  // Key-value assignments for common secret names.
  {
    pattern:
      /(\b(?:[A-Za-z0-9_]*_)?(?:api[-_]?key|access[-_]?token|refresh[-_]?token|auth[-_]?token|secret[-_]?key|client[-_]?secret|private[-_]?key|password|passwd|secret|token)\b[ \t]*[:=][ \t]*)(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s,;}"']+)/gi,
    replace: `$1${REDACTED_PLACEHOLDER}`,
  },
]);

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

export function redactSecrets(text: string): string {
  let result = text;
  for (const rule of SECRET_REDACTION_RULES) {
    result = result.replace(rule.pattern, rule.replace);
  }
  return result;
}

/** Returns true if the input matches any known secret or credential pattern. */
export function containsKnownSecret(text: string): boolean {
  return redactSecrets(text) !== text;
}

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

export function sanitizeOutput(
  text: string,
  maxLength = DEFAULT_MAX_OUTPUT_LENGTH,
): string {
  assertValidMaxOutputLength(maxLength, "maxOutputLength");
  return sanitizeBoundedText(text, maxLength);
}

export function sanitizeErrorMessage(
  text: string,
  maxLength = DEFAULT_MAX_ERROR_MESSAGE_LENGTH,
): string {
  assertValidMaxErrorMessageLength(maxLength, "maxErrorMessageLength");
  return sanitizeBoundedText(text, maxLength);
}

/** Fall back to `provider_failure` if the code is empty or contains a secret. */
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
