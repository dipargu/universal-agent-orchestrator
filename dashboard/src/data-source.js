/**
 * Interchangeable data source layer for the UAO dashboard.
 *
 * `SimulatedDataSource` implements the `DashboardDataSource` contract using
 * deterministic local events evaluated live against `PolicyStore`, playback speed
 * scaling, and simulated individual agent lifecycle transitions.
 * A future live backend adapter will implement the same contract over authorized
 * `TaskEngine` / `PermissionEngine` streams without changing UI components.
 */

import {
  DEFAULT_PLAYBACK_SPEED,
  INITIAL_AGENTS,
  PLAYBACK_SPEEDS,
  getPairDefinition,
} from "./model.js";

/**
 * The 16 original "Build a settings panel" events organized into 8 waves so
 * simultaneous dispatches, opposite-direction traffic, and the 4-way QA-01
 * broadcast are demonstrated clearly at readable 1x pacing while respecting
 * live permissions and agent lifecycle states.
 */
export const SIMULATION_WAVES = Object.freeze([
  // Wave 1: Parallel initial task assignments from Orchestrator (events 1–3)
  Object.freeze({
    id: "wave-1",
    label: "Parallel task dispatch",
    nextWaveDelayMs: 3600,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 1,
        from: "orchestrator",
        to: "design",
        text: "Prepare layout and component specification.",
        delayInWaveMs: 0,
        durationMs: 2600,
        onSendStates: Object.freeze({ orchestrator: "Working" }),
        onDeliverStates: Object.freeze({ design: "Working" }),
      }),
      Object.freeze({
        scenarioIndex: 2,
        from: "orchestrator",
        to: "backend",
        text: "Define the settings endpoint.",
        delayInWaveMs: 220,
        durationMs: 2600,
        onDeliverStates: Object.freeze({ backend: "Working" }),
      }),
      Object.freeze({
        scenarioIndex: 3,
        from: "orchestrator",
        to: "frontend",
        text: "Implement the settings form after receiving specs.",
        delayInWaveMs: 440,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ frontend: "Working" }),
      }),
    ]),
  }),

  // Wave 2: Parallel contract deliveries to Frontend (events 4–5)
  Object.freeze({
    id: "wave-2",
    label: "Parallel spec & API delivery",
    nextWaveDelayMs: 3200,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 4,
        from: "design",
        to: "frontend",
        text: "Layout and component specification delivered.",
        delayInWaveMs: 0,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ design: "Completed" }),
        completesTaskFor: "design",
      }),
      Object.freeze({
        scenarioIndex: 5,
        from: "backend",
        to: "frontend",
        text: "API contract v1 delivered.",
        delayInWaveMs: 260,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ backend: "Completed" }),
        completesTaskFor: "backend",
      }),
    ]),
  }),

  // Wave 3: Direct reverse request checked live against PolicyStore (event 6)
  Object.freeze({
    id: "wave-3",
    label: "Policy check on reverse route",
    nextWaveDelayMs: 2800,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 6,
        from: "frontend",
        to: "design",
        text: "Direct clarification sent to Designer via authorized reverse route.",
        deniedText: "Direct request rejected: reverse route is not permitted.",
        delayInWaveMs: 0,
        durationMs: 2200,
      }),
    ]),
  }),

  // Wave 4: Simultaneous opposite-direction exchange on Orchestrator <-> Frontend (events 7–8)
  Object.freeze({
    id: "wave-4",
    label: "Context reuse & bidirectional exchange",
    nextWaveDelayMs: 3300,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 7,
        from: "orchestrator",
        to: "frontend",
        text: "Reuse the existing API contract; skip duplicate discovery.",
        reuse: true,
        delayInWaveMs: 0,
        durationMs: 2200,
      }),
      Object.freeze({
        scenarioIndex: 8,
        from: "frontend",
        to: "orchestrator",
        text: "Form implemented; ready for review.",
        delayInWaveMs: 260,
        durationMs: 2200,
        onSendStates: Object.freeze({ frontend: "Reporting" }),
      }),
    ]),
  }),

  // Wave 5: Review request (event 9)
  Object.freeze({
    id: "wave-5",
    label: "QA review dispatch",
    nextWaveDelayMs: 4600,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 9,
        from: "orchestrator",
        to: "review",
        text: "Inspect the settings form and API contract.",
        delayInWaveMs: 0,
        durationMs: 3900,
        onDeliverStates: Object.freeze({ review: "Working" }),
      }),
    ]),
  }),

  // Wave 6: 4-way simultaneous broadcast of shared finding QA-01 (events 10–13)
  Object.freeze({
    id: "wave-6",
    label: "Finding QA-01 broadcast",
    nextWaveDelayMs: 4900,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 10,
        from: "review",
        to: "orchestrator",
        findingId: "QA-01",
        text: "Finding QA-01: missing invalid-input handling.",
        delayInWaveMs: 0,
        durationMs: 3900,
        onSendStates: Object.freeze({ review: "Reporting" }),
      }),
      Object.freeze({
        scenarioIndex: 11,
        from: "review",
        to: "design",
        findingId: "QA-01",
        text: "QA-01: specify the validation error state.",
        deniedText: "QA-01 delivery to Designer blocked by current policy.",
        delayInWaveMs: 180,
        durationMs: 2600,
      }),
      Object.freeze({
        scenarioIndex: 12,
        from: "review",
        to: "frontend",
        findingId: "QA-01",
        text: "QA-01: implement invalid-input feedback.",
        deniedText: "QA-01 delivery to Frontend blocked by current policy.",
        delayInWaveMs: 360,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ frontend: "Working" }),
      }),
      Object.freeze({
        scenarioIndex: 13,
        from: "review",
        to: "backend",
        findingId: "QA-01",
        text: "QA-01: confirm validation response.",
        deniedText: "QA-01 delivery to Backend blocked by current policy.",
        delayInWaveMs: 540,
        durationMs: 2600,
      }),
    ]),
  }),

  // Wave 7: Frontend fix report to Bug reviewer (event 14)
  Object.freeze({
    id: "wave-7",
    label: "Fix verification",
    nextWaveDelayMs: 3100,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 14,
        from: "frontend",
        to: "review",
        findingId: "QA-01",
        text: "Validation feedback updated. Please verify.",
        deniedText: "QA-01 fix report to Bug reviewer blocked by current policy.",
        delayInWaveMs: 0,
        durationMs: 2200,
        onSendStates: Object.freeze({ frontend: "Reporting" }),
      }),
    ]),
  }),

  // Wave 8: Resolution & task completion (events 15–16)
  Object.freeze({
    id: "wave-8",
    label: "QA-01 resolved & run complete",
    nextWaveDelayMs: 0,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 15,
        from: "review",
        to: "orchestrator",
        findingId: "QA-01",
        text: "QA-01 resolved in the simulated review.",
        delayInWaveMs: 0,
        durationMs: 3900,
        onDeliverStates: Object.freeze({
          review: "Completed",
          frontend: "Completed",
        }),
        completesTaskFor: "review",
      }),
      Object.freeze({
        scenarioIndex: 16,
        from: "orchestrator",
        to: "frontend",
        text: "Review accepted. Task complete.",
        delayInWaveMs: 360,
        durationMs: 2200,
        onDeliverStates: Object.freeze({
          orchestrator: "Completed",
          frontend: "Completed",
        }),
        completesTaskFor: "orchestrator",
        alsoCompletesTaskFor: "frontend",
      }),
    ]),
  }),
]);

export const TOTAL_SCENARIO_EVENTS = SIMULATION_WAVES.reduce(
  (sum, wave) => sum + wave.events.length,
  0
);

const MAX_LOG_EVENTS = 250;
const MAX_DEFERRED_PER_AGENT = 16;
const LIFECYCLE_TRANSITION_MS = 280;

const AGENT_TASK_IDS = Object.freeze({
  orchestrator: "task-coord",
  design: "task-ui-spec",
  frontend: "task-settings-form",
  backend: "task-settings-api",
  review: "task-qa-review",
});

const PROTECTED_LIFECYCLE_STATES = new Set([
  "Pausing",
  "Paused",
  "Stopping",
  "Stopped",
  "Blocked",
]);

function pushUnique(list, value) {
  if (value && !list.includes(value)) {
    list.push(value);
  }
}

export class SimulatedDataSource {
  /**
   * @param {import('./policy-store.js').PolicyStore} policyStore
   * @param {{
   *   setTimeoutFn?: typeof setTimeout,
   *   clearTimeoutFn?: typeof clearTimeout,
   *   nowFn?: () => number,
   *   reducedMotion?: () => boolean,
   *   playbackSpeed?: 0.5 | 1 | 2 | 4,
   *   workspace?: string,
   *   runId?: string,
   *   objective?: string,
   * }} [options]
   */
  constructor(policyStore, options = {}) {
    this.mode = "local_simulation";
    this.simulated = true;
    this._policyStore = policyStore;
    this._setTimeout = options.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
    this._clearTimeout = options.clearTimeoutFn || ((id) => clearTimeout(id));
    this._now = options.nowFn || (() => Date.now());
    this._reducedMotion = options.reducedMotion || (() => false);
    this._playbackSpeed = PLAYBACK_SPEEDS.includes(options.playbackSpeed)
      ? options.playbackSpeed
      : DEFAULT_PLAYBACK_SPEED;
    this._workspace = options.workspace || "workspace / example";
    this._runId = options.runId || "Run 001";
    this._objective = options.objective || "Build a settings panel";
    this._agents = INITIAL_AGENTS;
    this._agentById = Object.fromEntries(this._agents.map((a) => [a.id, a]));
    this._listeners = new Set();
    this._scheduledTimers = new Map();
    this._nextTimerId = 1;
    this._runEpoch = 0;

    this._initRunState();
  }

  _initRunState() {
    this._status = "Ready";
    this._animationsFrozen = false;
    this._waveCursor = 0;
    this._dispatchedScenarioEvents = 0;
    this._completedScenarioEvents = 0;
    this._eventSequence = 0;
    this._messageSequence = 0;
    this._summarySequence = 0;
    this._agentStatuses = Object.fromEntries(
      this._agents.map((a) => [a.id, "Waiting"])
    );
    this._agentStatuses.orchestrator = "Ready";
    this._completedTasks = new Set();
    this._agentStats = Object.fromEntries(
      this._agents.map((a) => [
        a.id,
        { sent: 0, received: 0, pending: 0, findings: [] },
      ])
    );
    this._agentWork = Object.fromEntries(
      this._agents.map((a) => [
        a.id,
        {
          taskId: AGENT_TASK_IDS[a.id] || `task-${a.id}`,
          lastKnownProgress:
            a.id === "orchestrator"
              ? "Ready to coordinate run"
              : "Unknown (no task assigned yet)",
          completedWork: [],
          pendingWork: a.id === "orchestrator" ? ["Dispatch initial tasks"] : [],
          artifactRefs: [],
          validationStatus: "Unknown",
          contextVersionId: "ctx-v1",
          previousStatus: a.id === "orchestrator" ? "Ready" : "Waiting",
          blockedBy: null,
          lastSummary: null,
        },
      ])
    );
    this._deferredInbound = new Map(this._agents.map((a) => [a.id, []]));
    this._deferredOutbound = new Map(this._agents.map((a) => [a.id, []]));
    this._connectionStats = {};
    this._metrics = {
      delivered: 0,
      denied: 0,
      failed: 0,
      reused: 0,
    };
    this._inTransit = new Map();
    this._events = [];
    this._pausedRemainingTimers = [];
    this._nextWaveTimerKey = null;
  }

  getAgents() {
    return this._agents;
  }

  getPlaybackSpeed() {
    return this._playbackSpeed;
  }

  /**
   * Adjusts simulation playback speed (0.5x, 1x, 2x, 4x) without restarting
   * active timers, duplicating events, or losing in-transit progress.
   */
  setPlaybackSpeed(speed) {
    if (!PLAYBACK_SPEEDS.includes(speed) || speed === this._playbackSpeed) {
      return;
    }
    const now = this._now();
    const prevSpeed = this._playbackSpeed;
    this._playbackSpeed = speed;

    // Reschedule active timers preserving their exact 1x-equivalent remaining duration.
    for (const entry of Array.from(this._scheduledTimers.values())) {
      const elapsedSim = Math.max(0, (now - entry.startedAt) * prevSpeed);
      const remainingSim = Math.max(0, entry.simRemainingMs - elapsedSim);
      this._clearTimeout(entry.handle);
      entry.simRemainingMs = remainingSim;
      entry.startedAt = now;
      entry.speedAtSchedule = speed;
      const realDelay = Math.max(0, remainingSim / speed);
      const epoch = entry.epoch;
      const key = entry.key;
      const callback = entry.callback;
      entry.handle = this._setTimeout(() => {
        this._scheduledTimers.delete(key);
        if (this._runEpoch !== epoch) return;
        callback();
      }, realDelay);
    }

    this._emit();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const listener of this._listeners) {
      try {
        listener(snap);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  /**
   * Schedules a timer expressed in 1x simulation milliseconds and scaled by `_playbackSpeed`.
   */
  _scheduleTimer(simDelayMs, callback, meta = {}) {
    const epoch = this._runEpoch;
    const key = this._nextTimerId++;
    const safeSimMs = Math.max(0, simDelayMs);
    const now = this._now();
    const realDelay = Math.max(0, safeSimMs / this._playbackSpeed);
    const entry = {
      key,
      epoch,
      startedAt: now,
      simRemainingMs: safeSimMs,
      speedAtSchedule: this._playbackSpeed,
      callback,
      meta,
      handle: null,
    };

    const run = () => {
      this._scheduledTimers.delete(key);
      if (this._runEpoch !== epoch) return;
      callback();
    };

    entry.handle = this._setTimeout(run, realDelay);
    this._scheduledTimers.set(key, entry);
    return key;
  }

  _clearAllTimers() {
    for (const entry of this._scheduledTimers.values()) {
      this._clearTimeout(entry.handle);
    }
    this._scheduledTimers.clear();
    this._pausedRemainingTimers = [];
    this._nextWaveTimerKey = null;
  }

  _formatTimestamp() {
    return new Date(this._now()).toISOString();
  }

  _appendEvent(partial) {
    this._eventSequence += 1;
    const ev = Object.freeze({
      id: `evt-${this._runEpoch}-${this._eventSequence}`,
      sequence: this._eventSequence,
      timestamp: this._formatTimestamp(),
      from: partial.from || null,
      to: partial.to || null,
      connectionId: partial.connectionId || null,
      category: partial.category,
      type: partial.type,
      text: partial.text,
      outcome: partial.outcome,
      findingId: partial.findingId || null,
      summaryId: partial.summaryId || null,
      recipients: partial.recipients ? Object.freeze(partial.recipients.slice()) : undefined,
      reuse: Boolean(partial.reuse),
      policyRevision: this._policyStore.revision,
      messageId: partial.messageId || null,
    });
    this._events.push(ev);
    if (this._events.length > MAX_LOG_EVENTS) {
      this._events.splice(0, this._events.length - MAX_LOG_EVENTS);
    }
    return ev;
  }

  _ensureConnStats(connectionId) {
    if (!this._connectionStats[connectionId]) {
      this._connectionStats[connectionId] = {
        delivered: 0,
        inTransit: 0,
        lastEventText: null,
        lastActiveSeq: 0,
      };
    }
    return this._connectionStats[connectionId];
  }

  _recordFinding(agentId, findingId) {
    if (!findingId) return;
    const stats = this._agentStats[agentId];
    if (!stats) return;
    if (!stats.findings.includes(findingId)) {
      stats.findings.push(findingId);
    }
  }

  _isPausedState(agentId) {
    const st = this._agentStatuses[agentId];
    return st === "Pausing" || st === "Paused";
  }

  _isStoppedState(agentId) {
    const st = this._agentStatuses[agentId];
    return st === "Stopping" || st === "Stopped";
  }

  _applyAgentStatusIfAllowed(agentId, nextStatus) {
    if (!this._agentStatuses[agentId]) return;
    if (PROTECTED_LIFECYCLE_STATES.has(this._agentStatuses[agentId])) {
      return;
    }
    this._agentStatuses[agentId] = nextStatus;
  }

  _updateWorkOnScenarioDelivery(msg) {
    const idx = msg.scenarioIndex;
    if (!idx) return;

    const designW = this._agentWork.design;
    const backendW = this._agentWork.backend;
    const frontendW = this._agentWork.frontend;
    const reviewW = this._agentWork.review;
    const orchW = this._agentWork.orchestrator;

    if (idx === 1 && designW) {
      designW.lastKnownProgress = "Drafting layout and component specification";
      pushUnique(designW.completedWork, "Accepted task assignment");
      designW.pendingWork = ["Deliver UI specification to Frontend"];
      pushUnique(designW.artifactRefs, "ctx://settings-panel/ui-spec#draft");
      designW.validationStatus = "Not validated";
      designW.contextVersionId = "ctx-v2";
    } else if (idx === 2 && backendW) {
      backendW.lastKnownProgress = "Defining settings API endpoint contract";
      pushUnique(backendW.completedWork, "Accepted task assignment");
      backendW.pendingWork = ["Deliver API contract to Frontend"];
      pushUnique(backendW.artifactRefs, "ctx://settings-panel/api-contract#draft");
      backendW.validationStatus = "Not validated";
      backendW.contextVersionId = "ctx-v2";
    } else if (idx === 3 && frontendW) {
      frontendW.lastKnownProgress = "Preparing settings form implementation";
      pushUnique(frontendW.completedWork, "Accepted task assignment");
      frontendW.pendingWork = [
        "Receive UI specification and API contract",
        "Implement settings form",
      ];
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/form#init");
      frontendW.validationStatus = "Not validated";
      frontendW.contextVersionId = "ctx-v2";
    } else if (idx === 4 && designW && frontendW) {
      designW.lastKnownProgress = "UI specification delivered to Frontend";
      pushUnique(designW.completedWork, "Delivered layout and component specification");
      designW.pendingWork = [];
      pushUnique(designW.artifactRefs, "ctx://settings-panel/ui-spec#v1");
      designW.validationStatus = "Delivered (unreviewed)";
      designW.contextVersionId = "ctx-v3";

      pushUnique(frontendW.completedWork, "Received UI specification");
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/ui-spec#v1");
      frontendW.lastKnownProgress = "Integrating UI specification into settings form";
      frontendW.contextVersionId = "ctx-v3";
    } else if (idx === 5 && backendW && frontendW) {
      backendW.lastKnownProgress = "API contract v1 delivered to Frontend";
      pushUnique(backendW.completedWork, "Delivered API contract v1");
      backendW.pendingWork = [];
      pushUnique(backendW.artifactRefs, "ctx://settings-panel/api-contract#v1");
      backendW.validationStatus = "Delivered (unreviewed)";
      backendW.contextVersionId = "ctx-v3";

      pushUnique(frontendW.completedWork, "Received API contract v1");
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/api-contract#v1");
      frontendW.lastKnownProgress = "Implementing settings form against API contract v1";
      frontendW.contextVersionId = "ctx-v3";
    } else if (idx === 8 && frontendW) {
      frontendW.lastKnownProgress = "Settings form implemented; awaiting QA review";
      pushUnique(frontendW.completedWork, "Implemented settings form");
      frontendW.pendingWork = ["Await QA review findings"];
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/form#v1");
      frontendW.validationStatus = "Awaiting QA review";
      frontendW.contextVersionId = "ctx-v4";
    } else if (idx === 9 && reviewW) {
      reviewW.lastKnownProgress = "Inspecting settings form and API contract";
      pushUnique(reviewW.completedWork, "Accepted QA review assignment");
      reviewW.pendingWork = ["Report validation findings"];
      reviewW.validationStatus = "In review";
      reviewW.contextVersionId = "ctx-v4";
    } else if (idx === 10 && reviewW) {
      reviewW.lastKnownProgress = "Broadcasted finding QA-01 to authorized agents";
      pushUnique(reviewW.completedWork, "Reported finding QA-01");
      reviewW.pendingWork = ["Verify QA-01 fix"];
      pushUnique(reviewW.artifactRefs, "ctx://settings-panel/qa-01");
      reviewW.validationStatus = "Defect reported (QA-01)";
      reviewW.contextVersionId = "ctx-v5";
    } else if (idx === 12 && frontendW) {
      frontendW.lastKnownProgress = "Implementing invalid-input feedback for QA-01";
      frontendW.pendingWork = ["Update validation feedback and request verification"];
      frontendW.validationStatus = "Fixing QA-01";
      frontendW.contextVersionId = "ctx-v5";
    } else if (idx === 14 && frontendW) {
      frontendW.lastKnownProgress = "Submitted QA-01 validation fix to Bug reviewer";
      pushUnique(frontendW.completedWork, "Updated invalid-input validation feedback");
      frontendW.pendingWork = ["Await QA-01 verification"];
      frontendW.validationStatus = "Fix submitted";
      frontendW.contextVersionId = "ctx-v6";
    } else if (idx === 15 && reviewW) {
      reviewW.lastKnownProgress = "Confirmed QA-01 resolution";
      pushUnique(reviewW.completedWork, "Verified QA-01 resolution");
      reviewW.pendingWork = [];
      reviewW.validationStatus = "Validated";
      reviewW.contextVersionId = "ctx-v7";
    } else if (idx === 16 && frontendW && orchW) {
      frontendW.lastKnownProgress = "Task completed and accepted by Orchestrator";
      pushUnique(frontendW.completedWork, "Review accepted");
      frontendW.pendingWork = [];
      frontendW.validationStatus = "Validated";
      frontendW.contextVersionId = "ctx-v7";

      orchW.lastKnownProgress = "Run coordination complete";
      pushUnique(orchW.completedWork, "Accepted final review and completed run");
      orchW.pendingWork = [];
      orchW.validationStatus = "Validated";
      orchW.contextVersionId = "ctx-v7";
    }
  }

  _buildContinuitySummary(agentId, reason, recipients, isStop) {
    this._summarySequence += 1;
    const summaryId = `sum-${this._runEpoch}-${this._summarySequence}`;
    const work = this._agentWork[agentId];
    const currentStatus = this._agentStatuses[agentId];
    const hasProgress = work.completedWork.length > 0;
    const partial = isStop && !this._completedTasks.has(agentId);

    let limitation;
    if (isStop && !hasProgress) {
      limitation = "Stopped before any work was recorded; last known progress is unknown.";
    } else if (partial) {
      limitation = "Stopped before task completion; last known checkpoint preserved.";
    }

    return Object.freeze({
      summaryId,
      agentId,
      taskId: work.taskId,
      taskStatus: currentStatus,
      lastKnownProgress: work.lastKnownProgress || "Unknown",
      completedWork: Object.freeze(work.completedWork.slice()),
      pendingWork: Object.freeze(work.pendingWork.slice()),
      artifactRefs: Object.freeze(work.artifactRefs.slice()),
      reason,
      validationStatus: work.validationStatus || "Unknown",
      contextVersionId: work.contextVersionId || "ctx-v1",
      timestamp: this._formatTimestamp(),
      recipients: Object.freeze(recipients.slice()),
      partial,
      limitation,
    });
  }

  /**
   * Computes authorized recipients for a lifecycle continuity summary:
   * always includes Orchestrator (required channel) plus every subagent where
   * a directed send permission currently exists in PolicyStore.
   */
  _getAuthorizedContinuityRecipients(agentId) {
    const recipients = [];
    if (this._policyStore.canSend(agentId, "orchestrator")) {
      recipients.push("orchestrator");
    }
    for (const other of this._agents) {
      if (other.id === agentId || other.id === "orchestrator") continue;
      if (this._policyStore.canSend(agentId, other.id)) {
        recipients.push(other.id);
      }
    }
    return recipients;
  }

  _enqueueDeferredInbound(targetId, item) {
    const queue = this._deferredInbound.get(targetId);
    if (!queue) return false;
    if (queue.length >= MAX_DEFERRED_PER_AGENT) {
      return false;
    }
    queue.push(item);
    return true;
  }

  _enqueueDeferredOutbound(senderId, entry) {
    const queue = this._deferredOutbound.get(senderId);
    if (!queue) return false;
    if (queue.length >= MAX_DEFERRED_PER_AGENT) {
      return false;
    }
    queue.push(entry);
    return true;
  }

  _blockDependentAgent(targetId, blockerId, reasonText) {
    if (!targetId || targetId === "orchestrator") return;
    const st = this._agentStatuses[targetId];
    if (
      st === "Stopped" ||
      st === "Stopping" ||
      st === "Completed" ||
      st === "Failed" ||
      st === "Paused" ||
      st === "Pausing"
    ) {
      return;
    }
    const work = this._agentWork[targetId];
    if (st !== "Blocked") {
      work.previousStatus = st;
    }
    work.blockedBy = blockerId;
    this._agentStatuses[targetId] = "Blocked";
    this._appendEvent({
      from: targetId,
      to: "orchestrator",
      connectionId: getPairDefinition(targetId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "task.blocked_by_lifecycle",
      text: reasonText,
      outcome: "Task blocked",
    });
  }

  /**
   * Requests a simulated cooperative pause for an individual subagent.
   * Transitions Pausing -> Paused, generates a ContinuitySummary, and broadcasts it
   * simultaneously to Orchestrator and authorized downstream subagents only.
   */
  pauseAgent(agentId, reason = "Paused by operator") {
    const agent = this._agentById[agentId];
    if (!agent || agent.coreRole === "orchestrator") {
      return { ok: false, reason: "Orchestrator is controlled via global run controls." };
    }
    const current = this._agentStatuses[agentId];
    if (
      current === "Pausing" ||
      current === "Paused" ||
      current === "Stopping" ||
      current === "Stopped" ||
      current === "Completed" ||
      current === "Failed"
    ) {
      return { ok: false, reason: `Agent cannot be paused while ${current}.` };
    }

    const work = this._agentWork[agentId];
    work.previousStatus = current;
    this._agentStatuses[agentId] = "Pausing";
    this._appendEvent({
      from: agentId,
      to: "orchestrator",
      connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "agent.pause_requested",
      text: `Pause requested for ${agent.name}. Capturing last known state.`,
      outcome: "Pause requested",
    });
    this._emit();

    this._scheduleTimer(
      LIFECYCLE_TRANSITION_MS,
      () => {
        if (this._agentStatuses[agentId] !== "Pausing") return;
        this._agentStatuses[agentId] = "Paused";

        const recipients = this._getAuthorizedContinuityRecipients(agentId);
        const summary = this._buildContinuitySummary(agentId, reason, recipients, false);
        work.lastSummary = summary;

        this._appendEvent({
          from: agentId,
          to: "orchestrator",
          connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
          category: "lifecycle",
          type: "agent.paused",
          text: `${agent.name} paused. Last progress: ${summary.lastKnownProgress}.`,
          outcome: "Paused",
          summaryId: summary.summaryId,
        });

        this._appendEvent({
          from: agentId,
          to: null,
          connectionId: null,
          category: "lifecycle",
          type: "continuity.summary_sent",
          text: `Continuity summary ${summary.summaryId} sent to ${recipients.map((id) => this._name(id)).join(", ")}.`,
          outcome: `Summary (${recipients.length})`,
          summaryId: summary.summaryId,
          recipients,
        });

        this._dispatchContinuityMessages(agentId, summary, recipients);
        this._emit();
      },
      { kind: "lifecycle_transition", agentId, action: "pause" }
    );

    return { ok: true };
  }

  /**
   * Resumes a paused subagent without resetting completed work, re-checks live
   * permissions for any deferred inbound messages, and resumes deferred outbound work.
   */
  resumeAgent(agentId) {
    const agent = this._agentById[agentId];
    if (!agent || agent.coreRole === "orchestrator") {
      return { ok: false, reason: "Orchestrator is controlled via global run controls." };
    }
    const current = this._agentStatuses[agentId];
    if (current === "Stopped" || current === "Stopping") {
      this._appendEvent({
        from: agentId,
        to: "orchestrator",
        connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
        category: "lifecycle",
        type: "agent.resume_rejected",
        text: `Cannot resume ${agent.name}: agent is permanently stopped for this run.`,
        outcome: "Rejected (stopped)",
      });
      this._emit();
      return { ok: false, reason: "Stopped agents cannot be resumed during this run." };
    }
    if (current !== "Paused") {
      return { ok: false, reason: `Agent is ${current}, not Paused.` };
    }

    const work = this._agentWork[agentId];
    const restored =
      work.previousStatus &&
      !PROTECTED_LIFECYCLE_STATES.has(work.previousStatus) &&
      work.previousStatus !== "Completed"
        ? work.previousStatus
        : work.pendingWork.length > 0
          ? "Working"
          : "Ready";

    this._agentStatuses[agentId] = restored;
    work.blockedBy = null;

    this._appendEvent({
      from: agentId,
      to: "orchestrator",
      connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "agent.resumed",
      text: `${agent.name} resumed from ${work.contextVersionId}; preserving completed work.`,
      outcome: "Resumed",
    });

    // Notify Orchestrator via animated lifecycle channel.
    this._dispatchRawMessage({
      from: agentId,
      to: "orchestrator",
      text: `${agent.name} resumed from ${work.contextVersionId}.`,
      kind: "lifecycle",
      durationMs: 2400,
      isScenarioEvent: false,
    });

    // Re-evaluate deferred inbound messages against current live PolicyStore.
    const inbound = (this._deferredInbound.get(agentId) || []).slice();
    this._deferredInbound.set(agentId, []);
    for (const queued of inbound) {
      if (!this._policyStore.canSend(queued.from, agentId)) {
        this._metrics.denied += 1;
        if (queued.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        const pair = getPairDefinition(queued.from, agentId);
        this._appendEvent({
          from: queued.from,
          to: agentId,
          connectionId: pair ? pair.id : null,
          category: "denied",
          type: "message.denied",
          text: `Deferred message dropped on resume (route revoked by policy v${this._policyStore.revision}): ${queued.text}`,
          outcome: "Revoked before resume",
          findingId: queued.findingId || null,
        });
      } else if (this._isStoppedState(queued.from)) {
        if (queued.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        this._appendEvent({
          from: queued.from,
          to: agentId,
          connectionId: getPairDefinition(queued.from, agentId)?.id || null,
          category: "lifecycle",
          type: "task.blocked_by_lifecycle",
          text: `Deferred message skipped because sender ${this._name(queued.from)} is stopped.`,
          outcome: "Skipped (stopped)",
        });
      } else {
        this._dispatchScenarioItem(queued.item, queued.waveIndex, queued.isScenarioEvent);
      }
    }

    // Unblock any subagent waiting solely on this paused agent and flush deferred outbound items.
    for (const other of this._agents) {
      if (other.id === agentId) continue;
      if (
        this._agentStatuses[other.id] === "Blocked" &&
        this._agentWork[other.id].blockedBy === agentId
      ) {
        const prev = this._agentWork[other.id].previousStatus;
        this._agentStatuses[other.id] =
          prev && !PROTECTED_LIFECYCLE_STATES.has(prev) ? prev : "Working";
        this._agentWork[other.id].blockedBy = null;
      }
    }

    const outbound = (this._deferredOutbound.get(agentId) || []).slice();
    this._deferredOutbound.set(agentId, []);
    for (const entry of outbound) {
      this._dispatchScenarioItem(entry.item, entry.waveIndex, entry.isScenarioEvent);
    }

    this._checkRunCompletion();
    this._emit();
    return { ok: true };
  }

  /**
   * Permanently stops a subagent for the remainder of the current simulated run.
   * Cancels pending operations, preserves completed work, blocks dependent tasks,
   * and broadcasts a final continuity summary to authorized recipients only.
   */
  stopAgent(agentId, reason = "Stopped by operator") {
    const agent = this._agentById[agentId];
    if (!agent || agent.coreRole === "orchestrator") {
      return { ok: false, reason: "Orchestrator is controlled via global run controls." };
    }
    const current = this._agentStatuses[agentId];
    if (
      current === "Stopping" ||
      current === "Stopped" ||
      current === "Completed" ||
      current === "Failed"
    ) {
      return { ok: false, reason: `Agent cannot be stopped while ${current}.` };
    }

    const work = this._agentWork[agentId];
    this._agentStatuses[agentId] = "Stopping";
    this._appendEvent({
      from: agentId,
      to: "orchestrator",
      connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "agent.stop_requested",
      text: `Stop requested for ${agent.name}. Cancelling pending simulated operations.`,
      outcome: "Stop requested",
    });

    // Cancel any in-transit messages involving this agent without marking its task completed.
    for (const [id, msg] of Array.from(this._inTransit.entries())) {
      if (msg.from === agentId || msg.to === agentId) {
        this._inTransit.delete(id);
        this._agentStats[msg.to].pending = Math.max(
          0,
          this._agentStats[msg.to].pending - 1
        );
        const connStats = this._ensureConnStats(msg.connectionId);
        connStats.inTransit = Math.max(0, connStats.inTransit - 1);
        if (msg.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        if (msg.from === agentId && msg.to !== "orchestrator") {
          this._blockDependentAgent(
            msg.to,
            agentId,
            `${this._name(msg.to)} blocked: in-transit output from ${agent.name} was cancelled on stop.`
          );
        }
      }
    }

    // Clear deferred queues for this agent (preserving already-delivered artifacts).
    const droppedInbound = (this._deferredInbound.get(agentId) || []).slice();
    this._deferredInbound.set(agentId, []);
    for (const queued of droppedInbound) {
      if (queued.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
    }

    const droppedOutbound = (this._deferredOutbound.get(agentId) || []).slice();
    this._deferredOutbound.set(agentId, []);
    for (const entry of droppedOutbound) {
      if (entry.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      if (entry.item.to && entry.item.to !== "orchestrator") {
        this._blockDependentAgent(
          entry.item.to,
          agentId,
          `${this._name(entry.item.to)} blocked: dependency ${agent.name} was stopped.`
        );
      }
    }

    this._emit();

    this._scheduleTimer(
      LIFECYCLE_TRANSITION_MS,
      () => {
        if (this._agentStatuses[agentId] !== "Stopping") return;
        this._agentStatuses[agentId] = "Stopped";

        const recipients = this._getAuthorizedContinuityRecipients(agentId);
        const summary = this._buildContinuitySummary(agentId, reason, recipients, true);
        work.lastSummary = summary;

        this._appendEvent({
          from: agentId,
          to: "orchestrator",
          connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
          category: "lifecycle",
          type: "agent.stopped",
          text: `${agent.name} stopped for this run. ${summary.limitation || "Available results preserved."}`,
          outcome: "Stopped",
          summaryId: summary.summaryId,
        });

        this._appendEvent({
          from: agentId,
          to: null,
          connectionId: null,
          category: "lifecycle",
          type: "continuity.summary_sent",
          text: `Final continuity summary ${summary.summaryId} sent to ${recipients.map((id) => this._name(id)).join(", ")}.`,
          outcome: `Final summary (${recipients.length})`,
          summaryId: summary.summaryId,
          recipients,
        });

        this._dispatchContinuityMessages(agentId, summary, recipients);
        this._checkRunCompletion();
        this._emit();
      },
      { kind: "lifecycle_transition", agentId, action: "stop" }
    );

    return { ok: true };
  }

  _dispatchContinuityMessages(agentId, summary, recipients) {
    const label = summary.partial
      ? `Final status (${summary.summaryId}): ${summary.lastKnownProgress}`
      : `Paused (${summary.summaryId}): ${summary.lastKnownProgress}`;

    for (const targetId of recipients) {
      const authorizedConn = this._policyStore.resolveAuthorizedConnection(
        agentId,
        targetId
      );
      if (!authorizedConn) continue;

      if (this._isStoppedState(targetId)) {
        this._appendEvent({
          from: agentId,
          to: targetId,
          connectionId: authorizedConn.id,
          category: "lifecycle",
          type: "message.rejected_stopped",
          text: `Continuity summary ${summary.summaryId} not delivered: ${this._name(targetId)} is stopped.`,
          outcome: "Skipped (stopped)",
          summaryId: summary.summaryId,
        });
        continue;
      }

      if (this._isPausedState(targetId)) {
        this._enqueueDeferredInbound(targetId, {
          from: agentId,
          text: label,
          isScenarioEvent: false,
          findingId: null,
          waveIndex: this._waveCursor,
          item: {
            from: agentId,
            to: targetId,
            text: label,
            kind: "continuity",
            summaryId: summary.summaryId,
            durationMs: 2400,
          },
        });
        this._appendEvent({
          from: agentId,
          to: targetId,
          connectionId: authorizedConn.id,
          category: "lifecycle",
          type: "message.deferred",
          text: `Continuity summary ${summary.summaryId} deferred while ${this._name(targetId)} is paused.`,
          outcome: "Deferred",
          summaryId: summary.summaryId,
        });
        continue;
      }

      this._dispatchRawMessage({
        from: agentId,
        to: targetId,
        text: label,
        kind: "continuity",
        summaryId: summary.summaryId,
        durationMs: 2400,
        isScenarioEvent: false,
      });
    }
  }

  _dispatchRawMessage(item) {
    const authorizedConn = this._policyStore.resolveAuthorizedConnection(
      item.from,
      item.to
    );
    if (!authorizedConn) return null;

    this._messageSequence += 1;
    const messageId = `msg-${this._runEpoch}-${this._messageSequence}`;
    const durationMs = this._reducedMotion()
      ? Math.min(item.durationMs || 360, 360)
      : item.durationMs || 2600;

    const msg = {
      id: messageId,
      sequence: this._messageSequence,
      waveIndex: item.waveIndex !== undefined ? item.waveIndex : this._waveCursor,
      scenarioIndex: item.scenarioIndex || null,
      from: item.from,
      to: item.to,
      connectionId: authorizedConn.id,
      text: item.text,
      status: "in_transit",
      kind: item.kind || "standard",
      reuse: Boolean(item.reuse),
      findingId: item.findingId || null,
      summaryId: item.summaryId || null,
      policyRevision: this._policyStore.revision,
      timestamp: this._formatTimestamp(),
      durationMs,
      customDuration: Boolean(item.customDuration),
      isScenarioEvent: Boolean(item.isScenarioEvent),
      onDeliverStates: item.onDeliverStates || null,
      completesTaskFor: item.completesTaskFor || null,
      alsoCompletesTaskFor: item.alsoCompletesTaskFor || null,
    };

    this._inTransit.set(messageId, msg);
    this._agentStats[item.from].sent += 1;
    this._agentStats[item.to].pending += 1;
    if (item.findingId) {
      this._recordFinding(item.from, item.findingId);
    }

    const connStats = this._ensureConnStats(authorizedConn.id);
    connStats.inTransit += 1;
    connStats.lastActiveSeq = this._eventSequence + 1;

    return msg;
  }

  /**
   * Evaluates and dispatches a single message event against both agent lifecycle
   * state and the active PolicyStore.
   */
  _dispatchScenarioItem(item, waveIndex, isScenarioEvent = true) {
    if (isScenarioEvent) {
      this._dispatchedScenarioEvents += 1;
    }

    // Sender paused: defer outgoing work and block dependent subagent if applicable.
    if (this._isPausedState(item.from) && item.kind !== "continuity") {
      this._enqueueDeferredOutbound(item.from, { item, waveIndex, isScenarioEvent });
      if (item.to && item.to !== "orchestrator") {
        this._blockDependentAgent(
          item.to,
          item.from,
          `${this._name(item.to)} blocked: waiting for paused agent ${this._name(item.from)}.`
        );
      }
      this._emit();
      return null;
    }

    // Sender stopped: never fabricate output; block dependent subagent.
    if (this._isStoppedState(item.from) && item.kind !== "continuity") {
      if (isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      if (item.to && item.to !== "orchestrator") {
        this._blockDependentAgent(
          item.to,
          item.from,
          `${this._name(item.to)} blocked: dependency ${this._name(item.from)} is stopped.`
        );
      }
      this._checkRunCompletion();
      this._emit();
      return null;
    }

    const authorizedConn = this._policyStore.resolveAuthorizedConnection(
      item.from,
      item.to
    );

    if (item.onSendStates && authorizedConn) {
      for (const [agId, nextSt] of Object.entries(item.onSendStates)) {
        this._applyAgentStatusIfAllowed(agId, nextSt);
      }
    }

    if (!authorizedConn) {
      this._metrics.denied += 1;
      if (isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      const pair = getPairDefinition(item.from, item.to);
      this._appendEvent({
        from: item.from,
        to: item.to,
        connectionId: pair ? pair.id : null,
        category: "denied",
        type: "message.denied",
        text: item.deniedText || item.text,
        outcome: "Denied by policy",
        findingId: item.findingId || null,
        reuse: false,
      });
      this._checkRunCompletion();
      this._emit();
      return null;
    }

    // Receiver paused: queue inbound message in bounded deferred queue (policy stays intact).
    if (this._isPausedState(item.to)) {
      const queuedOk = this._enqueueDeferredInbound(item.to, {
        from: item.from,
        text: item.text,
        findingId: item.findingId || null,
        isScenarioEvent,
        waveIndex,
        item,
      });
      this._appendEvent({
        from: item.from,
        to: item.to,
        connectionId: authorizedConn.id,
        category: "lifecycle",
        type: "message.deferred",
        text: queuedOk
          ? `Message deferred while ${this._name(item.to)} is paused: ${item.text}`
          : `Deferred queue full for ${this._name(item.to)}; message dropped: ${item.text}`,
        outcome: queuedOk ? "Deferred" : "Queue full",
        findingId: item.findingId || null,
      });
      if (!queuedOk && isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._emit();
      return null;
    }

    // Receiver stopped: reject new assignments cleanly.
    if (this._isStoppedState(item.to)) {
      if (isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._appendEvent({
        from: item.from,
        to: item.to,
        connectionId: authorizedConn.id,
        category: "lifecycle",
        type: "message.rejected_stopped",
        text: `Cannot deliver to stopped agent ${this._name(item.to)}: ${item.text}`,
        outcome: "Rejected (stopped)",
        findingId: item.findingId || null,
      });
      this._checkRunCompletion();
      this._emit();
      return null;
    }

    const msg = this._dispatchRawMessage({
      ...item,
      waveIndex,
      isScenarioEvent,
    });
    this._emit();
    return msg;
  }

  /**
   * Dispatches a custom simulated message (useful for concurrent same-direction tests).
   */
  dispatchCustomMessage({
    from,
    to,
    text,
    durationMs = 2400,
    findingId = null,
    reuse = false,
  }) {
    return this._dispatchScenarioItem(
      {
        from,
        to,
        text,
        durationMs,
        customDuration: true,
        findingId,
        reuse,
      },
      this._waveCursor,
      false
    );
  }

  /**
   * Called by the animator when a message completes transit.
   */
  completeMessage(messageId) {
    const msg = this._inTransit.get(messageId);
    if (!msg) return;

    const stillAllowed = this._policyStore.canSend(msg.from, msg.to);
    this._inTransit.delete(messageId);
    this._agentStats[msg.to].pending = Math.max(
      0,
      this._agentStats[msg.to].pending - 1
    );
    const connStats = this._ensureConnStats(msg.connectionId);
    connStats.inTransit = Math.max(0, connStats.inTransit - 1);

    if (!stillAllowed) {
      this._metrics.denied += 1;
      if (msg.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "denied",
        type: "message.revoked",
        text: `Cancelled in transit after policy v${this._policyStore.revision}: ${msg.text}`,
        outcome: "Revoked in transit",
        findingId: msg.findingId,
        messageId: msg.id,
      });
      this._checkRunCompletion();
      this._emit();
      return;
    }

    // If receiver paused while a message was in transit, defer it instead of delivering.
    if (this._isPausedState(msg.to)) {
      this._enqueueDeferredInbound(msg.to, {
        from: msg.from,
        text: msg.text,
        findingId: msg.findingId,
        isScenarioEvent: msg.isScenarioEvent,
        waveIndex: msg.waveIndex,
        item: {
          from: msg.from,
          to: msg.to,
          text: msg.text,
          durationMs: msg.durationMs,
          kind: msg.kind,
          reuse: msg.reuse,
          findingId: msg.findingId,
          summaryId: msg.summaryId,
          scenarioIndex: msg.scenarioIndex,
          onDeliverStates: msg.onDeliverStates,
          completesTaskFor: msg.completesTaskFor,
          alsoCompletesTaskFor: msg.alsoCompletesTaskFor,
        },
      });
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "message.deferred",
        text: `In-transit message deferred because ${this._name(msg.to)} paused: ${msg.text}`,
        outcome: "Deferred",
        findingId: msg.findingId,
        summaryId: msg.summaryId,
        messageId: msg.id,
      });
      this._emit();
      return;
    }

    if (this._isStoppedState(msg.to)) {
      if (msg.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "message.rejected_stopped",
        text: `Delivery aborted because ${this._name(msg.to)} is stopped: ${msg.text}`,
        outcome: "Rejected (stopped)",
        findingId: msg.findingId,
        messageId: msg.id,
      });
      this._checkRunCompletion();
      this._emit();
      return;
    }

    this._metrics.delivered += 1;
    if (msg.reuse) {
      this._metrics.reused += 1;
    }
    this._agentStats[msg.to].received += 1;
    if (msg.findingId) {
      this._recordFinding(msg.to, msg.findingId);
    }

    connStats.delivered += 1;
    connStats.lastEventText = msg.text;
    connStats.lastActiveSeq = this._eventSequence + 1;

    if (msg.onDeliverStates) {
      for (const [agId, nextSt] of Object.entries(msg.onDeliverStates)) {
        this._applyAgentStatusIfAllowed(agId, nextSt);
      }
    }
    if (msg.completesTaskFor && !this._isStoppedState(msg.completesTaskFor)) {
      this._completedTasks.add(msg.completesTaskFor);
    }
    if (msg.alsoCompletesTaskFor && !this._isStoppedState(msg.alsoCompletesTaskFor)) {
      this._completedTasks.add(msg.alsoCompletesTaskFor);
    }
    if (msg.isScenarioEvent) {
      this._completedScenarioEvents += 1;
    }

    this._updateWorkOnScenarioDelivery(msg);

    if (msg.kind === "continuity") {
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "continuity.summary_delivered",
        text: msg.text,
        outcome: "Summary delivered",
        summaryId: msg.summaryId,
        messageId: msg.id,
      });
    } else if (msg.kind === "lifecycle") {
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "agent.lifecycle_notice",
        text: msg.text,
        outcome: "Delivered",
        messageId: msg.id,
      });
    } else {
      const category = msg.reuse
        ? "reuse"
        : msg.findingId
          ? "finding"
          : "delivered";
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category,
        type: msg.findingId
          ? "finding.delivered"
          : msg.reuse
            ? "context.reused"
            : "message.delivered",
        text: msg.text,
        outcome: msg.reuse
          ? "Context reused"
          : msg.findingId
            ? `Delivered (${msg.findingId})`
            : "Delivered",
        findingId: msg.findingId,
        reuse: msg.reuse,
        messageId: msg.id,
      });
    }

    this._checkRunCompletion();
    this._emit();
  }

  /**
   * Called when PolicyStore commits a new revision.
   * Conservatively cancels any in-transit messages whose route was revoked and logs both events.
   */
  notifyPolicyRevision(revisionRecord) {
    if (!revisionRecord) return [];

    this._appendEvent({
      from: null,
      to: null,
      connectionId: null,
      category: "policy",
      type: "policy.updated",
      text: revisionRecord.summary,
      outcome: `Policy v${revisionRecord.revision}`,
    });

    const cancelled = [];
    for (const [id, msg] of Array.from(this._inTransit.entries())) {
      if (!this._policyStore.canSend(msg.from, msg.to)) {
        this._inTransit.delete(id);
        this._agentStats[msg.to].pending = Math.max(
          0,
          this._agentStats[msg.to].pending - 1
        );
        const connStats = this._ensureConnStats(msg.connectionId);
        connStats.inTransit = Math.max(0, connStats.inTransit - 1);
        this._metrics.denied += 1;
        if (msg.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        cancelled.push({ ...msg, status: "denied" });
        this._appendEvent({
          from: msg.from,
          to: msg.to,
          connectionId: msg.connectionId,
          category: "denied",
          type: "message.revoked",
          text: `In-transit message cancelled by policy v${revisionRecord.revision}: ${msg.text}`,
          outcome: "Cancelled (revoked)",
          findingId: msg.findingId,
          messageId: msg.id,
        });
      }
    }

    this._checkRunCompletion();
    this._emit();
    return cancelled;
  }

  _hasPendingDeferredWork() {
    for (const q of this._deferredInbound.values()) {
      if (q.length > 0) return true;
    }
    for (const q of this._deferredOutbound.values()) {
      if (q.length > 0) return true;
    }
    return false;
  }

  _checkRunCompletion() {
    if (
      this._waveCursor >= SIMULATION_WAVES.length &&
      this._inTransit.size === 0 &&
      this._scheduledTimers.size === 0 &&
      this._pausedRemainingTimers.length === 0 &&
      !this._hasPendingDeferredWork()
    ) {
      if (this._status !== "Complete") {
        this._status = "Complete";
        this._appendEvent({
          from: "orchestrator",
          to: null,
          connectionId: null,
          category: "state",
          type: "run.completed",
          text: "Simulated run finished.",
          outcome: "Complete",
        });
      }
    }
  }

  _dispatchWave(waveIndex, autoChain) {
    if (waveIndex >= SIMULATION_WAVES.length) {
      this._checkRunCompletion();
      this._emit();
      return;
    }

    const wave = SIMULATION_WAVES[waveIndex];
    this._waveCursor = waveIndex + 1;

    for (const item of wave.events) {
      if (item.delayInWaveMs > 0) {
        this._scheduleTimer(
          item.delayInWaveMs,
          () => {
            this._dispatchScenarioItem(item, waveIndex, true);
          },
          { kind: "wave_item", waveIndex }
        );
      } else {
        this._dispatchScenarioItem(item, waveIndex, true);
      }
    }

    if (autoChain && this._waveCursor < SIMULATION_WAVES.length) {
      this._nextWaveTimerKey = this._scheduleTimer(
        wave.nextWaveDelayMs,
        () => {
          this._nextWaveTimerKey = null;
          if (this._status === "Running") {
            this._dispatchWave(this._waveCursor, true);
          }
        },
        { kind: "next_wave" }
      );
    }
  }

  start() {
    if (this._status === "Running") return;
    if (this._status === "Complete") {
      this.reset();
    }
    this._status = "Running";
    this._animationsFrozen = false;
    this._emit();
    if (this._pausedRemainingTimers.length > 0) {
      this._resumeSavedTimers(true);
    } else if (this._waveCursor < SIMULATION_WAVES.length) {
      this._dispatchWave(this._waveCursor, true);
    }
  }

  pause() {
    if (this._status !== "Running") return;
    this._status = "Paused";
    this._animationsFrozen = true;
    const now = this._now();
    this._pausedRemainingTimers = [];
    for (const [key, entry] of Array.from(this._scheduledTimers.entries())) {
      // Keep individual agent lifecycle transitions running so Pausing/Stopping still settle cleanly.
      if (entry.meta && entry.meta.kind === "lifecycle_transition") {
        continue;
      }
      this._clearTimeout(entry.handle);
      this._scheduledTimers.delete(key);
      const elapsedSim = Math.max(
        0,
        (now - entry.startedAt) * entry.speedAtSchedule
      );
      const simRemainingMs = Math.max(0, entry.simRemainingMs - elapsedSim);
      this._pausedRemainingTimers.push({
        simRemainingMs,
        callback: entry.callback,
        meta: entry.meta,
      });
    }
    this._nextWaveTimerKey = null;
    this._emit();
  }

  resume() {
    if (this._status !== "Paused") return;
    this._status = "Running";
    this._animationsFrozen = false;
    this._emit();
    this._resumeSavedTimers(true);
  }

  _resumeSavedTimers(ensureWaveChain) {
    const saved = this._pausedRemainingTimers.slice();
    this._pausedRemainingTimers = [];
    let hasNextWave = false;
    for (const item of saved) {
      if (item.meta && item.meta.kind === "next_wave") {
        hasNextWave = true;
      }
      this._scheduleTimer(item.simRemainingMs, item.callback, item.meta);
    }
    if (
      ensureWaveChain &&
      !hasNextWave &&
      this._waveCursor < SIMULATION_WAVES.length
    ) {
      const delay = this._inTransit.size > 0 ? 1200 : 250;
      this._nextWaveTimerKey = this._scheduleTimer(
        delay,
        () => {
          this._nextWaveTimerKey = null;
          if (this._status === "Running") {
            this._dispatchWave(this._waveCursor, true);
          }
        },
        { kind: "next_wave" }
      );
    }
  }

  /**
   * Deterministically advances one complete wave (preserving concurrent dispatches).
   * Never auto-chains into subsequent waves.
   */
  step() {
    if (this._status === "Running") return;
    if (this._status === "Complete") return;

    this._animationsFrozen = false;

    if (this._pausedRemainingTimers.length > 0) {
      const saved = this._pausedRemainingTimers.slice();
      this._pausedRemainingTimers = [];
      let flushedItem = false;
      for (const item of saved) {
        if (item.meta && item.meta.kind === "wave_item") {
          flushedItem = true;
          item.callback();
        }
      }
      if (flushedItem) {
        this._status =
          this._waveCursor >= SIMULATION_WAVES.length &&
          this._inTransit.size === 0 &&
          !this._hasPendingDeferredWork()
            ? "Complete"
            : "Paused";
        this._emit();
        return;
      }
    }

    if (this._waveCursor >= SIMULATION_WAVES.length) {
      this._checkRunCompletion();
      this._emit();
      return;
    }

    this._status = "Paused";
    this._dispatchWave(this._waveCursor, false);
    this._emit();
  }

  /**
   * Resets run state, timers, and in-transit messages without erasing user-edited permissions.
   */
  reset() {
    this._runEpoch += 1;
    this._clearAllTimers();
    this._initRunState();
    this._emit();
  }

  replay() {
    this.reset();
    this.start();
  }

  dispose() {
    this._runEpoch += 1;
    this._clearAllTimers();
    this._listeners.clear();
  }

  getSnapshot() {
    const statuses = Object.values(this._agentStatuses);
    const activeAgents = statuses.filter(
      (s) => s === "Working" || s === "Reporting"
    ).length;
    const pausedAgents = statuses.filter(
      (s) => s === "Paused" || s === "Pausing"
    ).length;
    const stoppedAgents = statuses.filter(
      (s) => s === "Stopped" || s === "Stopping"
    ).length;
    const blockedTasks = statuses.filter((s) => s === "Blocked").length;

    let pendingMessages = 0;
    for (const q of this._deferredInbound.values()) {
      pendingMessages += q.length;
    }

    const agentStatsCopy = {};
    for (const [id, st] of Object.entries(this._agentStats)) {
      agentStatsCopy[id] = Object.freeze({
        sent: st.sent,
        received: st.received,
        pending: st.pending + (this._deferredInbound.get(id)?.length || 0),
        findings: Object.freeze(st.findings.slice()),
      });
    }

    const agentLifecycleCopy = {};
    for (const agent of this._agents) {
      const w = this._agentWork[agent.id];
      agentLifecycleCopy[agent.id] = Object.freeze({
        status: this._agentStatuses[agent.id],
        taskId: w.taskId,
        lastKnownProgress: w.lastKnownProgress,
        completedWork: Object.freeze(w.completedWork.slice()),
        pendingWork: Object.freeze(w.pendingWork.slice()),
        artifactRefs: Object.freeze(w.artifactRefs.slice()),
        validationStatus: w.validationStatus,
        contextVersionId: w.contextVersionId,
        deferredCount: this._deferredInbound.get(agent.id)?.length || 0,
        blockedBy: w.blockedBy,
        lastSummary: w.lastSummary,
      });
    }

    const connStatsCopy = {};
    for (const [id, st] of Object.entries(this._connectionStats)) {
      connStatsCopy[id] = Object.freeze({ ...st });
    }

    return Object.freeze({
      id: this._runId,
      workspace: this._workspace,
      objective: this._objective,
      mode: this.mode,
      simulated: this.simulated,
      status: this._status,
      playbackSpeed: this._playbackSpeed,
      animationsFrozen: this._animationsFrozen,
      totalScenarioEvents: TOTAL_SCENARIO_EVENTS,
      dispatchedScenarioEvents: this._dispatchedScenarioEvents,
      completedScenarioEvents: this._completedScenarioEvents,
      totalWaves: SIMULATION_WAVES.length,
      currentWave: this._waveCursor,
      policyRevision: this._policyStore.revision,
      agentStatuses: Object.freeze({ ...this._agentStatuses }),
      agentLifecycle: Object.freeze(agentLifecycleCopy),
      agentStats: Object.freeze(agentStatsCopy),
      connectionStats: Object.freeze(connStatsCopy),
      metrics: Object.freeze({
        simulated: true,
        delivered: this._metrics.delivered,
        inTransit: this._inTransit.size,
        pendingMessages,
        denied: this._metrics.denied,
        failed: this._metrics.failed,
        reused: this._metrics.reused,
        tasksCompleted: this._completedTasks.size,
        tasksTotal: this._agents.length,
        blockedTasks,
        activeAgents,
        pausedAgents,
        stoppedAgents,
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        durationMs: null,
      }),
      inTransitMessages: Object.freeze(
        Array.from(this._inTransit.values()).map((m) => Object.freeze({ ...m }))
      ),
      events: Object.freeze(this._events.slice()),
    });
  }
}
