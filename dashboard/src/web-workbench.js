/**
 * Functional Public Web Edition workbench wired to the authentic browser-compatible
 * UAO core (`BrowserWorkspaceEngine` -> TaskEngine, PermissionEngine, SharedContextStore,
 * TelemetryLog, EfficiencyEngine, and PermissionAuditLog with HMAC-SHA256 opaque refs).
 */

import {
  BrowserWorkspaceEngine,
  EXAMPLE_DIRECTED_ROUTES,
} from "./uao-browser-core.js";
import { createEl } from "./dom-utils.js";
import { PolicyStore } from "./policy-store.js";
import { MessageAnimator } from "./animator.js";
import { GraphView } from "./graph-view.js";
import { InspectorView } from "./inspector-view.js";
import { MatrixView } from "./matrix-view.js";
import { ActivityView } from "./activity-view.js";
import { checkContextAddition, decodeWorkspace, encodeWorkspace } from "./workspace-file.js";
import { WorkspaceStorage } from "./workspace-storage.js";
import { mountWorkspaceLayout, appendResultCopy, copyTextToClipboard } from "./workspace-layout.js";
import { workspaceMenu } from "./workspace-menu.js";
import {
  VALUE_DEMO_STEPS,
  createValueDemoState,
  isValueDemoComplete,
  nextPendingValueDemoStepId,
  runValueDemoStep,
  summarizeDemoStepEvidence,
} from "./value-demo.js";
import { availablePosition } from "./geometry.js";
import {
  computeFitCamera,
  computeHierarchicalLayout,
  DEFAULT_ORIENTATION,
  MAX_ZOOM,
  MIN_ZOOM,
  VALID_ORIENTATIONS,
} from "./graph-layout.js";

function formatDurationMs(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Unknown";
  if (value < 1) return "<1 ms";
  if (value < 1000) return `${Math.round(value)} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

function addFact(doc, dl, label, value, valueClass = "") {
  const row = createEl(doc, "div", "fact");
  row.append(
    createEl(doc, "dt", "", label),
    createEl(doc, "dd", valueClass, value)
  );
  dl.appendChild(row);
}

function buildDefaultPositions(agents, orientation = DEFAULT_ORIENTATION) {
  return computeHierarchicalLayout(agents, { orientation });
}

const STATUS_LABEL = {
  pending: "Pending",
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
};

const STATUS_HELP = {
  pending: "Created but not started yet",
  queued: "Waiting for you to press Run",
  running: "The agent is working on it",
  succeeded: "Finished with a result",
  failed: "Finished with an error",
  cancelled: "Stopped before it finished",
};

function statusLabel(status) {
  return STATUS_LABEL[status] || status;
}

function shortText(text, max) {
  const value = String(text || "");
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function isHistoricalContextReuse(decision, contextRefs = []) {
  if (!decision || decision.kind !== "reusable_result") return false;
  if (
    Array.isArray(decision.limitations) &&
    decision.limitations.includes("superseded_context_version")
  ) {
    return true;
  }
  return Array.isArray(contextRefs) && contextRefs.some((r) => r.status === "superseded");
}

// Plain-English wording for advisory efficiency decisions (never claims anything was applied).
function explainDecision(decision, descById, ownDescription = "", contextRefs = []) {
  const candidateDesc = decision.candidateTaskId
    ? descById[decision.candidateTaskId]
    : undefined;
  const match =
    decision.candidateTaskId && candidateDesc && candidateDesc !== ownDescription
      ? ` ("${shortText(candidateDesc, 40)}")`
      : "";
  if (decision.kind === "reusable_result") {
    if (isHistoricalContextReuse(decision, contextRefs)) {
      return {
        title: "Reuse recommended (historical context)",
        body: `An identical read-only task already succeeded on the same superseded historical context version${match}. This advisory match applies only to that pinned historical version—not to current context. Nothing was skipped automatically; cancel, run, or start a new task with the current context version.`,
      };
    }
    return {
      title: "Reuse recommended",
      body: `An identical read-only task already succeeded with matching current context${match}. Reusing its result would avoid repeating the work. Nothing was skipped automatically; you decide whether to run or cancel this one.`,
    };
  }
  if (decision.kind === "in_flight_equivalent") {
    return {
      title: "Already in progress",
      body: `An equivalent task is already running or queued${match}. Waiting for it would avoid duplicate work. Nothing was changed automatically.`,
    };
  }
  if (decision.kind === "potential_duplicate") {
    return {
      title: "Possible duplicate",
      body: `This looks like work that already exists${match}. Check whether it is still needed. Nothing was merged or skipped automatically.`,
    };
  }
  return {
    title: "No recommendation",
    body: "UAO found no safe reason to reuse earlier work for this task.",
  };
}

export class BrowserWorkbenchApp {
  /**
   * @param {{
   *   root: Document | HTMLElement,
   *   preset?: "example" | "empty",
   *   providerDelayMs?: number,
   *   requestFrame?: (cb: (ts: number) => void) => number,
   *   cancelFrame?: (id: number) => void,
   *   reducedMotion?: () => boolean,
   * }} options
   */
  constructor(options) {
    this._root = options.root;
    this._doc = options.root.ownerDocument || options.root;
    this._reducedMotion =
      options.reducedMotion ||
      (() =>
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    this._activeWorkbenchTab = "tasks";
    this._activeNetworkTab = "graph";
    this._filterMode = "all";
    this._activityFilter = "all";
    this._selection = { type: "none" };
    this._zoom = 1;
    this._feedback = { tone: "", text: "" };
    this._busyForm = false;
    this._creating = false;
    this._duplicating = false;
    this._inspectorOriginTaskId = null;
    this._preferredAgent = null;
    this._editingContextId = null;
    this._ctxEditDraft = "";
    this._effOpen = { metrics: false, audit: false };
    this._tour = { kind: "welcome", hidden: false, flags: {} };
    this._demoState = null;
    this._pendingDemoConfirm = false;
    this._inTransitById = new Map();
    this._recentConnections = new Map();
    this._connectionStats = new Map();

    this._engineOptions = {
      preset: options.preset || "example",
      providerDelayMs:
        typeof options.providerDelayMs === "number"
          ? options.providerDelayMs
          : 900,
      onTransit: (transit) => this._enqueueTransit(transit),
    };
    this._refs = this._queryRefs();
    const reportStorage = workspaceMenu(this._doc, this._refs.resetBtn, {
      encode: () => this._encode(),
      decode: raw => decodeWorkspace(raw, this._engineOptions),
      replace: candidate => this._replaceWorkspace(candidate),
      resetLayout: () => this.resetPanelLayout(),
    });
    this._storage = new WorkspaceStorage(options.browser ?? this._doc.defaultView, reportStorage);
    const restored = this._storage.load(this._engineOptions);
    this.workspace = restored?.engine ?? new BrowserWorkspaceEngine(this._engineOptions);
    this._tour.hidden = restored?.guideHidden ?? false;
    this._zoom = restored?.zoom ?? 1;
    this._orientation = restored?.orientation ?? DEFAULT_ORIENTATION;
    this._restoredCamera = restored?.camera ?? null;
    this._initialized = false;

    const initialSnap = this.workspace.getSnapshot();
    this._snapshot = initialSnap;
    this._layoutsByOrientation = this._initOrientationLayouts(
      initialSnap.agents,
      restored?.layouts,
      restored?.positions,
      this._orientation
    );
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._bindWorkspace(initialSnap);
    this._configureHeaderAndChrome();
    this._buildWorkbenchDeck();
    if (this._doc.defaultView) {
      this._layout = mountWorkspaceLayout(
        this._doc,
        this._refs,
        this._wbTabBtns,
        this._guideToggleBtn,
        restore => {
          this._dismissInspector(restore);
        },
        {
          storage: (options.browser ?? this._doc.defaultView)?.localStorage,
          onWorkbenchPanelActivated: (panelId) => {
            this._activeWorkbenchTab = panelId;
            const snap = this._snap();
            if (panelId === "efficiency") {
              this._maybeMarkEfficiencyReviewed(snap);
            }
            this._renderWorkbench(snap);
            this._renderGuide(snap);
          },
          onPermissionsVisible: () => {
            if (this.matrixView) {
              this.matrixView.render({
                policyStore: this.policyStore,
                snapshot: this._toViewSnapshot(this._snap()),
              });
            }
          },
          onLayoutReset: () => {
            this._setFeedback(
              "Panel layout reset to default. Agents, tasks, permissions, shared context, and graph positions were kept.",
              "info"
            );
          },
        }
      );
    }
    this._initViews(options, initialSnap);
    this._bindControls();

    this._applyInitialCamera(initialSnap, Boolean(restored));
    this._syncOrientationControls();
    this._syncZoomLabel();
    this._renderAll(initialSnap);
    this._initialized = true;
  }

  _initOrientationLayouts(agents, restoredLayouts, restoredPositions, activeOrientation) {
    const map = {};
    if (restoredLayouts && typeof restoredLayouts === "object") {
      for (const orient of VALID_ORIENTATIONS) {
        if (restoredLayouts[orient]) {
          map[orient] = Object.fromEntries(
            Object.entries(restoredLayouts[orient]).map(([id, p]) => [id, { x: p.x, y: p.y }])
          );
        }
      }
    }
    if (restoredPositions) {
      map[activeOrientation] = {
        ...(map[activeOrientation] || {}),
        ...Object.fromEntries(
          Object.entries(restoredPositions).map(([id, p]) => [id, { x: p.x, y: p.y }])
        ),
      };
    }
    if (!map[activeOrientation]) {
      map[activeOrientation] = buildDefaultPositions(agents, activeOrientation);
    } else {
      for (const ag of agents) {
        if (!map[activeOrientation][ag.id]) {
          map[activeOrientation][ag.id] = availablePosition(
            ag,
            map[activeOrientation],
            agents,
            activeOrientation
          );
        }
      }
    }
    return map;
  }

  _applyInitialCamera(snap, hasRestoredRecord) {
    if (this._restoredCamera) {
      this.graphView.setCamera(this._restoredCamera, { notify: false });
      this._zoom = this.graphView.getZoom();
      this._restoredCamera = null;
      return;
    }
    const vp = this.graphView._measureViewport();
    const fit = computeFitCamera(snap.agents, this._nodePositions, vp.width, vp.height, {
      maxFitZoom: 1,
    });
    if (hasRestoredRecord && this._zoom !== 1) {
      const visibleW = vp.width / this._zoom;
      const visibleH = vp.height / this._zoom;
      const centerX = fit.x + (vp.width / fit.zoom) / 2;
      const centerY = fit.y + (vp.height / fit.zoom) / 2;
      this.graphView.setCamera(
        { x: centerX - visibleW / 2, y: centerY - visibleH / 2, zoom: this._zoom },
        { notify: false }
      );
      this._zoom = this.graphView.getZoom();
      return;
    }
    this.graphView.setCamera(fit, { notify: false });
    this._zoom = this.graphView.getZoom();
  }

  _dismissInspector(restore = false) {
    this._selection = { type: "none" };
    const snap = this._snap();
    this._renderGraph(snap);
    this._renderWorkbench(snap);
    this._layout?.hideInspector(restore);
    this._renderGuide(snap);
  }

  // Reuse the latest engine-pushed snapshot so pure UI renders do not trigger
  // redundant read-authorization checks and inflate the permission audit log.
  _snap() {
    return this._snapshot ?? (this._snapshot = this.workspace.getSnapshot());
  }

  _bindWorkspace(snap) {
    this._unsubWorkspace?.();
    this._unsubPolicy?.();
    this.policyStore = new PolicyStore({
      agentIds: snap.agents.map(a => a.id),
      initialRoutes: snap.directedRoutes,
      simulated: false,
    });
    this._unsubWorkspace = this.workspace.subscribe(next => this._onWorkspaceSnapshot(next));
    this._unsubPolicy = this.policyStore.subscribe(() => this._renderAll(this._snap()));
  }

  _byId(id) {
    return this._root.getElementById
      ? this._root.getElementById(id)
      : this._root.querySelector(`#${id}`);
  }

  _queryRefs() {
    return {
      mainEl: this._root.querySelector("main"),
      workspaceEl: this._root.querySelector(".workspace"),
      brandHomeBtn: this._byId("brandHomeBtn"),
      workspaceLabel: this._byId("workspaceLabel"),
      modeIndicator: this._byId("modeIndicator"),
      modeDot: this._byId("modeDot"),
      modeLabel: this._byId("modeLabel"),
      runObjective: this._byId("runObjective"),
      runLabel: this._byId("runLabel"),
      speedControlsEl: this._byId("speedControls"),
      editConnectionsBtn: this._byId("editConnections"),
      resetBtn: this._byId("reset"),
      stepBtn: this._byId("step"),
      playBtn: this._byId("play"),
      activeOnlyInput: this._byId("activeOnly"),
      recentOnlyInput: this._byId("recentOnly"),
      orientationControlsEl: this._byId("orientationControls"),
      layoutLRBtn: this._byId("layoutLR"),
      layoutTBBtn: this._byId("layoutTB"),
      zoomOutBtn: this._byId("zoomOut"),
      zoomInBtn: this._byId("zoomIn"),
      zoomResetBtn: this._byId("zoomReset"),
      fitViewBtn: this._byId("fitView"),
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
      summaryBodyEl: this._root.querySelector(".summary-body"),
      footerStatusEl: this._byId("footerStatus"),
      footerPolicyEl: this._byId("footerPolicy"),
    };
  }

  _configureHeaderAndChrome() {
    // Hide playback speed controls (tasks execute on real browser timing, not playback loops).
    if (this._refs.speedControlsEl) {
      this._refs.speedControlsEl.classList.add("hidden");
    }

    // The two starting choices live in the guide; the header keeps everyday actions only.
    this._refs.playBtn.classList.add("hidden");
    this._refs.stepBtn.classList.add("hidden");
    this._refs.playBtn.title =
      "Load the example team and start the guided tour";
    this._refs.stepBtn.title =
      "Clear the team to the Orchestrator only and build your own agents and tasks";

    this._refs.editConnectionsBtn.title = "";
    this._refs.orientationControlsEl?.classList.remove("hidden");
    this._refs.fitViewBtn?.classList.remove("hidden");
    this._refs.resetLayoutBtn.classList.remove("hidden");
    this._refs.resetLayoutBtn.textContent = "Auto-arrange";
    this._refs.resetLayoutBtn.title = "Auto-arrange agents in the current layout orientation";
    this._refs.resetLayoutBtn.setAttribute("aria-label", "Auto-arrange agents in current orientation");
    this._guideToggleBtn = createEl(this._doc, "button", "toggle-btn", "Guide");
    this._guideToggleBtn.type = "button";
    this._guideToggleBtn.id = "guideToggle";
    this._guideToggleBtn.title = "Show or hide the getting-started guide";
    this._guideToggleBtn.setAttribute("aria-pressed", "true");
    this._guideToggleBtn.addEventListener("click", () => {
      this._tour.hidden = !this._tour.hidden;
      this._save();
      this._renderGuide(this._snap());
    });
    this._refs.editConnectionsBtn.parentNode.insertBefore(this._guideToggleBtn, this._refs.editConnectionsBtn);
  }

  _buildWorkbenchDeck() {
    const panel = createEl(this._doc, "section", "panel workbench-panel");
    panel.id = "webWorkbenchPanel";
    panel.setAttribute("aria-label", "Interactive browser orchestration workbench");

    const head = createEl(this._doc, "div", "panel-head workbench-head");
    const tabsWrap = createEl(this._doc, "div", "tabs");
    this._wbTabBtns = {};
    const tabDefs = [
      { id: "tasks", label: "Tasks" },
      { id: "agents", label: "Agents" },
      { id: "context", label: "Shared context" },
      { id: "efficiency", label: "Efficiency" },
    ];
    for (const def of tabDefs) {
      const btn = createEl(this._doc, "button", "", def.label);
      btn.type = "button";
      btn.id = `wbTab-${def.id}`;
      btn.setAttribute("aria-controls", "wbPane-" + def.id);
      btn.setAttribute("data-wb-tab", def.id);
      btn.setAttribute("aria-pressed", String(def.id === this._activeWorkbenchTab));
      btn.addEventListener("click", () => {
        this._activeWorkbenchTab = def.id;
        this._layout?.showPanel(def.id);
        const snap = this._snap();
        if (def.id === "efficiency") {
          this._maybeMarkEfficiencyReviewed(snap);
        }
        this._renderWorkbench(snap);
        this._renderGuide(snap);
      });
      this._wbTabBtns[def.id] = btn;
      tabsWrap.appendChild(btn);
    }

    this._helpButton = createEl(this._doc, "button", "context-help", "?");
    this._helpButton.type = "button";
    head.append(tabsWrap, this._helpButton);
    this._bindHelp();
    panel.appendChild(head);

    this._feedbackEl = createEl(this._doc, "div", "workbench-feedback hidden");
    this._feedbackEl.id = "wbFeedback";
    this._feedbackEl.setAttribute("role", "status");
    this._feedbackEl.setAttribute("aria-live", "polite");
    panel.appendChild(this._feedbackEl);

    const body = createEl(this._doc, "div", "workbench-body");

    // --- Tab 1: Tasks ---
    this._tasksPane = createEl(this._doc, "div", "workbench-pane");
    this._tasksPane.id = "wbPane-tasks";

    const taskForm = createEl(this._doc, "form", "wb-form");
    taskForm.id = "wbTaskForm";

    const descField = createEl(this._doc, "label", "local-field");
    descField.appendChild(createEl(this._doc, "span", "small muted", "Task description"));
    this._taskDescInput = createEl(this._doc, "textarea");
    this._taskDescInput.rows = 2;
    this._taskDescInput.id = "wbTaskDescription";
    this._taskDescInput.maxLength = 500;
    this._taskDescInput.placeholder = "e.g. Summarize the form requirements";
    descField.appendChild(this._taskDescInput);

    const agentField = createEl(this._doc, "label", "local-field");
    agentField.appendChild(createEl(this._doc, "span", "small muted", "Assign to agent"));
    this._taskAgentSelect = createEl(this._doc, "select");
    this._taskAgentSelect.id = "wbTaskAgent";
    agentField.appendChild(this._taskAgentSelect);

    this._taskCtxField = createEl(this._doc, "label", "local-field hidden");
    this._taskCtxField.appendChild(
      createEl(this._doc, "span", "small muted", "Shared context (optional)")
    );
    this._taskCtxRefSelect = createEl(this._doc, "select");
    this._taskCtxRefSelect.id = "wbTaskContextRef";
    this._taskCtxRefSelect.addEventListener("change", () => this._renderGuide(this._snap()));
    this._taskCtxField.appendChild(this._taskCtxRefSelect);

    const taskActions = createEl(this._doc, "div", "local-form-actions");
    this._runTaskBtn = createEl(this._doc, "button", "primary", "Run task");
    this._runTaskBtn.type = "submit";
    this._runTaskBtn.id = "wbCreateAndRunBtn";
    this._queueTaskBtn = createEl(this._doc, "button", "", "Queue for later");
    this._queueTaskBtn.type = "button";
    this._queueTaskBtn.id = "wbQueueTaskBtn";
    this._queueTaskBtn.setAttribute("data-help", "Queued tasks wait for Run. Only one task can run at a time.");
    this._taskCtxRefSelect.setAttribute("data-help", "Each task keeps the chosen version, even after an edit.");
    this._queueTaskBtn.addEventListener("click", () => {
      void this._handleCreateTask(false);
    });
    taskActions.append(this._runTaskBtn, this._queueTaskBtn);

    const taskOptions = createEl(this._doc, "details", "wb-options");
    taskOptions.appendChild(createEl(this._doc, "summary", "", "More options"));
    const optionsRow = createEl(this._doc, "div", "wb-options-row");

    const priorityField = createEl(this._doc, "label", "local-field");
    priorityField.appendChild(createEl(this._doc, "span", "small muted", "Priority"));
    this._taskPrioritySelect = createEl(this._doc, "select");
    this._taskPrioritySelect.id = "wbTaskPriority";
    for (const [val, label] of [
      ["normal", "Normal"],
      ["high", "High"],
      ["low", "Low"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._taskPrioritySelect.appendChild(opt);
    }
    priorityField.appendChild(this._taskPrioritySelect);

    const effectField = createEl(this._doc, "label", "local-field");
    effectField.appendChild(createEl(this._doc, "span", "small muted", "Task type"));
    this._taskEffectSelect = createEl(this._doc, "select");
    this._taskEffectSelect.id = "wbTaskEffect";
    this._taskEffectSelect.addEventListener("change", () =>
      this._renderGuide(this._snap())
    );
    for (const [val, label] of [
      ["pure_query", "Read-only query (result can be reused)"],
      ["mutates_state", "Changes state (never reused)"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._taskEffectSelect.appendChild(opt);
    }
    effectField.appendChild(this._taskEffectSelect);
    optionsRow.append(priorityField, effectField);
    taskOptions.appendChild(optionsRow);

    taskForm.append(
      createEl(this._doc, "h3", "wb-section", "New task"),
      descField,
      agentField,
      this._taskCtxField,
      taskActions,
      taskOptions
    );
    taskForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void this._handleCreateTask(true);
    });

    this._taskHintEl = createEl(this._doc, "p", "small muted workbench-hint");

    this._taskListEl = createEl(this._doc, "div", "local-task-list");
    this._taskListEl.id = "wbTaskList";

    this._taskListHeadEl = createEl(this._doc, "h3", "wb-section", "Tasks");
    this._tasksPane.append(taskForm, this._taskHintEl, this._taskListHeadEl, this._taskListEl);

    // --- Tab 2: Agents ---
    this._agentsPane = createEl(this._doc, "div", "workbench-pane hidden");
    this._agentsPane.id = "wbPane-agents";

    const agentForm = createEl(this._doc, "form", "wb-form wb-form-agent");
    agentForm.id = "wbAgentForm";

    const nameField = createEl(this._doc, "label", "local-field");
    nameField.appendChild(createEl(this._doc, "span", "small muted", "Agent name"));
    this._agentNameInput = createEl(this._doc, "input");
    this._agentNameInput.type = "text";
    this._agentNameInput.id = "wbAgentName";
    this._agentNameInput.maxLength = 40;
    this._agentNameInput.placeholder = "e.g. Security Auditor";
    nameField.appendChild(this._agentNameInput);

    const roleField = createEl(this._doc, "label", "local-field");
    roleField.appendChild(createEl(this._doc, "span", "small muted", "Role (optional)"));
    this._agentRoleInput = createEl(this._doc, "input");
    this._agentRoleInput.type = "text";
    this._agentRoleInput.id = "wbAgentRole";
    this._agentRoleInput.maxLength = 48;
    this._agentRoleInput.placeholder = "e.g. Static security review";
    roleField.appendChild(this._agentRoleInput);

    const addAgentActions = createEl(this._doc, "div", "local-form-actions");
    this._addAgentBtn = createEl(this._doc, "button", "primary", "Add agent");
    this._addAgentBtn.type = "submit";
    this._addAgentBtn.id = "wbAddAgentBtn";
    addAgentActions.appendChild(this._addAgentBtn);

    const agentOptions = createEl(this._doc, "details", "wb-options");
    agentOptions.appendChild(createEl(this._doc, "summary", "", "Advanced settings"));
    const agentOptionsRow = createEl(this._doc, "div", "wb-options-row");

    const iconField = createEl(this._doc, "label", "local-field");
    iconField.appendChild(createEl(this._doc, "span", "small muted", "Icon"));
    this._agentIconSelect = createEl(this._doc, "select");
    this._agentIconSelect.id = "wbAgentIcon";
    for (const [val, label] of [
      ["code", "Code"],
      ["design", "Design"],
      ["database", "Data / API"],
      ["check", "QA / Audit"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._agentIconSelect.appendChild(opt);
    }
    iconField.appendChild(this._agentIconSelect);

    const ctxPolicyField = createEl(this._doc, "label", "local-field");
    ctxPolicyField.appendChild(
      createEl(this._doc, "span", "small muted", "Shared context access")
    );
    this._agentPolicySelect = createEl(this._doc, "select");
    this._agentPolicySelect.id = "wbAgentContextPolicy";
    for (const [val, label] of [
      ["readwrite", "Read and publish its own"],
      ["readonly", "Read only (publishing is denied)"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._agentPolicySelect.appendChild(opt);
    }
    ctxPolicyField.appendChild(this._agentPolicySelect);
    agentOptionsRow.append(iconField, ctxPolicyField);
    agentOptions.appendChild(agentOptionsRow);

    agentForm.append(nameField, roleField, addAgentActions, agentOptions);
    agentForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      this._handleAddAgent();
    });

    this._agentListEl = createEl(this._doc, "div", "workbench-grid-list");
    this._agentListEl.id = "wbAgentList";

    this._agentsPane.append(agentForm, this._agentListEl);

    // --- Tab 3: Shared Context ---
    this._contextPane = createEl(this._doc, "div", "workbench-pane hidden");
    this._contextPane.id = "wbPane-context";

    const ctxForm = createEl(this._doc, "form", "wb-form wb-form-context");
    ctxForm.id = "wbContextForm";

    const titleField = createEl(this._doc, "label", "local-field");
    titleField.appendChild(createEl(this._doc, "span", "small muted", "Title"));
    this._ctxTitleInput = createEl(this._doc, "input");
    this._ctxTitleInput.type = "text";
    this._ctxTitleInput.id = "wbContextTitle";
    this._ctxTitleInput.maxLength = 120;
    this._ctxTitleInput.placeholder = "e.g. API contract";
    titleField.appendChild(this._ctxTitleInput);

    const textField = createEl(this._doc, "label", "local-field");
    textField.appendChild(createEl(this._doc, "span", "small muted", "Content"));
    this._ctxTextInput = createEl(this._doc, "textarea");
    this._ctxTextInput.rows = 3;
    this._ctxTextInput.id = "wbContextText";
    this._ctxTextInput.maxLength = 1000;
    this._ctxTextInput.placeholder = "A fact, decision or requirement agents should share";
    textField.appendChild(this._ctxTextInput);

    const ctxActions = createEl(this._doc, "div", "local-form-actions");
    this._publishCtxBtn = createEl(this._doc, "button", "primary", "Add context");
    this._publishCtxBtn.type = "submit";
    this._publishCtxBtn.id = "wbPublishContextBtn";
    ctxActions.appendChild(this._publishCtxBtn);

    const ctxOptions = createEl(this._doc, "details", "wb-options");
    ctxOptions.appendChild(createEl(this._doc, "summary", "", "Advanced settings"));
    const ctxOptionsRow = createEl(this._doc, "div", "wb-options-row");

    const actorField = createEl(this._doc, "label", "local-field");
    actorField.appendChild(createEl(this._doc, "span", "small muted", "Add as"));
    this._ctxActorSelect = createEl(this._doc, "select");
    this._ctxActorSelect.id = "wbContextActor";
    actorField.appendChild(this._ctxActorSelect);

    const kindField = createEl(this._doc, "label", "local-field");
    kindField.appendChild(createEl(this._doc, "span", "small muted", "Kind"));
    this._ctxKindSelect = createEl(this._doc, "select");
    this._ctxKindSelect.id = "wbContextKind";
    for (const kind of [
      "technical_decision",
      "requirement",
      "component_contract",
      "finding",
      "constraint",
    ]) {
      const opt = createEl(this._doc, "option", "", kind.replace(/_/g, " "));
      opt.value = kind;
      this._ctxKindSelect.appendChild(opt);
    }
    kindField.appendChild(this._ctxKindSelect);
    ctxOptionsRow.append(actorField, kindField);
    ctxOptions.appendChild(ctxOptionsRow);

    ctxForm.append(titleField, textField, ctxActions, ctxOptions);
    ctxForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      this._handlePublishContext();
    });

    const ctxHint = createEl(
      this._doc,
      "p",
      "small muted workbench-hint",
      "Shared context is versioned notes that agents can read. Attach one to a task so the task records which version it used."
    );

    this._contextListEl = createEl(this._doc, "div", "workbench-grid-list");
    this._contextListEl.id = "wbContextList";

    this._contextPane.append(ctxForm, ctxHint, this._contextListEl);

    // --- Tab 4: Efficiency & Audit ---
    this._efficiencyPane = createEl(this._doc, "div", "workbench-pane hidden");
    this._efficiencyPane.id = "wbPane-efficiency";

    body.append(
      this._tasksPane,
      this._agentsPane,
      this._contextPane,
      this._efficiencyPane
    );
    panel.appendChild(body);

    const graph = this._refs.workspaceEl.querySelector(".network-panel");
    this._refs.workspaceEl.insertBefore(panel, graph);
    this._buildGuide();
  }

  _initViews(options, initialSnap) {
    this.graphView = new GraphView({
      svgEl: this._refs.svgEl,
      webCanvas: true,
      edgesLayerEl: this._refs.edgesLayerEl,
      nodesLayerEl: this._refs.nodesLayerEl,
      agents: initialSnap.agents,
      nodePositions: this._nodePositions,
      camera: this._restoredCamera || { x: 0, y: 0, zoom: this._zoom },
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onBackgroundClick: () => {
        if (this._layout?.inspecting) this._dismissInspector(false);
      },
      onCameraChange: (cam) => {
        this._zoom = cam.zoom;
        this._syncZoomLabel();
      },
      onCameraChangeEnd: () => {
        if (this._initialized) this._save();
      },
      onNodeMoveEnd: () => this._save(),
      onNodeMove: (agentId, pos) => {
        this._nodePositions[agentId] = pos;
        this._layoutsByOrientation[this._orientation] = this._nodePositions;
        this._renderGraph(this._snap());
        this.animator.refreshGeometry();
      },
    });

    this.animator = new MessageAnimator({
      layerEl: this._refs.messagesLayerEl,
      documentObj: this._doc,
      getRouteGeometry: (connId) => this.graphView.getRouteGeometry(connId),
      onMessageComplete: (msgId) => {
        const entry = this._inTransitById.get(msgId);
        this._inTransitById.delete(msgId);
        if (entry) {
          const stillAllowed = this.policyStore.canSend(entry.from, entry.to);
          const stats = this._connectionStats.get(entry.connectionId) || {
            delivered: 0,
            inTransit: 0,
            lastEventText: null,
          };
          if (stillAllowed) {
            stats.delivered += 1;
            stats.lastEventText = entry.text;
          }
          stats.inTransit = Math.max(0, stats.inTransit - 1);
          this._connectionStats.set(entry.connectionId, stats);
          this._recentConnections.set(entry.connectionId, Date.now());
          this._renderGraph(this._snap());
        }
      },
      requestFrame: options.requestFrame,
      cancelFrame: options.cancelFrame,
      reducedMotion: this._reducedMotion,
    });

    this.inspectorView = new InspectorView({
      bodyEl: this._refs.inspectorBodyEl,
      typeLabelEl: this._refs.inspectTypeEl,
      agents: initialSnap.agents,
      hideSimulatedLifecycle: true,
      permissionNoteText:
        "In-browser policy enforcement via PermissionEngine (client-side session model, not a host security boundary). Provider output is simulated.",
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onOpenAddConnection: (seedAgentId) =>
        this.openAddConnection(seedAgentId),
      onStageRoute: (from, to, allowed) =>
        this.policyStore.stageRoute(from, to, allowed),
      onApplyPending: () => this.applyPolicyChanges(),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
      onRemoveAgent: (agentId) => this._handleRemoveAgent(agentId),
      onTestRoute: (from, to) => this._handleTestRoute(from, to),
    });

    this.matrixView = new MatrixView({
      containerEl: this._refs.matrixTableEl,
      toolbarEl: this._refs.matrixToolbarEl,
      agents: initialSnap.agents,
      onToggleCell: (from, to, nextAllowed) =>
        this.policyStore.stageRoute(from, to, nextAllowed),
      onInspectPair: (connId) => this.select("connection", connId),
      onApplyPending: () => this.applyPolicyChanges(),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
    });

    this.activityView = new ActivityView({
      listEl: this._refs.eventListEl,
      countEl: this._refs.eventCountEl,
      filtersEl: this._refs.activityFiltersEl,
      agents: initialSnap.agents,
      onSelectEvent: (eventId) => this.select("event", eventId),
      onFilterChange: (filter) => {
        this._activityFilter = filter;
        this._renderActivity(this._snap());
      },
    });
  }

  _bindControls() {
    this._refs.playBtn.addEventListener("click", () => {
      void this.runExampleWorkflow();
    });

    this._refs.stepBtn.addEventListener("click", () => {
      this.startEmptyWorkspace();
    });

    this._refs.editConnectionsBtn.addEventListener("click", () => {
      if (this._selection.type === "add_connection" && this._layout?.inspecting) {
        this._byId("closeInspector").click();
      } else {
        const seed = this._selection.type === "agent" ? this._selection.id : null;
        this._openConnections(seed);
      }
    });

    this._refs.brandHomeBtn?.addEventListener("click", () => {
      this.returnToGraphWorkspace();
    });

    this._refs.graphTab.addEventListener("click", () => this.setNetworkTab("graph"));
    this._refs.matrixTab.addEventListener("click", () => this.setNetworkTab("matrix"));

    this._refs.layoutLRBtn?.addEventListener("click", () => this.setLayoutOrientation("lr"));
    this._refs.layoutTBBtn?.addEventListener("click", () => this.setLayoutOrientation("tb"));

    this._refs.activeOnlyInput.addEventListener("change", () => {
      this._filterMode = this._refs.activeOnlyInput.checked ? "active" : "all";
      if (this._filterMode === "active") this._refs.recentOnlyInput.checked = false;
      this._renderGraph(this._snap());
    });

    this._refs.recentOnlyInput.addEventListener("change", () => {
      this._filterMode = this._refs.recentOnlyInput.checked ? "recent" : "all";
      if (this._filterMode === "recent") this._refs.activeOnlyInput.checked = false;
      this._renderGraph(this._snap());
    });

    this._refs.zoomOutBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom - 0.15);
      this._syncZoomLabel();
      this._save();
    });

    this._refs.zoomInBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom + 0.15);
      this._syncZoomLabel();
      this._save();
    });

    this._refs.zoomResetBtn.addEventListener("click", () => {
      this._zoom = this.graphView.resetZoom();
      this._syncZoomLabel();
      this._save();
    });

    this._refs.fitViewBtn?.addEventListener("click", () => {
      this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
      this._syncZoomLabel();
      this._save();
    });

    this._refs.resetLayoutBtn.addEventListener("click", () => {
      this.autoArrangeLayout();
    });
  }

  _bindHelp() {
    const tip = createEl(this._doc, "div", "wb-tooltip");
    tip.id = "workbenchTip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    this._doc.body.appendChild(tip);
    const root = this._doc.body;
    const controller = this._doc.defaultView ? new AbortController() : null;
    const listen = (event, handler) => root.addEventListener(event, handler, { signal: controller?.signal });
    let timer, owner, last = -Infinity;
    const hide = () => {
      clearTimeout(timer);
      if (!tip.hidden) last = Date.now();
      tip.hidden = true;
      if (owner?.getAttribute("aria-describedby") === tip.id) owner.removeAttribute("aria-describedby");
      owner = null;
    };
    const show = (button, immediate = false) => {
      hide();
      owner = button;
      const display = () => {
        if (!button.isConnected || !button.getClientRects().length) return;
        tip.textContent = button.dataset.help;
        if (!button.hasAttribute("aria-description")) button.setAttribute("aria-describedby", tip.id);
        tip.hidden = false;
        const rect = button.getBoundingClientRect();
        const width = this._doc.documentElement.clientWidth;
        tip.style.left = Math.max(8, Math.min(rect.left, width - tip.offsetWidth - 8)) + "px";
        tip.style.top = (rect.bottom + tip.offsetHeight + 12 < innerHeight
          ? rect.bottom + 6 : Math.max(6, rect.top - tip.offsetHeight - 6)) + "px";
      };
      if (immediate) display();
      else timer = setTimeout(display, Date.now() - last < 400 ? 90 : 600);
    };
    for (const event of ["pointerover", "focusin"]) {
      listen(event, e => {
        const button = e.target.closest("[data-help]");
        if (button && owner !== button && e.pointerType !== "touch") show(button);
      });
    }
    for (const event of ["pointerout", "focusout"]) {
      listen(event, e => {
        if (owner?.contains(e.target) && !owner.contains(e.relatedTarget)) hide();
      });
    }
    listen("click", e => {
      if (e.target.classList.contains("context-help")) show(e.target, true);
      else hide();
    });
    listen("keydown", e => {
      if (e.key === "Escape" && !tip.hidden) {
        e.preventDefault();
        hide();
      }
    });
    this._doc.defaultView?.addEventListener("resize", hide, { signal: controller?.signal });
    this._doc.addEventListener?.("scroll", () => {
      if (!tip.hidden || owner !== this._doc.activeElement) hide();
    }, { capture: true, signal: controller?.signal });
    this._disposeHelp = () => {
      controller?.abort();
      hide();
      tip.parentNode?.removeChild(tip);
    };
  }

  _failure(res, operation) {
    const reason = res.reason || "";
    let message = "Check the current selection and try again.";
    if (/^Context (title|content) cannot/.test(reason)) message = "Fill in both Title and Content, then press Add context.";
    else if (/^Context /.test(reason)) message = "Check Shared context and attach an active version to a new task.";
    else if (/^Workspace supports/.test(reason)) message = "The eight-agent limit includes the Orchestrator. Use an existing worker or remove an unused one.";
    else if (/^Select an active agent/.test(reason)) message = "The original agent is unavailable. Create a new task with an active agent.";
    else if (/busy|in progress|running task/.test(reason)) message = "Wait for the running task to finish or cancel it first.";
    else if (/^Task |^Workspace was reset/.test(reason)) message = "Check Tasks. Only a queued task can be started. Create a new task if needed.";
    this._setFeedback(operation + " failed. " + message, "bad", null,
      "Browser workspace / " + operation + (res.denied ? " / permission denied" : " / request rejected"));
  }

  // Optional `action` ({ label, run, id? } or array of actions) renders buttons next to the message.
  _setFeedback(text, tone = "info", action = null, diagnostic = "") {
    this._feedback = { text: text || "", tone };
    if (!this._feedbackEl) return;
    this._feedbackEl.replaceChildren();
    this._feedbackEl.scrollTop = 0;
    if (!text) {
      this._feedbackEl.classList.add("hidden");
      this._feedbackEl.setAttribute("data-tone", "");
      return;
    }
    this._feedbackEl.classList.remove("hidden");
    this._feedbackEl.setAttribute("data-tone", tone);
    this._feedbackEl.appendChild(createEl(this._doc, "span", "wb-feedback-text", text));
    if (diagnostic) {
      const details = createEl(this._doc, "details");
      details.append(createEl(this._doc, "summary", "", "Technical details"),
        createEl(this._doc, "code", "", diagnostic));
      this._feedbackEl.appendChild(details);
    }
    const actions = Array.isArray(action) ? action : action ? [action] : [];
    actions.forEach((item, index) => {
      if (!item) return;
      const btn = createEl(this._doc, "button", "wb-feedback-action", item.label);
      btn.id = item.id || (index === 0 ? "feedbackAction" : `feedbackAction${index}`);
      btn.type = "button";
      btn.addEventListener("click", item.run);
      this._feedbackEl.appendChild(btn);
    });
    const close = createEl(this._doc, "button", "btn-quiet wb-feedback-close", "Dismiss");
    close.type = "button";
    close.addEventListener("click", () => this._setFeedback(""));
    this._feedbackEl.appendChild(close);
    if (tone === "bad") this._feedbackEl.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }

  async _copyTaskOutput(taskId, output) {
    const ok = await copyTextToClipboard(this._doc, output);
    if (ok) {
      this._setFeedback("Result copied to clipboard.", "good", {
        label: "View result",
        run: () => this._openTaskResult(taskId),
      });
      return true;
    }
    this._setFeedback(
      "Clipboard unavailable. Result opened in the Inspector for manual copying.",
      "warn",
      { label: "View result", run: () => this._openTaskResult(taskId) }
    );
    this._openTaskResult(taskId, { keepTab: true });
    this._taskResultCopyControl?.showManualFallback();
    return false;
  }

  _enqueueTransit(transit) {
    const conn = this.policyStore.resolveAuthorizedConnection(
      transit.from,
      transit.to
    );
    if (!conn) return;
    const stats = this._connectionStats.get(conn.id) || {
      delivered: 0,
      inTransit: 0,
      lastEventText: null,
    };
    stats.inTransit += 1;
    this._connectionStats.set(conn.id, stats);
    this._recentConnections.set(conn.id, Date.now());
    this._inTransitById.set(transit.id, {
      id: transit.id,
      connectionId: conn.id,
      from: transit.from,
      to: transit.to,
      category: transit.category,
      text: transit.text,
    });
    this.animator.syncMessages(Array.from(this._inTransitById.values()));
    this._renderGraph(this._snap());
  }

  _syncAgentsToViews(snap) {
    const activeIds = snap.agents.map((a) => a.id);
    // Preserve moved positions for surviving agents across orientations; seed free world slots for new ones.
    for (const orient of VALID_ORIENTATIONS) {
      const prev = this._layoutsByOrientation[orient];
      if (!prev && orient !== this._orientation) continue;
      const next = {};
      for (const id of activeIds) {
        if (prev?.[id]) next[id] = prev[id];
      }
      for (const ag of snap.agents) {
        next[ag.id] ??= availablePosition(ag, next, snap.agents, orient);
      }
      this._layoutsByOrientation[orient] = next;
    }
    this._nodePositions = this._layoutsByOrientation[this._orientation];

    this.policyStore.syncAgents(activeIds, snap.directedRoutes);
    this.graphView.setAgents(snap.agents, this._nodePositions);
    this.inspectorView.setAgents(snap.agents);
    this.matrixView.setAgents(snap.agents);
    this.activityView.setAgents(snap.agents);

    if (
      this._selection.type === "agent" &&
      !activeIds.includes(this._selection.id)
    ) {
      this._selection = { type: "none" };
      this._layout?.hideInspector();
    }
  }

  returnToGraphWorkspace() {
    this.setNetworkTab("graph");
  }

  resetPanelLayout() {
    this._layout?.resetLayout();
  }

  openAuditLog() {
    this._activeWorkbenchTab = "efficiency";
    this._effOpen.audit = true;
    this._layout?.showPanel("efficiency");
    const snap = this._snap();
    this._maybeMarkEfficiencyReviewed(snap);
    this._renderWorkbench(snap);
    this._renderGuide(snap);
    const details = this._byId("wbAuditDetails");
    if (details) details.open = true;
    const summary = this._byId("wbAuditSummary");
    summary?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    summary?.focus?.({ preventScroll: true });
  }

  setLayoutOrientation(orientation) {
    if (!VALID_ORIENTATIONS.includes(orientation) || orientation === this._orientation) return;
    const snap = this._snap();
    this._layoutsByOrientation[this._orientation] = this._nodePositions;
    this._orientation = orientation;
    if (!this._layoutsByOrientation[orientation]) {
      this._layoutsByOrientation[orientation] = buildDefaultPositions(snap.agents, orientation);
    } else {
      const existing = this._layoutsByOrientation[orientation];
      for (const ag of snap.agents) {
        if (!existing[ag.id]) {
          existing[ag.id] = availablePosition(ag, existing, snap.agents, orientation);
        }
      }
    }
    this._nodePositions = this._layoutsByOrientation[orientation];
    this.graphView.setNodePositions(this._nodePositions);
    this._renderGraph(snap);
    this.animator.refreshGeometry();
    this._syncOrientationControls();
    this._save(snap);
  }

  autoArrangeLayout() {
    const snap = this._snap();
    const arranged = buildDefaultPositions(snap.agents, this._orientation);
    this._layoutsByOrientation[this._orientation] = arranged;
    this._nodePositions = arranged;
    this.graphView.setNodePositions(this._nodePositions);
    this._renderGraph(snap);
    this.animator.refreshGeometry();
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._save(snap);
  }

  _onWorkspaceSnapshot(snap) {
    this._snapshot = snap;
    const currentGraphIds = Array.from(this.graphView._nodeElements.keys());
    const nextIds = snap.agents.map((a) => a.id);
    if (
      currentGraphIds.length !== nextIds.length ||
      nextIds.some((id, i) => currentGraphIds[i] !== id)
    ) {
      this._syncAgentsToViews(snap);
    }
    this._renderAll(snap);
    this._save(snap);
  }

  select(type, id, opts = {}) {
    this._layout?.remember();
    if (!opts.preserveOrigin) {
      this._inspectorOriginTaskId = null;
    }
    this._selection = { type, id };
    if (type === "agent" && id !== "orchestrator") {
      this._preferredAgent = id;
      if (this._tour.kind === "example" && !this._tour.flags.agentSelected) {
        this._tourMark("agentSelected");
        if (!this._taskDescInput.value) {
          this._taskDescInput.value = "Summarize the settings form requirements";
        }
      }
    }
    const snap = this._snap();
    if (type === "task") {
      const item = snap.tasks.find((t) => t.task.id === id);
      if (item?.task.status === "succeeded") this._tourMark("resultViewed");
    }
    this._renderWorkbench(snap);
    this._renderGuide(snap);
    this._renderGraph(snap);
    this._renderInspector(snap);
    this._renderActivity(snap);
    this._showInspector();
  }

  _showInspector() {
    this._layout?.showInspector();
    const body = this._refs.inspectorBodyEl;
    body.scrollTop = 0;
    const title = body.querySelector("h3") || body;
    title.tabIndex = -1;
    title.focus?.({ preventScroll: true });
  }

  openAddConnection(seedAgentId = null) {
    this._layout?.remember();
    this._inspectorOriginTaskId = null;
    this._selection = { type: "add_connection", seedAgentId };
    this._renderAll(this._snap());
    this._showInspector();
  }

  setNetworkTab(tab) {
    this._activeNetworkTab = tab === "matrix" ? "matrix" : "graph";
    const isGraph = this._activeNetworkTab === "graph";
    if (this._layout) {
      if (isGraph) {
        this._layout.focusGraph();
        this.graphView.refitLabels();
      } else {
        this._layout.showPanel("permissions");
        this.matrixView.render({
          policyStore: this.policyStore,
          snapshot: this._toViewSnapshot(this._snap()),
        });
      }
      this._layout.sync();
      return;
    }
    this._refs.graphViewEl.classList.toggle("hidden", !isGraph);
    this._refs.matrixViewEl.classList.toggle("hidden", isGraph);
    if (isGraph) this.graphView.refitLabels();
    else this._renderGraph(this._snap());
  }

  applyPolicyChanges() {
    const snap = this._snap();
    const names = Object.fromEntries(snap.agents.map((a) => [a.id, a.name]));
    const record = this.policyStore.applyPending(names);
    if (record) {
      for (const [msgId, entry] of this._inTransitById.entries()) {
        if (!this.policyStore.canSend(entry.from, entry.to)) {
          this._inTransitById.delete(msgId);
          const stats = this._connectionStats.get(entry.connectionId);
          if (stats) {
            stats.inTransit = Math.max(0, stats.inTransit - 1);
          }
        }
      }
      this.animator.syncMessages(Array.from(this._inTransitById.values()));
      this._tourMark("routeApplied");
      this.workspace.setDirectedRoutes(this.policyStore.exportRoutes());
      this._setFeedback(
        `Connection updated: ${record.summary} Press a Test button below to see the permission outcome.`,
        "good"
      );
    }
  }

  cancelPolicyChanges() {
    this.policyStore.cancelPending();
    this._renderAll(this._snap());
  }

  resetPermissionsToDefaults() {
    if (this._doc.defaultView && !this._doc.defaultView.confirm("Replace applied and pending routes with the workspace defaults?")) return;
    const snap = this._snap();
    const routes = snap.preset === "example" ? EXAMPLE_DIRECTED_ROUTES : [];
    this.policyStore.syncAgents(
      snap.agents.map((a) => a.id),
      routes
    );
    this.workspace.setDirectedRoutes(this.policyStore.exportRoutes());
    this._setFeedback("Communication routes restored to workspace defaults.", "info");
  }

  _hasUserWorkspaceData(snap = this._snap()) {
    const defaultIds = ["orchestrator", "design", "frontend", "backend", "review"];
    const sameDefaultAgents =
      snap.preset === "example" &&
      snap.agents.length === defaultIds.length &&
      defaultIds.every((id, idx) => snap.agents[idx]?.id === id);
    const expected = buildDefaultPositions(snap.agents, this._orientation);
    const layoutMoved = snap.agents.some(({ id }) => {
      const a = this._nodePositions[id];
      const b = expected[id];
      return a && b && (Math.round(a.x) !== Math.round(b.x) || Math.round(a.y) !== Math.round(b.y));
    });
    const hasDraft = Boolean(
      this._taskDescInput?.value?.trim() ||
      this._ctxTitleInput?.value?.trim() ||
      this._ctxTextInput?.value?.trim() ||
      this._agentNameInput?.value?.trim()
    );
    return Boolean(
      snap.tasks.length ||
      snap.contexts.length ||
      !sameDefaultAgents ||
      snap.policyRevision > 1 ||
      layoutMoved ||
      hasDraft
    );
  }

  _confirmStart() {
    const snap = this._snap();
    if (this._busyForm || snap.executionState.busy) return false;
    const changed = this._hasUserWorkspaceData(snap);
    return !changed || !this._doc.defaultView ||
      this._doc.defaultView.confirm("Replace your current workspace with this starting point? Export first to keep a copy.");
  }

  exportWorkspaceFile() {
    try {
      const raw = this._encode();
      const link = createEl(this._doc, "a");
      if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function" && typeof Blob !== "undefined") {
        link.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
        link.download = "uao-workspace.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      this._setFeedback("Workspace exported as uao-workspace.json.", "good");
      return true;
    } catch (error) {
      this._setFeedback("Export failed. " + error.message, "bad");
      return false;
    }
  }

  startInteractiveDemo({ force = false } = {}) {
    const currentSnap = this._snap();
    if (this._busyForm || currentSnap.executionState.busy) {
      this._setFeedback(
        "Wait for the running task to finish or cancel it before starting the interactive demo.",
        "warn"
      );
      return false;
    }
    if (!force && this._tour.kind !== "demo" && this._hasUserWorkspaceData(currentSnap)) {
      this._pendingDemoConfirm = true;
      this._tour.hidden = false;
      this._renderGuide(currentSnap);
      this._byId("demoConfirmCancelBtn")?.focus?.({ preventScroll: true });
      return false;
    }
    this._pendingDemoConfirm = false;
    this._resetTransientState();
    const snap = this.workspace.reset("example");
    for (const form of ["wbTaskForm", "wbAgentForm", "wbContextForm"]) {
      this._byId(form)?.reset?.();
    }
    this._ctxActorSelect.value = "operator";
    this._taskCtxRefSelect.value = "";
    this._layoutsByOrientation = {
      [this._orientation]: buildDefaultPositions(snap.agents, this._orientation),
    };
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._syncAgentsToViews(snap);
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._selection = { type: "none" };
    this._demoState = createValueDemoState();
    this._tour = { kind: "demo", hidden: false, flags: {}, expanded: 0 };
    this._setFeedback(
      "Interactive value demo ready. Run each step to see real permissions, versioned context, and advisory reuse on UAO's browser core (provider output is simulated).",
      "info"
    );
    this._renderAll(snap);
    this._byId("demoRunStepBtn")?.focus?.({ preventScroll: true });
    this._save(snap);
    return true;
  }

  async runInteractiveDemoStep(stepId) {
    const snapBefore = this._snap();
    if (
      this._busyForm ||
      snapBefore.executionState.busy ||
      this._tour.kind !== "demo" ||
      !this._demoState
    ) {
      return { ok: false, reason: "Demo is busy or not active." };
    }
    this._busyForm = true;
    this._demoState.runningStepId = stepId;
    this._renderGuide(snapBefore);
    let res;
    try {
      res = await runValueDemoStep(stepId, this.workspace, this._demoState);
    } finally {
      this._busyForm = false;
      if (this._demoState) this._demoState.runningStepId = null;
    }

    const snap = this._snap();
    if (!res.ok) {
      this._failure(res, "Interactive demo");
      this._renderAll(snap);
      return res;
    }

    const nextPending = nextPendingValueDemoStepId(this._demoState);
    if (!nextPending) {
      this._tour.expanded = -1;
    } else {
      this._tour.expanded = VALUE_DEMO_STEPS.findIndex((s) => s.id === nextPending);
    }

    const focus = res.focus;
    if (focus?.panel === "tasks") {
      this._activeWorkbenchTab = "tasks";
      this._layout?.showPanel("tasks");
    } else if (focus?.panel === "context") {
      this._activeWorkbenchTab = "context";
      this._layout?.showPanel("context");
    } else if (focus?.panel === "efficiency") {
      this._activeWorkbenchTab = "efficiency";
      this._layout?.showPanel("efficiency");
    } else if (focus?.panel === "activity") {
      this._layout?.showPanel("activity");
    }

    if (focus?.type === "task" && focus.id) {
      this._openTaskResult(focus.id, { keepTab: true });
    } else if (focus?.type === "context" && focus.id) {
      this.select("context", focus.id);
    } else if (focus?.type === "metrics") {
      this._effOpen.metrics = true;
      this._effOpen.audit = true;
      this._activeWorkbenchTab = "efficiency";
      this._layout?.showPanel("efficiency");
    }

    const evidence = summarizeDemoStepEvidence(stepId, snap, this._demoState);
    const task1 = this._demoState.ids.task1Id
      ? snap.tasks.find((t) => t.task.id === this._demoState.ids.task1Id)
      : null;
    let action = null;
    if (stepId === "context-task" && task1 && typeof task1.result?.output === "string") {
      const outputText = task1.result.output;
      action = [
        { label: "View result", run: () => this._openTaskResult(task1.task.id) },
        {
          id: "feedbackCopyResult",
          label: "Copy result",
          run: () => void this._copyTaskOutput(task1.task.id, outputText),
        },
      ];
    } else if (stepId === "permissions") {
      action = { label: "Inspect audit log", run: () => this.openAuditLog() };
    } else if (stepId === "redundancy" && this._demoState.ids.duplicateTaskId) {
      const dupId = this._demoState.ids.duplicateTaskId;
      action = { label: "View duplicate", run: () => this._openTaskResult(dupId, { keepTab: true }) };
    }
    this._setFeedback(evidence || "Demo step completed.", "good", action);
    this._renderAll(snap);
    return res;
  }

  async runAllInteractiveDemoSteps() {
    return this.runInteractiveDemoStep("honesty");
  }

  async runExampleWorkflow() {
    if (!this._confirmStart()) return;
    this._busyForm = true;
    this._tour.flags = {};
    delete this._tour.expanded;
    this._inTransitById.clear();
    this._connectionStats.clear();
    this.animator.clear();
    this._setFeedback(
      "Auto-playing the demo: tasks, shared context and a duplicate run through the real core. Watch the map and Activity.",
      "info"
    );
    try {
      const res = await this.workspace.runExampleWorkflow();
      if (!res.ok) {
        this._failure(res, "Demo");
      } else {
        this._setFeedback(
          "Demo finished. A duplicate task is queued with a reuse recommendation. You can cancel it or run it anyway.",
          "good"
        );
      }
    } finally {
      this._busyForm = false;
      this._renderAll(this._snap());
    }
  }

  startEmptyWorkspace() {
    if (!this._confirmStart()) return;
    this._resetTransientState();
    const snap = this.workspace.reset("empty");
    this._layoutsByOrientation = {
      [this._orientation]: buildDefaultPositions(snap.agents, this._orientation),
    };
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._syncAgentsToViews(snap);
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._selection = { type: "none" };
    this._activeWorkbenchTab = "agents";
    this._layout?.hideInspector();
    this.setNetworkTab("graph");
    this._layout?.showPanel("agents");
    this._tour = { kind: "scratch", hidden: false, flags: {} };
    this._setFeedback("");
    this._renderAll(snap);
    this._agentNameInput.focus?.();
    this._save(snap);
  }

  _encode(snap = this._snap()) {
    const cam = this.graphView ? this.graphView.getCamera() : { x: 0, y: 0, zoom: this._zoom };
    return encodeWorkspace(snap, this._nodePositions, this._tour.hidden, this._zoom, {
      orientation: this._orientation,
      camera: { x: cam.x, y: cam.y },
      layouts: this._layoutsByOrientation,
    });
  }

  _save(snap, replace = false) {
    try {
      return this._storage.save(this._encode(snap), replace);
    } catch (error) {
      this._storage.unsaved(error.message);
    }
  }

  resetWorkspace() {
    return this._replaceWorkspace(null);
  }

  _replaceWorkspace(candidate) {
    if (this._busyForm || this._snap().executionState.busy) return false;
    const engine = candidate?.engine ?? new BrowserWorkspaceEngine(this._engineOptions);
    const snap = engine.getSnapshot();
    this._snapshot = snap;
    this._resetTransientState();
    this.workspace = engine;
    this._bindWorkspace(snap);
    this._demoState = null;
    this._pendingDemoConfirm = false;
    this._tour = { kind: "welcome", hidden: candidate?.guideHidden ?? false, flags: {} };
    this._orientation = candidate?.orientation ?? DEFAULT_ORIENTATION;
    this._layoutsByOrientation = this._initOrientationLayouts(
      snap.agents,
      candidate?.layouts,
      candidate?.positions,
      this._orientation
    );
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._restoredCamera = candidate?.camera ?? null;
    this._zoom = candidate?.zoom ?? 1;
    this._selection = { type: "none" };
    this._activeWorkbenchTab = "tasks";
    this._layout?.hideInspector();
    this.setNetworkTab("graph");
    this._layout?.showPanel("tasks");
    this._preferredAgent = null;
    this._ctxEditDraft = "";
    for (const form of ["wbTaskForm", "wbAgentForm", "wbContextForm"]) this._byId(form).reset?.();
    this._ctxActorSelect.value = "operator";
    this._taskCtxRefSelect.value = "";
    this._filterMode = "all";
    this._refs.activeOnlyInput.checked = this._refs.recentOnlyInput.checked = false;
    this._syncAgentsToViews(snap);
    this._applyInitialCamera(snap, Boolean(candidate));
    this._syncOrientationControls();
    this._syncZoomLabel();
    this._setFeedback(candidate ? "Workspace imported." : "Workspace reset.", "info");
    this._renderAll(snap);
    this._save(snap, true);
    return true;
  }

  async _handleCreateTask(autoStart) {
    const snap = this._snap();
    if (this._creating || this._busyForm || snap.exampleRunning) return;
    const agentId = this._taskAgentSelect.value;
    const description = this._taskDescInput.value.trim();
    const priority = this._taskPrioritySelect.value || "normal";
    const workEffect = this._taskEffectSelect.value || "pure_query";
    const ctxRefRaw = this._taskCtxRefSelect.value;

    if (!agentId) {
      this._setFeedback("Add an agent first (Agents tab), then create a task for it.", "bad");
      return;
    }
    if (!description) {
      this._setFeedback("Describe the task first, for example \"Summarize the requirements\".", "bad");
      if (typeof this._taskDescInput.focus === "function") this._taskDescInput.focus();
      return;
    }
    if (autoStart && snap.executionState.busy) {
      this._setFeedback(
        "Another task is already running. Press Queue for later to add this task to the queue, or wait for the active task to finish.",
        "warn"
      );
      return;
    }

    const contextRefs = [];
    if (ctxRefRaw) {
      const [scopeId, contextId, versionStr] = ctxRefRaw.split("|");
      const version = Number(versionStr);
      if (scopeId && contextId && Number.isInteger(version)) {
        contextRefs.push({ scopeId, contextId, version });
      }
    }

    this._creating = true;
    this._runTaskBtn.disabled = this._queueTaskBtn.disabled = true;
    let created;
    try {
      created = await this.workspace.createTask({
        description, agentId, priority, workEffect, contextRefs, autoStart: false,
      });
    } finally {
      this._creating = false;
    }
    if (!created.ok) {
      this._failure(created, "Task creation");
      this._renderAll(this._snap());
      return;
    }

    this._taskDescInput.value = "";
    if (!autoStart) {
      this._afterTaskCreated(created, false);
      this._renderAll(this._snap());
      return;
    }

    const agentName =
      this._snap().agents.find((a) => a.id === created.task.assignedAgentId)?.name ||
      "the agent";
    this._setFeedback(
      `Running "${shortText(created.task.description, 40)}" on ${agentName}. You can queue another task meanwhile.`,
      "info"
    );
    await this._handleStartTask(created.task.id, { createdRes: created });
  }

  _isRecommendation(decision) {
    return (
      !!decision &&
      (decision.kind === "reusable_result" ||
        decision.kind === "potential_duplicate" ||
        decision.kind === "in_flight_equivalent")
    );
  }

  // True while a tour step still expects the visitor to open the result themselves.
  _awaitingResultClick() {
    return (
      !this._tour.hidden && this._tour.kind !== "welcome" && !this._tour.flags.resultViewed
    );
  }

  // Shared feedback and selection after a task is created, run or duplicated.
  _afterTaskCreated(res, autoStart, duplicate = false) {
    const snap = this._snap();
    const agentName =
      snap.agents.find((a) => a.id === res.task.assignedAgentId)?.name || "the agent";
    const label = `"${shortText(res.task.description, 40)}"`;
    const taskId = res.task.id;
    const finalStatus = res.result?.status || res.task.status;
    const decision = snap.tasks.find(t => t.task.id === taskId)?.efficiencyDecision;
    const advisory = this._isRecommendation(decision);
    const engineBusy = snap.executionState.busy;

    if (!this._layout?.inspecting && (advisory || !this._awaitingResultClick())) {
      this._selection = { type: "task", id: taskId };
    }

    let text;
    let tone;
    let action;
    if (autoStart && res.result) {
      if (finalStatus === "cancelled") {
        text = `${label} was cancelled before it finished. Its history is kept.`;
        tone = "warn";
        action = { label: "View task", run: () => this._openTaskResult(taskId) };
      } else {
        text = `${label} ${finalStatus} on ${agentName}.`;
        tone = finalStatus === "succeeded" ? "good" : "bad";
        const viewAction = {
          label: finalStatus === "failed" ? "View error" : "View result",
          run: () => this._openTaskResult(taskId),
        };
        if (finalStatus === "succeeded" && typeof res.result.output === "string") {
          const outputText = res.result.output;
          action = [
            viewAction,
            {
              id: "feedbackCopyResult",
              label: "Copy result",
              run: () => void this._copyTaskOutput(taskId, outputText),
            },
          ];
        } else {
          action = viewAction;
        }
      }
    } else if (engineBusy) {
      text = duplicate
        ? `Duplicate of ${label} queued for ${agentName}. Press Run once the active task finishes.`
        : `Queued ${label} for ${agentName}. Another task is running; press Run on this task once it finishes.`;
      tone = "good";
      action = { label: "View task", run: () => this._openTaskResult(taskId) };
    } else {
      text = duplicate
        ? `Duplicate of ${label} queued for ${agentName}.`
        : `Queued ${label} for ${agentName}. Press Run on the task when you are ready.`;
      tone = "good";
      action = { label: "Run now", run: () => void this._handleStartTask(taskId) };
    }
    if (advisory) {
      const descById = Object.fromEntries(snap.tasks.map((t) => [t.task.id, t.task.description]));
      const exp = explainDecision(decision, descById, res.task.description);
      text = `${exp.title} · ${label} is queued. Nothing was skipped automatically.`;
      tone = "warn";
      action = { label: "See recommendation", run: () => this._openTaskResult(taskId) };
    }
    if (finalStatus === "failed") return this._failedTask(taskId, res.result);
    this._setFeedback(text, tone, action);
    if (advisory) this._feedback.recommendation = decision;
  }

  _failedTask(taskId, result) {
    const simulated = result?.error?.code === "simulated_task_failure";
    this._setFeedback(simulated
      ? "The failure simulation ran. Remove [simulate:fail] from the description and run a new task."
      : "Task failed. Check the agent and attached context before creating a new task.",
      "bad", { label: "View error", run: () => this._openTaskResult(taskId) },
      simulated ? "simulated_task_failure" : "Browser task / failed");
  }

  async _handleStartTask(taskId, opts = {}) {
    const snap = this._snap();
    if (this._busyForm || snap.exampleRunning) return;
    if (snap.executionState.busy) {
      this._setFeedback(
        "Another task is running. Wait for it to finish or cancel it before running this task.",
        "warn"
      );
      return;
    }
    this._renderWorkbench(snap);
    try {
      const res = await this.workspace.startTask(taskId);
      if (!res.ok) {
        this._failure(res, "Task start");
      } else {
        const status = res.result.status;
        if (opts.createdRes) {
          const updatedTask =
            this._snap().tasks.find((t) => t.task.id === taskId)?.task ||
            opts.createdRes.task;
          this._afterTaskCreated(
            { ...opts.createdRes, task: updatedTask, result: res.result },
            true
          );
          return;
        }
        if (status === "failed") return this._failedTask(taskId, res.result);
        if (status === "cancelled") {
          this._setFeedback(
            "Task cancelled before it finished. Its history is kept.",
            "warn",
            { label: "View task", run: () => this._openTaskResult(taskId) }
          );
          return;
        }
        const startActions = [
          {
            label: "View result",
            run: () => this._openTaskResult(taskId),
          },
        ];
        if (status === "succeeded" && typeof res.result.output === "string") {
          const outputText = res.result.output;
          startActions.push({
            id: "feedbackCopyResult",
            label: "Copy result",
            run: () => void this._copyTaskOutput(taskId, outputText),
          });
        }
        this._setFeedback(`Task ${status}.`, status === "succeeded" ? "good" : "warn", startActions);
        if (!this._layout?.inspecting && !this._awaitingResultClick()) {
          this._selection = { type: "task", id: taskId };
        }
      }
    } finally {
      this._renderAll(this._snap());
    }
  }

  _handleCancelTask(taskId) {
    const before = this._snap().tasks.find((t) => t.task.id === taskId);
    const wasRunning = before?.task.status === "running";
    const res = this.workspace.cancelTask(taskId);
    if (!res.ok) {
      this._failure(res, "Cancellation");
      return;
    }
    this._setFeedback(
      wasRunning
        ? "Running task cancelled. Its history is kept; you can run another task now."
        : "Queued task cancelled. It will not run, and its history is kept.",
      "warn"
    );
  }

  async _handleDuplicateTask(taskView) {
    const snap = this._snap();
    if (this._busyForm || snap.exampleRunning || this._duplicating) return;
    if (taskView.contextRefs.some(ref => ref.status === "invalidated")) {
      this._setFeedback("Cannot duplicate a task with invalidated context. In Shared context, press Use in task on an active entry and run a new task.", "bad", null, "Context reference / invalidated");
      return;
    }
    const task = taskView.task;
    const guidedSource = this._stepFiveProgress(snap).sourceId;
    const eq = task.metadata && task.metadata.equivalence;
    const contextRefs = (taskView.contextRefs || []).map((r) => ({
      scopeId: r.scopeId,
      contextId: r.contextId,
      version: r.version,
    }));
    this._duplicating = true;
    try {
      const res = await this.workspace.createTask({
        description: task.description,
        agentId: task.assignedAgentId,
        priority: task.priority || "normal",
        workEffect: eq && eq.taskType === "workspace-mutation" ? "mutates_state" : "pure_query",
        contextRefs,
        autoStart: false,
      });
      if (!res.ok) {
        this._failure(res, "Duplication");
        return;
      }
      this._activeWorkbenchTab = "tasks";
      const copy = this._snap().tasks.find(t => t.task.id === res.task.id);
      if (guidedSource === task.id && task.status === "succeeded" && eq?.taskType === "workspace-analysis" &&
          copy?.contextRefs.length && copy.contextRefs.every(ref => ref.status !== "invalidated") &&
          copy.efficiencyDecision?.kind === "reusable_result" &&
          copy.efficiencyDecision.candidateTaskId === task.id) {
        this._tourMark("contextDuplicate");
        this._tour.copyId = res.task.id;
      }
      this._afterTaskCreated(res, false, true);
      this._selection = { type: "task", id: res.task.id };
      if (this._layout?.inspecting) this._layout.showPanel("tasks");
      if (!this._isRecommendation(res.decision)) {
        const busy = this._snap().executionState.busy;
        this._setFeedback(
          "Duplicate queued. UAO made no reuse recommendation for it (for example, tasks that change state are never reused).",
          "info",
          busy
            ? { label: "View task", run: () => this._openTaskResult(res.task.id) }
            : { label: "Run now", run: () => void this._handleStartTask(res.task.id) }
        );
      }
    } finally {
      this._duplicating = false;
      this._renderAll(this._snap());
      this._feedbackEl.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    }
  }

  _handleAddAgent() {
    const name = this._agentNameInput.value.trim();
    const specialty = this._agentRoleInput.value.trim() || "Custom agent";
    const icon = this._agentIconSelect.value || "code";
    const contextWriteAllowed = this._agentPolicySelect.value !== "readonly";

    if (!name) {
      this._setFeedback("Give the agent a name, for example \"Security Auditor\".", "bad");
      if (typeof this._agentNameInput.focus === "function") this._agentNameInput.focus();
      return;
    }
    const res = this.workspace.addAgent({ name, specialty, icon, contextWriteAllowed });
    if (!res.ok) {
      this._failure(res, "Adding agent");
      return;
    }
    this._agentNameInput.value = "";
    this._agentRoleInput.value = "";
    this._layout?.hideInspector();
    this._selection = { type: "agent", id: res.agent.id };
    this._tourMark("agentAdded");
    this._renderAll(this._snap());
    this._setFeedback(
      `Added "${res.agent.name}". It can already exchange messages with the Orchestrator.`,
      "good",
      { label: "Create a task for it", run: () => this._openNewTask(res.agent.id) }
    );
  }

  _handleRemoveAgent(agentId) {
    const snap = this._snap();
    const name = snap.agents.find((a) => a.id === agentId)?.name || agentId;
    if (this._doc.defaultView && !this._doc.defaultView.confirm(
      `Remove ${name} and cancel its queued tasks?`
    )) return;
    const res = this.workspace.removeAgent(agentId);
    if (!res.ok) {
      this._failure(res, "Removing agent");
      return;
    }
    this._layout?.showPanel("agents");
    this._activeWorkbenchTab = "agents";
    this._renderWorkbench(this._snap());
    this._agentNameInput.focus?.();
    this._setFeedback(
      res.cancelledTaskIds.length > 0
        ? `Removed "${name}" and cancelled ${res.cancelledTaskIds.length} queued task(s).`
        : `Removed "${name}".`,
      "warn"
    );
  }

  _handleTestRoute(from, to) {
    const snap = this._snap();
    const nameOf = (id) => snap.agents.find((a) => a.id === id)?.name || id;
    const res = this.workspace.sendAgentMessage({
      from,
      to,
      text: `Policy-checked test handoff (${from} → ${to}).`,
    });
    if (!res.ok) {
      if (res.denied || /denied/i.test(res.reason)) {
        const conn = this.policyStore.getConnectionForPair(from, to);
        const preset = conn?.agentA === to ? nameOf(to) + " can receive" : nameOf(from) + " can send";
        this._setFeedback(
          `Denied: ${nameOf(from)} is not allowed to send to ${nameOf(to)}. Choose "${preset}" or "Both directions" on the connection, then Apply.`,
          "bad",
          {
            label: "Edit connection",
            run: () => {
              if (conn) this.select("connection", conn.id);
              else this.openAddConnection(from);
            },
          },
          "PermissionEngine / message denied"
        );
      } else {
        this._failure(res, "Message delivery");
      }
    } else {
      this._setFeedback(
        `Allowed: ${nameOf(from)} → ${nameOf(to)} was delivered (${res.decision.reasonCode}).`,
        "good"
      );
    }
  }

  _contextFits(version, contextId) {
    try {
      checkContextAddition(this._snap(), version, contextId);
      return true;
    } catch (error) {
      this._setFeedback(error.message, "bad");
      return false;
    }
  }

  _handlePublishContext() {
    const actorRaw = this._ctxActorSelect.value;
    const actorAgentId = actorRaw === "operator" ? undefined : actorRaw;
    const kind = this._ctxKindSelect.value || "technical_decision";
    const title = this._ctxTitleInput.value.trim();
    const text = this._ctxTextInput.value.trim();

    if (!this._contextFits({ kind, title, text })) return;
    const res = this.workspace.publishContext({ actorAgentId, kind, title, text });
    if (!res.ok) {
      if (res.denied) {
        this._setFeedback(
          "Publishing denied for " + actorAgentId + ". Under Advanced settings → Add as, choose You (operator) or an agent with publish access.",
          "bad", { label: "Review publisher", run: () => this._showGuideTarget(["context", "wbContextActor"]) },
          "PermissionEngine / context publication denied"
        );
      } else {
        this._failure(res, "Publishing context");
      }
      return;
    }
    this._ctxTitleInput.value = "";
    this._ctxTextInput.value = "";
    this._setFeedback(
      `Added context "${res.record.title}" (v${res.record.version}). Press Use in task to attach this version to a new task.`,
      "good",
      {
        label: "Use in task",
        run: () =>
          this._openNewTask(null, `${res.record.scopeId}|${res.record.id}|${res.record.version}`),
      }
    );
  }

  _handleUpdateContext(ctxView, text) {
    const nextText = (text || "").trim();
    if (!nextText) {
      this._setFeedback("Context content cannot be empty.", "bad");
      return;
    }
    if (!this._contextFits({ title: ctxView.current.title, text: nextText }, ctxView.current.id)) return;
    const editing = this._editingContextId;
    this._editingContextId = null;
    const res = this.workspace.updateContext({
      scopeId: ctxView.current.scopeId,
      contextId: ctxView.current.id,
      expectedVersion: ctxView.current.version,
      title: ctxView.current.title,
      text: nextText,
    });
    if (!res.ok) {
      this._editingContextId = editing;
      this._failure(res, "Context update");
      return;
    }
    this._byId("context-" + ctxView.current.id)?.focus?.();
    this._setFeedback(
      `Saved "${res.record.title}" as v${res.record.version}. Tasks attached to an older version are now marked outdated.`,
      "good"
    );
  }

  _handleInvalidateContext(ctxView) {
    const res = this.workspace.invalidateContext({
      scopeId: ctxView.current.scopeId,
      contextId: ctxView.current.id,
      expectedVersion: ctxView.current.version,
      reason: "Invalidated from browser workbench",
    });
    if (!res.ok) {
      this._failure(res, "Context invalidation");
      return;
    }
    this._setFeedback(
      `Invalidated "${ctxView.current.title}". It can no longer be attached or edited, and tasks using it are flagged.`,
      "warn"
    );
  }

  // --- Navigation helpers ---

  _openTaskResult(taskId, opts = {}) {
    if (!opts.keepTab) {
      this._activeWorkbenchTab = "tasks";
    }
    if (opts.originTaskId) {
      this._inspectorOriginTaskId = opts.originTaskId;
      this.select("task", taskId, { preserveOrigin: true });
    } else {
      this.select("task", taskId);
    }
  }

  _openNewTask(agentId, ctxValue = null) {
    this._activeWorkbenchTab = "tasks";
    this._layout?.showPanel("tasks");
    if (agentId) {
      this._preferredAgent = agentId;
      this._selection = { type: "agent", id: agentId };
    }
    this._renderAll(this._snap());
    if (ctxValue) {
      this._taskCtxRefSelect.value = ctxValue;
      this._renderGuide(this._snap());
    }
    if (typeof this._taskDescInput.focus === "function") this._taskDescInput.focus();
  }

  _openConnections(agentId) {
    this.openAddConnection(agentId);
  }

  // --- Guided tour ---

  _maybeMarkEfficiencyReviewed(snap) {
    if (!this._tour.flags.contextDuplicate) return;
    const hasActiveReuse = snap.tasks.some(
      (t) => t.task.id === this._tour.copyId && t.efficiencyDecision?.kind === "reusable_result"
    );
    if (hasActiveReuse) {
      this._tourMark("efficiencyReviewed");
    }
  }

  _stepFiveProgress(snap) {
    const f = this._tour.flags;
    const activeContexts = snap.contexts.filter((c) => c.current.status === "active");
    const latestActiveCtx = activeContexts.at(-1) || null;
    const selectedRef = this._taskCtxRefSelect.value;
    const hasSelectedActiveRef = Boolean(
      selectedRef &&
        activeContexts.some((c) =>
          c.history.some((v) => `${v.scopeId}|${v.id}|${v.version}` === selectedRef)
        )
    );
    const selectedEffect = this._taskEffectSelect.value || "pure_query";
    const isReadOnlySelected = selectedEffect === "pure_query";
    const hasValidContext = (refs) =>
      refs.length > 0 && refs.every((r) => r.status !== "invalidated");
    const matchesSelectedRef = (refs) =>
      !hasSelectedActiveRef ||
      refs.some((r) => `${r.scopeId}|${r.contextId}|${r.version}` === selectedRef);

    const eligibleSource = snap.tasks.findLast(
      ({ task, contextRefs }) =>
        task.status === "succeeded" &&
        task.metadata?.equivalence?.taskType === "workspace-analysis" &&
        snap.agents.some((a) => a.id === task.assignedAgentId) &&
        hasValidContext(contextRefs) &&
        matchesSelectedRef(contextRefs)
    );
    const runningValidReadOnly = snap.tasks.findLast(
      ({ task, contextRefs }) =>
        task.status === "running" &&
        task.metadata?.equivalence?.taskType === "workspace-analysis" &&
        hasValidContext(contextRefs) &&
        matchesSelectedRef(contextRefs)
    );
    const queuedValidReadOnly = snap.tasks.findLast(
      ({ task, contextRefs }) =>
        task.status === "queued" &&
        task.metadata?.equivalence?.taskType === "workspace-analysis" &&
        hasValidContext(contextRefs) &&
        matchesSelectedRef(contextRefs)
    );
    const activeReuseTask = snap.tasks.findLast(
      (t) => t.task.id === this._tour.copyId && t.efficiencyDecision?.kind === "reusable_result"
    );

    const m1Done = activeContexts.length > 0 || !!f.contextDuplicate;
    const m2Done =
      m1Done &&
      (!!eligibleSource ||
        hasSelectedActiveRef ||
        !!runningValidReadOnly ||
        !!queuedValidReadOnly ||
        !!f.contextDuplicate);
    const m3Done =
      m2Done &&
      (!!eligibleSource ||
        !!runningValidReadOnly ||
        !!queuedValidReadOnly ||
        isReadOnlySelected ||
        !!f.contextDuplicate);
    const m4Done = m3Done && (!!eligibleSource || !!f.contextDuplicate);
    const m5Done = !!f.contextDuplicate;
    const m6Done = !!f.contextDuplicate && !!f.efficiencyReviewed && !!activeReuseTask;

    const milestones = [
      { id: "publish", label: "Publish shared context", done: m1Done },
      { id: "attach", label: "Attach context to a task", done: m2Done },
      { id: "readonly", label: "Select read-only task type", done: m3Done },
      { id: "run", label: "Run task to success", done: m4Done },
      { id: "duplicate", label: "Duplicate the successful task", done: m5Done },
      { id: "efficiency", label: "Check reuse in Efficiency", done: m6Done },
    ];

    let currentIndex = milestones.findIndex((m) => !m.done);
    const requiredComplete = m5Done;
    if (currentIndex === -1) currentIndex = 5;

    let actionTitle = milestones[currentIndex].label;
    let actionText = "";
    let recoveryNote = "";
    let target = ["context", "wbContextTitle"];

    const useContextBtn =
      latestActiveCtx && this._editingContextId !== latestActiveCtx.current.id;
    const latestWithContext = snap.tasks.findLast((t) => hasValidContext(t.contextRefs));
    const latestInvalidatedTask = snap.tasks.findLast((t) =>
      t.contextRefs.some((r) => r.status === "invalidated")
    );

    if (!m1Done) {
      actionText =
        "In Shared context, enter a Title (e.g. Session policy) and Content, then press Add context.";
      if (snap.contexts.length > 0) {
        recoveryNote =
          "Your previous context was invalidated. Publish a new active entry to continue.";
      }
      target = ["context", "wbContextTitle"];
    } else if (!m2Done) {
      actionText =
        "Press Use in task on an active entry in Shared context, or choose it under Shared context (optional) in Tasks.";
      if (latestInvalidatedTask) {
        recoveryNote =
          "Tasks using invalidated context cannot be reused. Attach an active context entry to a new task.";
      } else if (snap.tasks.some((t) => t.task.status === "succeeded")) {
        recoveryNote =
          "Earlier tasks without active shared context do not qualify here. Attach an active context entry first.";
      }
      target = useContextBtn
        ? ["context", "use-" + latestActiveCtx.current.id]
        : ["tasks", "wbTaskContextRef"];
    } else if (!m3Done) {
      actionText =
        "Under More options → Task type in Tasks, choose Read-only query (result can be reused).";
      recoveryNote =
        "State-changing tasks are never reused, so duplicating them will not produce a reuse recommendation.";
      target = ["tasks", "wbTaskEffect"];
    } else if (!m4Done) {
      if (runningValidReadOnly) {
        actionText = "Wait for the running read-only task to finish.";
        target = ["tasks", "wbTaskList"];
      } else if (queuedValidReadOnly) {
        actionText =
          "Press Run on the queued read-only task and wait for it to succeed.";
        target = ["tasks", "run-" + queuedValidReadOnly.task.id];
      } else {
        actionText =
          "In Tasks, enter a Task description (e.g. Check session timeout) and press Run task, then wait for success.";
        if (latestWithContext?.task.status === "failed") {
          recoveryNote =
            "The last task with context failed. Remove [simulate:fail] if present and run a new read-only task.";
        } else if (
          latestWithContext?.task.metadata?.equivalence?.taskType === "workspace-mutation"
        ) {
          recoveryNote =
            "The last task with context changes state and cannot be reused. Run a read-only task instead.";
        }
        target = ["tasks", "wbTaskDescription"];
      }
    } else if (!m5Done) {
      actionText = `Press Duplicate once on "${shortText(eligibleSource.task.description, 42)}". The copy stays queued; UAO will not run it automatically.`;
      target = ["tasks", "duplicate-" + eligibleSource.task.id];
    } else if (!m6Done) {
      actionTitle = activeReuseTask
        ? "Reuse recommendation ready in Efficiency"
        : "Step completed";
      if (activeReuseTask) {
        actionText =
          "Your duplicated task stays queued with a reuse recommendation. Open Efficiency → Redundancy recommendations to inspect it, or run/cancel the queued copy in Tasks. Nothing runs automatically.";
      } else {
        actionText =
          "This step is complete. Your earlier reuse recommendation is no longer active (for example, context was invalidated or the copy was run/cancelled).";
        recoveryNote =
          "Publish or attach active context, run a read-only task, and duplicate it again to see a new active reuse recommendation in Efficiency.";
      }
      target = ["efficiency", "wbEfficiencyRecs"];
    } else {
      actionTitle = "Reuse recommendation reviewed";
      actionText =
        "You verified Reuse recommended in Efficiency. UAO never skips or runs copies automatically; choose Run or Cancel in Tasks.";
      target = ["efficiency", "wbEfficiencyRecs"];
    }

    const fullInstructions = [
      "In Shared context, enter Title and Content and press Add context. If denied, choose You (operator) under Advanced settings → Add as.",
      "Press Use in task on the active entry (or pick it under Shared context (optional) in Tasks).",
      "Under More options → Task type, choose Read-only query (result can be reused), enter a description and press Run task.",
      "Wait for success, then press Duplicate once on that same row. The copy stays queued until you run or cancel it.",
      "Open Efficiency → Redundancy recommendations to review Reuse recommended. Invalidating context expires the recommendation.",
    ];

    return {
      sourceId: eligibleSource?.task.id,
      milestones,
      currentIndex,
      requiredComplete,
      efficiencyReviewed: m6Done,
      actionTitle,
      actionText,
      recoveryNote,
      target,
      fullInstructions,
    };
  }

  _tourSteps(snap) {
    const f = this._tour.flags;
    const workers = snap.agents.filter(a => a.id !== "orchestrator");
    const result = snap.tasks.findLast(t => t.task.status === "succeeded");
    const stepFive = this._stepFiveProgress(snap);
    const add = ["agents", "wbAgentName"];
    const run = ["tasks", "wbTaskDescription"];
    const missing = "In Agents, enter an Agent name and press Add agent.";
    const scratch = this._tour.kind === "scratch";
    return [
      {
        label: scratch ? "Add an agent" : "Select an agent",
        done: workers.length > 0 && !!(scratch ? f.agentAdded : f.agentSelected),
        instructions: [scratch
          ? "Give the Orchestrator a teammate. No setup needed. " + missing
          : "Choose who will run your task. In Agents, click a worker’s name, for example Frontend. If only the Orchestrator remains, add an agent first."],
        target: scratch || !workers.length ? add : ["agents", "workerName"],
      },
      {
        label: "Run a task", done: !!result,
        instructions: [
          "Try a simulated request. In Tasks, check Assign to agent (the Orchestrator can work alone), enter a Task description such as Review the form and press Run task.",
          "Wait for success. For a queued task press Run. If it failed, remove [simulate:fail] and submit a new task.",
        ],
        target: run,
      },
      {
        label: "Open the result", done: !!f.resultViewed,
        instructions: ["Inspect the simulated output. In Tasks, press View result on a successful row to open the Inspector. No successful row yet? Complete Run a task first."],
        target: result ? ["tasks", "result-" + result.task.id] : run,
      },
      {
        label: "Change a connection", done: !!f.routeApplied,
        instructions: [
          "Control who may send messages. You need two agents besides the Orchestrator. " + (workers.length < 2 ? missing + " Repeat until you have two." : "Orchestrator links are fixed."),
          "Open Edit connections. Under Select pair choose two different workers, then Configure pair. Choose a different direction and press Apply. If Apply is missing, change the selected preset.",
        ],
        target: workers.length < 2 ? add : [null, this._selection.type === "add_connection" && this._layout?.inspecting ? "addConnAgentA" : "editConnections"],
      },
      {
        label: "Share context, then duplicate",
        done: !!f.contextDuplicate,
        progressive: stepFive,
        instructions: stepFive.fullInstructions,
        target: stepFive.target,
      },
    ];
  }

  _showGuideTarget([tab, id]) {
    if (id === "editConnections") this.setNetworkTab("graph");
    if (tab) {
      this._layout?.showPanel(tab);
      this._activeWorkbenchTab = tab;
      const snap = this._snap();
      if (tab === "efficiency") this._maybeMarkEfficiencyReviewed(snap);
      this._renderWorkbench(snap);
      this._renderGuide(snap);
    }
    const target = this._byId(id);
    if (!target) return;
    let ancestor = target.parentNode;
    while (ancestor) {
      if (ancestor.tagName && ancestor.tagName.toLowerCase() === "details") {
        ancestor.open = true;
      }
      ancestor = ancestor.parentNode;
    }
    clearTimeout(this._highlightTimer);
    this._highlight?.classList.remove("guide-target");
    this._highlight = target;
    if (target.tagName === "DIV") target.tabIndex = -1;
    target.focus?.({ preventScroll: true });
    target.scrollIntoView?.({ block: target.offsetHeight > target.parentElement?.clientHeight ? "start" : "center", inline: "nearest", behavior: "instant" });
    target.classList.add("guide-target");
    this._highlightTimer = setTimeout(() => target.classList.remove("guide-target"), 2400);
  }

  _tourMark(flag) {
    if (this._tour.kind === "welcome") return;
    this._tour.flags[flag] = true;
  }

  _buildGuide() {
    this._guideEl = createEl(this._doc, "section", "guide");
    this._guideEl.id = "uaoGuide";
    this._guideEl.setAttribute("aria-label", "Getting started guide");
    const anchor = this._refs.workspaceEl ?? this._root.querySelector("#webWorkbenchPanel");
    if (this._refs.mainEl && anchor?.parentNode === this._refs.mainEl) {
      this._refs.mainEl.insertBefore(this._guideEl, anchor);
    }
  }

  _renderGuide(snap) {
    const el = this._guideEl;
    if (!el) return;
    const expanded = el.querySelector(".guide-more")?.open;
    const focusId = el.contains?.(this._doc.activeElement) && this._doc.activeElement?.id;
    el.replaceChildren();
    el.classList.toggle("hidden", this._tour.hidden);
    if (this._guideToggleBtn) {
      this._guideToggleBtn.setAttribute("aria-pressed", String(!this._tour.hidden));
    }
    if (this._tour.hidden) return;

    const mkBtn = (label, cls, id, handler, title) => {
      const b = createEl(this._doc, "button", cls, label);
      b.type = "button";
      if (id) b.id = id;
      if (title) b.title = title;
      b.addEventListener("click", handler);
      return b;
    };
    const hideBtn = mkBtn(
      "Hide guide",
      "btn-quiet",
      "guideCloseBtn",
      () => {
        this._tour.hidden = true;
        this._save();
        this._guideToggleBtn.focus?.();
        this._renderGuide(this._snap());
      },
      "Hide this guide. Reopen it with the Guide button."
    );

    const renderSafeConfirm = () => {
      const box = createEl(this._doc, "div", "demo-confirm");
      box.id = "demoSafeConfirm";
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-label", "Confirm loading interactive demonstration");
      box.append(
        createEl(this._doc, "strong", "", "Keep your current workspace?"),
        createEl(
          this._doc,
          "p",
          "small muted",
          "Your workspace has existing data. Starting the interactive demo loads the example team and clears session tasks, while preserving your custom panel layout."
        )
      );
      const btns = createEl(this._doc, "div", "guide-actions");
      btns.append(
        mkBtn(
          "Export workspace first",
          "",
          "demoConfirmExportBtn",
          () => this.exportWorkspaceFile(),
          "Download a JSON copy of your current workspace before loading the demo"
        ),
        mkBtn(
          "Start demo (replace workspace)",
          "primary",
          "demoConfirmProceedBtn",
          () => this.startInteractiveDemo({ force: true }),
          "Replace workspace data with the interactive demo while keeping your panel layout"
        ),
        mkBtn(
          "Keep my workspace",
          "btn-quiet",
          "demoConfirmCancelBtn",
          () => {
            this._pendingDemoConfirm = false;
            this._renderGuide(this._snap());
          },
          "Cancel and keep all current workspace data unchanged"
        )
      );
      box.appendChild(btns);
      return box;
    };

    if (this._tour.kind === "welcome") {
      const text = createEl(this._doc, "div", "guide-text");
      text.append(
        createEl(this._doc, "strong", "", "New to UAO? Pick a starting point."),
        createEl(
          this._doc,
          "span",
          "muted",
          "See deterministic permissions, versioned shared context, and advisory reuse running on UAO's browser core (provider output is simulated)."
        )
      );
      const actions = createEl(this._doc, "div", "guide-actions");
      actions.append(
        mkBtn(
          "Interactive value demo",
          "primary",
          "guideDemoBtn",
          () => this.startInteractiveDemo(),
          "Walk through 5 real interactive steps proving permissions, versioned context, and advisory reuse"
        ),
        mkBtn(
          "Try example workflow",
          "",
          "guideExampleBtn",
          () => this.startExampleTour(),
          "Load a ready-made team and follow the hands-on 5-step tour"
        ),
        mkBtn(
          "Start from scratch",
          "",
          "guideScratchBtn",
          () => this.startEmptyWorkspace(),
          "Begin with only the Orchestrator and add your own agents"
        ),
        hideBtn
      );
      el.append(text, actions);
      if (this._pendingDemoConfirm) {
        el.appendChild(renderSafeConfirm());
      }
      return;
    }

    if (this._tour.kind === "demo" && this._demoState) {
      const demoSteps = VALUE_DEMO_STEPS;
      const doneCount = demoSteps.filter((s) => this._demoState.completed[s.id]).length;
      const allDone = isValueDemoComplete(this._demoState);
      const nextPendingId = nextPendingValueDemoStepId(this._demoState);
      const currentIdx = nextPendingId
        ? demoSteps.findIndex((s) => s.id === nextPendingId)
        : -1;
      const selected =
        typeof this._tour.expanded === "number"
          ? this._tour.expanded
          : currentIdx;
      const step = selected >= 0 ? demoSteps[selected] : undefined;

      el.classList.toggle("guide-complete", allDone);

      const head = createEl(this._doc, "div", "guide-head");
      head.append(
        createEl(
          this._doc,
          "strong",
          "",
          allDone ? "Demo complete" : "Interactive value demo"
        ),
        createEl(
          this._doc,
          "span",
          allDone ? "small mono text-good" : "small mono muted",
          allDone
            ? `${doneCount} of ${demoSteps.length} done · Complete`
            : `${doneCount} of ${demoSteps.length} done`
        )
      );
      const headActions = createEl(this._doc, "div", "guide-actions");
      if (!allDone) {
        const runAllBtn = mkBtn(
          this._demoState.runningStepId ? "Running…" : "Run all steps",
          "",
          "demoRunAllBtn",
          () => void this.runAllInteractiveDemoSteps(),
          "Execute all remaining demonstration steps through UAO's real browser core"
        );
        runAllBtn.disabled = this._busyForm || snap.executionState.busy;
        headActions.appendChild(runAllBtn);
      } else {
        headActions.appendChild(
          mkBtn(
            "Open Efficiency",
            "",
            "guideEfficiencyBtn",
            () => this._showGuideTarget(["efficiency", "wbEfficiencyRecs"]),
            "Open Efficiency to inspect advisory reuse recommendations and metrics"
          )
        );
      }
      const replayBtn = mkBtn(
        "Replay demo",
        "",
        "demoReplayBtn",
        () => this.startInteractiveDemo({ force: true }),
        "Reset the demo session cleanly while keeping your custom panel layout"
      );
      replayBtn.disabled = this._busyForm || snap.executionState.busy;
      headActions.append(
        replayBtn,
        mkBtn(
          "Change start",
          "btn-quiet",
          "guideRestartBtn",
          () => {
            this._pendingDemoConfirm = false;
            this._tour = { kind: "welcome", hidden: false, flags: {} };
            this._renderGuide(this._snap());
            this._byId("guideDemoBtn")?.focus?.();
          },
          "Go back to the starting choices"
        ),
        hideBtn
      );
      head.appendChild(headActions);

      const list = createEl(this._doc, "ol", "guide-steps");
      demoSteps.forEach((s, i) => {
        const isDone = Boolean(this._demoState.completed[s.id]);
        const isCurrent = i === currentIdx;
        const li = createEl(this._doc, "li", isDone ? "done" : isCurrent ? "current" : "");
        if (isCurrent) li.setAttribute("aria-current", "step");
        const button = mkBtn(s.label, "guide-step", "guideStep" + (i + 1), () => {
          this._tour.expanded = i === selected ? -1 : i;
          this._renderGuide(this._snap());
        });
        button.setAttribute(
          "aria-label",
          `Step ${i + 1}: ${s.label}${isDone ? ", completed" : ""}`
        );
        button.setAttribute("aria-expanded", String(i === selected));
        button.setAttribute("aria-controls", "guideDetail");
        li.appendChild(button);
        list.appendChild(li);
      });

      const detail = createEl(this._doc, "div", "guide-detail");
      detail.id = "guideDetail";
      detail.hidden = !step;
      if (step) {
        const isDone = Boolean(this._demoState.completed[step.id]);
        const isRunning = this._demoState.runningStepId === step.id;
        const info = createEl(this._doc, "div", "guide-current-action");
        info.append(
          createEl(this._doc, "strong", "", `${selected + 1}. ${step.label}`),
          createEl(this._doc, "span", "demo-mechanism mono", step.mechanism),
          createEl(this._doc, "p", "small", step.objective)
        );
        const evidence = summarizeDemoStepEvidence(step.id, snap, this._demoState);
        if (evidence) {
          info.appendChild(createEl(this._doc, "p", "small demo-evidence", evidence));
        }

        const controlsRow = createEl(this._doc, "div", "guide-detail-actions");
        if (!isDone) {
          const runBtn = mkBtn(
            isRunning ? "Running…" : step.actionLabel,
            "primary",
            "demoRunStepBtn",
            () => void this.runInteractiveDemoStep(step.id),
            `Execute step ${selected + 1} on the real in-browser UAO core`
          );
          runBtn.disabled = this._busyForm || snap.executionState.busy;
          controlsRow.appendChild(runBtn);
        } else if (nextPendingId) {
          const nextIdx = demoSteps.findIndex((s) => s.id === nextPendingId);
          controlsRow.appendChild(
            mkBtn(
              `Next: ${demoSteps[nextIdx].label}`,
              "primary",
              "demoNextStepBtn",
              () => {
                this._tour.expanded = nextIdx;
                this._renderGuide(this._snap());
                this._byId("demoRunStepBtn")?.focus?.({ preventScroll: true });
              }
            )
          );
        }

        if (step.id === "context-task" && isDone && this._demoState.ids.task1Id) {
          const t1 = snap.tasks.find((t) => t.task.id === this._demoState.ids.task1Id);
          if (t1) {
            controlsRow.appendChild(
              mkBtn("View result", "", "demoInspectResultBtn", () =>
                this._openTaskResult(t1.task.id)
              )
            );
            if (typeof t1.result?.output === "string") {
              const out = t1.result.output;
              controlsRow.appendChild(
                mkBtn("Copy result", "", "demoCopyResultBtn", () =>
                  void this._copyTaskOutput(t1.task.id, out)
                )
              );
            }
          }
        } else if (step.id === "permissions" && isDone) {
          controlsRow.appendChild(
            mkBtn("Inspect audit log", "", "demoInspectAuditBtn", () => this.openAuditLog())
          );
        } else if (step.id === "redundancy" && isDone && this._demoState.ids.duplicateTaskId) {
          const dupId = this._demoState.ids.duplicateTaskId;
          controlsRow.appendChild(
            mkBtn("Inspect duplicate", "", "demoInspectDupBtn", () =>
              this._openTaskResult(dupId, { keepTab: true })
            )
          );
        } else if (step.id === "honesty" && isDone) {
          controlsRow.appendChild(
            mkBtn("Inspect audit log", "", "demoInspectAuditBtn", () => this.openAuditLog())
          );
        }

        controlsRow.appendChild(
          mkBtn("Show me where", "", "guideLocate", () => this._showGuideTarget(step.target))
        );
        detail.append(info, controlsRow);
      }

      const eff = snap.efficiencySummary;
      const hint = createEl(
        this._doc,
        "p",
        "guide-hint small",
        allDone
          ? `All 5 value pillars verified on UAO's real browser core (${eff.executed} executed, ${eff.pending} queued not executed, ${eff.cancelledWithoutInvocation} cancelled before run; provider output is simulated; tokens, cost, quota, and savings remain Unknown). Click any step to review, replay, or hide this guide.`
          : "Click any step to review, or run steps in order. Your panel docking layout is preserved."
      );
      el.append(head, list, detail);
      if (!step || allDone) el.appendChild(hint);
      if (focusId) this._byId(focusId)?.focus?.({ preventScroll: true });
      return;
    }

    const steps = this._tourSteps(snap);
    const doneCount = steps.filter((s) => s.done).length;
    const allDone = doneCount === steps.length;
    const currentIndex = steps.findIndex((s) => !s.done);
    const current = currentIndex >= 0 ? steps[currentIndex] : undefined;

    // Advance expanded step when the step the user was working on genuinely completes,
    // and transition into a compact completion state when all 5 steps finish.
    const wasAllDone =
      Array.isArray(this._tour.prevDone) &&
      this._tour.prevDone.length === steps.length &&
      this._tour.prevDone.every(Boolean);

    if (allDone && !wasAllDone) {
      this._tour.expanded = -1;
    } else if (
      Array.isArray(this._tour.prevDone) &&
      typeof this._tour.expanded === "number" &&
      this._tour.expanded >= 0
    ) {
      const idx = this._tour.expanded;
      if (!this._tour.prevDone[idx] && steps[idx]?.done) {
        const nextAfter = steps.findIndex((s, i) => i > idx && !s.done);
        if (nextAfter >= 0) {
          this._tour.expanded = nextAfter;
        } else if (idx !== 4 && currentIndex >= 0) {
          this._tour.expanded = currentIndex;
        }
      }
    }
    this._tour.prevDone = steps.map((s) => s.done);

    el.classList.toggle("guide-complete", allDone);

    const head = createEl(this._doc, "div", "guide-head");
    head.append(
      createEl(
        this._doc,
        "strong",
        "",
        allDone
          ? "Guide complete"
          : this._tour.kind === "example"
            ? "Example tour"
            : "Getting started"
      ),
      createEl(
        this._doc,
        "span",
        allDone ? "small mono text-good" : "small mono muted",
        allDone ? `${doneCount} of ${steps.length} done · Complete` : `${doneCount} of ${steps.length} done`
      )
    );
    const headActions = createEl(this._doc, "div", "guide-actions");
    if (allDone) {
      headActions.appendChild(
        mkBtn(
          "Open Efficiency",
          "",
          "guideEfficiencyBtn",
          () => this._showGuideTarget(["efficiency", "wbEfficiencyRecs"]),
          "Open Efficiency to inspect advisory reuse recommendations"
        )
      );
    } else if (this._tour.kind === "example") {
      const auto = mkBtn(
        "Auto-play demo",
        "",
        "guideAutoplayBtn",
        () => void this.runExampleWorkflow(),
        "Run a scripted sequence of tasks and context changes through the real core"
      );
      auto.disabled = this._busyForm || snap.exampleRunning;
      headActions.appendChild(auto);
    }
    headActions.append(
      mkBtn(
        "Change start",
        "btn-quiet",
        "guideRestartBtn",
        () => {
          this._tour = { kind: "welcome", hidden: false, flags: {} };
          this._renderGuide(this._snap());
          this._byId("guideExampleBtn")?.focus?.();
        },
        "Go back to the starting choices"
      ),
      hideBtn
    );
    head.appendChild(headActions);

    const list = createEl(this._doc, "ol", "guide-steps");
    const selected = this._tour.expanded ?? (current ? steps.indexOf(current) : -1);
    const step = selected >= 0 ? steps[selected] : undefined;
    steps.forEach((s, i) => {
      const li = createEl(this._doc, "li", s.done ? "done" : s === current ? "current" : "");
      if (s === current) li.setAttribute("aria-current", "step");
      const button = mkBtn(s.label, "guide-step", "guideStep" + (i + 1), () => {
        this._tour.expanded = i === selected ? -1 : i;
        this._renderGuide(this._snap());
      });
      button.setAttribute("aria-label", `Step ${i + 1}: ${s.label}${s.done ? ", completed" : ""}`);
      button.setAttribute("aria-expanded", String(i === selected));
      button.setAttribute("aria-controls", "guideDetail");
      li.appendChild(button);
      list.appendChild(li);
    });
    const hint = createEl(
      this._doc,
      "p",
      "guide-hint small",
      allDone
        ? "All 5 steps are complete. Queued duplicate tasks stay paused until you run or cancel them. Click any step to review, open Efficiency, or hide this guide."
        : "Select any step for help, including completed steps."
    );
    const detail = createEl(this._doc, "div", "guide-detail");
    detail.id = "guideDetail";
    detail.hidden = !step;
    if (step) {
      if (step.progressive) {
        const prog = step.progressive;
        const actionBox = createEl(this._doc, "div", "guide-current-action");
        actionBox.id = "guideStep5Action";
        const headingText = prog.requiredComplete
          ? `Completed · ${prog.actionTitle}`
          : `Next (${prog.currentIndex + 1}/5): ${prog.actionTitle}`;
        actionBox.append(
          createEl(this._doc, "strong", "", headingText),
          createEl(this._doc, "p", "small", prog.actionText)
        );
        if (prog.recoveryNote) {
          actionBox.appendChild(
            createEl(this._doc, "p", "small text-warn guide-recovery", prog.recoveryNote)
          );
        }
        const milestonesEl = createEl(this._doc, "ol", "guide-milestones");
        milestonesEl.id = "guideStep5Milestones";
        prog.milestones.forEach((m, idx) => {
          const itemCls = m.done
            ? "done"
            : !prog.requiredComplete && idx === prog.currentIndex
              ? "current"
              : "";
          const li = createEl(this._doc, "li", itemCls, m.label);
          li.setAttribute("data-milestone", m.id);
          if (!prog.requiredComplete && idx === prog.currentIndex && !m.done) {
            li.setAttribute("aria-current", "step");
          }
          milestonesEl.appendChild(li);
        });
        const controlsRow = createEl(this._doc, "div", "guide-detail-actions");
        controlsRow.appendChild(
          mkBtn(
            prog.requiredComplete ? "Open Efficiency" : "Show me where",
            "",
            "guideLocate",
            () => this._showGuideTarget(step.target)
          )
        );
        const more = createEl(this._doc, "details", "guide-more");
        more.appendChild(createEl(this._doc, "summary", "", "Full instructions"));
        const fullList = createEl(this._doc, "ol");
        for (const line of prog.fullInstructions) {
          fullList.appendChild(createEl(this._doc, "li", "", line));
        }
        more.open = !!expanded;
        more.append(milestonesEl, fullList);
        detail.append(actionBox, controlsRow, more);
      } else {
        const instructions = createEl(this._doc, "ol");
        for (const line of step.instructions) instructions.appendChild(createEl(this._doc, "li", "", line));
        detail.append(createEl(this._doc, "strong", "", step.label), instructions,
          mkBtn("Show me where", "", "guideLocate", () => this._showGuideTarget(step.target)));
        if (step.next) detail.appendChild(createEl(this._doc, "span", "small", step.next));
      }
    }
    el.append(head, list, detail);
    if (!step || allDone) el.appendChild(hint);
    if (focusId) this._byId(focusId)?.focus?.({ preventScroll: true });
  }

  startExampleTour() {
    if (!this._confirmStart()) return;
    this._resetTransientState();
    const snap = this.workspace.reset("example");
    this._layoutsByOrientation = {
      [this._orientation]: buildDefaultPositions(snap.agents, this._orientation),
    };
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._syncAgentsToViews(snap);
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._selection = { type: "none" };
    this._activeWorkbenchTab = "agents";
    this._layout?.hideInspector();
    this.setNetworkTab("graph");
    this._layout?.showPanel("agents");
    this._tour = { kind: "example", hidden: false, flags: {} };
    this._taskDescInput.value = "";
    this._setFeedback("");
    this._renderAll(snap);
    this._byId("guideStep1")?.focus?.();
    this._save(snap);
  }

  _resetTransientState() {
    this._inTransitById.clear();
    this._connectionStats.clear();
    this._recentConnections.clear();
    this.animator.clear();
    this._editingContextId = null;
    this._inspectorOriginTaskId = null;
  }

  _syncZoomLabel() {
    this._refs.zoomOutBtn.disabled = this._zoom <= MIN_ZOOM;
    this._refs.zoomInBtn.disabled = this._zoom >= MAX_ZOOM;
    this._refs.zoomResetBtn.setAttribute(
      "aria-label",
      `${Math.round(this._zoom * 100)}% · Reset zoom to 100%`
    );
    this._refs.zoomResetBtn.textContent = `${Math.round(this._zoom * 100)}%`;
  }

  _syncOrientationControls() {
    this._refs.layoutLRBtn?.setAttribute("aria-pressed", String(this._orientation === "lr"));
    this._refs.layoutTBBtn?.setAttribute("aria-pressed", String(this._orientation === "tb"));
  }

  _syncLayoutResetButton() {
    this._refs.resetLayoutBtn.classList.remove("hidden");
  }

  _toViewSnapshot(snap) {
    const connStats = {};
    for (const [id, st] of this._connectionStats.entries()) {
      connStats[id] = st;
    }
    return {
      status: snap.executionState.busy ? "Running" : "Ready",
      policyRevision: snap.policyRevision,
      agentStatuses: snap.agentStatuses,
      agentStats: snap.agentStats,
      connectionStats: connStats,
      events: snap.events,
    };
  }

  _renderAll(snap) {
    const previous = this._feedback.recommendation;
    if (previous && !snap.tasks.some(item => item.efficiencyDecision === previous)) {
      this._setFeedback("");
    }
    const focused = this._doc.activeElement;
    const focusId = focused?.id;
    this._renderHeader(snap);
    this._renderWorkbench(snap);
    this._renderGuide(snap);
    this._renderGraph(snap);
    const technical = this._refs.inspectorBodyEl.querySelector(".wb-options")?.open;
    this._renderInspector(snap);
    const details = this._refs.inspectorBodyEl.querySelector(".wb-options");
    if (details && technical) details.open = true;
    this._renderActivity(snap);
    this._renderSummary(snap);
    this._renderFooter(snap);
    if (focusId && this._doc.activeElement === this._doc.body) {
      const restored = this._byId(focusId);
      restored?.focus?.({ preventScroll: true });
      if (focusId === "contextEdit") restored?.setSelectionRange(focused.selectionStart, focused.selectionEnd);
    }
  }

  _renderHeader(snap) {
    this._refs.workspaceLabel.textContent = snap.workspaceLabel;
    this._refs.modeIndicator.setAttribute("data-mode", "browser_core");
    this._refs.modeDot.setAttribute("data-tone", "warn");
    this._refs.modeLabel.textContent = snap.executionState.busy ? "Simulated · Running" : "Simulated";
    this._refs.modeIndicator.title =
      "UAO's orchestration core runs in your browser. Model responses are simulated, not real AI inference.";

    this._refs.runLabel.textContent = `${snap.executionState.busy ? "Running" : "Idle"} · ${snap.tasks.length} task${snap.tasks.length === 1 ? "" : "s"} · ${snap.agents.length} agent${snap.agents.length === 1 ? "" : "s"}`;

    this._refs.playBtn.disabled = this._busyForm || snap.exampleRunning;
  }

  _renderWorkbench(snap) {
    for (const [tabId, btn] of Object.entries(this._wbTabBtns)) {
      btn.setAttribute("aria-pressed", String(tabId === this._activeWorkbenchTab));
      const pane = this._byId("wbPane-" + tabId);
      pane.setAttribute("role", "region");
      pane.setAttribute("aria-labelledby", btn.id);
    }
    this._byId("webWorkbenchPanel").setAttribute("data-tab", this._activeWorkbenchTab);
    this._layout?.sync();
    if (!this._layout) {
      this._tasksPane.classList.toggle("hidden", this._activeWorkbenchTab !== "tasks");
      this._agentsPane.classList.toggle("hidden", this._activeWorkbenchTab !== "agents");
      this._contextPane.classList.toggle("hidden", this._activeWorkbenchTab !== "context");
      this._efficiencyPane.classList.toggle(
        "hidden",
        this._activeWorkbenchTab !== "efficiency"
      );
    }

    const help = {
      tasks: "Output is simulated locally without a model. Running tasks execute now. Queued tasks wait for Run. Duplicate queues a copy with the same context version.",
      agents: "Can send allows outgoing messages. Can receive allows incoming messages. Apply commits the change. Orchestrator links stay open both ways.",
      context: "Use in task selects the latest version for a new task. Editing creates a version and leaves earlier attachments unchanged.",
      efficiency: "Check matching tasks before running a copy. Recommendations never execute, cancel or merge tasks.",
    };
    if (!this._layout) {
      this._helpButton.setAttribute("aria-label", "Help for " + this._wbTabBtns[this._activeWorkbenchTab].textContent);
      this._helpButton.setAttribute("data-help", help[this._activeWorkbenchTab]);
      this._helpButton.setAttribute("aria-description", help[this._activeWorkbenchTab]);
    }

    this._refs.editConnectionsBtn.setAttribute("data-help", help.agents);

    this._renderTasksTab(snap);
    this._renderAgentsTab(snap);
    this._renderContextTab(snap);
    this._renderEfficiencyTab(snap);
  }

  _renderTasksTab(snap) {
    // Sync agent selector while preserving the current choice (or the agent the visitor just picked).
    const prevAgent = this._preferredAgent || this._taskAgentSelect.value;
    this._preferredAgent = null;
    this._taskAgentSelect.replaceChildren();
    const workers = snap.agents.filter((a) => a.id !== "orchestrator");
    const selectable = workers.length > 0 ? workers : snap.agents;
    for (const ag of selectable) {
      const opt = createEl(this._doc, "option", "", `${ag.name} — ${ag.role}`);
      opt.value = ag.id;
      this._taskAgentSelect.appendChild(opt);
    }
    if (prevAgent && selectable.some((a) => a.id === prevAgent)) {
      this._taskAgentSelect.value = prevAgent;
    } else if (selectable.length > 0) {
      this._taskAgentSelect.value = selectable[0].id;
    }

    // Sync context attachment selector; older versions stay selectable but are labelled.
    const prevCtx = this._taskCtxRefSelect.value;
    this._taskCtxRefSelect.replaceChildren();
    const noneOpt = createEl(this._doc, "option", "", "None");
    noneOpt.value = "";
    this._taskCtxRefSelect.appendChild(noneOpt);
    const activeCtxValues = new Set([""]);
    for (const ctx of snap.contexts) {
      if (ctx.current.status !== "active") continue;
      for (const ver of ctx.history) {
        const val = `${ver.scopeId}|${ver.id}|${ver.version}`;
        activeCtxValues.add(val);
        const outdated = ver.version !== ctx.current.version;
        const opt = createEl(
          this._doc,
          "option",
          "",
          `${ver.title} (v${ver.version}${outdated ? ", outdated" : ""})`
        );
        opt.value = val;
        this._taskCtxRefSelect.appendChild(opt);
      }
    }
    this._taskCtxRefSelect.value = activeCtxValues.has(prevCtx) ? prevCtx : "";
    this._taskCtxField.classList.toggle("hidden", activeCtxValues.size <= 1);

    const disableQueue = this._creating || this._busyForm || snap.exampleRunning;
    const engineBusy = snap.executionState.busy;
    this._queueTaskBtn.disabled = disableQueue;
    this._queueTaskBtn.title = engineBusy
      ? "Queue this task while the active task finishes"
      : "Queue this task to run later";
    this._runTaskBtn.disabled = disableQueue || engineBusy;
    this._runTaskBtn.title = engineBusy
      ? "Another task is running. Wait for it to finish, cancel it, or press Queue for later."
      : "Create the task and run it now";

    let hint =
      "Inference is simulated (no real model). Add [simulate:fail] to a description to see a failed task.";
    if (engineBusy) {
      hint = "A task is running. Run task and Run are disabled until it finishes or is cancelled; Queue for later stays available.";
    } else if (workers.length === 0) {
      hint =
        "No agents yet, so tasks go to the Orchestrator. Open the Agents tab to add one.";
    }
    this._taskHintEl.textContent = hint;

    this._taskListEl.replaceChildren();
    this._taskListHeadEl.textContent = snap.tasks.length ? `Tasks (${snap.tasks.length})` : "Tasks";
    if (snap.tasks.length === 0) {
      this._taskListEl.appendChild(
        createEl(
          this._doc,
          "div",
          "empty",
          "No tasks yet. Describe a task above and press Run task."
        )
      );
      return;
    }

    const agentNames = Object.fromEntries(snap.agents.map((a) => [a.id, a.name]));
    const ordered = snap.tasks.slice().reverse();

    for (const item of ordered) {
      const { task, telemetry, efficiencyDecision, contextRefs } = item;
      const row = createEl(this._doc, "div", "local-task-row");
      row.setAttribute("data-task-id", task.id);
      row.setAttribute("data-status", task.status);
      if (this._selection.type === "task" && this._selection.id === task.id) {
        row.classList.add("selected");
      }

      const selectBtn = createEl(this._doc, "button", "local-task-select");
      selectBtn.type = "button";
      selectBtn.id = "task-" + task.id;
      selectBtn.title = "Show details in the Inspector";
      selectBtn.addEventListener("click", () => this.select("task", task.id));

      const titleWrap = createEl(this._doc, "div", "local-task-title");
      const badge = createEl(
        this._doc,
        "span",
        `task-status-badge mono status-${task.status}`,
        statusLabel(task.status)
      );
      badge.title = STATUS_HELP[task.status] || "";
      const desc = createEl(this._doc, "span", "local-task-desc", task.description);
      titleWrap.append(badge, desc);

      if (
        efficiencyDecision &&
        (efficiencyDecision.kind === "reusable_result" ||
          efficiencyDecision.kind === "potential_duplicate")
      ) {
        const historicalReuse = isHistoricalContextReuse(efficiencyDecision, contextRefs);
        const tag = createEl(
          this._doc,
          "span",
          "wb-badge-reuse mono",
          efficiencyDecision.kind === "reusable_result"
            ? historicalReuse
              ? "Historical reuse"
              : "Reuse recommended"
            : "Possible duplicate"
        );
        tag.title = historicalReuse
          ? "Advisory match for a superseded historical context version only (not current context). Nothing was skipped automatically."
          : "Advisory only. Nothing was skipped automatically.";
        titleWrap.appendChild(tag);
      }

      if (item.expiredRecommendation) {
        titleWrap.appendChild(createEl(this._doc, "span", "wb-badge-stale mono", "Recommendation expired"));
      }
      if (contextRefs.some((r) => r.status === "invalidated")) {
        titleWrap.appendChild(createEl(this._doc, "span", "wb-badge-stale mono", "Invalidated context"));
      } else if (contextRefs.some((r) => r.stale)) {
        const tag = createEl(this._doc, "span", "wb-badge-stale mono", "Outdated context");
        tag.title = "The context attached to this task has a newer version.";
        titleWrap.appendChild(tag);
      }

      const metaParts = [
        agentNames[task.assignedAgentId] || task.assignedAgentId || "Unassigned",
      ];
      if (task.priority && task.priority !== "normal") metaParts.push(`${task.priority} priority`);
      if (telemetry) metaParts.push(formatDurationMs(telemetry.executionMs));
      const metaWrap = createEl(
        this._doc,
        "div",
        "local-task-meta small mono muted",
        metaParts.join(" · ")
      );

      selectBtn.append(titleWrap, metaWrap);

      const actions = createEl(this._doc, "div", "local-task-actions");
      const addAction = (label, cls, handler, opts = {}) => {
        const btn = createEl(this._doc, "button", cls, label);
        btn.type = "button";
        if (label === "Run") btn.id = "run-" + task.id;
        if (label === "View result") btn.id = "result-" + task.id;
        if (label === "Duplicate") {
          btn.id = "duplicate-" + task.id;
          btn.setAttribute("data-help", "Queues a copy with the same agent and context version. Review Efficiency before running it.");
        } else if (opts.title) btn.title = opts.title;
        if (opts.disabled) btn.disabled = true;
        btn.addEventListener("click", handler);
        actions.appendChild(btn);
      };

      if (task.status === "queued") {
        addAction("Run", "primary", () => void this._handleStartTask(task.id), {
          disabled: this._busyForm || snap.exampleRunning || snap.executionState.busy,
          title: snap.executionState.busy
            ? "Another task is running. Wait for it to finish or cancel it."
            : "Run this queued task",
        });
      }
      if (task.status === "queued" || task.status === "running" || task.status === "pending") {
        addAction("Cancel", "btn-danger", () => this._handleCancelTask(task.id), {
          title: task.status === "running"
            ? "Cancel this running task"
            : "Cancel this queued task before it runs",
        });
      }
      if (task.status === "succeeded" || task.status === "failed") {
        addAction(
          "View result",
          task.status === "succeeded" ? "" : "btn-danger",
          () => this._openTaskResult(task.id)
        );
      }
      if (task.status === "succeeded" && typeof item.result?.output === "string") {
        const copyBtn = createEl(this._doc, "button", "", "Copy result");
        copyBtn.type = "button";
        copyBtn.id = "copy-" + task.id;
        copyBtn.title = "Copy this task's simulated result";
        copyBtn.addEventListener("click", () => void this._copyTaskOutput(task.id, item.result.output));
        actions.appendChild(copyBtn);
      }
      if (task.status === "succeeded") {
        addAction("Duplicate", "", () => void this._handleDuplicateTask(item), {
          disabled: this._busyForm || snap.exampleRunning || this._duplicating,
        });
      }

      row.append(selectBtn, actions);
      this._taskListEl.appendChild(row);
    }
  }

  _renderAgentsTab(snap) {
    this._agentListEl.replaceChildren();
    const firstWorker = snap.agents.find(a => a.id !== "orchestrator");
    for (const ag of snap.agents) {
      const card = createEl(this._doc, "div", "workbench-card");
      card.setAttribute("data-agent-card", ag.id);
      if (this._selection.type === "agent" && this._selection.id === ag.id) {
        card.classList.add("selected");
      }

      const st = snap.agentStatuses[ag.id] || "Ready";
      const top = createEl(this._doc, "div", "workbench-card-head");
      const title = createEl(this._doc, "button", "wb-card-title-btn", ag.name);
      title.type = "button";
      title.id = ag === firstWorker ? "workerName" : "agent-" + ag.id;
      title.title = "Select this agent";
      title.addEventListener("click", () => this.select("agent", ag.id));
      top.append(
        title,
        createEl(this._doc, "span", `small mono status-text-${st.toLowerCase()}`, st)
      );

      const sub = createEl(this._doc, "p", "small muted", ag.role);
      const policyLine = createEl(
        this._doc,
        "p",
        "small muted",
        ag.contextWriteAllowed
          ? "Shared context: can read and publish its own"
          : "Shared context: read only"
      );

      const rowActions = createEl(this._doc, "div", "local-task-actions");
      const taskBtn = createEl(this._doc, "button", "primary", "New task");
      taskBtn.type = "button";
      taskBtn.title = `Create a task for ${ag.name}`;
      taskBtn.addEventListener("click", () => this._openNewTask(ag.id));
      const connBtn = createEl(this._doc, "button", "", "Connections");
      connBtn.type = "button";
      connBtn.title = `Edit who ${ag.name} can send to and receive from`;
      connBtn.addEventListener("click", () => this._openConnections(ag.id));
      rowActions.append(taskBtn, connBtn);

      if (ag.removable) {
        const removeBtn = createEl(this._doc, "button", "btn-danger", "Remove");
        removeBtn.type = "button";
        removeBtn.disabled = st === "Working";
        removeBtn.title =
          st === "Working"
            ? "Cancel the running task before removing this agent"
            : `Remove ${ag.name}`;
        removeBtn.addEventListener("click", () => this._handleRemoveAgent(ag.id));
        rowActions.appendChild(removeBtn);
      } else {
        rowActions.appendChild(createEl(this._doc, "span", "tag-required", "Required"));
      }

      card.append(top, sub, policyLine, rowActions);
      this._agentListEl.appendChild(card);
    }
  }

  _renderContextTab(snap) {
    const prevActor = this._ctxActorSelect.value;
    this._ctxActorSelect.replaceChildren();
    const opOpt = createEl(this._doc, "option", "", "You (operator)");
    opOpt.value = "operator";
    this._ctxActorSelect.appendChild(opOpt);
    const validActors = new Set(["operator"]);
    for (const ag of snap.agents) {
      validActors.add(ag.id);
      const opt = createEl(
        this._doc,
        "option",
        "",
        ag.contextWriteAllowed ? ag.name : `${ag.name} (read only, will be denied)`
      );
      opt.value = ag.id;
      this._ctxActorSelect.appendChild(opt);
    }
    this._ctxActorSelect.value = validActors.has(prevActor) ? prevActor : "operator";

    this._contextListEl.replaceChildren();
    if (snap.contexts.length === 0) {
      this._contextListEl.appendChild(
        createEl(
          this._doc,
          "div",
          "empty",
          "No shared context yet. Add a title and content above, then attach it to a task."
        )
      );
      return;
    }

    for (const ctxView of snap.contexts) {
      const rec = ctxView.current;
      const card = createEl(this._doc, "div", "workbench-card");
      card.setAttribute("data-context-id", rec.id);

      const top = createEl(this._doc, "div", "workbench-card-head");
      const title = createEl(this._doc, "button", "wb-card-title-btn", rec.title);
      title.title = "Inspect context versions";
      title.id = "context-" + rec.id;
      title.addEventListener("click", () => this.select("context", rec.id));
      top.append(
        title,
        createEl(
          this._doc,
          "span",
          `task-status-badge mono ${rec.status === "active" ? "status-succeeded" : "status-cancelled"}`,
          rec.status === "active" ? `v${rec.version}` : `v${rec.version} · invalidated`
        )
      );

      const users = snap.tasks.filter((t) =>
        t.contextRefs.some((r) => r.contextId === rec.id)
      );
      const outdated = users.filter((t) =>
        t.contextRefs.some((r) => r.contextId === rec.id && r.stale)
      ).length;
      const usage =
        users.length === 0
          ? "Not attached to any task yet."
          : `Used by ${users.length} task${users.length === 1 ? "" : "s"}${outdated > 0 ? ` (${outdated} on an outdated version)` : ""}.`;
      const meta = createEl(this._doc, "p", "small muted", usage);

      const editing = this._editingContextId === rec.id && rec.status === "active";
      let contentEl;
      if (editing) {
        contentEl = createEl(this._doc, "textarea", "wb-edit-text");
        contentEl.id = "contextEdit";
        contentEl.rows = 3;
        contentEl.maxLength = 1000;
        contentEl.setAttribute("aria-label", "New context content");
        contentEl.value = this._ctxEditDraft;
        contentEl.addEventListener("input", () => {
          this._ctxEditDraft = contentEl.value;
        });
      } else {
        const bodyText =
          rec.content.kind === "text" ? rec.content.text : JSON.stringify(rec.content);
        contentEl = createEl(this._doc, "p", "small", bodyText);
      }

      const actions = createEl(this._doc, "div", "local-task-actions");
      const addBtn = (label, cls, title, handler) => {
        const b = createEl(this._doc, "button", cls, label);
        b.type = "button";
        if (label === "Use in task") b.id = "use-" + rec.id;
        if (title) b.title = title;
        b.addEventListener("click", handler);
        actions.appendChild(b);
      };
      if (editing) {
        addBtn("Save as new version", "primary", "", () =>
          this._handleUpdateContext(ctxView, this._ctxEditDraft)
        );
        addBtn("Cancel", "", "", () => {
          this._editingContextId = null;
          this._renderWorkbench(this._snap());
        });
      } else if (rec.status === "active") {
        addBtn("Use in task", "primary", "Attach this context to a new task", () =>
          this._openNewTask(null, `${rec.scopeId}|${rec.id}|${rec.version}`)
        );
        addBtn(
          "Edit",
          "",
          "Publish a new version. Tasks that used the old version become outdated.",
          () => {
            this._editingContextId = rec.id;
            this._ctxEditDraft = rec.content.kind === "text" ? rec.content.text : "";
            this._renderWorkbench(this._snap());
            this._byId("contextEdit")?.focus?.();
          }
        );
        addBtn("Invalidate", "btn-danger", "Mark as no longer valid; it cannot be attached again", () =>
          this._handleInvalidateContext(ctxView)
        );
      }

      const detail = createEl(
        this._doc,
        "p",
        "small mono muted",
        `${rec.kind.replace(/_/g, " ")} · ${ctxView.history.length} version${ctxView.history.length === 1 ? "" : "s"} · owner ${rec.ownerSubjectId}`
      );

      card.append(top, contentEl, meta, actions, detail);
      this._contextListEl.appendChild(card);
    }
  }

  _renderEfficiencyTab(snap) {
    this._efficiencyPane.replaceChildren();
    const eff = snap.efficiencySummary;

    // Plain-English recommendations first; raw metrics and audit stay one click away.
    const recCard = createEl(this._doc, "div", "workbench-card");
    recCard.id = "wbEfficiencyRecs";
    recCard.setAttribute("tabindex", "-1");
    recCard.appendChild(
      createEl(this._doc, "h3", "workbench-card-title", "Redundancy recommendations")
    );
    const explanation = createEl(this._doc, "details", "wb-options");
    explanation.id = "wbEfficiencyHowItWorks";
    explanation.appendChild(createEl(this._doc, "summary", "", "How recommendations & measurement work"));
    explanation.append(
      createEl(
        this._doc,
        "p",
        "small muted",
        "Possible duplicate: similar work exists. Reuse recommended: an identical read-only task already succeeded. Tasks that change state are never reused. These are suggestions; nothing has been executed or skipped."
      ),
      createEl(
        this._doc,
        "p",
        "small muted",
        "Real in browser: TaskEngine, PermissionEngine allow/deny + HMAC-SHA256 audit, SharedContextStore versions/staleness, EfficiencyEngine, and browser-clock durations. Simulated: deterministic provider output. Explicitly Unknown: actual tokens, API cost, quota, effective human activity, and measured token savings."
      )
    );
    const descById = Object.fromEntries(snap.tasks.map((t) => [t.task.id, t.task.description]));
    const flagged = snap.tasks
      .slice()
      .reverse()
      .filter(
        (t) =>
          t.efficiencyDecision &&
          ["reusable_result", "potential_duplicate", "in_flight_equivalent"].includes(
            t.efficiencyDecision.kind
          )
      );
    if (flagged.length === 0) {
      recCard.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "No current recommendations. Run a read-only task, then press Duplicate on it to see how UAO spots repeated work."
        )
      );
    }
    for (const item of flagged) {
      const exp = explainDecision(
        item.efficiencyDecision,
        descById,
        item.task.description,
        item.contextRefs
      );
      const row = createEl(this._doc, "div", "wb-rec");
      row.appendChild(createEl(this._doc, "strong", "", exp.title));
      row.appendChild(
        createEl(this._doc, "p", "small", `"${shortText(item.task.description, 60)}": ${exp.body}`)
      );
      const open = createEl(this._doc, "button", "", "View task");
      open.type = "button";
      open.id = "review-" + item.task.id;
      open.addEventListener("click", () => this._openTaskResult(item.task.id, { keepTab: true }));
      row.appendChild(open);
      recCard.appendChild(row);
    }
    recCard.appendChild(
      createEl(
        this._doc,
        "p",
        "small muted",
        "Recommendations are advisory. UAO never skips, merges or reuses work automatically, and savings are not estimated."
      )
    );
    recCard.appendChild(explanation);
    this._efficiencyPane.appendChild(recCard);

    const makeDetails = (key, label) => {
      const det = createEl(this._doc, "details", "wb-options wb-details-block");
      det.open = this._effOpen[key];
      det.addEventListener("toggle", () => {
        this._effOpen[key] = det.open;
      });
      det.appendChild(createEl(this._doc, "summary", "", label));
      return det;
    };

    // Metrics (real EfficiencySummary and telemetry)
    const metrics = makeDetails("metrics", "Metrics");
    metrics.id = "wbEfficiencyMetrics";
    const grid = createEl(this._doc, "div", "workbench-eff-grid");
    const effCard = createEl(this._doc, "div", "workbench-card");
    effCard.appendChild(createEl(this._doc, "h3", "workbench-card-title", "Efficiency summary"));
    const effDl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, effDl, "Executed tasks", String(eff.executed), "mono");
    addFact(this._doc, effDl, "Pending / queued tasks", String(eff.pending), "mono");
    addFact(
      this._doc,
      effDl,
      "Cancelled before invocation",
      String(eff.cancelledWithoutInvocation),
      "mono"
    );
    addFact(this._doc, effDl, "Evaluated tasks", String(eff.evaluated), "mono");
    addFact(
      this._doc,
      effDl,
      "Detected redundancy",
      String(eff.redundancyDetected),
      eff.redundancyDetected > 0 ? "mono text-warn" : "mono"
    );
    addFact(
      this._doc,
      effDl,
      "Recommended reuse (advisory)",
      String(eff.reuseRecommended),
      eff.reuseRecommended > 0 ? "mono text-good" : "mono"
    );
    addFact(this._doc, effDl, "Stale recommendations", String(eff.staleRecommendations), "mono");
    addFact(this._doc, effDl, "Automatically applied", `${eff.applied} (advisory only)`, "mono");
    addFact(this._doc, effDl, "Measured savings", "Unknown (no automatic skip)", "mono muted");
    effCard.appendChild(effDl);

    const telCard = createEl(this._doc, "div", "workbench-card");
    telCard.appendChild(
      createEl(this._doc, "h3", "workbench-card-title", "Telemetry (browser clock)")
    );
    const telDl = createEl(this._doc, "dl", "facts compact");
    const m = snap.executionMetrics;
    const sc = snap.scopeTelemetry;
    addFact(
      this._doc,
      telDl,
      "Provider provenance",
      m.includesSimulations ? "Simulated" : "None yet",
      "mono text-warn"
    );
    addFact(this._doc, telDl, "Summed execution", formatDurationMs(m.summedExecutionMs), "mono");
    addFact(this._doc, telDl, "Elapsed execution", formatDurationMs(m.elapsedExecutionMs), "mono");
    addFact(this._doc, telDl, "Occupied engine slot", formatDurationMs(m.occupiedMs), "mono");
    addFact(this._doc, telDl, "Effective human activity", "Unknown", "mono muted");
    addFact(this._doc, telDl, "Tokens / Cost / Quota", "Unknown", "mono muted");
    addFact(this._doc, telDl, "Telemetry coverage", m.coverage, "mono");
    addFact(
      this._doc,
      telDl,
      "Context published / updated / invalidated",
      `${sc.published} / ${sc.updated} / ${sc.invalidated}`,
      "mono"
    );
    telCard.appendChild(telDl);
    grid.append(effCard, telCard);
    metrics.appendChild(grid);
    this._efficiencyPane.appendChild(metrics);

    // Permission audit (real PermissionAuditLog with opaque HMAC references)
    const auditSnap = snap.auditSnapshot;
    const auditLabel =
      auditSnap.droppedEntries > 0
        ? `Permission audit log (${auditSnap.totalRecorded} recorded · ${auditSnap.entries.length}/${auditSnap.maxEntries} retained · ${auditSnap.droppedEntries} evicted)`
        : `Permission audit log (${auditSnap.totalRecorded} recorded · ${auditSnap.entries.length}/${auditSnap.maxEntries} retained)`;
    const audit = makeDetails("audit", auditLabel);
    audit.id = "wbAuditDetails";
    const auditSummaryEl = audit.querySelector("summary");
    if (auditSummaryEl) auditSummaryEl.id = "wbAuditSummary";
    audit.appendChild(
      createEl(
        this._doc,
        "p",
        "small muted",
        "Every permission decision is recorded in a bounded in-memory session log (not persisted across reload). Subject and entity IDs appear as opaque per-session HMAC-SHA256 references. Showing the latest 8 retained decisions."
      )
    );
    const auditList = createEl(this._doc, "div", "local-obs-list");
    const recentEntries = auditSnap.entries.slice(-8).reverse();
    if (recentEntries.length === 0) {
      auditList.appendChild(createEl(this._doc, "div", "small muted", "No audit decisions yet."));
    } else {
      for (const entry of recentEntries) {
        const cls = entry.allowed ? "small mono local-obs-row" : "small mono text-bad";
        auditList.appendChild(
          createEl(
            this._doc,
            "div",
            cls,
            `#${entry.sequence} ${entry.effect.toUpperCase()} ${entry.action} (${entry.reasonCode}) · ${entry.subjectId}`
          )
        );
      }
    }
    audit.appendChild(auditList);
    this._efficiencyPane.appendChild(audit);
  }

  _renderGraph(snap) {
    const connections = this.policyStore.getVisibleConnections();
    const activeConnectionIds = new Set(
      Array.from(this._inTransitById.values()).map((m) => m.connectionId)
    );
    const recentConnectionIds = new Set(this._recentConnections.keys());
    const pendingPairIds = new Set();
    for (const ch of this.policyStore.getPendingChanges()) {
      const conn = this.policyStore.getConnectionForPair(ch.from, ch.to);
      if (conn) pendingPairIds.add(conn.id);
    }

    // A selected task highlights the agent it is assigned to.
    let graphSelection = this._selection;
    if (graphSelection.type === "task") {
      const item = snap.tasks.find((t) => t.task.id === graphSelection.id);
      graphSelection = item
        ? { type: "agent", id: item.task.assignedAgentId }
        : { type: "agent", id: "orchestrator" };
    }
    this.graphView.render({
      connections,
      selection: graphSelection,
      agentStatuses: snap.agentStatuses,
      activeConnectionIds,
      recentConnectionIds,
      filterMode: this._filterMode,
      pendingPairIds,
    });

    if (this._activeNetworkTab === "matrix" || this._layout?.isPanelVisible("permissions")) {
      this.matrixView.render({
        policyStore: this.policyStore,
        snapshot: this._toViewSnapshot(snap),
      });
    }
    this._syncLayoutResetButton(snap);
  }

  _renderInspector(snap) {
    if (this._selection.type === "none") {
      const body = this._refs.inspectorBodyEl;
      this._refs.inspectTypeEl.textContent = "none";
      body.replaceChildren();
      const empty = createEl(
        this._doc,
        "p",
        "detail-desc",
        "No item selected. Select an agent, connection, task, shared context entry, or activity event to inspect it here."
      );
      const editBtn = createEl(this._doc, "button", "", "Edit connections");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => this.openAddConnection(null));
      const actions = createEl(this._doc, "div", "inspector-actions");
      actions.appendChild(editBtn);
      const note = createEl(
        this._doc,
        "p",
        "permission-note",
        "In-browser policy enforcement via PermissionEngine (client-side session model, not a host security boundary). Provider output is simulated."
      );
      body.append(empty, actions, note);
      return;
    }
    if (this._selection.type === "context") {
      const body = this._refs.inspectorBodyEl;
      const item = snap.contexts.find(c => c.current.id === this._selection.id);
      if (!item) return;
      this._refs.inspectTypeEl.textContent = "context";
      body.replaceChildren(createEl(this._doc, "h3", "", item.current.title));
      for (const version of [...item.history].reverse()) {
        const label = "Version " + version.version + " · " + version.status;
        body.append(createEl(this._doc, "h4", "section-label", label),
          createEl(this._doc, "pre", "local-result-pre", version.content.text));
      }
      return;
    }
    if (this._selection.type === "task") {
      this._renderTaskInspector(this._selection.id, snap);
      return;
    }
    this.inspectorView.render({
      selection: this._selection,
      snapshot: this._toViewSnapshot(snap),
      policyStore: this.policyStore,
    });
    const presets = this._refs.inspectorBodyEl.querySelector(".dir-presets");
    if (presets) {
      const help = this._refs.editConnectionsBtn.getAttribute("data-help");
      for (const button of presets.querySelectorAll("button")) button.setAttribute("data-help", help);
      const explain = createEl(this._doc, "button", "context-help", "Direction help");
      explain.type = "button";
      explain.setAttribute("aria-label", "Direction and permissions");
      explain.setAttribute("aria-description", help);
      explain.setAttribute("data-help", help);
      presets.parentNode.insertBefore(explain, presets);
    }
    if (this._selection.type === "agent") this._decorateAgentInspector(snap);
  }

  // Contextual actions for the selected agent, placed right under its name.
  _decorateAgentInspector(snap) {
    const agent = snap.agents.find((a) => a.id === this._selection.id);
    if (!agent) return;
    const body = this._refs.inspectorBodyEl;
    const bar = createEl(this._doc, "div", "inspector-actions");
    const add = (label, cls, title, handler) => {
      const btn = createEl(this._doc, "button", cls, label);
      btn.type = "button";
      btn.title = title;
      btn.addEventListener("click", handler);
      bar.appendChild(btn);
    };
    if (agent.id === "orchestrator") {
      add("Add agent", "primary", "Open the Agents tab to add a worker", () => {
        this._showGuideTarget(["agents", "wbAgentName"]);
      });
    } else {
      add("New task", "primary", `Create a task for ${agent.name}`, () =>
        this._openNewTask(agent.id)
      );
    }
    add("Edit connections", "", `Change who ${agent.name} can send to or receive from`, () =>
      this._openConnections(agent.id)
    );
    body.insertBefore(bar, body.childNodes[1] || null);

    // Expose latest succeeded task result for this agent with convenient Copy result access.
    const latestSucceeded = snap.tasks.findLast(
      (t) =>
        t.task.assignedAgentId === agent.id &&
        t.task.status === "succeeded" &&
        typeof t.result?.output === "string"
    );
    if (latestSucceeded) {
      const resultSection = createEl(this._doc, "div", "agent-latest-result");
      resultSection.append(
        createEl(this._doc, "div", "section-label", "Latest task result"),
        createEl(this._doc, "p", "small muted", shortText(latestSucceeded.task.description, 80))
      );
      const viewBtn = createEl(this._doc, "button", "", "View result");
      viewBtn.type = "button";
      viewBtn.id = "agentViewResult";
      viewBtn.addEventListener("click", () => this._openTaskResult(latestSucceeded.task.id));
      const copyCtrl = appendResultCopy(this._doc, resultSection, latestSucceeded.result.output, {
        id: "agentCopyResult",
      });
      if (copyCtrl?.row) {
        copyCtrl.row.insertBefore(viewBtn, copyCtrl.row.firstChild);
      }
      const noteEl = body.querySelector(".permission-note");
      body.insertBefore(resultSection, noteEl || null);
    }
  }

  _renderTaskInspector(taskId, snap) {
    this._refs.inspectTypeEl.textContent = "task";
    const body = this._refs.inspectorBodyEl;
    body.replaceChildren();
    const item = snap.tasks.find((t) => t.task.id === taskId);
    if (!item) {
      body.appendChild(createEl(this._doc, "p", "detail-desc", "Selected task was cleared."));
      return;
    }

    const { task, result, telemetry, efficiencyDecision, contextRefs } = item;
    const agentNames = Object.fromEntries(snap.agents.map((a) => [a.id, a.name]));
    const originTask =
      this._inspectorOriginTaskId && this._inspectorOriginTaskId !== task.id
        ? snap.tasks.find((t) => t.task.id === this._inspectorOriginTaskId)
        : null;
    if (originTask) {
      const backBtn = createEl(
        this._doc,
        "button",
        "btn-inline inspector-back-btn",
        `← Back to "${shortText(originTask.task.description, 32)}"`
      );
      backBtn.type = "button";
      backBtn.id = "inspectorBackTaskBtn";
      backBtn.title = `Return to originating task: ${originTask.task.description}`;
      backBtn.addEventListener("click", () => {
        const backId = originTask.task.id;
        this._inspectorOriginTaskId = null;
        this._openTaskResult(backId, { keepTab: true });
      });
      body.appendChild(backBtn);
    }

    const header = createEl(this._doc, "div", "detail-name");
    const heading = createEl(this._doc, "h3", "", task.description);
    heading.id = "inspectorHeading";
    heading.setAttribute("tabindex", "-1");
    header.appendChild(heading);
    body.appendChild(header);

    const statusLine = createEl(this._doc, "div", "wb-status-line");
    statusLine.append(
      createEl(
        this._doc,
        "span",
        `task-status-badge mono status-${task.status}`,
        statusLabel(task.status)
      ),
      createEl(
        this._doc,
        "span",
        "small muted",
        `${STATUS_HELP[task.status] || ""} · ${agentNames[task.assignedAgentId] || "Unassigned"}`
      )
    );
    body.appendChild(statusLine);

    // Contextual actions for this task
    const actions = createEl(this._doc, "div", "inspector-actions");
    const addAction = (label, cls, handler, title, disabled = false) => {
      const btn = createEl(this._doc, "button", cls, label);
      btn.type = "button";
      if (title) btn.title = title;
      btn.disabled = disabled;
      btn.addEventListener("click", handler);
      actions.appendChild(btn);
    };
    if (task.status === "queued") {
      addAction(
        "Run task",
        "primary",
        () => void this._handleStartTask(task.id),
        snap.executionState.busy ? "Another task is running." : "Run this queued task",
        this._busyForm || snap.executionState.busy
      );
    }
    if (["queued", "running", "pending"].includes(task.status)) {
      addAction("Cancel task", "btn-danger", () => this._handleCancelTask(task.id));
    }
    if (task.status === "succeeded") {
      addAction(
        "Duplicate task",
        "",
        () => void this._handleDuplicateTask(item),
        "Queue an identical task and see UAO's redundancy recommendation",
        this._busyForm || snap.exampleRunning || this._duplicating
      );
    }
    if (actions.childNodes.length > 0) body.appendChild(actions);

    // Result first: this is what the visitor is looking for after running a task.
    body.appendChild(createEl(this._doc, "div", "section-label", "Result"));
    if (result) {
      const text =
        result.output !== null
          ? result.output
          : result.error
            ? result.error.code === "simulated_task_failure"
              ? "Simulated failure. Run a new task without [simulate:fail]."
              : "Task failed. Check the agent and context before retrying."
            : "(no output)";
      body.appendChild(createEl(this._doc, "pre", "local-result-pre mono", text));
      this._taskResultCopyControl =
        typeof result.output === "string"
          ? appendResultCopy(this._doc, body, result.output)
          : null;
      body.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "Simulated output from the deterministic browser provider, not a real model."
        )
      );
    } else {
      const waiting =
        task.status === "running"
          ? "The agent is working. The result appears here when it finishes."
          : task.status === "cancelled"
            ? "Cancelled before it produced a result."
            : "No result yet. Press Run task to execute it.";
      body.appendChild(createEl(this._doc, "p", "small muted", waiting));
    }

    if (item.expiredRecommendation) {
      const reason = contextRefs.some(ref => ref.status === "invalidated") ? "attached context was invalidated"
        : task.status !== "queued" ? "task is no longer queued" : "the previous match is no longer available";
      body.appendChild(createEl(this._doc, "p", "small", "Recommendation expired: " + reason + "."));
    }
    if (this._isRecommendation(efficiencyDecision)) {
      const descById = Object.fromEntries(snap.tasks.map((t) => [t.task.id, t.task.description]));
      const exp = explainDecision(efficiencyDecision, descById, task.description, contextRefs);
      body.appendChild(createEl(this._doc, "div", "section-label", "Efficiency recommendation"));
      const box = createEl(this._doc, "div", "wb-rec");
      box.append(
        createEl(this._doc, "strong", "", exp.title),
        createEl(this._doc, "p", "small", exp.body)
      );
      if (efficiencyDecision.candidateTaskId) {
        const open = createEl(this._doc, "button", "", "View matching task");
        open.type = "button";
        open.id = "viewMatchingTaskBtn";
        open.addEventListener("click", () =>
          this._openTaskResult(efficiencyDecision.candidateTaskId, {
            keepTab: true,
            originTaskId: task.id,
          })
        );
        box.appendChild(open);
      }
      body.appendChild(box);
    }

    if (contextRefs.length > 0) {
      body.appendChild(createEl(this._doc, "div", "section-label", "Attached context"));
      const rlist = createEl(this._doc, "div", "local-obs-list");
      for (const ref of contextRefs) {
        const title = snap.contexts.find((c) => c.current.id === ref.contextId)?.current.title;
        const label = `${title || ref.contextId} v${ref.version}`;
        const line = ref.stale
          ? ref.status === "invalidated"
            ? `${label}: invalidated. It is no longer valid and cannot be attached to new tasks.`
            : `${label}: outdated. The context is now v${ref.latestVersion}; this task used the older version. Duplicate keeps this version. Use in task on the current entry starts a new draft with the latest version.`
          : `${label}: current.`;
        rlist.appendChild(
          createEl(this._doc, "div", ref.stale ? "small text-warn" : "small local-obs-row", line)
        );
      }
      body.appendChild(rlist);
    }

    // Technical details stay collapsed by default.
    const details = createEl(this._doc, "details", "wb-options");
    details.appendChild(createEl(this._doc, "summary", "", "Technical details"));
    const dl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, dl, "Task ID", task.id, "mono");
    addFact(this._doc, dl, "Priority", task.priority, "mono");
    if (telemetry) {
      addFact(this._doc, dl, "Execution (browser clock)", formatDurationMs(telemetry.executionMs), "mono");
      addFact(this._doc, dl, "Queue wait", formatDurationMs(telemetry.queueMs), "mono");
      addFact(this._doc, dl, "Lifetime", formatDurationMs(telemetry.lifetimeMs), "mono");
      addFact(this._doc, dl, "Provider", telemetry.simulated ? "Simulated" : "Real", "mono text-warn");
      addFact(this._doc, dl, "Tokens / Cost / Quota", "Unknown", "mono muted");
      addFact(this._doc, dl, "Human activity", "Unknown", "mono muted");
    }
    if (item.expiredRecommendation) {
      addFact(this._doc, dl, "Historical decision (expired)", item.expiredRecommendation.kind, "mono");
    }
    if (efficiencyDecision) {
      addFact(this._doc, dl, "Decision", efficiencyDecision.kind, "mono");
      addFact(this._doc, dl, "Reason code", efficiencyDecision.reason, "mono");
      if (isHistoricalContextReuse(efficiencyDecision, contextRefs)) {
        addFact(
          this._doc,
          dl,
          "Context currency",
          "Historical version (superseded)",
          "mono text-warn"
        );
      }
      if (Array.isArray(efficiencyDecision.limitations) && efficiencyDecision.limitations.length > 0) {
        addFact(this._doc, dl, "Limitations", efficiencyDecision.limitations.join(", "), "mono");
      }
      addFact(this._doc, dl, "Applied automatically", "No (advisory)", "mono");
      addFact(this._doc, dl, "Measured savings", "Unknown", "mono muted");
    }
    details.appendChild(dl);
    body.appendChild(details);
  }

  _renderActivity(snap) {
    this.activityView.render({
      events: snap.events,
      filter: this._activityFilter,
      selectedEventId:
        this._selection.type === "event" ? this._selection.id : null,
    });
  }

  _renderSummary(snap) {
    if (!this._refs.summaryBodyEl) return;
    if (this._refs.summaryModeEl) {
      this._refs.summaryModeEl.textContent = "Browser engine · Simulated";
    }
    const eff = snap.efficiencySummary;
    const m = snap.executionMetrics;
    const activeAgents = snap.agents.filter(
      (a) => snap.agentStatuses[a.id] === "Working"
    ).length;

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Tasks run", String(eff.executed), "mono");
    addFact(this._doc, dl, "Queued", String(eff.pending), "mono");
    addFact(this._doc, dl, "Denied by permissions", String(snap.counts.denied), "mono");
    addFact(this._doc, dl, "Reuse recommended", String(eff.reuseRecommended), "mono");
    const more = createEl(this._doc, "details", "wb-options");
    more.open = this._effOpen.summary === true;
    more.addEventListener("toggle", () => {
      this._effOpen.summary = more.open;
    });
    more.appendChild(createEl(this._doc, "summary", "", "More metrics"));
    const dl2 = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl2, "Cancelled before run", String(eff.cancelledWithoutInvocation), "mono");
    addFact(this._doc, dl2, "Redundancy detected", String(eff.redundancyDetected), "mono");
    addFact(this._doc, dl2, "Active agents", String(activeAgents), "mono");
    addFact(
      this._doc,
      dl2,
      "Browser execution time",
      formatDurationMs(m.summedExecutionMs),
      "mono"
    );
    addFact(this._doc, dl2, "Effective human activity", "Unknown", "mono muted");
    addFact(this._doc, dl2, "Tokens / cost / quota", "Unknown", "mono muted");
    addFact(this._doc, dl2, "Measured savings", "Unknown (advisory)", "mono muted");
    more.appendChild(dl2);

    const progress = createEl(this._doc, "div", "progress");
    const total = snap.tasks.length;
    const terminal = snap.tasks.filter(
      (t) =>
        t.task.status === "succeeded" ||
        t.task.status === "failed" ||
        t.task.status === "cancelled"
    ).length;
    const pct = total > 0 ? Math.round((terminal / total) * 100) : 0;
    const bar = createEl(this._doc, "div");
    bar.style.width = `${pct}%`;
    progress.appendChild(bar);

    const footerNote = createEl(
      this._doc,
      "p",
      "small muted mono",
      `${terminal} / ${total} terminal tasks · ${eff.evaluated} evaluated · ${snap.contexts.length} shared context`
    );
    footerNote.style.marginTop = "8px";

    this._refs.summaryBodyEl.replaceChildren(dl, more, progress, footerNote);
  }

  _renderFooter(snap) {
    this._refs.footerStatusEl.textContent =
      "Browser engine (TaskEngine + PermissionEngine) · Simulated deterministic provider · No backend, keys, or external calls";
    const routeCount = this.policyStore.getDirectedPermissionCount();
    const auditSnap = snap.auditSnapshot;
    const auditSummary =
      auditSnap.droppedEntries > 0
        ? `${auditSnap.totalRecorded} audit decisions (${auditSnap.entries.length} retained)`
        : `${auditSnap.totalRecorded} audit decisions`;
    const metaSpan = createEl(
      this._doc,
      "span",
      "footer-policy-meta",
      `Policy v${snap.policyRevision} · ${routeCount} directed routes · `
    );
    const auditBtn = createEl(this._doc, "button", "footer-audit-btn mono", auditSummary);
    auditBtn.type = "button";
    auditBtn.id = "footerAuditBtn";
    auditBtn.title = "Open permission audit log in Efficiency";
    auditBtn.setAttribute("aria-label", `${auditSummary}. Open permission audit log`);
    auditBtn.addEventListener("click", () => this.openAuditLog());
    this._refs.footerPolicyEl.replaceChildren(metaSpan, auditBtn);
  }

  dispose() {
    this.graphView.dispose();
    this._layout?.dispose();
    this._storage.dispose();
    clearTimeout(this._highlightTimer);
    this._disposeHelp();
    this.animator.clear();
    if (this._unsubWorkspace) this._unsubWorkspace();
    if (this._unsubPolicy) this._unsubPolicy();
  }
}
