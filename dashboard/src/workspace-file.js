import { BrowserWorkspaceEngine } from "./uao-browser-core.js";
import { VIEWBOX } from "./model.js";

export const WORKSPACE_LIMIT = 1024 * 1024;

function checkWorkspace(valid, message = "Invalid workspace fields.") {
  if (!valid) throw new Error(message);
}

function fields(value, keys) {
  checkWorkspace(value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)));
}

function workspaceText(value, limit) {
  checkWorkspace(typeof value === "string" && value.length && value.length <= limit && value.trim() === value);
}

function checkSize(raw) {
  checkWorkspace(typeof raw === "string" && raw.length <= WORKSPACE_LIMIT &&
    new TextEncoder().encode(raw).length <= WORKSPACE_LIMIT, "Workspace exceeds 1 MiB.");
}

function portableContexts(snap) {
  return snap.contexts.map(({ current, history }) => ({
    id: current.id, kind: current.kind, invalidated: current.status === "invalidated",
    versions: history.map(({ title, content }) => ({ title, text: content.text })),
  }));
}

function checkContextBudget(contexts) {
  // Leave room for the full team and all directed routes, even after a large import.
  checkWorkspace(contexts.reduce((sum, entry) => sum + entry.versions.length, 0) <= 1000 &&
    new TextEncoder().encode(JSON.stringify(contexts)).length <= 1000 * 1024,
    "Context limit reached (1,000 versions or 1,000 KiB). Export before resetting.");
}

export function checkContextAddition(snap, version, contextId) {
  const contexts = portableContexts(snap);
  if (contextId) {
    const entry = contexts.find(c => c.id === contextId);
    checkWorkspace(entry, "Context no longer available.");
    entry.versions.push(version);
  } else {
    // Reserve the maximum ID length before the engine generates it.
    contexts.push({ id: "x".repeat(60), kind: version.kind, invalidated: false,
      versions: [{ title: version.title, text: version.text }] });
  }
  checkContextBudget(contexts);
}

export function encodeWorkspace(snap, positions, guideHidden, zoom) {
  const contexts = portableContexts(snap);
  checkContextBudget(contexts);
  const raw = JSON.stringify({
    format: "uao-workspace", version: 1, preset: snap.preset, guideHidden, zoom,
    agents: snap.agents.map(({ id, name, role, icon, contextWriteAllowed }) => ({
      id, name, role, icon, contextWriteAllowed, x: positions[id].x, y: positions[id].y,
    })),
    routes: snap.directedRoutes,
    contexts,
  });
  checkSize(raw);
  return raw;
}

export function decodeWorkspace(raw, options = {}) {
  checkSize(raw);
  let data;
  try { data = JSON.parse(raw); }
  catch { throw new Error("Cannot read workspace JSON."); }
  checkWorkspace(data?.format === "uao-workspace" && data.version === 1, "Unsupported workspace format or version.");
  fields(data, ["format", "version", "preset", "guideHidden", "zoom", "agents", "routes", "contexts"]);
  const { preset, guideHidden, zoom, agents, routes, contexts } = data;
  checkWorkspace(["example", "empty"].includes(preset) && typeof guideHidden === "boolean" &&
    Number.isFinite(zoom) && zoom >= 0.6 && zoom <= 1.8 && Math.round(zoom * 100) / 100 === zoom);
  checkWorkspace(Array.isArray(agents) && agents.length <= 8 && agents[0]?.id === "orchestrator" &&
    Array.isArray(routes) && routes.length <= 56 && Array.isArray(contexts) && contexts.length <= 1000);

  const engine = new BrowserWorkspaceEngine({ ...options, preset });
  const seed = engine.getSnapshot().agents;
  const ids = new Set(agents.map(a => a?.id));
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
    let descriptor = seed.find(a => a.id === id);
    if (!descriptor) {
      checkWorkspace(["code", "design", "database", "check"].includes(icon));
      const suffix = " · read-only context";
      checkWorkspace(contextWriteAllowed || role.endsWith(suffix));
      const specialty = contextWriteAllowed ? role : role.slice(0, -suffix.length);
      const result = engine.addAgent({ name, specialty, icon, contextWriteAllowed }, id);
      checkWorkspace(result.ok, "Invalid worker identity or role.");
      descriptor = result.agent;
    }
    checkWorkspace(descriptor.name === name && descriptor.role === role && descriptor.icon === icon &&
      descriptor.contextWriteAllowed === contextWriteAllowed, "Agent conflicts with its identity or permissions.");
    checkWorkspace(Number.isInteger(x) && x >= 16 && x <= VIEWBOX.width - descriptor.w - 16 &&
      Number.isInteger(y) && y >= 16 && y <= VIEWBOX.height - descriptor.h - 16, "Invalid graph position.");
    positions[id] = { x, y };
  }
  checkWorkspace(engine.getSnapshot().agents.every((a, index) => a.id === agents[index].id),
    "Unexpected order for the preset team.");
  const allowed = new Set(routes);
  checkWorkspace(allowed.size === routes.length && routes.every(route => {
    if (typeof route !== "string") return false;
    const parts = route.split("->");
    return parts.length === 2 && parts[0] !== parts[1] && parts.every(id => ids.has(id));
  }) && agents.slice(1).every(({ id }) =>
    allowed.has("orchestrator->" + id) && allowed.has(id + "->orchestrator")), "Invalid or missing connection.");
  engine.setDirectedRoutes(routes);

  for (const entry of contexts) {
    fields(entry, ["id", "kind", "invalidated", "versions"]);
    checkWorkspace(Array.isArray(entry.versions) && entry.versions.length > 0 && entry.versions.length <= 50);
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
      const result = index === 0 ? engine.publishContext({ id, kind, title, text })
        : engine.updateContext({ contextId: id, expectedVersion: index, title, text });
      checkWorkspace(result.ok && result.record.version === index + 1, "Invalid context or version.");
    });
    if (invalidated) checkWorkspace(engine.invalidateContext({ contextId: id, expectedVersion: versions.length }).ok);
  }
  return { engine, positions, guideHidden, zoom };
}
