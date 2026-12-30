import type {
  Agent,
  AgentId,
  ContextKind,
  ContextRecord,
  ContextScopeId,
  EfficiencyDecision,
  EfficiencySummary,
  ExecutionMetrics,
  PermissionAuditSnapshot,
  PermissionDecision,
  Policy,
  ScopeTelemetry,
  Subject,
  Task,
  TaskContextReferenceStatus,
  TaskId,
  TaskPriority,
  TaskResult,
  TaskTelemetry,
  WorkEffect,
} from "../contracts/index.js";
import {
  MAX_TASK_CONTEXT_REFERENCES,
  PermissionDeniedError,
  PermissionEngine,
  TaskEngine,
  type EngineExecutionState,
  type TaskLifecycleEvent,
  type ContextLifecycleEvent,
} from "../core/index.js";
import { MAX_EFFICIENCY_RECORDS, WORK_EFFECTS } from "../core/efficiency.js";
import { systemClock, type Clock } from "../core/runtime.js";
import { containsKnownSecret } from "../core/sanitization.js";
import { BrowserSimulatedProvider } from "./browser-provider.js";

export type WorkspacePresetMode = "example" | "empty";

export type WorkspaceAgentIcon = "hub" | "design" | "code" | "database" | "check";

export interface WorkspaceAgentDescriptor {
  readonly id: AgentId;
  readonly name: string;
  readonly role: string;
  readonly coreRole: "orchestrator" | "worker";
  readonly model: string;
  readonly task: string;
  readonly desc: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly icon: WorkspaceAgentIcon;
  readonly removable: boolean;
  readonly contextWriteAllowed: boolean;
  readonly capabilities: Readonly<{
    communication: string;
    taskAuthority: string;
    fileRead: string;
    fileWrite: string;
    toolExecution: string;
    policyModification: string;
  }>;
}

export interface WorkspaceEvent {
  readonly id: string;
  readonly sequence: number;
  readonly timestamp: string;
  readonly type: string;
  readonly category: "delivered" | "denied" | "reuse" | "finding" | "policy" | "lifecycle";
  readonly from: string | null;
  readonly to: string | null;
  readonly taskId?: string;
  readonly text: string;
  readonly detail?: string;
  readonly allowed?: boolean;
  readonly reasonCode?: string;
}

export interface WorkspaceTransitEvent {
  readonly id: string;
  readonly from: AgentId;
  readonly to: AgentId;
  readonly category: "delivered" | "reuse" | "finding";
  readonly text: string;
  readonly taskId?: TaskId;
}

export interface WorkspaceTaskView {
  readonly task: Task;
  readonly result: TaskResult | null;
  readonly telemetry: TaskTelemetry | undefined;
  readonly expiredRecommendation: EfficiencyDecision | null;
  readonly efficiencyDecision: EfficiencyDecision | null;
  readonly contextRefs: readonly TaskContextReferenceStatus[];
}

export interface WorkspaceContextView {
  readonly current: ContextRecord;
  readonly history: readonly ContextRecord[];
}

export interface BrowserWorkspaceSnapshot {
  readonly mode: "browser_core";
  readonly preset: WorkspacePresetMode;
  readonly workspaceLabel: string;
  readonly simulated: true;
  readonly policyRevision: number;
  readonly directedRoutes: readonly string[];
  readonly agents: readonly WorkspaceAgentDescriptor[];
  readonly agentStatuses: Readonly<Record<string, string>>;
  readonly agentStats: Readonly<
    Record<string, { readonly sent: number; readonly received: number; readonly pending: number; readonly findings: readonly string[] }>
  >;
  readonly executionState: EngineExecutionState;
  readonly tasks: readonly WorkspaceTaskView[];
  readonly contexts: readonly WorkspaceContextView[];
  readonly scopeTelemetry: ScopeTelemetry;
  readonly efficiencySummary: EfficiencySummary;
  readonly executionMetrics: ExecutionMetrics;
  readonly auditSnapshot: PermissionAuditSnapshot;
  readonly events: readonly WorkspaceEvent[];
  readonly exampleRunning: boolean;
  readonly counts: Readonly<{
    delivered: number;
    denied: number;
    reused: number;
  }>;
}

export interface BrowserWorkspaceOptions {
  readonly preset?: WorkspacePresetMode;
  readonly providerDelayMs?: number;
  readonly clock?: Clock;
  readonly onTransit?: (transit: WorkspaceTransitEvent) => void;
}

export interface AddAgentInput {
  readonly name: string;
  readonly specialty: string;
  readonly description?: string;
  readonly icon?: WorkspaceAgentIcon;
  readonly contextWriteAllowed?: boolean;
}

export interface CreateWorkspaceTaskInput {
  readonly description: string;
  readonly agentId: AgentId;
  readonly priority?: TaskPriority;
  readonly workEffect?: WorkEffect;
  readonly contextRefs?: readonly { readonly scopeId: ContextScopeId; readonly contextId: string; readonly version: number }[];
  readonly autoStart?: boolean;
}

export interface PublishWorkspaceContextInput {
  readonly id?: string;
  readonly scopeId?: ContextScopeId;
  readonly kind?: ContextKind;
  readonly title: string;
  readonly text: string;
  readonly actorAgentId?: AgentId;
  readonly sourceTaskId?: TaskId;
  readonly tags?: readonly string[];
}

export interface UpdateWorkspaceContextInput {
  readonly scopeId?: ContextScopeId;
  readonly contextId: string;
  readonly expectedVersion: number;
  readonly title?: string;
  readonly text: string;
  readonly actorAgentId?: AgentId;
  readonly sourceTaskId?: TaskId;
}

export interface InvalidateWorkspaceContextInput {
  readonly scopeId?: ContextScopeId;
  readonly contextId: string;
  readonly expectedVersion?: number;
  readonly reason?: string;
  readonly actorAgentId?: AgentId;
}

export type WorkspaceActionResult<T = Record<string, unknown>> =
  | ({ readonly ok: true } & T)
  | { readonly ok: false; readonly denied?: boolean; readonly reason: string; readonly reasonCode?: string };

const DEFAULT_SCOPE: ContextScopeId = "workspace";
const PROVIDER_ID = "browser-sim";
const MAX_EVENTS = 160;

const OPERATOR_SUBJECT: Subject = Object.freeze({
  id: "operator:workspace",
  kind: "operator",
});

const EXAMPLE_AGENTS: readonly WorkspaceAgentDescriptor[] = Object.freeze([
  Object.freeze({
    id: "orchestrator",
    name: "Orchestrator",
    role: "Main agent · routing & policy",
    coreRole: "orchestrator",
    model: "Browser Core / Simulated",
    task: "Coordinate tasks and enforce policy",
    desc: "Assigns tasks through TaskEngine and maintains mandatory bidirectional control channels with active workers.",
    x: 390,
    y: 32,
    w: 220,
    h: 88,
    icon: "hub",
    removable: false,
    contextWriteAllowed: true,
    capabilities: Object.freeze({
      communication: "Required bidirectional channels with all workers",
      taskAuthority: "Creates, queues, and coordinates tasks via TaskEngine",
      fileRead: "No local filesystem access in browser edition",
      fileWrite: "No local filesystem access in browser edition",
      toolExecution: "Disabled in public browser edition",
      policyModification: "Browser session communication policy via PermissionEngine",
    }),
  }),
  Object.freeze({
    id: "design",
    name: "Designer",
    role: "UI specification",
    coreRole: "worker",
    model: "Browser Core / Simulated",
    task: "Define layout and components",
    desc: "Publishes UI specifications to shared context and delivers specs along permitted routes.",
    x: 72,
    y: 230,
    w: 208,
    h: 88,
    icon: "design",
    removable: true,
    contextWriteAllowed: true,
    capabilities: Object.freeze({
      communication: "Governed by directed PermissionEngine routes",
      taskAuthority: "Worker execution only",
      fileRead: "Shared context scope (workspace)",
      fileWrite: "Shared context create/update (own entries)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "frontend",
    name: "Frontend",
    role: "Interface implementation",
    coreRole: "worker",
    model: "Browser Core / Simulated",
    task: "Implement UI from shared specs",
    desc: "Consumes shared UI and API specs. Direct messages to Designer or Backend are denied unless allowed by policy.",
    x: 396,
    y: 230,
    w: 208,
    h: 88,
    icon: "code",
    removable: true,
    contextWriteAllowed: true,
    capabilities: Object.freeze({
      communication: "Governed by directed PermissionEngine routes",
      taskAuthority: "Worker execution only",
      fileRead: "Shared context scope (workspace)",
      fileWrite: "Shared context create/update (own entries)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "backend",
    name: "Backend",
    role: "API implementation",
    coreRole: "worker",
    model: "Browser Core / Simulated",
    task: "Define API contracts",
    desc: "Publishes API contract context and executes deterministic backend tasks.",
    x: 720,
    y: 230,
    w: 208,
    h: 88,
    icon: "database",
    removable: true,
    contextWriteAllowed: true,
    capabilities: Object.freeze({
      communication: "Governed by directed PermissionEngine routes",
      taskAuthority: "Worker execution only",
      fileRead: "Shared context scope (workspace)",
      fileWrite: "Shared context create/update (own entries)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "review",
    name: "Bug reviewer",
    role: "QA · read-only context",
    coreRole: "worker",
    model: "Browser Core / Simulated",
    task: "Inspect outputs and report findings",
    desc: "Read-only shared context policy: allowed to read and reference context, explicitly denied context writes.",
    x: 396,
    y: 430,
    w: 208,
    h: 88,
    icon: "check",
    removable: true,
    contextWriteAllowed: false,
    capabilities: Object.freeze({
      communication: "Findings routes checked per target via PermissionEngine",
      taskAuthority: "Worker execution only",
      fileRead: "Read-only shared context access",
      fileWrite: "Explicitly denied by PermissionEngine",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
]);

export const EXAMPLE_DIRECTED_ROUTES: readonly string[] = Object.freeze([
  "orchestrator->design",
  "design->orchestrator",
  "orchestrator->frontend",
  "frontend->orchestrator",
  "orchestrator->backend",
  "backend->orchestrator",
  "orchestrator->review",
  "review->orchestrator",
  "design->frontend",
  "backend->frontend",
  "review->design",
  "design->review",
  "review->frontend",
  "frontend->review",
  "review->backend",
  "backend->review",
]);

const DYNAMIC_SLOTS: readonly { readonly x: number; readonly y: number }[] = Object.freeze([
  { x: 72, y: 230 },
  { x: 396, y: 230 },
  { x: 720, y: 230 },
  { x: 72, y: 430 },
  { x: 396, y: 430 },
  { x: 720, y: 430 },
  { x: 72, y: 48 },
  { x: 720, y: 48 },
]);

function routeKey(from: string, to: string): string {
  return `${from}->${to}`;
}

function agentSubject(agentId: AgentId): Subject {
  return Object.freeze({
    id: `agent:${agentId}`,
    kind: "agent",
    agentId,
  });
}

function agentIdRoot(name: string, readOnly: boolean): string {
  const maxBase = readOnly ? 18 : 24;
  const baseSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxBase)
    .replace(/-+$/, "");
  // Keep writable worker IDs outside reserved and prototype-sensitive namespaces.
  const reserved = ["operator", "constructor", "prototype", "review"].includes(baseSlug) || /-readonly(?:-|$)/.test(baseSlug);
  const rootBase = !baseSlug || (!readOnly && reserved) ? "worker" : baseSlug;
  return readOnly ? `${rootBase}-readonly` : rootBase;
}

function slugifyAgentId(name: string, existingIds: ReadonlySet<string>, readOnly: boolean): AgentId {
  const root = agentIdRoot(name, readOnly);
  if (!existingIds.has(root) && root !== "orchestrator") {
    return root;
  }
  let suffix = 2;
  while (existingIds.has(`${root}-${suffix}`)) {
    suffix += 1;
  }
  return `${root}-${suffix}`;
}

function buildCorePolicies(): readonly Policy[] {
  return Object.freeze([
    {
      id: "allow-workspace-operator",
      effect: "allow",
      subjects: ["operator:workspace"],
      actions: [
        "provider.register",
        "provider.read",
        "provider.list",
        "agent.register",
        "agent.read",
        "agent.list",
        "task.*",
        "result.read",
        "context.*",
        "event.subscribe",
        "audit.read",
        "system.read",
        "system.recover",
        "telemetry.*",
        "efficiency.*",
      ],
      resources: ["*"],
      description: "Trusted browser workspace operator permissions.",
    },
    {
      id: "allow-agents-context-read",
      effect: "allow",
      subjects: ["agent:*"],
      actions: ["context.read", "context.list", "context.reference", "task.read"],
      resources: ["context:workspace:*", "task:*"],
      description: "Workspace agents may read and reference workspace context.",
    },
    {
      id: "allow-agents-context-write",
      effect: "allow",
      subjects: ["agent:*"],
      actions: ["context.create", "context.update"],
      resources: ["context:workspace:*"],
      description: "Standard workspace agents may publish and update their own context.",
    },
    {
      id: "deny-reviewer-context-write",
      effect: "deny",
      subjects: ["agent:review", "agent:*-readonly", "agent:*-readonly-*"],
      actions: [
        "context.create",
        "context.update",
        "context.update-any",
        "context.invalidate",
        "context.invalidate-any",
      ],
      resources: ["context:*"],
      description: "Read-only agents cannot publish, modify, or invalidate shared context.",
    },
  ]);
}

function buildCommPermissionEngine(
  routes: ReadonlySet<string>,
  clock: Clock,
): PermissionEngine {
  const policies: Policy[] = [];
  let idx = 0;
  for (const key of routes) {
    const parts = key.split("->");
    if (parts.length !== 2) continue;
    const from = parts[0]!;
    const to = parts[1]!;
    idx += 1;
    policies.push({
      id: `route-${idx}-${from}-to-${to}`,
      effect: "allow",
      subjects: [`agent:${from}`],
      actions: ["agent.message"],
      resources: [`agent:${to}`],
      description: `Allow directed message from ${from} to ${to}.`,
    });
  }
  return new PermissionEngine({ policies, clock });
}

function mapTaskStatusToAgentStatus(status: string): string {
  switch (status) {
    case "running":
      return "Working";
    case "queued":
    case "pending":
      return "Waiting";
    case "succeeded":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Blocked";
    default:
      return "Ready";
  }
}

/**
 * Browser-native UAO workspace backed by the authentic TaskEngine, PermissionEngine,
 * SharedContextStore, TelemetryLog, EfficiencyEngine, and PermissionAuditLog.
 */
export class BrowserWorkspaceEngine {
  #clock: Clock;
  #providerDelayMs: number;
  #onTransit?: (transit: WorkspaceTransitEvent) => void;
  #listeners = new Set<(snapshot: BrowserWorkspaceSnapshot) => void>();

  #preset: WorkspacePresetMode = "example";
  #engine!: TaskEngine;
  #provider!: BrowserSimulatedProvider;
  #commPermissions!: PermissionEngine;
  #activeAgents = new Map<AgentId, WorkspaceAgentDescriptor>();
  #registeredAgentIds = new Set<AgentId>();
  #directedRoutes = new Set<string>();
  #policyRevision = 1;

  #events: WorkspaceEvent[] = [];
  #eventSequence = 0;
  #transitSequence = 0;
  #decisionsByTask = new Map<TaskId, EfficiencyDecision>();
  #startingTaskIds = new Set<TaskId>();
  #agentStats = new Map<string, { sent: number; received: number; pending: number; findings: string[] }>();
  #counts = { delivered: 0, denied: 0, reused: 0 };
  #exampleRunning = false;
  #sessionVersion = 0;
  #unsubTaskEvents: (() => void) | null = null;
  #unsubContextEvents: (() => void) | null = null;

  constructor(options: BrowserWorkspaceOptions = {}) {
    this.#clock = options.clock ?? systemClock;
    this.#providerDelayMs = options.providerDelayMs ?? 380;
    if (options.onTransit) {
      this.#onTransit = options.onTransit;
    }
    this.#initialize(options.preset ?? "example");
  }

  #initialize(preset: WorkspacePresetMode, preserveRoutes?: readonly string[]): void {
    this.#sessionVersion += 1;
    this.#exampleRunning = false;
    this.#unsubTaskEvents?.();
    this.#unsubContextEvents?.();
    this.#unsubTaskEvents = null;
    this.#unsubContextEvents = null;

    this.#preset = preset;
    this.#events = [];
    this.#eventSequence = 0;
    this.#decisionsByTask.clear();
    this.#startingTaskIds.clear();
    this.#activeAgents.clear();
    this.#registeredAgentIds.clear();
    this.#directedRoutes.clear();
    this.#agentStats.clear();
    this.#counts = { delivered: 0, denied: 0, reused: 0 };
    this.#policyRevision = 1;

    const permissions = new PermissionEngine({
      policies: buildCorePolicies(),
      clock: this.#clock,
    });
    this.#provider = new BrowserSimulatedProvider({
      id: PROVIDER_ID,
      delayMs: this.#providerDelayMs,
      clock: this.#clock,
    });
    this.#engine = new TaskEngine({
      permissions,
      clock: this.#clock,
      executionTimeoutMs: 30_000,
    });
    this.#engine.registerProvider(OPERATOR_SUBJECT, this.#provider, {
      provenance: "simulated",
    });

    const seedAgents =
      preset === "example" ? EXAMPLE_AGENTS : [EXAMPLE_AGENTS[0]!];
    for (const descriptor of seedAgents) {
      this.#registerDescriptor(descriptor);
    }

    if (preserveRoutes && preserveRoutes.length > 0) {
      this.#applyRoutesInternal(preserveRoutes);
    } else if (preset === "example") {
      this.#applyRoutesInternal(EXAMPLE_DIRECTED_ROUTES);
    } else {
      this.#applyRoutesInternal([]);
    }

    this.#unsubTaskEvents = this.#engine.subscribe(OPERATOR_SUBJECT, (ev) => {
      this.#handleTaskEvent(ev);
    });
    this.#unsubContextEvents = this.#engine.subscribeContext(OPERATOR_SUBJECT, (ev) => {
      this.#handleContextEvent(ev);
    });
  }

  #registerDescriptor(descriptor: WorkspaceAgentDescriptor): void {
    const coreAgent: Agent = {
      id: descriptor.id,
      name: descriptor.name,
      providerId: PROVIDER_ID,
      role: descriptor.coreRole,
      tier: "free",
      enabled: true,
      metadata: {
        specialty: descriptor.role,
        description: descriptor.desc,
      },
    };
    this.#engine.registerAgent(OPERATOR_SUBJECT, coreAgent);
    this.#activeAgents.set(descriptor.id, descriptor);
    this.#registeredAgentIds.add(descriptor.id);
    this.#agentStats.set(descriptor.id, {
      sent: 0,
      received: 0,
      pending: 0,
      findings: [],
    });
  }

  #applyRoutesInternal(routes: readonly string[]): void {
    this.#directedRoutes.clear();
    for (const key of routes) {
      const parts = key.split("->");
      if (parts.length !== 2) continue;
      const from = parts[0]!;
      const to = parts[1]!;
      if (from === to) continue;
      if (!this.#activeAgents.has(from) || !this.#activeAgents.has(to)) continue;
      this.#directedRoutes.add(routeKey(from, to));
    }
    // Always enforce mandatory bidirectional orchestrator links with active workers.
    for (const agent of this.#activeAgents.values()) {
      if (agent.id !== "orchestrator") {
        this.#directedRoutes.add(routeKey("orchestrator", agent.id));
        this.#directedRoutes.add(routeKey(agent.id, "orchestrator"));
      }
    }
    this.#commPermissions = buildCommPermissionEngine(this.#directedRoutes, this.#clock);
  }

  #pushEvent(input: Omit<WorkspaceEvent, "id" | "sequence" | "timestamp">): WorkspaceEvent {
    this.#eventSequence += 1;
    const ev: WorkspaceEvent = Object.freeze({
      id: `evt-${this.#eventSequence}`,
      sequence: this.#eventSequence,
      timestamp: this.#clock(),
      ...input,
    });
    this.#events.push(ev);
    if (this.#events.length > MAX_EVENTS) {
      this.#events.splice(0, this.#events.length - MAX_EVENTS);
    }
    return ev;
  }

  #emitTransit(
    from: AgentId,
    to: AgentId,
    category: "delivered" | "reuse" | "finding",
    text: string,
    taskId?: TaskId,
  ): void {
    if (!this.#activeAgents.has(from) || !this.#activeAgents.has(to)) return;
    const fromStats = this.#agentStats.get(from);
    const toStats = this.#agentStats.get(to);
    if (fromStats) fromStats.sent += 1;
    if (toStats) toStats.received += 1;
    this.#counts.delivered += 1;
    if (category === "reuse") {
      this.#counts.reused += 1;
    }
    if (this.#onTransit) {
      this.#transitSequence += 1;
      try {
        this.#onTransit({
          id: `tr-${this.#transitSequence}`,
          from,
          to,
          category,
          text,
          ...(taskId !== undefined ? { taskId } : {}),
        });
      } catch {
        // Isolate transit observer errors so lifecycle events and snapshots still update.
      }
    }
  }

  #handleTaskEvent(ev: TaskLifecycleEvent): void {
    const task = ev.taskId ? this.#engine.getTask(OPERATOR_SUBJECT, ev.taskId) : undefined;
    const agentId = ev.agentId ?? task?.assignedAgentId ?? null;
    const shortDesc = task ? task.description.slice(0, 72) : (ev.taskId ?? "task");

    if (ev.type === "task.started" && agentId && agentId !== "orchestrator") {
      const decision = this.evaluateCommunication("orchestrator", agentId);
      if (decision.allowed) {
        this.#emitTransit("orchestrator", agentId, "delivered", `Dispatch: ${shortDesc}`, ev.taskId);
      }
    } else if (
      (ev.type === "task.succeeded" || ev.type === "task.failed") &&
      agentId &&
      agentId !== "orchestrator"
    ) {
      const decision = this.evaluateCommunication(agentId, "orchestrator");
      if (decision.allowed) {
        this.#emitTransit(
          agentId,
          "orchestrator",
          "delivered",
          `${ev.type === "task.succeeded" ? "Completed" : "Failed"}: ${shortDesc}`,
          ev.taskId,
        );
      }
    }

    const category: WorkspaceEvent["category"] =
      ev.type === "task.failed"
        ? "denied"
        : ev.type === "task.succeeded"
          ? "delivered"
          : "lifecycle";

    this.#pushEvent({
      type: ev.type,
      category,
      from: ev.type === "task.started" ? "orchestrator" : agentId,
      to:
        ev.type === "task.started"
          ? agentId
          : ev.type === "task.succeeded" || ev.type === "task.failed"
            ? "orchestrator"
            : null,
      ...(ev.taskId !== undefined ? { taskId: ev.taskId } : {}),
      text: `${ev.type}: ${shortDesc}`,
      detail: `status=${ev.payload.status}${ev.payload.reason ? ` · reason=${ev.payload.reason}` : ""}`,
    });
    if (ev.type === "task.started") {
      this.#notify();
    }
  }

  #handleContextEvent(ev: ContextLifecycleEvent): void {
    const actorAgent = ev.payload.actorSubjectId.startsWith("agent:")
      ? ev.payload.actorSubjectId.slice("agent:".length)
      : "orchestrator";
    const category: WorkspaceEvent["category"] =
      ev.type === "context.referenced" ? "reuse" : "lifecycle";

    this.#pushEvent({
      type: ev.type,
      category,
      from: this.#activeAgents.has(actorAgent) ? actorAgent : null,
      to: actorAgent !== "orchestrator" ? "orchestrator" : null,
      text: `${ev.type}: ${ev.payload.scopeId}/${ev.payload.contextId} v${ev.payload.version}`,
      detail: `kind=${ev.payload.kind} · status=${ev.payload.status}`,
    });

    if (ev.type === "context.created" || ev.type === "context.updated") {
      if (actorAgent !== "orchestrator" && this.evaluateCommunication(actorAgent, "orchestrator").allowed) {
        this.#emitTransit(
          actorAgent,
          "orchestrator",
          "delivered",
          `Context ${ev.payload.contextId} v${ev.payload.version}`,
        );
      }
    }
  }

  #notify(existingSnap?: BrowserWorkspaceSnapshot): void {
    if (!this.#listeners.size) return;
    const snap = existingSnap ?? this.getSnapshot();
    for (const listener of this.#listeners) {
      try {
        listener(snap);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  subscribe(listener: (snapshot: BrowserWorkspaceSnapshot) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getEngine(): TaskEngine {
    return this.#engine;
  }

  getOperatorSubject(): Subject {
    return OPERATOR_SUBJECT;
  }

  reset(preset: WorkspacePresetMode = this.#preset, options?: { readonly preserveRoutes?: boolean }): BrowserWorkspaceSnapshot {
    const existingRoutes = options?.preserveRoutes ? Array.from(this.#directedRoutes) : undefined;
    // Cancel active task if any before resetting.
    const state = this.#engine.getExecutionState(OPERATOR_SUBJECT);
    if (state.taskId) {
      try {
        this.#engine.cancelTask(OPERATOR_SUBJECT, state.taskId);
      } catch {
        // Ignore if already terminal.
      }
    }
    this.#initialize(preset, existingRoutes);
    const snap = this.getSnapshot();
    this.#notify(snap);
    return snap;
  }

  setDirectedRoutes(routes: readonly string[]): number {
    this.#applyRoutesInternal(routes);
    this.#policyRevision += 1;
    this.#pushEvent({
      type: "policy.updated",
      category: "policy",
      from: null,
      to: null,
      text: `Communication policy v${this.#policyRevision} applied (${this.#directedRoutes.size} directed routes).`,
      detail: "Evaluated by PermissionEngine (deny-by-default).",
    });
    this.#notify();
    return this.#policyRevision;
  }

  evaluateCommunication(from: AgentId, to: AgentId): PermissionDecision {
    return this.#commPermissions.authorize({
      subject: agentSubject(from),
      action: "agent.message",
      resource: { type: "agent", id: to },
    });
  }

  sendAgentMessage(input: {
    readonly from: AgentId;
    readonly to: AgentId;
    readonly text: string;
    readonly category?: "delivered" | "reuse" | "finding";
  }): WorkspaceActionResult<{ readonly decision: PermissionDecision }> {
    const text = input.text.trim();
    if (!text) {
      return { ok: false, reason: "Message text cannot be empty." };
    }
    if (!this.#activeAgents.has(input.from) || !this.#activeAgents.has(input.to)) {
      return { ok: false, reason: "Both sender and receiver must be active agents." };
    }
    if (input.from === input.to) {
      return { ok: false, reason: "An agent cannot send a direct message to itself." };
    }

    const decision = this.evaluateCommunication(input.from, input.to);
    if (!decision.allowed) {
      this.#counts.denied += 1;
      this.#pushEvent({
        type: "communication.denied",
        category: "denied",
        from: input.from,
        to: input.to,
        text: `Denied: ${text}`,
        detail: `${decision.reasonCode} — ${decision.reason}`,
        allowed: false,
        reasonCode: decision.reasonCode,
      });
      this.#notify();
      return {
        ok: false,
        denied: true,
        reason: `Route ${input.from} → ${input.to} denied by PermissionEngine (${decision.reasonCode}).`,
        reasonCode: decision.reasonCode,
      };
    }

    const cat = input.category ?? "delivered";
    this.#emitTransit(input.from, input.to, cat, text);
    this.#pushEvent({
      type: "communication.delivered",
      category: cat,
      from: input.from,
      to: input.to,
      text,
      detail: `${decision.reasonCode}${decision.policyId ? ` (${decision.policyId})` : ""}`,
      allowed: true,
      reasonCode: decision.reasonCode,
    });
    this.#notify();
    return { ok: true, decision };
  }

  addAgent(input: AddAgentInput, restoredId?: AgentId): WorkspaceActionResult<{ readonly agent: WorkspaceAgentDescriptor }> {
    const name = input.name.trim();
    const specialty = input.specialty.trim();
    const description = input.description?.trim();
    if (
      containsKnownSecret(name) ||
      containsKnownSecret(specialty) ||
      (description !== undefined && containsKnownSecret(description))
    ) {
      return { ok: false, reason: "Remove credentials from the agent name, role, or description." };
    }
    if (!name || name.length > 40) {
      return { ok: false, reason: "Agent name must be 1 to 40 characters." };
    }
    if (!specialty || specialty.length > 48) {
      return { ok: false, reason: "Agent role/specialty must be 1 to 48 characters." };
    }
    if (this.#activeAgents.size >= 8) {
      return { ok: false, reason: "Workspace supports up to 8 active agents for readable graph layout." };
    }

    const readOnly = input.contextWriteAllowed === false;
    const rawId = restoredId ?? slugifyAgentId(name, this.#registeredAgentIds, readOnly);
    if (restoredId !== undefined) {
      // Removed siblings can leave gaps in the generated suffixes.
      const root = agentIdRoot(name, readOnly);
      const suffix = rawId.slice(root.length);
      if (this.#registeredAgentIds.has(rawId) || !rawId.startsWith(root) ||
          (suffix && !/^-(?:[2-9]|[1-9]\d{1,8})$/.test(suffix))) {
        return { ok: false, reason: "Invalid restored worker identity." };
      }
    }

    const occupied = new Set(
      Array.from(this.#activeAgents.values()).map((a) => `${a.x},${a.y}`),
    );
    const slot =
      DYNAMIC_SLOTS.find((s) => !occupied.has(`${s.x},${s.y}`)) ?? {
        x: 72 + ((this.#activeAgents.size * 140) % 640),
        y: 340,
      };

    const descriptor: WorkspaceAgentDescriptor = Object.freeze({
      id: rawId,
      name,
      role: readOnly ? `${specialty} · read-only context` : specialty,
      coreRole: "worker",
      model: "Browser Core / Simulated",
      task: "Ready for assigned tasks",
      desc:
        input.description?.trim() ||
        (readOnly
          ? "Custom worker agent with read-only shared context access enforced by PermissionEngine."
          : "Custom worker agent registered in TaskEngine with orchestrator control channels."),
      x: slot.x,
      y: slot.y,
      w: 208,
      h: 88,
      icon: input.icon ?? "code",
      removable: true,
      contextWriteAllowed: !readOnly,
      capabilities: Object.freeze({
        communication: "Mandatory orchestrator link; peer routes deny-by-default",
        taskAuthority: "Worker execution only",
        fileRead: "Shared context scope (workspace)",
        fileWrite: readOnly ? "Explicitly denied by PermissionEngine" : "Shared context create/update (own entries)",
        toolExecution: "Denied by default",
        policyModification: "Denied",
      }),
    });

    try {
      this.#registerDescriptor(descriptor);
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to register agent.",
      };
    }

    this.#directedRoutes.add(routeKey("orchestrator", descriptor.id));
    this.#directedRoutes.add(routeKey(descriptor.id, "orchestrator"));
    this.#commPermissions = buildCommPermissionEngine(this.#directedRoutes, this.#clock);
    this.#policyRevision += 1;

    this.#pushEvent({
      type: "agent.registered",
      category: "lifecycle",
      from: "orchestrator",
      to: descriptor.id,
      text: `Agent registered: ${descriptor.name} (${descriptor.role})`,
      detail: `id=${descriptor.id} · provider=${PROVIDER_ID}`,
    });
    this.#notify();
    return { ok: true, agent: descriptor };
  }

  removeAgent(agentId: AgentId): WorkspaceActionResult<{ readonly cancelledTaskIds: readonly TaskId[] }> {
    const existing = this.#activeAgents.get(agentId);
    if (!existing) {
      return { ok: false, reason: `Agent "${agentId}" is not active in the workspace.` };
    }
    if (!existing.removable || agentId === "orchestrator") {
      return { ok: false, denied: true, reason: "Orchestrator cannot be removed from the workspace." };
    }

    const tasks = this.#engine.taskRegistry.list(OPERATOR_SUBJECT);
    const hasRunning = tasks.some((t) => t.assignedAgentId === agentId && t.status === "running");
    if (hasRunning) {
      return {
        ok: false,
        reason: `Cannot remove "${existing.name}" while it has a running task. Cancel the task first.`,
      };
    }

    const cancelledTaskIds: TaskId[] = [];
    for (const task of tasks) {
      if (task.assignedAgentId === agentId && (task.status === "pending" || task.status === "queued")) {
        this.#engine.cancelTask(OPERATOR_SUBJECT, task.id);
        cancelledTaskIds.push(task.id);
      }
    }

    this.#activeAgents.delete(agentId);
    for (const key of Array.from(this.#directedRoutes)) {
      const [from, to] = key.split("->");
      if (from === agentId || to === agentId) {
        this.#directedRoutes.delete(key);
      }
    }
    this.#commPermissions = buildCommPermissionEngine(this.#directedRoutes, this.#clock);
    this.#policyRevision += 1;

    this.#pushEvent({
      type: "agent.removed",
      category: "lifecycle",
      from: "orchestrator",
      to: null,
      text: `Agent removed from workspace: ${existing.name}`,
      detail:
        cancelledTaskIds.length > 0
          ? `Cancelled ${cancelledTaskIds.length} queued task(s); historical records preserved.`
          : "Historical task records and telemetry preserved.",
    });
    this.#notify();
    return { ok: true, cancelledTaskIds };
  }

  async createTask(
    input: CreateWorkspaceTaskInput,
  ): Promise<
    WorkspaceActionResult<{
      readonly task: Task;
      readonly decision: EfficiencyDecision | null;
      readonly result?: TaskResult;
    }>
  > {
    const description = input.description.trim();
    if (!description) {
      return { ok: false, reason: "Task description cannot be empty." };
    }
    if (description.length > 500) {
      return { ok: false, reason: "Task description must be 500 characters or fewer." };
    }
    const agent = this.#activeAgents.get(input.agentId);
    if (!agent) {
      return { ok: false, reason: `Select an active agent (unknown "${input.agentId}").` };
    }

    const priority: TaskPriority = input.priority ?? "normal";
    const workEffect: WorkEffect = input.workEffect ?? "pure_query";
    const contextRefs = input.contextRefs ?? [];

    if (!WORK_EFFECTS.has(workEffect)) {
      return { ok: false, reason: "Invalid work effect." };
    }
    if (!this.#engine.canClassifyTaskEffect(OPERATOR_SUBJECT)) {
      return {
        ok: false,
        reason: `Efficiency record limit reached (${MAX_EFFICIENCY_RECORDS}). Reset the workspace to create more tasks.`,
      };
    }

    const contextLabels: string[] = [];
    const seenContextRefs = new Set<string>();
    for (const ref of contextRefs) {
      const rec = this.#engine.contextStore.getVersion(
        OPERATOR_SUBJECT,
        ref.scopeId,
        ref.contextId,
        ref.version,
      );
      if (!rec) {
        return {
          ok: false,
          reason: `Context reference ${ref.scopeId}/${ref.contextId} v${ref.version} not found.`,
        };
      }
      if (rec.status === "invalidated") {
        return {
          ok: false,
          reason: `Context ${ref.scopeId}/${ref.contextId} is invalidated and cannot be referenced.`,
        };
      }
      const refKey = `${ref.scopeId}:${ref.contextId}:v${ref.version}`;
      if (!seenContextRefs.has(refKey)) {
        seenContextRefs.add(refKey);
        contextLabels.push(`${rec.title} (${rec.id} v${rec.version})`);
      }
    }
    if (seenContextRefs.size > MAX_TASK_CONTEXT_REFERENCES) {
      return {
        ok: false,
        reason: `A task can reference at most ${MAX_TASK_CONTEXT_REFERENCES} context versions.`,
      };
    }

    const normalizedTask = description.toLowerCase().replace(/\s+/g, " ");
    const metadata: Record<string, unknown> = {
      equivalence: {
        taskType: workEffect === "pure_query" ? "workspace-analysis" : "workspace-mutation",
        scopeId: DEFAULT_SCOPE,
        parameters: {
          agentId: input.agentId,
          normalizedTask,
        },
      },
      ...(contextLabels.length > 0 ? { contextSummary: contextLabels.join(", ") } : {}),
    };

    try {
      const created = this.#engine.createTask(OPERATOR_SUBJECT, {
        description,
        priority,
        metadata,
      });

      for (const ref of contextRefs) {
        this.#engine.referenceTaskContext(OPERATOR_SUBJECT, created.id, {
          scopeId: ref.scopeId,
          contextId: ref.contextId,
          version: ref.version,
        });
      }

      this.#engine.classifyTaskEffect(OPERATOR_SUBJECT, created.id, workEffect);
      const queued = this.#engine.queueTask(OPERATOR_SUBJECT, created.id, input.agentId);
      const decision = this.#engine.evaluateEfficiency(OPERATOR_SUBJECT, queued.id) ?? null;
      if (decision) {
        this.#decisionsByTask.set(queued.id, decision);
      }

      if (decision && (decision.kind === "reusable_result" || decision.kind === "potential_duplicate")) {
        this.#pushEvent({
          type: "efficiency.recommendation",
          category: "reuse",
          from: "orchestrator",
          to: input.agentId,
          taskId: queued.id,
          text:
            decision.kind === "reusable_result"
              ? `Advisory reuse recommended for "${description.slice(0, 52)}" (matches ${decision.candidateTaskId})`
              : `Potential duplicate detected for "${description.slice(0, 52)}" (${decision.reason})`,
          detail: "Advisory only (applied=false, savings=unknown). Cancel before run or execute anyway.",
        });
      }

      this.#notify();

      if (input.autoStart) {
        const started = await this.startTask(queued.id);
        if (!started.ok) {
          return started;
        }
        return {
          ok: true,
          task: this.#engine.getTask(OPERATOR_SUBJECT, queued.id) ?? queued,
          decision,
          result: started.result,
        };
      }

      return { ok: true, task: queued, decision };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create task.";
      return { ok: false, reason: message };
    }
  }

  async startTask(
    taskId: TaskId,
  ): Promise<WorkspaceActionResult<{ readonly result: TaskResult }>> {
    if (this.#startingTaskIds.has(taskId)) {
      return { ok: false, reason: "Task start is already in progress." };
    }
    const task = this.#engine.getTask(OPERATOR_SUBJECT, taskId);
    if (!task) {
      return { ok: false, reason: `Task "${taskId}" not found.` };
    }
    if (task.status !== "queued") {
      return {
        ok: false,
        reason: `Task "${taskId}" cannot be started from status "${task.status}".`,
      };
    }
    const execState = this.#engine.getExecutionState(OPERATOR_SUBJECT);
    if (execState.busy) {
      return {
        ok: false,
        reason: `Engine is busy executing ${execState.taskId ?? "another task"}. Wait or cancel it first.`,
      };
    }

    this.#startingTaskIds.add(taskId);
    const runVersion = this.#sessionVersion;
    try {
      const result = await this.#engine.startTask(OPERATOR_SUBJECT, taskId);
      if (runVersion !== this.#sessionVersion) {
        return { ok: false, reason: "Workspace was reset during execution." };
      }
      this.#reevaluateQueuedTasks();
      this.#notify();
      return { ok: true, result };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start task.";
      this.#notify();
      return { ok: false, reason: message };
    } finally {
      this.#startingTaskIds.delete(taskId);
    }
  }

  cancelTask(taskId: TaskId): WorkspaceActionResult<{ readonly task: Task }> {
    try {
      const task = this.#engine.cancelTask(OPERATOR_SUBJECT, taskId);
      this.#reevaluateQueuedTasks();
      this.#notify();
      return { ok: true, task };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to cancel task.",
      };
    }
  }

  evaluateTaskEfficiency(
    taskId: TaskId,
  ): WorkspaceActionResult<{ readonly decision: EfficiencyDecision | null }> {
    try {
      const decision = this.#engine.evaluateEfficiency(OPERATOR_SUBJECT, taskId) ?? null;
      if (decision) {
        this.#decisionsByTask.set(taskId, decision);
      }
      this.#notify();
      return { ok: true, decision };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to evaluate efficiency.",
      };
    }
  }

  #reevaluateQueuedTasks(): void {
    const tasks = this.#engine.taskRegistry.list(OPERATOR_SUBJECT);
    for (const task of tasks) {
      if (task.status === "queued" || task.status === "pending") {
        try {
          const decision = this.#engine.evaluateEfficiency(OPERATOR_SUBJECT, task.id);
          if (decision) {
            this.#decisionsByTask.set(task.id, decision);
          }
        } catch {
          // Ignore tasks that cannot be evaluated.
        }
      }
    }
  }

  #contextActor(id: AgentId | undefined): Subject | undefined {
    if (id === undefined) return OPERATOR_SUBJECT;
    return this.#activeAgents.has(id) ? agentSubject(id) : undefined;
  }

  publishContext(
    input: PublishWorkspaceContextInput,
  ): WorkspaceActionResult<{ readonly record: ContextRecord }> {
    const scopeId = input.scopeId ?? DEFAULT_SCOPE;
    const title = input.title.trim();
    const text = input.text.trim();
    if (!title) {
      return { ok: false, reason: "Context title cannot be empty." };
    }
    if (!text) {
      return { ok: false, reason: "Context content cannot be empty." };
    }

    const actor = this.#contextActor(input.actorAgentId);
    if (!actor) return { ok: false, denied: true, reason: "Context actor is not an active agent." };
    try {
      const record = this.#engine.publishContext(actor, {
        ...(input.id ? { id: input.id } : {}),
        scopeId,
        kind: input.kind ?? "technical_decision",
        title,
        content: { kind: "text", text },
        ...(input.sourceTaskId ? { sourceTaskId: input.sourceTaskId } : {}),
        ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
      });
      this.#notify();
      return { ok: true, record };
    } catch (err) {
      if (err instanceof PermissionDeniedError) {
        this.#counts.denied += 1;
        this.#pushEvent({
          type: "context.denied",
          category: "denied",
          from: input.actorAgentId ?? null,
          to: "orchestrator",
          text: `Context publish denied for ${actor.id} (${err.decision.reasonCode})`,
          detail: err.decision.reason,
          allowed: false,
          reasonCode: err.decision.reasonCode,
        });
        this.#notify();
        return {
          ok: false,
          denied: true,
          reason: `Permission denied for ${actor.id}: ${err.decision.reason} (${err.decision.reasonCode}).`,
          reasonCode: err.decision.reasonCode,
        };
      }
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to publish context.",
      };
    }
  }

  updateContext(
    input: UpdateWorkspaceContextInput,
  ): WorkspaceActionResult<{ readonly record: ContextRecord }> {
    const scopeId = input.scopeId ?? DEFAULT_SCOPE;
    const text = input.text.trim();
    if (!text) {
      return { ok: false, reason: "Updated context content cannot be empty." };
    }
    const actor = this.#contextActor(input.actorAgentId);
    if (!actor) return { ok: false, denied: true, reason: "Context actor is not an active agent." };
    try {
      const record = this.#engine.updateContext(actor, scopeId, input.contextId, {
        expectedVersion: input.expectedVersion,
        ...(input.title ? { title: input.title.trim() } : {}),
        content: { kind: "text", text },
        ...(input.sourceTaskId ? { sourceTaskId: input.sourceTaskId } : {}),
      });
      this.#notify();
      return { ok: true, record };
    } catch (err) {
      if (err instanceof PermissionDeniedError) {
        this.#counts.denied += 1;
        this.#pushEvent({
          type: "context.denied",
          category: "denied",
          from: input.actorAgentId ?? null,
          to: "orchestrator",
          text: `Context update denied for ${actor.id} (${err.decision.reasonCode})`,
          detail: err.decision.reason,
          allowed: false,
          reasonCode: err.decision.reasonCode,
        });
        this.#notify();
        return {
          ok: false,
          denied: true,
          reason: `Permission denied for ${actor.id}: ${err.decision.reason} (${err.decision.reasonCode}).`,
          reasonCode: err.decision.reasonCode,
        };
      }
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to update context.",
      };
    }
  }

  invalidateContext(
    input: InvalidateWorkspaceContextInput,
  ): WorkspaceActionResult<{ readonly record: ContextRecord }> {
    const scopeId = input.scopeId ?? DEFAULT_SCOPE;
    const actor = this.#contextActor(input.actorAgentId);
    if (!actor) return { ok: false, denied: true, reason: "Context actor is not an active agent." };
    try {
      const record = this.#engine.invalidateContext(actor, scopeId, input.contextId, {
        ...(input.expectedVersion !== undefined ? { expectedVersion: input.expectedVersion } : {}),
        ...(input.reason ? { reason: input.reason } : {}),
      });
      this.#notify();
      return { ok: true, record };
    } catch (err) {
      if (err instanceof PermissionDeniedError) {
        this.#counts.denied += 1;
        this.#pushEvent({
          type: "context.denied",
          category: "denied",
          from: input.actorAgentId ?? null,
          to: "orchestrator",
          text: `Context invalidation denied for ${actor.id} (${err.decision.reasonCode})`,
          detail: err.decision.reason,
          allowed: false,
          reasonCode: err.decision.reasonCode,
        });
        this.#notify();
        return {
          ok: false,
          denied: true,
          reason: `Permission denied for ${actor.id}: ${err.decision.reason} (${err.decision.reasonCode}).`,
          reasonCode: err.decision.reasonCode,
        };
      }
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to invalidate context.",
      };
    }
  }

  /**
   * Executes an authentic end-to-end example workflow through TaskEngine, PermissionEngine,
   * SharedContextStore, and EfficiencyEngine. Preserves custom communication routes when
   * already in the example preset so visitors can modify policies and observe different outcomes.
   */
  async runExampleWorkflow(): Promise<WorkspaceActionResult<{ readonly snapshot: BrowserWorkspaceSnapshot }>> {
    if (this.#exampleRunning) {
      return { ok: false, reason: "Example workflow is already running." };
    }

    const preserveRoutes =
      this.#preset === "example" &&
      EXAMPLE_AGENTS.every((a) => this.#activeAgents.has(a.id));
    this.reset("example", { preserveRoutes });
    const runVersion = this.#sessionVersion;
    this.#exampleRunning = true;
    this.#notify();

    try {
      // 1. Designer publishes shared UI specification (v1).
      const uiSpec = this.publishContext({
        id: "ui-spec",
        kind: "component_contract",
        title: "Settings panel layout spec",
        text: "Two-column settings layout with explicit validation error banners and keyboard focus states.",
        actorAgentId: "design",
        tags: ["ui", "settings"],
      });
      if (!uiSpec.ok || runVersion !== this.#sessionVersion) {
        return { ok: false, reason: "Example workflow interrupted during context publish." };
      }

      // 2. Backend executes Task 1 referencing ui-spec v1.
      const task1 = await this.createTask({
        description: "Define settings API contract",
        agentId: "backend",
        priority: "high",
        workEffect: "pure_query",
        contextRefs: [{ scopeId: DEFAULT_SCOPE, contextId: "ui-spec", version: uiSpec.record.version }],
        autoStart: true,
      });
      if (!task1.ok || runVersion !== this.#sessionVersion) {
        return { ok: false, reason: "Example workflow interrupted during Task 1." };
      }

      // 3. Backend publishes API contract and Designer updates ui-spec to v2 (making Task 1's v1 ref stale).
      const apiContract = this.publishContext({
        id: "api-contract",
        kind: "component_contract",
        title: "Settings API contract",
        text: "PATCH /api/settings accepts { theme, notifications } and returns field-level validation errors.",
        actorAgentId: "backend",
        sourceTaskId: task1.task.id,
        tags: ["api", "settings"],
      });
      if (!apiContract.ok || runVersion !== this.#sessionVersion) {
        return { ok: false, reason: "Example workflow interrupted during API contract publish." };
      }

      const uiSpecV2 = this.updateContext({
        contextId: "ui-spec",
        expectedVersion: uiSpec.record.version,
        title: "Settings panel layout spec (v2)",
        text: "Updated layout spec aligned with PATCH /api/settings field-level error payload.",
        actorAgentId: "design",
      });
      if (!uiSpecV2.ok || runVersion !== this.#sessionVersion) {
        return { ok: false, reason: "Example workflow interrupted during context update." };
      }

      // 4. Permission decisions:
      //    (a) Frontend -> Designer route check (denied by default; delivered if visitor enabled route!).
      this.sendAgentMessage({
        from: "frontend",
        to: "design",
        text: "Request direct layout tweak from Designer.",
      });
      //    (b) Bug reviewer attempts context write -> denied by TaskEngine PermissionEngine.
      this.publishContext({
        id: "qa-override",
        kind: "technical_decision",
        title: "Unauthorized QA spec overwrite",
        text: "Attempted write from read-only Bug reviewer subject.",
        actorAgentId: "review",
      });

      // 5. Frontend executes Task 2 reusing ui-spec v2 + api-contract v1.
      const task2 = await this.createTask({
        description: "Implement settings form validation",
        agentId: "frontend",
        priority: "normal",
        workEffect: "pure_query",
        contextRefs: [
          { scopeId: DEFAULT_SCOPE, contextId: "ui-spec", version: uiSpecV2.record.version },
          { scopeId: DEFAULT_SCOPE, contextId: "api-contract", version: apiContract.record.version },
        ],
        autoStart: true,
      });
      if (!task2.ok || runVersion !== this.#sessionVersion) {
        return { ok: false, reason: "Example workflow interrupted during Task 2." };
      }

      // Authorized handoff from Frontend to Bug reviewer (respects live policy!).
      this.sendAgentMessage({
        from: "frontend",
        to: "review",
        text: "Settings form completed; ready for QA inspection.",
        category: "finding",
      });

      // 6. Redundancy detection: queue an equivalent duplicate of Task 2 (active context) while Task 1 stays stale.
      await this.createTask({
        description: "Implement settings form validation",
        agentId: "frontend",
        priority: "normal",
        workEffect: "pure_query",
        contextRefs: [
          { scopeId: DEFAULT_SCOPE, contextId: "ui-spec", version: uiSpecV2.record.version },
          { scopeId: DEFAULT_SCOPE, contextId: "api-contract", version: apiContract.record.version },
        ],
        autoStart: false,
      });

      return { ok: true, snapshot: this.getSnapshot() };
    } finally {
      if (runVersion === this.#sessionVersion) {
        this.#exampleRunning = false;
        this.#notify();
      }
    }
  }

  getSnapshot(): BrowserWorkspaceSnapshot {
    const executionState = this.#engine.getExecutionState(OPERATOR_SUBJECT);
    const coreTasks = this.#engine.taskRegistry.list(OPERATOR_SUBJECT);
    const agents = Array.from(this.#activeAgents.values());

    // Derive authentic agent status from TaskEngine tasks.
    const agentStatuses: Record<string, string> = {};
    for (const ag of agents) {
      agentStatuses[ag.id] = "Ready";
    }

    const taskViews: WorkspaceTaskView[] = [];
    const taskIds: TaskId[] = [];
    for (const task of coreTasks) {
      taskIds.push(task.id);
      const result = this.#engine.getResult(OPERATOR_SUBJECT, task.id) ?? null;
      const telemetry = this.#engine.getTaskTelemetry(OPERATOR_SUBJECT, task.id);
      const contextRefs = this.#engine.getTaskContextReferences(OPERATOR_SUBJECT, task.id);
      const recorded = this.#decisionsByTask.get(task.id) ?? null;
      // Use the same caller and validity checks as the aggregate, without recording a new decision.
      const expired = (recorded?.kind === "reusable_result" || recorded?.kind === "potential_duplicate") &&
        this.#engine.getEfficiencySummary(OPERATOR_SUBJECT, [task.id]).redundancyDetected === 0;
      taskViews.push(
        Object.freeze({
          task,
          result,
          telemetry,
          efficiencyDecision: expired ? null : recorded,
          expiredRecommendation: expired ? recorded : null,
          contextRefs,
        }),
      );

      if (task.assignedAgentId && agentStatuses[task.assignedAgentId] !== undefined) {
        const nextStatus = mapTaskStatusToAgentStatus(task.status);
        if (nextStatus === "Working") {
          agentStatuses[task.assignedAgentId] = "Working";
          agentStatuses["orchestrator"] = "Working";
        } else if (agentStatuses[task.assignedAgentId] !== "Working") {
          agentStatuses[task.assignedAgentId] = nextStatus;
        }
      }
    }
    if (!executionState.busy && taskViews.some((t) => t.task.status === "succeeded")) {
      if (agentStatuses["orchestrator"] === "Ready") {
        agentStatuses["orchestrator"] = "Completed";
      }
    }

    const currentContexts = this.#engine.contextStore.list(
      OPERATOR_SUBJECT,
      DEFAULT_SCOPE,
    );
    const contexts: WorkspaceContextView[] = currentContexts.map((current) =>
      Object.freeze({
        current,
        history:
          this.#engine.contextStore.getHistory(
            OPERATOR_SUBJECT,
            current.scopeId,
            current.id,
          ) ?? Object.freeze([]),
      }),
    );

    const scopeTelemetry = this.#engine.getScopeTelemetry(OPERATOR_SUBJECT, DEFAULT_SCOPE);
    const efficiencySummary = this.#engine.getEfficiencySummary(OPERATOR_SUBJECT, taskIds);
    const executionMetrics = this.#engine.getExecutionMetrics(OPERATOR_SUBJECT, taskIds);
    const auditSnapshot = this.#engine.auditLog.snapshot(OPERATOR_SUBJECT);

    const statsObj: Record<
      string,
      { readonly sent: number; readonly received: number; readonly pending: number; readonly findings: readonly string[] }
    > = {};
    for (const [id, st] of this.#agentStats.entries()) {
      statsObj[id] = Object.freeze({
        sent: st.sent,
        received: st.received,
        pending: st.pending,
        findings: Object.freeze([...st.findings]),
      });
    }

    return Object.freeze({
      mode: "browser_core",
      preset: this.#preset,
      workspaceLabel:
        this.#preset === "example" ? "browser / example-team" : "browser / custom-workspace",
      simulated: true,
      policyRevision: this.#policyRevision,
      directedRoutes: Object.freeze(Array.from(this.#directedRoutes)),
      agents: Object.freeze(agents),
      agentStatuses: Object.freeze(agentStatuses),
      agentStats: Object.freeze(statsObj),
      executionState,
      tasks: Object.freeze(taskViews),
      contexts: Object.freeze(contexts),
      scopeTelemetry,
      efficiencySummary,
      executionMetrics,
      auditSnapshot,
      events: Object.freeze([...this.#events]),
      exampleRunning: this.#exampleRunning,
      counts: Object.freeze({ ...this.#counts }),
    });
  }
}
