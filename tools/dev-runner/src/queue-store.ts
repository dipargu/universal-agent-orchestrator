// Queue configuration validation and atomic state/results persistence.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type {
  AuthorizedCheckId,
  ModelCatalogEntry,
  ProviderId,
  QueueConfig,
  QueueTaskConfig,
  ReasoningEffort,
  RunnerState,
  TaskRuntimeState,
} from "./types.js";
import { normalizeRepoRelativePath } from "./security.js";

const VALID_PROVIDERS = new Set<ProviderId>(["antigravity", "codex"]);
const VALID_EFFORTS = new Set<ReasoningEffort>(["low", "medium", "high", "xhigh"]);
const VALID_CHECKS = new Set<AuthorizedCheckId>([
  "git_diff_check",
  "npm_build",
  "npm_typecheck",
  "npm_test",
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

export function validateQueueConfig(raw: unknown, repoRoot: string): QueueConfig {
  const root = assertObject(raw, "queue config");
  if (root["version"] !== 1) {
    throw new Error("queue config version must be 1.");
  }

  const name = assertNonEmptyString(root["name"], "name");
  const expectedBranch = assertNonEmptyString(root["expectedBranch"], "expectedBranch");
  if (expectedBranch === "main" || expectedBranch === "master") {
    throw new Error(`expectedBranch cannot be protected branch "${expectedBranch}".`);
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
    const id = assertNonEmptyString(obj["id"], `tasks[${i}].id`);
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
      if (pattern.includes("..") || pattern.startsWith("/") || pattern.toLowerCase().includes("runehalo")) {
        throw new Error(`Unsafe allowedScope pattern in task "${id}": "${pattern}"`);
      }
    }

    const requiredDocs =
      obj["requiredDocs"] !== undefined
        ? assertStringArray(obj["requiredDocs"], `tasks[${i}].requiredDocs`).map((doc) =>
            normalizeRepoRelativePath(repoRoot, doc),
          )
        : undefined;

    const rawChecks =
      obj["requiredChecks"] !== undefined
        ? assertStringArray(obj["requiredChecks"], `tasks[${i}].requiredChecks`)
        : ["git_diff_check", "npm_build", "npm_typecheck", "npm_test"];
    const requiredChecks: AuthorizedCheckId[] = rawChecks.map((check) => {
      if (!VALID_CHECKS.has(check as AuthorizedCheckId)) {
        throw new Error(`Unauthorized check "${check}" in task "${id}".`);
      }
      return check as AuthorizedCheckId;
    });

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
    allowedModels,
    tasks,
  };
}

export async function loadQueueConfig(configPath: string, repoRoot: string): Promise<QueueConfig> {
  const raw = await readFile(configPath, "utf8");
  const parsed: unknown = JSON.parse(raw);
  return validateQueueConfig(parsed, repoRoot);
}

export function createInitialRunnerState(config: QueueConfig): RunnerState {
  const now = new Date().toISOString();
  const tasks: Record<string, TaskRuntimeState> = {};
  for (const task of config.tasks) {
    tasks[task.id] = {
      id: task.id,
      state: task.authorized ? "pending" : "blocked",
      activeProvider: task.primaryProvider,
      activeModel: task.model,
      activeReasoningEffort: task.reasoningEffort,
      attempts: 0,
      correctiveAttempts: 0,
      compactions: 0,
      providerSwitches: 0,
      sessionId: null,
      lastCheckpointPath: null,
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
    queueStatus: "idle",
    pauseReason: null,
    updatedAt: now,
    exhaustedProviders: [],
    tasks,
    metrics: [],
  };
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, filePath);
}

export class RunnerStateStore {
  readonly statePath: string;
  readonly checkpointsDir: string;
  readonly resultsDir: string;
  readonly lockPath: string;

  constructor(runtimeDir: string) {
    this.statePath = join(runtimeDir, "state.json");
    this.checkpointsDir = join(runtimeDir, "checkpoints");
    this.resultsDir = join(runtimeDir, "results");
    this.lockPath = join(runtimeDir, "writer.lock");
  }

  async loadOrInit(config: QueueConfig): Promise<RunnerState> {
    try {
      const raw = await readFile(this.statePath, "utf8");
      const loaded = JSON.parse(raw) as RunnerState;
      // Merge any newly added authorized tasks without overwriting existing progress.
      const mergedTasks: Record<string, TaskRuntimeState> = { ...loaded.tasks };
      const now = new Date().toISOString();
      for (const task of config.tasks) {
        if (!mergedTasks[task.id]) {
          mergedTasks[task.id] = {
            id: task.id,
            state: task.authorized ? "pending" : "blocked",
            activeProvider: task.primaryProvider,
            activeModel: task.model,
            activeReasoningEffort: task.reasoningEffort,
            attempts: 0,
            correctiveAttempts: 0,
            compactions: 0,
            providerSwitches: 0,
            sessionId: null,
            lastCheckpointPath: null,
            lastError: task.authorized ? null : "Task is not marked as authorized.",
            lastFailureCategory: "none",
            lastValidation: null,
            switches: [],
            updatedAt: now,
          };
        }
      }
      return {
        ...loaded,
        tasks: mergedTasks,
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        const initial = createInitialRunnerState(config);
        await this.save(initial);
        return initial;
      }
      throw err;
    }
  }

  async save(state: RunnerState): Promise<void> {
    await writeFileAtomic(this.statePath, `${JSON.stringify(state, null, 2)}\n`);
  }

  async saveTaskResultSummary(taskId: string, payload: unknown): Promise<string> {
    const outPath = join(this.resultsDir, `${taskId}.json`);
    await writeFileAtomic(outPath, `${JSON.stringify(payload, null, 2)}\n`);
    return outPath;
  }
}
