/**
 * SVG Communication Map renderer with independent world-coordinate camera.
 *
 * Performs incremental partial DOM updates so active message animations are never
 * reset when selecting nodes, changing filters, panning, zooming, or updating counters.
 */

import { AGENT_ICONS, VIEWBOX } from "./model.js";
import {
  clampWorldCoord,
  clampZoom,
  computeCameraViewBox,
  computeFitCamera,
  computeResetZoomCamera,
  normalizeCamera,
  panCameraByScreenDelta,
  screenToWorld,
  worldToScreen,
  zoomCameraAtPoint,
} from "./graph-layout.js";
import { computeAllConnectionGeometries, positionFree } from "./geometry.js";
import { bindActivate, createSvgEl } from "./dom-utils.js";

const EDGE_PAN_MARGIN_PX = 36;
const EDGE_PAN_MAX_STEP_PX = 12;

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
   *   onCameraChange?: (camera: {x:number,y:number,zoom:number}) => void,
   *   onCameraChangeEnd?: (camera: {x:number,y:number,zoom:number}) => void,
   *   onBackgroundClick?: () => void,
   *   camera?: {x:number,y:number,zoom:number} | null,
   *   webCanvas?: boolean,
   * }} options
   */
  constructor(options) {
    this._svg = options.svgEl;
    this._doc = options.svgEl.ownerDocument || document;
    this._canvasEl = options.svgEl.parentElement || null;
    this._edgesLayer = options.edgesLayerEl;
    this._nodesLayer = options.nodesLayerEl;
    this._agents = options.agents;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._nodePositions = options.nodePositions;
    this._onSelectAgent = options.onSelectAgent;
    this._onSelectConnection = options.onSelectConnection;
    this._onNodeMove = options.onNodeMove;
    this._onNodeMoveEnd = options.onNodeMoveEnd;
    this._onCameraChange = options.onCameraChange;
    this._onCameraChangeEnd = options.onCameraChangeEnd;
    this._onBackgroundClick = options.onBackgroundClick;

    this._edgeElements = new Map();
    this._edgeGeometries = new Map();
    this._nodeElements = new Map();
    this._hoveredAgentId = null;
    this._focusedAgentId = null;
    this._lastRenderState = null;
    this._legendRelEl = this._doc.getElementById ? this._doc.getElementById("legendRelKey") : null;
    this._webCanvas = Boolean(options.webCanvas);
    this._zoom = 1;
    this._camera = normalizeCamera(options.camera || { x: 0, y: 0, zoom: 1 });
    this._viewport = { width: VIEWBOX.width, height: VIEWBOX.height };
    this._dragState = null;
    this._panState = null;
    this._activePointers = new Map();
    this._pinchState = null;
    this._autoPanRaf = null;
    this._guides = [];
    this._abort = typeof AbortController === "function" ? new AbortController() : null;

    this._buildNodes();

    if (this._webCanvas) {
      this._svg.setAttribute("preserveAspectRatio", "xMinYMin meet");
      this._measureViewport();
      this._applyCamera(false);
      this._attachCanvasInteractions();

      const observed = this._canvasEl || this._svg;
      if (typeof ResizeObserver === "function" && observed) {
        this._resizeObserver = new ResizeObserver(([entry]) => {
          const w = entry?.contentRect?.width;
          const h = entry?.contentRect?.height;
          if (!w || !h) return;
          if (Math.abs(w - this._viewport.width) < 0.5 && Math.abs(h - this._viewport.height) < 0.5) {
            return;
          }
          // Preserve camera pan and zoom across panel toggles and browser resizes.
          this._viewport = { width: w, height: h };
          this._applyCamera(false);
        });
        this._resizeObserver.observe(observed);
      }
    }
  }

  dispose() {
    this._resizeObserver?.disconnect();
    this._abort?.abort();
    this._stopAutoPan();
    this._clearGuides();
    this._setInteracting(false);
  }

  _setInteracting(active, mode = "") {
    const body = this._doc?.body;
    if (body?.classList) {
      body.classList.toggle("graph-interacting", Boolean(active));
    }
    if (this._canvasEl?.classList) {
      this._canvasEl.classList.toggle("is-dragging", Boolean(active && mode === "drag"));
      this._canvasEl.classList.toggle("is-panning", Boolean(active && mode === "pan"));
    }
  }

  _measureViewport() {
    const target = this._canvasEl || this._svg;
    if (target && typeof target.getBoundingClientRect === "function") {
      const rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this._viewport = { width: rect.width, height: rect.height };
        return this._viewport;
      }
    }
    return this._viewport;
  }

  _getSvgRect() {
    if (typeof this._svg.getBoundingClientRect === "function") {
      const rect = this._svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this._viewport = { width: rect.width, height: rect.height };
        return rect;
      }
    }
    return null;
  }

  clientToWorld(clientX, clientY) {
    if (this._webCanvas) {
      const rect = this._getSvgRect();
      if (rect) {
        return screenToWorld(clientX - rect.left, clientY - rect.top, this._camera);
      }
      return screenToWorld(clientX, clientY, this._camera);
    }
    // Legacy DashboardController mode
    if (typeof this._svg.getBoundingClientRect !== "function" || !this._svg.viewBox) {
      return { x: clientX, y: clientY };
    }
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
  }

  worldToClient(worldX, worldY) {
    const pt = worldToScreen(worldX, worldY, this._camera);
    const rect = this._getSvgRect();
    if (!rect) return pt;
    return { x: rect.left + pt.x, y: rect.top + pt.y };
  }

  _applyCamera(notify = true) {
    if (!this._webCanvas) return;
    const vb = computeCameraViewBox(this._camera, this._viewport.width, this._viewport.height);
    this._svg.setAttribute(
      "viewBox",
      `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.width.toFixed(2)} ${vb.height.toFixed(2)}`
    );
    this._zoom = this._camera.zoom;

    // Sync lightweight CSS dot grid to camera without adding SVG elements.
    if (this._canvasEl?.style) {
      const step = Math.max(10, Math.round(24 * this._camera.zoom * 100) / 100);
      const ox = (((-this._camera.x * this._camera.zoom) % step) + step) % step;
      const oy = (((-this._camera.y * this._camera.zoom) % step) + step) % step;
      this._canvasEl.style.backgroundSize = `${step}px ${step}px`;
      this._canvasEl.style.backgroundPosition = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
    }
    if (this._svg.dataset) {
      this._svg.dataset.zoomTier = this._camera.zoom < 0.55 ? "far" : "normal";
    }
    if (notify) {
      this._onCameraChange?.(this.getCamera());
    }
  }

  getCamera() {
    return { ...this._camera };
  }

  setCamera(camera, { notify = true, persist = false } = {}) {
    this._camera = normalizeCamera(camera, this._camera);
    this._zoom = this._camera.zoom;
    if (this._webCanvas) {
      this._measureViewport();
      this._applyCamera(notify);
      if (persist) this._onCameraChangeEnd?.(this.getCamera());
    }
    return this.getCamera();
  }

  setZoom(zoom, anchorScreenPoint = null) {
    if (this._webCanvas) {
      this._measureViewport();
      const sx = anchorScreenPoint?.x ?? this._viewport.width / 2;
      const sy = anchorScreenPoint?.y ?? this._viewport.height / 2;
      this._camera = zoomCameraAtPoint(this._camera, zoom, sx, sy);
      this._applyCamera(true);
      return this._camera.zoom;
    }
    // Legacy DashboardController behavior
    const clamped = Math.max(0.6, Math.min(1.8, Math.round(zoom * 100) / 100));
    this._zoom = clamped;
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

  zoomAtClientPoint(nextZoom, clientX, clientY) {
    if (!this._webCanvas) return this.setZoom(nextZoom);
    const rect = this._getSvgRect();
    const sx = rect ? clientX - rect.left : clientX;
    const sy = rect ? clientY - rect.top : clientY;
    this._camera = zoomCameraAtPoint(this._camera, nextZoom, sx, sy);
    this._applyCamera(true);
    return this._camera.zoom;
  }

  panByScreenDelta(dxScreen, dyScreen) {
    if (!this._webCanvas) return this.getCamera();
    this._camera = panCameraByScreenDelta(this._camera, dxScreen, dyScreen);
    this._applyCamera(true);
    return this.getCamera();
  }

  panByWorldDelta(dxWorld, dyWorld) {
    if (!this._webCanvas) return this.getCamera();
    this._camera = normalizeCamera({
      x: this._camera.x + dxWorld,
      y: this._camera.y + dyWorld,
      zoom: this._camera.zoom,
    });
    this._applyCamera(true);
    return this.getCamera();
  }

  getZoom() {
    return this._webCanvas ? this._camera.zoom : this._zoom;
  }

  fitToView(options = {}) {
    if (this._webCanvas) {
      this._measureViewport();
      this._camera = computeFitCamera(
        this._agents,
        this._nodePositions,
        this._viewport.width,
        this._viewport.height,
        options
      );
      this._applyCamera(true);
      this._onCameraChangeEnd?.(this.getCamera());
      return this._camera.zoom;
    }
    return this.setZoom(1);
  }

  resetZoom() {
    if (this._webCanvas) {
      this._measureViewport();
      this._camera = computeResetZoomCamera(
        this._camera,
        this._viewport.width,
        this._viewport.height
      );
      this._applyCamera(true);
      this._onCameraChangeEnd?.(this.getCamera());
      return this._camera.zoom;
    }
    return this.setZoom(1);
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
    for (const entry of this._nodeElements.values()) {
      const { agent, nameText, roleText, statusText } = entry;
      this._fitSvgText(nameText, agent.name, agent.w - 54, 9.2);
      this._fitSvgText(roleText, agent.role, agent.w - 26, 6.6);
      const fullStatus = statusText.getAttribute("data-full-text") || statusText.textContent;
      this._fitSvgText(statusText, fullStatus, agent.w - 39, 6.6);
    }
  }

  _clearGuides() {
    for (const line of this._guides.splice(0)) {
      line.parentNode?.removeChild(line);
    }
  }

  _stopAutoPan() {
    if (this._autoPanRaf !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._autoPanRaf);
    }
    this._autoPanRaf = null;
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
      this._attachNodeHighlight(g, agent);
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

  _attachNodeHighlight(nodeEl, agent) {
    if (typeof nodeEl.addEventListener !== "function") return;
    // pointerenter/pointerleave do not bubble from child elements, preventing hover flicker.
    nodeEl.addEventListener("pointerenter", () => {
      if (this._hoveredAgentId === agent.id) return;
      this._hoveredAgentId = agent.id;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("pointerleave", () => {
      if (this._hoveredAgentId !== agent.id) return;
      this._hoveredAgentId = null;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("focusin", () => {
      if (this._focusedAgentId === agent.id) return;
      this._focusedAgentId = agent.id;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("focusout", (ev) => {
      if (ev?.relatedTarget && typeof nodeEl.contains === "function" && nodeEl.contains(ev.relatedTarget)) {
        return;
      }
      if (this._focusedAgentId !== agent.id) return;
      this._focusedAgentId = null;
      this._applyHighlightState();
    });
    // Support direct focus/blur events in lightweight DOM harnesses where focusin/focusout may not fire.
    nodeEl.addEventListener("focus", () => {
      if (this._focusedAgentId === agent.id) return;
      this._focusedAgentId = agent.id;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("blur", () => {
      if (this._focusedAgentId !== agent.id) return;
      this._focusedAgentId = null;
      this._applyHighlightState();
    });
  }

  _resolveHighlightAgentId(selection) {
    if (this._hoveredAgentId && this._agentById[this._hoveredAgentId]) {
      return this._hoveredAgentId;
    }
    if (this._focusedAgentId && this._agentById[this._focusedAgentId]) {
      return this._focusedAgentId;
    }
    if (selection?.type === "agent" && this._agentById[selection.id]) {
      return selection.id;
    }
    return null;
  }

  getActiveHighlightAgentId() {
    return this._resolveHighlightAgentId(this._lastRenderState?.selection);
  }

  /**
   * Applies interaction-based connection and node highlighting incrementally using
   * only existing graph connection permissions and DOM class updates.
   * Never recomputes layout, mutates workspace state, or triggers persistence/audit calls.
   */
  _applyHighlightState() {
    const state = this._lastRenderState;
    if (!state) return;
    const {
      connections,
      selection,
      activeConnectionIds,
      recentConnectionIds,
      filterMode,
      pendingPairIds,
    } = state;

    const focusAgentId = this._resolveHighlightAgentId(selection);
    const relatedAgentIds = new Set();
    const highlightedEdgeRefs = [];

    for (const conn of connections) {
      const refs = this._edgeElements.get(conn.id);
      if (!refs) continue;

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

      let relation = null;
      let isDimmed = false;

      if (focusAgentId && !isHidden) {
        const isA = conn.agentA === focusAgentId;
        const isB = conn.agentB === focusAgentId;
        if (isA || isB) {
          // Derive direction strictly from actual directed communication permissions.
          const canSend = isA ? Boolean(conn.aToB) : Boolean(conn.bToA);
          const canReceive = isA ? Boolean(conn.bToA) : Boolean(conn.aToB);
          if (canSend && canReceive) {
            relation = "bidirectional";
          } else if (canSend) {
            relation = "outgoing";
          } else if (canReceive) {
            relation = "incoming";
          }
          if (relation) {
            relatedAgentIds.add(isA ? conn.agentB : conn.agentA);
            highlightedEdgeRefs.push(refs);
          }
        } else if (!isActive && !isSelected) {
          isDimmed = true;
        }
      }

      const cls = ["edge"];
      if (conn.peer) cls.push("peer");
      if (conn.aToB) cls.push("dir-ab");
      if (conn.bToA) cls.push("dir-ba");
      if (conn.bidirectional) cls.push("bi");
      if (relation) cls.push(`rel-${relation}`);
      if (isSelected) cls.push("selected");
      if (isActive) cls.push("active");
      if (isPending) cls.push("pending-edit");
      if (isDimmed) {
        cls.push("inactive");
        cls.push("dimmed");
      }
      if (isHidden) cls.push("hidden");
      refs.line.setAttribute("class", cls.join(" "));

      if (relation) {
        refs.line.setAttribute("data-relation", relation);
      } else {
        refs.line.removeAttribute?.("data-relation");
        if (!refs.line.removeAttribute) refs.line.setAttribute("data-relation", "");
      }

      refs.hit.classList.toggle("hidden", isHidden);
      refs.hit.setAttribute("tabindex", isHidden ? "-1" : "0");
      if (refs.label) {
        refs.label.classList.toggle("hidden", isHidden);
        refs.label.classList.toggle("dimmed", Boolean(isDimmed));
        refs.label.classList.toggle("rel-highlight", Boolean(relation));
      }
    }

    // Raise highlighted edges above dimmed edges in SVG paint order without rebuilding DOM.
    if (highlightedEdgeRefs.length > 0) {
      for (const refs of highlightedEdgeRefs) {
        this._edgesLayer.appendChild(refs.line);
        this._edgesLayer.appendChild(refs.hit);
        if (refs.label) this._edgesLayer.appendChild(refs.label);
      }
    }

    for (const agent of this._agents) {
      const refs = this._nodeElements.get(agent.id);
      if (!refs) continue;
      const isFocusSubject = focusAgentId === agent.id;
      const isRelated = Boolean(focusAgentId && relatedAgentIds.has(agent.id));
      const isUnrelated = Boolean(focusAgentId && !isFocusSubject && !isRelated);
      refs.g.classList.toggle("focus-subject", isFocusSubject);
      refs.g.classList.toggle("related", isRelated);
      refs.g.classList.toggle("dimmed", isUnrelated);
    }

    if (this._svg.dataset) {
      if (focusAgentId) this._svg.dataset.highlightAgent = focusAgentId;
      else delete this._svg.dataset.highlightAgent;
    }
    if (this._legendRelEl) {
      this._legendRelEl.classList.toggle("hidden", !focusAgentId);
    }
  }

  _attachCanvasInteractions() {
    const target = this._canvasEl || this._svg;
    if (!target || typeof target.addEventListener !== "function") return;
    const opt = this._abort ? { signal: this._abort.signal } : undefined;

    // Make canvas keyboard-focusable for accessible pan/zoom shortcuts.
    if (this._canvasEl) {
      this._canvasEl.setAttribute("tabindex", "0");
      this._canvasEl.setAttribute("role", "region");
      this._canvasEl.setAttribute(
        "aria-label",
        "Interactive agent workspace. Drag background to pan, scroll to zoom, use arrow keys to pan, + or - to zoom, 0 to reset zoom, F to fit view."
      );
    }

    const isInteractiveChild = (el) => {
      if (!el || typeof el.closest !== "function") return false;
      return Boolean(el.closest(".node, .edge-hit"));
    };

    const endPan = (ev, cancelled = false) => {
      if (ev?.pointerId !== undefined) {
        this._activePointers.delete(ev.pointerId);
      }
      if (this._pinchState && this._activePointers.size < 2) {
        this._pinchState = null;
        this._setInteracting(false);
        this._onCameraChangeEnd?.(this.getCamera());
      }
      if (!this._panState) return;
      if (ev?.pointerId !== undefined && ev.pointerId !== this._panState.pointerId) return;
      const { moved } = this._panState;
      this._panState = null;
      this._setInteracting(false);
      if (moved) {
        this._suppressBackgroundClick = true;
        this._onCameraChangeEnd?.(this.getCamera());
      } else if (!cancelled && this._activePointers.size === 0) {
        this._onBackgroundClick?.();
      }
    };

    target.addEventListener(
      "pointerdown",
      (ev) => {
        if (ev.button !== undefined && ev.button !== 0 && ev.button !== 1) return;
        if (this._dragState) return;
        if (
          this._doc?.body?.classList?.contains("dock-dragging") ||
          this._doc?.body?.classList?.contains("dock-resizing")
        ) {
          return;
        }
        if (isInteractiveChild(ev.target)) return;
        this._suppressBackgroundClick = false;

        const pid = ev.pointerId ?? 0;
        this._activePointers.set(pid, { clientX: ev.clientX, clientY: ev.clientY });

        // Two-pointer touch pinch zoom anchored at midpoint.
        if (this._activePointers.size === 2) {
          this._panState = null;
          const pts = Array.from(this._activePointers.values());
          const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY) || 1;
          this._pinchState = {
            startDist: dist,
            startZoom: this._camera.zoom,
          };
          this._setInteracting(true, "pan");
          return;
        }

        this._panState = {
          pointerId: pid,
          startClientX: ev.clientX,
          startClientY: ev.clientY,
          startCamX: this._camera.x,
          startCamY: this._camera.y,
          moved: false,
        };
        if (typeof target.setPointerCapture === "function") {
          try {
            target.setPointerCapture(pid);
          } catch {
            // Ignore pointer capture failures in headless/mock environments.
          }
        }
      },
      opt
    );

    target.addEventListener(
      "pointermove",
      (ev) => {
        const pid = ev.pointerId ?? 0;
        if (this._activePointers.has(pid)) {
          this._activePointers.set(pid, { clientX: ev.clientX, clientY: ev.clientY });
        }

        if (this._pinchState && this._activePointers.size >= 2) {
          const pts = Array.from(this._activePointers.values());
          const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY);
          const midX = (pts[0].clientX + pts[1].clientX) / 2;
          const midY = (pts[0].clientY + pts[1].clientY) / 2;
          const nextZoom = clampZoom(
            this._pinchState.startZoom * (dist / this._pinchState.startDist),
            this._camera.zoom
          );
          this.zoomAtClientPoint(nextZoom, midX, midY);
          return;
        }

        if (!this._panState || pid !== this._panState.pointerId) return;
        const dx = ev.clientX - this._panState.startClientX;
        const dy = ev.clientY - this._panState.startClientY;
        if (!this._panState.moved && Math.hypot(dx, dy) < 4) return;
        if (!this._panState.moved) {
          this._panState.moved = true;
          this._setInteracting(true, "pan");
        }
        this._camera = normalizeCamera({
          x: this._panState.startCamX - dx / this._camera.zoom,
          y: this._panState.startCamY - dy / this._camera.zoom,
          zoom: this._camera.zoom,
        });
        this._applyCamera(true);
      },
      opt
    );

    target.addEventListener("pointerup", (ev) => endPan(ev, false), opt);
    target.addEventListener("pointercancel", (ev) => endPan(ev, true), opt);
    target.addEventListener("lostpointercapture", (ev) => endPan(ev, true), opt);
    target.addEventListener(
      "pointerleave",
      () => {
        if (this._hoveredAgentId) {
          this._hoveredAgentId = null;
          this._applyHighlightState();
        }
      },
      opt
    );

    // Pointer-anchored wheel zoom. Never intercept Ctrl/Meta+wheel so native browser zoom works.
    target.addEventListener(
      "wheel",
      (ev) => {
        if (ev.ctrlKey || ev.metaKey) return;
        if (typeof ev.preventDefault === "function") ev.preventDefault();
        const delta = Number.isFinite(ev.deltaY) ? ev.deltaY : 0;
        if (delta === 0) return;
        const factor = Math.exp(-delta * 0.0014);
        const nextZoom = clampZoom(this._camera.zoom * factor, this._camera.zoom);
        if (Math.abs(nextZoom - this._camera.zoom) < 0.005) return;
        this.zoomAtClientPoint(nextZoom, ev.clientX, ev.clientY);
        this._onCameraChangeEnd?.(this.getCamera());
      },
      this._abort ? { passive: false, signal: this._abort.signal } : { passive: false }
    );

    // Accessible keyboard camera controls (preserve browser Ctrl/Meta/Alt shortcuts).
    target.addEventListener(
      "keydown",
      (ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (ev.target !== target && ev.target !== this._svg) return;
        const step = (ev.shiftKey ? 160 : 80) / this._camera.zoom;
        let handled = true;
        switch (ev.key) {
          case "ArrowLeft":
            this.panByWorldDelta(-step, 0);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "ArrowRight":
            this.panByWorldDelta(step, 0);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "ArrowUp":
            this.panByWorldDelta(0, -step);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "ArrowDown":
            this.panByWorldDelta(0, step);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "+":
          case "=":
            this.setZoom(this._camera.zoom + 0.15);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "-":
          case "_":
            this.setZoom(this._camera.zoom - 0.15);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "0":
            this.resetZoom();
            break;
          case "f":
          case "F":
            this.fitToView();
            break;
          default:
            handled = false;
        }
        if (handled && typeof ev.preventDefault === "function") {
          ev.preventDefault();
        }
      },
      opt
    );
  }

  _updateDraggedNodePosition(nodeEl, agent, clientX, clientY, shiftKey) {
    if (!this._dragState || this._dragState.agentId !== agent.id) return;
    const pt = this.clientToWorld(clientX, clientY);
    const rawX = pt.x - this._dragState.grabOffsetX;
    const rawY = pt.y - this._dragState.grabOffsetY;

    this._clearGuides();
    const vb = this._webCanvas
      ? computeCameraViewBox(this._camera, this._viewport.width, this._viewport.height)
      : { x: 0, y: 0, width: VIEWBOX.width, height: VIEWBOX.height };
    const snapThreshold = this._webCanvas ? 9 / Math.max(0.5, this._camera.zoom) : 9;

    const snap = (axis, value) => {
      if (!shiftKey) return value;
      let distance = snapThreshold;
      let aligned = value;
      for (const [id, pos] of Object.entries(this._nodePositions)) {
        if (id === agent.id || !pos) continue;
        const delta = Math.abs(pos[axis] - value);
        if (delta < distance) {
          if (!this._webCanvas && (pos[axis] < 16 || pos[axis] > (axis === "x" ? VIEWBOX.width - agent.w - 16 : VIEWBOX.height - agent.h - 16))) {
            continue;
          }
          aligned = pos[axis];
          distance = delta;
        }
      }
      if (distance < snapThreshold) {
        const line = createSvgEl(this._doc, "line", {
          class: "alignment-guide",
          x1: axis === "x" ? aligned : vb.x - 1000,
          x2: axis === "x" ? aligned : vb.x + vb.width + 1000,
          y1: axis === "y" ? aligned : vb.y - 1000,
          y2: axis === "y" ? aligned : vb.y + vb.height + 1000,
        });
        this._guides.push(line);
        this._nodesLayer.appendChild(line);
      }
      return aligned;
    };

    let nextX;
    let nextY;
    if (this._webCanvas) {
      nextX = clampWorldCoord(snap("x", Math.round(rawX)));
      nextY = clampWorldCoord(snap("y", Math.round(rawY)));
    } else {
      nextX = snap(
        "x",
        Math.round(Math.max(16, Math.min(VIEWBOX.width - agent.w - 16, rawX)))
      );
      nextY = snap(
        "y",
        Math.round(Math.max(16, Math.min(VIEWBOX.height - agent.h - 16, rawY)))
      );
    }

    this._nodePositions[agent.id] = { x: nextX, y: nextY };
    nodeEl.setAttribute("transform", `translate(${nextX} ${nextY})`);
    this._onNodeMove(agent.id, { x: nextX, y: nextY });
  }

  _scheduleEdgeAutoPan(nodeEl, agent) {
    if (!this._webCanvas || !this._dragState?.moved || typeof requestAnimationFrame !== "function") {
      return;
    }
    const rect = this._getSvgRect();
    if (!rect) return;

    const computeEdgeVelocity = () => {
      if (!this._dragState?.moved) return { vx: 0, vy: 0 };
      const { lastClientX: cx, lastClientY: cy } = this._dragState;
      let vx = 0;
      let vy = 0;
      if (cx < rect.left + EDGE_PAN_MARGIN_PX) {
        vx = -Math.min(1, (rect.left + EDGE_PAN_MARGIN_PX - cx) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      } else if (cx > rect.right - EDGE_PAN_MARGIN_PX) {
        vx = Math.min(1, (cx - (rect.right - EDGE_PAN_MARGIN_PX)) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      }
      if (cy < rect.top + EDGE_PAN_MARGIN_PX) {
        vy = -Math.min(1, (rect.top + EDGE_PAN_MARGIN_PX - cy) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      } else if (cy > rect.bottom - EDGE_PAN_MARGIN_PX) {
        vy = Math.min(1, (cy - (rect.bottom - EDGE_PAN_MARGIN_PX)) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      }
      return { vx, vy };
    };

    const { vx, vy } = computeEdgeVelocity();
    if (vx === 0 && vy === 0) {
      this._stopAutoPan();
      return;
    }
    if (this._autoPanRaf !== null) return;

    const tick = () => {
      this._autoPanRaf = null;
      if (!this._dragState || !this._dragState.moved) return;
      const vel = computeEdgeVelocity();
      if (vel.vx === 0 && vel.vy === 0) return;
      this.panByWorldDelta(vel.vx / this._camera.zoom, vel.vy / this._camera.zoom);
      this._updateDraggedNodePosition(
        nodeEl,
        agent,
        this._dragState.lastClientX,
        this._dragState.lastClientY,
        this._dragState.shiftKey
      );
      this._autoPanRaf = requestAnimationFrame(tick);
    };
    this._autoPanRaf = requestAnimationFrame(tick);
  }

  _attachNodeDrag(nodeEl, agent) {
    if (typeof nodeEl.addEventListener !== "function") return;

    nodeEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (this._dragState) return;
      if (
        this._doc?.body?.classList?.contains("dock-dragging") ||
        this._doc?.body?.classList?.contains("dock-resizing")
      ) {
        return;
      }
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      this._movedNode = null;
      const startWorld = this.clientToWorld(ev.clientX, ev.clientY);
      const current = this._nodePositions[agent.id] || {
        x: agent.x,
        y: agent.y,
      };
      this._dragState = {
        agentId: agent.id,
        pointerId: ev.pointerId,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        lastClientX: ev.clientX,
        lastClientY: ev.clientY,
        shiftKey: Boolean(ev.shiftKey),
        grabOffsetX: startWorld.x - current.x,
        grabOffsetY: startWorld.y - current.y,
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

    nodeEl.addEventListener("pointermove", (ev) => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      if (ev.pointerId !== this._dragState.pointerId) return;
      this._dragState.lastClientX = ev.clientX;
      this._dragState.lastClientY = ev.clientY;
      this._dragState.shiftKey = Boolean(ev.shiftKey);

      const screenDist = Math.hypot(
        ev.clientX - this._dragState.startClientX,
        ev.clientY - this._dragState.startClientY
      );
      if (!this._dragState.moved && screenDist < 6) return;
      if (!this._dragState.moved) {
        this._dragState.moved = true;
        this._setInteracting(true, "drag");
      }

      this._updateDraggedNodePosition(nodeEl, agent, ev.clientX, ev.clientY, Boolean(ev.shiftKey));
      this._scheduleEdgeAutoPan(nodeEl, agent);
    });

    const endDrag = (ev) => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      if (ev.pointerId !== this._dragState.pointerId) return;
      this._stopAutoPan();
      this._clearGuides();
      this._setInteracting(false);
      const { moved, originX, originY } = this._dragState;
      this._dragState = null;
      if (moved) {
        const interrupted = ev.type === "pointercancel" || ev.type === "lostpointercapture";
        if (
          this._webCanvas &&
          (interrupted ||
            !positionFree(agent, this._nodePositions[agent.id], this._nodePositions, this._agents))
        ) {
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
    this._stopAutoPan();
    this._clearGuides();
    this._setInteracting(false);
    this._dragState = null;
    this._movedNode = null;
    this._agents = agents;
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
    if (this._hoveredAgentId && !this._agentById[this._hoveredAgentId]) {
      this._hoveredAgentId = null;
    }
    if (this._focusedAgentId && !this._agentById[this._focusedAgentId]) {
      this._focusedAgentId = null;
    }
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

    const computedGeometries = computeAllConnectionGeometries(
      connections,
      this._nodePositions,
      this._agents
    );

    for (const conn of connections) {
      const geom = computedGeometries.get(conn.id);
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
    }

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

    this._lastRenderState = {
      connections,
      selection,
      activeConnectionIds,
      recentConnectionIds,
      filterMode,
      pendingPairIds,
    };
    this._applyHighlightState();
  }
}
