// Structured task checkpoints with integrity binding, runtime validation, and atomic persistence.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type {
  Checkpoint,
  CheckpointValidationStatus,
  ProviderId,
  QueueTaskConfig,
  ReasoningEffort,
  WorkspaceBaselineSnapshot,
  WorkspaceFileEntry,
} from "./types.js";
import {
  assertSafeIdentifier,
  assertSafeSubpath,
  redactSecrets,
  truncateSafe,
} from "./security.js";

const VALID_PROVIDERS = new Set<ProviderId>(["antigravity", "codex"]);
const VALID_EFFORTS = new Set<ReasoningEffort>(["low", "medium", "high", "xhigh"]);
const VALID_VALIDATION_STATUSES = new Set<CheckpointValidationStatus>([
  "not_run",
  "passed",
  "failed",
  "unknown",
]);
const VALID_FILE_KINDS = new Set(["file", "symlink", "directory", "missing", "other"]);

export interface BuildCheckpointInput {
  readonly queueName: string;
  readonly task: QueueTaskConfig;
  readonly promptSha256: string;
  readonly taskSpecSha256: string;
  readonly attempt: number;
  readonly provider: ProviderId;
  readonly model: string;
  readonly reasoningEffort: ReasoningEffort;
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

function sanitizeList(items: readonly string[], maxItems = 30, maxLen = 400): string[] {
  return items
    .slice(0, maxItems)
    .map((item) => truncateSafe(item.trim(), maxLen))
    .filter((item) => item !== "");
}

export function buildCheckpoint(input: BuildCheckpointInput): Checkpoint {
  const requirements: string[] = [
    `Allowed scope: ${input.task.allowedScope.join(", ")}`,
    `Required checks: ${input.task.requiredChecks.join(", ")}`,
    ...(input.task.requiredDocs && input.task.requiredDocs.length > 0
      ? [`Required docs: ${input.task.requiredDocs.join(", ")}`]
      : []),
    "Do not modify runner files, checks, main branch, or files outside allowed scope.",
    "Do not run git commit, push, merge, or branch deletion.",
    "Do not invoke subagents or recursive CLI runners.",
  ];

  return {
    version: 1,
    queueName: input.queueName,
    taskId: assertSafeIdentifier(input.task.id, "checkpoint.taskId"),
    promptFile: input.task.promptFile,
    promptSha256: input.promptSha256,
    taskSpecSha256: input.taskSpecSha256,
    attempt: input.attempt,
    savedAt: new Date().toISOString(),
    provider: input.provider,
    model: input.model,
    reasoningEffort: input.reasoningEffort,
    objective: truncateSafe(input.task.objective, 1000),
    requirements: sanitizeList(requirements),
    technicalDecisions: sanitizeList(input.technicalDecisions),
    modifiedFiles: sanitizeList(input.modifiedFiles, 100, 300),
    completedWork: sanitizeList(input.completedWork),
    pendingWork: sanitizeList(input.pendingWork),
    testsRun: sanitizeList(input.testsRun),
    resultsAndErrors: sanitizeList(input.resultsAndErrors, 20, 600),
    baseCommit: input.baseCommit.trim() || "unknown",
    branch: input.branch.trim() || "unknown",
    sessionId: input.sessionId,
    validationStatus: input.validationStatus,
    baselineSnapshot: input.baselineSnapshot,
    pendingSnapshot: input.pendingSnapshot,
  };
}

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  return value as Record<string, unknown>;
}

function assertString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value;
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`);
  }
  return value;
}

function assertStringList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) {
    throw new Error(`${label} must be an array of strings.`);
  }
  return [...value];
}

export function validateWorkspaceBaselineSnapshot(
  raw: unknown,
  label: string,
): WorkspaceBaselineSnapshot {
  const obj = assertObject(raw, label);
  const branch = assertNonEmptyString(obj["branch"], `${label}.branch`);
  const headCommit = assertNonEmptyString(obj["headCommit"], `${label}.headCommit`);
  const filesObj = assertObject(obj["files"], `${label}.files`);
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(headCommit)) throw new Error(`Invalid ${label}.headCommit.`);
  const files: Record<string, WorkspaceFileEntry> = Object.create(null);

  for (const [key, entryRaw] of Object.entries(filesObj)) {
    const entry = assertObject(entryRaw, `${label}.files["${key}"]`);
    const kind = assertString(entry["kind"], `${label}.files["${key}"].kind`);
    if (!VALID_FILE_KINDS.has(kind)) {
      throw new Error(`Invalid file kind "${kind}" in ${label}.files["${key}"].`);
    }
    if (typeof entry["exists"] !== "boolean") {
      throw new Error(`${label}.files["${key}"].exists must be a boolean.`);
    }
    const worktreeHash = entry["worktreeHash"];
    const indexOid = entry["indexOid"];
    const linkTarget = entry["linkTarget"];
    if (worktreeHash !== null && typeof worktreeHash !== "string") {
      throw new Error(`${label}.files["${key}"].worktreeHash must be string or null.`);
    }
    if (indexOid !== null && typeof indexOid !== "string") {
      throw new Error(`${label}.files["${key}"].indexOid must be string or null.`);
    }
    if (linkTarget !== null && typeof linkTarget !== "string") {
      throw new Error(`${label}.files["${key}"].linkTarget must be string or null.`);
    }
    const indexMode = entry["indexMode"];
    if (key !== entry["path"] || key.startsWith("/") || key.split("/").some((v) => !v || v === ".." || v === ".") ||
        entry["exists"] !== (kind !== "missing") ||
        (kind === "symlink") !== (linkTarget !== null) ||
        (indexMode === null) !== (indexOid === null) ||
        (indexMode !== null && (typeof indexMode !== "string" || !/^\d{6}$/.test(indexMode))) ||
        (indexOid !== null && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(indexOid)) ||
        (kind === "file" && !/^\d+:[a-f0-9]{64}$/.test(worktreeHash ?? "")) ||
        (kind === "symlink" && !/^[a-f0-9]{64}$/.test(worktreeHash ?? "")) ||
        ((kind === "missing" || kind === "directory") && worktreeHash !== null)) {
      throw new Error(`Inconsistent ${label} entry for "${key}".`);
    }
    files[key] = {
      indexMode,
      path: assertNonEmptyString(entry["path"], `${label}.files["${key}"].path`),
      statusXY: assertString(entry["statusXY"], `${label}.files["${key}"].statusXY`),
      exists: entry["exists"],
      kind: kind as WorkspaceFileEntry["kind"],
      worktreeHash,
      indexOid,
      linkTarget,
    };
  }

  return { branch, headCommit, files };
}

export function validateCheckpoint(raw: unknown): Checkpoint {
  const obj = assertObject(raw, "checkpoint");
  if (obj["version"] !== 1) {
    throw new Error("Unsupported or missing checkpoint version (expected 1).");
  }
  const provider = assertNonEmptyString(obj["provider"], "checkpoint.provider");
  if (!VALID_PROVIDERS.has(provider as ProviderId)) {
    throw new Error(`Invalid checkpoint provider: "${provider}".`);
  }
  const effort = assertNonEmptyString(obj["reasoningEffort"], "checkpoint.reasoningEffort");
  if (!VALID_EFFORTS.has(effort as ReasoningEffort)) {
    throw new Error(`Invalid checkpoint reasoningEffort: "${effort}".`);
  }
  const validationStatus = assertNonEmptyString(
    obj["validationStatus"],
    "checkpoint.validationStatus",
  );
  if (!VALID_VALIDATION_STATUSES.has(validationStatus as CheckpointValidationStatus)) {
    throw new Error(`Invalid checkpoint validationStatus: "${validationStatus}".`);
  }
  if (typeof obj["attempt"] !== "number" || !Number.isInteger(obj["attempt"]) || obj["attempt"] < 0) {
    throw new Error("checkpoint.attempt must be a non-negative integer.");
  }
  const sessionId = obj["sessionId"];
  if (sessionId !== null && typeof sessionId !== "string") {
    throw new Error("checkpoint.sessionId must be string or null.");
  }

  if (typeof obj["savedAt"] !== "string" || !Number.isFinite(Date.parse(obj["savedAt"])) ||
      !Number.isSafeInteger(obj["attempt"])) throw new Error("Invalid checkpoint timestamp or attempt.");
  return {
    version: 1,
    queueName: assertNonEmptyString(obj["queueName"], "checkpoint.queueName"),
    taskId: assertSafeIdentifier(
      assertNonEmptyString(obj["taskId"], "checkpoint.taskId"),
      "checkpoint.taskId",
    ),
    promptFile: assertNonEmptyString(obj["promptFile"], "checkpoint.promptFile"),
    promptSha256: assertNonEmptyString(obj["promptSha256"], "checkpoint.promptSha256"),
    taskSpecSha256: assertNonEmptyString(obj["taskSpecSha256"], "checkpoint.taskSpecSha256"),
    attempt: obj["attempt"],
    savedAt: assertNonEmptyString(obj["savedAt"], "checkpoint.savedAt"),
    provider: provider as ProviderId,
    model: assertNonEmptyString(obj["model"], "checkpoint.model"),
    reasoningEffort: effort as ReasoningEffort,
    objective: assertNonEmptyString(obj["objective"], "checkpoint.objective"),
    requirements: assertStringList(obj["requirements"], "checkpoint.requirements"),
    technicalDecisions: assertStringList(obj["technicalDecisions"], "checkpoint.technicalDecisions"),
    modifiedFiles: assertStringList(obj["modifiedFiles"], "checkpoint.modifiedFiles"),
    completedWork: assertStringList(obj["completedWork"], "checkpoint.completedWork"),
    pendingWork: assertStringList(obj["pendingWork"], "checkpoint.pendingWork"),
    testsRun: assertStringList(obj["testsRun"], "checkpoint.testsRun"),
    resultsAndErrors: assertStringList(obj["resultsAndErrors"], "checkpoint.resultsAndErrors"),
    baseCommit: assertNonEmptyString(obj["baseCommit"], "checkpoint.baseCommit"),
    branch: assertNonEmptyString(obj["branch"], "checkpoint.branch"),
    sessionId,
    validationStatus: validationStatus as CheckpointValidationStatus,
    pendingSnapshot: validateWorkspaceBaselineSnapshot(obj["pendingSnapshot"], "checkpoint.pendingSnapshot"),
    baselineSnapshot: validateWorkspaceBaselineSnapshot(
      obj["baselineSnapshot"],
      "checkpoint.baselineSnapshot",
    ),
  };
}

export async function saveCheckpoint(
  checkpointsDir: string,
  checkpoint: Checkpoint,
): Promise<string> {
  const safeTaskId = assertSafeIdentifier(checkpoint.taskId, "checkpoint.taskId");
  const fileName = `${safeTaskId}-attempt-${checkpoint.attempt}.json`;
  const filePath = assertSafeSubpath(checkpointsDir, join(checkpointsDir, fileName), "checkpointPath");
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(checkpoint, null, 2)}\n`, "utf8");
  await rename(tempPath, filePath);
  return filePath;
}

export interface ExpectedCheckpointBinding {
  readonly checkpointsDir?: string;
  readonly queueName: string;
  readonly taskId: string;
  readonly taskSpecSha256: string;
  readonly promptSha256: string;
}

export async function loadCheckpoint(
  filePath: string,
  expected?: ExpectedCheckpointBinding,
): Promise<Checkpoint> {
  if (expected?.checkpointsDir) {
    assertSafeSubpath(expected.checkpointsDir, filePath, "checkpointPath");
  }
  const raw = await readFile(filePath, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Corrupted checkpoint JSON at "${filePath}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  const cp = validateCheckpoint(parsed);

  if (expected) {
    if (cp.queueName !== expected.queueName) {
      throw new Error(
        `Checkpoint queueName "${cp.queueName}" does not match current queue "${expected.queueName}".`,
      );
    }
    if (cp.taskId !== expected.taskId) {
      throw new Error(
        `Checkpoint taskId "${cp.taskId}" does not match expected task "${expected.taskId}".`,
      );
    }
    if (cp.taskSpecSha256 !== expected.taskSpecSha256) {
      throw new Error(
        `Checkpoint for task "${cp.taskId}" does not match current authorized task specification.`,
      );
    }
    if (cp.promptSha256 !== expected.promptSha256) {
      throw new Error(
        `Checkpoint for task "${cp.taskId}" does not match current prompt file hash.`,
      );
    }
  }

  return cp;
}

export function buildExecutionPrompt(options: {
  readonly task: QueueTaskConfig;
  readonly specMarkdown: string;
  readonly checkpoint?: Checkpoint | null;
  readonly correctiveInstructions?: readonly string[];
}): string {
  const sections: string[] = [
    `# Authorized UAO Development Task: ${options.task.name} (${options.task.id})`,
    "",
    "## Mandatory Execution Rules",
    `- Objective: ${options.task.objective}`,
    `- Allowed file scope: ${options.task.allowedScope.join(", ")}`,
    ...(options.task.requiredDocs && options.task.requiredDocs.length > 0
      ? [`- Required documentation updates: ${options.task.requiredDocs.join(", ")}`]
      : []),
    "- Do NOT modify files outside the allowed scope or any dev-runner/check configuration.",
    "- Do NOT run git commit, git push, git merge, or delete branches.",
    "- Do NOT invoke subagents, nested CLIs, sudo, or access external repositories.",
    "- Preserve all existing tests.",
    "",
    "## Specification",
    redactSecrets(options.specMarkdown),
  ];

  if (options.checkpoint) {
    const cp = options.checkpoint;
    sections.push(
      "",
      "## Continuation Checkpoint (Resume Without Repeating Validated Work)",
      `- Prompt reference / SHA-256: ${cp.promptFile} (${cp.promptSha256})`,
      `- Base branch / commit: ${cp.branch} (${cp.baseCommit})`,
      `- Previous provider / model: ${cp.provider} / ${cp.model} (${cp.reasoningEffort})`,
      `- Previous validation status: ${cp.validationStatus}`,
      `- Modified files so far: ${cp.modifiedFiles.length > 0 ? cp.modifiedFiles.join(", ") : "(none)"}`,
      `- Completed work: ${cp.completedWork.length > 0 ? cp.completedWork.join("; ") : "(none verified)"}`,
      `- Pending work: ${cp.pendingWork.length > 0 ? cp.pendingWork.join("; ") : "(complete remaining specification)"}`,
      `- Technical decisions: ${cp.technicalDecisions.length > 0 ? cp.technicalDecisions.join("; ") : "(unknown)"}`,
      `- Tests run: ${cp.testsRun.length > 0 ? cp.testsRun.join("; ") : "(none)"}`,
      `- Previous results / errors: ${cp.resultsAndErrors.length > 0 ? cp.resultsAndErrors.join(" | ") : "(none)"}`,
    );
  }

  if (options.correctiveInstructions && options.correctiveInstructions.length > 0) {
    sections.push(
      "",
      "## Corrective Action Required",
      "The previous attempt failed independent validation. Fix these concrete issues:",
      ...options.correctiveInstructions.map((item) => `- ${redactSecrets(item)}`),
    );
  }

  return `${sections.join("\n")}\n`;
}

export function buildReadOnlyReviewPrompt(options: {
  readonly task: QueueTaskConfig;
  readonly specMarkdown: string;
  readonly modifiedFiles: readonly string[];
}): string {
  return [
    `# Independent Read-Only Review: ${options.task.name} (${options.task.id})`,
    "",
    "You are running in strict READ-ONLY mode. Do NOT modify any files.",
    "Review the current repository changes against the task specification, security boundaries, and code quality.",
    "",
    `- Objective: ${options.task.objective}`,
    `- Allowed scope: ${options.task.allowedScope.join(", ")}`,
    `- Modified files: ${options.modifiedFiles.length > 0 ? options.modifiedFiles.join(", ") : "(none)"}`,
    "",
    "## Specification",
    redactSecrets(options.specMarkdown),
    "",
    "## Required Verdict Format",
    'Emit exactly one verdict line as the very first line of your response: either "VERDICT: APPROVE" or "VERDICT: REJECT".',
    "Do not repeat or contradict the VERDICT line anywhere else in your response.",
  ].join("\n");
}
