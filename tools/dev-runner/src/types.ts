// Contracts for the internal UAO development queue runner.

export type ProviderId = "antigravity" | "codex";

export type ReasoningEffort = "low" | "medium" | "high" | "xhigh";

export type TaskState =
  | "pending"
  | "running"
  | "validating"
  | "completed"
  | "blocked"
  | "failed";

export type QueueStatus = "idle" | "running" | "paused" | "completed" | "failed";

export type QuotaStatus = "ok" | "low" | "exhausted" | "unknown";

export type FailureCategory =
  | "none"
  | "quota_exhausted"
  | "execution_error"
  | "security_denial"
  | "auth_failure"
  | "malformed_output"
  | "timeout"
  | "cancelled"
  | "validation_failed";

export type AuthorizedCheckId =
  | "git_diff_check"
  | "npm_build"
  | "npm_typecheck"
  | "npm_test";

export interface ModelCatalogEntry {
  readonly id: string;
  readonly provider: ProviderId;
  readonly cliModel: string;
  readonly allowedEfforts: readonly ReasoningEffort[];
  readonly defaultEffort: ReasoningEffort;
  readonly description?: string;
}

export interface IndependentReviewConfig {
  readonly enabled: boolean;
  readonly provider?: ProviderId;
  readonly model?: string;
  readonly reasoningEffort?: ReasoningEffort;
}

export interface QueueTaskConfig {
  readonly id: string;
  readonly name: string;
  readonly objective: string;
  readonly authorized: boolean;
  readonly phase?: string;
  readonly dependencies: readonly string[];
  readonly promptFile: string;
  readonly primaryProvider: ProviderId;
  readonly fallbackProvider: ProviderId | null;
  readonly model: string;
  readonly reasoningEffort: ReasoningEffort;
  readonly fallbackModel?: string;
  readonly fallbackReasoningEffort?: ReasoningEffort;
  readonly allowedScope: readonly string[];
  readonly requiredDocs?: readonly string[];
  readonly requiredChecks: readonly AuthorizedCheckId[];
  readonly independentReview: IndependentReviewConfig;
  readonly timeoutMs: number;
  readonly maxCorrectiveAttempts: number;
  readonly reuseSession?: boolean;
  readonly compactContextThresholdTokens?: number;
}

export interface QueueConfig {
  readonly version: 1;
  readonly name: string;
  readonly expectedBranch: string;
  readonly minTestCount: number;
  readonly lowQuotaThresholdPercent: number;
  readonly allowedModels: readonly ModelCatalogEntry[];
  readonly tasks: readonly QueueTaskConfig[];
}

export interface ObservableTokenMetrics {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly cachedTokens: number | null;
  readonly reasoningTokens: number | null;
}

export interface QuotaReport {
  readonly provider: ProviderId;
  readonly status: QuotaStatus;
  readonly remainingPercent: number | null;
  readonly contextWindowTokens: number | null;
  readonly usedTokens: number | null;
  readonly paidCreditsUsed: false;
  readonly failureCategory: FailureCategory;
  readonly source: "cli_usage" | "runtime_error" | "unavailable";
  readonly detail: string;
  readonly checkedAt: string;
}

export interface ProviderSwitchRecord {
  readonly timestamp: string;
  readonly fromProvider: ProviderId;
  readonly toProvider: ProviderId;
  readonly fromModel: string;
  readonly toModel: string;
  readonly reason: string;
}

export interface Checkpoint {
  readonly taskId: string;
  readonly attempt: number;
  readonly savedAt: string;
  readonly provider: ProviderId;
  readonly model: string;
  readonly reasoningEffort: ReasoningEffort;
  readonly objective: string;
  readonly requirements: readonly string[];
  readonly technicalDecisions: readonly string[];
  readonly modifiedFiles: readonly string[];
  readonly completedWork: readonly string[];
  readonly pendingWork: readonly string[];
  readonly testsRun: readonly string[];
  readonly resultsAndErrors: readonly string[];
  readonly baseCommit: string;
  readonly branch: string;
  readonly sessionId: string | null;
}

export interface CheckExecutionResult {
  readonly check: AuthorizedCheckId;
  readonly command: string;
  readonly passed: boolean;
  readonly exitCode: number | null;
  readonly durationMs: number;
  readonly summary: string;
}

export interface ValidationReport {
  readonly passed: boolean;
  readonly checkedAt: string;
  readonly branchOk: boolean;
  readonly actualBranch: string;
  readonly scopeOk: boolean;
  readonly outOfScopeFiles: readonly string[];
  readonly protectedFilesOk: boolean;
  readonly violatedProtectedFiles: readonly string[];
  readonly docsOk: boolean;
  readonly missingRequiredDocs: readonly string[];
  readonly secretsOk: boolean;
  readonly secretFindings: readonly string[];
  readonly existingTestsOk: boolean;
  readonly observedTestCount: number | null;
  readonly checks: readonly CheckExecutionResult[];
  readonly reviewPassed: boolean | null;
  readonly reviewSummary: string | null;
  readonly failureReasons: readonly string[];
}

export interface TaskMetricsRecord {
  readonly taskId: string;
  readonly attempt: number;
  readonly kind: "implementation" | "review";
  readonly provider: ProviderId;
  readonly model: string;
  readonly reasoningEffort: ReasoningEffort;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly durationMs: number;
  readonly tokens: ObservableTokenMetrics;
  readonly compactions: number;
  readonly providerSwitches: number;
  readonly failureCategory: FailureCategory;
  readonly validationPassed: boolean | null;
}

export interface TaskRuntimeState {
  readonly id: string;
  readonly state: TaskState;
  readonly activeProvider: ProviderId;
  readonly activeModel: string;
  readonly activeReasoningEffort: ReasoningEffort;
  readonly attempts: number;
  readonly correctiveAttempts: number;
  readonly compactions: number;
  readonly providerSwitches: number;
  readonly sessionId: string | null;
  readonly lastCheckpointPath: string | null;
  readonly lastError: string | null;
  readonly lastFailureCategory: FailureCategory;
  readonly lastValidation: ValidationReport | null;
  readonly switches: readonly ProviderSwitchRecord[];
  readonly updatedAt: string;
}

export interface RunnerState {
  readonly version: 1;
  readonly queueName: string;
  readonly queueStatus: QueueStatus;
  readonly pauseReason: string | null;
  readonly updatedAt: string;
  readonly exhaustedProviders: readonly ProviderId[];
  readonly tasks: Readonly<Record<string, TaskRuntimeState>>;
  readonly metrics: readonly TaskMetricsRecord[];
}
