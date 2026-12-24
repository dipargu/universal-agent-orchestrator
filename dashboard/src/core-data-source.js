/**
 * Local backend data source for the UAO Control Center.
 *
 * Connects exclusively to the host-authenticated loopback backend (`/api/*`)
 * backed by the real `TaskEngine` and `PermissionEngine`.
 * Never imported by the standalone public `demo/` bundle.
 */

import { INITIAL_AGENTS } from "./model.js";

function mapTaskEventCategory(type) {
  if (type === "task.succeeded") return "delivered";
  if (type === "task.failed") return "failed";
  if (type === "task.cancelled") return "denied";
  return "lifecycle";
}

function mapTaskEventOutcome(type, payload) {
  if (type === "task.created") return "Created";
  if (type === "task.queued") return "Queued";
  if (type === "task.started") return "Running";
  if (type === "task.succeeded") return "Succeeded";
  if (type === "task.failed") {
    return payload && payload.reason ? `Failed (${payload.reason})` : "Failed";
  }
  if (type === "task.cancelled") return "Cancelled";
  return type;
}

function formatDurationMs(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "Unknown";
  }
  return `${value.toFixed(1)} ms`;
}

export class CoreDataSource {
  /**
   * @param {{
   *   apiBase: string,
   *   authToken: string,
   *   csrfToken: string,
   *   fetchFn?: typeof fetch,
   *   pollIntervalMs?: number,
   *   setIntervalFn?: typeof setInterval,
   *   clearIntervalFn?: typeof clearInterval,
   * }} options
   */
  constructor(options) {
    this.mode = "connected";
    this.simulated = false;
    this._apiBase = (options.apiBase || "/api").replace(/\/+$/, "");
    this._authToken = options.authToken || "";
    this._csrfToken = options.csrfToken || "";
    this._fetch = options.fetchFn || ((url, init) => fetch(url, init));
    this._pollIntervalMs = options.pollIntervalMs ?? 500;
    this._setInterval = options.setIntervalFn || ((fn, ms) => setInterval(fn, ms));
    this._clearInterval = options.clearIntervalFn || ((id) => clearInterval(id));
    this._listeners = new Set();
    this._pollHandle = null;
    this._polling = false;
    this._disposed = false;
    this._connected = false;
    this._lastError = null;
    this._rawState = null;
  }

  getAgents() {
    return INITIAL_AGENTS;
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _emit() {
    const payload = {
      connected: this._connected,
      error: this._lastError,
      state: this._rawState,
      snapshot: this.getSnapshot(),
    };
    for (const listener of this._listeners) {
      try {
        listener(payload);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  _headers(isMutation) {
    const headers = {
      Authorization: `Bearer ${this._authToken}`,
    };
    if (isMutation) {
      headers["Content-Type"] = "application/json";
      headers["X-UAO-CSRF"] = this._csrfToken;
    }
    return headers;
  }

  async _request(path, options = {}) {
    const method = options.method || "GET";
    const isMutation = method !== "GET" && method !== "HEAD";
    const init = {
      method,
      headers: this._headers(isMutation),
      credentials: "same-origin",
      cache: "no-store",
    };
    if (isMutation) {
      init.body = JSON.stringify(options.body ?? {});
    }

    const res = await this._fetch(`${this._apiBase}${path}`, init);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg =
        data && data.error && typeof data.error.message === "string"
          ? data.error.message
          : `Request failed with HTTP ${res.status}`;
      const code =
        data && data.error && typeof data.error.code === "string"
          ? data.error.code
          : `http_${res.status}`;
      const err = new Error(msg);
      err.code = code;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async refresh() {
    if (this._disposed) return null;
    try {
      const state = await this._request("/state", { method: "GET" });
      this._rawState = state;
      this._connected = true;
      this._lastError = null;
      this.mode = "connected";
      this._emit();
      return state;
    } catch (err) {
      this._connected = false;
      this._lastError = err instanceof Error ? err.message : "Backend unreachable.";
      this.mode = "disconnected";
      this._emit();
      return null;
    }
  }

  startPolling() {
    if (this._disposed || this._pollHandle !== null) return;
    void this.refresh();
    this._pollHandle = this._setInterval(() => {
      if (this._polling || this._disposed) return;
      this._polling = true;
      void this.refresh().finally(() => {
        this._polling = false;
      });
    }, this._pollIntervalMs);
  }

  stopPolling() {
    if (this._pollHandle !== null) {
      this._clearInterval(this._pollHandle);
      this._pollHandle = null;
    }
  }

  async createTask({ agentId, description, priority = "normal", autoStart = false }) {
    const result = await this._request("/tasks", {
      method: "POST",
      body: { agentId, description, priority, autoStart },
    });
    await this.refresh();
    return result;
  }

  async startTask(taskId) {
    const result = await this._request(`/tasks/${encodeURIComponent(taskId)}/start`, {
      method: "POST",
      body: {},
    });
    await this.refresh();
    return result;
  }

  async cancelTask(taskId) {
    const result = await this._request(`/tasks/${encodeURIComponent(taskId)}/cancel`, {
      method: "POST",
      body: {},
    });
    await this.refresh();
    return result;
  }

  async prepareLiveSmoke() {
    return this._request("/live/smoke/prepare", {
      method: "POST",
      body: {},
    });
  }

  async runLiveSmoke({ confirmation, confirmationToken }) {
    const result = await this._request("/live/smoke", {
      method: "POST",
      body: {
        authorizeLiveExecution: true,
        confirmation,
        confirmationToken,
      },
    });
    await this.refresh();
    return result;
  }

  getState() {
    return this._rawState;
  }

  /**
   * Projects genuine TaskEngine state into the existing dashboard RunSnapshot
   * shape without fabricating inter-agent messages, progress percentages, or savings.
   */
  getSnapshot() {
    const state = this._rawState;
    const agentStatuses = {};
    for (const agent of INITIAL_AGENTS) {
      agentStatuses[agent.id] = "Waiting";
    }

    if (!state) {
      return Object.freeze({
        id: "Local Core",
        workspace: "local / TaskEngine",
        objective: "Connecting to local UAO Core...",
        mode: this._connected ? "connected" : "disconnected",
        simulated: false,
        status: "Ready",
        playbackSpeed: 1,
        animationsFrozen: true,
        totalScenarioEvents: 0,
        dispatchedScenarioEvents: 0,
        completedScenarioEvents: 0,
        totalWaves: 0,
        currentWave: 0,
        policyRevision: 1,
        agentStatuses: Object.freeze(agentStatuses),
        agentLifecycle: Object.freeze({}),
        agentStats: Object.freeze({}),
        connectionStats: Object.freeze({}),
        metrics: Object.freeze({
          simulated: false,
          delivered: 0,
          inTransit: 0,
          pendingMessages: 0,
          denied: 0,
          failed: 0,
          reused: 0,
          tasksCompleted: 0,
          tasksTotal: 0,
          blockedTasks: 0,
          activeAgents: 0,
          pausedAgents: 0,
          stoppedAgents: 0,
          inputTokens: null,
          outputTokens: null,
          costUsd: null,
          durationMs: null,
        }),
        inTransitMessages: Object.freeze([]),
        events: Object.freeze([]),
      });
    }

    const phase = state.executionState?.phase || "idle";
    agentStatuses.orchestrator = phase === "idle" ? "Ready" : "Working";

    for (const regAgent of state.agents || []) {
      agentStatuses[regAgent.id] = regAgent.enabled ? "Ready" : "Stopped";
    }

    const latestByAgent = new Map();
    for (const entry of state.tasks || []) {
      const aId = entry.task.assignedAgentId;
      if (aId) {
        latestByAgent.set(aId, entry.task);
      }
    }
    for (const [aId, latestTask] of latestByAgent.entries()) {
      if (latestTask.status === "running") {
        agentStatuses[aId] = "Working";
      } else if (latestTask.status === "queued" || latestTask.status === "pending") {
        agentStatuses[aId] = "Waiting";
      } else if (latestTask.status === "succeeded") {
        agentStatuses[aId] = "Completed";
      } else if (latestTask.status === "failed" || latestTask.status === "cancelled") {
        agentStatuses[aId] = "Failed";
      }
    }

    const events = (state.events || []).map((ev, index) => {
      const payload = ev.payload || {};
      const statusText = payload.status ? ` -> ${payload.status}` : "";
      const reasonText = payload.reason ? ` (${payload.reason})` : "";
      const taskLabel = ev.taskId || "task";
      return Object.freeze({
        id: ev.id,
        sequence: index + 1,
        timestamp: ev.timestamp,
        from: ev.agentId || "orchestrator",
        to: null,
        connectionId: null,
        category: mapTaskEventCategory(ev.type),
        type: ev.type,
        text: `${ev.type}: ${taskLabel}${statusText}${reasonText}`,
        outcome: mapTaskEventOutcome(ev.type, payload),
        findingId: null,
        summaryId: null,
        reuse: false,
        policyRevision: 1,
        messageId: null,
        rawEvent: ev,
      });
    });

    const tasks = state.tasks || [];
    const completedCount = tasks.filter((t) => t.task.status === "succeeded").length;
    const failedCount = tasks.filter((t) => t.task.status === "failed").length;
    const activeCount = tasks.filter((t) => t.task.status === "running").length;

    return Object.freeze({
      id: "Local Core",
      workspace: state.workspace || "local / TaskEngine",
      objective: "Real TaskEngine control center (single source of truth)",
      mode: this._connected ? "connected" : "disconnected",
      simulated: Boolean(state.metrics?.includesSimulations),
      status: phase === "idle" ? "Ready" : "Running",
      playbackSpeed: 1,
      animationsFrozen: true,
      totalScenarioEvents: events.length,
      dispatchedScenarioEvents: events.length,
      completedScenarioEvents: events.length,
      totalWaves: 0,
      currentWave: 0,
      policyRevision: 1,
      agentStatuses: Object.freeze(agentStatuses),
      agentLifecycle: Object.freeze({}),
      agentStats: Object.freeze({}),
      connectionStats: Object.freeze({}),
      metrics: Object.freeze({
        simulated: Boolean(state.metrics?.includesSimulations),
        delivered: completedCount,
        inTransit: activeCount,
        pendingMessages: 0,
        denied: tasks.filter((t) => t.task.status === "cancelled").length,
        failed: failedCount,
        reused: 0,
        tasksCompleted: completedCount,
        tasksTotal: tasks.length,
        blockedTasks: 0,
        activeAgents: activeCount,
        pausedAgents: 0,
        stoppedAgents: 0,
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        durationMs:
          typeof state.metrics?.summedExecutionMs === "number"
            ? state.metrics.summedExecutionMs
            : null,
      }),
      inTransitMessages: Object.freeze([]),
      events: Object.freeze(events),
    });
  }

  dispose() {
    this._disposed = true;
    this.stopPolling();
    this._listeners.clear();
  }
}

export { formatDurationMs };
