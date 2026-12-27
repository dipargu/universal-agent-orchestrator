import { BrowserWorkspaceEngine } from "./uao-browser-core.js";
import {
  CAMERA_PAN_MAX,
  CAMERA_PAN_MIN,
  DEFAULT_ORIENTATION,
  MAX_ZOOM,
  MIN_ZOOM,
  VALID_ORIENTATIONS,
  WORLD_MAX,
  WORLD_MIN,
} from "./graph-layout.js";

export const WORKSPACE_LIMIT = 1024 * 1024;

function checkWorkspace(valid, message = "Invalid workspace fields.") {
  if (!valid) throw new Error(message);
}

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function fields(value, requiredKeys, optionalKeys = []) {
  checkWorkspace(isPlainObject(value));
  const allowed = new Set([...requiredKeys, ...optionalKeys]);
  const actual = Object.keys(value);
  checkWorkspace(
    requiredKeys.every((key) => Object.hasOwn(value, key)) &&
      actual.every((key) => allowed.has(key))
  );
}

function workspaceText(value, limit) {
  checkWorkspace(
    typeof value === "string" &&
      value.length &&
      value.length <= limit &&
      value.trim() === value
  );
}

function checkSize(raw) {
  checkWorkspace(
    typeof raw === "string" &&
      raw.length <= WORKSPACE_LIMIT &&
      new TextEncoder().encode(raw).length <= WORKSPACE_LIMIT,
    "Workspace exceeds 1 MiB."
  );
}

function checkWorldPoint(point, message = "Invalid graph position.") {
  fields(point, ["x", "y"]);
  checkWorkspace(
    Number.isInteger(point.x) &&
      point.x >= WORLD_MIN &&
      point.x <= WORLD_MAX &&
      Number.isInteger(point.y) &&
      point.y >= WORLD_MIN &&
      point.y <= WORLD_MAX,
    message
  );
}

function portableContexts(snap) {
  return snap.contexts.map(({ current, history }) => ({
    id: current.id,
    kind: current.kind,
    invalidated: current.status === "invalidated",
    versions: history.map(({ title, content }) => ({ title, text: content.text })),
  }));
}

function checkContextBudget(contexts) {
  // Leave room for the full team and all directed routes, even after a large import.
  checkWorkspace(
    contexts.reduce((sum, entry) => sum + entry.versions.length, 0) <= 1000 &&
      new TextEncoder().encode(JSON.stringify(contexts)).length <= 1000 * 1024,
    "Context limit reached (1,000 versions or 1,000 KiB). Export before resetting."
  );
}

export function checkContextAddition(snap, version, contextId) {
  const contexts = portableContexts(snap);
  if (contextId) {
    const entry = contexts.find((c) => c.id === contextId);
    checkWorkspace(entry, "Context no longer available.");
    entry.versions.push(version);
  } else {
    // Reserve the maximum ID length before the engine generates it.
    contexts.push({
      id: "x".repeat(60),
      kind: version.kind,
      invalidated: false,
      versions: [{ title: version.title, text: version.text }],
    });
  }
  checkContextBudget(contexts);
}

export function encodeWorkspace(snap, positions, guideHidden, zoom, viewPrefs = null) {
  const contexts = portableContexts(snap);
  checkContextBudget(contexts);
  const payload = {
    format: "uao-workspace",
    version: 1,
    preset: snap.preset,
    guideHidden,
    zoom: Math.round(zoom * 100) / 100,
    agents: snap.agents.map(({ id, name, role, icon, contextWriteAllowed }) => ({
      id,
      name,
      role,
      icon,
      contextWriteAllowed,
      x: Math.round(positions[id].x),
      y: Math.round(positions[id].y),
    })),
    routes: snap.directedRoutes,
    contexts,
  };

  if (viewPrefs && typeof viewPrefs === "object") {
    const view = {};
    if (VALID_ORIENTATIONS.includes(viewPrefs.orientation)) {
      view.orientation = viewPrefs.orientation;
    }
    if (
      viewPrefs.camera &&
      Number.isFinite(viewPrefs.camera.x) &&
      Number.isFinite(viewPrefs.camera.y)
    ) {
      view.camera = {
        x: Math.round(viewPrefs.camera.x * 100) / 100,
        y: Math.round(viewPrefs.camera.y * 100) / 100,
      };
    }
    if (viewPrefs.layouts && typeof viewPrefs.layouts === "object") {
      const cleanLayouts = {};
      const validIds = new Set(snap.agents.map((a) => a.id));
      for (const orient of VALID_ORIENTATIONS) {
        const map = viewPrefs.layouts[orient];
        if (!map || typeof map !== "object") continue;
        const out = {};
        let count = 0;
        for (const id of validIds) {
          const p = map[id];
          if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            out[id] = { x: Math.round(p.x), y: Math.round(p.y) };
            count += 1;
          }
        }
        if (count > 0) cleanLayouts[orient] = out;
      }
      if (Object.keys(cleanLayouts).length > 0) {
        view.layouts = cleanLayouts;
      }
    }
    if (Object.keys(view).length > 0) {
      payload.view = view;
    }
  }

  const raw = JSON.stringify(payload);
  checkSize(raw);
  return raw;
}

export function decodeWorkspace(raw, options = {}) {
  checkSize(raw);
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Cannot read workspace JSON.");
  }
  checkWorkspace(
    data?.format === "uao-workspace" && data.version === 1,
    "Unsupported workspace format or version."
  );
  fields(
    data,
    ["format", "version", "preset", "guideHidden", "zoom", "agents", "routes", "contexts"],
    ["view"]
  );
  const { preset, guideHidden, zoom, agents, routes, contexts, view } = data;
  checkWorkspace(
    ["example", "empty"].includes(preset) &&
      typeof guideHidden === "boolean" &&
      Number.isFinite(zoom) &&
      zoom >= MIN_ZOOM &&
      zoom <= MAX_ZOOM &&
      Math.round(zoom * 100) / 100 === zoom
  );
  checkWorkspace(
    Array.isArray(agents) &&
      agents.length <= 8 &&
      agents[0]?.id === "orchestrator" &&
      Array.isArray(routes) &&
      routes.length <= 56 &&
      Array.isArray(contexts) &&
      contexts.length <= 1000
  );

  const engine = new BrowserWorkspaceEngine({ ...options, preset });
  const seed = engine.getSnapshot().agents;
  const ids = new Set(agents.map((a) => a?.id));
  checkWorkspace(ids.size === agents.length, "Duplicate agent identity.");
  for (const agent of seed) {
    if (!ids.has(agent.id)) checkWorkspace(engine.removeAgent(agent.id).ok);
  }
  const positions = {};
  for (const agent of agents) {
    fields(agent, ["id", "name", "role", "icon", "contextWriteAllowed", "x", "y"]);
    const { id, name, role, icon, contextWriteAllowed, x, y } = agent;
    workspaceText(id, 40);
    workspaceText(name, 40);
    workspaceText(role, 80);
    checkWorkspace(typeof contextWriteAllowed === "boolean");
    let descriptor = seed.find((a) => a.id === id);
    if (!descriptor) {
      checkWorkspace(["code", "design", "database", "check"].includes(icon));
      const suffix = " · read-only context";
      checkWorkspace(contextWriteAllowed || role.endsWith(suffix));
      const specialty = contextWriteAllowed ? role : role.slice(0, -suffix.length);
      const result = engine.addAgent({ name, specialty, icon, contextWriteAllowed }, id);
      checkWorkspace(result.ok, "Invalid worker identity or role.");
      descriptor = result.agent;
    }
    checkWorkspace(
      descriptor.name === name &&
        descriptor.role === role &&
        descriptor.icon === icon &&
        descriptor.contextWriteAllowed === contextWriteAllowed,
      "Agent conflicts with its identity or permissions."
    );
    checkWorldPoint({ x, y });
    positions[id] = { x, y };
  }
  checkWorkspace(
    engine.getSnapshot().agents.every((a, index) => a.id === agents[index].id),
    "Unexpected order for the preset team."
  );

  // Decode optional presentation-only view preferences (backward compatible with legacy v1).
  let orientation = DEFAULT_ORIENTATION;
  let camera = null;
  const layouts = {};

  if (view !== undefined) {
    fields(view, [], ["orientation", "camera", "layouts"]);
    if (view.orientation !== undefined) {
      checkWorkspace(
        VALID_ORIENTATIONS.includes(view.orientation),
        "Invalid layout orientation."
      );
      orientation = view.orientation;
    }
    if (view.camera !== undefined && view.camera !== null) {
      fields(view.camera, ["x", "y"]);
      checkWorkspace(
        typeof view.camera.x === "number" &&
          Number.isFinite(view.camera.x) &&
          view.camera.x >= CAMERA_PAN_MIN &&
          view.camera.x <= CAMERA_PAN_MAX &&
          typeof view.camera.y === "number" &&
          Number.isFinite(view.camera.y) &&
          view.camera.y >= CAMERA_PAN_MIN &&
          view.camera.y <= CAMERA_PAN_MAX,
        "Invalid camera coordinates."
      );
      camera = {
        x: Math.round(view.camera.x * 100) / 100,
        y: Math.round(view.camera.y * 100) / 100,
        zoom,
      };
    }
    if (view.layouts !== undefined) {
      fields(view.layouts, [], VALID_ORIENTATIONS);
      for (const orient of VALID_ORIENTATIONS) {
        const savedMap = view.layouts[orient];
        if (savedMap === undefined) continue;
        checkWorkspace(isPlainObject(savedMap), "Invalid saved orientation layout.");
        const cleanMap = {};
        for (const key of Object.keys(savedMap)) {
          checkWorkspace(ids.has(key), "Saved layout references unknown agent.");
          checkWorldPoint(savedMap[key], "Invalid saved layout position.");
          cleanMap[key] = { x: savedMap[key].x, y: savedMap[key].y };
        }
        if (Object.keys(cleanMap).length > 0) {
          layouts[orient] = cleanMap;
        }
      }
    }
  }

  // Always preserve top-level agent positions in the active orientation without clamping.
  layouts[orientation] = { ...(layouts[orientation] || {}), ...positions };

  const allowed = new Set(routes);
  checkWorkspace(
    allowed.size === routes.length &&
      routes.every((route) => {
        if (typeof route !== "string") return false;
        const parts = route.split("->");
        return parts.length === 2 && parts[0] !== parts[1] && parts.every((id) => ids.has(id));
      }) &&
      agents
        .slice(1)
        .every(
          ({ id }) => allowed.has("orchestrator->" + id) && allowed.has(id + "->orchestrator")
        ),
    "Invalid or missing connection."
  );
  engine.setDirectedRoutes(routes);

  for (const entry of contexts) {
    fields(entry, ["id", "kind", "invalidated", "versions"]);
    checkWorkspace(
      Array.isArray(entry.versions) && entry.versions.length > 0 && entry.versions.length <= 50
    );
    for (const version of entry.versions) {
      fields(version, ["title", "text"]);
      workspaceText(version.title, 200);
      workspaceText(version.text, 32768);
    }
    workspaceText(entry.id, 60);
    workspaceText(entry.kind, 32);
    checkWorkspace(typeof entry.invalidated === "boolean");
  }
  checkContextBudget(contexts);

  // Replay content under the local operator. Files cannot assert historical authorship.
  for (const { id, kind, invalidated, versions } of contexts) {
    versions.forEach(({ title, text }, index) => {
      const result =
        index === 0
          ? engine.publishContext({ id, kind, title, text })
          : engine.updateContext({ contextId: id, expectedVersion: index, title, text });
      checkWorkspace(
        result.ok && result.record.version === index + 1,
        "Invalid context or version."
      );
    });
    if (invalidated) {
      checkWorkspace(
        engine.invalidateContext({ contextId: id, expectedVersion: versions.length }).ok
      );
    }
  }
  return { engine, positions, guideHidden, zoom, orientation, camera, layouts };
}
