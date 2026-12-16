import type {
  Agent,
  AgentId,
  Provider,
  Task,
  TaskId,
  TaskResult,
} from "../../src/contracts/index.js";
import {
  TaskEngine,
  type CreateTaskRequest,
  type PermissionEngine,
  type ReadonlyAgentRegistry,
  type ReadonlyProviderRegistry,
  type ReadonlyTaskRegistry,
  type TaskEngineOptions,
  type TaskEventListener,
} from "../../src/core/index.js";
import { HOST_SUBJECT, createTestPermissions } from "./permissions.js";

export interface TestEngineOptions {
  readonly permissions?: PermissionEngine;
  readonly clock?: TaskEngineOptions["clock"];
  readonly idGenerator?: TaskEngineOptions["idGenerator"];
}

/**
 * Envoltorio de pruebas que ejerce las operaciones como el host de confianza.
 * Las pruebas de permisos usan `TaskEngine` directamente con sujetos explícitos.
 */
export class HostTaskEngine {
  #engine: TaskEngine;

  constructor(options: TestEngineOptions = {}) {
    this.#engine = new TaskEngine({
      permissions: options.permissions ?? createTestPermissions(),
      ...(options.clock !== undefined ? { clock: options.clock } : {}),
      ...(options.idGenerator !== undefined
        ? { idGenerator: options.idGenerator }
        : {}),
    });
  }

  get taskRegistry(): ReadonlyTaskRegistry {
    return this.#engine.taskRegistry;
  }

  get agentRegistry(): ReadonlyAgentRegistry {
    return this.#engine.agentRegistry;
  }

  get providerRegistry(): ReadonlyProviderRegistry {
    return this.#engine.providerRegistry;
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

  startTask(taskId: TaskId): Promise<TaskResult> {
    return this.#engine.startTask(HOST_SUBJECT, taskId);
  }

  cancelTask(taskId: TaskId): Task {
    return this.#engine.cancelTask(HOST_SUBJECT, taskId);
  }

  getTask(taskId: TaskId): Task | undefined {
    return this.#engine.getTask(taskId);
  }

  getResult(taskId: TaskId): TaskResult | undefined {
    return this.#engine.getResult(taskId);
  }

  subscribe(listener: TaskEventListener): () => void {
    return this.#engine.subscribe(listener);
  }
}
