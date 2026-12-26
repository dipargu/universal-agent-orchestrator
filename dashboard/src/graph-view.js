/**
 * SVG Communication Map renderer.
 *
 * Performs incremental partial DOM updates so active message animations are never
 * reset when selecting nodes, changing filters, or updating counters.
 */

import { AGENT_ICONS, VIEWBOX } from "./model.js";
import { computeConnectionGeometry, positionFree } from "./geometry.js";
import { bindActivate, createSvgEl } from "./dom-utils.js";

export class GraphView {
  /**
   * @param {{
   *   svgEl: SVGSVGElement,
   *   edgesLayerEl: SVGGElement,
   *   nodesLayerEl: SVGGElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   nodePositions: Record<string, {x:number,y:number}>,
   *   onSelectAgent: (agentId: string) => void,
   *   onSelectConnection: (connectionId: string) => void,
   *   onNodeMove: (agentId: string, pos: {x:number,y:number}) => void,
   *   onNodeMoveEnd?: () => void,
   *   webCanvas?: boolean,
   * }} options
   */
  constructor(options) {
    this._svg = options.svgEl;
    this._doc = options.svgEl.ownerDocument || document;
    this._edgesLayer = options.edgesLayerEl;
    this._nodesLayer = options.nodesLayerEl;
    this._agents = options.agents;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._nodePositions = options.nodePositions;
    this._onSelectAgent = options.onSelectAgent;
    this._onSelectConnection = options.onSelectConnection;
    this._onNodeMove = options.onNodeMove;
    this._onNodeMoveEnd = options.onNodeMoveEnd;

    this._edgeElements = new Map(); // connectionId -> { line, hit, label }
    this._edgeGeometries = new Map(); // connectionId -> { points, d, labelPos, bidirectional, agentA, agentB }
    this._nodeElements = new Map(); // agentId -> { g, titleEl, nameText, roleText, statusText, agent }
    this._webCanvas = options.webCanvas;
    this._zoom = 1;
    this._dragState = null;

    this._buildNodes();
    if (this._webCanvas && typeof ResizeObserver === "function") {
      this._labelObserver = new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        const density = width < 520 ? "compact" : width < 780 ? "medium" : "full";
        if (!width || this._svg.dataset.density === density) return;
        this._svg.dataset.density = density;
        this.refitLabels();
      });
      this._labelObserver.observe(this._svg);
    }
  }

  dispose() {
    this._labelObserver?.disconnect();
  }

  _fitSvgText(textEl, fullText, maxWidthPx, avgCharPx) {
    const value = String(fullText || "");
    textEl.setAttribute("data-full-text", value);
    textEl.textContent = value;
    if (!value) return;

    if (typeof textEl.getComputedTextLength === "function") {
      try {
        const measured = textEl.getComputedTextLength();
        if (measured > 0) {
          if (measured <= maxWidthPx) return;
          let lo = 1;
          let hi = value.length - 1;
          let best = "…";
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const candidate = `${value.slice(0, mid).trimEnd()}…`;
            textEl.textContent = candidate;
            if (textEl.getComputedTextLength() <= maxWidthPx) {
              best = candidate;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          textEl.textContent = best;
          return;
        }
      } catch {
        // Fall through to deterministic character-budget truncation.
      }
    }

    const maxChars = Math.max(4, Math.floor(maxWidthPx / avgCharPx));
    if (value.length > maxChars) {
      textEl.textContent = `${value.slice(0, maxChars - 1).trimEnd()}…`;
    }
  }

  refitLabels() {
    const compact = this._svg.dataset?.density === "compact";
    for (const entry of this._nodeElements.values()) {
      const { agent, nameText, roleText, statusText } = entry;
      this._fitSvgText(nameText, agent.name, agent.w - (compact ? 24 : 54), 9.2);
      this._fitSvgText(roleText, agent.role, agent.w - 26, 6.6);
      const fullStatus = statusText.getAttribute("data-full-text") || statusText.textContent;
      this._fitSvgText(statusText, fullStatus, agent.w - 39, 6.6);
    }
  }

  _buildNodes() {
    this._nodesLayer.replaceChildren();
    this._nodeElements.clear();

    for (const agent of this._agents) {
      const pos = this._nodePositions[agent.id] || { x: agent.x, y: agent.y };
      const clipId = `clip-node-${agent.id}`;
      const g = createSvgEl(this._doc, "g", {
        class: `node${agent.id === "orchestrator" ? " hub" : ""}`,
        id: `node-${agent.id}`,
        "data-agent-id": agent.id,
        "data-status": "Waiting",
        transform: `translate(${pos.x} ${pos.y})`,
        tabindex: "0",
        role: "button",
        "aria-label": `${agent.name} — ${agent.role}, status Waiting`,
      });

      const titleEl = createSvgEl(
        this._doc,
        "title",
        {},
        `${agent.name}\n${agent.role}\nStatus: Waiting`
      );
      const clipPath = createSvgEl(this._doc, "clipPath", { id: clipId });
      clipPath.appendChild(
        createSvgEl(this._doc, "rect", {
          x: "2",
          y: "2",
          width: String(Math.max(0, agent.w - 4)),
          height: String(Math.max(0, agent.h - 4)),
          rx: "6",
        })
      );
      const bg = createSvgEl(this._doc, "rect", {
        class: "node-bg",
        width: agent.w,
        height: agent.h,
        rx: "7",
      });
      const contentGroup = createSvgEl(this._doc, "g", {
        class: "node-content",
        "clip-path": `url(#${clipId})`,
      });
      const icon = createSvgEl(this._doc, "path", {
        class: "icon",
        d: AGENT_ICONS[agent.icon] || AGENT_ICONS.code,
        transform: "translate(13 14) scale(0.8)",
      });
      const nameText = createSvgEl(
        this._doc,
        "text",
        { class: "name", x: "42", y: "27" },
        agent.name
      );
      const roleText = createSvgEl(
        this._doc,
        "text",
        { class: "role", x: "14", y: "48" },
        agent.role
      );
      const statusDot = createSvgEl(this._doc, "circle", {
        class: "status-dot",
        cx: "17",
        cy: "68",
        r: "3.5",
      });
      const statusText = createSvgEl(
        this._doc,
        "text",
        { class: "status", id: `status-${agent.id}`, x: "27", y: "72" },
        "Waiting"
      );

      contentGroup.append(icon, nameText, roleText, statusDot, statusText);
      g.append(titleEl, clipPath, bg, contentGroup);
      bindActivate(g, (event) => {
        if (event.detail && this._movedNode === g) return;
        this._onSelectAgent(agent.id);
      });
      this._attachNodeDrag(g, agent);

      this._nodesLayer.appendChild(g);
      this._nodeElements.set(agent.id, {
        g,
        titleEl,
        nameText,
        roleText,
        statusText,
        agent,
      });
    }
    this.refitLabels();
  }

  _attachNodeDrag(nodeEl, agent) {
    if (typeof nodeEl.addEventListener !== "function") return;

    const toSvgPoint = (clientX, clientY) => {
      if (
        typeof this._svg.getBoundingClientRect !== "function" ||
        !this._svg.viewBox
      ) {
        return { x: clientX, y: clientY };
      }
      // Invert the rendered transform, including letterboxing and canvas scroll.
      const matrix = this._svg.getScreenCTM?.();
      if (matrix) return new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
      const rect = this._svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: clientX, y: clientY };
      const vb = this._svg.viewBox.baseVal || {
        x: 0,
        y: 0,
        width: VIEWBOX.width,
        height: VIEWBOX.height,
      };
      return {
        x: vb.x + ((clientX - rect.left) / rect.width) * vb.width,
        y: vb.y + ((clientY - rect.top) / rect.height) * vb.height,
      };
    };

    nodeEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (this._dragState) return;
      this._movedNode = null;
      const startSvg = toSvgPoint(ev.clientX, ev.clientY);
      const current = this._nodePositions[agent.id] || {
        x: agent.x,
        y: agent.y,
      };
      this._dragState = {
        agentId: agent.id,
        pointerId: ev.pointerId,
        startSvg,
        originX: current.x,
        originY: current.y,
        moved: false,
      };
      if (typeof nodeEl.setPointerCapture === "function") {
        try {
          nodeEl.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore pointer capture errors in headless environments.
        }
      }
    });

    const guides = [];
    const clearGuides = () => {
      for (const line of guides.splice(0)) line.parentNode?.removeChild(line);
    };
    nodeEl.addEventListener("pointermove", (ev) => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      if (ev.pointerId !== this._dragState.pointerId) return;
      const pt = toSvgPoint(ev.clientX, ev.clientY);
      const dx = pt.x - this._dragState.startSvg.x;
      const dy = pt.y - this._dragState.startSvg.y;
      if (!this._dragState.moved && Math.hypot(dx, dy) < 6) return;
      this._dragState.moved = true;

      clearGuides();
      const snap = (axis, value, max) => {
        if (!ev.shiftKey) return value;
        let distance = 9;
        let aligned = value;
        for (const [id, pos] of Object.entries(this._nodePositions)) {
          const delta = Math.abs(pos[axis] - value);
          if (id !== agent.id && delta < distance && pos[axis] >= 16 && pos[axis] <= max) {
            aligned = pos[axis];
            distance = delta;
          }
        }
        if (distance < 9) {
          const line = createSvgEl(this._doc, "line", {
            class: "alignment-guide",
            x1: axis === "x" ? aligned : 0, x2: axis === "x" ? aligned : VIEWBOX.width,
            y1: axis === "y" ? aligned : 0, y2: axis === "y" ? aligned : VIEWBOX.height,
          });
          guides.push(line);
          this._nodesLayer.appendChild(line);
        }
        return aligned;
      };
      const nextX = snap("x", Math.round(
        Math.max(
          16,
          Math.min(VIEWBOX.width - agent.w - 16, this._dragState.originX + dx)
        )
      ), VIEWBOX.width - agent.w - 16);
      const nextY = snap("y", Math.round(
        Math.max(
          16,
          Math.min(VIEWBOX.height - agent.h - 16, this._dragState.originY + dy)
        )
      ), VIEWBOX.height - agent.h - 16);
      this._nodePositions[agent.id] = { x: nextX, y: nextY };
      nodeEl.setAttribute("transform", `translate(${nextX} ${nextY})`);
      this._onNodeMove(agent.id, { x: nextX, y: nextY });
    });

    const endDrag = (ev) => {
      if (ev.pointerId !== this._dragState?.pointerId) return;
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      clearGuides();
      const { moved, originX, originY } = this._dragState;
      this._dragState = null;
      if (moved) {
        if (this._webCanvas && (ev.type === "pointercancel" ||
            !positionFree(agent, this._nodePositions[agent.id], this._nodePositions, this._agents))) {
          this._nodePositions[agent.id] = { x: originX, y: originY };
          nodeEl.setAttribute("transform", `translate(${originX} ${originY})`);
          this._onNodeMove(agent.id, this._nodePositions[agent.id]);
        }
        this._movedNode = nodeEl;
        this._onNodeMoveEnd?.();
      }
    };

    nodeEl.addEventListener("pointerup", endDrag);
    nodeEl.addEventListener("pointercancel", endDrag);
    nodeEl.addEventListener("lostpointercapture", endDrag);
  }

  setAgents(agents, nodePositions) {
    this._dragState = null;
    this._movedNode = null;
    this._agents = agents;
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
    if (nodePositions) {
      this._nodePositions = nodePositions;
    }
    this._buildNodes();
  }

  setNodePositions(nodePositions) {
    this._nodePositions = nodePositions;
    for (const agent of this._agents) {
      const entry = this._nodeElements.get(agent.id);
      const pos = nodePositions[agent.id] || { x: agent.x, y: agent.y };
      if (entry) {
        entry.g.setAttribute("transform", `translate(${pos.x} ${pos.y})`);
      }
    }
  }

  setZoom(zoom) {
    const clamped = Math.max(0.6, Math.min(1.8, Math.round(zoom * 100) / 100));
    this._zoom = clamped;
    if (this._webCanvas && this._svg.style?.setProperty) {
      this._svg.style.setProperty("--zoom", String(clamped));
      const canvas = this._svg.parentElement;
      canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
      canvas.scrollTop = (canvas.scrollHeight - canvas.clientHeight) / 2;
      return clamped;
    }
    const vbW = VIEWBOX.width / clamped;
    const vbH = VIEWBOX.height / clamped;
    const vbX = (VIEWBOX.width - vbW) / 2;
    const vbY = (VIEWBOX.height - vbH) / 2;
    this._svg.setAttribute(
      "viewBox",
      `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`
    );
    return clamped;
  }

  getZoom() {
    return this._zoom;
  }

  fitToView() {
    return this.setZoom(1);
  }

  getRouteGeometry(connectionId) {
    return this._edgeGeometries.get(connectionId) || null;
  }

  /**
   * Synchronizes edges, active highlights, filter visibility, selection, and agent statuses
   * using incremental DOM updates.
   */
  render({
    connections,
    selection,
    agentStatuses,
    activeConnectionIds,
    recentConnectionIds,
    filterMode,
    pendingPairIds,
  }) {
    const visibleIds = new Set(connections.map((c) => c.id));

    // Remove DOM elements for deleted connections.
    for (const [id, refs] of Array.from(this._edgeElements.entries())) {
      if (!visibleIds.has(id)) {
        if (refs.line.parentNode) refs.line.parentNode.removeChild(refs.line);
        if (refs.hit.parentNode) refs.hit.parentNode.removeChild(refs.hit);
        if (refs.label && refs.label.parentNode) {
          refs.label.parentNode.removeChild(refs.label);
        }
        this._edgeElements.delete(id);
        this._edgeGeometries.delete(id);
      }
    }

    // Create or update visible connections.
    for (const conn of connections) {
      const geom = computeConnectionGeometry(
        conn,
        this._nodePositions,
        this._agents
      );
      this._edgeGeometries.set(conn.id, {
        ...geom,
        bidirectional: conn.bidirectional,
        agentA: conn.agentA,
        agentB: conn.agentB,
      });

      let refs = this._edgeElements.get(conn.id);
      if (!refs) {
        const line = createSvgEl(this._doc, "path", {
          id: `line-${conn.id}`,
          class: "edge",
        });
        const hit = createSvgEl(this._doc, "path", {
          id: `hit-${conn.id}`,
          class: "edge-hit",
          tabindex: "0",
          role: "button",
        });
        bindActivate(hit, () => this._onSelectConnection(conn.id));
        this._edgesLayer.append(line, hit);

        let label = null;
        if (conn.label) {
          label = createSvgEl(
            this._doc,
            "text",
            {
              id: `label-${conn.id}`,
              "text-anchor": "middle",
              class: "edge-label",
            },
            conn.label
          );
          this._edgesLayer.appendChild(label);
        }

        refs = { line, hit, label };
        this._edgeElements.set(conn.id, refs);
      }

      const nameA = this._agentById[conn.agentA]?.name || conn.agentA;
      const nameB = this._agentById[conn.agentB]?.name || conn.agentB;
      const ariaLabel = conn.bidirectional
        ? `${nameA} exchanges messages with ${nameB}`
        : conn.aToB
          ? `${nameA} sends to ${nameB}`
          : `${nameB} sends to ${nameA}`;

      refs.line.setAttribute("d", geom.d);
      refs.hit.setAttribute("d", geom.d);
      refs.hit.setAttribute("aria-label", ariaLabel);

      if (refs.label) {
        refs.label.setAttribute("x", String(geom.labelPos.x));
        refs.label.setAttribute("y", String(geom.labelPos.y));
      }

      const isActive = activeConnectionIds.has(conn.id);
      const isRecent = recentConnectionIds.has(conn.id);
      const isSelected =
        selection &&
        selection.type === "connection" &&
        selection.id === conn.id;
      const isPending = pendingPairIds && pendingPairIds.has(conn.id);

      const isHidden =
        (filterMode === "active" && !isActive) ||
        (filterMode === "recent" && !isActive && !isRecent);

      const isDimmed =
        !isActive &&
        !isSelected &&
        selection &&
        selection.type === "agent" &&
        selection.id !== conn.agentA &&
        selection.id !== conn.agentB;

      // Apply clean direction classes so CSS attaches markers to the exact permitted end(s).
      const cls = ["edge"];
      if (conn.peer) cls.push("peer");
      if (conn.aToB) cls.push("dir-ab");
      if (conn.bToA) cls.push("dir-ba");
      if (conn.bidirectional) cls.push("bi");
      if (isSelected) cls.push("selected");
      if (isActive) cls.push("active");
      if (isPending) cls.push("pending-edit");
      if (isDimmed) cls.push("inactive");
      if (isHidden) cls.push("hidden");
      refs.line.setAttribute("class", cls.join(" "));

      refs.hit.classList.toggle("hidden", isHidden);
      refs.hit.setAttribute("tabindex", isHidden ? "-1" : "0");
      if (refs.label) {
        refs.label.classList.toggle("hidden", isHidden);
      }
    }

    // Update node selection & status incrementally.
    for (const agent of this._agents) {
      const refs = this._nodeElements.get(agent.id);
      if (!refs) continue;
      const st = agentStatuses[agent.id] || "Waiting";
      const isSelected =
        selection && selection.type === "agent" && selection.id === agent.id;
      refs.g.classList.toggle("selected", Boolean(isSelected));
      refs.g.setAttribute("data-status", st);
      refs.g.setAttribute(
        "aria-label",
        `${agent.name} — ${agent.role}, status ${st}`
      );
      if (refs.titleEl) {
        refs.titleEl.textContent = `${agent.name}\n${agent.role}\nStatus: ${st}`;
      }
      if (refs.statusText.getAttribute("data-full-text") !== st) {
        this._fitSvgText(refs.statusText, st, agent.w - 39, 6.6);
      }
    }
  }
}
