import type { PermissionDecision, TaskStatus } from "../contracts/index.js";

export class DuplicateEntityError extends Error {
  readonly entity: "task" | "agent" | "provider";
  readonly entityId: string;

  constructor(entity: "task" | "agent" | "provider", entityId: string) {
    super(`Duplicate ${entity} identifier: ${entityId}`);
    this.name = "DuplicateEntityError";
    this.entity = entity;
    this.entityId = entityId;
  }
}

export class TaskNotFoundError extends Error {
  readonly taskId: string;

  constructor(taskId: string) {
    super(`Task not found: ${taskId}`);
    this.name = "TaskNotFoundError";
    this.taskId = taskId;
  }
}

export class UnknownAgentError extends Error {
  readonly agentId: string | undefined;

  constructor(agentId?: string) {
    super(
      agentId !== undefined ? `Unknown agent: ${agentId}` : "Unknown agent.",
    );
    this.name = "UnknownAgentError";
    this.agentId = agentId;
  }
}

export class AgentDisabledError extends Error {
  readonly agentId: string | undefined;

  constructor(agentId?: string) {
    super(
      agentId !== undefined
        ? `Agent is disabled: ${agentId}`
        : "Agent is disabled.",
    );
    this.name = "AgentDisabledError";
    this.agentId = agentId;
  }
}

export class UnknownProviderError extends Error {
  readonly providerId: string | undefined;

  constructor(providerId?: string) {
    super(
      providerId !== undefined
        ? `Unknown provider: ${providerId}`
        : "Unknown provider.",
    );
    this.name = "UnknownProviderError";
    this.providerId = providerId;
  }
}

export class AgentNotAssignedError extends Error {
  readonly taskId: string;

  constructor(taskId: string) {
    super(`Task has no assigned agent: ${taskId}`);
    this.name = "AgentNotAssignedError";
    this.taskId = taskId;
  }
}

export class InvalidTaskTransitionError extends Error {
  readonly from: TaskStatus | undefined;
  readonly to: TaskStatus;

  constructor(from: TaskStatus | undefined, to: TaskStatus) {
    super(
      from !== undefined
        ? `Invalid task transition: ${from} -> ${to}`
        : `Invalid task transition to ${to}.`,
    );
    this.name = "InvalidTaskTransitionError";
    this.from = from;
    this.to = to;
  }
}

export class EngineBusyError extends Error {
  readonly activeTaskId: string | undefined;

  constructor(activeTaskId?: string) {
    super(
      activeTaskId !== undefined
        ? `TaskEngine is busy executing task: ${activeTaskId}`
        : "TaskEngine is busy executing another task.",
    );
    this.name = "EngineBusyError";
    this.activeTaskId = activeTaskId;
  }
}

/** Thrown when trying to recover a slot while a task is still actively running. */
export class InvalidExecutionRecoveryError extends Error {
  readonly activeTaskId: string | undefined;

  constructor(activeTaskId?: string) {
    super(
      activeTaskId !== undefined
        ? `Cannot recover execution slot while task "${activeTaskId}" is still actively running; cancel it or wait for timeout first.`
        : "Cannot recover execution slot while a task is still actively running; cancel it or wait for timeout first.",
    );
    this.name = "InvalidExecutionRecoveryError";
    this.activeTaskId = activeTaskId;
  }
}

export class PermissionDeniedError extends Error {
  readonly decision: PermissionDecision;

  constructor(decision: PermissionDecision) {
    super(
      `Permission denied: ${decision.action} on ${decision.resource.type}:${decision.resource.id} for subject ${decision.subjectId} (${decision.reasonCode}${decision.policyId !== undefined ? `: ${decision.policyId}` : ""})`,
    );
    this.name = "PermissionDeniedError";
    this.decision = decision;
  }
}
