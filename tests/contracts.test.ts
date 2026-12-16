import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Agent, Event, Provider, Task, TaskResult } from "../src/contracts/index.js";

const agent: Agent = {
  id: "agent-1",
  name: "Agente de prueba",
  providerId: "fake",
  role: "worker",
  tier: "free",
  enabled: true,
};

const task: Task = {
  id: "task-1",
  description: "Preparar la fundación del proyecto",
  status: "pending",
  priority: "normal",
  createdAt: "2026-12-16T10:00:00.000Z",
};

describe("contratos fundamentales", () => {
  it("el contrato Task acepta un caso válido", () => {
    assert.equal(task.status, "pending");
    assert.equal(task.parentId, undefined);
  });

  it("el contrato Agent acepta un caso válido", () => {
    assert.equal(agent.role, "worker");
    assert.equal(agent.tier, "free");
    assert.equal(agent.enabled, true);
  });

  it("el contrato TaskResult modela un éxito", () => {
    const result: TaskResult = {
      taskId: task.id,
      agentId: agent.id,
      status: "succeeded",
      output: "resultado de prueba",
      error: null,
      startedAt: "2026-12-16T10:00:00.000Z",
      finishedAt: "2026-12-16T10:00:01.000Z",
    };

    assert.equal(result.status, "succeeded");
    assert.equal(result.error, null);
    assert.equal(result.output, "resultado de prueba");
  });

  it("el contrato Event acepta un payload tipado", () => {
    const event: Event<{ status: string }> = {
      id: "event-1",
      type: "task.created",
      timestamp: "2026-12-16T10:00:00.000Z",
      taskId: task.id,
      payload: { status: "pending" },
    };

    assert.equal(event.type, "task.created");
    assert.deepEqual(event.payload, { status: "pending" });
  });

  it("el contrato Provider permite implementar un adaptador falso", async () => {
    const provider: Provider = {
      id: "fake",
      name: "Proveedor falso",
      async execute(receivedTask, receivedAgent): Promise<TaskResult> {
        assert.equal(receivedTask.id, task.id);
        assert.equal(receivedAgent.id, agent.id);

        return {
          taskId: receivedTask.id,
          agentId: receivedAgent.id,
          status: "succeeded",
          output: "resultado simulado",
          error: null,
          startedAt: "2026-12-16T10:00:00.000Z",
          finishedAt: "2026-12-16T10:00:01.000Z",
        };
      },
    };

    const result = await provider.execute(task, agent);
    assert.equal(result.output, "resultado simulado");
  });
});
