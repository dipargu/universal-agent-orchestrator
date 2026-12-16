// Queue configuration validation, SHA-256 authorization fingerprinting, runtime state validation, and atomic persistence.

import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import {
  MANDATORY_UAO_CHECKS,
  type AuthorizedCheckId,
  type BudgetPolicyConfig,
  type ModelCatalogEntry,
  type PauseRequestPayload,
  type PauseState,
  type ProviderId,
  type QueueConfig,
  type QueueStatus,
  type QueueTaskConfig,
  type ReasoningEffort,
  type RunnerState,
  type TaskRuntimeState,
  type TaskState,
} from "./types.js";
import { validateWorkspaceBaselineSnapshot } from "./checkpoint.js";
import {
  assertSafeIdentifier,
  assertSafeSubpath,
  computeCanonicalJsonSha256,
  normalizeRepoRelativePath,
  sha256Hex,
} from "./security.js";

const VALID_PROVIDERS = new Set<ProviderId>(["antigravity", "codex"]);
const VALID_EFFORTS = new Set<ReasoningEffort>(["low", "medium", "high", "xhigh"]);
const VALID_CHECKS = new Set<AuthorizedCheckId>([
  "git_diff_check",
  "npm_build",
  "npm_typecheck",
  "npm_test",
]);
const VALID_QUEUE_STATUSES = new Set<QueueStatus>([
  "idle",
  "running",
  "paused",
  "completed",
  "failed",
]);
const VALID_PAUSE_STATES = new Set<PauseState>(["none", "requested", "confirmed"]);
const VALID_TASK_STATES = new Set<TaskState>([
  "pending",
  "running",
  "validating",
  "completed",
  "blocked",
  "failed",
]);

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  return value as Record<string, unknown>;
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function assertProvider(value: unknown, label: string): ProviderId {
  if (typeof value !== "string" || !VALID_PROVIDERS.has(value as ProviderId)) {
    throw new Error(`${label} must be "antigravity" or "codex".`);
  }
  return value as ProviderId;
}

function assertEffort(value: unknown, label: string): ReasoningEffort {
  if (typeof value !== "string" || !VALID_EFFORTS.has(value as ReasoningEffort)) {
    throw new Error(`${label} must be one of: low, medium, high, xhigh.`);
  }
  return value as ReasoningEffort;
}

function assertStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array of strings.`);
  }
  return value.map((item, idx) => assertNonEmptyString(item, `${label}[${idx}]`));
}

function validateBudgetPolicy(raw: unknown): BudgetPolicyConfig {
  if (raw === undefined) {
    return {
      additionalBudgetEur: 0,
      allowPaidCredits: false,
      ownerVerifiedBillingSettings: false,
    };
  }
  const obj = assertObject(raw, "budgetPolicy");
  if (obj["additionalBudgetEur"] !== undefined && obj["additionalBudgetEur"] !== 0) {
    throw new Error("budgetPolicy.additionalBudgetEur must be 0.");
  }
  if (obj["allowPaidCredits"] !== undefined && obj["allowPaidCredits"] !== false) {
    throw new Error("budgetPolicy.allowPaidCredits must be false.");
  }
  const verified = obj["ownerVerifiedBillingSettings"] ?? false;
  if (typeof verified !== "boolean") {
    throw new Error("budgetPolicy.ownerVerifiedBillingSettings must be a boolean.");
  }
  return {
    additionalBudgetEur: 0,
    allowPaidCredits: false,
    ownerVerifiedBillingSettings: verified,
    ...(typeof obj["verificationNote"] === "string" && obj["verificationNote"].trim() !== ""
      ? { verificationNote: obj["verificationNote"].trim() }
      : {}),
  };
}

export function validateQueueConfig(raw: unknown, repoRoot: string): QueueConfig {
  const root = assertObject(raw, "queue config");
  if (root["version"] !== 1) {
    throw new Error("queue config version must be 1.");
  }

  const name = assertNonEmptyString(root["name"], "name");
  const expectedBranch = assertNonEmptyString(root["expectedBranch"], "expectedBranch");
  if (expectedBranch === "main" || expectedBranch === "master" || expectedBranch === "HEAD") {
    throw new Error(`expectedBranch cannot be protected or detached branch "${expectedBranch}".`);
  }

  const minTestCount =
    typeof root["minTestCount"] === "number" &&
    Number.isInteger(root["minTestCount"]) &&
    root["minTestCount"] >= 0
      ? root["minTestCount"]
      : 129;

  const lowQuotaThresholdPercent =
    typeof root["lowQuotaThresholdPercent"] === "number" &&
    Number.isFinite(root["lowQuotaThresholdPercent"]) &&
    root["lowQuotaThresholdPercent"] >= 0 &&
    root["lowQuotaThresholdPercent"] <= 100
      ? root["lowQuotaThresholdPercent"]
      : 15;

  const budgetPolicy = validateBudgetPolicy(root["budgetPolicy"]);

  if (!Array.isArray(root["allowedModels"]) || root["allowedModels"].length === 0) {
    throw new Error("allowedModels must be a non-empty array.");
  }

  const modelMap = new Map<string, ModelCatalogEntry>();
  const allowedModels: ModelCatalogEntry[] = [];
  for (let i = 0; i < root["allowedModels"].length; i += 1) {
    const entryObj = assertObject(root["allowedModels"][i], `allowedModels[${i}]`);
    const id = assertNonEmptyString(entryObj["id"], `allowedModels[${i}].id`);
    if (modelMap.has(id)) {
      throw new Error(`Duplicate model id in allowedModels: "${id}"`);
    }
    const provider = assertProvider(entryObj["provider"], `allowedModels[${i}].provider`);
    const cliModel = assertNonEmptyString(entryObj["cliModel"], `allowedModels[${i}].cliModel`);
    if (!Array.isArray(entryObj["allowedEfforts"]) || entryObj["allowedEfforts"].length === 0) {
      throw new Error(`allowedModels[${i}].allowedEfforts must be a non-empty array.`);
    }
    const allowedEfforts = entryObj["allowedEfforts"].map((e, j) =>
      assertEffort(e, `allowedModels[${i}].allowedEfforts[${j}]`),
    );
    const defaultEffort = assertEffort(
      entryObj["defaultEffort"],
      `allowedModels[${i}].defaultEffort`,
    );
    if (!allowedEfforts.includes(defaultEffort)) {
      throw new Error(`allowedModels[${i}].defaultEffort must be in allowedEfforts.`);
    }
    const entry: ModelCatalogEntry = {
      id,
      provider,
      cliModel,
      allowedEfforts,
      defaultEffort,
      ...(typeof entryObj["description"] === "string"
        ? { description: entryObj["description"] }
        : {}),
    };
    modelMap.set(id, entry);
    allowedModels.push(entry);
  }

  if (!Array.isArray(root["tasks"]) || root["tasks"].length === 0) {
    throw new Error("tasks must be a non-empty array.");
  }

  const taskIds = new Set<string>();
  const tasks: QueueTaskConfig[] = [];

  for (let i = 0; i < root["tasks"].length; i += 1) {
    const obj = assertObject(root["tasks"][i], `tasks[${i}]`);
    const id = assertSafeIdentifier(assertNonEmptyString(obj["id"], `tasks[${i}].id`), `tasks[${i}].id`);
    if (taskIds.has(id)) {
      throw new Error(`Duplicate task id: "${id}"`);
    }
    taskIds.add(id);

    const taskName = assertNonEmptyString(obj["name"], `tasks[${i}].name`);
    const objective = assertNonEmptyString(obj["objective"], `tasks[${i}].objective`);
    if (typeof obj["authorized"] !== "boolean") {
      throw new Error(`tasks[${i}].authorized must be a boolean.`);
    }
    const authorized = obj["authorized"];

    const dependencies = Array.isArray(obj["dependencies"])
      ? assertStringArray(obj["dependencies"], `tasks[${i}].dependencies`)
      : [];

    const promptFile = normalizeRepoRelativePath(
      repoRoot,
      assertNonEmptyString(obj["promptFile"], `tasks[${i}].promptFile`),
    );

    const primaryProvider = assertProvider(obj["primaryProvider"], `tasks[${i}].primaryProvider`);
    const fallbackProvider =
      obj["fallbackProvider"] === null || obj["fallbackProvider"] === undefined
        ? null
        : assertProvider(obj["fallbackProvider"], `tasks[${i}].fallbackProvider`);

    if (fallbackProvider === primaryProvider) {
      throw new Error(`tasks[${i}].fallbackProvider must differ from primaryProvider.`);
    }

    const model = assertNonEmptyString(obj["model"], `tasks[${i}].model`);
    const reasoningEffort = assertEffort(obj["reasoningEffort"], `tasks[${i}].reasoningEffort`);
    const modelEntry = modelMap.get(model);
    if (!modelEntry || modelEntry.provider !== primaryProvider) {
      throw new Error(
        `tasks[${i}].model "${model}" is not authorized for provider "${primaryProvider}".`,
      );
    }
    if (!modelEntry.allowedEfforts.includes(reasoningEffort)) {
      throw new Error(
        `tasks[${i}].reasoningEffort "${reasoningEffort}" is not allowed for model "${model}".`,
      );
    }

    let fallbackModel: string | undefined;
    let fallbackReasoningEffort: ReasoningEffort | undefined;
    if (fallbackProvider !== null) {
      fallbackModel = assertNonEmptyString(obj["fallbackModel"], `tasks[${i}].fallbackModel`);
      fallbackReasoningEffort = assertEffort(
        obj["fallbackReasoningEffort"] ?? "medium",
        `tasks[${i}].fallbackReasoningEffort`,
      );
      const fbEntry = modelMap.get(fallbackModel);
      if (!fbEntry || fbEntry.provider !== fallbackProvider) {
        throw new Error(
          `tasks[${i}].fallbackModel "${fallbackModel}" is not authorized for provider "${fallbackProvider}".`,
        );
      }
      if (!fbEntry.allowedEfforts.includes(fallbackReasoningEffort)) {
        throw new Error(
          `tasks[${i}].fallbackReasoningEffort "${fallbackReasoningEffort}" is not allowed for model "${fallbackModel}".`,
        );
      }
    }

    const allowedScope = assertStringArray(obj["allowedScope"], `tasks[${i}].allowedScope`);
    if (allowedScope.length === 0) {
      throw new Error(`tasks[${i}].allowedScope must not be empty.`);
    }
    for (const pattern of allowedScope) {
      if (
        pattern.includes("..") ||
        pattern.startsWith("/") ||
        pattern.toLowerCase().includes("runehalo")
      ) {
        throw new Error(`Unsafe allowedScope pattern in task "${id}": "${pattern}"`);
      }
    }

    const requiredDocs =
      obj["requiredDocs"] !== undefined
        ? assertStringArray(obj["requiredDocs"], `tasks[${i}].requiredDocs`).map((doc) =>
            normalizeRepoRelativePath(repoRoot, doc),
          )
        : undefined;

    if (obj["requiredChecks"] === undefined) {
      throw new Error(`tasks[${i}].requiredChecks must explicitly include all mandatory checks.`);
    }
    const rawChecks = assertStringArray(obj["requiredChecks"], `tasks[${i}].requiredChecks`);
    if (rawChecks.length === 0) {
      throw new Error(`tasks[${i}].requiredChecks must not be empty.`);
    }
    const requiredChecks: AuthorizedCheckId[] = [...new Set(rawChecks)].map((check) => {
      if (!VALID_CHECKS.has(check as AuthorizedCheckId)) {
        throw new Error(`Unauthorized check "${check}" in task "${id}".`);
      }
      return check as AuthorizedCheckId;
    });
    const missingMandatory = MANDATORY_UAO_CHECKS.filter((c) => !requiredChecks.includes(c));
    if (missingMandatory.length > 0) {
      throw new Error(
        `Task "${id}" is missing mandatory UAO checks: ${missingMandatory.join(", ")}.`,
      );
    }

    const revObj =
      obj["independentReview"] !== undefined
        ? assertObject(obj["independentReview"], `tasks[${i}].independentReview`)
        : { enabled: false };
    const revEnabled = Boolean(revObj["enabled"]);
    let revProvider: ProviderId | undefined;
    let revModel: string | undefined;
    let revEffort: ReasoningEffort | undefined;
    if (revEnabled) {
      revProvider =
        revObj["provider"] !== undefined
          ? assertProvider(revObj["provider"], `tasks[${i}].independentReview.provider`)
          : primaryProvider === "antigravity"
            ? "codex"
            : "antigravity";
      revModel = assertNonEmptyString(revObj["model"], `tasks[${i}].independentReview.model`);
      revEffort = assertEffort(
        revObj["reasoningEffort"] ?? "medium",
        `tasks[${i}].independentReview.reasoningEffort`,
      );
      const revEntry = modelMap.get(revModel);
      if (!revEntry || revEntry.provider !== revProvider) {
        throw new Error(
          `tasks[${i}].independentReview.model "${revModel}" is not authorized for provider "${revProvider}".`,
        );
      }
      if (!revEntry.allowedEfforts.includes(revEffort)) {
        throw new Error(
          `tasks[${i}].independentReview.reasoningEffort "${revEffort}" is not allowed for model "${revModel}".`,
        );
      }
    }

    const timeoutMs =
      typeof obj["timeoutMs"] === "number" &&
      Number.isInteger(obj["timeoutMs"]) &&
      obj["timeoutMs"] >= 500
        ? obj["timeoutMs"]
        : 600_000;

    const maxCorrectiveAttempts =
      typeof obj["maxCorrectiveAttempts"] === "number" &&
      Number.isInteger(obj["maxCorrectiveAttempts"]) &&
      obj["maxCorrectiveAttempts"] >= 0 &&
      obj["maxCorrectiveAttempts"] <= 2
        ? obj["maxCorrectiveAttempts"]
        : 2;

    tasks.push({
      id,
      name: taskName,
      objective,
      authorized,
      ...(typeof obj["phase"] === "string" && obj["phase"].trim() !== ""
        ? { phase: obj["phase"].trim() }
        : {}),
      dependencies,
      promptFile,
      primaryProvider,
      fallbackProvider,
      model,
      reasoningEffort,
      ...(fallbackModel !== undefined ? { fallbackModel } : {}),
      ...(fallbackReasoningEffort !== undefined ? { fallbackReasoningEffort } : {}),
      allowedScope,
      ...(requiredDocs !== undefined ? { requiredDocs } : {}),
      requiredChecks,
      independentReview: {
        enabled: revEnabled,
        ...(revProvider !== undefined ? { provider: revProvider } : {}),
        ...(revModel !== undefined ? { model: revModel } : {}),
        ...(revEffort !== undefined ? { reasoningEffort: revEffort } : {}),
      },
      timeoutMs,
      maxCorrectiveAttempts,
      ...(typeof obj["reuseSession"] === "boolean" ? { reuseSession: obj["reuseSession"] } : {}),
      ...(typeof obj["compactContextThresholdTokens"] === "number" &&
      Number.isInteger(obj["compactContextThresholdTokens"]) &&
      obj["compactContextThresholdTokens"] > 0
        ? { compactContextThresholdTokens: obj["compactContextThresholdTokens"] }
        : {}),
    });
  }

  // Validate dependency references and reject cycles.
  const depMap = new Map<string, readonly string[]>();
  for (const task of tasks) {
    for (const dep of task.dependencies) {
      if (!taskIds.has(dep)) {
        throw new Error(`Task "${task.id}" depends on unknown task "${dep}".`);
      }
      if (dep === task.id) {
        throw new Error(`Task "${task.id}" cannot depend on itself.`);
      }
    }
    depMap.set(task.id, task.dependencies);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): void => {
    if (visited.has(id)) {
      return;
    }
    if (visiting.has(id)) {
      throw new Error(`Circular dependency detected involving task "${id}".`);
    }
    visiting.add(id);
    for (const dep of depMap.get(id) ?? []) {
      visit(dep);
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const task of tasks) {
    visit(task.id);
  }

  return {
    version: 1,
    name,
    expectedBranch,
    minTestCount,
    lowQuotaThresholdPercent,
    budgetPolicy,
    allowedModels,
    tasks,
  };
}

export async function loadQueueConfig(configPath: string, repoRoot: string): Promise<QueueConfig> {
  const raw = await readFile(configPath, "utf8");
  const parsed: unknown = JSON.parse(raw);
  return validateQueueConfig(parsed, repoRoot);
}

export function computeQueueConfigSha256(config: QueueConfig): string {
  return computeCanonicalJsonSha256(config);
}

export function computeTaskSpecSha256(config: QueueConfig, task: QueueTaskConfig): string {
  const modelCatalogMap = new Map(config.allowedModels.map((m) => [m.id, m]));
  return computeCanonicalJsonSha256({
    queueName: config.name,
    expectedBranch: config.expectedBranch,
    minTestCount: config.minTestCount,
    budgetPolicy: config.budgetPolicy,
    task,
    primaryModelEntry: modelCatalogMap.get(task.model) ?? null,
    fallbackModelEntry: task.fallbackModel ? (modelCatalogMap.get(task.fallbackModel) ?? null) : null,
    reviewModelEntry: task.independentReview.model
      ? (modelCatalogMap.get(task.independentReview.model) ?? null)
      : null,
  });
}

export async function computePromptFileSha256(repoRoot: string, promptFile: string): Promise<string> {
  const rel = normalizeRepoRelativePath(repoRoot, promptFile);
  const content = await readFile(resolve(repoRoot, rel));
  return sha256Hex(content);
}

export interface TaskFingerprints {
  readonly configSha256: string;
  readonly tasks: Readonly<Record<string, { readonly taskSpecSha256: string; readonly promptSha256: string }>>;
}

export async function computeQueueFingerprints(
  config: QueueConfig,
  repoRoot: string,
): Promise<TaskFingerprints> {
  const tasks: Record<string, { readonly taskSpecSha256: string; readonly promptSha256: string }> = {};
  for (const task of config.tasks) {
    tasks[task.id] = {
      taskSpecSha256: computeTaskSpecSha256(config, task),
      promptSha256: await computePromptFileSha256(repoRoot, task.promptFile),
    };
  }
  return {
    configSha256: computeQueueConfigSha256(config),
    tasks,
  };
}

export function createInitialRunnerState(
  config: QueueConfig,
  fingerprints: TaskFingerprints,
): RunnerState {
  const now = new Date().toISOString();
  const tasks: Record<string, TaskRuntimeState> = {};
  for (const task of config.tasks) {
    const fp = fingerprints.tasks[task.id]!;
    tasks[task.id] = {
      id: task.id,
      state: task.authorized ? "pending" : "blocked",
      taskSpecSha256: fp.taskSpecSha256,
      promptSha256: fp.promptSha256,
      activeProvider: task.primaryProvider,
      activeModel: task.model,
      activeReasoningEffort: task.reasoningEffort,
      attempts: 0,
      correctiveAttempts: 0,
      contextRecoveries: 0,
      compactions: 0,
      providerSwitches: 0,
      sessionId: null,
      lastCheckpointPath: null,
      baselineSnapshot: null,
      lastError: task.authorized ? null : "Task is not marked as authorized.",
      lastFailureCategory: "none",
      lastValidation: null,
      switches: [],
      updatedAt: now,
    };
  }

  return {
    version: 1,
    queueName: config.name,
    configSha256: fingerprints.configSha256,
    queueStatus: "idle",
    pauseState: "none",
    pauseReason: null,
    requiresManualDecision: false,
    updatedAt: now,
    validatedBaseline: null,
    exhaustedProviders: [],
    tasks,
    metrics: [],
  };
}

function validateTaskRuntimeState(raw: unknown, key: string): TaskRuntimeState {
  const obj = assertObject(raw, `state.tasks["${key}"]`);
  const id = assertSafeIdentifier(
    assertNonEmptyString(obj["id"], `state.tasks["${key}"].id`),
    `state.tasks["${key}"].id`,
  );
  if (id !== key) {
    throw new Error(`State task key "${key}" does not match task.id "${id}".`);
  }
  const state = assertNonEmptyString(obj["state"], `state.tasks["${key}"].state`);
  if (!VALID_TASK_STATES.has(state as TaskState)) {
    throw new Error(`Invalid task state "${state}" for task "${key}".`);
  }
  const activeProvider = assertProvider(
    obj["activeProvider"],
    `state.tasks["${key}"].activeProvider`,
  );
  const activeModel = assertNonEmptyString(
    obj["activeModel"],
    `state.tasks["${key}"].activeModel`,
  );
  const activeReasoningEffort = assertEffort(
    obj["activeReasoningEffort"],
    `state.tasks["${key}"].activeReasoningEffort`,
  );
  const taskSpecSha256 = assertNonEmptyString(
    obj["taskSpecSha256"],
    `state.tasks["${key}"].taskSpecSha256`,
  );
  const promptSha256 = assertNonEmptyString(
    obj["promptSha256"],
    `state.tasks["${key}"].promptSha256`,
  );

  for (const numField of [
    "attempts",
    "correctiveAttempts",
    "contextRecoveries",
    "compactions",
    "providerSwitches",
  ] as const) {
    const val = obj[numField];
    if (typeof val !== "number" || !Number.isInteger(val) || val < 0) {
      throw new Error(`state.tasks["${key}"].${numField} must be a non-negative integer.`);
    }
  }

  if (obj["sessionId"] !== null && typeof obj["sessionId"] !== "string") {
    throw new Error(`state.tasks["${key}"].sessionId must be string or null.`);
  }
  if (obj["lastCheckpointPath"] !== null && typeof obj["lastCheckpointPath"] !== "string") {
    throw new Error(`state.tasks["${key}"].lastCheckpointPath must be string or null.`);
  }
  if (obj["lastError"] !== null && typeof obj["lastError"] !== "string") {
    throw new Error(`state.tasks["${key}"].lastError must be string or null.`);
  }
  if (!Array.isArray(obj["switches"])) {
    throw new Error(`state.tasks["${key}"].switches must be an array.`);
  }

  const baselineSnapshot =
    obj["baselineSnapshot"] === null
      ? null
      : validateWorkspaceBaselineSnapshot(
          obj["baselineSnapshot"],
          `state.tasks["${key}"].baselineSnapshot`,
        );

  return {
    id,
    state: state as TaskState,
    taskSpecSha256,
    promptSha256,
    activeProvider,
    activeModel,
    activeReasoningEffort,
    attempts: obj["attempts"] as number,
    correctiveAttempts: obj["correctiveAttempts"] as number,
    contextRecoveries: obj["contextRecoveries"] as number,
    compactions: obj["compactions"] as number,
    providerSwitches: obj["providerSwitches"] as number,
    sessionId: obj["sessionId"] as string | null,
    lastCheckpointPath: obj["lastCheckpointPath"] as string | null,
    baselineSnapshot,
    lastError: obj["lastError"] as string | null,
    lastFailureCategory: assertNonEmptyString(
      obj["lastFailureCategory"],
      `state.tasks["${key}"].lastFailureCategory`,
    ) as TaskRuntimeState["lastFailureCategory"],
    lastValidation: (obj["lastValidation"] ?? null) as TaskRuntimeState["lastValidation"],
    switches: obj["switches"] as TaskRuntimeState["switches"],
    updatedAt: assertNonEmptyString(obj["updatedAt"], `state.tasks["${key}"].updatedAt`),
  };
}

export function validateRunnerState(raw: unknown): RunnerState {
  const obj = assertObject(raw, "runner state");
  if (obj["version"] !== 1) {
    throw new Error("Unsupported or missing runner state version (expected 1).");
  }
  const queueName = assertNonEmptyString(obj["queueName"], "state.queueName");
  const configSha256 = assertNonEmptyString(obj["configSha256"], "state.configSha256");
  const queueStatus = assertNonEmptyString(obj["queueStatus"], "state.queueStatus");
  if (!VALID_QUEUE_STATUSES.has(queueStatus as QueueStatus)) {
    throw new Error(`Invalid state.queueStatus: "${queueStatus}".`);
  }
  const pauseState = assertNonEmptyString(obj["pauseState"], "state.pauseState");
  if (!VALID_PAUSE_STATES.has(pauseState as PauseState)) {
    throw new Error(`Invalid state.pauseState: "${pauseState}".`);
  }
  if (obj["pauseReason"] !== null && typeof obj["pauseReason"] !== "string") {
    throw new Error("state.pauseReason must be string or null.");
  }
  if (typeof obj["requiresManualDecision"] !== "boolean") {
    throw new Error("state.requiresManualDecision must be a boolean.");
  }
  const updatedAt = assertNonEmptyString(obj["updatedAt"], "state.updatedAt");
  const validatedBaseline =
    obj["validatedBaseline"] === null
      ? null
      : validateWorkspaceBaselineSnapshot(obj["validatedBaseline"], "state.validatedBaseline");

  if (!Array.isArray(obj["exhaustedProviders"])) {
    throw new Error("state.exhaustedProviders must be an array.");
  }
  const exhaustedProviders = obj["exhaustedProviders"].map((p, idx) =>
    assertProvider(p, `state.exhaustedProviders[${idx}]`),
  );

  const tasksObj = assertObject(obj["tasks"], "state.tasks");
  const tasks: Record<string, TaskRuntimeState> = {};
  for (const [key, val] of Object.entries(tasksObj)) {
    tasks[key] = validateTaskRuntimeState(val, key);
  }

  if (!Array.isArray(obj["metrics"])) {
    throw new Error("state.metrics must be an array.");
  }

  return {
    version: 1,
    queueName,
    configSha256,
    queueStatus: queueStatus as QueueStatus,
    pauseState: pauseState as PauseState,
    pauseReason: obj["pauseReason"] as string | null,
    requiresManualDecision: obj["requiresManualDecision"],
    updatedAt,
    validatedBaseline,
    exhaustedProviders,
    tasks,
    metrics: obj["metrics"] as RunnerState["metrics"],
  };
}

export function verifyStateMatchesConfig(
  state: RunnerState,
  config: QueueConfig,
  fingerprints: TaskFingerprints,
): void {
  if (state.queueName !== config.name) {
    throw new Error(
      `Persisted state belongs to queue "${state.queueName}", not "${config.name}".`,
    );
  }
  if (state.configSha256 !== fingerprints.configSha256) {
    throw new Error(
      `Queue configuration changed after authorization (state configSha256=${state.configSha256.slice(0, 12)}, current=${fingerprints.configSha256.slice(0, 12)}).`,
    );
  }

  for (const task of config.tasks) {
    const persisted = state.tasks[task.id];
    const currentFp = fingerprints.tasks[task.id]!;
    if (!persisted) {
      throw new Error(
        `Persisted state is missing task "${task.id}"; queue definition changed after initialization.`,
      );
    }
    if (persisted.taskSpecSha256 !== currentFp.taskSpecSha256) {
      throw new Error(
        `Task "${task.id}" specification (model, effort, scope, or permissions) changed after authorization.`,
      );
    }
    if (persisted.promptSha256 !== currentFp.promptSha256) {
      throw new Error(
        `Prompt file "${task.promptFile}" for task "${task.id}" was modified after authorization.`,
      );
    }
  }
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, filePath);
}

export class RunnerStateStore {
  readonly statePath: string;
  readonly pauseRequestPath: string;
  readonly checkpointsDir: string;
  readonly resultsDir: string;

  constructor(runtimeDir: string) {
    this.statePath = join(runtimeDir, "state.json");
    this.pauseRequestPath = join(runtimeDir, "pause-request.json");
    this.checkpointsDir = join(runtimeDir, "checkpoints");
    this.resultsDir = join(runtimeDir, "results");
  }

  async loadExisting(): Promise<RunnerState | null> {
    let raw: string;
    try {
      raw = await readFile(this.statePath, "utf8");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        return null;
      }
      throw err;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(
        `Corrupted runner state JSON at "${this.statePath}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return validateRunnerState(parsed);
  }

  async loadOrInit(
    config: QueueConfig,
    repoRoot: string,
    options: { readonly createIfMissing?: boolean } = {},
  ): Promise<RunnerState> {
    const fingerprints = await computeQueueFingerprints(config, repoRoot);
    const existing = await this.loadExisting();
    if (existing !== null) {
      verifyStateMatchesConfig(existing, config, fingerprints);
      return existing;
    }
    const initial = createInitialRunnerState(config, fingerprints);
    if (options.createIfMissing !== false) {
      await this.save(initial);
    }
    return initial;
  }

  async save(state: RunnerState): Promise<void> {
    await writeFileAtomic(this.statePath, `${JSON.stringify(state, null, 2)}\n`);
  }

  async writePauseRequest(reason: string): Promise<PauseRequestPayload> {
    const payload: PauseRequestPayload = {
      requestedAt: new Date().toISOString(),
      reason: reason.trim() || "Paused by operator",
      requestedByPid: process.pid,
    };
    await writeFileAtomic(this.pauseRequestPath, `${JSON.stringify(payload, null, 2)}\n`);
    return payload;
  }

  async readPauseRequest(): Promise<PauseRequestPayload | null> {
    let raw: string;
    try {
      raw = await readFile(this.pauseRequestPath, "utf8");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        return null;
      }
      throw err;
    }
    try {
      const obj = assertObject(JSON.parse(raw), "pause-request");
      return {
        requestedAt: assertNonEmptyString(obj["requestedAt"], "pause-request.requestedAt"),
        reason: assertNonEmptyString(obj["reason"], "pause-request.reason"),
        requestedByPid:
          typeof obj["requestedByPid"] === "number" ? obj["requestedByPid"] : -1,
      };
    } catch {
      return {
        requestedAt: new Date().toISOString(),
        reason: "Pause requested (unreadable payload).",
        requestedByPid: -1,
      };
    }
  }

  async clearPauseRequest(): Promise<void> {
    await unlink(this.pauseRequestPath).catch(() => undefined);
  }

  async saveTaskResultSummary(taskId: string, payload: unknown): Promise<string> {
    const safeId = assertSafeIdentifier(taskId, "taskId");
    const outPath = assertSafeSubpath(
      this.resultsDir,
      join(this.resultsDir, `${safeId}.json`),
      "taskResultPath",
    );
    await writeFileAtomic(outPath, `${JSON.stringify(payload, null, 2)}\n`);
    return outPath;
  }
}
