/**
 * Single source of truth for directed communication permissions,
 * orchestrator-required links, staged edits (Apply / Cancel), and policy revisions.
 */

import {
  INITIAL_AGENTS,
  INITIAL_DIRECTED_ROUTES,
  PAIR_DEFINITIONS,
  getPairById,
  getPairDefinition,
  routeKey,
} from "./model.js";

const REQUIRED_ROUTES = new Set(
  PAIR_DEFINITIONS.filter((p) => p.required).flatMap((p) => [
    routeKey(p.agentA, p.agentB),
    routeKey(p.agentB, p.agentA),
  ])
);

const VALID_AGENT_IDS = new Set(INITIAL_AGENTS.map((a) => a.id));

export class PolicyStore {
  /**
   * @param {{ initialRoutes?: readonly string[], agentIds?: readonly string[], simulated?: boolean, clock?: () => string }} [options]
   */
  constructor(options = {}) {
    this._simulated = options.simulated !== false;
    this._clock =
      typeof options.clock === "function"
        ? options.clock
        : () => new Date().toISOString();
    this._agentIds = new Set(
      Array.isArray(options.agentIds) && options.agentIds.length > 0
        ? options.agentIds
        : Array.from(VALID_AGENT_IDS)
    );
    this._allowed = new Set();
    this._staged = new Map();
    this._revision = 1;
    this._revisions = [];
    this._listeners = new Set();

    const seed = Array.isArray(options.initialRoutes)
      ? options.initialRoutes
      : INITIAL_DIRECTED_ROUTES;
    this._loadRoutes(seed);
  }

  _buildPairs() {
    const ids = Array.from(this._agentIds);
    const pairs = [];
    const seen = new Set();

    for (const pair of PAIR_DEFINITIONS) {
      if (this._agentIds.has(pair.agentA) && this._agentIds.has(pair.agentB)) {
        pairs.push(pair);
        seen.add([pair.agentA, pair.agentB].sort().join("|"));
      }
    }

    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i];
        const b = ids[j];
        const sig = [a, b].sort().join("|");
        if (seen.has(sig)) continue;
        seen.add(sig);
        const isOrch = a === "orchestrator" || b === "orchestrator";
        const agentA = a === "orchestrator" ? a : b === "orchestrator" ? b : a;
        const agentB = agentA === a ? b : a;
        pairs.push(
          Object.freeze({
            id: `pair_${agentA}_${agentB}`,
            agentA,
            agentB,
            peer: !isOrch,
            required: isOrch,
            label: "",
          })
        );
      }
    }
    return pairs;
  }

  _findPair(agentId1, agentId2) {
    if (!this._agentIds.has(agentId1) || !this._agentIds.has(agentId2) || agentId1 === agentId2) {
      return null;
    }
    const canonical = getPairDefinition(agentId1, agentId2);
    if (canonical) return canonical;
    return (
      this._buildPairs().find(
        (p) =>
          (p.agentA === agentId1 && p.agentB === agentId2) ||
          (p.agentA === agentId2 && p.agentB === agentId1)
      ) || null
    );
  }

  _findPairById(connectionId) {
    const canonical = getPairById(connectionId);
    if (canonical && this._agentIds.has(canonical.agentA) && this._agentIds.has(canonical.agentB)) {
      return canonical;
    }
    return this._buildPairs().find((p) => p.id === connectionId) || null;
  }

  syncAgents(agentIds, routes = null) {
    this._agentIds = new Set(agentIds);
    this._staged.clear();
    const source = Array.isArray(routes) ? routes : Array.from(this._allowed);
    this._loadRoutes(source);
    this._emit(null);
  }

  _loadRoutes(routes) {
    this._allowed.clear();
    for (const r of routes) {
      if (typeof r !== "string") continue;
      const parts = r.split("->");
      if (parts.length !== 2) continue;
      const [from, to] = parts;
      if (!this._agentIds.has(from) || !this._agentIds.has(to) || from === to) {
        continue;
      }
      this._allowed.add(routeKey(from, to));
    }
    // Always enforce mandatory orchestrator bidirectional routes for active workers.
    if (this._agentIds.has("orchestrator")) {
      for (const id of this._agentIds) {
        if (id !== "orchestrator") {
          this._allowed.add(routeKey("orchestrator", id));
          this._allowed.add(routeKey(id, "orchestrator"));
        }
      }
    }
  }

  get revision() {
    return this._revision;
  }

  get simulated() {
    return this._simulated;
  }

  getRevisions() {
    return this._revisions.slice();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _emit(revisionRecord) {
    for (const listener of this._listeners) {
      try {
        listener(revisionRecord);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  isRequiredRoute(from, to) {
    if (from === to) return false;
    if (!this._agentIds.has(from) || !this._agentIds.has(to)) return false;
    return from === "orchestrator" || to === "orchestrator" || REQUIRED_ROUTES.has(routeKey(from, to));
  }

  isRequiredPair(agentA, agentB) {
    const pair = this._findPair(agentA, agentB);
    return pair ? pair.required : false;
  }

  canSend(from, to) {
    if (from === to) return false;
    return this._allowed.has(routeKey(from, to));
  }

  /**
   * Returns effective staged value (or committed value if unstaged).
   */
  getStagedCanSend(from, to) {
    if (from === to) return false;
    const key = routeKey(from, to);
    if (this._staged.has(key)) {
      return this._staged.get(key);
    }
    return this._allowed.has(key);
  }

  hasPendingChanges() {
    for (const [key, desired] of this._staged.entries()) {
      if (this._allowed.has(key) !== desired) return true;
    }
    return false;
  }

  hasPendingChangesForPair(agentA, agentB) {
    const k1 = routeKey(agentA, agentB);
    const k2 = routeKey(agentB, agentA);
    return (
      (this._staged.has(k1) && this._staged.get(k1) !== this._allowed.has(k1)) ||
      (this._staged.has(k2) && this._staged.get(k2) !== this._allowed.has(k2))
    );
  }

  isRouteStaged(from, to) {
    const key = routeKey(from, to);
    return this._staged.has(key) && this._staged.get(key) !== this._allowed.has(key);
  }

  getPendingChanges() {
    const list = [];
    for (const [key, nextAllowed] of this._staged.entries()) {
      const previousAllowed = this._allowed.has(key);
      if (previousAllowed === nextAllowed) continue;
      const [from, to] = key.split("->");
      list.push({ from, to, previousAllowed, nextAllowed });
    }
    return list;
  }

  /**
   * Stages a directed permission change without committing it yet.
   * Rejects self-routes and disabling required orchestrator routes.
   */
  stageRoute(from, to, allowed) {
    if (from === to || !this._agentIds.has(from) || !this._agentIds.has(to)) {
      return { ok: false, reason: "Invalid agent route." };
    }
    const desired = Boolean(allowed);
    if (!desired && this.isRequiredRoute(from, to)) {
      return {
        ok: false,
        reason: "Orchestrator bidirectional control channels are required in this topology.",
      };
    }
    const key = routeKey(from, to);
    const current = this._allowed.has(key);
    if (desired === current) {
      this._staged.delete(key);
    } else {
      this._staged.set(key, desired);
    }
    this._emit(null);
    return { ok: true };
  }

  /**
   * Stages both directions for a pair at once.
   */
  stagePair(agentA, agentB, aToB, bToA) {
    const r1 = this.stageRoute(agentA, agentB, aToB);
    if (!r1.ok) return r1;
    const r2 = this.stageRoute(agentB, agentA, bToA);
    if (!r2.ok) return r2;
    return { ok: true };
  }

  cancelPending() {
    if (this._staged.size === 0) return false;
    this._staged.clear();
    this._emit(null);
    return true;
  }

  /**
   * Commits all staged changes atomically as a new policy revision.
   */
  applyPending(agentNamesById = {}) {
    const changes = this.getPendingChanges();
    if (changes.length === 0) return null;

    for (const ch of changes) {
      const key = routeKey(ch.from, ch.to);
      if (ch.nextAllowed) {
        this._allowed.add(key);
      } else if (!this.isRequiredRoute(ch.from, ch.to)) {
        this._allowed.delete(key);
      }
    }
    this._staged.clear();
    this._revision += 1;

    const describe = (ch) => {
      const fromLabel = agentNamesById[ch.from] || ch.from;
      const toLabel = agentNamesById[ch.to] || ch.to;
      return `${fromLabel} → ${toLabel} ${ch.nextAllowed ? "allowed" : "denied"}`;
    };
    const summary =
      changes.length === 1
        ? `Policy v${this._revision}: ${describe(changes[0])}.`
        : `Policy v${this._revision}: ${changes.length} directed routes updated (${changes.map(describe).join("; ")}).`;

    const record = Object.freeze({
      revision: this._revision,
      timestamp: this._clock(),
      simulated: this._simulated,
      summary,
      changes: Object.freeze(changes.map((c) => Object.freeze({ ...c }))),
    });
    this._revisions.push(record);
    this._emit(record);
    return record;
  }

  /**
   * Restores the initial 16 directed permissions explicitly (separate from Run Reset).
   */
  resetToDefaults() {
    this._staged.clear();
    const prevRoutes = new Set(this._allowed);
    this._loadRoutes(INITIAL_DIRECTED_ROUTES);

    const changes = [];
    for (const pair of this._buildPairs()) {
      for (const [from, to] of [
        [pair.agentA, pair.agentB],
        [pair.agentB, pair.agentA],
      ]) {
        const key = routeKey(from, to);
        const before = prevRoutes.has(key);
        const after = this._allowed.has(key);
        if (before !== after) {
          changes.push(
            Object.freeze({
              from,
              to,
              previousAllowed: before,
              nextAllowed: after,
            })
          );
        }
      }
    }
    if (changes.length === 0) {
      this._emit(null);
      return null;
    }

    this._revision += 1;
    const record = Object.freeze({
      revision: this._revision,
      timestamp: this._clock(),
      simulated: this._simulated,
      summary: `Policy v${this._revision}: permissions restored to default topology (16 directed routes).`,
      changes: Object.freeze(changes),
    });
    this._revisions.push(record);
    this._emit(record);
    return record;
  }

  exportRoutes() {
    return Array.from(this._allowed).sort();
  }

  getDirectedPermissionCount() {
    return this._allowed.size;
  }

  /**
   * Returns all visible connections (pairs where at least one direction is allowed).
   */
  getVisibleConnections() {
    const connections = [];
    for (const pair of this._buildPairs()) {
      const conn = this.getConnectionForPair(pair.agentA, pair.agentB);
      if (conn && (conn.aToB || conn.bToA)) {
        connections.push(conn);
      }
    }
    return connections;
  }

  /**
   * Returns connection descriptor for a pair, even if currently disconnected (aToB=false, bToA=false).
   */
  getConnectionForPair(agentId1, agentId2) {
    const pair = this._findPair(agentId1, agentId2);
    if (!pair) return null;
    const aToB = this.canSend(pair.agentA, pair.agentB);
    const bToA = this.canSend(pair.agentB, pair.agentA);
    return Object.freeze({
      id: pair.id,
      agentA: pair.agentA,
      agentB: pair.agentB,
      aToB,
      bToA,
      bidirectional: aToB && bToA,
      exists: aToB || bToA,
      peer: pair.peer,
      channelKind: pair.peer ? "peer" : "orchestrator",
      required: pair.required,
      label: pair.label || "",
    });
  }

  getConnectionById(connectionId) {
    const pair = this._findPairById(connectionId);
    if (!pair) return null;
    return this.getConnectionForPair(pair.agentA, pair.agentB);
  }

  /**
   * Returns the connection carrying a directed route if allowed, otherwise null.
   */
  resolveAuthorizedConnection(from, to) {
    if (!this.canSend(from, to)) return null;
    return this.getConnectionForPair(from, to);
  }

  getUnconnectedPairs() {
    const result = [];
    for (const pair of this._buildPairs()) {
      const conn = this.getConnectionForPair(pair.agentA, pair.agentB);
      if (conn && !conn.exists) {
        result.push(conn);
      }
    }
    return result;
  }

  getSendTargets(agentId) {
    return Array.from(this._agentIds).filter(
      (id) => id !== agentId && this.canSend(agentId, id)
    );
  }

  getReceiveSources(agentId) {
    return Array.from(this._agentIds).filter(
      (id) => id !== agentId && this.canSend(id, agentId)
    );
  }
}
