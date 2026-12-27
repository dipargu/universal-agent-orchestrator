/**
 * Central DashboardController coordinating DataSource, PolicyStore,
 * MessageAnimator, GraphView, InspectorView, MatrixView, ActivityView,
 * SummaryView, and validated local persistence.
 */

import {
  DEFAULT_PLAYBACK_SPEED,
  EXECUTION_MODES,
  INITIAL_AGENTS,
  PLAYBACK_SPEEDS,
  clearLocalState,
  getDefaultNodePositions,
  loadLocalState,
  saveLocalState,
} from "./model.js";
import { PolicyStore } from "./policy-store.js";
import { SimulatedDataSource } from "./data-source.js";
import { MessageAnimator } from "./animator.js";
import { GraphView } from "./graph-view.js";
import { InspectorView } from "./inspector-view.js";
import { MatrixView } from "./matrix-view.js";
import { ActivityView } from "./activity-view.js";
import { SummaryView } from "./summary-view.js";
import { isDefaultLayout } from "./geometry.js";

export class DashboardController {
  /**
   * @param {{
   *   root: Document | HTMLElement,
   *   policyStore?: PolicyStore,
   *   dataSource?: import('./data-source.js').SimulatedDataSource,
   *   storage?: Storage | null,
   *   requestFrame?: (cb: (ts: number) => void) => number,
   *   cancelFrame?: (id: number) => void,
   *   reducedMotion?: () => boolean,
   *   setTimeoutFn?: typeof setTimeout,
   *   clearTimeoutFn?: typeof clearTimeout,
   *   nowFn?: () => number,
   * }} options
   */
  constructor(options) {
    this._root = options.root;
    this._doc = options.root.ownerDocument || options.root;
    this._storage =
      options.storage !== undefined
        ? options.storage
        : typeof window !== "undefined" && window.localStorage
          ? window.localStorage
          : null;

    this._reducedMotion =
      options.reducedMotion ||
      (() =>
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    const persisted = loadLocalState(this._storage);

    this.policyStore =
      options.policyStore ||
      new PolicyStore({
        initialRoutes: persisted?.routes,
        simulated: true,
      });

    this.dataSource =
      options.dataSource ||
      new SimulatedDataSource(this.policyStore, {
        setTimeoutFn: options.setTimeoutFn,
        clearTimeoutFn: options.clearTimeoutFn,
        nowFn: options.nowFn,
        reducedMotion: this._reducedMotion,
        playbackSpeed: persisted?.playbackSpeed || DEFAULT_PLAYBACK_SPEED,
      });

    this._agents = this.dataSource.getAgents();
    this._agentNamesById = Object.fromEntries(
      this._agents.map((a) => [a.id, a.name])
    );

    this._nodePositions =
      persisted?.nodePositions || getDefaultNodePositions();
    this._zoom = persisted?.zoom || 1;
    this._filterMode = persisted?.filterMode || "all";
    this._activityFilter = "all";
    this._activeTab = "graph";
    this._selection = { type: "agent", id: "orchestrator" };

    this._refs = this._queryRefs();
    this._initViews(options);
    this._bindControls();

    this._unsubData = this.dataSource.subscribe((snap) => this._onSnapshot(snap));
    this._unsubPolicy = this.policyStore.subscribe((rev) =>
      this._onPolicyChanged(rev)
    );

    // Apply restored zoom & initial render
    this._zoom = this.graphView.setZoom(this._zoom);
    this._syncZoomLabel();
    this._renderAll(this.dataSource.getSnapshot());
  }

  _byId(id) {
    return this._root.getElementById
      ? this._root.getElementById(id)
      : this._root.querySelector(`#${id}`);
  }

  _queryRefs() {
    return {
      brandHomeBtn: this._byId("brandHomeBtn"),
      workspaceLabel: this._byId("workspaceLabel"),
      modeIndicator: this._byId("modeIndicator"),
      modeDot: this._byId("modeDot"),
      modeLabel: this._byId("modeLabel"),
      runObjective: this._byId("runObjective"),
      runLabel: this._byId("runLabel"),
      resetBtn: this._byId("reset"),
      stepBtn: this._byId("step"),
      playBtn: this._byId("play"),
      speedControlsEl: this._byId("speedControls"),
      editConnectionsBtn: this._byId("editConnections"),
      activeOnlyInput: this._byId("activeOnly"),
      recentOnlyInput: this._byId("recentOnly"),
      graphFiltersWrap: this._byId("graphFiltersWrap"),
      zoomControlsWrap: this._byId("zoomControlsWrap"),
      zoomOutBtn: this._byId("zoomOut"),
      zoomInBtn: this._byId("zoomIn"),
      zoomResetBtn: this._byId("zoomReset"),
      resetLayoutBtn: this._byId("resetLayout"),
      graphTab: this._byId("graphTab"),
      matrixTab: this._byId("matrixTab"),
      graphViewEl: this._byId("graphView"),
      matrixViewEl: this._byId("matrixView"),
      matrixToolbarEl: this._byId("matrixToolbar"),
      matrixTableEl: this._byId("matrixTable"),
      svgEl: this._byId("network"),
      edgesLayerEl: this._byId("edges"),
      messagesLayerEl: this._byId("messages"),
      nodesLayerEl: this._byId("nodes"),
      inspectTypeEl: this._byId("inspectType"),
      inspectorBodyEl: this._byId("inspector"),
      eventListEl: this._byId("eventList"),
      eventCountEl: this._byId("eventCount"),
      activityFiltersEl: this._byId("activityFilters"),
      summaryModeEl: this._byId("summaryMode"),
      deliveredEl: this._byId("delivered"),
      inTransitEl: this._byId("inTransit"),
      pendingMessagesEl: this._byId("pendingMessages"),
      deniedEl: this._byId("denied"),
      reusedEl: this._byId("reused"),
      tasksCompletedEl: this._byId("tasksCompleted"),
      blockedTasksEl: this._byId("blockedTasks"),
      activeAgentsEl: this._byId("activeAgents"),
      pausedStoppedAgentsEl: this._byId("pausedStoppedAgents"),
      tokensCostEl: this._byId("tokensCost"),
      progressBarEl: this._byId("progress"),
      progressTextEl: this._byId("progressText"),
      footerStatusEl: this._byId("footerStatus"),
      footerPolicyEl: this._byId("footerPolicy"),
    };
  }

  _initViews(options) {
    this.graphView = new GraphView({
      svgEl: this._refs.svgEl,
      edgesLayerEl: this._refs.edgesLayerEl,
      nodesLayerEl: this._refs.nodesLayerEl,
      agents: this._agents,
      nodePositions: this._nodePositions,
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onNodeMove: (agentId, pos) => {
        this._nodePositions[agentId] = pos;
        this._persistState();
        this._renderGraphOnly(this.dataSource.getSnapshot());
        this.animator.refreshGeometry();
        this._syncLayoutResetButton();
      },
    });

    this.animator = new MessageAnimator({
      layerEl: this._refs.messagesLayerEl,
      documentObj: this._doc,
      getRouteGeometry: (connId) => this.graphView.getRouteGeometry(connId),
      onMessageComplete: (msgId) => this.dataSource.completeMessage(msgId),
      requestFrame: options.requestFrame,
      cancelFrame: options.cancelFrame,
      reducedMotion: this._reducedMotion,
    });

    this.inspectorView = new InspectorView({
      bodyEl: this._refs.inspectorBodyEl,
      typeLabelEl: this._refs.inspectTypeEl,
      agents: this._agents,
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onOpenAddConnection: (seedAgentId) =>
        this.openAddConnection(seedAgentId),
      onStageRoute: (from, to, allowed) =>
        this.policyStore.stageRoute(from, to, allowed),
      onApplyPending: (pauseFirst) => this.applyPolicyChanges(pauseFirst),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
      onPauseAgent: (agentId) => this.dataSource.pauseAgent(agentId),
      onResumeAgent: (agentId) => this.dataSource.resumeAgent(agentId),
      onStopAgent: (agentId) => this.dataSource.stopAgent(agentId),
    });

    this.matrixView = new MatrixView({
      containerEl: this._refs.matrixTableEl,
      toolbarEl: this._refs.matrixToolbarEl,
      agents: this._agents,
      onToggleCell: (from, to, nextAllowed) =>
        this.policyStore.stageRoute(from, to, nextAllowed),
      onInspectPair: (connId) => this.select("connection", connId),
      onApplyPending: (pauseFirst) => this.applyPolicyChanges(pauseFirst),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
      onPauseAgent: (agentId) => this.dataSource.pauseAgent(agentId),
      onResumeAgent: (agentId) => this.dataSource.resumeAgent(agentId),
      onStopAgent: (agentId) => this.dataSource.stopAgent(agentId),
    });

    this.activityView = new ActivityView({
      listEl: this._refs.eventListEl,
      countEl: this._refs.eventCountEl,
      filtersEl: this._refs.activityFiltersEl,
      agents: this._agents,
      onSelectEvent: (eventId) => this.select("event", eventId),
      onFilterChange: (filter) => {
        this._activityFilter = filter;
        this._renderActivity(this.dataSource.getSnapshot());
      },
    });

    this.summaryView = new SummaryView({
      modeBadgeEl: this._refs.summaryModeEl,
      deliveredEl: this._refs.deliveredEl,
      inTransitEl: this._refs.inTransitEl,
      pendingMessagesEl: this._refs.pendingMessagesEl,
      deniedEl: this._refs.deniedEl,
      reusedEl: this._refs.reusedEl,
      tasksCompletedEl: this._refs.tasksCompletedEl,
      blockedTasksEl: this._refs.blockedTasksEl,
      activeAgentsEl: this._refs.activeAgentsEl,
      pausedStoppedAgentsEl: this._refs.pausedStoppedAgentsEl,
      tokensCostEl: this._refs.tokensCostEl,
      progressBarEl: this._refs.progressBarEl,
      progressTextEl: this._refs.progressTextEl,
    });
  }

  _bindControls() {
    this._refs.brandHomeBtn?.addEventListener("click", () => {
      this.setTab("graph");
    });

    this._refs.playBtn.addEventListener("click", () => {
      const snap = this.dataSource.getSnapshot();
      if (snap.status === "Running") {
        this.dataSource.pause();
      } else if (snap.status === "Paused") {
        this.dataSource.resume();
      } else if (snap.status === "Complete") {
        this.dataSource.replay();
      } else {
        this.dataSource.start();
      }
    });

    this._refs.stepBtn.addEventListener("click", () => {
      this.dataSource.step();
    });

    this._refs.resetBtn.addEventListener("click", () => {
      this.animator.clear();
      this.dataSource.reset();
    });

    if (this._refs.speedControlsEl) {
      const speedBtns = this._refs.speedControlsEl.querySelectorAll(
        "button[data-speed]"
      );
      for (const btn of speedBtns) {
        btn.addEventListener("click", () => {
          const val = Number(btn.getAttribute("data-speed"));
          if (PLAYBACK_SPEEDS.includes(val)) {
            this.setPlaybackSpeed(val);
          }
        });
      }
    }

    this._refs.editConnectionsBtn.addEventListener("click", () => {
      if (this._selection.type === "add_connection") {
        this.select("agent", "orchestrator");
      } else {
        this.openAddConnection();
      }
    });

    this._refs.activeOnlyInput.addEventListener("change", () => {
      if (this._refs.activeOnlyInput.checked) {
        this._filterMode = "active";
        this._refs.recentOnlyInput.checked = false;
      } else {
        this._filterMode = this._refs.recentOnlyInput.checked ? "recent" : "all";
      }
      this._persistState();
      this._renderGraphOnly(this.dataSource.getSnapshot());
    });

    this._refs.recentOnlyInput.addEventListener("change", () => {
      if (this._refs.recentOnlyInput.checked) {
        this._filterMode = "recent";
        this._refs.activeOnlyInput.checked = false;
      } else {
        this._filterMode = this._refs.activeOnlyInput.checked ? "active" : "all";
      }
      this._persistState();
      this._renderGraphOnly(this.dataSource.getSnapshot());
    });

    this._refs.graphTab.addEventListener("click", () => this.setTab("graph"));
    this._refs.matrixTab.addEventListener("click", () => this.setTab("matrix"));

    this._refs.zoomInBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom + 0.15);
      this._syncZoomLabel();
      this._persistState();
    });

    this._refs.zoomOutBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom - 0.15);
      this._syncZoomLabel();
      this._persistState();
    });

    this._refs.zoomResetBtn.addEventListener("click", () => {
      this._zoom = this.graphView.fitToView();
      this._syncZoomLabel();
      this._persistState();
    });

    this._refs.resetLayoutBtn.addEventListener("click", () => {
      this._nodePositions = getDefaultNodePositions();
      this.graphView.setNodePositions(this._nodePositions);
      this._zoom = this.graphView.fitToView();
      this._syncZoomLabel();
      this._syncLayoutResetButton();
      this._persistState();
      this._renderGraphOnly(this.dataSource.getSnapshot());
      this.animator.refreshGeometry();
    });
  }

  setPlaybackSpeed(speed) {
    if (!PLAYBACK_SPEEDS.includes(speed)) return;
    this.dataSource.setPlaybackSpeed(speed);
    this.animator.setSpeed(speed);
    this._persistState();
  }

  _persistState() {
    saveLocalState(this._storage, {
      routes: this.policyStore.exportRoutes(),
      zoom: this._zoom,
      filterMode: this._filterMode,
      playbackSpeed: this.dataSource.getPlaybackSpeed(),
      nodePositions: this._nodePositions,
    });
  }

  _syncZoomLabel() {
    this._refs.zoomResetBtn.textContent = `${Math.round(this._zoom * 100)}%`;
    this._refs.zoomResetBtn.title = "Fit graph to view (100%)";
  }

  _syncLayoutResetButton() {
    const moved = !isDefaultLayout(this._nodePositions);
    this._refs.resetLayoutBtn.classList.toggle("hidden", !moved);
  }

  select(type, id) {
    this._selection = { type, id };
    const snap = this.dataSource.getSnapshot();
    this._renderGraphOnly(snap);
    this.inspectorView.render({
      selection: this._selection,
      snapshot: snap,
      policyStore: this.policyStore,
    });
    this._renderActivity(snap);
    this._syncEditButton();
  }

  openAddConnection(seedAgentId = null) {
    this._selection = { type: "add_connection", seedAgentId };
    const snap = this.dataSource.getSnapshot();
    this._renderGraphOnly(snap);
    this.inspectorView.render({
      selection: this._selection,
      snapshot: snap,
      policyStore: this.policyStore,
    });
    this._syncEditButton();
  }

  setTab(tab) {
    const isMatrix = tab === "matrix";
    this._activeTab = isMatrix ? "matrix" : "graph";
    this._refs.graphViewEl.classList.toggle("hidden", isMatrix);
    this._refs.matrixViewEl.classList.toggle("hidden", !isMatrix);
    this._refs.graphFiltersWrap.classList.toggle("hidden", isMatrix);
    this._refs.zoomControlsWrap.classList.toggle("hidden", isMatrix);
    this._refs.graphTab.setAttribute("aria-pressed", String(!isMatrix));
    this._refs.matrixTab.setAttribute("aria-pressed", String(isMatrix));
  }

  applyPolicyChanges(pauseFirst = false) {
    if (pauseFirst && this.dataSource.getSnapshot().status === "Running") {
      this.dataSource.pause();
    }
    const revisionRecord = this.policyStore.applyPending(this._agentNamesById);
    if (revisionRecord) {
      this._persistState();
      this.dataSource.notifyPolicyRevision(revisionRecord);
    }
  }

  cancelPolicyChanges() {
    this.policyStore.cancelPending();
  }

  resetPermissionsToDefaults() {
    if (this.dataSource.getSnapshot().status === "Running") {
      this.dataSource.pause();
    }
    const revisionRecord = this.policyStore.resetToDefaults();
    clearLocalState(this._storage);
    this._persistState();
    if (revisionRecord) {
      this.dataSource.notifyPolicyRevision(revisionRecord);
    } else {
      this._renderAll(this.dataSource.getSnapshot());
    }
  }

  _onPolicyChanged(_revisionRecord) {
    const snap = this.dataSource.getSnapshot();
    this._renderGraphOnly(snap);
    this.matrixView.render({ policyStore: this.policyStore, snapshot: snap });
    this.inspectorView.render({
      selection: this._selection,
      snapshot: snap,
      policyStore: this.policyStore,
    });
    this._refs.footerPolicyEl.textContent = `Policy v${this.policyStore.revision} · ${this.policyStore.getDirectedPermissionCount()} directed routes`;
  }

  _onSnapshot(snapshot) {
    this._renderAll(snapshot);
  }

  _getPendingPairIds() {
    const ids = new Set();
    for (const ch of this.policyStore.getPendingChanges()) {
      const conn = this.policyStore.getConnectionForPair(ch.from, ch.to);
      if (conn) ids.add(conn.id);
    }
    return ids;
  }

  _renderGraphOnly(snapshot) {
    const connections = this.policyStore.getVisibleConnections();
    const activeConnectionIds = new Set(
      snapshot.inTransitMessages
        .map((m) => m.connectionId)
        .filter(Boolean)
    );

    const latestSeq = snapshot.events.length > 0 ? snapshot.events.at(-1).sequence : 0;
    const recentConnectionIds = new Set();
    for (const [connId, st] of Object.entries(snapshot.connectionStats)) {
      if (st.inTransit > 0 || (st.lastActiveSeq > 0 && latestSeq - st.lastActiveSeq <= 6)) {
        recentConnectionIds.add(connId);
      }
    }

    this._refs.activeOnlyInput.checked = this._filterMode === "active";
    this._refs.recentOnlyInput.checked = this._filterMode === "recent";

    this.graphView.render({
      connections,
      selection: this._selection,
      agentStatuses: snapshot.agentStatuses,
      activeConnectionIds,
      recentConnectionIds,
      filterMode: this._filterMode,
      pendingPairIds: this._getPendingPairIds(),
    });
  }

  _renderActivity(snapshot) {
    const selectedEventId =
      this._selection.type === "event" ? this._selection.id : null;
    this.activityView.render({
      events: snapshot.events,
      filter: this._activityFilter,
      selectedEventId,
    });
  }

  _syncEditButton() {
    const active = this._selection.type === "add_connection";
    this._refs.editConnectionsBtn.setAttribute("aria-pressed", String(active));
  }

  _renderAll(snapshot) {
    // Topbar & heading
    const modeInfo =
      EXECUTION_MODES[snapshot.mode] || EXECUTION_MODES.local_simulation;
    this._refs.workspaceLabel.textContent = snapshot.workspace;
    this._refs.modeLabel.textContent = modeInfo.label;
    this._refs.modeIndicator.setAttribute("data-mode", modeInfo.id);
    this._refs.modeDot.setAttribute("data-tone", modeInfo.tone);

    this._refs.runObjective.textContent = snapshot.objective;
    this._refs.runLabel.textContent = `${snapshot.id} · ${snapshot.status}`;

    // Primary playback control
    const isRunning = snapshot.status === "Running";
    const isComplete = snapshot.status === "Complete";
    const isPaused = snapshot.status === "Paused";
    const playLabel = isRunning
      ? "Pause"
      : isComplete
        ? "Replay"
        : isPaused
          ? "Continue"
          : "Start demo";
    const playSpan = this._refs.playBtn.querySelector("span");
    const playIconPath = this._refs.playBtn.querySelector("path");
    if (playSpan) playSpan.textContent = playLabel;
    if (playIconPath) {
      playIconPath.setAttribute(
        "d",
        isRunning ? "M5 3v10M11 3v10" : "m5 3 8 5-8 5z"
      );
    }
    this._refs.stepBtn.disabled = isRunning || isComplete;

    // Graph must render BEFORE animator syncs so newly added edges have geometry ready.
    this._renderGraphOnly(snapshot);
    this.animator.setSpeed(snapshot.playbackSpeed || DEFAULT_PLAYBACK_SPEED);
    this.animator.syncMessages(
      snapshot.inTransitMessages,
      Boolean(snapshot.animationsFrozen)
    );

    if (this._refs.speedControlsEl) {
      const currentSpeed = snapshot.playbackSpeed || DEFAULT_PLAYBACK_SPEED;
      const speedBtns = this._refs.speedControlsEl.querySelectorAll(
        "button[data-speed]"
      );
      for (const btn of speedBtns) {
        const active = Number(btn.getAttribute("data-speed")) === currentSpeed;
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    // Synchronize inspector, matrix, activity, summary, and footer.
    this.inspectorView.render({
      selection: this._selection,
      snapshot,
      policyStore: this.policyStore,
    });
    this.matrixView.render({
      policyStore: this.policyStore,
      snapshot,
    });
    this._renderActivity(snapshot);
    this.summaryView.render(snapshot);
    this._syncLayoutResetButton();
    this._syncEditButton();

    this._refs.footerStatusEl.textContent = snapshot.simulated
      ? "Local simulation · No real providers, credentials or repository access"
      : "Live mode · Authorized core observation";
    this._refs.footerPolicyEl.textContent = `Policy v${snapshot.policyRevision} · ${this.policyStore.getDirectedPermissionCount()} directed routes`;
  }

  dispose() {
    if (this._unsubData) this._unsubData();
    if (this._unsubPolicy) this._unsubPolicy();
    this.animator.dispose();
    this.dataSource.dispose();
  }
}
