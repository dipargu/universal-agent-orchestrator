/**
 * Pure camera mathematics and hierarchical graph layout algorithms.
 *
 * Strictly separates visual layout metadata from runtime delegation authority
 * and communication permissions. Never mutates policies, grants capabilities,
 * or fabricates runtime delegation.
 */

export const WORLD_MIN = -50000;
export const WORLD_MAX = 50000;
export const CAMERA_PAN_MIN = -60000;
export const CAMERA_PAN_MAX = 60000;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2.5;
export const DEFAULT_ORIENTATION = "lr";
export const VALID_ORIENTATIONS = Object.freeze(["lr", "tb"]);

const DEFAULT_NODE_W = 208;
const DEFAULT_NODE_H = 88;

/**
 * Presentation-only visual hierarchy hints for the built-in example team.
 * Level 0: Orchestrator
 * Level 1: Designer, Frontend, Bug reviewer
 * Level 2: Backend
 *
 * This metadata is strictly for visual layout arrangement and does not imply
 * or modify runtime delegation provenance or communication permissions.
 */
export const EXAMPLE_VISUAL_HIERARCHY = Object.freeze({
  orchestrator: Object.freeze({ visualParent: null, order: 0 }),
  design: Object.freeze({ visualParent: "orchestrator", order: 0 }),
  frontend: Object.freeze({ visualParent: "orchestrator", order: 1 }),
  review: Object.freeze({ visualParent: "orchestrator", order: 2 }),
  backend: Object.freeze({ visualParent: "frontend", order: 0 }),
});

export function clampFinite(value, min, max, fallback = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function clampWorldCoord(value, fallback = 0) {
  return Math.round(clampFinite(value, WORLD_MIN, WORLD_MAX, fallback));
}

export function clampZoom(zoom, fallback = 1) {
  const safe = clampFinite(zoom, MIN_ZOOM, MAX_ZOOM, fallback);
  return Math.round(safe * 100) / 100;
}

export function normalizeCamera(camera, fallback = { x: 0, y: 0, zoom: 1 }) {
  const base = fallback || { x: 0, y: 0, zoom: 1 };
  const x = clampFinite(camera?.x, CAMERA_PAN_MIN, CAMERA_PAN_MAX, base.x);
  const y = clampFinite(camera?.y, CAMERA_PAN_MIN, CAMERA_PAN_MAX, base.y);
  const zoom = clampZoom(camera?.zoom, base.zoom);
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    zoom,
  };
}

/**
 * Converts a world coordinate into viewport-local CSS pixels.
 */
export function worldToScreen(worldX, worldY, camera) {
  const cam = normalizeCamera(camera);
  return {
    x: (worldX - cam.x) * cam.zoom,
    y: (worldY - cam.y) * cam.zoom,
  };
}

/**
 * Converts viewport-local CSS pixels into world coordinates.
 */
export function screenToWorld(screenX, screenY, camera) {
  const cam = normalizeCamera(camera);
  return {
    x: cam.x + screenX / cam.zoom,
    y: cam.y + screenY / cam.zoom,
  };
}

/**
 * Returns the SVG viewBox corresponding to `camera` and viewport CSS pixel size.
 * Keeps 1 world unit = `camera.zoom` CSS pixels so native browser zoom scales
 * graph content proportionally rather than shrinking it.
 */
export function computeCameraViewBox(camera, viewportWidth, viewportHeight) {
  const cam = normalizeCamera(camera);
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1000;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 550;
  return {
    x: cam.x,
    y: cam.y,
    width: vw / cam.zoom,
    height: vh / cam.zoom,
  };
}

/**
 * Computes a new camera zoomed to `nextZoom` while keeping the world point
 * under `(anchorScreenX, anchorScreenY)` stationary on screen.
 */
export function zoomCameraAtPoint(camera, nextZoom, anchorScreenX, anchorScreenY) {
  const current = normalizeCamera(camera);
  const clamped = clampZoom(nextZoom, current.zoom);
  const sx = Number.isFinite(anchorScreenX) ? anchorScreenX : 0;
  const sy = Number.isFinite(anchorScreenY) ? anchorScreenY : 0;
  const worldAnchor = screenToWorld(sx, sy, current);
  return normalizeCamera({
    x: worldAnchor.x - sx / clamped,
    y: worldAnchor.y - sy / clamped,
    zoom: clamped,
  });
}

/**
 * Pans camera by a pointer drag delta measured in viewport CSS pixels.
 */
export function panCameraByScreenDelta(camera, dxScreen, dyScreen) {
  const current = normalizeCamera(camera);
  const dx = Number.isFinite(dxScreen) ? dxScreen : 0;
  const dy = Number.isFinite(dyScreen) ? dyScreen : 0;
  return normalizeCamera({
    x: current.x - dx / current.zoom,
    y: current.y - dy / current.zoom,
    zoom: current.zoom,
  });
}

/**
 * Computes the union world bounding box for a set of nodes.
 */
export function computeNodesBounds(agents, positions) {
  if (!Array.isArray(agents) || agents.length === 0) {
    return null;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const agent of agents) {
    const pos = positions?.[agent.id] || { x: agent.x || 0, y: agent.y || 0 };
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
    const w = Number.isFinite(agent.w) && agent.w > 0 ? agent.w : DEFAULT_NODE_W;
    const h = Number.isFinite(agent.h) && agent.h > 0 ? agent.h : DEFAULT_NODE_H;
    if (pos.x < minX) minX = pos.x;
    if (pos.y < minY) minY = pos.y;
    if (pos.x + w > maxX) maxX = pos.x + w;
    if (pos.y + h > maxY) maxY = pos.y + h;
  }
  if (!Number.isFinite(minX)) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Computes a camera framing all visible nodes with world-space padding.
 * Caps automatic zoom at `maxFitZoom` (default 1.0) so small teams never blow up.
 */
export function computeFitCamera(
  agents,
  positions,
  viewportWidth,
  viewportHeight,
  options = {}
) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1000;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 550;
  const requestedPad = Number.isFinite(options.padding) ? Math.max(0, options.padding) : 48;
  const padding = Math.min(requestedPad, Math.max(16, Math.round(Math.min(vw, vh) * 0.12)));
  const maxFitZoom = Number.isFinite(options.maxFitZoom) ? options.maxFitZoom : 1;

  const bounds = computeNodesBounds(agents, positions);
  if (!bounds) {
    return normalizeCamera({ x: 0, y: 0, zoom: 1 });
  }

  const paddedW = Math.max(1, bounds.width + padding * 2);
  const paddedH = Math.max(1, bounds.height + padding * 2);
  const rawZoom = Math.min(vw / paddedW, vh / paddedH, maxFitZoom);
  // Floor to 2 decimals when zooming out so rounding never clips outer node edges.
  const zoom = clampZoom(Math.floor(rawZoom * 100) / 100, 1);

  const visibleWorldW = vw / zoom;
  const visibleWorldH = vh / zoom;
  return normalizeCamera({
    x: bounds.centerX - visibleWorldW / 2,
    y: bounds.centerY - visibleWorldH / 2,
    zoom,
  });
}

/**
 * Resets zoom to 100% anchored at the current viewport center.
 */
export function computeResetZoomCamera(camera, viewportWidth, viewportHeight) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1000;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 550;
  return zoomCameraAtPoint(camera, 1, vw / 2, vh / 2);
}

/**
 * Resolves presentation parents for hierarchical layout.
 *
 * Priority:
 * 1. Real authoritative delegation metadata (`delegationParents` map or `agent.delegationParentId(s)`).
 * 2. Explicit presentation-only layout hints (`visualHierarchy`, defaulting to `EXAMPLE_VISUAL_HIERARCHY`
 *    when enabled and applicable).
 * 3. Deterministic visual fallback: if an orchestrator exists, workers without explicit parents sit at
 *    level 1 below the orchestrator; otherwise nodes remain independent roots.
 *
 * Never inspects communication permissions or directed routes.
 */
function resolveLayoutParents(agents, options = {}) {
  const ids = new Set(agents.map((a) => a.id));
  const orchestrator = agents.find((a) => a.coreRole === "orchestrator" || a.id === "orchestrator");
  const delegationParents = options.delegationParents || null;
  const useExampleHints = options.useExampleVisualHints !== false;
  const visualHints = options.visualHierarchy ?? (useExampleHints ? EXAMPLE_VISUAL_HIERARCHY : null);
  const allowOrchestratorFallback = options.fallbackToOrchestrator !== false;

  const parentMap = new Map();
  const orderMap = new Map();

  agents.forEach((agent, index) => {
    orderMap.set(agent.id, index);

    // 1. Authoritative delegation metadata when explicitly provided.
    let rawParents = null;
    if (delegationParents && Object.hasOwn(delegationParents, agent.id)) {
      rawParents = delegationParents[agent.id];
    } else if (agent.delegationParentIds !== undefined) {
      rawParents = agent.delegationParentIds;
    } else if (agent.delegationParentId !== undefined) {
      rawParents = agent.delegationParentId;
    }

    if (rawParents !== null && rawParents !== undefined) {
      const list = (Array.isArray(rawParents) ? rawParents : [rawParents]).filter(
        (pid) => typeof pid === "string" && pid !== agent.id && ids.has(pid)
      );
      parentMap.set(agent.id, Array.from(new Set(list)));
      return;
    }

    // 2. Explicit presentation-only layout hints.
    if (visualHints && Object.hasOwn(visualHints, agent.id)) {
      const hint = visualHints[agent.id];
      if (typeof hint?.order === "number" && Number.isFinite(hint.order)) {
        orderMap.set(agent.id, hint.order);
      }
      const rawHintParents = hint?.visualParents ?? hint?.visualParent;
      const list = (Array.isArray(rawHintParents) ? rawHintParents : rawHintParents ? [rawHintParents] : []).filter(
        (pid) => typeof pid === "string" && pid !== agent.id && ids.has(pid)
      );
      if (list.length > 0) {
        parentMap.set(agent.id, Array.from(new Set(list)));
        return;
      }
      if (rawHintParents === null) {
        parentMap.set(agent.id, []);
        return;
      }
      // Missing hinted parent (e.g., removed node) falls through to fallback below.
    }

    // 3. Deterministic visual fallback (not claiming runtime delegation).
    if (allowOrchestratorFallback && orchestrator && agent.id !== orchestrator.id) {
      parentMap.set(agent.id, [orchestrator.id]);
    } else {
      parentMap.set(agent.id, []);
    }
  });

  return { parentMap, orderMap, orchestratorId: orchestrator?.id || null };
}

/**
 * Computes deterministic, non-overlapping hierarchical coordinates for all agents.
 *
 * Supports:
 * - `"lr"` (left-to-right, default) and `"tb"` (top-to-bottom)
 * - Arbitrary delegation depth
 * - Cycles (broken deterministically without hanging)
 * - Multiple potential parents (topological max-parent-level layering)
 * - Disconnected components / missing hierarchy info
 * - Variable node dimensions
 * - Large graphs
 */
export function computeHierarchicalLayout(agents, options = {}) {
  if (!Array.isArray(agents) || agents.length === 0) {
    return {};
  }

  const orientation = options.orientation === "tb" ? "tb" : "lr";
  const originX = Number.isFinite(options.originX) ? options.originX : 40;
  const originY = Number.isFinite(options.originY) ? options.originY : 40;
  const levelGapX = Number.isFinite(options.levelGapX) ? options.levelGapX : 108;
  const siblingGapY = Number.isFinite(options.siblingGapY) ? options.siblingGapY : 48;
  const levelGapY = Number.isFinite(options.levelGapY) ? options.levelGapY : 92;
  const siblingGapX = Number.isFinite(options.siblingGapX) ? options.siblingGapX : 64;
  const componentGap = Number.isFinite(options.componentGap) ? options.componentGap : 84;

  const agentById = new Map(agents.map((a) => [a.id, a]));
  const { parentMap, orderMap, orchestratorId } = resolveLayoutParents(agents, options);

  // Break cycles deterministically on the parent->child directed graph using DFS.
  const childrenMap = new Map(agents.map((a) => [a.id, []]));
  const effectiveParents = new Map(agents.map((a) => [a.id, []]));
  for (const agent of agents) {
    for (const pid of parentMap.get(agent.id) || []) {
      childrenMap.get(pid)?.push(agent.id);
    }
  }

  const visitOrder = [...agents]
    .sort((a, b) => {
      if (a.id === orchestratorId) return -1;
      if (b.id === orchestratorId) return 1;
      const aRoots = (parentMap.get(a.id)?.length || 0) === 0 ? 0 : 1;
      const bRoots = (parentMap.get(b.id)?.length || 0) === 0 ? 0 : 1;
      if (aRoots !== bRoots) return aRoots - bRoots;
      return (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0);
    })
    .map((a) => a.id);

  // Iterative cycle-breaking DFS to support large graphs safely without recursion limits.
  const state = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = done
  for (const startId of visitOrder) {
    if (state.get(startId) === 2) continue;
    const stack = [{ id: startId, childIdx: 0 }];
    state.set(startId, 1);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const kids = childrenMap.get(frame.id) || [];
      if (frame.childIdx < kids.length) {
        const nextId = kids[frame.childIdx++];
        const st = state.get(nextId);
        if (st === 1) {
          // Back-edge creates a cycle; omit it from effectiveParents.
          continue;
        }
        effectiveParents.get(nextId).push(frame.id);
        if (!st) {
          state.set(nextId, 1);
          stack.push({ id: nextId, childIdx: 0 });
        }
      } else {
        state.set(frame.id, 2);
        stack.pop();
      }
    }
  }

  // Compute acyclic topological levels (longest path from roots) via Kahn's algorithm.
  const inDegree = new Map();
  const dagChildren = new Map(agents.map((a) => [a.id, []]));
  for (const agent of agents) {
    const parents = effectiveParents.get(agent.id) || [];
    inDegree.set(agent.id, parents.length);
    for (const pid of parents) {
      dagChildren.get(pid).push(agent.id);
    }
  }

  const levelOf = new Map();
  const queue = [];
  for (const id of visitOrder) {
    if ((inDegree.get(id) || 0) === 0) {
      levelOf.set(id, 0);
      queue.push(id);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currLevel = levelOf.get(curr) || 0;
    for (const childId of dagChildren.get(curr) || []) {
      const prevLevel = levelOf.get(childId) ?? 0;
      if (currLevel + 1 > prevLevel) {
        levelOf.set(childId, currLevel + 1);
      }
      const nextDeg = (inDegree.get(childId) || 1) - 1;
      inDegree.set(childId, nextDeg);
      if (nextDeg === 0) {
        queue.push(childId);
      }
    }
  }

  // Safety fallback in case any node was left without a level.
  for (const agent of agents) {
    if (!levelOf.has(agent.id)) levelOf.set(agent.id, 0);
  }

  // Group into weakly connected components so disconnected agents stay cleanly separated.
  const undirected = new Map(agents.map((a) => [a.id, new Set()]));
  for (const agent of agents) {
    for (const pid of effectiveParents.get(agent.id) || []) {
      undirected.get(agent.id).add(pid);
      undirected.get(pid).add(agent.id);
    }
  }

  const compVisited = new Set();
  const components = [];
  for (const id of visitOrder) {
    if (compVisited.has(id)) continue;
    const comp = [];
    const bfs = [id];
    compVisited.add(id);
    for (let i = 0; i < bfs.length; i++) {
      const curr = bfs[i];
      comp.push(curr);
      for (const nb of undirected.get(curr)) {
        if (!compVisited.has(nb)) {
          compVisited.add(nb);
          bfs.push(nb);
        }
      }
    }
    components.push(comp);
  }

  // Layout each connected component independently and stack components cleanly.
  const positions = {};
  let nextComponentOffset = orientation === "lr" ? originY : originX;

  for (const comp of components) {
    const maxLevel = Math.max(...comp.map((id) => levelOf.get(id) || 0));
    const levels = Array.from({ length: maxLevel + 1 }, () => []);
    for (const id of comp) {
      levels[levelOf.get(id) || 0].push(id);
    }

    // Order each level using parent barycenter + deterministic order tie-breaker.
    const slotIndexById = new Map();
    for (let lvl = 0; lvl <= maxLevel; lvl++) {
      levels[lvl].sort((a, b) => {
        if (lvl > 0) {
          const avgParent = (id) => {
            const ps = effectiveParents.get(id) || [];
            if (ps.length === 0) return Infinity;
            const sum = ps.reduce((acc, pid) => acc + (slotIndexById.get(pid) ?? 0), 0);
            return sum / ps.length;
          };
          const diff = avgParent(a) - avgParent(b);
          if (Math.abs(diff) > 0.001) return diff;
        }
        return (orderMap.get(a) ?? 0) - (orderMap.get(b) ?? 0);
      });
      levels[lvl].forEach((id, idx) => slotIndexById.set(id, idx));
    }

    const getDim = (id) => {
      const ag = agentById.get(id);
      return {
        w: Number.isFinite(ag?.w) && ag.w > 0 ? ag.w : DEFAULT_NODE_W,
        h: Number.isFinite(ag?.h) && ag.h > 0 ? ag.h : DEFAULT_NODE_H,
      };
    };

    if (orientation === "lr") {
      // Compute primary X offset for each level column.
      const colWidths = levels.map((ids) =>
        Math.max(DEFAULT_NODE_W, ...ids.map((id) => getDim(id).w))
      );
      const colX = [];
      let cursorX = originX;
      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        colX.push(cursorX);
        cursorX += colWidths[lvl] + levelGapX;
      }

      // Compute total height of each column so shorter columns center vertically.
      const colHeights = levels.map((ids) => {
        const sumH = ids.reduce((acc, id) => acc + getDim(id).h, 0);
        return sumH + Math.max(0, ids.length - 1) * siblingGapY;
      });
      const maxColHeight = Math.max(...colHeights, DEFAULT_NODE_H);

      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        const ids = levels[lvl];
        let cursorY = nextComponentOffset + Math.round((maxColHeight - colHeights[lvl]) / 2);
        // Align single child column directly with its parent's Y when it fits cleanly.
        if (ids.length === 1 && lvl > 0) {
          const ps = effectiveParents.get(ids[0]) || [];
          const parentYs = ps
            .map((pid) => positions[pid]?.y)
            .filter((val) => typeof val === "number");
          if (parentYs.length > 0) {
            const avgY = Math.round(parentYs.reduce((a, b) => a + b, 0) / parentYs.length);
            if (avgY >= nextComponentOffset && avgY + getDim(ids[0]).h <= nextComponentOffset + maxColHeight) {
              cursorY = avgY;
            }
          }
        }
        for (const id of ids) {
          const dim = getDim(id);
          positions[id] = {
            x: clampWorldCoord(colX[lvl]),
            y: clampWorldCoord(cursorY),
          };
          cursorY += dim.h + siblingGapY;
        }
      }

      nextComponentOffset += maxColHeight + componentGap;
    } else {
      // Top-to-bottom ("tb"): level advances along +Y, siblings spread along +X.
      const rowHeights = levels.map((ids) =>
        Math.max(DEFAULT_NODE_H, ...ids.map((id) => getDim(id).h))
      );
      const rowY = [];
      let cursorY = originY;
      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        rowY.push(cursorY);
        cursorY += rowHeights[lvl] + levelGapY;
      }

      const rowWidths = levels.map((ids) => {
        const sumW = ids.reduce((acc, id) => acc + getDim(id).w, 0);
        return sumW + Math.max(0, ids.length - 1) * siblingGapX;
      });
      const maxRowWidth = Math.max(...rowWidths, DEFAULT_NODE_W);

      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        const ids = levels[lvl];
        let cursorX = nextComponentOffset + Math.round((maxRowWidth - rowWidths[lvl]) / 2);
        if (ids.length === 1 && lvl > 0) {
          const ps = effectiveParents.get(ids[0]) || [];
          const parentCenters = ps
            .map((pid) => {
              const p = positions[pid];
              if (!p) return null;
              return p.x + getDim(pid).w / 2;
            })
            .filter((val) => typeof val === "number");
          if (parentCenters.length > 0) {
            const dim = getDim(ids[0]);
            const targetX = Math.round(
              parentCenters.reduce((a, b) => a + b, 0) / parentCenters.length - dim.w / 2
            );
            if (targetX >= nextComponentOffset && targetX + dim.w <= nextComponentOffset + maxRowWidth) {
              cursorX = targetX;
            }
          }
        }
        for (const id of ids) {
          const dim = getDim(id);
          positions[id] = {
            x: clampWorldCoord(cursorX),
            y: clampWorldCoord(rowY[lvl]),
          };
          cursorX += dim.w + siblingGapX;
        }
      }

      nextComponentOffset += maxRowWidth + componentGap;
    }
  }

  return positions;
}

/**
 * Checks whether `positions` matches the auto-arranged hierarchical layout for `agents`.
 */
export function matchesLayoutPositions(positions, expectedPositions, agents) {
  if (!positions || !expectedPositions) return false;
  for (const agent of agents) {
    const a = positions[agent.id];
    const b = expectedPositions[agent.id];
    if (!a || !b) return false;
    if (Math.round(a.x) !== Math.round(b.x) || Math.round(a.y) !== Math.round(b.y)) {
      return false;
    }
  }
  return true;
}
