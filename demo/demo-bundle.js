// Generated from dashboard/src/ by dashboard/scripts/build-demo.mjs.
// Do not edit directly; update dashboard/src/ and re-run the generator.
(function () {
  "use strict";

  // --- dom-utils.js ---

/**
 * Shared safe DOM and SVG creation utilities (textContent-only, no innerHTML).
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function createEl(doc, tag, cls, text) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function createSvgEl(doc, tag, attrs = {}, text) {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    el.textContent = String(text);
  }
  return el;
}

function bindActivate(el, handler) {
  el.addEventListener("click", (ev) => {
    ev.stopPropagation();
    handler();
  });
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      handler();
    }
  });
}

  // --- model.js ---

/**
 * Frontend domain definitions, initial topology, and validated local persistence.
 * Keeps UI state decoupled from hardcoded rendering logic and Node-only core internals.
 */

const STORAGE_KEY = "uao.dashboard.demo.v1";

const VIEWBOX = Object.freeze({
  width: 1000,
  height: 550,
});

const EXECUTION_MODES = Object.freeze({
  local_simulation: {
    id: "local_simulation",
    label: "Local simulation",
    tone: "warn",
    simulated: true,
  },
  connected: {
    id: "connected",
    label: "Connected",
    tone: "good",
    simulated: false,
  },
  disconnected: {
    id: "disconnected",
    label: "Disconnected",
    tone: "bad",
    simulated: false,
  },
  read_only: {
    id: "read_only",
    label: "Read-only",
    tone: "muted",
    simulated: false,
  },
});

const AGENT_STATUSES = Object.freeze([
  "Waiting",
  "Ready",
  "Working",
  "Reporting",
  "Pausing",
  "Paused",
  "Stopping",
  "Stopped",
  "Completed",
  "Failed",
  "Blocked",
]);

const PLAYBACK_SPEEDS = Object.freeze([0.5, 1, 2, 4]);
const DEFAULT_PLAYBACK_SPEED = 1;

/**
 * Initial five agents matching the approved UAO network prototype.
 * Capabilities explicitly separate communication routes from task, file, tool, and policy rights.
 */
const INITIAL_AGENTS = Object.freeze([
  Object.freeze({
    id: "orchestrator",
    name: "Orchestrator",
    role: "Main agent · routing & policy",
    coreRole: "orchestrator",
    model: "Mock / coordinator",
    task: "Coordinate the settings panel",
    desc: "Assigns tasks and collects results. Every subagent can send information to and receive instructions from the orchestrator.",
    x: 390,
    y: 32,
    w: 220,
    h: 88,
    icon: "hub",
    capabilities: Object.freeze({
      communication: "Required bidirectional channels with all subagents",
      taskAuthority: "Distributes tasks within authorized policies",
      fileRead: "Scoped read only (not granted by routes)",
      fileWrite: "Denied by default",
      toolExecution: "Policy-gated only",
      policyModification: "Simulated UI editor only (backend-owned in live mode)",
    }),
  }),
  Object.freeze({
    id: "design",
    name: "Designer",
    role: "UI specification",
    coreRole: "worker",
    model: "Mock / design",
    task: "Define layout and components",
    desc: "Sends design specifications to the frontend. Does not accept direct requests from frontend or backend; the reviewer can exchange findings with it.",
    x: 72,
    y: 230,
    w: 208,
    h: 88,
    icon: "design",
    capabilities: Object.freeze({
      communication: "Routes governed by directed policy",
      taskAuthority: "None",
      fileRead: "UI specification scope",
      fileWrite: "Denied by default",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "frontend",
    name: "Frontend",
    role: "Interface implementation",
    coreRole: "worker",
    model: "Mock / frontend",
    task: "Implement the settings form",
    desc: "Receives the design and API contract. Cannot directly instruct the designer or backend. Reports work to the orchestrator.",
    x: 396,
    y: 230,
    w: 208,
    h: 88,
    icon: "code",
    capabilities: Object.freeze({
      communication: "Routes governed by directed policy",
      taskAuthority: "None",
      fileRead: "Frontend source scope",
      fileWrite: "Frontend files only (separate from routes)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "backend",
    name: "Backend",
    role: "API implementation",
    coreRole: "worker",
    model: "Mock / backend",
    task: "Define settings API",
    desc: "Sends the API contract to the frontend. Receives instructions from the orchestrator and exchanges findings with the reviewer.",
    x: 720,
    y: 230,
    w: 208,
    h: 88,
    icon: "database",
    capabilities: Object.freeze({
      communication: "Routes governed by directed policy",
      taskAuthority: "None",
      fileRead: "API contract & service scope",
      fileWrite: "Service files only (separate from routes)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "review",
    name: "Bug reviewer",
    role: "QA · findings broadcast",
    coreRole: "worker",
    model: "Mock / QA",
    task: "Find and report defects",
    desc: "Can exchange information with every agent. Findings are delivered only along authorized channels; this does not grant write or command permissions.",
    x: 396,
    y: 430,
    w: 208,
    h: 88,
    icon: "check",
    capabilities: Object.freeze({
      communication: "Bidirectional findings channels (policy-checked per target)",
      taskAuthority: "None — cannot issue commands",
      fileRead: "Read-only inspection scope",
      fileWrite: "Denied",
      toolExecution: "Denied",
      policyModification: "Denied",
    }),
  }),
]);

const AGENT_ICONS = Object.freeze({
  hub: "M3 3h7v7H3z M14 14h7v7h-7z M6.5 10v7.5H14 M10 6.5h7.5V14",
  design: "M3 4h18v16H3z M3 9h18 M9 9v11",
  code: "M9 5 3 12l6 7 M15 5l6 7-6 7 M13 4l-2 16",
  database:
    "M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6 M4 12c0 4 16 4 16 0",
  check: "M4 3h16v18H4z M8 12l3 3 6-7",
});

/**
 * Canonical unordered pair definitions so every pair of agents has a stable ID,
 * canonical endpoint order (agentA, agentB), and optional default label.
 */
const PAIR_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: "od",
    agentA: "orchestrator",
    agentB: "design",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "of",
    agentA: "orchestrator",
    agentB: "frontend",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "ob",
    agentA: "orchestrator",
    agentB: "backend",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "or",
    agentA: "orchestrator",
    agentB: "review",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "df",
    agentA: "design",
    agentB: "frontend",
    peer: true,
    required: false,
    label: "UI spec",
  }),
  Object.freeze({
    id: "bf",
    agentA: "backend",
    agentB: "frontend",
    peer: true,
    required: false,
    label: "API contract",
  }),
  Object.freeze({
    id: "rd",
    agentA: "review",
    agentB: "design",
    peer: true,
    required: false,
    label: "",
  }),
  Object.freeze({
    id: "rf",
    agentA: "review",
    agentB: "frontend",
    peer: true,
    required: false,
    label: "",
  }),
  Object.freeze({
    id: "rb",
    agentA: "review",
    agentB: "backend",
    peer: true,
    required: false,
    label: "",
  }),
  Object.freeze({
    id: "db",
    agentA: "design",
    agentB: "backend",
    peer: true,
    required: false,
    label: "Direct peer",
  }),
]);

/**
 * Initial 16 directed permissions:
 * 4 orchestrator bidirectional pairs (8) + 2 unidirectional peer routes (2) + 3 bidirectional peer pairs (6).
 */
const INITIAL_DIRECTED_ROUTES = Object.freeze([
  "orchestrator->design",
  "design->orchestrator",
  "orchestrator->frontend",
  "frontend->orchestrator",
  "orchestrator->backend",
  "backend->orchestrator",
  "orchestrator->review",
  "review->orchestrator",
  "design->frontend",
  "backend->frontend",
  "review->design",
  "design->review",
  "review->frontend",
  "frontend->review",
  "review->backend",
  "backend->review",
]);

function routeKey(from, to) {
  return `${from}->${to}`;
}

function getPairDefinition(agentId1, agentId2) {
  return (
    PAIR_DEFINITIONS.find(
      (p) =>
        (p.agentA === agentId1 && p.agentB === agentId2) ||
        (p.agentA === agentId2 && p.agentB === agentId1)
    ) || null
  );
}

function getPairById(connectionId) {
  return PAIR_DEFINITIONS.find((p) => p.id === connectionId) || null;
}

function getDefaultNodePositions() {
  const positions = {};
  for (const agent of INITIAL_AGENTS) {
    positions[agent.id] = { x: agent.x, y: agent.y };
  }
  return positions;
}

/**
 * Reads and strictly validates non-sensitive local demo preferences.
 * Never stores credentials, secrets, or backend authorization proofs.
 */
function loadLocalState(storage) {
  if (!storage || typeof storage.getItem !== "function") return null;
  let raw = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "string" || raw.length > 16384) return null;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const validAgentIds = new Set(INITIAL_AGENTS.map((a) => a.id));
  const result = {};

  if (Array.isArray(parsed.routes)) {
    const cleanRoutes = [];
    for (const item of parsed.routes) {
      if (typeof item !== "string") continue;
      const parts = item.split("->");
      if (parts.length !== 2) continue;
      const [from, to] = parts;
      if (
        !validAgentIds.has(from) ||
        !validAgentIds.has(to) ||
        from === to
      ) {
        continue;
      }
      cleanRoutes.push(item);
    }
    result.routes = cleanRoutes;
  }

  if (
    typeof parsed.zoom === "number" &&
    Number.isFinite(parsed.zoom) &&
    parsed.zoom >= 0.6 &&
    parsed.zoom <= 1.8
  ) {
    result.zoom = Math.round(parsed.zoom * 100) / 100;
  }

  if (
    parsed.filterMode === "all" ||
    parsed.filterMode === "active" ||
    parsed.filterMode === "recent"
  ) {
    result.filterMode = parsed.filterMode;
  }

  if (
    typeof parsed.playbackSpeed === "number" &&
    PLAYBACK_SPEEDS.includes(parsed.playbackSpeed)
  ) {
    result.playbackSpeed = parsed.playbackSpeed;
  }

  if (
    parsed.nodePositions &&
    typeof parsed.nodePositions === "object" &&
    !Array.isArray(parsed.nodePositions)
  ) {
    const cleanPositions = {};
    for (const agent of INITIAL_AGENTS) {
      const pos = parsed.nodePositions[agent.id];
      if (
        pos &&
        typeof pos === "object" &&
        typeof pos.x === "number" &&
        typeof pos.y === "number" &&
        Number.isFinite(pos.x) &&
        Number.isFinite(pos.y)
      ) {
        const clampedX = Math.max(16, Math.min(VIEWBOX.width - agent.w - 16, pos.x));
        const clampedY = Math.max(16, Math.min(VIEWBOX.height - agent.h - 16, pos.y));
        cleanPositions[agent.id] = { x: Math.round(clampedX), y: Math.round(clampedY) };
      }
    }
    if (Object.keys(cleanPositions).length === INITIAL_AGENTS.length) {
      result.nodePositions = cleanPositions;
    }
  }

  return result;
}

function saveLocalState(storage, state) {
  if (!storage || typeof storage.setItem !== "function") return;
  try {
    const payload = {
      routes: Array.isArray(state.routes) ? state.routes : undefined,
      zoom: typeof state.zoom === "number" ? state.zoom : undefined,
      filterMode: state.filterMode,
      playbackSpeed: PLAYBACK_SPEEDS.includes(state.playbackSpeed)
        ? state.playbackSpeed
        : undefined,
      nodePositions: state.nodePositions,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

function clearLocalState(storage) {
  if (!storage || typeof storage.removeItem !== "function") return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}

  // --- policy-store.js ---

/**
 * Single source of truth for directed communication permissions,
 * orchestrator-required links, staged edits (Apply / Cancel), and policy revisions.
 */

const REQUIRED_ROUTES = new Set(
  PAIR_DEFINITIONS.filter((p) => p.required).flatMap((p) => [
    routeKey(p.agentA, p.agentB),
    routeKey(p.agentB, p.agentA),
  ])
);

const VALID_AGENT_IDS = new Set(INITIAL_AGENTS.map((a) => a.id));

class PolicyStore {
  /**
   * @param {{ initialRoutes?: readonly string[], simulated?: boolean, clock?: () => string }} [options]
   */
  constructor(options = {}) {
    this._simulated = options.simulated !== false;
    this._clock =
      typeof options.clock === "function"
        ? options.clock
        : () => new Date().toISOString();
    this._allowed = new Set();
    this._staged = new Map();
    this._revision = 1;
    this._revisions = [];
    this._listeners = new Set();

    const seed =
      Array.isArray(options.initialRoutes) && options.initialRoutes.length > 0
        ? options.initialRoutes
        : INITIAL_DIRECTED_ROUTES;
    this._loadRoutes(seed);
  }

  _loadRoutes(routes) {
    this._allowed.clear();
    for (const r of routes) {
      if (typeof r !== "string") continue;
      const parts = r.split("->");
      if (parts.length !== 2) continue;
      const [from, to] = parts;
      if (!VALID_AGENT_IDS.has(from) || !VALID_AGENT_IDS.has(to) || from === to) {
        continue;
      }
      this._allowed.add(routeKey(from, to));
    }
    // Always enforce mandatory orchestrator bidirectional routes.
    for (const req of REQUIRED_ROUTES) {
      this._allowed.add(req);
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
    return REQUIRED_ROUTES.has(routeKey(from, to));
  }

  isRequiredPair(agentA, agentB) {
    const pair = getPairDefinition(agentA, agentB);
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
    if (from === to || !VALID_AGENT_IDS.has(from) || !VALID_AGENT_IDS.has(to)) {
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
    for (const pair of PAIR_DEFINITIONS) {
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
    for (const pair of PAIR_DEFINITIONS) {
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
    const pair = getPairDefinition(agentId1, agentId2);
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
    const pair = getPairById(connectionId);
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
    for (const pair of PAIR_DEFINITIONS) {
      const conn = this.getConnectionForPair(pair.agentA, pair.agentB);
      if (conn && !conn.exists) {
        result.push(conn);
      }
    }
    return result;
  }

  getSendTargets(agentId) {
    return INITIAL_AGENTS.filter(
      (a) => a.id !== agentId && this.canSend(agentId, a.id)
    ).map((a) => a.id);
  }

  getReceiveSources(agentId) {
    return INITIAL_AGENTS.filter(
      (a) => a.id !== agentId && this.canSend(a.id, agentId)
    ).map((a) => a.id);
  }
}

  // --- geometry.js ---

/**
 * SVG graph geometry, canonical & dynamic obstacle-aware edge routing,
 * polyline sampling, tangent orientation, and bidirectional lane separation.
 */

const DEFAULT_POS_BY_ID = Object.fromEntries(
  INITIAL_AGENTS.map((a) => [a.id, { x: a.x, y: a.y, w: a.w, h: a.h }])
);

/**
 * Approved prototype routes for all 9 initial pairs plus the 10th pair (`db`: Designer <-> Backend)
 * routed through the open upper corridor y=196 so no line crosses through Frontend.
 */
const CANONICAL_ROUTES = Object.freeze({
  od: Object.freeze({
    points: [
      { x: 430, y: 120 },
      { x: 430, y: 163 },
      { x: 176, y: 163 },
      { x: 176, y: 230 },
    ],
  }),
  of: Object.freeze({
    points: [
      { x: 500, y: 120 },
      { x: 500, y: 230 },
    ],
  }),
  ob: Object.freeze({
    points: [
      { x: 570, y: 120 },
      { x: 570, y: 163 },
      { x: 824, y: 163 },
      { x: 824, y: 230 },
    ],
  }),
  or: Object.freeze({
    points: [
      { x: 610, y: 76 },
      { x: 966, y: 76 },
      { x: 966, y: 474 },
      { x: 604, y: 474 },
    ],
  }),
  df: Object.freeze({
    points: [
      { x: 280, y: 274 },
      { x: 396, y: 274 },
    ],
    labelPos: { x: 338, y: 262 },
  }),
  bf: Object.freeze({
    points: [
      { x: 720, y: 274 },
      { x: 604, y: 274 },
    ],
    labelPos: { x: 662, y: 262 },
  }),
  rd: Object.freeze({
    points: [
      { x: 430, y: 430 },
      { x: 430, y: 374 },
      { x: 176, y: 374 },
      { x: 176, y: 318 },
    ],
  }),
  rf: Object.freeze({
    points: [
      { x: 500, y: 430 },
      { x: 500, y: 318 },
    ],
  }),
  rb: Object.freeze({
    points: [
      { x: 570, y: 430 },
      { x: 570, y: 374 },
      { x: 824, y: 374 },
      { x: 824, y: 318 },
    ],
  }),
  db: Object.freeze({
    points: [
      { x: 226, y: 230 },
      { x: 226, y: 196 },
      { x: 774, y: 196 },
      { x: 774, y: 230 },
    ],
    labelPos: { x: 500, y: 186 },
  }),
});

function isDefaultLayout(nodePositions) {
  if (!nodePositions) return true;
  for (const agent of INITIAL_AGENTS) {
    const pos = nodePositions[agent.id];
    if (!pos) return false;
    if (Math.round(pos.x) !== agent.x || Math.round(pos.y) !== agent.y) {
      return false;
    }
  }
  return true;
}

function getNodeBox(agentId, nodePositions) {
  const def = DEFAULT_POS_BY_ID[agentId];
  const pos = (nodePositions && nodePositions[agentId]) || def;
  return {
    id: agentId,
    x: pos.x,
    y: pos.y,
    w: def.w,
    h: def.h,
    cx: pos.x + def.w / 2,
    cy: pos.y + def.h / 2,
  };
}

function segmentIntersectsRect(p1, p2, rect, pad = 10) {
  const rx1 = rect.x - pad;
  const ry1 = rect.y - pad;
  const rx2 = rect.x + rect.w + pad;
  const ry2 = rect.y + rect.h + pad;

  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  if (maxX < rx1 || minX > rx2 || maxY < ry1 || minY > ry2) return false;

  // Axis-aligned segments (our orthogonal routes)
  if (Math.abs(p1.x - p2.x) < 0.01) {
    return p1.x >= rx1 && p1.x <= rx2 && maxY >= ry1 && minY <= ry2;
  }
  if (Math.abs(p1.y - p2.y) < 0.01) {
    return p1.y >= ry1 && p1.y <= ry2 && maxX >= rx1 && minX <= rx2;
  }
  return true;
}

function pathHitsAnyNode(points, excludeIds, allBoxes) {
  for (const box of allBoxes) {
    if (excludeIds.has(box.id)) continue;
    for (let i = 0; i < points.length - 1; i++) {
      if (segmentIntersectsRect(points[i], points[i + 1], box, 8)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Computes clean orthogonal waypoints from connection.agentA to connection.agentB.
 * Preserves the exact approved prototype paths when nodes are in default positions,
 * and dynamically avoids other node interiors if nodes are moved.
 */
function computeConnectionGeometry(connection, nodePositions) {
  const canonical = CANONICAL_ROUTES[connection.id];
  if (canonical && isDefaultLayout(nodePositions)) {
    const pts = canonical.points.map((p) => ({ x: p.x, y: p.y }));
    return {
      points: pts,
      d: polylineToSvgPath(pts),
      labelPos: canonical.labelPos
        ? { ...canonical.labelPos }
        : getPolylineMidpoint(pts),
    };
  }

  const a = getNodeBox(connection.agentA, nodePositions);
  const b = getNodeBox(connection.agentB, nodePositions);
  const allBoxes = INITIAL_AGENTS.map((ag) => getNodeBox(ag.id, nodePositions));
  const exclude = new Set([a.id, b.id]);

  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;

  const candidates = [];

  if (Math.abs(dy) >= Math.abs(dx) * 0.65) {
    // Primarily vertical relationship
    const aBottom = dy >= 0;
    const start = { x: a.cx, y: aBottom ? a.y + a.h : a.y };
    const end = { x: b.cx, y: aBottom ? b.y : b.y + b.h };
    const midY = (start.y + end.y) / 2;
    candidates.push([
      start,
      { x: start.x, y: midY },
      { x: end.x, y: midY },
      end,
    ]);
  } else {
    // Primarily horizontal relationship
    const aLeft = dx >= 0;
    const start = { x: aLeft ? a.x + a.w : a.x, y: a.cy };
    const end = { x: aLeft ? b.x : b.x + b.w, y: b.cy };
    const midX = (start.x + end.x) / 2;
    candidates.push([
      start,
      { x: midX, y: start.y },
      { x: midX, y: end.y },
      end,
    ]);
  }

  // Corridor bypass candidates (above, below, right perimeter, left perimeter)
  const topY = Math.max(18, Math.min(a.y, b.y) - 34);
  candidates.push([
    { x: a.cx, y: a.y },
    { x: a.cx, y: topY },
    { x: b.cx, y: topY },
    { x: b.cx, y: b.y },
  ]);

  const botY = Math.min(VIEWBOX.height - 18, Math.max(a.y + a.h, b.y + b.h) + 34);
  candidates.push([
    { x: a.cx, y: a.y + a.h },
    { x: a.cx, y: botY },
    { x: b.cx, y: botY },
    { x: b.cx, y: b.y + b.h },
  ]);

  const rightX = Math.min(VIEWBOX.width - 24, Math.max(a.x + a.w, b.x + b.w) + 36);
  candidates.push([
    { x: a.x + a.w, y: a.cy },
    { x: rightX, y: a.cy },
    { x: rightX, y: b.cy },
    { x: b.x + b.w, y: b.cy },
  ]);

  let chosen = candidates[0];
  for (const cand of candidates) {
    if (!pathHitsAnyNode(cand, exclude, allBoxes)) {
      chosen = cand;
      break;
    }
  }

  // Deduplicate adjacent identical points
  const clean = [];
  for (const pt of chosen) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.5) {
      clean.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
    }
  }

  const mid = getPolylineMidpoint(clean);
  return {
    points: clean,
    d: polylineToSvgPath(clean),
    labelPos: { x: mid.x, y: mid.y - 10 },
  };
}

function polylineToSvgPath(points) {
  if (!points || points.length === 0) return "";
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L${points[i].x} ${points[i].y}`;
  }
  return d;
}

function reversePolyline(points) {
  const out = [];
  for (let i = points.length - 1; i >= 0; i--) {
    out.push({ x: points[i].x, y: points[i].y });
  }
  return out;
}

/**
 * Offsets a directed polyline to its right-hand side by `offsetPx`.
 * Because right-hand normal reverses when travel direction reverses,
 * opposite-direction messages on a bidirectional link naturally occupy
 * two cleanly separated visual lanes without overlapping.
 */
function offsetPolyline(points, offsetPx) {
  if (!offsetPx || Math.abs(offsetPx) < 0.01 || points.length < 2) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const segNormals = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy) || 1;
    // Right-hand normal of (dx, dy) in SVG coordinates (y-down)
    segNormals.push({ nx: -dy / len, ny: dx / len });
  }

  const result = [];
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (i === 0) {
      const n = segNormals[0];
      result.push({ x: pt.x + n.nx * offsetPx, y: pt.y + n.ny * offsetPx });
    } else if (i === points.length - 1) {
      const n = segNormals[segNormals.length - 1];
      result.push({ x: pt.x + n.nx * offsetPx, y: pt.y + n.ny * offsetPx });
    } else {
      const n1 = segNormals[i - 1];
      const n2 = segNormals[i];
      const bx = n1.nx + n2.nx;
      const by = n1.ny + n2.ny;
      const blen = Math.hypot(bx, by);
      if (blen < 0.001) {
        result.push({ x: pt.x + n1.nx * offsetPx, y: pt.y + n1.ny * offsetPx });
      } else {
        const ux = bx / blen;
        const uy = by / blen;
        const dot = Math.max(0.45, ux * n1.nx + uy * n1.ny);
        const scale = Math.min(Math.abs(offsetPx) * 1.6, Math.abs(offsetPx) / dot) * Math.sign(offsetPx);
        result.push({ x: pt.x + ux * scale, y: pt.y + uy * scale });
      }
    }
  }
  return result;
}

function measurePolyline(points) {
  const cumulative = [0];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const segLen = Math.hypot(
      points[i + 1].x - points[i].x,
      points[i + 1].y - points[i].y
    );
    total += segLen;
    cumulative.push(total);
  }
  return { total, cumulative };
}

/**
 * Samples position, unit tangent, and rotation angle (degrees) at `distance` along `points`.
 */
function samplePolyline(points, distance) {
  if (points.length === 0) {
    return { x: 0, y: 0, tx: 1, ty: 0, angleDeg: 0 };
  }
  if (points.length === 1) {
    return { x: points[0].x, y: points[0].y, tx: 1, ty: 0, angleDeg: 0 };
  }

  const { total, cumulative } = measurePolyline(points);
  const clamped = Math.max(0, Math.min(total, distance));

  let segIdx = 0;
  for (let i = 0; i < points.length - 1; i++) {
    if (clamped <= cumulative[i + 1] || i === points.length - 2) {
      segIdx = i;
      break;
    }
  }

  const p0 = points[segIdx];
  const p1 = points[segIdx + 1];
  const segLen = cumulative[segIdx + 1] - cumulative[segIdx];
  const localT = segLen > 0.0001 ? (clamped - cumulative[segIdx]) / segLen : 0;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;

  return {
    x: p0.x + dx * localT,
    y: p0.y + dy * localT,
    tx,
    ty,
    angleDeg: (Math.atan2(ty, tx) * 180) / Math.PI,
  };
}

/**
 * Extracts a sub-polyline trailing behind `endDist` of length `tailLength`.
 * Accurately follows 90-degree bends and never extends backward before the path start.
 */
function slicePolylineTail(points, endDist, tailLength) {
  if (points.length < 2) return [];
  const { total, cumulative } = measurePolyline(points);
  const toDist = Math.max(0, Math.min(total, endDist));
  const fromDist = Math.max(0, toDist - Math.max(0, tailLength));
  if (toDist - fromDist < 0.5) return [];

  const startSample = samplePolyline(points, fromDist);
  const endSample = samplePolyline(points, toDist);
  const slice = [{ x: startSample.x, y: startSample.y }];

  for (let i = 1; i < points.length - 1; i++) {
    if (cumulative[i] > fromDist + 0.25 && cumulative[i] < toDist - 0.25) {
      slice.push({ x: points[i].x, y: points[i].y });
    }
  }

  slice.push({ x: endSample.x, y: endSample.y });
  return slice;
}

function getPolylineMidpoint(points) {
  if (!points || points.length === 0) return { x: 0, y: 0 };
  const { total } = measurePolyline(points);
  const mid = samplePolyline(points, total / 2);
  return { x: Math.round(mid.x * 10) / 10, y: Math.round(mid.y * 10) / 10 };
}

/**
 * Computes a readable visual animation duration (2200–3900 ms at 1x) scaled gently
 * by connection length so short and long edges maintain coherent visual pacing.
 * Represents visual communication clarity only, never real provider latency.
 */
function computeAnimationDurationMs(lengthPx) {
  const safeLen = Number.isFinite(lengthPx) && lengthPx > 0 ? lengthPx : 250;
  const raw = Math.round(1950 + safeLen * 1.8);
  return Math.max(2200, Math.min(3900, raw));
}

  // --- animator.js ---

/**
 * Concurrent SVG message animator.
 *
 * Renders an independent token (dot + trailing line + tangent-oriented arrowhead)
 * for every active in-transit message, with separated opposing lanes on bidirectional
 * connections, high-volume batch counters, pause/resume preservation, immediate
 * cancellation on policy revocation or reset, and prefers-reduced-motion fallback.
 */

const BIDIRECTIONAL_LANE_OFFSET_PX = 5.5;
const SAME_LANE_SPREAD_PX = 3.2;
const TAIL_LENGTH_PX = 34;
const HEAD_LEAD_PX = 5.5;
const MAX_TOKENS_PER_LANE = 4;
const MAX_TOTAL_TOKENS = 20;

class MessageAnimator {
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

  // --- data-source.js ---

/**
 * Interchangeable data source layer for the UAO dashboard.
 *
 * `SimulatedDataSource` implements the `DashboardDataSource` contract using
 * deterministic local events evaluated live against `PolicyStore`, playback speed
 * scaling, and simulated individual agent lifecycle transitions.
 * A future live backend adapter will implement the same contract over authorized
 * `TaskEngine` / `PermissionEngine` streams without changing UI components.
 */

/**
 * The 16 original "Build a settings panel" events organized into 8 waves so
 * simultaneous dispatches, opposite-direction traffic, and the 4-way QA-01
 * broadcast are demonstrated clearly at readable 1x pacing while respecting
 * live permissions and agent lifecycle states.
 */
const SIMULATION_WAVES = Object.freeze([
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

const TOTAL_SCENARIO_EVENTS = SIMULATION_WAVES.reduce(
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

class SimulatedDataSource {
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

  // --- graph-view.js ---

/**
 * SVG Communication Map renderer.
 *
 * Performs incremental partial DOM updates so active message animations are never
 * reset when selecting nodes, changing filters, or updating counters.
 */



class GraphView {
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

    this._edgeElements = new Map(); // connectionId -> { line, hit, label }
    this._edgeGeometries = new Map(); // connectionId -> { points, d, labelPos, bidirectional, agentA, agentB }
    this._nodeElements = new Map(); // agentId -> { g, statusText }
    this._zoom = 1;
    this._dragState = null;

    this._buildNodes();
  }

  _buildNodes() {
    this._nodesLayer.replaceChildren();
    this._nodeElements.clear();

    for (const agent of this._agents) {
      const pos = this._nodePositions[agent.id] || { x: agent.x, y: agent.y };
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

      const bg = createSvgEl(this._doc, "rect", {
        class: "node-bg",
        width: agent.w,
        height: agent.h,
        rx: "7",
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

      g.append(bg, icon, nameText, roleText, statusDot, statusText);
      bindActivate(g, () => {
        if (this._dragState && this._dragState.moved) return;
        this._onSelectAgent(agent.id);
      });
      this._attachNodeDrag(g, agent);

      this._nodesLayer.appendChild(g);
      this._nodeElements.set(agent.id, { g, statusText });
    }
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

    nodeEl.addEventListener("pointermove", (ev) => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      const pt = toSvgPoint(ev.clientX, ev.clientY);
      const dx = pt.x - this._dragState.startSvg.x;
      const dy = pt.y - this._dragState.startSvg.y;
      if (!this._dragState.moved && Math.hypot(dx, dy) < 6) return;
      this._dragState.moved = true;

      const nextX = Math.round(
        Math.max(
          16,
          Math.min(VIEWBOX.width - agent.w - 16, this._dragState.originX + dx)
        )
      );
      const nextY = Math.round(
        Math.max(
          16,
          Math.min(VIEWBOX.height - agent.h - 16, this._dragState.originY + dy)
        )
      );
      this._nodePositions[agent.id] = { x: nextX, y: nextY };
      nodeEl.setAttribute("transform", `translate(${nextX} ${nextY})`);
      this._onNodeMove(agent.id, { x: nextX, y: nextY });
    });

    const endDrag = () => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      const wasMoved = this._dragState.moved;
      this._dragState = null;
      if (wasMoved) {
        // Defer clearing so click handler right after pointerup doesn't fire selection unexpectedly.
        setTimeout(() => {}, 0);
      }
    };

    nodeEl.addEventListener("pointerup", endDrag);
    nodeEl.addEventListener("pointercancel", endDrag);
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
      const geom = computeConnectionGeometry(conn, this._nodePositions);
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
      refs.statusText.textContent = st;
    }
  }
}

  // --- inspector-view.js ---

/**
 * Lateral Inspector view supporting Agent, Connection (+ editor), Add connection,
 * and Event detail inspection. Uses safe DOM construction (textContent only).
 */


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
  if (aToB && bToA) return `${nameA} ↔ ${nameB} (Bidirectional)`;
  if (aToB) return `${nameA} → ${nameB} (Send only)`;
  if (bToA) return `${nameB} → ${nameA} (Send only)`;
  return "No direct communication";
}

class InspectorView {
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

    // Draft pair selection when in Add connection panel
    this._addPairA = "design";
    this._addPairB = "backend";
    // Inline stop confirmation state (avoids native window.confirm)
    this._confirmStopAgentId = null;
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  render({ selection, snapshot, policyStore }) {
    this._body.replaceChildren();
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
      createEl(
        this._doc,
        "p",
        "permission-note",
        "Communication permission is separate from task authority, file access, and tool execution. All roles and policies here are simulated."
      )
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
    this._renderLifecycleControls(agent, status, snapshot, policyStore);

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
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.title =
        out && inc ? "Send and receive" : out ? "Send only" : "Receive only";
      btn.append(
        createEl(this._doc, "span", "", peer.name),
        createEl(this._doc, "span", "dir", symbol)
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
      createEl(this._doc, "div", "section-label", "Edit directed permissions")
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
      const isRunning = snapshot.status === "Running";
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

    if (seedAgentId) {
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

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(createEl(this._doc, "h3", "", "Add or edit connection"));
    this._body.appendChild(header);
    this._body.appendChild(
      createEl(
        this._doc,
        "p",
        "detail-desc",
        "Choose any two distinct agents to inspect, create, or edit their direct communication routes."
      )
    );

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
      const pair = getPairDefinition(selectA.value, selectB.value);
      if (pair) {
        this._onSelectConnection(pair.id);
      }
    });
    validate();

    picker.append(selectA, selectB, warning, openPairBtn);
    this._body.appendChild(picker);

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

  // --- matrix-view.js ---

/**
 * Interactive directed Permissions Matrix view.
 *
 * Rows = senders, columns = receivers. Each non-diagonal cell controls exactly
 * one directed permission (changing A -> B never alters B -> A). Supports editing
 * initially denied routes to create new connections, with staged Apply / Cancel
 * and required orchestrator protection.
 */


class MatrixView {
  /**
   * @param {{
   *   containerEl: HTMLElement,
   *   toolbarEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onToggleCell: (from: string, to: string, nextAllowed: boolean) => void,
   *   onInspectPair: (connectionId: string) => void,
   *   onApplyPending: (pauseFirst: boolean) => void,
   *   onCancelPending: () => void,
   *   onResetPermissions: () => void,
   * }} options
   */
  constructor(options) {
    this._container = options.containerEl;
    this._toolbar = options.toolbarEl;
    this._doc = options.containerEl.ownerDocument || document;
    this._agents = options.agents;
    this._onToggleCell = options.onToggleCell;
    this._onInspectPair = options.onInspectPair;
    this._onApplyPending = options.onApplyPending;
    this._onCancelPending = options.onCancelPending;
    this._onResetPermissions = options.onResetPermissions;
  }

  render({ policyStore, snapshot }) {
    this._renderToolbar(policyStore, snapshot);
    this._container.replaceChildren();

    const table = createEl(this._doc, "table");
    const thead = createEl(this._doc, "thead");
    const headRow = createEl(this._doc, "tr");
    headRow.appendChild(createEl(this._doc, "th", "", "Sender ↓ / Receiver →"));
    for (const colAgent of this._agents) {
      headRow.appendChild(createEl(this._doc, "th", "", colAgent.name));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = createEl(this._doc, "tbody");
    for (const rowAgent of this._agents) {
      const tr = createEl(this._doc, "tr");
      tr.appendChild(createEl(this._doc, "th", "", rowAgent.name));

      for (const colAgent of this._agents) {
        const td = createEl(this._doc, "td");
        if (rowAgent.id === colAgent.id) {
          const diag = createEl(this._doc, "span", "diagonal", "—");
          diag.setAttribute("aria-label", `${rowAgent.name} cannot send to itself`);
          td.appendChild(diag);
        } else {
          const allowed = policyStore.getStagedCanSend(rowAgent.id, colAgent.id);
          const staged = policyStore.isRouteStaged(rowAgent.id, colAgent.id);
          const required = policyStore.isRequiredRoute(rowAgent.id, colAgent.id);
          const pair = getPairDefinition(rowAgent.id, colAgent.id);

          const btnCls = [
            "matrix-cell-btn",
            allowed ? "allowed" : "blocked",
            staged ? "is-pending" : "",
            required ? "is-required" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const btn = createEl(this._doc, "button", btnCls, allowed ? "→" : "×");
          btn.type = "button";
          btn.setAttribute("data-from", rowAgent.id);
          btn.setAttribute("data-to", colAgent.id);
          btn.setAttribute("aria-pressed", String(allowed));

          const statusDesc = allowed ? "allowed" : "denied";
          const suffix = required
            ? " (required orchestrator route)"
            : staged
              ? " (pending confirmation)"
              : " — click to toggle";
          const aria = `${rowAgent.name} to ${colAgent.name}: ${statusDesc}${suffix}`;
          btn.title = aria;
          btn.setAttribute("aria-label", aria);

          if (required) {
            btn.setAttribute("aria-disabled", "true");
            btn.addEventListener("click", () => {
              if (pair) this._onInspectPair(pair.id);
            });
          } else {
            btn.addEventListener("click", () => {
              this._onToggleCell(rowAgent.id, colAgent.id, !allowed);
              if (pair) this._onInspectPair(pair.id);
            });
          }

          td.appendChild(btn);
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    this._container.appendChild(table);
  }

  _renderToolbar(policyStore, snapshot) {
    this._toolbar.replaceChildren();
    const pending = policyStore.getPendingChanges();
    const isRunning = snapshot.status === "Running";

    const left = createEl(
      this._doc,
      "span",
      "small muted",
      pending.length > 0
        ? `${pending.length} pending route change${pending.length === 1 ? "" : "s"} (policy v${policyStore.revision} simulated)`
        : `${policyStore.getDirectedPermissionCount()} directed routes allowed · Policy v${policyStore.revision} (simulated)`
    );

    const actions = createEl(this._doc, "div", "matrix-actions");
    if (pending.length > 0) {
      const applyBtn = createEl(
        this._doc,
        "button",
        "primary",
        isRunning ? "Pause & Apply" : "Apply changes"
      );
      applyBtn.type = "button";
      applyBtn.id = "matrixApplyBtn";
      applyBtn.addEventListener("click", () => this._onApplyPending(isRunning));

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "matrixCancelBtn";
      cancelBtn.addEventListener("click", () => this._onCancelPending());

      actions.append(applyBtn, cancelBtn);
    }

    const resetBtn = createEl(this._doc, "button", "btn-subtle", "Reset defaults");
    resetBtn.type = "button";
    resetBtn.id = "matrixResetBtn";
    resetBtn.title = "Restore initial 16 directed permissions";
    resetBtn.addEventListener("click", () => this._onResetPermissions());
    actions.appendChild(resetBtn);

    this._toolbar.append(left, actions);
  }
}

  // --- activity-view.js ---

/**
 * Activity log panel view.
 *
 * Strictly uses textContent / safe DOM node creation (never innerHTML) to prevent
 * injection when real provider data is later connected. Supports category filters
 * and keyboard/mouse selection to inspect any event in the lateral Inspector.
 */

function formatUtcClock(iso) {
  if (typeof iso !== "string" || iso.length < 19) return "--:--:--";
  return iso.slice(11, 19);
}

const MAX_RENDERED_ROWS = 80;

class ActivityView {
  /**
   * @param {{
   *   listEl: HTMLElement,
   *   countEl: HTMLElement,
   *   filtersEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onSelectEvent: (eventId: string) => void,
   *   onFilterChange: (filter: string) => void,
   * }} options
   */
  constructor(options) {
    this._listEl = options.listEl;
    this._countEl = options.countEl;
    this._filtersEl = options.filtersEl;
    this._doc = options.listEl.ownerDocument || document;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._onSelectEvent = options.onSelectEvent;
    this._onFilterChange = options.onFilterChange;
    this._filter = "all";

    this._bindFilterButtons();
  }

  _bindFilterButtons() {
    if (!this._filtersEl) return;
    const buttons = this._filtersEl.querySelectorAll("button[data-filter]");
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-filter") || "all";
        this._filter = next;
        this._onFilterChange(next);
      });
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  render({ events, filter, selectedEventId }) {
    if (filter) this._filter = filter;

    if (this._filtersEl) {
      const buttons = this._filtersEl.querySelectorAll("button[data-filter]");
      for (const btn of buttons) {
        const active = btn.getAttribute("data-filter") === this._filter;
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    const filtered =
      this._filter === "all"
        ? events
        : events.filter((ev) => ev.category === this._filter);

    const totalCount = events.length;
    this._countEl.textContent =
      this._filter === "all"
        ? `${totalCount} event${totalCount === 1 ? "" : "s"}`
        : `${filtered.length} / ${totalCount} events`;

    this._listEl.replaceChildren();

    if (filtered.length === 0) {
      const msg =
        totalCount === 0
          ? "Start the demo or step through the first wave."
          : "No events match the selected filter.";
      this._listEl.appendChild(createEl(this._doc, "div", "empty", msg));
      return;
    }

    const visible = filtered.slice(-MAX_RENDERED_ROWS).reverse();

    for (const ev of visible) {
      const row = createEl(this._doc, "button", "event-row");
      row.type = "button";
      row.setAttribute("data-event-id", ev.id);
      row.setAttribute("data-category", ev.category);
      if (selectedEventId === ev.id) {
        row.classList.add("selected");
      }

      const seq = createEl(
        this._doc,
        "span",
        "time",
        `${String(ev.sequence).padStart(2, "0")} · ${formatUtcClock(ev.timestamp)}`
      );

      const routeText =
        ev.from && ev.to
          ? `${this._name(ev.from)} → ${this._name(ev.to)}`
          : ev.from
            ? this._name(ev.from)
            : ev.category === "policy"
              ? "Policy update"
              : "System";
      const route = createEl(this._doc, "span", "route", routeText);

      const bodyWrap = createEl(this._doc, "span", "event-body");
      const msgCls = [
        "message",
        ev.category === "denied" || ev.category === "failed" ? "denied" : "",
        ev.category === "reuse" ? "reuse" : "",
        ev.category === "finding" ? "finding" : "",
        ev.category === "policy" ? "policy" : "",
        ev.category === "lifecycle" ? "lifecycle" : "",
      ]
        .filter(Boolean)
        .join(" ");
      bodyWrap.appendChild(createEl(this._doc, "span", msgCls, ev.text));

      const outcome = createEl(
        this._doc,
        "span",
        `outcome-tag outcome-${ev.category}`,
        ev.outcome
      );

      row.append(seq, route, bodyWrap, outcome);
      row.addEventListener("click", () => this._onSelectEvent(ev.id));
      this._listEl.appendChild(row);
    }
  }
}

  // --- summary-view.js ---

/**
 * Run Summary panel renderer.
 * Explicitly distinguishes simulated counts from unknown real token/cost telemetry.
 */

class SummaryView {
  /**
   * @param {{
   *   modeBadgeEl: HTMLElement,
   *   deliveredEl: HTMLElement,
   *   inTransitEl: HTMLElement,
   *   deniedEl: HTMLElement,
   *   reusedEl: HTMLElement,
   *   tasksCompletedEl: HTMLElement,
   *   activeAgentsEl: HTMLElement,
   *   tokensCostEl: HTMLElement,
   *   progressBarEl: HTMLElement,
   *   progressTextEl: HTMLElement,
   * }} refs
   */
  constructor(refs) {
    this._refs = refs;
  }

  render(snapshot) {
    const m = snapshot.metrics;
    this._refs.modeBadgeEl.textContent = m.simulated ? "Simulated" : "Live";
    this._refs.deliveredEl.textContent = String(m.delivered);
    this._refs.inTransitEl.textContent = String(m.inTransit);
    if (this._refs.pendingMessagesEl) {
      this._refs.pendingMessagesEl.textContent = String(m.pendingMessages || 0);
    }
    this._refs.deniedEl.textContent = String(m.denied);
    this._refs.reusedEl.textContent = String(m.reused);
    this._refs.tasksCompletedEl.textContent = `${m.tasksCompleted} / ${m.tasksTotal}`;
    if (this._refs.blockedTasksEl) {
      this._refs.blockedTasksEl.textContent = String(m.blockedTasks || 0);
    }
    this._refs.activeAgentsEl.textContent = String(m.activeAgents);
    if (this._refs.pausedStoppedAgentsEl) {
      this._refs.pausedStoppedAgentsEl.textContent = `${m.pausedAgents || 0} / ${m.stoppedAgents || 0}`;
    }

    if (m.inputTokens !== null && m.outputTokens !== null) {
      const totalTokens = m.inputTokens + m.outputTokens;
      const costPart =
        m.costUsd !== null ? ` / $${m.costUsd.toFixed(4)}` : " / Unknown";
      this._refs.tokensCostEl.textContent = `${totalTokens} tok${costPart}`;
    } else {
      this._refs.tokensCostEl.textContent = "Unknown";
    }

    const total = Math.max(1, snapshot.totalScenarioEvents);
    const completed = Math.min(total, snapshot.completedScenarioEvents);
    const pct = Math.round((completed / total) * 100);
    this._refs.progressBarEl.style.width = `${pct}%`;
    this._refs.progressTextEl.textContent = `${completed} / ${snapshot.totalScenarioEvents} events · Wave ${snapshot.currentWave} / ${snapshot.totalWaves}`;
  }
}

  // --- controller.js ---

/**
 * Central DashboardController coordinating DataSource, PolicyStore,
 * MessageAnimator, GraphView, InspectorView, MatrixView, ActivityView,
 * SummaryView, and validated local persistence.
 */










class DashboardController {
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

  // --- main.js ---

/**
 * Browser bootstrap for the Universal Agent Orchestrator dashboard.
 * Wires the local SimulatedDataSource to DashboardController.
 */

function mountDashboard(root = document, options = {}) {
  return new DashboardController({ root, ...options });
}

if (typeof document !== "undefined") {
  const boot = () => {
    if (document.getElementById("network")) {
      window.__UAO_DASHBOARD__ = mountDashboard(document);
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}

})();
