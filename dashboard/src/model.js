/**
 * Frontend domain definitions, initial topology, and validated local persistence.
 * Keeps UI state decoupled from hardcoded rendering logic and Node-only core internals.
 */

export const STORAGE_KEY = "uao.dashboard.demo.v1";

export const VIEWBOX = Object.freeze({
  width: 1000,
  height: 550,
});

export const EXECUTION_MODES = Object.freeze({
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

export const AGENT_STATUSES = Object.freeze([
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

export const PLAYBACK_SPEEDS = Object.freeze([0.5, 1, 2, 4]);
export const DEFAULT_PLAYBACK_SPEED = 1;

/**
 * Initial five agents matching the approved UAO network prototype.
 * Capabilities explicitly separate communication routes from task, file, tool, and policy rights.
 */
export const INITIAL_AGENTS = Object.freeze([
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

export const AGENT_ICONS = Object.freeze({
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
export const PAIR_DEFINITIONS = Object.freeze([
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
export const INITIAL_DIRECTED_ROUTES = Object.freeze([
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

export function routeKey(from, to) {
  return `${from}->${to}`;
}

export function getPairDefinition(agentId1, agentId2) {
  return (
    PAIR_DEFINITIONS.find(
      (p) =>
        (p.agentA === agentId1 && p.agentB === agentId2) ||
        (p.agentA === agentId2 && p.agentB === agentId1)
    ) || null
  );
}

export function getPairById(connectionId) {
  return PAIR_DEFINITIONS.find((p) => p.id === connectionId) || null;
}

export function getDefaultNodePositions() {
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
export function loadLocalState(storage) {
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

export function saveLocalState(storage, state) {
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

export function clearLocalState(storage) {
  if (!storage || typeof storage.removeItem !== "function") return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}
