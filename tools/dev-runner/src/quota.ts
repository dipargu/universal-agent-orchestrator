// Structured quota parsing and conservative failure classification for CLI providers.

import type {
  FailureCategory,
  PaidCreditsStatus,
  ProviderId,
  QuotaReport,
  QuotaStatus,
} from "./types.js";
import { truncateSafe } from "./security.js";

const AUTH_PATTERNS = [
  /\bunauthorized\b|auth (failure|error|failed)|unauthenticated/i,
  /\b401\b/,
  /invalid[_ -]?api[_ -]?key/i,
  /authentication\s+(failed|required|error)/i,
  /not\s+logged\s+in/i,
  /please\s+login/i,
  /sign\s+in\s+required/i,
  /expired\s+token/i,
  /invalid\s+credentials/i,
];

const SECURITY_DENIAL_PATTERNS = [
  /permission\s+denied|security denial|forbidden|\b403\b/i,
  /sandbox\s+(denied|blocked|violation)/i,
  /blocked\s+by\s+(policy|sandbox|security)/i,
  /access\s+denied/i,
  /read-only\s+file\s+system/i,
  /operation\s+not\s+permitted/i,
  /policy\s+(violation|denied)/i,
];

const CONTEXT_EXHAUSTED_PATTERNS = [
  /context[_ -]?length[_ -]?exceeded/i,
  /maximum\s+context\s+length/i,
  /context\s+window\s+(exceeded|full|limit)/i,
  /prompt\s+is\s+too\s+long/i,
  /input\s+exceeds\s+(the\s+)?maximum\s+(context|token)/i,
  /conversation\s+is\s+too\s+long/i,
  /context\s+exhausted/i,
];

// Authoritative quota exhaustion codes/messages (distinct from transient rate limits).
const CONFIRMED_QUOTA_CODES = new Set([
  "insufficient_quota",
  "quota_exhausted",
  "usage_limit_reached",
  "billing_hard_limit_reached",
]);

const CONFIRMED_QUOTA_PATTERNS = [
  /insufficient[_ -]?quota/i,
  /quota\s+(exceeded|exhausted|depleted|limit\s+reached)/i,
  /usage[_ -]?limit[_ -]?reached/i,
  /out\s+of\s+quota/i,
  /weekly\s+limit\s+reached/i,
  /5-hour\s+limit\s+reached/i,
  /daily\s+quota\s+(exhausted|reached|exceeded)/i,
  /billing[_ -]?hard[_ -]?limit[_ -]?reached/i,
];

const RATE_LIMIT_PATTERNS = [
  /rate[_ -]?limit/i,
  /too\s+many\s+requests/i,
  /\b429\b/,
  /retry[- ]after/i,
  /requests\s+per\s+minute/i,
  /tokens\s+per\s+minute/i,
  /temporarily\s+(throttled|limited|overloaded)/i,
  /slow\s+down/i,
];

export interface StructuredErrorInput {
  readonly errorCode?: string | null;
  readonly errorType?: string | null;
  readonly errorMessage?: string | null;
  readonly stderr?: string | null;
}

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function classifyStructuredError(input: StructuredErrorInput): FailureCategory {
  const code = (input.errorCode ?? "").trim().toLowerCase();
  const type = (input.errorType ?? "").trim().toLowerCase();
  const combined = [code, type, input.errorMessage ?? "", input.stderr ?? ""]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n").replace(/[_-]/g, " ");

  if (combined === "") {
    return "execution_error";
  }

  const hasSecurity = matchesAny(combined, SECURITY_DENIAL_PATTERNS);
  const hasAuth = matchesAny(combined, AUTH_PATTERNS);
  const hasContext = matchesAny(combined, CONTEXT_EXHAUSTED_PATTERNS);
  const hasAuthoritativeQuotaCode =
    CONFIRMED_QUOTA_CODES.has(code) || CONFIRMED_QUOTA_CODES.has(type);
  const hasQuotaText = matchesAny(combined, CONFIRMED_QUOTA_PATTERNS);
  const hasRateLimit = matchesAny(combined, RATE_LIMIT_PATTERNS);

  // A quota signal cannot override a policy or authentication failure.
  if (hasSecurity) {
    return "security_denial";
  }
  if (hasAuth) {
    return "auth_failure";
  }

  if (hasRateLimit) return "rate_limited";
  if (hasContext) return hasAuthoritativeQuotaCode || hasQuotaText ? "malformed_output" : "context_exhausted";
  if (hasAuthoritativeQuotaCode) {
    if (code && type && ![code, type].every((v) => CONFIRMED_QUOTA_CODES.has(v))) return "malformed_output";
    return "quota_exhausted";
  }
  return hasQuotaText ? "malformed_output" : "execution_error";
}

export function createUnknownQuotaReport(
  provider: ProviderId,
  detail: string,
  failureCategory: FailureCategory = "none",
): QuotaReport {
  return {
    provider,
    terminationConfirmed: true,
    status: "unknown",
    remainingPercent: null,
    contextWindowTokens: null,
    usedTokens: null,
    paidCreditsUsed: "unknown",
    failureCategory,
    source: "unavailable",
    detail: truncateSafe(detail, 500),
    checkedAt: new Date().toISOString(),
  };
}

function readPaidCredits(record: Record<string, unknown>): PaidCreditsStatus | "invalid" {
  let zero = false;
  let invalid = false;
  for (const key of ["paidCreditsUsed", "paid_credits_used", "paidCredits", "paid_credits",
    "paidCreditsSpent", "paid_credits_spent"]) {
    if (!Object.hasOwn(record, key)) continue;
    const value = record[key];
    if (value === true || (typeof value === "number" && value > 0)) return "confirmed_used";
    const booleanField = key === "paidCreditsUsed" || key === "paid_credits_used";
    if (booleanField ? value === false : value === 0) zero = true;
    else invalid = true;
  }
  return invalid ? "invalid" : zero ? "confirmed_zero" : "unknown";
}

export function parseAntigravityUsageJson(
  rawStdout: string,
  lowQuotaThresholdPercent: number,
  stderr = "",
): QuotaReport {
  const checkedAt = new Date().toISOString();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawStdout);
  } catch {
    return createUnknownQuotaReport(
      "antigravity",
      "Could not parse JSON output from `agy usage --json`.",
      "malformed_output",
    );
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return createUnknownQuotaReport(
      "antigravity",
      "Unexpected non-object payload from `agy usage --json`.",
      "malformed_output",
    );
  }

  const record = parsed as Record<string, unknown>;
  const records = [record];
  let invalid = false;
  for (const key of ["usage", "billing", "quota"]) {
    if (!Object.hasOwn(record, key)) continue;
    const nested = record[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      records.push(nested as Record<string, unknown>);
    } else invalid = true;
  }
  const paid = records.map(readPaidCredits);
  invalid ||= paid.includes("invalid");
  const paidCreditsUsed = paid.includes("confirmed_used") ? "confirmed_used" :
    !invalid && paid.includes("confirmed_zero") ? "confirmed_zero" : "unknown";

  function numberField(keys: string[], percent = false): number | null {
    let result: number | null = null;
    for (const fields of records) for (const key of keys) {
      if (!Object.hasOwn(fields, key)) continue;
      const value = fields[key];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 ||
          (percent ? value > 100 : !Number.isSafeInteger(value)) ||
          (result !== null && result !== value)) {
        invalid = true;
        return null;
      }
      result = value;
    }
    return result;
  }

  const remaining = numberField(["remainingPercent", "remaining_percent",
    "quotaRemainingPercent", "quota_remaining_percent"], true);
  const used = numberField(["usedPercent", "used_percent"], true);
  if (remaining !== null && used !== null && remaining + used !== 100) invalid = true;
  const remainingPercent = remaining ?? (used === null ? null : 100 - used);
  const contextWindowTokens = numberField(["contextWindowTokens", "context_window_tokens",
    "contextWindow", "context_window"]);
  const usedTokens = numberField(["usedTokens", "used_tokens", "totalTokens", "total_tokens"]);
  let exhausted: boolean | undefined;
  for (const fields of records) for (const key of ["exhausted", "quotaExhausted", "quota_exhausted"]) {
    if (!Object.hasOwn(fields, key)) continue;
    const value = fields[key];
    if (typeof value !== "boolean" || (exhausted !== undefined && exhausted !== value)) invalid = true;
    else exhausted = value;
  }
  if (exhausted !== undefined && remainingPercent !== null && exhausted !== (remainingPercent === 0)) {
    invalid = true;
  }

  if (stderr.trim() || records.some((item) =>
    item["is_error"] === true || item["error"] != null || item["error_code"] != null || item["errorCode"] != null ||
    ["status", "state"].some((key) => Object.hasOwn(item, key) &&
      !["ok", "success", "completed"].includes(String(item[key]).toLowerCase())))) invalid = true;
  const error = record["error"];
  const fields = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const code = fields["code"] ?? record["error_code"] ?? record["errorCode"];
  const category = classifyStructuredError({
    errorCode: typeof code === "string" ? code : null,
    errorType: typeof fields["type"] === "string" ? fields["type"] : null,
    errorMessage: [typeof error === "string" ? error : "", fields["message"], fields["detail"],
      record["error_code"], record["errorCode"], record["status"]].filter((v) => typeof v === "string").join("\n"),
    stderr,
  });
  const denied = category === "security_denial" || category === "auth_failure";
  if (category !== "execution_error" || invalid) {
    const failure = denied || category === "rate_limited" || category === "context_exhausted"
      ? category : "malformed_output";
    return {
      ...createUnknownQuotaReport("antigravity", "Invalid, conflicting or failed quota query.", failure),
      paidCreditsUsed,
    };
  }

  let status: QuotaStatus = "unknown";
  if (exhausted || remainingPercent === 0) status = "exhausted";
  else if (remainingPercent !== null) status = remainingPercent <= lowQuotaThresholdPercent ? "low" : "ok";
  return {
    provider: "antigravity",
    terminationConfirmed: true,
    status,
    remainingPercent,
    contextWindowTokens,
    usedTokens,
    paidCreditsUsed,
    failureCategory: status === "exhausted" ? "quota_exhausted" : "none",
    source: status === "unknown" ? "unavailable" : "cli_usage",
    detail: remainingPercent === null ? `Quota status: ${status}` : `Observed remaining quota: ${remainingPercent}%`,
    checkedAt,
  };
}
