/**
 * Lateral Inspector view supporting Agent, Connection (+ editor), Add connection,
 * and Event detail inspection. Uses safe DOM construction (textContent only).
 */

import { getPairDefinition } from "./model.js";
import { createEl, createSvgEl } from "./dom-utils.js";

function createActionIcon(doc, pathD) {
  const svg = createSvgEl(doc, "svg", {
    viewBox: "0 0 16 16",
    "aria-hidden": "true",
  });
  svg.appendChild(createSvgEl(doc, "path", { d: pathD }));
  return svg;
}

function addFact(doc, dl, label, value, valueClass = "") {
  const row = createEl(doc, "div", "fact");
  const dt = createEl(doc, "dt", "", label);
  const dd = createEl(doc, "dd", valueClass, value);
  row.append(dt, dd);
  dl.appendChild(row);
}

function directionSummary(aToB, bToA, nameA, nameB) {
  if (aToB && bToA) return `${nameA} ↔ ${nameB} (Both directions)`;
  if (aToB) return `${nameA} → ${nameB} (${nameA} can send)`;
  if (bToA) return `${nameB} → ${nameA} (${nameB} can send)`;
  return "No connection";
}

export class InspectorView {
  /**
   * @param {{
   *   bodyEl: HTMLElement,
   *   typeLabelEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onSelectAgent: (agentId: string) => void,
   *   onSelectConnection: (connectionId: string) => void,
   *   onOpenAddConnection: (agentId?: string) => void,
   *   onStageRoute: (from: string, to: string, allowed: boolean) => void,
   *   onApplyPending: (pauseFirst: boolean) => void,
   *   onCancelPending: () => void,
   *   onResetPermissions: () => void,
   * }} options
   */
  constructor(options) {
    this._body = options.bodyEl;
    this._typeLabel = options.typeLabelEl;
    this._doc = options.bodyEl.ownerDocument || document;
    this._agents = options.agents;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._onSelectAgent = options.onSelectAgent;
    this._onSelectConnection = options.onSelectConnection;
    this._onOpenAddConnection = options.onOpenAddConnection;
    this._onStageRoute = options.onStageRoute;
    this._onApplyPending = options.onApplyPending;
    this._onCancelPending = options.onCancelPending;
    this._onResetPermissions = options.onResetPermissions;
    this._onPauseAgent = options.onPauseAgent || (() => {});
    this._onResumeAgent = options.onResumeAgent || (() => {});
    this._onStopAgent = options.onStopAgent || (() => {});
    this._onRemoveAgent = options.onRemoveAgent || null;
    this._onTestRoute = options.onTestRoute || null;
    this._hideSimulatedLifecycle = Boolean(options.hideSimulatedLifecycle);
    this._permissionNoteText =
      options.permissionNoteText ||
      "Communication permission is separate from task authority, file access, and tool execution. All roles and policies here are simulated.";

    // Draft pair selection when in Add connection panel
    this._addPairA = "design";
    this._addPairB = "backend";
    // Inline stop confirmation state (avoids native window.confirm)
    this._confirmStopAgentId = null;
  }

  setAgents(agents) {
    this._agents = agents;
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
    if (!this._agentById[this._addPairA]) {
      this._addPairA = agents[0]?.id || "orchestrator";
    }
    if (!this._agentById[this._addPairB] || this._addPairB === this._addPairA) {
      const other = agents.find((a) => a.id !== this._addPairA);
      this._addPairB = other ? other.id : this._addPairA;
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  render({ selection, snapshot, policyStore }) {
    this._body.replaceChildren();
    if (selection?.type !== "add_connection") this._lastSeed = null;
    const sel = selection || { type: "agent", id: "orchestrator" };

    if (sel.type === "agent") {
      this._typeLabel.textContent = "agent";
      this._renderAgent(sel.id, snapshot, policyStore);
    } else if (sel.type === "connection") {
      this._typeLabel.textContent = "connection";
      this._renderConnection(sel.id, snapshot, policyStore);
    } else if (sel.type === "add_connection") {
      this._typeLabel.textContent = "new route";
      this._renderAddConnection(sel.seedAgentId || null, snapshot, policyStore);
    } else if (sel.type === "event") {
      this._typeLabel.textContent = "event";
      this._renderEvent(sel.id, snapshot);
    } else {
      this._typeLabel.textContent = "agent";
      this._renderAgent("orchestrator", snapshot, policyStore);
    }

    this._body.appendChild(
      createEl(this._doc, "p", "permission-note", this._permissionNoteText)
    );
  }

  _renderAgent(agentId, snapshot, policyStore) {
    const agent = this._agentById[agentId] || this._agents[0];
    const stats = snapshot.agentStats[agent.id] || {
      sent: 0,
      received: 0,
      pending: 0,
      findings: [],
    };
    const status = snapshot.agentStatuses[agent.id] || "Waiting";
    const lifecycle =
      snapshot.agentLifecycle && snapshot.agentLifecycle[agent.id]
        ? snapshot.agentLifecycle[agent.id]
        : null;
    const sendTargets = policyStore.getSendTargets(agent.id);
    const recvSources = policyStore.getReceiveSources(agent.id);

    if (this._confirmStopAgentId && this._confirmStopAgentId !== agent.id) {
      this._confirmStopAgentId = null;
    }

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(createEl(this._doc, "h3", "", agent.name));
    this._body.appendChild(header);
    this._body.appendChild(createEl(this._doc, "p", "muted small mono", agent.model));
    this._body.appendChild(createEl(this._doc, "p", "muted small", agent.role));
    this._body.appendChild(createEl(this._doc, "p", "detail-desc", agent.desc));

    // Individual subagent lifecycle controls (never shown for main orchestrator)
    if (!this._hideSimulatedLifecycle) {
      this._renderLifecycleControls(agent, status, snapshot, policyStore);
    } else if (this._onRemoveAgent && agent.removable) {
      const removeRow = createEl(this._doc, "div", "lifecycle-actions");
      const removeBtn = createEl(this._doc, "button", "btn-danger", "Remove agent");
      removeBtn.type = "button";
      removeBtn.id = "removeAgentBtn";
      removeBtn.disabled = status === "Working";
      removeBtn.addEventListener("click", () => this._onRemoveAgent(agent.id));
      removeRow.appendChild(removeBtn);
      this._body.appendChild(removeRow);
    }

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Status", status, `status-text-${status.toLowerCase()}`);
    addFact(this._doc, dl, "Task", agent.task);
    if (lifecycle) {
      addFact(this._doc, dl, "Last progress", lifecycle.lastKnownProgress);
      if (lifecycle.blockedBy) {
        addFact(
          this._doc,
          dl,
          "Blocked by",
          this._name(lifecycle.blockedBy),
          "text-bad"
        );
      }
      if (lifecycle.deferredCount > 0) {
        addFact(
          this._doc,
          dl,
          "Deferred messages",
          String(lifecycle.deferredCount),
          "mono"
        );
      }
    }
    addFact(this._doc, dl, "Can send to", String(sendTargets.length), "mono");
    addFact(this._doc, dl, "Can receive from", String(recvSources.length), "mono");
    addFact(
      this._doc,
      dl,
      "Messages (sent / recv / pending)",
      `${stats.sent} / ${stats.received} / ${stats.pending}`,
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Findings",
      stats.findings.length > 0 ? stats.findings.join(", ") : "None",
      "mono"
    );
    addFact(this._doc, dl, "Tokens / cost", "Unknown", "mono muted");
    this._body.appendChild(dl);

    // Continuity summary card when available
    if (lifecycle && lifecycle.lastSummary) {
      this._renderContinuitySummary(lifecycle.lastSummary);
    }

    // Connections header + Add connection shortcut
    const connHead = createEl(this._doc, "div", "section-head");
    connHead.appendChild(createEl(this._doc, "div", "section-label", "Connections"));
    const addBtn = createEl(this._doc, "button", "btn-inline", "+ Add connection");
    addBtn.type = "button";
    addBtn.id = "addConnectionBtn";
    addBtn.addEventListener("click", () => this._onOpenAddConnection(agent.id));
    connHead.appendChild(addBtn);
    this._body.appendChild(connHead);

    const list = createEl(this._doc, "div", "connection-list");
    for (const peer of this._agents) {
      if (peer.id === agent.id) continue;
      const conn = policyStore.getConnectionForPair(agent.id, peer.id);
      if (!conn || !conn.exists) continue;
      const out = policyStore.canSend(agent.id, peer.id);
      const inc = policyStore.canSend(peer.id, agent.id);
      const symbol = out && inc ? "↔" : out ? "→" : "←";
      const label =
        out && inc ? "Both directions" : out ? "Can send" : "Can receive";
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.title = `${label}: ${agent.name} ${out && inc ? "and" : out ? "→" : "←"} ${peer.name}. Click to edit.`;
      btn.append(
        createEl(this._doc, "span", "", peer.name),
        createEl(this._doc, "span", "dir", `${symbol} ${label}`)
      );
      btn.addEventListener("click", () => this._onSelectConnection(conn.id));
      list.appendChild(btn);
    }
    this._body.appendChild(list);

    // Separate capability boundaries (read-only explanation)
    const capDetails = createEl(this._doc, "details", "capability-box");
    const capSummary = createEl(this._doc, "summary", "", "Privilege boundaries");
    capDetails.appendChild(capSummary);
    const capDl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, capDl, "Task authority", agent.capabilities.taskAuthority);
    addFact(this._doc, capDl, "File read", agent.capabilities.fileRead);
    addFact(this._doc, capDl, "File write", agent.capabilities.fileWrite);
    addFact(this._doc, capDl, "Tool execution", agent.capabilities.toolExecution);
    addFact(this._doc, capDl, "Policy changes", agent.capabilities.policyModification);
    capDetails.appendChild(capDl);
    this._body.appendChild(capDetails);

    // Latest event involving this agent
    const latest = [...snapshot.events]
      .reverse()
      .find((ev) => ev.from === agent.id || ev.to === agent.id);
    this._body.appendChild(createEl(this._doc, "div", "section-label", "Latest event"));
    const latestText = latest
      ? `${latest.from ? this._name(latest.from) : "System"}${latest.to ? ` → ${this._name(latest.to)}` : ""}: ${latest.text}`
      : "No messages yet.";
    this._body.appendChild(createEl(this._doc, "div", "latest", latestText));
  }

  _renderLifecycleControls(agent, status, snapshot, policyStore) {
    if (agent.coreRole === "orchestrator") {
      this._body.appendChild(
        createEl(
          this._doc,
          "div",
          "lifecycle-note",
          "Main orchestrator uses the global run controls above."
        )
      );
      return;
    }

    if (status === "Stopped") {
      this._confirmStopAgentId = null;
      this._body.appendChild(
        createEl(
          this._doc,
          "div",
          "lifecycle-note",
          "Stopped for this run. Available work is preserved; cannot be resumed."
        )
      );
      return;
    }

    if (status === "Completed" || status === "Failed") {
      this._confirmStopAgentId = null;
      return;
    }

    const row = createEl(this._doc, "div", "lifecycle-controls");

    if (status === "Paused") {
      const resumeBtn = createEl(this._doc, "button", "lifecycle-btn");
      resumeBtn.type = "button";
      resumeBtn.id = "resumeAgentBtn";
      resumeBtn.append(
        createActionIcon(this._doc, "m5 3 8 5-8 5z"),
        createEl(this._doc, "span", "", "Resume agent")
      );
      resumeBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this._onResumeAgent(agent.id);
      });
      row.appendChild(resumeBtn);
    } else if (status === "Pausing") {
      const pausingBtn = createEl(this._doc, "button", "lifecycle-btn");
      pausingBtn.type = "button";
      pausingBtn.id = "pauseAgentBtn";
      pausingBtn.disabled = true;
      pausingBtn.append(
        createActionIcon(this._doc, "M5.5 3.5v9M10.5 3.5v9"),
        createEl(this._doc, "span", "", "Pausing…")
      );
      row.appendChild(pausingBtn);
    } else if (status !== "Stopping") {
      const pauseBtn = createEl(this._doc, "button", "lifecycle-btn");
      pauseBtn.type = "button";
      pauseBtn.id = "pauseAgentBtn";
      pauseBtn.append(
        createActionIcon(this._doc, "M5.5 3.5v9M10.5 3.5v9"),
        createEl(this._doc, "span", "", "Pause agent")
      );
      pauseBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this._onPauseAgent(agent.id);
      });
      row.appendChild(pauseBtn);
    }

    const stopBtn = createEl(this._doc, "button", "lifecycle-btn danger");
    stopBtn.type = "button";
    stopBtn.id = "stopAgentBtn";
    stopBtn.disabled = status === "Stopping";
    stopBtn.append(
      createActionIcon(this._doc, "M4 4h8v8H4z"),
      createEl(
        this._doc,
        "span",
        "",
        status === "Stopping" ? "Stopping…" : "Stop agent"
      )
    );
    stopBtn.addEventListener("click", () => {
      this._confirmStopAgentId =
        this._confirmStopAgentId === agent.id ? null : agent.id;
      this.render({
        selection: { type: "agent", id: agent.id },
        snapshot,
        policyStore,
      });
    });
    row.appendChild(stopBtn);
    this._body.appendChild(row);

    if (this._confirmStopAgentId === agent.id) {
      const box = createEl(this._doc, "div", "stop-confirm-box");
      box.id = "stopConfirmBox";
      box.appendChild(
        createEl(this._doc, "p", "", `Stop ${agent.name} for this run?`)
      );
      const ul = createEl(this._doc, "ul");
      for (const itemText of [
        "Will stop receiving new tasks.",
        "Current simulated execution will be cancelled.",
        "Available work and results will be preserved.",
        "Cannot be resumed via Resume during this run.",
      ]) {
        ul.appendChild(createEl(this._doc, "li", "", itemText));
      }
      box.appendChild(ul);

      const actions = createEl(this._doc, "div", "editor-actions");
      const confirmBtn = createEl(
        this._doc,
        "button",
        "lifecycle-btn danger",
        "Confirm stop"
      );
      confirmBtn.type = "button";
      confirmBtn.id = "confirmStopAgentBtn";
      confirmBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this._onStopAgent(agent.id);
      });

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "cancelStopAgentBtn";
      cancelBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this.render({
          selection: { type: "agent", id: agent.id },
          snapshot,
          policyStore,
        });
      });

      actions.append(confirmBtn, cancelBtn);
      box.appendChild(actions);
      this._body.appendChild(box);
    }
  }

  _renderContinuitySummary(summary) {
    this._body.appendChild(
      createEl(this._doc, "div", "section-label", "Continuity summary")
    );
    const card = createEl(this._doc, "div", "continuity-card");
    const dl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, dl, "Summary ID", summary.summaryId, "mono");
    addFact(this._doc, dl, "Reason", summary.reason);
    addFact(this._doc, dl, "Context version", summary.contextVersionId, "mono");
    addFact(this._doc, dl, "Validation", summary.validationStatus);
    addFact(
      this._doc,
      dl,
      "Completed work",
      summary.completedWork.length > 0
        ? summary.completedWork.join("; ")
        : "None recorded"
    );
    addFact(
      this._doc,
      dl,
      "Pending work",
      summary.pendingWork.length > 0 ? summary.pendingWork.join("; ") : "None"
    );
    addFact(
      this._doc,
      dl,
      "Artifacts",
      summary.artifactRefs.length > 0 ? summary.artifactRefs.join(", ") : "None",
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Notified",
      summary.recipients.length > 0
        ? summary.recipients.map((id) => this._name(id)).join(", ")
        : "None"
    );
    card.appendChild(dl);
    if (summary.limitation) {
      card.appendChild(
        createEl(this._doc, "div", "continuity-limit", summary.limitation)
      );
    }
    this._body.appendChild(card);
  }

  _renderConnection(connectionId, snapshot, policyStore) {
    const conn = policyStore.getConnectionById(connectionId);
    if (!conn) {
      this._body.appendChild(
        createEl(this._doc, "p", "detail-desc", "Selected connection does not exist.")
      );
      return;
    }

    const nameA = this._name(conn.agentA);
    const nameB = this._name(conn.agentB);
    const stagedAB = policyStore.getStagedCanSend(conn.agentA, conn.agentB);
    const stagedBA = policyStore.getStagedCanSend(conn.agentB, conn.agentA);
    const hasPending = policyStore.hasPendingChangesForPair(
      conn.agentA,
      conn.agentB
    );
    const connStats = snapshot.connectionStats[conn.id] || {
      delivered: 0,
      inTransit: 0,
      lastEventText: null,
    };

    const titleSymbol = conn.bidirectional
      ? "↔"
      : conn.aToB
        ? "→"
        : conn.bToA
          ? "←"
          : "×";

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(
      createEl(this._doc, "h3", "", `${nameA} ${titleSymbol} ${nameB}`)
    );
    if (conn.required) {
      header.appendChild(createEl(this._doc, "span", "tag-required", "Required"));
    }
    this._body.appendChild(header);

    const descText = !conn.exists
      ? "No direct communication route is currently authorized between these agents. Enable one or both directions below to create a route."
      : conn.required
        ? "Mandatory bidirectional orchestrator channel. Cannot be removed in this topology."
        : conn.bidirectional
          ? "Both agents may send and receive messages on this channel."
          : conn.aToB
            ? `Information flows from ${nameA} to ${nameB}. The reverse route is denied.`
            : `Information flows from ${nameB} to ${nameA}. The reverse route is denied.`;
    this._body.appendChild(createEl(this._doc, "p", "detail-desc", descText));

    const dl = createEl(this._doc, "dl", "facts");
    addFact(
      this._doc,
      dl,
      "Channel",
      conn.peer ? "Peer information" : "Orchestrator control"
    );
    addFact(
      this._doc,
      dl,
      `${nameA} → ${nameB}`,
      conn.aToB ? "Allowed" : "Denied",
      conn.aToB ? "text-good" : "text-muted"
    );
    addFact(
      this._doc,
      dl,
      `${nameB} → ${nameA}`,
      conn.bToA ? "Allowed" : "Denied",
      conn.bToA ? "text-good" : "text-muted"
    );
    addFact(
      this._doc,
      dl,
      "Delivered messages",
      String(connStats.delivered),
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Messages in transit",
      String(connStats.inTransit),
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Policy revision",
      `v${snapshot.policyRevision} (simulated)`,
      "mono"
    );
    this._body.appendChild(dl);

    // Directed permission editor (two independent send toggles)
    this._body.appendChild(
      createEl(this._doc, "div", "section-label", "Direction (applies when you press Apply)")
    );
    const editor = createEl(this._doc, "div", "route-editor");

    const buildToggle = (fromId, toId, checked, idAttr) => {
      const label = createEl(this._doc, "label", "route-toggle");
      const input = this._doc.createElement("input");
      input.type = "checkbox";
      input.id = idAttr;
      input.checked = checked;
      input.disabled = conn.required;
      input.addEventListener("change", () => {
        this._onStageRoute(fromId, toId, input.checked);
      });
      const textSpan = createEl(
        this._doc,
        "span",
        "",
        `${this._name(fromId)} can send to ${this._name(toId)}`
      );
      label.append(input, textSpan);
      if (policyStore.isRouteStaged(fromId, toId)) {
        label.classList.add("is-changed");
      }
      return label;
    };

    // One-click direction presets; the checkboxes below remain for fine control.
    const presets = createEl(this._doc, "div", "dir-presets");
    presets.setAttribute("role", "group");
    presets.setAttribute("aria-label", "Connection direction");
    for (const [label, ab, ba] of [
      [`${nameA} can send`, true, false],
      [`${nameA} can receive`, false, true],
      ["Both directions", true, true],
      ["No connection", false, false],
    ]) {
      const btn = createEl(this._doc, "button", "", label);
      btn.type = "button";
      btn.id = "direction-" + Number(ab) + Number(ba);
      btn.disabled = conn.required;
      btn.setAttribute("aria-pressed", String(stagedAB === ab && stagedBA === ba));
      btn.addEventListener("click", () => {
        if (stagedAB !== ab) this._onStageRoute(conn.agentA, conn.agentB, ab);
        if (stagedBA !== ba) this._onStageRoute(conn.agentB, conn.agentA, ba);
      });
      presets.appendChild(btn);
    }
    editor.appendChild(presets);

    editor.appendChild(
      buildToggle(conn.agentA, conn.agentB, stagedAB, "toggleRouteAB")
    );
    editor.appendChild(
      buildToggle(conn.agentB, conn.agentA, stagedBA, "toggleRouteBA")
    );

    const preview = createEl(
      this._doc,
      "div",
      "route-preview small",
      `Result: ${directionSummary(stagedAB, stagedBA, nameA, nameB)}`
    );
    editor.appendChild(preview);

    if (conn.required) {
      editor.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "Orchestrator control channels remain bidirectional in this topology."
        )
      );
    }

    if (hasPending) {
      const diffText = `Pending change: ${directionSummary(conn.aToB, conn.bToA, nameA, nameB)} → ${directionSummary(stagedAB, stagedBA, nameA, nameB)}`;
      editor.appendChild(createEl(this._doc, "div", "pending-diff", diffText));

      const actions = createEl(this._doc, "div", "editor-actions");
      const isRunning = !this._hideSimulatedLifecycle && snapshot.status === "Running";
      const applyBtn = createEl(
        this._doc,
        "button",
        "primary",
        isRunning ? "Pause & Apply" : "Apply"
      );
      applyBtn.type = "button";
      applyBtn.id = "applyPolicyBtn";
      applyBtn.addEventListener("click", () => this._onApplyPending(isRunning));

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "cancelPolicyBtn";
      cancelBtn.addEventListener("click", () => this._onCancelPending());

      actions.append(applyBtn, cancelBtn);
      editor.appendChild(actions);

      if (isRunning) {
        editor.appendChild(
          createEl(
            this._doc,
            "p",
            "small muted",
            "Applying pauses the run and cancels any revoked in-transit messages."
          )
        );
      }
    }

    this._body.appendChild(editor);

    if (this._onTestRoute) {
      this._body.appendChild(
        createEl(this._doc, "div", "section-label", "Try it: send a test message")
      );
      const testRow = createEl(this._doc, "div", "editor-actions");
      const testAB = createEl(this._doc, "button", "", `Test ${nameA} → ${nameB}`);
      testAB.type = "button";
      testAB.id = "testRouteABBtn";
      testAB.addEventListener("click", () => this._onTestRoute(conn.agentA, conn.agentB));

      const testBA = createEl(this._doc, "button", "", `Test ${nameB} → ${nameA}`);
      testBA.type = "button";
      testBA.id = "testRouteBABtn";
      testBA.addEventListener("click", () => this._onTestRoute(conn.agentB, conn.agentA));

      testRow.append(testAB, testBA);
      this._body.appendChild(testRow);
    }

    // Latest event on this channel
    this._body.appendChild(createEl(this._doc, "div", "section-label", "Latest event"));
    const latestBoxText = !conn.exists
      ? "Channel is not currently active."
      : connStats.lastEventText || "No messages delivered yet.";
    this._body.appendChild(createEl(this._doc, "div", "latest", latestBoxText));

    // Jump to endpoints
    this._body.appendChild(createEl(this._doc, "div", "section-label", "Endpoints"));
    const navList = createEl(this._doc, "div", "connection-list");
    for (const id of [conn.agentA, conn.agentB]) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", this._name(id)),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectAgent(id));
      navList.appendChild(btn);
    }
    this._body.appendChild(navList);
  }

  _renderAddConnection(seedAgentId, snapshot, policyStore) {
    const unconnected = policyStore.getUnconnectedPairs();

    if (seedAgentId && seedAgentId !== this._lastSeed) {
      const match = unconnected.find(
        (p) => p.agentA === seedAgentId || p.agentB === seedAgentId
      );
      if (match) {
        this._addPairA = match.agentA;
        this._addPairB = match.agentB;
      } else {
        this._addPairA = seedAgentId;
        const other = this._agents.find((a) => a.id !== seedAgentId);
        if (other) this._addPairB = other.id;
      }
    }

    this._lastSeed = seedAgentId;
    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(createEl(this._doc, "h3", "", "Add or edit connection"));
    this._body.appendChild(header);
    this._body.appendChild(
      createEl(
        this._doc,
        "p",
        "detail-desc",
        "Pick two agents to choose who can send messages to whom. Applying changes enforces them immediately."
      )
    );

    // Two-agent selector form
    this._body.appendChild(
      createEl(this._doc, "div", "section-label", "Select pair")
    );
    const picker = createEl(this._doc, "div", "pair-picker");

    const selectA = this._doc.createElement("select");
    selectA.id = "addConnAgentA";
    selectA.setAttribute("aria-label", "First agent");
    const selectB = this._doc.createElement("select");
    selectB.id = "addConnAgentB";
    selectB.setAttribute("aria-label", "Second agent");

    for (const ag of this._agents) {
      const optA = createEl(this._doc, "option", "", ag.name);
      optA.value = ag.id;
      if (ag.id === this._addPairA) optA.selected = true;
      selectA.appendChild(optA);

      const optB = createEl(this._doc, "option", "", ag.name);
      optB.value = ag.id;
      if (ag.id === this._addPairB) optB.selected = true;
      selectB.appendChild(optB);
    }

    const openPairBtn = createEl(this._doc, "button", "primary", "Configure pair");
    openPairBtn.type = "button";
    openPairBtn.id = "openPairEditorBtn";

    const warning = createEl(this._doc, "p", "small text-bad hidden", "");

    const validate = () => {
      const same = selectA.value === selectB.value;
      openPairBtn.disabled = same;
      warning.classList.toggle("hidden", !same);
      warning.textContent = same ? "Select two different agents." : "";
    };

    selectA.addEventListener("change", () => {
      this._addPairA = selectA.value;
      validate();
    });
    selectB.addEventListener("change", () => {
      this._addPairB = selectB.value;
      validate();
    });
    openPairBtn.addEventListener("click", () => {
      const pair = policyStore.getConnectionForPair(selectA.value, selectB.value);
      if (pair) {
        this._onSelectConnection(pair.id);
      }
    });
    validate();

    picker.append(selectA, selectB, warning, openPairBtn);
    this._body.appendChild(picker);

    if (unconnected.length > 0) {
      this._body.appendChild(
        createEl(this._doc, "div", "section-label", "Currently unconnected pairs")
      );
      const quickList = createEl(this._doc, "div", "connection-list");
      for (const pair of unconnected) {
        const btn = createEl(this._doc, "button", "connection");
        btn.type = "button";
        btn.setAttribute("data-pair-id", pair.id);
        btn.append(
          createEl(
            this._doc,
            "span",
            "",
            `${this._name(pair.agentA)} — ${this._name(pair.agentB)}`
          ),
          createEl(this._doc, "span", "dir muted", "+")
        );
        btn.addEventListener("click", () => this._onSelectConnection(pair.id));
        quickList.appendChild(btn);
      }
      this._body.appendChild(quickList);
    } else {
      this._body.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "All agent pairs currently have at least one direct route."
        )
      );
    }

    // Explicit Reset Permissions action (kept separate from Run Reset)
    const resetWrap = createEl(this._doc, "div", "reset-policy-wrap");
    const resetPolicyBtn = createEl(
      this._doc,
      "button",
      "btn-subtle",
      "Restore default permissions"
    );
    resetPolicyBtn.type = "button";
    resetPolicyBtn.id = "restorePermissionsBtn";
    resetPolicyBtn.addEventListener("click", () => this._onResetPermissions());
    resetWrap.appendChild(resetPolicyBtn);
    this._body.appendChild(resetWrap);
  }

  _renderEvent(eventId, snapshot) {
    const ev = snapshot.events.find((e) => e.id === eventId);
    if (!ev) {
      this._body.appendChild(
        createEl(this._doc, "p", "detail-desc", "Event is no longer in the current run log.")
      );
      return;
    }

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(
      createEl(this._doc, "h3", "", `Event #${String(ev.sequence).padStart(2, "0")}`)
    );
    this._body.appendChild(header);
    this._body.appendChild(createEl(this._doc, "p", "muted small mono", ev.type));
    this._body.appendChild(createEl(this._doc, "p", "detail-desc", ev.text));

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Outcome", ev.outcome);
    addFact(this._doc, dl, "Timestamp", ev.timestamp, "mono small");
    addFact(this._doc, dl, "Sender", ev.from ? this._name(ev.from) : "System");
    addFact(this._doc, dl, "Receiver", ev.to ? this._name(ev.to) : "—");
    addFact(this._doc, dl, "Policy revision", `v${ev.policyRevision}`, "mono");
    if (ev.findingId) {
      addFact(this._doc, dl, "Finding ID", ev.findingId, "mono");
    }
    if (ev.summaryId) {
      addFact(this._doc, dl, "Summary ID", ev.summaryId, "mono");
    }
    if (ev.recipients && ev.recipients.length > 0) {
      addFact(
        this._doc,
        dl,
        "Recipients",
        ev.recipients.map((id) => this._name(id)).join(", ")
      );
    }
    if (ev.reuse) {
      addFact(this._doc, dl, "Context reuse", "Duplicate work avoided", "text-good");
    }
    this._body.appendChild(dl);

    const navList = createEl(this._doc, "div", "connection-list");
    if (ev.connectionId) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", "Inspect connection"),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectConnection(ev.connectionId));
      navList.appendChild(btn);
    }
    if (ev.from) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", `Inspect ${this._name(ev.from)}`),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectAgent(ev.from));
      navList.appendChild(btn);
    }
    if (ev.to) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", `Inspect ${this._name(ev.to)}`),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectAgent(ev.to));
      navList.appendChild(btn);
    }
    if (navList.childNodes.length > 0) {
      this._body.appendChild(createEl(this._doc, "div", "section-label", "Related"));
      this._body.appendChild(navList);
    }
  }
}
