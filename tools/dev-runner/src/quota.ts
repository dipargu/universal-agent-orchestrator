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
  /\bunauthorized\b/i,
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
  /permission\s+denied/i,
  /sandbox\s+(denied|blocked|violation)/i,
  /blocked\s+by\s+(policy|sandbox|security)/i,
  /access\s+denied/i,
  /\b403\b.*forbidden/i,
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
    .join("\n");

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

  // Security denials and auth failures always take precedence and never trigger provider failover.
  if (hasSecurity) {
    return "security_denial";
  }
  if (hasAuth) {
    return "auth_failure";
  }

  // Context exhaustion is handled via compaction or fresh session, not provider failover.
  if (hasContext && !hasAuthoritativeQuotaCode) {
    return "context_exhausted";
  }

  // Authoritative structured quota code confirms quota exhaustion unless contradicted by security/auth.
  if (hasAuthoritativeQuotaCode) {
    return "quota_exhausted";
  }

  // Contradictory or ambiguous rate-limit + quota signals are treated conservatively as rate_limited.
  if (hasRateLimit && hasQuotaText) {
    // Only treat as confirmed quota_exhausted if no transient retry/rate-limit wording is present.
    const transientSignal =
      /retry[- ]after|too\s+many\s+requests|temporarily|rate[_ -]?limit|requests\s+per\s+minute|tokens\s+per\s+minute/i.test(
        combined,
      );
    if (transientSignal) {
      return "rate_limited";
    }
    return "quota_exhausted";
  }

  if (hasQuotaText) {
    return "quota_exhausted";
  }

  if (hasRateLimit) {
    return "rate_limited";
  }

  return "execution_error";
}

export function classifyErrorText(text: string): FailureCategory {
  return classifyStructuredError({ errorMessage: text });
}

export function createUnknownQuotaReport(
  provider: ProviderId,
  detail: string,
  failureCategory: FailureCategory = "none",
): QuotaReport {
  return {
    provider,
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

function readOptionalNumber(obj: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
  }
  return null;
}

function extractPaidCreditsStatus(record: Record<string, unknown>): PaidCreditsStatus {
  const boolVal = record["paidCreditsUsed"] ?? record["paid_credits_used"];
  if (typeof boolVal === "boolean") {
    return boolVal ? "confirmed_used" : "confirmed_zero";
  }
  const numVal = readOptionalNumber(record, [
    "paidCredits",
    "paid_credits",
    "paidCreditsSpent",
    "paid_credits_spent",
  ]);
  if (numVal !== null) {
    return numVal > 0 ? "confirmed_used" : "confirmed_zero";
  }
  return "unknown";
}

export function parseAntigravityUsageJson(
  rawStdout: string,
  lowQuotaThresholdPercent: number,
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
  const remainingPercent = readOptionalNumber(record, [
    "remainingPercent",
    "remaining_percent",
    "quotaRemainingPercent",
    "quota_remaining_percent",
  ]);
  const usedPercent = readOptionalNumber(record, ["usedPercent", "used_percent"]);
  const computedRemaining =
    remainingPercent !== null
      ? Math.max(0, Math.min(100, remainingPercent))
      : usedPercent !== null
        ? Math.max(0, Math.min(100, 100 - usedPercent))
        : null;

  const contextWindowTokens = readOptionalNumber(record, [
    "contextWindowTokens",
    "context_window_tokens",
    "contextWindow",
    "context_window",
  ]);
  const usedTokens = readOptionalNumber(record, [
    "usedTokens",
    "used_tokens",
    "totalTokens",
    "total_tokens",
  ]);
  const exhaustedFlag = record["exhausted"] === true || record["quotaExhausted"] === true;
  const paidCreditsUsed = extractPaidCreditsStatus(record);

  // Detect contradictory payload (e.g. exhausted: true alongside positive remainingPercent).
  if (exhaustedFlag && computedRemaining !== null && computedRemaining > 0) {
    return {
      provider: "antigravity",
      status: "unknown",
      remainingPercent: null,
      contextWindowTokens,
      usedTokens,
      paidCreditsUsed,
      failureCategory: "malformed_output",
      source: "unavailable",
      detail: "Contradictory quota payload: exhausted=true with positive remainingPercent.",
      checkedAt,
    };
  }

  let status: QuotaStatus = "unknown";
  let failureCategory: FailureCategory = "none";

  if (exhaustedFlag || (computedRemaining !== null && computedRemaining <= 0)) {
    status = "exhausted";
    failureCategory = "quota_exhausted";
  } else if (computedRemaining !== null && computedRemaining <= lowQuotaThresholdPercent) {
    status = "low";
  } else if (computedRemaining !== null) {
    status = "ok";
  }

  return {
    provider: "antigravity",
    status,
    remainingPercent: computedRemaining,
    contextWindowTokens,
    usedTokens,
    paidCreditsUsed,
    failureCategory,
    source: status === "unknown" ? "unavailable" : "cli_usage",
    detail:
      status === "unknown"
        ? "Usage JSON did not include verifiable remaining quota fields."
        : `Observed remaining quota: ${computedRemaining ?? 0}%`,
    checkedAt,
  };
}
