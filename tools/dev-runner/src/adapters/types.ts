// Minimal CLI adapter interface for non-interactive agent execution.

import type {
  FailureCategory,
  ObservableTokenMetrics,
  ProviderId,
  QuotaReport,
  ReasoningEffort,
} from "../types.js";

export type ExecutionAccessMode = "workspace-write" | "read-only";

export interface AdapterExecuteRequest {
  readonly prompt: string;
  readonly cwd: string;
  readonly model: string;
  readonly reasoningEffort: ReasoningEffort;
  readonly accessMode: ExecutionAccessMode;
  readonly timeoutMs: number;
  readonly sessionId?: string | null;
  readonly signal?: AbortSignal;
}

export interface AdapterExecuteResult {
  readonly provider: ProviderId;
  readonly ok: boolean;
  readonly exitCode: number | null;
  readonly timedOut: boolean;
  readonly cancelled: boolean;
  readonly terminationConfirmed: boolean;
  readonly stdoutTruncated: boolean;
  readonly durationMs: number;
  readonly failureCategory: FailureCategory;
  readonly outputText: string;
  readonly errorMessage: string | null;
  readonly sessionId: string | null;
  readonly tokens: ObservableTokenMetrics;
  readonly contextWindowTokens: number | null;
  readonly rawCommand: readonly string[];
}

export interface CompactionResult {
  readonly supported: boolean;
  readonly compacted: boolean;
  readonly cancelled?: boolean;
  readonly terminationConfirmed: boolean;
  readonly detail: string;
}

export interface CliAdapter {
  readonly provider: ProviderId;
  readonly supportsCompaction: boolean;
  readonly supportsQuotaQuery: boolean;
  execute(request: AdapterExecuteRequest): Promise<AdapterExecuteResult>;
  checkQuota(cwd: string, lowQuotaThresholdPercent: number, signal?: AbortSignal): Promise<QuotaReport>;
  compactSession(
    cwd: string,
    sessionId: string,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<CompactionResult>;
}
