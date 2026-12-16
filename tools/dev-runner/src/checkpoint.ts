// Structured task checkpoints and handoff prompt generation without transcripts or secrets.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Checkpoint, ProviderId, QueueTaskConfig, ReasoningEffort } from "./types.js";
import { redactSecrets, truncateSafe } from "./security.js";

export interface BuildCheckpointInput {
  readonly task: QueueTaskConfig;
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
    taskId: input.task.id,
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
    baseCommit: input.baseCommit.trim(),
    branch: input.branch.trim(),
    sessionId: input.sessionId,
  };
}

export async function saveCheckpoint(
  checkpointsDir: string,
  checkpoint: Checkpoint,
): Promise<string> {
  const fileName = `${checkpoint.taskId}-attempt-${checkpoint.attempt}.json`;
  const filePath = join(checkpointsDir, fileName);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(checkpoint, null, 2)}\n`, "utf8");
  return filePath;
}

export async function loadCheckpoint(filePath: string): Promise<Checkpoint> {
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as Checkpoint;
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
    redactSecrets(options.specMarkdown.trim()),
  ];

  if (options.checkpoint) {
    const cp = options.checkpoint;
    sections.push(
      "",
      "## Continuation Checkpoint (Resume Without Repeating Validated Work)",
      `- Base branch / commit: ${cp.branch} (${cp.baseCommit})`,
      `- Previous provider / model: ${cp.provider} / ${cp.model} (${cp.reasoningEffort})`,
      `- Modified files so far: ${cp.modifiedFiles.length > 0 ? cp.modifiedFiles.join(", ") : "(none)"}`,
      `- Completed work: ${cp.completedWork.length > 0 ? cp.completedWork.join("; ") : "(none)"}`,
      `- Pending work: ${cp.pendingWork.length > 0 ? cp.pendingWork.join("; ") : "(complete remaining specification)"}`,
      `- Technical decisions: ${cp.technicalDecisions.length > 0 ? cp.technicalDecisions.join("; ") : "(none recorded)"}`,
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
    redactSecrets(options.specMarkdown.trim()),
    "",
    "## Required Verdict Format",
    'Begin your final response with either "VERDICT: APPROVE" or "VERDICT: REJECT" followed by concise technical findings.',
  ].join("\n");
}
