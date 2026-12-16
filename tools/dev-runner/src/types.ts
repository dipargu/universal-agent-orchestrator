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

export type PauseState = "none" | "requested" | "confirmed";

export type QuotaStatus = "ok" | "low" | "exhausted" | "unknown";

export type PaidCreditsStatus = "unknown" | "confirmed_zero" | "confirmed_used";

export type FailureCategory =
  | "none"
  | "quota_exhausted"
  | "rate_limited"
  | "context_exhausted"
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

export const MANDATORY_UAO_CHECKS: readonly AuthorizedCheckId[] = [
  "git_diff_check",
  "npm_build",
  "npm_typecheck",
  "npm_test",
];

export interface BudgetPolicyConfig {
  readonly additionalBudgetEur: 0;
  readonly allowPaidCredits: false;
  readonly ownerVerifiedBillingSettings: boolean;
  readonly verificationNote?: string;
}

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
  readonly budgetPolicy: BudgetPolicyConfig;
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
  readonly terminationConfirmed: boolean;
  readonly provider: ProviderId;
  readonly status: QuotaStatus;
  readonly remainingPercent: number | null;
  readonly contextWindowTokens: number | null;
  readonly usedTokens: number | null;
  readonly paidCreditsUsed: PaidCreditsStatus;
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

export interface WorkspaceFileEntry {
  readonly path: string;
  readonly statusXY: string;
  readonly exists: boolean;
  readonly kind: "file" | "symlink" | "directory" | "missing" | "other";
  readonly worktreeHash: string | null;
  readonly indexMode: string | null;
  readonly indexOid: string | null;
  readonly linkTarget: string | null;
}

export interface WorkspaceBaselineSnapshot {
  readonly branch: string;
  readonly headCommit: string;
  readonly files: Readonly<Record<string, WorkspaceFileEntry>>;
}

export type CheckpointValidationStatus = "not_run" | "passed" | "failed" | "unknown";

export interface Checkpoint {
  readonly version: 1;
  readonly queueName: string;
  readonly taskId: string;
  readonly promptFile: string;
  readonly promptSha256: string;
  readonly taskSpecSha256: string;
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
  readonly validationStatus: CheckpointValidationStatus;
  readonly pendingSnapshot: WorkspaceBaselineSnapshot;
  readonly baselineSnapshot: WorkspaceBaselineSnapshot;
}

export interface CheckExecutionResult {
  readonly terminationConfirmed: boolean;
  readonly check: AuthorizedCheckId;
  readonly command: string;
  readonly passed: boolean;
  readonly exitCode: number | null;
  readonly durationMs: number;
  readonly summary: string;
}

export interface ValidationReport {
  readonly validatedBaseline: WorkspaceBaselineSnapshot | null;
  readonly workspaceStable: boolean;
  readonly passed: boolean;
  readonly checkedAt: string;
  readonly branchOk: boolean;
  readonly actualBranch: string;
  readonly headCommitOk: boolean;
  readonly actualHeadCommit: string;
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
  readonly taskSpecSha256: string;
  readonly promptSha256: string;
  readonly activeProvider: ProviderId;
  readonly activeModel: string;
  readonly activeReasoningEffort: ReasoningEffort;
  readonly attempts: number;
  readonly correctiveAttempts: number;
  readonly contextRecoveries: number;
  readonly compactions: number;
  readonly providerSwitches: number;
  readonly sessionId: string | null;
  readonly checkpointSha256: string | null;
  readonly lastCheckpointPath: string | null;
  readonly baselineSnapshot: WorkspaceBaselineSnapshot | null;
  readonly lastError: string | null;
  readonly lastFailureCategory: FailureCategory;
  readonly lastValidation: ValidationReport | null;
  readonly switches: readonly ProviderSwitchRecord[];
  readonly updatedAt: string;
}

export interface PauseRequestPayload {
  readonly id: string;
  readonly requestedAt: string;
  readonly reason: string;
  readonly requestedByPid: number;
}

export interface RunnerState {
  readonly version: 1;
  readonly queueName: string;
  readonly configSha256: string;
  readonly queueStatus: QueueStatus;
  readonly pauseState: PauseState;
  readonly acknowledgedPauseId: string | null;
  readonly pauseReason: string | null;
  readonly requiresManualDecision: boolean;
  readonly updatedAt: string;
  readonly validatedBaseline: WorkspaceBaselineSnapshot | null;
  readonly exhaustedProviders: readonly ProviderId[];
  readonly tasks: Readonly<Record<string, TaskRuntimeState>>;
  readonly metrics: readonly TaskMetricsRecord[];
}
