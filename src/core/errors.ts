import type { PermissionDecision, TaskStatus } from "../contracts/index.js";

/** Error de identificador duplicado en un registro en memoria. */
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

/** La tarea solicitada no existe en el registro. */
export class TaskNotFoundError extends Error {
  readonly taskId: string;

  constructor(taskId: string) {
    super(`Task not found: ${taskId}`);
    this.name = "TaskNotFoundError";
    this.taskId = taskId;
  }
}

/** El agente referenciado no está registrado. */
export class UnknownAgentError extends Error {
  readonly agentId: string;

  constructor(agentId: string) {
    super(`Unknown agent: ${agentId}`);
    this.name = "UnknownAgentError";
    this.agentId = agentId;
  }
}

/** El agente está deshabilitado y no puede recibir tareas. */
export class AgentDisabledError extends Error {
  readonly agentId: string;

  constructor(agentId: string) {
    super(`Agent is disabled: ${agentId}`);
    this.name = "AgentDisabledError";
    this.agentId = agentId;
  }
}

/** El proveedor referenciado no está registrado. */
export class UnknownProviderError extends Error {
  readonly providerId: string;

  constructor(providerId: string) {
    super(`Unknown provider: ${providerId}`);
    this.name = "UnknownProviderError";
    this.providerId = providerId;
  }
}

/** La tarea no tiene agente asignado. */
export class AgentNotAssignedError extends Error {
  readonly taskId: string;

  constructor(taskId: string) {
    super(`Task has no assigned agent: ${taskId}`);
    this.name = "AgentNotAssignedError";
    this.taskId = taskId;
  }
}

/** Transición de estado no permitida por la máquina de estados. */
export class InvalidTaskTransitionError extends Error {
  readonly from: TaskStatus;
  readonly to: TaskStatus;

  constructor(from: TaskStatus, to: TaskStatus) {
    super(`Invalid task transition: ${from} -> ${to}`);
    this.name = "InvalidTaskTransitionError";
    this.from = from;
    this.to = to;
  }
}

/** Ya hay una tarea ejecutándose en la instancia del motor. */
export class EngineBusyError extends Error {
  readonly activeTaskId: string;

  constructor(activeTaskId: string) {
    super(`TaskEngine is busy executing task: ${activeTaskId}`);
    this.name = "EngineBusyError";
    this.activeTaskId = activeTaskId;
  }
}

/** No es seguro liberar el turno mientras una tarea sigue ejecutándose activamente. */
export class InvalidExecutionRecoveryError extends Error {
  readonly activeTaskId: string;

  constructor(activeTaskId: string) {
    super(
      `Cannot recover execution slot while task "${activeTaskId}" is still actively running; cancel it or wait for timeout first.`,
    );
    this.name = "InvalidExecutionRecoveryError";
    this.activeTaskId = activeTaskId;
  }
}

/** La frontera de autorización denegó una operación protegida. */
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
