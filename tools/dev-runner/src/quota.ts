// Quota parsing and failure classification distinguishing quota, auth, security, and execution errors.

import type { FailureCategory, ProviderId, QuotaReport, QuotaStatus } from "./types.js";
import { truncateSafe } from "./security.js";

const AUTH_PATTERNS = [
  /unauthorized/i,
  /\b401\b/,
  /invalid[_ -]?api[_ -]?key/i,
  /authentication\s+(failed|required|error)/i,
  /not\s+logged\s+in/i,
  /please\s+login/i,
  /sign\s+in\s+required/i,
  /expired\s+token/i,
];

const SECURITY_DENIAL_PATTERNS = [
  /permission\s+denied/i,
  /sandbox\s+(denied|blocked|violation)/i,
  /blocked\s+by\s+(policy|sandbox|security)/i,
  /access\s+denied/i,
  /\b403\b.*forbidden/i,
  /read-only\s+file\s+system/i,
  /operation\s+not\s+permitted/i,
];

const QUOTA_EXHAUSTED_PATTERNS = [
  /insufficient[_ -]?quota/i,
  /quota\s+(exceeded|exhausted|depleted|limit\s+reached)/i,
  /usage[_ -]?limit[_ -]?reached/i,
  /rate[_ -]?limit[_ -]?exceeded/i,
  /out\s+of\s+quota/i,
  /weekly\s+limit\s+reached/i,
  /5-hour\s+limit\s+reached/i,
  /\b429\b.*(quota|limit|too\s+many\s+requests)/i,
];

export function classifyErrorText(text: string): FailureCategory {
  if (text.trim() === "") {
    return "execution_error";
  }
  for (const pattern of AUTH_PATTERNS) {
    if (pattern.test(text)) {
      return "auth_failure";
    }
  }
  for (const pattern of SECURITY_DENIAL_PATTERNS) {
    if (pattern.test(text)) {
      return "security_denial";
    }
  }
  for (const pattern of QUOTA_EXHAUSTED_PATTERNS) {
    if (pattern.test(text)) {
      return "quota_exhausted";
    }
  }
  return "execution_error";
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
    paidCreditsUsed: false,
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
      ? remainingPercent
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
    paidCreditsUsed: false,
    failureCategory,
    source: status === "unknown" ? "unavailable" : "cli_usage",
    detail:
      status === "unknown"
        ? "Usage JSON did not include verifiable remaining quota fields."
        : `Observed remaining quota: ${computedRemaining ?? 0}%`,
    checkedAt,
  };
}
