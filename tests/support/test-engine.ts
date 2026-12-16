import type {
  Agent,
  AgentId,
  PermissionAuditEntry,
  PermissionAuditSnapshot,
  Provider,
  ProviderId,
  Task,
  TaskId,
  TaskResult,
  TaskStatus,
} from "../../src/contracts/index.js";
import {
  TaskEngine,
  type CreateTaskRequest,
  type EngineExecutionState,
  type ExecutionRecoveryResult,
  type PermissionEngine,
  type ProviderSummary,
  type StartTaskOptions,
  type TaskEngineOptions,
  type TaskEventListener,
} from "../../src/core/index.js";
import { HOST_SUBJECT, createTestPermissions } from "./permissions.js";

export interface TestEngineOptions {
  readonly permissions?: PermissionEngine;
  readonly clock?: TaskEngineOptions["clock"];
  readonly idGenerator?: TaskEngineOptions["idGenerator"];
  readonly maxAuditEntries?: number;
  readonly executionTimeoutMs?: number;
  readonly maxOutputLength?: number;
  readonly maxErrorMessageLength?: number;
}

export interface HostTaskRegistryView {
  get(id: TaskId): Task | undefined;
  has(id: TaskId): boolean;
  list(): readonly Task[];
  listByStatus(status: TaskStatus): readonly Task[];
}

export interface HostAgentRegistryView {
  get(id: AgentId): Agent | undefined;
  has(id: AgentId): boolean;
  list(): readonly Agent[];
}

export interface HostProviderRegistryView {
  get(id: ProviderId): ProviderSummary | undefined;
  has(id: ProviderId): boolean;
  list(): readonly ProviderSummary[];
}

export interface HostAuditLogView {
  list(): readonly PermissionAuditEntry[];
  snapshot(): PermissionAuditSnapshot;
}

/**
 * Envoltorio de pruebas que ejerce las operaciones como el host de confianza.
 * Las pruebas de permisos usan `TaskEngine` directamente con sujetos explícitos.
 */
export class HostTaskEngine {
  #engine: TaskEngine;
  readonly taskRegistry: HostTaskRegistryView;
  readonly agentRegistry: HostAgentRegistryView;
  readonly providerRegistry: HostProviderRegistryView;
  readonly auditLog: HostAuditLogView;

  constructor(options: TestEngineOptions = {}) {
    this.#engine = new TaskEngine({
      permissions: options.permissions ?? createTestPermissions(),
      ...(options.clock !== undefined ? { clock: options.clock } : {}),
      ...(options.idGenerator !== undefined
        ? { idGenerator: options.idGenerator }
        : {}),
      ...(options.maxAuditEntries !== undefined
        ? { maxAuditEntries: options.maxAuditEntries }
        : {}),
      ...(options.executionTimeoutMs !== undefined
        ? { executionTimeoutMs: options.executionTimeoutMs }
        : {}),
      ...(options.maxOutputLength !== undefined
        ? { maxOutputLength: options.maxOutputLength }
        : {}),
      ...(options.maxErrorMessageLength !== undefined
        ? { maxErrorMessageLength: options.maxErrorMessageLength }
        : {}),
    });

    this.taskRegistry = Object.freeze({
      get: (id: TaskId) => this.#engine.taskRegistry.get(HOST_SUBJECT, id),
      has: (id: TaskId) => this.#engine.taskRegistry.has(HOST_SUBJECT, id),
      list: () => this.#engine.taskRegistry.list(HOST_SUBJECT),
      listByStatus: (status: TaskStatus) =>
        this.#engine.taskRegistry.listByStatus(HOST_SUBJECT, status),
    });

    this.agentRegistry = Object.freeze({
      get: (id: AgentId) => this.#engine.agentRegistry.get(HOST_SUBJECT, id),
      has: (id: AgentId) => this.#engine.agentRegistry.has(HOST_SUBJECT, id),
      list: () => this.#engine.agentRegistry.list(HOST_SUBJECT),
    });

    this.providerRegistry = Object.freeze({
      get: (id: ProviderId) =>
        this.#engine.providerRegistry.get(HOST_SUBJECT, id),
      has: (id: ProviderId) =>
        this.#engine.providerRegistry.has(HOST_SUBJECT, id),
      list: () => this.#engine.providerRegistry.list(HOST_SUBJECT),
    });

    this.auditLog = Object.freeze({
      list: () => this.#engine.auditLog.list(HOST_SUBJECT),
      snapshot: () => this.#engine.auditLog.snapshot(HOST_SUBJECT),
    });
  }

  registerProvider(provider: Provider): Provider {
    return this.#engine.registerProvider(HOST_SUBJECT, provider);
  }

  registerAgent(agent: Agent): Agent {
    return this.#engine.registerAgent(HOST_SUBJECT, agent);
  }

  createTask(request: CreateTaskRequest): Task {
    return this.#engine.createTask(HOST_SUBJECT, request);
  }

  queueTask(taskId: TaskId, agentId: AgentId): Task {
    return this.#engine.queueTask(HOST_SUBJECT, taskId, agentId);
  }

  startTask(taskId: TaskId, options?: StartTaskOptions): Promise<TaskResult> {
    return this.#engine.startTask(HOST_SUBJECT, taskId, options);
  }

  cancelTask(taskId: TaskId): Task {
    return this.#engine.cancelTask(HOST_SUBJECT, taskId);
  }

  getExecutionState(): EngineExecutionState {
    return this.#engine.getExecutionState(HOST_SUBJECT);
  }

  recoverExecutionSlot(): ExecutionRecoveryResult {
    return this.#engine.recoverExecutionSlot(HOST_SUBJECT);
  }

  getTask(taskId: TaskId): Task | undefined {
    return this.#engine.getTask(HOST_SUBJECT, taskId);
  }

  getResult(taskId: TaskId): TaskResult | undefined {
    return this.#engine.getResult(HOST_SUBJECT, taskId);
  }

  subscribe(listener: TaskEventListener): () => void {
    return this.#engine.subscribe(HOST_SUBJECT, listener);
  }
}
