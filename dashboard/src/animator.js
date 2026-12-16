/**
 * Concurrent SVG message animator.
 *
 * Renders an independent token (dot + trailing line + tangent-oriented arrowhead)
 * for every active in-transit message, with separated opposing lanes on bidirectional
 * connections, high-volume batch counters, pause/resume preservation, immediate
 * cancellation on policy revocation or reset, and prefers-reduced-motion fallback.
 */

import {
  computeAnimationDurationMs,
  getPolylineMidpoint,
  measurePolyline,
  offsetPolyline,
  polylineToSvgPath,
  reversePolyline,
  samplePolyline,
  slicePolylineTail,
} from "./geometry.js";

import { createSvgEl } from "./dom-utils.js";

const BIDIRECTIONAL_LANE_OFFSET_PX = 5.5;
const SAME_LANE_SPREAD_PX = 3.2;
const TAIL_LENGTH_PX = 34;
const HEAD_LEAD_PX = 5.5;
const MAX_TOKENS_PER_LANE = 4;
const MAX_TOTAL_TOKENS = 20;

export class MessageAnimator {
  /**
   * @param {{
   *   layerEl: SVGElement,
   *   documentObj?: Document,
   *   getRouteGeometry: (connectionId: string) => { points: Array<{x:number,y:number}>, bidirectional: boolean, agentA: string, agentB: string } | null,
   *   onMessageComplete: (messageId: string) => void,
   *   requestFrame?: (cb: (ts: number) => void) => number,
   *   cancelFrame?: (id: number) => void,
   *   reducedMotion?: () => boolean,
   * }} options
   */
  constructor(options) {
    this._layerEl = options.layerEl;
    this._doc = options.documentObj || options.layerEl.ownerDocument || document;
    this._getRouteGeometry = options.getRouteGeometry;
    this._onMessageComplete = options.onMessageComplete;
    this._requestFrame =
      options.requestFrame || ((cb) => requestAnimationFrame(cb));
    this._cancelFrame =
      options.cancelFrame || ((id) => cancelAnimationFrame(id));
    this._reducedMotion = options.reducedMotion || (() => false);

    this._tokens = new Map(); // msgId -> token state
    this._badges = new Map(); // connectionId -> SVGElement
    this._paused = false;
    this._speed = 1;
    this._rafId = null;
    this._lastTs = null;
    this._disposed = false;
  }

  get activeCount() {
    return this._tokens.size;
  }

  get paused() {
    return this._paused;
  }

  getSpeed() {
    return this._speed;
  }

  /**
   * Updates playback speed multiplier without resetting any in-transit token progress.
   */
  setSpeed(speed) {
    if (typeof speed === "number" && Number.isFinite(speed) && speed > 0) {
      this._speed = speed;
    }
  }

  /**
   * Synchronizes the animator with the current snapshot's `inTransitMessages`.
   * Never resets existing in-transit animations when selection or unrelated state changes.
   */
  syncMessages(messages, isPaused) {
    if (this._disposed) return;

    this._paused = Boolean(isPaused);
    const incomingIds = new Set(messages.map((m) => m.id));

    // Remove cancelled or already-completed tokens immediately.
    for (const [id, entry] of Array.from(this._tokens.entries())) {
      if (!incomingIds.has(id)) {
        this._removeTokenDom(entry);
        this._tokens.delete(id);
      }
    }

    // Count existing tokens per directed lane so we can assign stable sub-lane slots and batch overflow.
    const laneCounts = new Map();
    for (const entry of this._tokens.values()) {
      const lk = `${entry.connectionId}:${entry.from}->${entry.to}`;
      laneCounts.set(lk, (laneCounts.get(lk) || 0) + 1);
    }

    let visibleCount = Array.from(this._tokens.values()).filter(
      (t) => !t.batched
    ).length;

    for (const msg of messages) {
      if (this._tokens.has(msg.id)) continue;

      const laneKey = `${msg.connectionId}:${msg.from}->${msg.to}`;
      const slotIndex = laneCounts.get(laneKey) || 0;
      laneCounts.set(laneKey, slotIndex + 1);

      const batched =
        this._reducedMotion() ||
        slotIndex >= MAX_TOKENS_PER_LANE ||
        visibleCount >= MAX_TOTAL_TOKENS;

      const geom = this._getRouteGeometry(msg.connectionId);
      let computedDuration = msg.durationMs || 2600;
      if (this._reducedMotion()) {
        computedDuration = Math.min(computedDuration, 360);
      } else if (!msg.customDuration && geom && geom.points && geom.points.length >= 2) {
        const { total } = measurePolyline(geom.points);
        computedDuration = computeAnimationDurationMs(total);
      }

      const entry = {
        id: msg.id,
        connectionId: msg.connectionId,
        from: msg.from,
        to: msg.to,
        kind: msg.kind || "standard",
        findingId: msg.findingId,
        reuse: msg.reuse,
        durationMs: Math.max(120, computedDuration),
        elapsedMs: 0,
        slotIndex,
        batched,
        groupEl: null,
        tailEl: null,
        dotEl: null,
        headEl: null,
      };

      if (!batched) {
        visibleCount += 1;
        this._createTokenDom(entry);
      }

      this._tokens.set(msg.id, entry);
      this._updateTokenGeometry(entry);
    }

    this._renderBadges();

    if (this._hasRunnableTokens()) {
      this._ensureLoop();
    } else {
      this._stopLoop();
    }
  }

  _isTokenRunnable(entry) {
    if (!this._paused) return true;
    return entry.kind === "continuity" || entry.kind === "lifecycle";
  }

  _hasRunnableTokens() {
    for (const entry of this._tokens.values()) {
      if (this._isTokenRunnable(entry)) return true;
    }
    return false;
  }

  /**
   * Re-projects all active tokens after nodes are dragged or paths recalculated.
   */
  refreshGeometry() {
    for (const entry of this._tokens.values()) {
      this._updateTokenGeometry(entry);
    }
    this._renderBadges();
  }

  /**
   * Cancels all active tokens and stops the animation loop cleanly.
   */
  clear() {
    this._stopLoop();
    for (const entry of this._tokens.values()) {
      this._removeTokenDom(entry);
    }
    this._tokens.clear();
    for (const badge of this._badges.values()) {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }
    this._badges.clear();
  }

  dispose() {
    this._disposed = true;
    this.clear();
  }

  /**
   * Advances simulation animation by `dtMs` synchronously (used by rAF and deterministic tests).
   * Scales elapsed progression by the active playback speed while preserving token progress.
   */
  tick(dtMs) {
    if (this._disposed || this._tokens.size === 0) return;

    const baseStepMs = Math.max(0, Math.min(dtMs, 64));
    const scaledStepMs = baseStepMs * this._speed;
    const completedIds = [];

    for (const entry of this._tokens.values()) {
      if (!this._isTokenRunnable(entry)) continue;
      entry.elapsedMs += scaledStepMs;
      if (entry.elapsedMs >= entry.durationMs) {
        completedIds.push(entry.id);
      } else {
        this._updateTokenGeometry(entry);
      }
    }

    for (const id of completedIds) {
      const entry = this._tokens.get(id);
      if (entry) {
        this._removeTokenDom(entry);
        this._tokens.delete(id);
      }
      this._onMessageComplete(id);
    }

    if (completedIds.length > 0) {
      this._renderBadges();
    }

    if (!this._hasRunnableTokens()) {
      this._stopLoop();
    }
  }

  _ensureLoop() {
    if (this._rafId !== null || this._disposed) return;
    this._lastTs = null;
    const step = (ts) => {
      if (this._disposed || !this._hasRunnableTokens()) {
        this._rafId = null;
        this._lastTs = null;
        return;
      }
      const dt = this._lastTs === null ? 16 : Math.max(0, ts - this._lastTs);
      this._lastTs = ts;
      this.tick(dt);
      if (!this._disposed && this._hasRunnableTokens()) {
        this._rafId = this._requestFrame(step);
      } else {
        this._rafId = null;
        this._lastTs = null;
      }
    };
    this._rafId = this._requestFrame(step);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      this._cancelFrame(this._rafId);
      this._rafId = null;
    }
    this._lastTs = null;
  }

  _createTokenDom(entry) {
    const toneClass = entry.findingId
      ? " is-finding"
      : entry.kind === "continuity" || entry.kind === "lifecycle"
        ? " is-continuity"
        : entry.reuse
          ? " is-reuse"
          : "";
    const g = createSvgEl(this._doc, "g", {
      class: `msg-token${toneClass}`,
      "data-msg-id": entry.id,
      "data-connection-id": entry.connectionId,
      "data-from": entry.from,
      "data-to": entry.to,
      "pointer-events": "none",
    });

    const tail = createSvgEl(this._doc, "path", {
      class: "msg-tail",
      d: "",
    });
    const dot = createSvgEl(this._doc, "circle", {
      class: "msg-dot",
      r: "3.8",
      cx: "0",
      cy: "0",
    });
    const head = createSvgEl(this._doc, "path", {
      class: "msg-head",
      d: "M-3.5 -3.4 L4.5 0 L-3.5 3.4",
    });

    g.append(tail, dot, head);
    this._layerEl.appendChild(g);

    entry.groupEl = g;
    entry.tailEl = tail;
    entry.dotEl = dot;
    entry.headEl = head;
  }

  _removeTokenDom(entry) {
    if (entry.groupEl && entry.groupEl.parentNode) {
      entry.groupEl.parentNode.removeChild(entry.groupEl);
    }
    entry.groupEl = null;
    entry.tailEl = null;
    entry.dotEl = null;
    entry.headEl = null;
  }

  /**
   * Computes shifted directed polyline for a token and updates dot, trailing tail, and arrowhead.
   */
  _updateTokenGeometry(entry) {
    if (entry.batched || !entry.groupEl) return;
    const geom = this._getRouteGeometry(entry.connectionId);
    if (!geom || !geom.points || geom.points.length < 2) return;

    const isForward = entry.from === geom.agentA;
    const directedPoints = isForward
      ? geom.points
      : reversePolyline(geom.points);

    // Separate opposing directions on bidirectional connections using right-hand lane offset.
    // Also add subtle micro-offset when multiple tokens share the exact same direction.
    const baseLane = geom.bidirectional ? BIDIRECTIONAL_LANE_OFFSET_PX : 0;
    const slotMicro =
      entry.slotIndex === 0
        ? 0
        : (entry.slotIndex % 2 === 1 ? 1 : -1) *
          Math.ceil(entry.slotIndex / 2) *
          SAME_LANE_SPREAD_PX;
    const laneOffset = baseLane + slotMicro;

    const shifted = offsetPolyline(directedPoints, laneOffset);
    const { total } = measurePolyline(shifted);
    const progress = Math.max(0, Math.min(1, entry.elapsedMs / entry.durationMs));
    const currentDist = total * progress;

    const sample = samplePolyline(shifted, currentDist);
    const tailPoints = slicePolylineTail(shifted, currentDist, TAIL_LENGTH_PX);

    entry.tailEl.setAttribute("d", polylineToSvgPath(tailPoints));
    entry.dotEl.setAttribute("cx", sample.x.toFixed(2));
    entry.dotEl.setAttribute("cy", sample.y.toFixed(2));

    const headDist = Math.min(total, currentDist + HEAD_LEAD_PX);
    const headSample = samplePolyline(shifted, headDist);
    entry.headEl.setAttribute(
      "transform",
      `translate(${headSample.x.toFixed(2)} ${headSample.y.toFixed(2)}) rotate(${headSample.angleDeg.toFixed(1)})`
    );

    // Store computed snapshot on the token for deterministic testing/inspection.
    entry.lastPose = {
      x: sample.x,
      y: sample.y,
      angleDeg: sample.angleDeg,
      laneOffset,
      progress,
      tailPointsCount: tailPoints.length,
    };
  }

  /**
   * Renders compact midpoint badges for reduced-motion mode or high-volume overflow batching.
   */
  _renderBadges() {
    // Clear existing badges first (usually 0–5 elements).
    for (const badge of this._badges.values()) {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }
    this._badges.clear();

    const perConnection = new Map();
    const reduced = this._reducedMotion();

    for (const entry of this._tokens.values()) {
      if (!reduced && !entry.batched) continue;
      if (!perConnection.has(entry.connectionId)) {
        perConnection.set(entry.connectionId, {
          forward: 0,
          reverse: 0,
          totalBatched: 0,
        });
      }
      const bucket = perConnection.get(entry.connectionId);
      const geom = this._getRouteGeometry(entry.connectionId);
      const isForward = !geom || entry.from === geom.agentA;
      if (isForward) bucket.forward += 1;
      else bucket.reverse += 1;
      bucket.totalBatched += 1;
    }

    for (const [connId, info] of perConnection.entries()) {
      const geom = this._getRouteGeometry(connId);
      if (!geom || !geom.points) continue;
      const mid = getPolylineMidpoint(geom.points);

      let label = "";
      if (reduced) {
        if (info.forward > 0 && info.reverse > 0) {
          label = `↔ ${info.forward + info.reverse}`;
        } else if (info.forward > 0) {
          label = `→ ${info.forward}`;
        } else {
          label = `← ${info.reverse}`;
        }
      } else {
        label = `+${info.totalBatched}`;
      }

      const g = createSvgEl(this._doc, "g", {
        class: "msg-batch-badge",
        "data-connection-id": connId,
        transform: `translate(${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`,
        "pointer-events": "none",
      });
      const width = Math.max(30, label.length * 7 + 12);
      g.append(
        createSvgEl(this._doc, "rect", {
          x: (-width / 2).toFixed(1),
          y: "-10",
          width: width.toFixed(1),
          height: "20",
          rx: "5",
        }),
        createSvgEl(
          this._doc,
          "text",
          {
            x: "0",
            y: "4",
            "text-anchor": "middle",
          },
          label
        )
      );
      this._layerEl.appendChild(g);
      this._badges.set(connId, g);
    }
  }

  /**
   * Returns a read-only diagnostic snapshot of active animated tokens (for tests).
   */
  getActiveTokens() {
    return Array.from(this._tokens.values()).map((t) => ({
      id: t.id,
      connectionId: t.connectionId,
      from: t.from,
      to: t.to,
      elapsedMs: t.elapsedMs,
      durationMs: t.durationMs,
      batched: t.batched,
      pose: t.lastPose || null,
    }));
  }
}
