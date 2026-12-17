import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CONTEXT_KINDS,
  ContextInvalidatedError,
  ContextLimitError,
  ContextNotFoundError,
  ContextScopeMismatchError,
  ContextVersionConflictError,
  ContextVersionNotFoundError,
  DuplicateEntityError,
  MockProvider,
  PermissionDeniedError,
  PermissionEngine,
  REDACTED_PLACEHOLDER,
  TaskEngine,
  type ContextKind,
  type ContextLifecycleEvent,
  type Policy,
  type Subject,
} from "../src/index.js";
import {
  AGENT_SUBJECT,
  HOST_POLICY,
  HOST_SUBJECT,
  OTHER_AGENT_SUBJECT,
} from "./support/permissions.js";

const BACKEND_AGENT: Subject = {
  id: "agent:backend",
  kind: "agent",
  agentId: "backend",
};

const FRONTEND_AGENT: Subject = {
  id: "agent:frontend",
  kind: "agent",
  agentId: "frontend",
};

const OBSERVER_SUBJECT: Subject = {
  id: "operator:observer",
  kind: "operator",
};

function createStepClock(startMs = Date.parse("2026-12-17T10:00:00.000Z")) {
  let current = startMs;
  return () => {
    const iso = new Date(current).toISOString();
    current += 1_000;
    return iso;
  };
}

function createIdSequence(prefix = "id") {
  let count = 0;
  return () => {
    count += 1;
    return `${prefix}-${count}`;
  };
}

function createEngine(
  policies: readonly Policy[],
  options: {
    readonly maxContextEntries?: number;
    readonly maxContextVersionsPerEntry?: number;
    readonly maxContextContentBytes?: number;
  } = {},
): TaskEngine {
  const clock = createStepClock();
  const permissions = new PermissionEngine({
    policies,
    clock,
  });
  return new TaskEngine({
    permissions,
    clock,
    idGenerator: createIdSequence("ctx"),
    ...options,
  });
}

describe("Shared context — basic operations and categories", () => {
  it("publishes, reads, lists, updates, invalidates, and queries historical versions across all categories", () => {
    const engine = createEngine([HOST_POLICY]);

    // Verify all 9 supported categories and all 3 discriminated content variants.
    const sampleByKind: readonly {
      readonly kind: ContextKind;
      readonly content:
        | { readonly kind: "text"; readonly text: string }
        | {
            readonly kind: "structured";
            readonly data: Readonly<Record<string, unknown>>;
          }
        | {
            readonly kind: "reference";
            readonly uri: string;
            readonly label?: string;
            readonly digest?: string;
          };
    }[] = [
      {
        kind: "requirement",
        content: { kind: "text", text: "Must support Windows and Linux" },
      },
      {
        kind: "technical_decision",
        content: { kind: "text", text: "Use LF for generated demo assets" },
      },
      {
        kind: "finding",
        content: {
          kind: "structured",
          data: { severity: "high", area: "permissions" },
        },
      },
      {
        kind: "task_result",
        content: { kind: "text", text: "Validation passed with zero errors" },
      },
      {
        kind: "component_contract",
        content: {
          kind: "structured",
          data: { endpoint: "/v1/settings", method: "PATCH" },
        },
      },
      {
        kind: "file_reference",
        content: {
          kind: "reference",
          uri: "file://src/core/task-engine.ts",
          label: "TaskEngine source",
          digest: "sha256:abc123",
        },
      },
      {
        kind: "progress_summary",
        content: { kind: "text", text: "Contracts and store implemented" },
      },
      {
        kind: "continuity_summary",
        content: {
          kind: "structured",
          data: { completed: ["contracts"], pending: ["tests"] },
        },
      },
      {
        kind: "constraint",
        content: { kind: "text", text: "Zero runtime dependencies" },
      },
    ];

    assert.equal(sampleByKind.length, CONTEXT_KINDS.length);

    for (const [idx, sample] of sampleByKind.entries()) {
      const published = engine.publishContext(HOST_SUBJECT, {
        id: `item-${idx + 1}`,
        scopeId: "proj-alpha",
        kind: sample.kind,
        title: `Entry for ${sample.kind}`,
        content: sample.content,
        source: "unit-test",
        tags: [sample.kind, "phase-0.5-a"],
        metadata: { index: idx + 1 },
      });
      assert.equal(published.version, 1);
      assert.equal(published.versionId, `item-${idx + 1}:v1`);
      assert.equal(published.status, "active");
      assert.equal(published.isCurrent, true);
      assert.equal(published.latestVersion, 1);
      assert.equal(published.ownerSubjectId, HOST_SUBJECT.id);
    }

    // Auto-generated ID also works.
    const autoCreated = engine.publishContext(HOST_SUBJECT, {
      scopeId: "proj-alpha",
      kind: "finding",
      title: "Auto-id finding",
      content: { kind: "text", text: "Detected duplicate lookup" },
    });
    assert.equal(autoCreated.version, 1);
    assert.equal(
      engine.contextStore.has(HOST_SUBJECT, "proj-alpha", autoCreated.id),
      true,
    );

    // Listing and filtering within scope.
    const allInScope = engine.contextStore.list(HOST_SUBJECT, "proj-alpha");
    assert.equal(allInScope.length, 10);

    const onlyContracts = engine.contextStore.list(HOST_SUBJECT, "proj-alpha", {
      kind: "component_contract",
    });
    assert.equal(onlyContracts.length, 1);
    assert.equal(onlyContracts[0]?.id, "item-5");

    const byTag = engine.contextStore.list(HOST_SUBJECT, "proj-alpha", {
      tag: "constraint",
    });
    assert.equal(byTag.length, 1);
    assert.equal(byTag[0]?.kind, "constraint");

    // Update item-5 -> v2, then inspect v1, v2, and full history.
    const v2 = engine.updateContext(HOST_SUBJECT, "proj-alpha", "item-5", {
      expectedVersion: 1,
      title: "Updated API contract",
      content: {
        kind: "structured",
        data: { endpoint: "/v2/settings", method: "PUT" },
      },
      references: [{ scopeId: "proj-alpha", contextId: "item-1", version: 1 }],
    });
    assert.equal(v2.version, 2);
    assert.equal(v2.versionId, "item-5:v2");
    assert.equal(v2.previousVersionId, "item-5:v1");
    assert.equal(v2.status, "active");
    assert.equal(v2.isCurrent, true);
    assert.equal(v2.references?.length, 1);
    assert.equal(v2.references?.[0]?.versionId, "item-1:v1");

    const v1Historical = engine.contextStore.getVersion(
      HOST_SUBJECT,
      "proj-alpha",
      "item-5",
      1,
    );
    assert.ok(v1Historical);
    assert.equal(v1Historical.version, 1);
    assert.equal(v1Historical.status, "superseded");
    assert.equal(v1Historical.isCurrent, false);
    assert.equal(v1Historical.latestVersion, 2);
    assert.equal(v1Historical.latestVersionId, "item-5:v2");
    assert.deepEqual(v1Historical.content, {
      kind: "structured",
      data: { endpoint: "/v1/settings", method: "PATCH" },
    });

    const history = engine.contextStore.getHistory(
      HOST_SUBJECT,
      "proj-alpha",
      "item-5",
    );
    assert.ok(history);
    assert.equal(history.length, 2);
    assert.equal(history[0]?.status, "superseded");
    assert.equal(history[1]?.status, "active");

    // Invalidate item-5 and check historical versions remain readable but invalidated.
    const invalidated = engine.invalidateContext(
      HOST_SUBJECT,
      "proj-alpha",
      "item-5",
      { expectedVersion: 2, reason: "Replaced by v3 spec" },
    );
    assert.equal(invalidated.status, "invalidated");
    assert.equal(invalidated.isCurrent, false);
    assert.equal(invalidated.invalidationReason, "Replaced by v3 spec");
    assert.ok(invalidated.invalidatedAt);

    const activeOnly = engine.contextStore.list(HOST_SUBJECT, "proj-alpha", {
      status: "active",
    });
    assert.equal(activeOnly.length, 9);
    const invalidatedOnly = engine.contextStore.list(
      HOST_SUBJECT,
      "proj-alpha",
      { status: "invalidated" },
    );
    assert.equal(invalidatedOnly.length, 1);
    assert.equal(invalidatedOnly[0]?.id, "item-5");
  });

  it("records task context references idempotently and rejects duplicate context IDs", () => {
    const engine = createEngine([HOST_POLICY]);
    const task = engine.createTask(HOST_SUBJECT, {
      id: "task-1",
      description: "Implement endpoint",
    });
    engine.publishContext(HOST_SUBJECT, {
      id: "spec-1",
      scopeId: "run-1",
      kind: "requirement",
      title: "Spec v1",
      content: { kind: "text", text: "Return JSON payload" },
    });

    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "spec-1",
          scopeId: "run-1",
          kind: "requirement",
          title: "Duplicate",
          content: { kind: "text", text: "Should fail" },
        }),
      (error: unknown) =>
        error instanceof DuplicateEntityError && error.entity === "context",
    );

    const ref1 = engine.referenceTaskContext(HOST_SUBJECT, task.id, {
      scopeId: "run-1",
      contextId: "spec-1",
      version: 1,
    });
    assert.equal(ref1.status, "active");
    assert.equal(ref1.stale, false);
    assert.equal(ref1.versionId, "spec-1:v1");

    // Re-referencing the exact same version is idempotent and does not duplicate.
    const refAgain = engine.referenceTaskContext(HOST_SUBJECT, task.id, {
      scopeId: "run-1",
      contextId: "spec-1",
      version: 1,
    });
    assert.equal(refAgain.versionId, "spec-1:v1");
    assert.equal(
      engine.getTaskContextReferences(HOST_SUBJECT, task.id).length,
      1,
    );
  });
});

describe("Shared context — versioning, conflicts, and staleness", () => {
  it("detects version conflicts, preserves prior state on invalid updates, and flags stale task references", () => {
    const engine = createEngine([HOST_POLICY]);
    const task = engine.createTask(HOST_SUBJECT, {
      id: "task-consumer",
      description: "Consume API contract",
    });

    engine.publishContext(HOST_SUBJECT, {
      id: "api-contract",
      scopeId: "scope-v",
      kind: "component_contract",
      title: "API v1",
      content: { kind: "structured", data: { version: 1, path: "/v1" } },
    });

    engine.referenceTaskContext(HOST_SUBJECT, task.id, {
      scopeId: "scope-v",
      contextId: "api-contract",
      version: 1,
    });

    // Update v1 -> v2.
    engine.updateContext(HOST_SUBJECT, "scope-v", "api-contract", {
      expectedVersion: 1,
      title: "API v2",
      content: { kind: "structured", data: { version: 2, path: "/v2" } },
    });

    // Attempting to update using stale expectedVersion=1 throws ContextVersionConflictError.
    assert.throws(
      () =>
        engine.updateContext(HOST_SUBJECT, "scope-v", "api-contract", {
          expectedVersion: 1,
          content: { kind: "structured", data: { version: 99 } },
        }),
      (error: unknown) =>
        error instanceof ContextVersionConflictError &&
        error.expectedVersion === 1 &&
        error.currentVersion === 2,
    );

    // Invalid update (secret in content) must leave v2 and history completely intact.
    assert.throws(
      () =>
        engine.updateContext(HOST_SUBJECT, "scope-v", "api-contract", {
          expectedVersion: 2,
          content: {
            kind: "text",
            text: "Bearer sk-proj-1234567890abcdef123456",
          },
        }),
      TypeError,
    );

    const stillV2 = engine.contextStore.get(
      HOST_SUBJECT,
      "scope-v",
      "api-contract",
    );
    assert.equal(stillV2?.version, 2);
    assert.equal(stillV2?.title, "API v2");
    assert.equal(
      engine.contextStore.getHistory(HOST_SUBJECT, "scope-v", "api-contract")
        ?.length,
      2,
    );

    // Task reference to v1 is now marked superseded and stale.
    const refsAfterUpdate = engine.getTaskContextReferences(
      HOST_SUBJECT,
      task.id,
    );
    assert.equal(refsAfterUpdate.length, 1);
    assert.equal(refsAfterUpdate[0]?.version, 1);
    assert.equal(refsAfterUpdate[0]?.status, "superseded");
    assert.equal(refsAfterUpdate[0]?.stale, true);
    assert.equal(refsAfterUpdate[0]?.latestVersion, 2);
    assert.equal(refsAfterUpdate[0]?.latestVersionId, "api-contract:v2");

    // Invalidate with wrong expectedVersion fails cleanly.
    assert.throws(
      () =>
        engine.invalidateContext(HOST_SUBJECT, "scope-v", "api-contract", {
          expectedVersion: 1,
        }),
      ContextVersionConflictError,
    );

    // Valid invalidation marks task reference invalidated and blocks further updates/references.
    engine.invalidateContext(HOST_SUBJECT, "scope-v", "api-contract", {
      expectedVersion: 2,
      reason: "Deprecated",
    });

    const refsAfterInvalidate = engine.getTaskContextReferences(
      HOST_SUBJECT,
      task.id,
    );
    assert.equal(refsAfterInvalidate[0]?.status, "invalidated");
    assert.equal(refsAfterInvalidate[0]?.stale, true);

    assert.throws(
      () =>
        engine.updateContext(HOST_SUBJECT, "scope-v", "api-contract", {
          expectedVersion: 2,
          content: { kind: "text", text: "Cannot resurrect" },
        }),
      ContextInvalidatedError,
    );
    assert.throws(
      () =>
        engine.invalidateContext(HOST_SUBJECT, "scope-v", "api-contract"),
      ContextInvalidatedError,
    );
    assert.throws(
      () =>
        engine.referenceTaskContext(HOST_SUBJECT, task.id, {
          scopeId: "scope-v",
          contextId: "api-contract",
          version: 2,
        }),
      ContextInvalidatedError,
    );
  });
});

describe("Shared context — permissions, ownership, and confidentiality", () => {
  it("enforces default-deny across all context operations", () => {
    const engine = createEngine([]);

    assert.throws(
      () =>
        engine.publishContext(AGENT_SUBJECT, {
          id: "doc-1",
          scopeId: "proj-1",
          kind: "requirement",
          title: "Req",
          content: { kind: "text", text: "Denied" },
        }),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.get(AGENT_SUBJECT, "proj-1", "doc-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.getVersion(AGENT_SUBJECT, "proj-1", "doc-1", 1),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.getHistory(AGENT_SUBJECT, "proj-1", "doc-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.has(AGENT_SUBJECT, "proj-1", "doc-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.list(AGENT_SUBJECT, "proj-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () =>
        engine.updateContext(AGENT_SUBJECT, "proj-1", "doc-1", {
          expectedVersion: 1,
          content: { kind: "text", text: "Denied" },
        }),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.invalidateContext(AGENT_SUBJECT, "proj-1", "doc-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.subscribeContext(AGENT_SUBJECT, () => {}),
      PermissionDeniedError,
    );
  });

  it("separates task/agent communication permissions from context permissions", () => {
    const engine = createEngine([
      HOST_POLICY,
      {
        id: "agent-tasks-and-agents-only",
        effect: "allow",
        subjects: ["agent:agent-1"],
        actions: ["task.*", "agent.*", "provider.*", "result.*"],
        resources: ["task:*", "agent:*", "provider:*", "result:*"],
      },
    ]);

    engine.publishContext(HOST_SUBJECT, {
      id: "arch-1",
      scopeId: "proj-1",
      kind: "technical_decision",
      title: "Internal decision",
      content: { kind: "text", text: "Keep records frozen" },
    });

    // Task/agent/provider/result policies grant ZERO access to shared context.
    assert.throws(
      () => engine.contextStore.get(AGENT_SUBJECT, "proj-1", "arch-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.list(AGENT_SUBJECT, "proj-1"),
      PermissionDeniedError,
    );
    assert.throws(
      () =>
        engine.publishContext(AGENT_SUBJECT, {
          id: "arch-2",
          scopeId: "proj-1",
          kind: "finding",
          title: "Blocked",
          content: { kind: "text", text: "No context permission" },
        }),
      PermissionDeniedError,
    );
  });

  it("separates read, create, own-update, and cross-subject modification with explicit-deny precedence", () => {
    const engine = createEngine([
      HOST_POLICY,
      {
        id: "agent-1-read-only",
        effect: "allow",
        subjects: ["agent:agent-1"],
        actions: ["context.read", "context.list"],
        resources: ["context:proj-1:*"],
      },
      {
        id: "agent-1-deny-restricted",
        effect: "deny",
        subjects: ["agent:agent-1"],
        actions: ["context.*"],
        resources: ["context:proj-1:restricted-*"],
      },
      {
        id: "agent-2-publish-and-own-update",
        effect: "allow",
        subjects: ["agent:agent-2"],
        actions: [
          "context.create",
          "context.read",
          "context.update",
          "context.invalidate",
        ],
        resources: ["context:proj-1:*"],
      },
    ]);

    // Host publishes a public item and a restricted item.
    engine.publishContext(HOST_SUBJECT, {
      id: "public-spec",
      scopeId: "proj-1",
      kind: "requirement",
      title: "Public spec",
      content: { kind: "text", text: "Visible to agent-1" },
    });
    engine.publishContext(HOST_SUBJECT, {
      id: "restricted-notes",
      scopeId: "proj-1",
      kind: "constraint",
      title: "Restricted notes",
      content: { kind: "text", text: "Hidden from agent-1" },
    });

    // Read permission does not grant write.
    assert.throws(
      () =>
        engine.publishContext(AGENT_SUBJECT, {
          id: "agent1-item",
          scopeId: "proj-1",
          kind: "finding",
          title: "Cannot publish",
          content: { kind: "text", text: "Read-only subject" },
        }),
      PermissionDeniedError,
    );

    // Filtered listing hides explicitly denied items without throwing.
    const visible = engine.contextStore.list(AGENT_SUBJECT, "proj-1");
    assert.deepEqual(
      visible.map((entry) => entry.id),
      ["public-spec"],
    );

    // Direct read on denied item fails with explicit-deny.
    assert.throws(
      () =>
        engine.contextStore.get(AGENT_SUBJECT, "proj-1", "restricted-notes"),
      (error: unknown) =>
        error instanceof PermissionDeniedError &&
        error.decision.reasonCode === "explicit-deny",
    );

    // Agent-2 can publish and update its OWN item.
    engine.publishContext(OTHER_AGENT_SUBJECT, {
      id: "agent2-note",
      scopeId: "proj-1",
      kind: "finding",
      title: "Own note v1",
      content: { kind: "text", text: "Created by agent-2" },
    });
    const ownUpdated = engine.updateContext(
      OTHER_AGENT_SUBJECT,
      "proj-1",
      "agent2-note",
      {
        expectedVersion: 1,
        content: { kind: "text", text: "Updated by owner agent-2" },
      },
    );
    assert.equal(ownUpdated.version, 2);

    // Agent-2 CANNOT update or invalidate Host's item without context.update-any / context.invalidate-any.
    assert.throws(
      () =>
        engine.updateContext(OTHER_AGENT_SUBJECT, "proj-1", "public-spec", {
          expectedVersion: 1,
          content: { kind: "text", text: "Unauthorized overwrite" },
        }),
      (error: unknown) =>
        error instanceof PermissionDeniedError &&
        error.decision.action === "context.update-any",
    );
    assert.throws(
      () =>
        engine.invalidateContext(OTHER_AGENT_SUBJECT, "proj-1", "public-spec"),
      (error: unknown) =>
        error instanceof PermissionDeniedError &&
        error.decision.action === "context.invalidate-any",
    );
  });

  it("prevents data leaks in write responses, conflict errors, context events, and audit log", () => {
    const engine = createEngine([
      HOST_POLICY,
      {
        id: "blind-writer",
        effect: "allow",
        subjects: ["agent:agent-1"],
        actions: [
          "context.create",
          "context.update",
          "context.update-any",
          "context.invalidate",
          "context.invalidate-any",
        ],
        resources: ["context:proj-secret:*"],
      },
      {
        id: "limited-observer",
        effect: "allow",
        subjects: ["operator:observer"],
        actions: ["event.subscribe", "context.read"],
        resources: ["event:context", "context:proj-secret:public-*"],
      },
    ]);

    const observedEvents: ContextLifecycleEvent[] = [];
    const unsubscribe = engine.subscribeContext(OBSERVER_SUBJECT, (event) => {
      observedEvents.push(event);
    });

    const privateTask = engine.createTask(HOST_SUBJECT, {
      id: "task-private",
      description: "Internal host task",
    });

    // Host publishes one public item (with private sourceTaskId) and one secret item.
    engine.publishContext(HOST_SUBJECT, {
      id: "public-doc",
      scopeId: "proj-secret",
      kind: "progress_summary",
      title: "Secret title not emitted in events",
      content: { kind: "text", text: "Private body not emitted in events" },
      sourceTaskId: privateTask.id,
      metadata: { internalTag: "do-not-emit" },
    });
    engine.publishContext(HOST_SUBJECT, {
      id: "hidden-doc",
      scopeId: "proj-secret",
      kind: "constraint",
      title: "Hidden doc",
      content: { kind: "text", text: "Top secret constraint" },
    });

    // Observer receives ONLY public-doc, with NO content/title/metadata and WITHOUT private sourceTaskId!
    assert.equal(observedEvents.length, 1);
    const ev = observedEvents[0];
    assert.ok(ev);
    assert.equal(ev.type, "context.created");
    assert.equal(ev.payload.contextId, "public-doc");
    assert.equal(ev.taskId, undefined);
    assert.equal(ev.payload.sourceTaskId, undefined);
    const serializedEvent = JSON.stringify(ev);
    assert.equal(serializedEvent.includes("Secret title"), false);
    assert.equal(serializedEvent.includes("Private body"), false);
    assert.equal(serializedEvent.includes("do-not-emit"), false);
    assert.equal(serializedEvent.includes("hidden-doc"), false);

    // Blind writer (has update/invalidate-any, NO context.read) updates hidden-doc:
    // response must be redacted, and conflict error must NOT reveal currentVersion.
    const redactedUpdate = engine.updateContext(
      AGENT_SUBJECT,
      "proj-secret",
      "hidden-doc",
      {
        expectedVersion: 1,
        content: { kind: "text", text: "Updated blindly" },
      },
    );
    assert.equal(redactedUpdate.version, 2);
    assert.equal(redactedUpdate.title, REDACTED_PLACEHOLDER);
    assert.deepEqual(redactedUpdate.content, {
      kind: "text",
      text: REDACTED_PLACEHOLDER,
    });
    assert.equal(redactedUpdate.ownerSubjectId, REDACTED_PLACEHOLDER);

    // Stored version remains intact for authorized reader (host).
    const hostView = engine.contextStore.get(
      HOST_SUBJECT,
      "proj-secret",
      "hidden-doc",
    );
    assert.equal(hostView?.title, "Hidden doc");
    assert.deepEqual(hostView?.content, {
      kind: "text",
      text: "Updated blindly",
    });

    // Conflict error for blind writer hides currentVersion.
    assert.throws(
      () =>
        engine.updateContext(AGENT_SUBJECT, "proj-secret", "hidden-doc", {
          expectedVersion: 1,
          content: { kind: "text", text: "Conflict probe" },
        }),
      (error: unknown) =>
        error instanceof ContextVersionConflictError &&
        error.currentVersion === undefined &&
        !error.message.includes("v2"),
    );

    // Audit log records context actions with opaque references (never raw scopeId/contextId/subjectId).
    const auditEntries = engine.auditLog.list(HOST_SUBJECT);
    const contextAudit = auditEntries.filter(
      (entry) => entry.resource.type === "context",
    );
    assert.ok(contextAudit.length > 0);
    for (const entry of contextAudit) {
      assert.ok(entry.subjectId.startsWith("opaque:subject:"));
      assert.ok(entry.resource.id.startsWith("opaque:entity:"));
      assert.equal(entry.resource.id.includes("proj-secret"), false);
      assert.equal(entry.resource.id.includes("hidden-doc"), false);
    }

    unsubscribe();
  });

  it("prevents existence oracles on task references, filters restricted task references, and isolates faulty context listeners", () => {
    const engine = createEngine([
      HOST_POLICY,
      {
        id: "agent-1-partial-ref",
        effect: "allow",
        subjects: ["agent:agent-1"],
        actions: ["task.read", "context.read", "context.reference"],
        resources: ["task:task-shared", "context:proj-x:public-*"],
      },
      {
        id: "observer-context-no-task-read",
        effect: "allow",
        subjects: ["operator:observer"],
        actions: ["event.subscribe", "context.read"],
        resources: ["event:context", "context:proj-x:*"],
      },
    ]);

    const task = engine.createTask(HOST_SUBJECT, {
      id: "task-shared",
      description: "Shared task",
    });

    engine.publishContext(HOST_SUBJECT, {
      id: "public-info",
      scopeId: "proj-x",
      kind: "requirement",
      title: "Public info",
      content: { kind: "text", text: "Allowed" },
    });
    engine.publishContext(HOST_SUBJECT, {
      id: "secret-info",
      scopeId: "proj-x",
      kind: "constraint",
      title: "Secret info",
      content: { kind: "text", text: "Restricted" },
    });

    // Host attaches both public and secret context to task-shared.
    engine.referenceTaskContext(HOST_SUBJECT, task.id, {
      scopeId: "proj-x",
      contextId: "public-info",
      version: 1,
    });
    engine.referenceTaskContext(HOST_SUBJECT, task.id, {
      scopeId: "proj-x",
      contextId: "secret-info",
      version: 1,
    });

    // Agent-1 reading task references sees ONLY public-info, never secret-info.
    const visibleRefs = engine.getTaskContextReferences(AGENT_SUBJECT, task.id);
    assert.deepEqual(
      visibleRefs.map((r) => r.contextId),
      ["public-info"],
    );

    // Agent-1 cannot probe existence of non-existent restricted context via referenceTaskContext.
    assert.throws(
      () =>
        engine.referenceTaskContext(AGENT_SUBJECT, task.id, {
          scopeId: "proj-x",
          contextId: "secret-missing",
          version: 1,
        }),
      PermissionDeniedError,
    );

    // Observer without task.read does NOT receive context.referenced events,
    // and faulty listeners are isolated from healthy listeners.
    const receivedByObserver: ContextLifecycleEvent[] = [];
    const receivedByHost: ContextLifecycleEvent[] = [];
    const unsubBad = engine.subscribeContext(HOST_SUBJECT, () => {
      throw new Error("Faulty sync listener");
    });
    const unsubHost = engine.subscribeContext(HOST_SUBJECT, (ev) => {
      receivedByHost.push(ev);
    });
    const unsubObs = engine.subscribeContext(OBSERVER_SUBJECT, (ev) => {
      receivedByObserver.push(ev);
    });

    const task2 = engine.createTask(HOST_SUBJECT, {
      id: "task-2",
      description: "Another task",
    });
    engine.referenceTaskContext(HOST_SUBJECT, task2.id, {
      scopeId: "proj-x",
      contextId: "public-info",
      version: 1,
    });

    assert.equal(receivedByHost.length, 1);
    assert.equal(receivedByHost[0]?.type, "context.referenced");
    assert.equal(receivedByObserver.length, 0);

    unsubBad();
    unsubHost();
    unsubObs();
  });
});

describe("Shared context — scope isolation and reference boundaries", () => {
  it("isolates distinct scopes and rejects cross-scope references and colon injection", () => {
    const engine = createEngine([
      HOST_POLICY,
      {
        id: "agent-1-scope-a-only",
        effect: "allow",
        subjects: ["agent:agent-1"],
        actions: ["context.create", "context.read", "context.list"],
        resources: ["context:project-a:*"],
      },
    ]);

    engine.publishContext(HOST_SUBJECT, {
      id: "contract",
      scopeId: "project-a",
      kind: "component_contract",
      title: "Project A contract",
      content: { kind: "text", text: "A payload" },
    });
    engine.publishContext(HOST_SUBJECT, {
      id: "contract",
      scopeId: "project-b",
      kind: "component_contract",
      title: "Project B contract",
      content: { kind: "text", text: "B payload" },
    });

    // Same contextId in different scopes remain independent.
    const fromA = engine.contextStore.get(
      AGENT_SUBJECT,
      "project-a",
      "contract",
    );
    assert.deepEqual(fromA?.content, { kind: "text", text: "A payload" });

    // Agent-1 cannot read or list project-b.
    assert.throws(
      () => engine.contextStore.get(AGENT_SUBJECT, "project-b", "contract"),
      PermissionDeniedError,
    );
    assert.throws(
      () => engine.contextStore.list(AGENT_SUBJECT, "project-b"),
      PermissionDeniedError,
    );

    // Cross-scope context reference is rejected even for host.
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "cross-ref",
          scopeId: "project-a",
          kind: "finding",
          title: "Invalid cross-scope ref",
          content: { kind: "text", text: "Should fail" },
          references: [
            { scopeId: "project-b", contextId: "contract", version: 1 },
          ],
        }),
      ContextScopeMismatchError,
    );

    // Task bound to project-a cannot also reference project-b.
    const task = engine.createTask(HOST_SUBJECT, {
      id: "task-scoped",
      description: "Work in project A",
    });
    engine.referenceTaskContext(HOST_SUBJECT, task.id, {
      scopeId: "project-a",
      contextId: "contract",
      version: 1,
    });
    assert.throws(
      () =>
        engine.referenceTaskContext(HOST_SUBJECT, task.id, {
          scopeId: "project-b",
          contextId: "contract",
          version: 1,
        }),
      ContextScopeMismatchError,
    );

    // Colon injection in scopeId or contextId is strictly rejected.
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "valid",
          scopeId: "project-a:project-b",
          kind: "finding",
          title: "Bad scope",
          content: { kind: "text", text: "Colon in scopeId" },
        }),
      TypeError,
    );
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "a:b",
          scopeId: "project-a",
          kind: "finding",
          title: "Bad id",
          content: { kind: "text", text: "Colon in contextId" },
        }),
      TypeError,
    );
    // Reserved identifiers ("all", "new") are rejected as explicit context IDs.
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "all",
          scopeId: "project-a",
          kind: "finding",
          title: "Reserved",
          content: { kind: "text", text: "Cannot use all" },
        }),
      TypeError,
    );
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "new",
          scopeId: "project-a",
          kind: "finding",
          title: "Reserved",
          content: { kind: "text", text: "Cannot use new" },
        }),
      TypeError,
    );
  });
});

describe("Shared context — immutability, validation, limits, and secret rejection", () => {
  it("rejects invalid context kinds, malformed inputs, unexpected properties, and non-plain objects", () => {
    const engine = createEngine([HOST_POLICY]);

    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "bad-kind",
          scopeId: "scope-i",
          kind: "unknown_kind" as unknown as ContextKind,
          title: "Bad kind",
          content: { kind: "text", text: "Body" },
        }),
      TypeError,
    );

    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "extra-prop",
          scopeId: "scope-i",
          kind: "finding",
          title: "Extra",
          content: { kind: "text", text: "Body" },
          unexpected: true,
        } as unknown as Parameters<TaskEngine["publishContext"]>[1]),
      TypeError,
    );

    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "bad-content",
          scopeId: "scope-i",
          kind: "finding",
          title: "Bad content",
          content: { kind: "text", text: "   " },
        }),
      TypeError,
    );

    assert.throws(
      () => engine.contextStore.getVersion(HOST_SUBJECT, "scope-i", "x", 0),
      TypeError,
    );

    assert.throws(
      () =>
        engine.contextStore.list(HOST_SUBJECT, "scope-i", {
          unknownFilter: "x",
        } as unknown as Parameters<TaskEngine["contextStore"]["list"]>[2]),
      TypeError,
    );

    // Context store view is frozen and exposes no mutating methods.
    assert.equal(Object.isFrozen(engine.contextStore), true);
    assert.equal("create" in engine.contextStore, false);
    assert.equal("update" in engine.contextStore, false);
    assert.equal("invalidate" in engine.contextStore, false);
  });

  it("enforces immutability, limits, malformed metadata checks, and secret rejection without corrupting state", () => {
    const engine = createEngine([HOST_POLICY], {
      maxContextEntries: 2,
      maxContextVersionsPerEntry: 2,
      maxContextContentBytes: 128,
    });

    const mutableData = { nested: { flag: true }, list: [1, 2] };
    const mutableMeta = { stage: "initial" };
    const mutableTags = ["v1"];

    const published = engine.publishContext(HOST_SUBJECT, {
      id: "immut-1",
      scopeId: "scope-i",
      kind: "component_contract",
      title: "Immutable contract",
      content: { kind: "structured", data: mutableData },
      tags: mutableTags,
      metadata: mutableMeta,
    });
    assert.equal(published.version, 1);

    // Mutate caller inputs after publishing.
    mutableData.nested.flag = false;
    mutableData.list.push(999);
    mutableMeta.stage = "tampered";
    mutableTags.push("tampered");

    const stored = engine.contextStore.get(HOST_SUBJECT, "scope-i", "immut-1");
    assert.ok(stored);
    assert.equal(Object.isFrozen(stored), true);
    assert.equal(Object.isFrozen(stored.content), true);
    assert.equal(Object.isFrozen(stored.provenance), true);
    assert.deepEqual(stored.content, {
      kind: "structured",
      data: { nested: { flag: true }, list: [1, 2] },
    });
    assert.deepEqual(stored.provenance.metadata, { stage: "initial" });
    assert.deepEqual(stored.provenance.tags, ["v1"]);

    // Attempting to mutate returned frozen record throws TypeError.
    assert.throws(() => {
      (stored as { title: string }).title = "mutated";
    }, TypeError);

    // Reject secrets in text, structured fields, reference URI, and metadata.
    const secretCases: readonly (() => unknown)[] = [
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "sec-1",
          scopeId: "scope-i",
          kind: "finding",
          title: "Leak",
          content: {
            kind: "text",
            text: "Found key sk-proj-abcdef1234567890abcdef",
          },
        }),
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "sec-2",
          scopeId: "scope-i",
          kind: "finding",
          title: "Leak",
          content: {
            kind: "structured",
            data: { apiKey: "opaque-secret-value" },
          },
        }),
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "sec-3",
          scopeId: "scope-i",
          kind: "file_reference",
          title: "Cred URL",
          content: {
            kind: "reference",
            uri: "https://user:superpass@example.com/repo",
          },
        }),
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "sec-4",
          scopeId: "scope-i",
          kind: "finding",
          title: "Meta leak",
          content: { kind: "text", text: "Safe body" },
          metadata: {
            auth_token: "ghp_1234567890abcdefghijklmno",
          },
        }),
    ];
    for (const fn of secretCases) {
      assert.throws(fn, (error: unknown) => {
        assert.ok(error instanceof TypeError);
        // Ensure error message never echoes the secret.
        assert.equal(error.message.includes("sk-proj-"), false);
        assert.equal(error.message.includes("superpass"), false);
        assert.equal(error.message.includes("ghp_"), false);
        return true;
      });
    }

    // Reject malformed metadata (circular reference, dangerous key, getter).
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "bad-meta-1",
          scopeId: "scope-i",
          kind: "finding",
          title: "Circular",
          content: { kind: "text", text: "Safe" },
          metadata: circular,
        }),
      TypeError,
    );

    const dangerousMeta = JSON.parse('{"__proto__":{"polluted":true}}') as Record<
      string,
      unknown
    >;
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "bad-meta-2",
          scopeId: "scope-i",
          kind: "finding",
          title: "Proto",
          content: { kind: "text", text: "Safe" },
          metadata: dangerousMeta,
        }),
      TypeError,
    );

    const getterRequest = {
      id: "bad-getter",
      scopeId: "scope-i",
      kind: "finding" as const,
      get title() {
        return "Exploit";
      },
      content: { kind: "text" as const, text: "Safe" },
    };
    assert.throws(
      () => engine.publishContext(HOST_SUBJECT, getterRequest),
      TypeError,
    );

    // Content byte limit enforced cleanly.
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "too-big",
          scopeId: "scope-i",
          kind: "finding",
          title: "Oversized",
          content: { kind: "text", text: "x".repeat(200) },
        }),
      ContextLimitError,
    );

    // Non-existent reference version rejected cleanly.
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "bad-ref",
          scopeId: "scope-i",
          kind: "finding",
          title: "Missing version",
          content: { kind: "text", text: "Safe" },
          references: [
            { scopeId: "scope-i", contextId: "immut-1", version: 99 },
          ],
        }),
      ContextVersionNotFoundError,
    );
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "bad-ref-2",
          scopeId: "scope-i",
          kind: "finding",
          title: "Missing item",
          content: { kind: "text", text: "Safe" },
          references: [
            { scopeId: "scope-i", contextId: "missing", version: 1 },
          ],
        }),
      ContextNotFoundError,
    );

    // Max versions per entry limit enforced cleanly.
    engine.updateContext(HOST_SUBJECT, "scope-i", "immut-1", {
      expectedVersion: 1,
      content: { kind: "text", text: "v2 within limit" },
    });
    assert.throws(
      () =>
        engine.updateContext(HOST_SUBJECT, "scope-i", "immut-1", {
          expectedVersion: 2,
          content: { kind: "text", text: "v3 exceeds limit" },
        }),
      ContextLimitError,
    );

    // Max entries limit enforced cleanly.
    engine.publishContext(HOST_SUBJECT, {
      id: "immut-2",
      scopeId: "scope-i",
      kind: "constraint",
      title: "Second entry",
      content: { kind: "text", text: "ok" },
    });
    assert.throws(
      () =>
        engine.publishContext(HOST_SUBJECT, {
          id: "immut-3",
          scopeId: "scope-i",
          kind: "constraint",
          title: "Third entry exceeds limit",
          content: { kind: "text", text: "nope" },
        }),
      ContextLimitError,
    );

    // Previous state remained intact throughout all rejected operations.
    assert.equal(engine.contextStore.list(HOST_SUBJECT, "scope-i").length, 2);
    assert.equal(
      engine.contextStore.get(HOST_SUBJECT, "scope-i", "immut-1")?.version,
      2,
    );
  });
});

describe("Shared context — two-agent end-to-end integration", () => {
  it("supports Backend publishing an API contract, Frontend consuming & referencing v1 on a task, and later v2 update marking v1 stale without altering prior task results", async () => {
    const engine = createEngine([
      HOST_POLICY,
      {
        id: "backend-context-write",
        effect: "allow",
        subjects: ["agent:backend"],
        actions: [
          "context.create",
          "context.read",
          "context.update",
          "task.read",
        ],
        resources: ["context:run-001:*", "task:task-backend"],
      },
      {
        id: "frontend-context-consume",
        effect: "allow",
        subjects: ["agent:frontend"],
        actions: [
          "context.read",
          "context.list",
          "context.reference",
          "task.read",
          "result.read",
        ],
        resources: [
          "context:run-001:*",
          "task:task-frontend",
          "result:task-frontend",
        ],
      },
      {
        id: "observer-events",
        effect: "allow",
        subjects: ["operator:observer"],
        actions: ["event.subscribe", "context.read", "task.read"],
        resources: ["event:context", "context:run-001:*", "task:*"],
      },
    ]);

    const events: ContextLifecycleEvent[] = [];
    const unsubscribe = engine.subscribeContext(OBSERVER_SUBJECT, (ev) => {
      events.push(ev);
    });

    // Host registers MockProvider and two agents (backend & frontend).
    const provider = new MockProvider({
      defaultResponse: {
        kind: "success",
        output: "Implemented frontend form against api-contract:v1",
      },
    });
    engine.registerProvider(HOST_SUBJECT, provider);
    engine.registerAgent(HOST_SUBJECT, {
      id: "backend",
      name: "Backend",
      providerId: "mock",
      role: "worker",
      tier: "free",
      enabled: true,
    });
    engine.registerAgent(HOST_SUBJECT, {
      id: "frontend",
      name: "Frontend",
      providerId: "mock",
      role: "worker",
      tier: "free",
      enabled: true,
    });

    const backendTask = engine.createTask(HOST_SUBJECT, {
      id: "task-backend",
      description: "Define settings API contract",
    });
    const frontendTask = engine.createTask(HOST_SUBJECT, {
      id: "task-frontend",
      description: "Build settings UI from API contract",
    });

    // 1. Backend publishes API contract v1 linked to its task.
    const contractV1 = engine.publishContext(BACKEND_AGENT, {
      id: "api-contract",
      scopeId: "run-001",
      kind: "component_contract",
      title: "Settings API v1",
      sourceTaskId: backendTask.id,
      content: {
        kind: "structured",
        data: {
          endpoint: "/api/settings",
          fields: ["theme", "notifications"],
        },
      },
      tags: ["api", "settings"],
    });
    assert.equal(contractV1.version, 1);
    assert.equal(contractV1.provenance.producerAgentId, "backend");

    // 2. Frontend queries the current contract version.
    const readByFrontend = engine.contextStore.get(
      FRONTEND_AGENT,
      "run-001",
      "api-contract",
    );
    assert.ok(readByFrontend);
    assert.equal(readByFrontend.version, 1);
    assert.equal(readByFrontend.isCurrent, true);

    // 3. Frontend records that its task used api-contract v1 and executes the task.
    const refBefore = engine.referenceTaskContext(
      FRONTEND_AGENT,
      frontendTask.id,
      {
        scopeId: "run-001",
        contextId: "api-contract",
        version: readByFrontend.version,
      },
    );
    assert.equal(refBefore.stale, false);
    assert.equal(refBefore.status, "active");

    engine.queueTask(HOST_SUBJECT, frontendTask.id, "frontend");
    const taskResult = await engine.startTask(HOST_SUBJECT, frontendTask.id);
    assert.equal(taskResult.status, "succeeded");
    assert.equal(
      taskResult.output,
      "Implemented frontend form against api-contract:v1",
    );

    // 4. Backend later publishes v2 of the contract.
    const contractV2 = engine.updateContext(
      BACKEND_AGENT,
      "run-001",
      "api-contract",
      {
        expectedVersion: 1,
        title: "Settings API v2",
        sourceTaskId: backendTask.id,
        content: {
          kind: "structured",
          data: {
            endpoint: "/api/settings",
            fields: ["theme", "notifications", "timezone"],
          },
        },
        tags: ["api", "settings"],
      },
    );
    assert.equal(contractV2.version, 2);
    assert.equal(contractV2.previousVersionId, "api-contract:v1");

    // 5. Frontend's recorded task result is unchanged, while its context reference is flagged stale.
    const storedResult = engine.getResult(FRONTEND_AGENT, frontendTask.id);
    assert.equal(
      storedResult?.output,
      "Implemented frontend form against api-contract:v1",
    );

    const refsAfter = engine.getTaskContextReferences(
      FRONTEND_AGENT,
      frontendTask.id,
    );
    assert.equal(refsAfter.length, 1);
    assert.equal(refsAfter[0]?.version, 1);
    assert.equal(refsAfter[0]?.versionId, "api-contract:v1");
    assert.equal(refsAfter[0]?.status, "superseded");
    assert.equal(refsAfter[0]?.stale, true);
    assert.equal(refsAfter[0]?.latestVersion, 2);
    assert.equal(refsAfter[0]?.latestVersionId, "api-contract:v2");

    // Historical v1 content remains intact for audit/reproducibility.
    const archivedV1 = engine.contextStore.getVersion(
      FRONTEND_AGENT,
      "run-001",
      "api-contract",
      1,
    );
    assert.deepEqual(archivedV1?.content, {
      kind: "structured",
      data: {
        endpoint: "/api/settings",
        fields: ["theme", "notifications"],
      },
    });

    // Observer received ordered structural lifecycle events.
    assert.deepEqual(
      events.map((e) => e.type),
      ["context.created", "context.referenced", "context.updated"],
    );
    assert.equal(events[0]?.agentId, "backend");
    assert.equal(events[0]?.taskId, "task-backend");
    assert.equal(events[1]?.agentId, "frontend");
    assert.equal(events[1]?.taskId, "task-frontend");
    assert.equal(events[1]?.payload.referencedByTaskId, "task-frontend");
    assert.equal(events[2]?.payload.previousVersion, 1);
    assert.equal(events[2]?.payload.version, 2);

    unsubscribe();
  });
});

describe("Shared context — authorized projections and committed writes", () => {
  const host = HOST_SUBJECT;
  const reader = OBSERVER_SUBJECT;
  const policies: Policy[] = [
    HOST_POLICY,
    {
      id: "reader",
      subjects: [reader.id],
      effect: "allow",
      actions: [
        "context.read", "context.list", "context.reference", "task.read",
        "event.subscribe", "context.update", "context.invalidate",
      ],
      resources: ["context:a:*", "task:*", "event:context"],
    },
    {
      id: "denied-links",
      subjects: [reader.id],
      effect: "deny",
      actions: ["context.read", "task.read"],
      resources: ["context:a:hidden", "context:a:absent", "task:private"],
    },
    {
      id: "invalidate-doc",
      subjects: [reader.id],
      effect: "allow",
      actions: ["context.invalidate-any"],
      resources: ["context:a:doc"],
    },
  ];
  const content = { kind: "text", text: "fixture" } as const;
  const doc = { scopeId: "a", id: "doc", title: "Fixture", kind: "finding", content } as const;
  const update = { expectedVersion: 1, content };
  const ref = (contextId: string, scopeId = "a") => ({ scopeId, contextId, version: 1 });

  it("filters task provenance and nested links in every view, filter, response and event", () => {
    const engine = createEngine(policies);
    const store = engine.contextStore;
    engine.createTask(host, { id: "private", description: "fixture" });
    engine.publishContext(host, { ...doc, id: "hidden" });
    engine.publishContext(host, { ...doc, id: "visible", references: [ref("hidden")] });
    const events: ContextLifecycleEvent[] = [];
    const full: ContextLifecycleEvent[] = [];
    engine.subscribeContext(reader, (event) => { events.push(event); });
    engine.subscribeContext(host, (event) => { full.push(event); });
    engine.publishContext(host, {
      ...doc, sourceTaskId: "private", source: "private",
      metadata: { origin: "private" }, tags: ["private"],
      references: [ref("hidden"), ref("visible")],
    });
    engine.referenceTaskContext(host, "private", ref("doc"));
    assert.throws(() => store.get(reader, "a", "hidden"), PermissionDeniedError);
    assert.throws(() => engine.getTask(reader, "private"), PermissionDeniedError);
    for (const record of [
      store.get(reader, "a", "doc"),
      store.getVersion(reader, "a", "doc", 1),
      store.getHistory(reader, "a", "doc")?.[0],
      store.list(reader, "a").find((item) => item.id === "doc"),
      engine.invalidateContext(reader, "a", "doc"),
    ]) {
      assert.ok(record);
      assert.doesNotMatch(JSON.stringify(record), /private|hidden/);
      assert.deepEqual(record.references?.map((link) => link.versionId), ["visible:v1"]);
      assert.ok(Object.isFrozen(record) && Object.isFrozen(record.provenance));
      assert.ok(Object.isFrozen(record.references));
    }
    assert.equal(store.get(reader, "a", "visible")?.references, undefined);
    assert.deepEqual(store.list(reader, "a", { sourceTaskId: "private" }), []);
    assert.deepEqual(store.list(reader, "a", { tag: "private" }), []);
    assert.equal(store.list(host, "a", { sourceTaskId: "private" }).length, 1);
    assert.equal(store.get(host, "a", "doc")?.references?.length, 2);
    assert.deepEqual(events.map((e) => e.type), ["context.created", "context.invalidated"]);
    assert.doesNotMatch(JSON.stringify(events), /private|hidden/);
    assert.equal(events[0]?.payload.referenceCount, 1);
    assert.equal(full[0]?.payload.referenceCount, 2);
    assert.equal(full[0]?.taskId, "private");
  });

  it("omits a wholly restricted reference count even on a historical version", () => {
    const engine = createEngine(policies);
    engine.publishContext(host, { ...doc, id: "hidden" });
    const events: ContextLifecycleEvent[] = [];
    engine.subscribeContext(reader, (event) => { events.push(event); });
    engine.publishContext(host, { ...doc, references: [ref("hidden")] });
    engine.updateContext(host, "a", "doc", update);
    assert.equal(events[0]?.payload.referenceCount, undefined);
    assert.equal(engine.contextStore.getHistory(reader, "a", "doc")?.[0]?.references, undefined);
    assert.equal(engine.contextStore.getVersion(host, "a", "doc", 1)?.references?.length, 1);
  });

  it("discloses a previous task scope only through readable links", () => {
    const engine = createEngine(policies);
    engine.createTask(host, { id: "shared", description: "fixture" });
    engine.publishContext(host, doc);
    engine.publishContext(host, { ...doc, scopeId: "restricted-scope" });
    engine.referenceTaskContext(host, "shared", ref("doc", "restricted-scope"));
    assert.deepEqual(engine.getTaskContextReferences(reader, "shared"), []);
    const link = (who: Subject) => engine.referenceTaskContext(who, "shared", ref("doc"));
    assert.throws(() => link(reader), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(JSON.stringify(error, Object.getOwnPropertyNames(error)), /restricted-scope/);
      return true;
    });
    assert.throws(() => link(host), (error: unknown) =>
      error instanceof ContextScopeMismatchError && error.expectedScopeId === "restricted-scope");
  });

  for (const action of ["update", "invalidate"] as const) {
    it(`requires the same cross-owner permission for hidden and absent targets on ${action}`, () => {
      const engine = createEngine(policies);
      engine.publishContext(host, { ...doc, id: "hidden" });
      const attempt = (id: string) => action === "update"
        ? engine.updateContext(reader, "a", id, update)
        : engine.invalidateContext(reader, "a", id);
      for (const id of ["hidden", "absent"]) {
        assert.throws(() => attempt(id), (error: unknown) =>
          error instanceof PermissionDeniedError &&
          error.decision.action === `context.${action}-any` &&
          error.decision.reasonCode === "default-deny" &&
          error.decision.resource.id === `a:${id}`);
      }
      assert.throws(() => attempt("readable-missing"), ContextNotFoundError);
    });
  }

  it("rejects getters and proxies without running traps or duplicating current versions", () => {
    const engine = createEngine(policies, { maxContextVersionsPerEntry: 2 });
    engine.publishContext(host, doc);
    let calls = 0;
    const tags: string[] = [];
    Object.defineProperty(tags, 0, { get() {
      calls++;
      engine.updateContext(host, "a", "doc", { ...update, content: { kind: "text", text: "inner" } });
      return "fixture";
    } });
    const proxy = new Proxy({}, { ownKeys() { calls++; return []; } });
    for (const input of [
      { ...update, tags }, { ...update, references: tags as unknown as ReturnType<typeof ref>[] },
      { ...update, metadata: { nested: proxy } }, new Proxy(update, {
        getPrototypeOf() { calls++; return Object.prototype; },
      }),
    ]) {
      assert.throws(() => engine.updateContext(host, "a", "doc", input), TypeError);
    }
    assert.equal(calls, 0);
    const latest = engine.updateContext(host, "a", "doc", update);
    assert.throws(() => engine.updateContext(host, "a", "doc", { ...update, expectedVersion: 2 }), ContextLimitError);
    const history = engine.contextStore.getHistory(host, "a", "doc");
    assert.deepEqual(history?.map((r) => [r.versionId, r.isCurrent]), [["doc:v1", false], ["doc:v2", true]]);
    assert.deepEqual(history?.[1], latest);
    assert.deepEqual(engine.contextStore.get(host, "a", "doc"), latest);
    assert.deepEqual(engine.contextStore.getVersion(host, "a", "doc", 2), latest);
  });

  it("blocks reentrant collaborators but allows ordered writes from observers after commit", () => {
    let reenter = false;
    const next = createIdSequence();
    const engine = new TaskEngine({
      permissions: new PermissionEngine({ policies }),
      maxContextVersionsPerEntry: 2,
      idGenerator: () => {
        if (reenter) {
          reenter = false;
          assert.throws(() => engine.invalidateContext(host, "a", "doc"), /in progress/);
        }
        return next();
      },
    });
    const order: string[] = [];
    engine.subscribeContext(host, (event) => {
      if (event.type === "context.created") {
        reenter = true;
        engine.updateContext(host, "a", "doc", update);
      }
      throw new Error("observer");
    });
    engine.subscribeContext(host, (event) => { order.push(event.type); });
    const created = engine.publishContext(host, doc);
    assert.equal(created.version, 1);
    assert.deepEqual(order, ["context.created", "context.updated"]);
    assert.equal(engine.contextStore.get(host, "a", "doc")?.status, "active");
    assert.equal(engine.contextStore.get(host, "a", "doc")?.version, 2);
  });

  for (const operation of ["publish", "update", "task"] as const) {
    it(`allows superseded versions but rejects new ${operation} links after invalidation`, () => {
      const engine = createEngine(policies);
      engine.createTask(host, { id: "shared", description: "fixture" });
      engine.publishContext(host, { ...doc, id: "hidden" });
      engine.updateContext(host, "a", "hidden", update);
      const references = [ref("hidden")];
      engine.publishContext(host, { ...doc, references });
      assert.equal(engine.referenceTaskContext(host, "shared", ref("hidden")).status, "superseded");
      engine.invalidateContext(host, "a", "hidden");
      const attempt = () => {
        if (operation === "publish") return engine.publishContext(host, { ...doc, id: "other", references });
        if (operation === "update") return engine.updateContext(host, "a", "doc", { ...update, references });
        return engine.referenceTaskContext(host, "shared", ref("hidden"));
      };
      assert.throws(attempt, ContextInvalidatedError);
      assert.throws(() => engine.referenceTaskContext(reader, "shared", ref("hidden")), PermissionDeniedError);
      assert.equal(engine.contextStore.has(host, "a", "other"), false);
      assert.equal(engine.contextStore.get(host, "a", "doc")?.references?.[0]?.versionId, "hidden:v1");
      assert.equal(engine.getTaskContextReferences(host, "shared")[0]?.status, "invalidated");
    });
  }

  for (const fault of ["identifier", "event clock"] as const) {
    for (const operation of ["publish", "update", "invalidate", "reference"] as const) {
      it(`leaves no state or success event when the ${fault} fails during ${operation}`, () => {
        let fail = false;
        let ticks = 0;
        const clock = createStepClock();
        const next = createIdSequence();
        const engine = new TaskEngine({
          permissions: new PermissionEngine({ policies }),
          clock: () => {
            if (fail && fault === "event clock" && ++ticks === 2) throw new Error("clock fault");
            return clock();
          },
          idGenerator: () => {
            if (fail && fault === "identifier") throw new Error("id fault");
            return next();
          },
        });
        engine.createTask(host, { id: "shared", description: "fixture" });
        if (operation !== "publish") engine.publishContext(host, doc);
        const before = engine.contextStore.getHistory(host, "a", "doc");
        const events: ContextLifecycleEvent[] = [];
        engine.subscribeContext(host, (event) => { events.push(event); });
        const attempt = () => {
          switch (operation) {
            case "publish": return engine.publishContext(host, doc);
            case "update": return engine.updateContext(host, "a", "doc", update);
            case "invalidate": return engine.invalidateContext(host, "a", "doc");
            case "reference": return engine.referenceTaskContext(host, "shared", ref("doc"));
          }
        };
        fail = true;
        assert.throws(attempt, /fault/);
        fail = false;
        assert.deepEqual(engine.contextStore.getHistory(host, "a", "doc"), before);
        assert.deepEqual(engine.getTaskContextReferences(host, "shared"), []);
        assert.equal(events.length, 0);
        const result = attempt();
        if (operation === "reference") assert.deepEqual(attempt(), result);
        assert.equal(events.length, 1);
        assert.equal(events[0]?.payload.versionId, result.versionId);
        assert.equal(events[0]?.payload.status, result.status);
      });
    }
  }

  it("aborts on response authorization failure before publishing or notifying", () => {
    let calls = 0;
    const clock = createStepClock();
    const permissions = new PermissionEngine({ policies, clock: () => {
      if (++calls === 2) throw new Error("projection fault");
      return clock();
    } });
    const engine = new TaskEngine({ permissions });
    assert.throws(() => engine.publishContext(host, doc), /projection fault/);
    assert.equal(engine.contextStore.has(host, "a", "doc"), false);
  });

  it("isolates a failed delivery check from the committed response and other subscribers", () => {
    let fail = false;
    const clock = createStepClock();
    const permissions = new PermissionEngine({ policies, clock: () => {
      if (fail) {
        fail = false;
        throw new Error("delivery fault");
      }
      return clock();
    } });
    const engine = new TaskEngine({ permissions });
    const order: string[] = [];
    engine.subscribeContext(host, () => { fail = true; });
    engine.subscribeContext(reader, () => { order.push("restricted"); });
    engine.subscribeContext(host, () => { order.push("host"); });
    assert.deepEqual(engine.publishContext(host, doc), engine.contextStore.get(host, "a", "doc"));
    assert.deepEqual(order, ["host"]);
  });

  it("uses the committed version to filter queued events even after a listener writes", () => {
    const engine = createEngine(policies);
    engine.publishContext(host, { ...doc, id: "hidden" });
    engine.publishContext(host, { ...doc, id: "visible" });
    const events: ContextLifecycleEvent[] = [];
    engine.subscribeContext(host, (event) => {
      if (event.type === "context.created") {
        engine.updateContext(host, "a", "doc", { ...update, references: [ref("hidden")] });
      }
    });
    engine.subscribeContext(reader, (event) => { events.push(event); });
    engine.publishContext(host, { ...doc, references: [ref("visible")] });
    assert.deepEqual(events.map((e) => [e.payload.version, e.payload.referenceCount]), [
      [1, 1], [2, undefined],
    ]);
    assert.ok(events.every((e) => Object.isFrozen(e) && Object.isFrozen(e.payload)));
  });

  it("takes a snapshot before callbacks and abandons a write on clock reentry", () => {
    const tags = ["initial"];
    let nested = false;
    const clock = createStepClock();
    const permissions = new PermissionEngine({ policies, clock: () => {
      tags[0] = "changed";
      return clock();
    } });
    const engine = new TaskEngine({ permissions, clock: () => {
      if (nested) {
        nested = false;
        engine.updateContext(host, "a", "doc", update);
      }
      return clock();
    } });
    const initial = engine.publishContext(host, { ...doc, tags });
    assert.deepEqual(initial.provenance.tags, ["initial"]);
    nested = true;
    assert.throws(() => engine.updateContext(host, "a", "doc", update), /in progress/);
    assert.deepEqual(engine.contextStore.getHistory(host, "a", "doc"), [initial]);
    assert.equal(engine.updateContext(host, "a", "doc", update).version, 2);
  });

  it("rejects known credential patterns before identifiers reach errors or events", () => {
    const engine = createEngine(policies);
    const marker = "sk-proj-abcdef1234567890abcdef";
    const events: ContextLifecycleEvent[] = [];
    engine.subscribeContext(host, (event) => { events.push(event); });
    for (const attempt of [
      () => engine.publishContext(host, { ...doc, id: marker }),
      () => engine.publishContext(host, { ...doc, scopeId: marker }),
      () => engine.publishContext(host, { ...doc, sourceTaskId: marker }),
      () => engine.referenceTaskContext(host, marker, ref("doc")),
      () => engine.getTaskContextReferences(host, marker),
      () => engine.invalidateContext(host, "a", marker),
    ]) {
      assert.throws(attempt, (error: unknown) =>
        error instanceof TypeError && !error.message.includes(marker) && !JSON.stringify(error).includes(marker));
    }
    assert.deepEqual(events, []);
  });

  it("checks denied targets before resolving missing or invalidated versions", () => {
    const engine = createEngine([...policies, {
      id: "write-links", subjects: [reader.id], effect: "allow",
      actions: ["context.create", "context.update-any"], resources: ["context:a:*"],
    }, {
      id: "deny-any", subjects: [reader.id], effect: "deny",
      actions: ["context.update-any"], resources: ["context:a:hidden", "context:a:absent"],
    }]);
    engine.publishContext(host, doc);
    engine.publishContext(host, { ...doc, id: "hidden" });
    engine.invalidateContext(host, "a", "hidden");
    for (const id of ["hidden", "absent"]) {
      const references = [ref(id)];
      assert.throws(() => engine.updateContext(reader, "a", id, update), (error: unknown) =>
        error instanceof PermissionDeniedError && error.decision.reasonCode === "explicit-deny");
      assert.throws(() => engine.publishContext(reader, { ...doc, id: "new-doc", references }), PermissionDeniedError);
      assert.throws(() => engine.updateContext(reader, "a", "doc", { ...update, references }), PermissionDeniedError);
    }
    assert.equal(engine.contextStore.has(host, "a", "new-doc"), false);
    assert.equal(engine.contextStore.get(host, "a", "doc")?.version, 1);
  });

  it("keeps malformed discriminants and property names out of validation errors", () => {
    const engine = createEngine(policies);
    const marker = "Bearer exampleFixture0000";
    const accessor = Object.defineProperty({}, marker, { get() { throw new Error(marker); } });
    for (const input of [
      { content: { kind: marker } }, { kind: marker }, { [marker]: true },
      { content: { ...content, [marker]: 1 } }, { metadata: accessor },
    ]) {
      assert.throws(
        () => engine.publishContext(host, { ...doc, ...input } as typeof doc),
        (error: unknown) => {
          assert.ok(error instanceof TypeError);
          assert.ok(!JSON.stringify(error, Object.getOwnPropertyNames(error)).includes(marker));
          return true;
        },
      );
    }
    const filter = { tag: "test", [marker]: 1 };
    assert.throws(() => engine.contextStore.list(reader, "a", filter), (error: unknown) =>
      error instanceof TypeError && !error.message.includes(marker));
    assert.equal(engine.contextStore.has(host, "a", "doc"), false);
  });
});
