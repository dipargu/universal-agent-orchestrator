/**
 * Frontend domain contracts for the Universal Agent Orchestrator dashboard.
 *
 * Aligns conceptually with `src/contracts/` (Agent, Task, Event, Policy, TokenUsage)
 * without importing Node-only core modules or modifying core contracts.
 */

export type AgentId = string;
export type ConnectionId = string;
export type MessageId = string;
export type TaskId = string;
export type RunId = string;
export type EventId = string;
export type IsoTimestamp = string;

export type ExecutionMode =
  | "local_simulation"
  | "connected"
  | "disconnected"
  | "read_only";

export type AgentStatus =
  | "Waiting"
  | "Ready"
  | "Working"
  | "Reporting"
  | "Pausing"
  | "Paused"
  | "Stopping"
  | "Stopped"
  | "Completed"
  | "Failed"
  | "Blocked";

export type PlaybackSpeed = 0.5 | 1 | 2 | 4;

export type AgentIconKind = "hub" | "design" | "code" | "database" | "check";

export type RunStatus = "Ready" | "Running" | "Paused" | "Complete";

export type MessageStatus =
  | "sent"
  | "in_transit"
  | "delivered"
  | "denied"
  | "failed";

export type ChannelKind = "orchestrator" | "peer";

export type EventCategory =
  | "delivered"
  | "denied"
  | "failed"
  | "reuse"
  | "finding"
  | "policy"
  | "lifecycle"
  | "state";

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface AgentCapabilities {
  readonly communication: string;
  readonly taskAuthority: string;
  readonly fileRead: string;
  readonly fileWrite: string;
  readonly toolExecution: string;
  readonly policyModification: string;
}

export interface AgentNode {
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
  readonly icon: AgentIconKind;
  readonly capabilities: AgentCapabilities;
}

export interface DirectedPermission {
  readonly from: AgentId;
  readonly to: AgentId;
  readonly allowed: boolean;
  readonly required: boolean;
}

export interface Connection {
  readonly id: ConnectionId;
  readonly agentA: AgentId;
  readonly agentB: AgentId;
  readonly aToB: boolean;
  readonly bToA: boolean;
  readonly bidirectional: boolean;
  readonly peer: boolean;
  readonly channelKind: ChannelKind;
  readonly required: boolean;
  readonly label?: string;
}

export interface Message {
  readonly id: MessageId;
  readonly sequence: number;
  readonly waveIndex: number;
  readonly from: AgentId;
  readonly to: AgentId;
  readonly connectionId: ConnectionId | null;
  readonly text: string;
  readonly status: MessageStatus;
  readonly kind?: "standard" | "continuity" | "lifecycle";
  readonly reuse: boolean;
  readonly findingId: string | null;
  readonly summaryId?: string | null;
  readonly policyRevision: number;
  readonly timestamp: IsoTimestamp;
  readonly durationMs: number;
  readonly customDuration?: boolean;
  readonly reason?: string;
}

export interface ContinuitySummary {
  readonly summaryId: string;
  readonly agentId: AgentId;
  readonly taskId: TaskId;
  readonly taskStatus: string;
  readonly lastKnownProgress: string;
  readonly completedWork: readonly string[];
  readonly pendingWork: readonly string[];
  readonly artifactRefs: readonly string[];
  readonly reason: string;
  readonly validationStatus: string;
  readonly contextVersionId: string;
  readonly timestamp: IsoTimestamp;
  readonly recipients: readonly AgentId[];
  readonly partial: boolean;
  readonly limitation?: string;
}

export interface AgentLifecycleState {
  readonly status: AgentStatus;
  readonly taskId: TaskId;
  readonly lastKnownProgress: string;
  readonly completedWork: readonly string[];
  readonly pendingWork: readonly string[];
  readonly artifactRefs: readonly string[];
  readonly validationStatus: string;
  readonly contextVersionId: string;
  readonly deferredCount: number;
  readonly blockedBy: AgentId | null;
  readonly lastSummary: ContinuitySummary | null;
}

export interface LifecycleActionResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly summaryId?: string;
}

export interface TaskSummary {
  readonly id: TaskId;
  readonly agentId: AgentId;
  readonly title: string;
  readonly completed: boolean;
}

export interface RunEvent {
  readonly id: EventId;
  readonly sequence: number;
  readonly timestamp: IsoTimestamp;
  readonly from: AgentId | null;
  readonly to: AgentId | null;
  readonly connectionId: ConnectionId | null;
  readonly category: EventCategory;
  readonly type: string;
  readonly text: string;
  readonly outcome: string;
  readonly findingId: string | null;
  readonly summaryId?: string | null;
  readonly recipients?: readonly AgentId[];
  readonly reuse: boolean;
  readonly policyRevision: number;
  readonly messageId: MessageId | null;
}

export interface PolicyChangeRecord {
  readonly from: AgentId;
  readonly to: AgentId;
  readonly previousAllowed: boolean;
  readonly nextAllowed: boolean;
}

export interface PolicyRevision {
  readonly revision: number;
  readonly timestamp: IsoTimestamp;
  readonly simulated: boolean;
  readonly summary: string;
  readonly changes: readonly PolicyChangeRecord[];
}

export interface UsageMetrics {
  readonly simulated: boolean;
  readonly delivered: number;
  readonly inTransit: number;
  readonly pendingMessages: number;
  readonly denied: number;
  readonly failed: number;
  readonly reused: number;
  readonly tasksCompleted: number;
  readonly tasksTotal: number;
  readonly blockedTasks: number;
  readonly activeAgents: number;
  readonly pausedAgents: number;
  readonly stoppedAgents: number;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly durationMs: number | null;
}

export interface RunSnapshot {
  readonly id: RunId;
  readonly workspace: string;
  readonly objective: string;
  readonly mode: ExecutionMode;
  readonly simulated: boolean;
  readonly status: RunStatus;
  readonly playbackSpeed: PlaybackSpeed;
  readonly animationsFrozen: boolean;
  readonly totalScenarioEvents: number;
  readonly dispatchedScenarioEvents: number;
  readonly completedScenarioEvents: number;
  readonly totalWaves: number;
  readonly currentWave: number;
  readonly policyRevision: number;
  readonly agentStatuses: Readonly<Record<AgentId, AgentStatus>>;
  readonly agentLifecycle: Readonly<Record<AgentId, AgentLifecycleState>>;
  readonly agentStats: Readonly<
    Record<
      AgentId,
      {
        readonly sent: number;
        readonly received: number;
        readonly pending: number;
        readonly findings: readonly string[];
      }
    >
  >;
  readonly connectionStats: Readonly<
    Record<
      ConnectionId,
      {
        readonly delivered: number;
        readonly inTransit: number;
        readonly lastEventText: string | null;
        readonly lastActiveSeq: number;
      }
    >
  >;
  readonly metrics: UsageMetrics;
  readonly inTransitMessages: readonly Message[];
  readonly events: readonly RunEvent[];
}

export interface DashboardDataSource {
  readonly mode: ExecutionMode;
  readonly simulated: boolean;
  getAgents(): readonly AgentNode[];
  getSnapshot(): RunSnapshot;
  subscribe(listener: (snapshot: RunSnapshot) => void): () => void;
  start(): void;
  pause(): void;
  resume(): void;
  step(): void;
  reset(): void;
  replay(): void;
  getPlaybackSpeed(): PlaybackSpeed;
  setPlaybackSpeed(speed: PlaybackSpeed): void;
  pauseAgent(agentId: AgentId, reason?: string): LifecycleActionResult;
  resumeAgent(agentId: AgentId): LifecycleActionResult;
  stopAgent(agentId: AgentId, reason?: string): LifecycleActionResult;
  notifyPolicyRevision(revision: PolicyRevision): readonly Message[];
  completeMessage(messageId: MessageId): void;
  dispose(): void;
}
