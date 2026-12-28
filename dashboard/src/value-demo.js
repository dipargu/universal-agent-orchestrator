/**
 * Interactive 5-stage Product Value & Efficiency Demonstration controller.
 *
 * Executes authentic operations through BrowserWorkspaceEngine (TaskEngine,
 * PermissionEngine, SharedContextStore, EfficiencyEngine, TelemetryLog, and
 * PermissionAuditLog) while distinguishing real engine behavior, simulated
 * deterministic provider output, and honestly unmeasured values.
 */

export const VALUE_DEMO_STEPS = Object.freeze([
  Object.freeze({
    id: "context-task",
    label: "Shared context & task",
    actionLabel: "Run step 1",
    mechanism: "Real: SharedContextStore + TaskEngine · Output: Simulated",
    objective:
      "Publish versioned context (v1) and run a read-only task pinned to it so you can inspect and copy the simulated result.",
    target: ["tasks", "wbTaskList"],
  }),
  Object.freeze({
    id: "versioning",
    label: "Version & staleness",
    actionLabel: "Run step 2",
    mechanism: "Real: SharedContextStore versioning & stale flags",
    objective:
      "Update the UI spec to v2 and run a downstream task on v2; the earlier v1 task is flagged Outdated context without mutating history.",
    target: ["context", "wbContextList"],
  }),
  Object.freeze({
    id: "permissions",
    label: "Allow vs. deny",
    actionLabel: "Run step 3",
    mechanism: "Real: PermissionEngine (deny-by-default) + HMAC audit",
    objective:
      "Run an allowed handoff alongside two denied actions (unpermitted route and read-only context write) enforced synchronously without an LLM.",
    target: ["efficiency", "wbAuditSummary"],
  }),
  Object.freeze({
    id: "redundancy",
    label: "Reuse recommendation",
    actionLabel: "Run step 4",
    mechanism: "Real: EfficiencyEngine (advisory only · 0 auto-skipped)",
    objective:
      "Queue an equivalent read-only duplicate of Task 2 (active ui-spec v2 + api-contract v1) to see Reuse recommended while Task 1 remains flagged Outdated context. Nothing is skipped or run automatically; you decide to cancel or run.",
    target: ["efficiency", "wbEfficiencyRecs"],
  }),
  Object.freeze({
    id: "honesty",
    label: "Honest metrics",
    actionLabel: "Inspect metrics & audit",
    mechanism: "Real: browser clock & counts · Tokens/savings: Unknown",
    objective:
      "Review real browser durations, audit entries, and why simulated provider output and unmeasured token savings remain explicitly Unknown.",
    target: ["efficiency", "wbEfficiencyMetrics"],
  }),
]);

export function createValueDemoState() {
  return {
    completed: {
      "context-task": false,
      versioning: false,
      permissions: false,
      redundancy: false,
      honesty: false,
    },
    runningStepId: null,
    ids: {
      uiSpecId: null,
      uiSpecV1: null,
      uiSpecV2: null,
      apiContractId: null,
      apiContractV1: null,
      task1Id: null,
      task2Id: null,
      duplicateTaskId: null,
    },
    outcomes: {
      allowedRoute: null,
      deniedRoute: null,
      deniedContextWrite: null,
    },
  };
}

export function isValueDemoComplete(state) {
  return VALUE_DEMO_STEPS.every((s) => Boolean(state?.completed?.[s.id]));
}

export function nextPendingValueDemoStepId(state) {
  const next = VALUE_DEMO_STEPS.find((s) => !state?.completed?.[s.id]);
  return next ? next.id : null;
}

/**
 * Computes concise, truthful evidence directly from the current engine snapshot.
 */
export function summarizeDemoStepEvidence(stepId, snap, state) {
  if (!state?.completed?.[stepId]) return "";

  if (stepId === "context-task") {
    const task1 = snap.tasks.find((t) => t.task.id === state.ids.task1Id);
    const uiSpec = snap.contexts.find((c) => c.current.id === state.ids.uiSpecId);
    const status = task1 ? task1.task.status : "recorded";
    const ver = uiSpec ? `v${uiSpec.history[0]?.version ?? 1}` : "v1";
    return `Published ui-spec (${ver}) and completed Task 1 (${status}) via TaskEngine with simulated provider output. Use View result or Copy result.`;
  }

  if (stepId === "versioning") {
    const uiSpec = snap.contexts.find((c) => c.current.id === state.ids.uiSpecId);
    const task1 = snap.tasks.find((t) => t.task.id === state.ids.task1Id);
    const staleCount = task1
      ? task1.contextRefs.filter((r) => r.stale).length
      : 0;
    const versions = uiSpec ? uiSpec.history.length : 2;
    return `ui-spec now has ${versions} versions (v1 preserved, v2 active); Task 1 shows ${staleCount} outdated reference while Task 2 uses active ui-spec v2 and api-contract v1.`;
  }

  if (stepId === "permissions") {
    const o = state.outcomes;
    const allowedCount =
      Number(o.allowedRoute?.ok === true) +
      Number(o.deniedRoute?.ok === true);
    const deniedCount =
      Number(o.allowedRoute?.ok === false) +
      Number(o.deniedRoute?.ok === false) +
      Number(o.deniedContextWrite?.ok === false);
    const auditTotal = snap.auditSnapshot?.totalRecorded ?? 0;
    return `Checked 3 operations: ${allowedCount} allowed, ${deniedCount} denied by PermissionEngine (${auditTotal} total audit decisions recorded with opaque HMAC refs).`;
  }

  if (stepId === "redundancy") {
    const dup = snap.tasks.find((t) => t.task.id === state.ids.duplicateTaskId);
    const eff = snap.efficiencySummary;
    if (dup?.task.status === "cancelled") {
      return `You cancelled the queued duplicate before invocation (cancelled without invocation: ${eff.cancelledWithoutInvocation}). Savings stay Unknown.`;
    }
    if (dup?.task.status === "succeeded") {
      return `You chose to run the duplicate anyway (executed: ${eff.executed}). UAO never blocks or skips automatically.`;
    }
    const kind = dup?.efficiencyDecision?.kind;
    if (kind === "reusable_result") {
      return `Reuse recommended on queued duplicate of Task 2 using active context (ui-spec v2, api-contract v1) — ${eff.reuseRecommended} advisory, ${eff.applied} auto-applied; still queued (not executed). Task 1 remains flagged Outdated context.`;
    }
    return `Duplicate evaluated (${eff.evaluated} evaluated, ${eff.applied} auto-applied).`;
  }

  if (stepId === "honesty") {
    const m = snap.executionMetrics;
    const eff = snap.efficiencySummary;
    return `Verified: ${eff.executed} executed, ${eff.pending} queued (not executed), ${eff.cancelledWithoutInvocation} cancelled before run, provider=${m.includesSimulations ? "Simulated" : "None"}, tokens/cost/quota/savings=Unknown.`;
  }

  return "";
}

/**
 * Runs a single demonstration step (and any uncompleted prerequisites in order)
 * directly against BrowserWorkspaceEngine.
 */
export async function runValueDemoStep(stepId, workspace, state) {
  const targetIndex = VALUE_DEMO_STEPS.findIndex((s) => s.id === stepId);
  if (targetIndex < 0) {
    return { ok: false, reason: "Unknown demonstration step." };
  }

  let lastFocus = null;
  for (let i = 0; i <= targetIndex; i += 1) {
    const currentStep = VALUE_DEMO_STEPS[i];
    if (state.completed[currentStep.id] && i < targetIndex) {
      continue;
    }
    const res = await executeSingleStep(currentStep.id, workspace, state);
    if (!res.ok) return res;
    lastFocus = res.focus || lastFocus;
  }

  return { ok: true, stepId, focus: lastFocus };
}

async function executeSingleStep(stepId, workspace, state) {
  if (stepId === "context-task") {
    if (state.completed["context-task"]) {
      return {
        ok: true,
        focus: { type: "task", id: state.ids.task1Id, panel: "tasks" },
      };
    }

    const uiSpec = workspace.publishContext({
      id: "ui-spec",
      kind: "component_contract",
      title: "Settings panel layout spec",
      text: "Two-column settings layout with explicit validation error banners and keyboard focus states.",
      actorAgentId: "design",
      tags: ["ui", "settings"],
    });
    if (!uiSpec.ok) {
      return { ok: false, reason: uiSpec.reason };
    }

    const task1 = await workspace.createTask({
      description: "Define settings API contract",
      agentId: "backend",
      priority: "high",
      workEffect: "pure_query",
      contextRefs: [
        {
          scopeId: uiSpec.record.scopeId,
          contextId: uiSpec.record.id,
          version: uiSpec.record.version,
        },
      ],
      autoStart: true,
    });
    if (!task1.ok) {
      return { ok: false, reason: task1.reason };
    }

    state.ids.uiSpecId = uiSpec.record.id;
    state.ids.uiSpecV1 = uiSpec.record.version;
    state.ids.task1Id = task1.task.id;
    state.completed["context-task"] = true;
    return {
      ok: true,
      focus: { type: "task", id: task1.task.id, panel: "tasks" },
    };
  }

  if (stepId === "versioning") {
    if (state.completed.versioning) {
      return {
        ok: true,
        focus: { type: "context", id: state.ids.uiSpecId, panel: "context" },
      };
    }

    const apiContract = workspace.publishContext({
      id: "api-contract",
      kind: "component_contract",
      title: "Settings API contract",
      text: "PATCH /api/settings accepts { theme, notifications } and returns field-level validation errors.",
      actorAgentId: "backend",
      sourceTaskId: state.ids.task1Id || undefined,
      tags: ["api", "settings"],
    });
    if (!apiContract.ok) {
      return { ok: false, reason: apiContract.reason };
    }

    const uiSpecV2 = workspace.updateContext({
      contextId: state.ids.uiSpecId || "ui-spec",
      expectedVersion: state.ids.uiSpecV1 ?? 1,
      title: "Settings panel layout spec (v2)",
      text: "Updated layout spec aligned with PATCH /api/settings field-level error payload.",
      actorAgentId: "design",
    });
    if (!uiSpecV2.ok) {
      return { ok: false, reason: uiSpecV2.reason };
    }

    const task2 = await workspace.createTask({
      description: "Implement settings form validation",
      agentId: "frontend",
      priority: "normal",
      workEffect: "pure_query",
      contextRefs: [
        {
          scopeId: uiSpecV2.record.scopeId,
          contextId: uiSpecV2.record.id,
          version: uiSpecV2.record.version,
        },
        {
          scopeId: apiContract.record.scopeId,
          contextId: apiContract.record.id,
          version: apiContract.record.version,
        },
      ],
      autoStart: true,
    });
    if (!task2.ok) {
      return { ok: false, reason: task2.reason };
    }

    state.ids.apiContractId = apiContract.record.id;
    state.ids.apiContractV1 = apiContract.record.version;
    state.ids.uiSpecV2 = uiSpecV2.record.version;
    state.ids.task2Id = task2.task.id;
    state.completed.versioning = true;
    return {
      ok: true,
      focus: { type: "context", id: uiSpecV2.record.id, panel: "context" },
    };
  }

  if (stepId === "permissions") {
    if (state.completed.permissions) {
      return {
        ok: true,
        focus: { type: "activity", panel: "activity" },
      };
    }

    const allowedRoute = workspace.sendAgentMessage({
      from: "frontend",
      to: "review",
      text: "Settings form completed; ready for QA inspection.",
      category: "finding",
    });
    const deniedRoute = workspace.sendAgentMessage({
      from: "frontend",
      to: "design",
      text: "Request direct layout tweak from Designer.",
    });
    const deniedContextWrite = workspace.publishContext({
      id: "qa-override",
      kind: "technical_decision",
      title: "Unauthorized QA spec overwrite",
      text: "Attempted write from read-only Bug reviewer subject.",
      actorAgentId: "review",
    });

    state.outcomes = {
      allowedRoute,
      deniedRoute,
      deniedContextWrite,
    };
    state.completed.permissions = true;
    return {
      ok: true,
      focus: { type: "activity", panel: "activity" },
    };
  }

  if (stepId === "redundancy") {
    if (state.completed.redundancy) {
      return {
        ok: true,
        focus: {
          type: "task",
          id: state.ids.duplicateTaskId,
          panel: "efficiency",
        },
      };
    }

    const dup = await workspace.createTask({
      description: "Implement settings form validation",
      agentId: "frontend",
      priority: "normal",
      workEffect: "pure_query",
      contextRefs: [
        {
          scopeId: "workspace",
          contextId: state.ids.uiSpecId || "ui-spec",
          version: state.ids.uiSpecV2 ?? 2,
        },
        {
          scopeId: "workspace",
          contextId: state.ids.apiContractId || "api-contract",
          version: state.ids.apiContractV1 ?? 1,
        },
      ],
      autoStart: false,
    });
    if (!dup.ok) {
      return { ok: false, reason: dup.reason };
    }

    state.ids.duplicateTaskId = dup.task.id;
    state.completed.redundancy = true;
    return {
      ok: true,
      focus: { type: "task", id: dup.task.id, panel: "efficiency" },
    };
  }

  if (stepId === "honesty") {
    state.completed.honesty = true;
    return {
      ok: true,
      focus: { type: "metrics", panel: "efficiency" },
    };
  }

  return { ok: false, reason: "Unknown demonstration step." };
}
