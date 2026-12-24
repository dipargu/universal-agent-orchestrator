/**
 * Local Control Center bootstrap for the UAO dashboard.
 *
 * Loaded ONLY when served by the host-authenticated local Control Center backend
 * (`#uao-local-config` present). Reuses GraphView and ActivityView while exposing
 * genuine TaskEngine task creation, execution, cancellation, results, and telemetry.
 */

import { createEl } from "./dom-utils.js";
import { INITIAL_AGENTS, getDefaultNodePositions } from "./model.js";
import { PolicyStore } from "./policy-store.js";
import { GraphView } from "./graph-view.js";
import { ActivityView } from "./activity-view.js";
import { CoreDataSource, formatDurationMs } from "./core-data-source.js";

function addFact(doc, dl, label, value, valueClass = "") {
  const row = createEl(doc, "div", "fact");
  row.append(
    createEl(doc, "dt", "", label),
    createEl(doc, "dd", valueClass, value)
  );
  dl.appendChild(row);
}

function formatUsage(telemetry) {
  if (!telemetry) return "Unknown";
  if (telemetry.usage === "unknown") {
    return `Unknown (${telemetry.usageSource || "unknown"})`;
  }
  const total = telemetry.usage.inputTokens + telemetry.usage.outputTokens;
  return `${total} tok (${telemetry.usage.inputTokens} in / ${telemetry.usage.outputTokens} out · ${telemetry.usageSource})`;
}

function formatCost(cost) {
  if (!cost || cost === "unknown") return "Unknown";
  if (cost.kind === "confirmed-zero") return "0 (confirmed)";
  return `${cost.amount} ${cost.currency} (${cost.kind})`;
}

function formatQuota(quota) {
  if (!quota || quota === "unknown") return "Unknown";
  if (quota.kind === "exhausted") return "Exhausted";
  return `${quota.remaining} ${quota.unit}`;
}

export class LocalControlCenterApp {
  constructor(options) {
    this._doc = options.root.ownerDocument || options.root;
    this._root = options.root;
    this._dataSource = options.dataSource;
    this._policyStore = new PolicyStore({ simulated: false });
    this._nodePositions = getDefaultNodePositions();
    this._selection = { type: "agent", id: "orchestrator" };
    this._activityFilter = "all";
    this._busyAction = false;
    this._errorMessage = "";
    this._selectedAgentInput = "";
    this._liveConfirm = null;
    this._liveConfirmChecked = false;
    this._liveConfirmText = "";
    this._liveSubmitting = false;

    this._refs = this._queryRefs();
    this._configureLocalChrome();
    this._buildControlPanel();
    this._initViews();

    this._unsub = this._dataSource.subscribe((payload) => {
      this._render(payload);
    });
    this._dataSource.startPolling();
  }

  _byId(id) {
    return this._root.getElementById
      ? this._root.getElementById(id)
      : this._root.querySelector(`#${id}`);
  }

  _queryRefs() {
    return {
      workspaceLabel: this._byId("workspaceLabel"),
      modeIndicator: this._byId("modeIndicator"),
      modeDot: this._byId("modeDot"),
      modeLabel: this._byId("modeLabel"),
      runObjective: this._byId("runObjective"),
      runLabel: this._byId("runLabel"),
      speedControls: this._byId("speedControls"),
      editConnections: this._byId("editConnections"),
      resetBtn: this._byId("reset"),
      stepBtn: this._byId("step"),
      playBtn: this._byId("play"),
      graphTab: this._byId("graphTab"),
      matrixTab: this._byId("matrixTab"),
      graphFiltersWrap: this._byId("graphFiltersWrap"),
      svgEl: this._byId("network"),
      edgesLayerEl: this._byId("edges"),
      nodesLayerEl: this._byId("nodes"),
      inspectTypeEl: this._byId("inspectType"),
      inspectorBodyEl: this._byId("inspector"),
      eventListEl: this._byId("eventList"),
      eventCountEl: this._byId("eventCount"),
      activityFiltersEl: this._byId("activityFilters"),
      summaryModeEl: this._byId("summaryMode"),
      summaryPanelBody: this._root.querySelector(".summary-body"),
      footerStatusEl: this._byId("footerStatus"),
      footerPolicyEl: this._byId("footerPolicy"),
      mainEl: this._root.querySelector("main"),
      workspaceEl: this._root.querySelector(".workspace"),
    };
  }

  _configureLocalChrome() {
    // Hide demo-only playback and route-editing controls so unsupported features are never faked.
    for (const el of [
      this._refs.speedControls,
      this._refs.editConnections,
      this._refs.resetBtn,
      this._refs.stepBtn,
      this._refs.graphFiltersWrap,
    ]) {
      if (el) el.classList.add("hidden");
    }

    // Repurpose primary header button as manual Refresh.
    if (this._refs.playBtn) {
      this._refs.playBtn.classList.remove("primary");
      const span = this._refs.playBtn.querySelector("span");
      if (span) span.textContent = "Refresh";
      this._refs.playBtn.addEventListener("click", () => {
        void this._dataSource.refresh();
      });
    }

    // Disable simulated permissions matrix editor in local mode.
    if (this._refs.matrixTab) {
      this._refs.matrixTab.disabled = true;
      this._refs.matrixTab.title =
        "Permissions are enforced by backend PermissionEngine (not editable from UI in 0.7-A)";
    }

    // Update graph note honestly.
    const graphNote = this._root.querySelector(".graph-note");
    if (graphNote) {
      graphNote.textContent =
        "LOCAL mode: node statuses reflect real TaskEngine execution. Inter-agent message animation is disabled (not fabricated).";
    }
  }

  _buildControlPanel() {
    const panel = createEl(this._doc, "section", "panel local-control-panel");
    panel.setAttribute("aria-label", "Local Core task control");

    const head = createEl(this._doc, "div", "panel-head");
    head.appendChild(createEl(this._doc, "h2", "", "Task Control (Real TaskEngine)"));
    this._providerStripEl = createEl(this._doc, "span", "small mono muted", "Loading providers...");
    head.appendChild(this._providerStripEl);
    panel.appendChild(head);

    const body = createEl(this._doc, "div", "local-control-body");

    // Task creation form
    const form = createEl(this._doc, "form", "local-task-form");
    form.id = "localTaskForm";

    const agentWrap = createEl(this._doc, "label", "local-field");
    agentWrap.appendChild(createEl(this._doc, "span", "small muted", "Agent"));
    this._agentSelectEl = createEl(this._doc, "select");
    this._agentSelectEl.id = "localAgentSelect";
    this._agentSelectEl.addEventListener("change", () => {
      this._selectedAgentInput = this._agentSelectEl.value;
    });
    agentWrap.appendChild(this._agentSelectEl);

    const priorityWrap = createEl(this._doc, "label", "local-field local-field-sm");
    priorityWrap.appendChild(createEl(this._doc, "span", "small muted", "Priority"));
    this._prioritySelectEl = createEl(this._doc, "select");
    this._prioritySelectEl.id = "localPrioritySelect";
    for (const p of ["normal", "high", "low"]) {
      const opt = createEl(this._doc, "option", "", p);
      opt.value = p;
      this._prioritySelectEl.appendChild(opt);
    }
    priorityWrap.appendChild(this._prioritySelectEl);

    const descWrap = createEl(this._doc, "label", "local-field local-field-grow");
    descWrap.appendChild(createEl(this._doc, "span", "small muted", "Task description"));
    this._descInputEl = createEl(this._doc, "input");
    this._descInputEl.type = "text";
    this._descInputEl.id = "localTaskDescription";
    this._descInputEl.placeholder = "Describe a task to submit to TaskEngine...";
    this._descInputEl.maxLength = 2000;
    descWrap.appendChild(this._descInputEl);

    const actions = createEl(this._doc, "div", "local-form-actions");
    this._createBtnEl = createEl(this._doc, "button", "", "Queue task");
    this._createBtnEl.type = "button";
    this._createBtnEl.id = "localCreateTaskBtn";
    this._createBtnEl.addEventListener("click", () => {
      void this._submitTask(false);
    });

    this._createAndRunBtnEl = createEl(this._doc, "button", "primary", "Create & run");
    this._createAndRunBtnEl.type = "submit";
    this._createAndRunBtnEl.id = "localCreateAndRunBtn";

    actions.append(this._createBtnEl, this._createAndRunBtnEl);
    form.append(agentWrap, priorityWrap, descWrap, actions);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void this._submitTask(true);
    });
    body.appendChild(form);

    // Inline error banner
    this._errorBannerEl = createEl(this._doc, "div", "local-error-banner hidden");
    this._errorBannerEl.id = "localErrorBanner";
    body.appendChild(this._errorBannerEl);

    // Tasks list
    const tasksHead = createEl(this._doc, "div", "local-subhead");
    tasksHead.appendChild(createEl(this._doc, "span", "section-label", "Tasks & results"));
    this._engineSlotEl = createEl(this._doc, "span", "small mono muted", "Slot: idle");
    tasksHead.appendChild(this._engineSlotEl);
    body.appendChild(tasksHead);

    this._taskListEl = createEl(this._doc, "div", "local-task-list");
    this._taskListEl.id = "localTaskList";
    body.appendChild(this._taskListEl);

    // Live Antigravity smoke control section
    this._liveBannerEl = createEl(this._doc, "div", "local-live-box");
    this._liveBannerEl.id = "localLiveStatus";
    body.appendChild(this._liveBannerEl);

    panel.appendChild(body);
    if (this._refs.mainEl && this._refs.workspaceEl) {
      this._refs.mainEl.insertBefore(panel, this._refs.workspaceEl);
    }
  }

  _initViews() {
    this.graphView = new GraphView({
      svgEl: this._refs.svgEl,
      edgesLayerEl: this._refs.edgesLayerEl,
      nodesLayerEl: this._refs.nodesLayerEl,
      agents: INITIAL_AGENTS,
      nodePositions: this._nodePositions,
      onSelectAgent: (id) => {
        this._selection = { type: "agent", id };
        this._renderCurrent();
      },
      onSelectConnection: () => {
        // Connection editing is disabled in local mode.
      },
      onNodeMove: (agentId, pos) => {
        this._nodePositions[agentId] = pos;
        this._renderCurrent();
      },
    });

    this.activityView = new ActivityView({
      listEl: this._refs.eventListEl,
      countEl: this._refs.eventCountEl,
      filtersEl: this._refs.activityFiltersEl,
      agents: INITIAL_AGENTS,
      onSelectEvent: (eventId) => {
        this._selection = { type: "event", id: eventId };
        this._renderCurrent();
      },
      onFilterChange: (filter) => {
        this._activityFilter = filter;
        this._renderCurrent();
      },
    });
  }

  _setError(msg) {
    this._errorMessage = msg || "";
    if (!this._errorMessage) {
      this._errorBannerEl.classList.add("hidden");
      this._errorBannerEl.textContent = "";
    } else {
      this._errorBannerEl.classList.remove("hidden");
      this._errorBannerEl.textContent = this._errorMessage;
    }
  }

  async _submitTask(autoStart) {
    if (this._busyAction) return;
    const agentId = this._agentSelectEl.value;
    const description = this._descInputEl.value.trim();
    const priority = this._prioritySelectEl.value || "normal";

    if (!agentId) {
      this._setError("Select an available agent first.");
      return;
    }
    if (!description) {
      this._setError("Enter a task description.");
      return;
    }

    this._busyAction = true;
    this._setError("");
    try {
      const res = await this._dataSource.createTask({
        agentId,
        description,
        priority,
        autoStart,
      });
      this._descInputEl.value = "";
      if (res && res.task && res.task.id) {
        this._selection = { type: "task", id: res.task.id };
      }
      this._renderCurrent();
    } catch (err) {
      this._setError(err instanceof Error ? err.message : "Failed to create task.");
      void this._dataSource.refresh();
    } finally {
      this._busyAction = false;
    }
  }

  async _prepareLiveSmoke() {
    if (this._busyAction || this._liveSubmitting) return;
    this._liveSubmitting = true;
    this._setError("");
    try {
      const prepared = await this._dataSource.prepareLiveSmoke();
      this._liveConfirm = prepared;
      this._liveConfirmChecked = false;
      this._liveConfirmText = "";
      this._renderCurrent();
    } catch (err) {
      this._liveConfirm = null;
      this._setError(
        err instanceof Error ? err.message : "Failed to prepare live execution confirmation."
      );
      void this._dataSource.refresh();
    } finally {
      this._liveSubmitting = false;
    }
  }

  _cancelLiveConfirm() {
    this._liveConfirm = null;
    this._liveConfirmChecked = false;
    this._liveConfirmText = "";
    this._renderCurrent();
  }

  async _executeLiveSmoke() {
    if (this._busyAction || this._liveSubmitting || !this._liveConfirm) return;
    const token = this._liveConfirm.confirmationToken;
    const confirmation = this._liveConfirmText.trim();
    const expected = this._liveConfirm.requiredConfirmation;
    if (!this._liveConfirmChecked || confirmation !== expected) {
      this._setError(`Check confirmation and type ${expected} to authorize one live run.`);
      return;
    }

    // Consume client-side confirmation state immediately so it cannot be reused or double-submitted.
    this._liveConfirm = null;
    this._liveConfirmChecked = false;
    this._liveConfirmText = "";
    this._liveSubmitting = true;
    this._setError("");
    this._renderCurrent();

    try {
      const res = await this._dataSource.runLiveSmoke({
        confirmation,
        confirmationToken: token,
      });
      if (res && res.task && res.task.id) {
        this._selection = { type: "task", id: res.task.id };
      }
      this._renderCurrent();
    } catch (err) {
      this._setError(
        err instanceof Error ? err.message : "Live Antigravity execution failed."
      );
      void this._dataSource.refresh();
    } finally {
      this._liveSubmitting = false;
      this._renderCurrent();
    }
  }

  async _startTask(taskId) {
    if (this._busyAction) return;
    this._busyAction = true;
    this._setError("");
    try {
      await this._dataSource.startTask(taskId);
      this._selection = { type: "task", id: taskId };
      this._renderCurrent();
    } catch (err) {
      this._setError(err instanceof Error ? err.message : "Failed to start task.");
    } finally {
      this._busyAction = false;
    }
  }

  async _cancelTask(taskId) {
    if (this._busyAction) return;
    this._busyAction = true;
    this._setError("");
    try {
      await this._dataSource.cancelTask(taskId);
      this._selection = { type: "task", id: taskId };
      this._renderCurrent();
    } catch (err) {
      this._setError(err instanceof Error ? err.message : "Failed to cancel task.");
    } finally {
      this._busyAction = false;
    }
  }

  _renderCurrent() {
    this._render({
      connected: this._dataSource.mode === "connected",
      error: null,
      state: this._dataSource.getState(),
      snapshot: this._dataSource.getSnapshot(),
    });
  }

  _render(payload) {
    const { connected, error, state, snapshot } = payload;
    if (error) {
      this._setError(`Backend connection error: ${error}`);
    }

    // Topbar & heading
    this._refs.workspaceLabel.textContent = snapshot.workspace;
    this._refs.modeLabel.textContent = connected
      ? "Local Core"
      : "Disconnected";
    this._refs.modeIndicator.setAttribute(
      "data-mode",
      connected ? "connected" : "disconnected"
    );
    this._refs.modeDot.setAttribute("data-tone", connected ? "good" : "bad");
    this._refs.runObjective.textContent = snapshot.objective;
    this._refs.runLabel.textContent = state
      ? `Slot: ${state.executionState.phase} · ${(state.tasks || []).length} tasks`
      : "Connecting...";

    // Graph (real agent statuses, no fabricated messages)
    this.graphView.render({
      connections: this._policyStore.getVisibleConnections(),
      selection:
        this._selection.type === "agent"
          ? this._selection
          : { type: "none", id: null },
      agentStatuses: snapshot.agentStatuses,
      activeConnectionIds: new Set(),
      recentConnectionIds: new Set(),
      filterMode: "all",
      pendingPairIds: new Set(),
    });

    // Activity log (real TaskEngine lifecycle events)
    this.activityView.render({
      events: snapshot.events,
      filter: this._activityFilter,
      selectedEventId:
        this._selection.type === "event" ? this._selection.id : null,
    });

    if (state) {
      this._renderProvidersAndAgents(state);
      this._renderTasks(state);
      this._renderLiveStatus(state.liveCapability, state.executionState);
      this._renderInspector(state, snapshot);
      this._renderSummary(state);
      this._refs.footerStatusEl.textContent =
        "LOCAL mode · Real TaskEngine + PermissionEngine · Simulated and real providers are explicitly labelled";
      this._refs.footerPolicyEl.textContent = `Providers: ${state.providers.length} · Agents: ${state.agents.length}`;
    }
  }

  _renderProvidersAndAgents(state) {
    const provById = new Map(state.providers.map((p) => [p.id, p]));
    const summaryParts = state.providers.map(
      (p) => `${p.name} [${p.provenance === "simulated" ? "Simulated" : "Real"}]`
    );
    this._providerStripEl.textContent =
      summaryParts.length > 0 ? summaryParts.join(" · ") : "No providers registered";

    const regularAgents = state.agents.filter(
      (a) => a.id !== "antigravity-live-smoke"
    );
    const currentValue = this._selectedAgentInput || this._agentSelectEl.value;
    this._agentSelectEl.replaceChildren();
    for (const agent of regularAgents) {
      const prov = provById.get(agent.providerId);
      const provTag = prov?.provenance === "simulated" ? "Simulated" : "Real";
      const opt = createEl(
        this._doc,
        "option",
        "",
        `${agent.name} (${agent.id} · ${agent.providerId} [${provTag}])`
      );
      opt.value = agent.id;
      opt.disabled = !agent.enabled;
      this._agentSelectEl.appendChild(opt);
    }
    if (
      currentValue &&
      regularAgents.some((a) => a.id === currentValue && a.enabled)
    ) {
      this._agentSelectEl.value = currentValue;
    } else if (regularAgents.length > 0) {
      const firstEnabled = regularAgents.find((a) => a.enabled) || regularAgents[0];
      this._agentSelectEl.value = firstEnabled.id;
      this._selectedAgentInput = firstEnabled.id;
    }

    const slot = state.executionState;
    this._engineSlotEl.textContent = `Slot: ${slot.phase}${slot.taskId ? ` (${slot.taskId})` : ""} · Orphaned: ${slot.orphanedExecutions}`;
    if (this._createAndRunBtnEl) {
      this._createAndRunBtnEl.disabled = Boolean(slot.busy);
      this._createAndRunBtnEl.title = slot.busy
        ? "Execution slot is busy; use Queue task or wait for the active task to finish"
        : "Create, queue, and immediately start this task";
    }
  }

  _renderTasks(state) {
    this._taskListEl.replaceChildren();
    const tasks = state.tasks || [];
    if (tasks.length === 0) {
      this._taskListEl.appendChild(
        createEl(
          this._doc,
          "div",
          "empty",
          "No tasks yet. Select an agent above and submit a task to TaskEngine."
        )
      );
      return;
    }

    const slotBusy = state.executionState.busy;
    for (const entry of [...tasks].reverse()) {
      const { task, telemetry } = entry;
      const row = createEl(this._doc, "div", "local-task-row");
      if (this._selection.type === "task" && this._selection.id === task.id) {
        row.classList.add("selected");
      }

      const mainBtn = createEl(this._doc, "button", "local-task-select");
      mainBtn.type = "button";
      mainBtn.addEventListener("click", () => {
        this._selection = { type: "task", id: task.id };
        this._renderCurrent();
      });

      const titleLine = createEl(this._doc, "span", "local-task-title");
      titleLine.append(
        createEl(this._doc, "span", "mono small muted", task.id),
        createEl(this._doc, "span", "local-task-desc", task.description)
      );

      const metaLine = createEl(this._doc, "span", "local-task-meta mono small");
      const statusBadge = createEl(
        this._doc,
        "span",
        `task-status-badge status-${task.status}`,
        task.status
      );
      const agentSpan = createEl(
        this._doc,
        "span",
        "muted",
        task.assignedAgentId || "unassigned"
      );
      const durSpan = createEl(
        this._doc,
        "span",
        "muted",
        telemetry ? formatDurationMs(telemetry.executionMs) : "Unknown"
      );
      const provSpan = createEl(
        this._doc,
        "span",
        telemetry?.simulated ? "local-sim-tag" : "local-real-tag",
        telemetry?.simulated ? "Simulated" : "Real"
      );
      metaLine.append(statusBadge, agentSpan, durSpan, provSpan);
      mainBtn.append(titleLine, metaLine);

      const btnGroup = createEl(this._doc, "div", "local-task-actions");
      if (task.status === "queued") {
        const startBtn = createEl(this._doc, "button", "btn-inline", "Start");
        startBtn.type = "button";
        startBtn.disabled = slotBusy;
        startBtn.addEventListener("click", () => {
          void this._startTask(task.id);
        });
        btnGroup.appendChild(startBtn);
      }
      if (
        task.status === "pending" ||
        task.status === "queued" ||
        task.status === "running"
      ) {
        const cancelBtn = createEl(this._doc, "button", "btn-inline btn-danger", "Cancel");
        cancelBtn.type = "button";
        cancelBtn.addEventListener("click", () => {
          void this._cancelTask(task.id);
        });
        btnGroup.appendChild(cancelBtn);
      }

      row.append(mainBtn, btnGroup);
      this._taskListEl.appendChild(row);
    }
  }

  _renderLiveStatus(liveCap, executionState) {
    this._liveBannerEl.replaceChildren();
    if (!liveCap) return;
    const slotBusy = Boolean(executionState?.busy);

    const head = createEl(this._doc, "div", "local-live-head");
    const meta = createEl(this._doc, "div", "local-live-meta");
    const badgeLabel = liveCap.available
      ? "LIVE ANTIGRAVITY (WSL2): READY (OPT-IN)"
      : liveCap.mode === "disabled"
        ? "LIVE ANTIGRAVITY: DISABLED"
        : "LIVE ANTIGRAVITY: UNAVAILABLE";
    const badge = createEl(
      this._doc,
      "span",
      liveCap.available ? "local-live-badge ready" : "local-live-badge blocked",
      badgeLabel
    );
    const text = createEl(
      this._doc,
      "span",
      "small muted",
      `${liveCap.reason} Runtime: ${liveCap.runtimeHint}.`
    );
    meta.append(badge, text);
    head.appendChild(meta);

    if (liveCap.available && !this._liveConfirm) {
      const prepareBtn = createEl(
        this._doc,
        "button",
        "btn-inline",
        slotBusy ? "Slot busy" : "Authorize 1 live run"
      );
      prepareBtn.type = "button";
      prepareBtn.id = "livePrepareBtn";
      prepareBtn.disabled = slotBusy || this._liveSubmitting;
      prepareBtn.addEventListener("click", () => {
        void this._prepareLiveSmoke();
      });
      head.appendChild(prepareBtn);
    }
    this._liveBannerEl.appendChild(head);

    const promptRow = createEl(this._doc, "div", "local-live-prompt");
    promptRow.append(
      createEl(this._doc, "span", "small muted", "Fixed prompt (read-only):"),
      createEl(this._doc, "code", "mono", liveCap.approvedPrompt || "Reply with exactly: UAO_ACP_OK")
    );
    this._liveBannerEl.appendChild(promptRow);

    if (liveCap.available && this._liveConfirm) {
      const box = createEl(this._doc, "div", "local-live-confirm-box");
      box.id = "liveConfirmBox";
      box.appendChild(
        createEl(
          this._doc,
          "div",
          "small",
          `Single-use authorization: confirm 1 real Antigravity execution in isolated WSL2 (${liveCap.runtimeHint}). Confirmation is consumed immediately on submit.`
        )
      );

      const checkLabel = createEl(this._doc, "label", "local-live-check");
      const checkbox = createEl(this._doc, "input");
      checkbox.type = "checkbox";
      checkbox.id = "liveConfirmCheckbox";
      checkbox.checked = this._liveConfirmChecked;
      checkbox.addEventListener("change", () => {
        this._liveConfirmChecked = Boolean(checkbox.checked);
        if (execBtn) {
          execBtn.disabled =
            slotBusy ||
            this._liveSubmitting ||
            !this._liveConfirmChecked ||
            this._liveConfirmText.trim() !== this._liveConfirm.requiredConfirmation;
        }
      });
      checkLabel.append(
        checkbox,
        createEl(this._doc, "span", "", "I authorize exactly 1 live execution of the fixed prompt above")
      );
      box.appendChild(checkLabel);

      const row = createEl(this._doc, "div", "local-live-confirm-row");
      const phraseInput = createEl(this._doc, "input");
      phraseInput.type = "text";
      phraseInput.id = "liveConfirmInput";
      phraseInput.placeholder = `Type ${this._liveConfirm.requiredConfirmation}`;
      phraseInput.value = this._liveConfirmText;

      const execBtn = createEl(this._doc, "button", "primary", "Execute 1 live run");
      execBtn.type = "button";
      execBtn.id = "liveExecuteBtn";
      execBtn.disabled =
        slotBusy ||
        this._liveSubmitting ||
        !this._liveConfirmChecked ||
        this._liveConfirmText.trim() !== this._liveConfirm.requiredConfirmation;
      execBtn.addEventListener("click", () => {
        void this._executeLiveSmoke();
      });

      phraseInput.addEventListener("input", () => {
        this._liveConfirmText = phraseInput.value;
        execBtn.disabled =
          slotBusy ||
          this._liveSubmitting ||
          !this._liveConfirmChecked ||
          this._liveConfirmText.trim() !== this._liveConfirm.requiredConfirmation;
      });

      const cancelBtn = createEl(this._doc, "button", "btn-inline", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "liveCancelConfirmBtn";
      cancelBtn.addEventListener("click", () => {
        this._cancelLiveConfirm();
      });

      row.append(phraseInput, execBtn, cancelBtn);
      box.appendChild(row);
      this._liveBannerEl.appendChild(box);
    }
  }

  _renderInspector(state, snapshot) {
    const body = this._refs.inspectorBodyEl;
    body.replaceChildren();

    if (this._selection.type === "task") {
      this._refs.inspectTypeEl.textContent = "task";
      const entry = (state.tasks || []).find((t) => t.task.id === this._selection.id);
      if (!entry) {
        body.appendChild(createEl(this._doc, "p", "muted small", "Task not found."));
        return;
      }
      const { task, result, telemetry, previewTruncated, liveExecution } = entry;
      body.appendChild(createEl(this._doc, "h3", "", task.id));
      body.appendChild(createEl(this._doc, "p", "detail-desc", task.description));

      const dl = createEl(this._doc, "dl", "facts");
      addFact(this._doc, dl, "Status", task.status, `mono`);
      addFact(this._doc, dl, "Priority", task.priority, "mono");
      addFact(this._doc, dl, "Assigned agent", task.assignedAgentId || "None", "mono");
      addFact(this._doc, dl, "Created at", task.createdAt, "mono small");
      if (telemetry) {
        addFact(
          this._doc,
          dl,
          "Provider provenance",
          telemetry.simulated ? "Simulated (MockProvider)" : "Real",
          telemetry.simulated ? "text-warn mono" : "text-good mono"
        );
        addFact(this._doc, dl, "Execution duration (measured)", formatDurationMs(telemetry.executionMs), "mono");
        addFact(this._doc, dl, "Queue duration (measured)", formatDurationMs(telemetry.queueMs), "mono");
        addFact(this._doc, dl, "Lifetime (measured)", formatDurationMs(telemetry.lifetimeMs), "mono");
        addFact(this._doc, dl, "Activity time", "Unknown", "mono muted");
        addFact(this._doc, dl, "Token usage", formatUsage(telemetry), "mono muted");
        addFact(this._doc, dl, "Additional cost", formatCost(telemetry.cost), "mono muted");
        addFact(this._doc, dl, "Provider quota", formatQuota(telemetry.quota), "mono muted");
        addFact(this._doc, dl, "Telemetry coverage", telemetry.coverage, "mono");
      }
      body.appendChild(dl);

      if (liveExecution) {
        body.appendChild(createEl(this._doc, "div", "section-label", "Isolated WSL2 bridge"));
        const liveDl = createEl(this._doc, "dl", "facts");
        addFact(this._doc, liveDl, "Windows bridge round-trip", formatDurationMs(liveExecution.bridgeDurationMs), "mono");
        addFact(this._doc, liveDl, "Linux provider execution", formatDurationMs(liveExecution.linuxExecutionMs), "mono");
        addFact(this._doc, liveDl, "Logical status", liveExecution.logicalStatus, "mono");
        addFact(this._doc, liveDl, "Windows wsl.exe exited", liveExecution.bridgeProcessExited ? "Yes" : "No", "mono");
        addFact(
          this._doc,
          liveDl,
          "Linux process settlement",
          `${liveExecution.linuxProcessSettled ? "Confirmed" : "Uncertain"} (${liveExecution.settlementEvidence})`,
          liveExecution.linuxProcessSettled ? "text-good mono" : "text-warn mono"
        );
        addFact(this._doc, liveDl, "Exact match", liveExecution.exactMatch ? "Yes" : "No", "mono");
        addFact(
          this._doc,
          liveDl,
          "Temp dir cleaned",
          liveExecution.tempDirCleaned === true
            ? "Yes"
            : liveExecution.tempDirCleaned === false
              ? "Preserved"
              : "Unknown",
          "mono"
        );
        body.appendChild(liveDl);
      }

      body.appendChild(createEl(this._doc, "div", "section-label", "Execution result"));
      if (previewTruncated) {
        body.appendChild(
          createEl(
            this._doc,
            "div",
            "local-truncated-note",
            "Preview truncated for bounded state response — full result is preserved in TaskEngine."
          )
        );
      }
      if (!result) {
        body.appendChild(
          createEl(this._doc, "div", "latest", "No terminal result yet.")
        );
      } else if (result.status === "succeeded") {
        const prefix = telemetry?.simulated ? "[Simulated output] " : "";
        body.appendChild(
          createEl(this._doc, "pre", "local-result-pre mono", `${prefix}${result.output ?? ""}`)
        );
      } else if (result.status === "failed" && result.error) {
        body.appendChild(
          createEl(
            this._doc,
            "pre",
            "local-result-pre text-bad mono",
            `Error (${result.error.code}): ${result.error.message}`
          )
        );
      } else {
        body.appendChild(
          createEl(this._doc, "div", "latest", `Terminal status: ${result.status}`)
        );
      }

      if (telemetry && telemetry.observations && telemetry.observations.length > 0) {
        body.appendChild(createEl(this._doc, "div", "section-label", "Lifecycle observations"));
        const obsList = createEl(this._doc, "div", "local-obs-list mono small");
        for (const obs of telemetry.observations) {
          const line = `${obs.phase} · ${obs.timestamp.slice(11, 23)}${obs.reason ? ` (${obs.reason})` : ""}`;
          obsList.appendChild(createEl(this._doc, "div", "local-obs-row", line));
        }
        body.appendChild(obsList);
      }
      return;
    }

    if (this._selection.type === "event") {
      this._refs.inspectTypeEl.textContent = "event";
      const ev = snapshot.events.find((e) => e.id === this._selection.id);
      if (!ev) {
        body.appendChild(createEl(this._doc, "p", "muted small", "Event not found."));
        return;
      }
      body.appendChild(createEl(this._doc, "h3", "", ev.type));
      const dl = createEl(this._doc, "dl", "facts");
      addFact(this._doc, dl, "Event ID", ev.id, "mono");
      addFact(this._doc, dl, "Timestamp", ev.timestamp, "mono");
      addFact(this._doc, dl, "Outcome", ev.outcome, "mono");
      if (ev.rawEvent?.taskId) {
        addFact(this._doc, dl, "Task ID", ev.rawEvent.taskId, "mono");
      }
      if (ev.rawEvent?.agentId) {
        addFact(this._doc, dl, "Agent ID", ev.rawEvent.agentId, "mono");
      }
      body.appendChild(dl);
      body.appendChild(createEl(this._doc, "div", "latest", ev.text));
      return;
    }

    // Default: agent inspector
    this._refs.inspectTypeEl.textContent = "agent";
    const agentId = this._selection.id || "orchestrator";
    const regAgent = (state.agents || []).find((a) => a.id === agentId);
    const provById = new Map((state.providers || []).map((p) => [p.id, p]));
    const agentMetric = (state.metrics?.agents || []).find((m) => m.agentId === agentId);

    if (!regAgent) {
      body.appendChild(createEl(this._doc, "h3", "", "Orchestrator (TaskEngine)"));
      body.appendChild(
        createEl(
          this._doc,
          "p",
          "detail-desc",
          "Central UAO Core runtime enforcing PermissionEngine policies, single-slot execution, and monotonic telemetry."
        )
      );
      const dl = createEl(this._doc, "dl", "facts");
      addFact(this._doc, dl, "Engine phase", state.executionState.phase, "mono");
      addFact(this._doc, dl, "Registered agents", String(state.agents.length), "mono");
      addFact(this._doc, dl, "Registered providers", String(state.providers.length), "mono");
      body.appendChild(dl);
      return;
    }

    const prov = provById.get(regAgent.providerId);
    body.appendChild(createEl(this._doc, "h3", "", regAgent.name));
    body.appendChild(
      createEl(
        this._doc,
        "p",
        "muted small mono",
        `${regAgent.id} · ${prov ? prov.name : regAgent.providerId}`
      )
    );

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Status", snapshot.agentStatuses[regAgent.id] || "Ready", "mono");
    addFact(this._doc, dl, "Role / tier", `${regAgent.role} / ${regAgent.tier}`, "mono");
    addFact(
      this._doc,
      dl,
      "Provider provenance",
      prov?.provenance === "simulated" ? "Simulated" : "Real",
      "mono"
    );
    addFact(this._doc, dl, "Enabled", String(regAgent.enabled), "mono");
    addFact(
      this._doc,
      dl,
      "Tasks (completed / total)",
      agentMetric ? `${agentMetric.completed} / ${agentMetric.tasks}` : "0 / 0",
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Measured execution",
      agentMetric ? formatDurationMs(agentMetric.executionMs) : "0.0 ms",
      "mono"
    );
    addFact(this._doc, dl, "Tokens / cost", "Unknown", "mono muted");
    body.appendChild(dl);

    const selectBtn = createEl(
      this._doc,
      "button",
      "btn-inline",
      "Use agent for new task"
    );
    selectBtn.type = "button";
    selectBtn.addEventListener("click", () => {
      this._agentSelectEl.value = regAgent.id;
      this._selectedAgentInput = regAgent.id;
      this._descInputEl.focus();
    });
    body.appendChild(selectBtn);
  }

  _renderSummary(state) {
    if (!this._refs.summaryPanelBody) return;
    const m = state.metrics;
    const tasks = state.tasks || [];
    const succeeded = tasks.filter((t) => t.task.status === "succeeded").length;
    const failed = tasks.filter((t) => t.task.status === "failed").length;
    const cancelled = tasks.filter((t) => t.task.status === "cancelled").length;

    this._refs.summaryModeEl.textContent = m.includesSimulations
      ? "Local · Simulated provider"
      : "Local · Measured";

    this._refs.summaryPanelBody.replaceChildren();
    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Engine phase", state.executionState.phase, "mono");
    addFact(this._doc, dl, "Tasks (total)", String(tasks.length), "mono");
    addFact(this._doc, dl, "Succeeded / Failed / Cancelled", `${succeeded} / ${failed} / ${cancelled}`, "mono");
    addFact(this._doc, dl, "Summed execution (measured)", formatDurationMs(m.summedExecutionMs), "mono");
    addFact(this._doc, dl, "Elapsed execution (measured)", formatDurationMs(m.elapsedExecutionMs), "mono");
    addFact(this._doc, dl, "Slot occupied (measured)", formatDurationMs(m.occupiedMs), "mono");
    addFact(this._doc, dl, "Active work time", "Unknown", "mono muted");
    addFact(this._doc, dl, "Actual tokens / cost", "Unknown", "mono muted");
    addFact(this._doc, dl, "Telemetry coverage", m.coverage, "mono");
    addFact(
      this._doc,
      dl,
      "Includes simulated providers",
      m.includesSimulations ? "Yes (MockProvider)" : "No",
      "mono"
    );
    this._refs.summaryPanelBody.appendChild(dl);
  }

  dispose() {
    if (this._unsub) this._unsub();
    this._dataSource.dispose();
  }
}

export function mountLocalControlCenter(root = document, options = {}) {
  const doc = root.ownerDocument || root;
  const configEl = doc.getElementById("uao-local-config");
  if (!configEl || !configEl.textContent) {
    throw new Error("Missing #uao-local-config bootstrap payload.");
  }
  const config = JSON.parse(configEl.textContent);
  const dataSource =
    options.dataSource ||
    new CoreDataSource({
      apiBase: config.apiBase || "/api",
      authToken: config.authToken || "",
      csrfToken: config.csrfToken || "",
      fetchFn: options.fetchFn,
      pollIntervalMs: options.pollIntervalMs ?? 500,
    });
  return new LocalControlCenterApp({ root, dataSource });
}

if (typeof document !== "undefined") {
  const boot = () => {
    if (document.getElementById("uao-local-config") && document.getElementById("network")) {
      window.__UAO_LOCAL_CONTROL_CENTER__ = mountLocalControlCenter(document);
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}
