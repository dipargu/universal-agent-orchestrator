import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Task, TaskStatus } from "../src/contracts/index.js";
import {
  InvalidTaskTransitionError,
  TASK_STATUSES,
  TERMINAL_TASK_STATUSES,
  assertTaskTransition,
  canTransitionTaskStatus,
  getAllowedTaskTransitions,
  isTaskStatus,
  isTerminalTaskStatus,
  transitionTask,
} from "../src/core/index.js";

const TIMESTAMP = "2026-12-16T10:00:00.000Z";

function makeTask(status: TaskStatus): Task {
  return Object.freeze({
    id: `task-${status}`,
    description: "Tarea de prueba",
    status,
    priority: "normal",
    createdAt: TIMESTAMP,
  });
}

describe("máquina de estados de tareas", () => {
  it("permite exactamente las transiciones válidas", () => {
    const valid: ReadonlyArray<readonly [TaskStatus, TaskStatus]> = [
      ["pending", "queued"],
      ["pending", "cancelled"],
      ["queued", "running"],
      ["queued", "cancelled"],
      ["running", "succeeded"],
      ["running", "failed"],
      ["running", "cancelled"],
    ];

    for (const [from, to] of valid) {
      assert.equal(canTransitionTaskStatus(from, to), true, `${from} -> ${to}`);
      assert.doesNotThrow(() => assertTaskTransition(from, to));
    }
  });

  it("rechaza todas las transiciones inválidas", () => {
    const allPairs: Array<[TaskStatus, TaskStatus]> = [];
    for (const from of TASK_STATUSES) {
      for (const to of TASK_STATUSES) {
        allPairs.push([from, to]);
      }
    }
    const allowed = new Set([
      "pending->queued",
      "pending->cancelled",
      "queued->running",
      "queued->cancelled",
      "running->succeeded",
      "running->failed",
      "running->cancelled",
    ]);

    for (const [from, to] of allPairs) {
      const expected = allowed.has(`${from}->${to}`);
      assert.equal(
        canTransitionTaskStatus(from, to),
        expected,
        `${from} -> ${to}`,
      );
      if (!expected) {
        assert.throws(
          () => assertTaskTransition(from, to),
          (error: unknown) =>
            error instanceof InvalidTaskTransitionError &&
            error.from === from &&
            error.to === to,
        );
      }
    }
  });

  it("mantiene inmutables los estados terminales", () => {
    for (const status of TERMINAL_TASK_STATUSES) {
      assert.equal(isTerminalTaskStatus(status), true);
      assert.deepEqual(getAllowedTaskTransitions(status), []);
      for (const target of TASK_STATUSES) {
        assert.equal(
          canTransitionTaskStatus(status, target),
          false,
          `${status} -> ${target}`,
        );
        assert.throws(
          () => transitionTask(makeTask(status), target, TIMESTAMP),
          InvalidTaskTransitionError,
        );
      }
    }
    for (const status of ["pending", "queued", "running"] as const) {
      assert.equal(isTerminalTaskStatus(status), false);
    }
  });

  it("aplica transiciones devolviendo una copia congelada con timestamp coherente", () => {
    const original = makeTask("running");
    const transition = transitionTask(original, "succeeded", TIMESTAMP);

    assert.equal(original.status, "running");
    assert.equal(transition.task.status, "succeeded");
    assert.notEqual(transition.task, original);
    assert.equal(transition.from, "running");
    assert.equal(transition.to, "succeeded");
    assert.equal(transition.timestamp, TIMESTAMP);
    assert.equal(Object.isFrozen(transition), true);
    assert.equal(Object.isFrozen(transition.task), true);
  });

  it("valida estados en runtime", () => {
    assert.equal(isTaskStatus("queued"), true);
    assert.equal(isTaskStatus("completed"), false);
    assert.equal(isTaskStatus(42), false);
  });
});
