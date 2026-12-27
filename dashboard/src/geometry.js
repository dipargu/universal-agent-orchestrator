/**
 * SVG graph geometry, canonical & unbounded obstacle-aware edge routing,
 * port distribution, label placement, polyline sampling, tangent orientation,
 * and bidirectional lane separation.
 */

import { INITIAL_AGENTS } from "./model.js";
import { clampWorldCoord } from "./graph-layout.js";

const DEFAULT_POS_BY_ID = Object.fromEntries(
  INITIAL_AGENTS.map((a) => [a.id, { x: a.x, y: a.y, w: a.w, h: a.h }])
);

/**
 * Approved legacy routes for the classic DashboardController default layout
 * (only active when all 5 INITIAL_AGENTS are at their exact legacy coordinates).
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

export function isDefaultLayout(nodePositions, agents = INITIAL_AGENTS) {
  if (!nodePositions) return true;
  if (agents.length !== INITIAL_AGENTS.length) return false;
  for (const agent of INITIAL_AGENTS) {
    const pos = nodePositions[agent.id];
    if (!pos) return false;
    if (Math.round(pos.x) !== agent.x || Math.round(pos.y) !== agent.y) {
      return false;
    }
  }
  return true;
}

export function positionFree(agent, { x, y }, positions, agents) {
  const w = agent.w || 208;
  const h = agent.h || 88;
  return agents.every((a) => {
    const p = positions[a.id];
    const aw = a.w || 208;
    const ah = a.h || 88;
    return (
      a.id === agent.id ||
      !p ||
      x + w <= p.x ||
      p.x + aw <= x ||
      y + h <= p.y ||
      p.y + ah <= y
    );
  });
}

/**
 * Finds a free non-overlapping world coordinate for a newly added agent without
 * clamping to the legacy 1000x550 viewport. Existing workspace coordinates always
 * take priority.
 */
export function availablePosition(agent, positions, agents, orientation = "lr") {
  const others = agents.filter((a) => a.id !== agent.id && positions[a.id]);
  const free = (x, y) => positionFree(agent, { x, y }, positions, others);
  const w = agent.w || 208;
  const h = agent.h || 88;

  if (others.length === 0) {
    return { x: clampWorldCoord(agent.x ?? 40), y: clampWorldCoord(agent.y ?? 40) };
  }

  // Prefer placing new workers cleanly in the level-1 band of the active orientation.
  const orch = others.find((a) => a.coreRole === "orchestrator" || a.id === "orchestrator");
  const candidates = [];

  if (orch) {
    const op = positions[orch.id];
    const ow = orch.w || 220;
    const oh = orch.h || 88;
    const peers = others.filter((a) => a.id !== orch.id);
    if (orientation === "tb") {
      const bandY = op.y + oh + 92;
      const bandPeers = peers.filter((a) => Math.abs(positions[a.id].y - bandY) < 60);
      if (bandPeers.length > 0) {
        const rightMost = Math.max(...bandPeers.map((a) => positions[a.id].x + (a.w || 208)));
        candidates.push({ x: rightMost + 64, y: bandY });
      }
      candidates.push({ x: op.x, y: bandY });
    } else {
      const bandX = op.x + ow + 104;
      const bandPeers = peers.filter((a) => Math.abs(positions[a.id].x - bandX) < 60);
      if (bandPeers.length > 0) {
        const bottomMost = Math.max(...bandPeers.map((a) => positions[a.id].y + (a.h || 88)));
        candidates.push({ x: bandX, y: bottomMost + 40 });
      }
      candidates.push({ x: bandX, y: op.y });
    }
  }

  if (Number.isFinite(agent.x) && Number.isFinite(agent.y)) {
    candidates.push({ x: agent.x, y: agent.y });
  }

  const maxY = Math.max(...others.map((a) => positions[a.id].y + (a.h || 88)));
  const minX = Math.min(...others.map((a) => positions[a.id].x));
  const maxX = Math.max(...others.map((a) => positions[a.id].x + (a.w || 208)));
  const minY = Math.min(...others.map((a) => positions[a.id].y));

  for (const cand of candidates) {
    const cx = clampWorldCoord(cand.x);
    const cy = clampWorldCoord(cand.y);
    if (free(cx, cy)) return { x: cx, y: cy };
  }

  // Deterministic unbounded grid fallback around existing nodes.
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) {
      const cx = clampWorldCoord(
        orientation === "tb" ? minX + col * (w + 48) : maxX + 80 + col * (w + 48)
      );
      const cy = clampWorldCoord(
        orientation === "tb" ? maxY + 64 + row * (h + 40) : minY + row * (h + 40)
      );
      if (free(cx, cy)) return { x: cx, y: cy };
    }
  }

  return { x: clampWorldCoord(maxX + 80), y: clampWorldCoord(maxY + 64) };
}

function getNodeBox(agentId, nodePositions, agentsById = null) {
  const def =
    (agentsById && agentsById[agentId]) ||
    DEFAULT_POS_BY_ID[agentId] || { x: 396, y: 230, w: 208, h: 88 };
  const pos = (nodePositions && nodePositions[agentId]) || def;
  const w = def.w || 208;
  const h = def.h || 88;
  return {
    id: agentId,
    x: pos.x,
    y: pos.y,
    w,
    h,
    cx: pos.x + w / 2,
    cy: pos.y + h / 2,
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

  if (Math.abs(p1.x - p2.x) < 0.01) {
    return p1.x >= rx1 && p1.x <= rx2 && maxY >= ry1 && minY <= ry2;
  }
  if (Math.abs(p1.y - p2.y) < 0.01) {
    return p1.y >= ry1 && p1.y <= ry2 && maxX >= rx1 && minX <= rx2;
  }
  return true;
}

function pathHitsAnyNode(points, excludeIds, allBoxes, pad = 8) {
  for (const box of allBoxes) {
    if (excludeIds.has(box.id)) continue;
    for (let i = 0; i < points.length - 1; i++) {
      if (segmentIntersectsRect(points[i], points[i + 1], box, pad)) {
        return true;
      }
    }
  }
  return false;
}

function chooseAttachmentSides(a, b) {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const horizGap = dx >= 0 ? b.x - (a.x + a.w) : a.x - (b.x + b.w);
  const vertGap = dy >= 0 ? b.y - (a.y + a.h) : a.y - (b.y + b.h);

  // Prefer side facing a clear horizontal gap when nodes are side-by-side, or vertical gap when stacked.
  if (horizGap > 18 && (vertGap <= 18 || Math.abs(dx) >= Math.abs(dy) * 0.7)) {
    return dx >= 0
      ? { sideA: "right", sideB: "left", axis: "h" }
      : { sideA: "left", sideB: "right", axis: "h" };
  }
  if (vertGap > 18 && (horizGap <= 18 || Math.abs(dy) >= Math.abs(dx) * 0.7)) {
    return dy >= 0
      ? { sideA: "bottom", sideB: "top", axis: "v" }
      : { sideA: "top", sideB: "bottom", axis: "v" };
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sideA: "right", sideB: "left", axis: "h" }
      : { sideA: "left", sideB: "right", axis: "h" };
  }
  return dy >= 0
    ? { sideA: "bottom", sideB: "top", axis: "v" }
    : { sideA: "top", sideB: "bottom", axis: "v" };
}

function portPoint(box, side, fraction, standoff = 2) {
  const insetX = Math.min(20, box.w * 0.2);
  const insetY = Math.min(18, box.h * 0.24);
  if (side === "left") {
    return { x: box.x - standoff, y: box.y + insetY + (box.h - insetY * 2) * fraction };
  }
  if (side === "right") {
    return { x: box.x + box.w + standoff, y: box.y + insetY + (box.h - insetY * 2) * fraction };
  }
  if (side === "top") {
    return { x: box.x + insetX + (box.w - insetX * 2) * fraction, y: box.y - standoff };
  }
  return { x: box.x + insetX + (box.w - insetX * 2) * fraction, y: box.y + box.h + standoff };
}

function dedupePoints(points) {
  const clean = [];
  for (const pt of points) {
    const rounded = {
      x: Math.round(pt.x * 10) / 10,
      y: Math.round(pt.y * 10) / 10,
    };
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(rounded.x - prev.x, rounded.y - prev.y) > 0.5) {
      clean.push(rounded);
    }
  }
  // Remove redundant collinear middle points.
  const simplified = [];
  for (let i = 0; i < clean.length; i++) {
    const prev = simplified[simplified.length - 1];
    const curr = clean[i];
    const next = clean[i + 1];
    if (
      prev &&
      next &&
      ((Math.abs(prev.x - curr.x) < 0.2 && Math.abs(curr.x - next.x) < 0.2) ||
        (Math.abs(prev.y - curr.y) < 0.2 && Math.abs(curr.y - next.y) < 0.2))
    ) {
      continue;
    }
    simplified.push(curr);
  }
  return simplified;
}

function computeLabelPosition(points, placedLabels, allBoxes) {
  if (!points || points.length < 2) return { x: 0, y: 0 };
  // Pick longest clear segment for label readability.
  let bestIdx = 0;
  let bestLen = -1;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    if (len > bestLen) {
      bestLen = len;
      bestIdx = i;
    }
  }
  const p0 = points[bestIdx];
  const p1 = points[bestIdx + 1];
  const horiz = Math.abs(p1.y - p0.y) <= Math.abs(p1.x - p0.x);
  const baseX = (p0.x + p1.x) / 2;
  const baseY = (p0.y + p1.y) / 2;

  const offsets = horiz
    ? [
        { dx: 0, dy: -10 },
        { dx: 0, dy: 16 },
        { dx: 0, dy: -22 },
        { dx: 0, dy: 28 },
      ]
    : [
        { dx: 38, dy: 4 },
        { dx: -38, dy: 4 },
        { dx: 48, dy: 4 },
        { dx: -48, dy: 4 },
      ];

  const collides = (x, y) => {
    const box = { x: x - 34, y: y - 10, w: 68, h: 16 };
    for (const prev of placedLabels) {
      if (
        !(
          box.x + box.w < prev.x ||
          prev.x + prev.w < box.x ||
          box.y + box.h < prev.y ||
          prev.y + prev.h < box.y
        )
      ) {
        return true;
      }
    }
    for (const node of allBoxes) {
      if (
        !(
          box.x + box.w < node.x - 6 ||
          node.x + node.w + 6 < box.x ||
          box.y + box.h < node.y - 6 ||
          node.y + node.h + 6 < box.y
        )
      ) {
        return true;
      }
    }
    return false;
  };

  let chosen = { x: baseX + offsets[0].dx, y: baseY + offsets[0].dy };
  for (const off of offsets) {
    const cx = Math.round((baseX + off.dx) * 10) / 10;
    const cy = Math.round((baseY + off.dy) * 10) / 10;
    if (!collides(cx, cy)) {
      chosen = { x: cx, y: cy };
      break;
    }
  }
  placedLabels.push({ x: chosen.x - 34, y: chosen.y - 9, w: 68, h: 16 });
  return chosen;
}

/**
 * Computes geometry for all visible connections simultaneously so ports fan out
 * cleanly along shared node sides, parallel orthogonal corridors separate,
 * obstacle bypasses stay in unbounded world space, and labels avoid overlaps.
 */
export function computeAllConnectionGeometries(
  connections,
  nodePositions,
  agents = INITIAL_AGENTS
) {
  const result = new Map();
  if (!Array.isArray(connections) || connections.length === 0) {
    return result;
  }

  const useCanonical = isDefaultLayout(nodePositions, agents);
  if (useCanonical) {
    let allCanonical = true;
    for (const conn of connections) {
      const canonical = CANONICAL_ROUTES[conn.id];
      if (!canonical) {
        allCanonical = false;
        break;
      }
      const pts = canonical.points.map((p) => ({ x: p.x, y: p.y }));
      result.set(conn.id, {
        points: pts,
        d: polylineToSvgPath(pts),
        labelPos: canonical.labelPos
          ? { ...canonical.labelPos }
          : getPolylineMidpoint(pts),
      });
    }
    if (allCanonical) return result;
    result.clear();
  }

  const agentsById = Object.fromEntries(agents.map((ag) => [ag.id, ag]));
  const allBoxes = agents.map((ag) => getNodeBox(ag.id, nodePositions, agentsById));
  const boxById = Object.fromEntries(allBoxes.map((b) => [b.id, b]));

  const minAllX = Math.min(...allBoxes.map((b) => b.x));
  const maxAllX = Math.max(...allBoxes.map((b) => b.x + b.w));
  const minAllY = Math.min(...allBoxes.map((b) => b.y));
  const maxAllY = Math.max(...allBoxes.map((b) => b.y + b.h));

  // Assign attachment sides and group ports per (node, side) to distribute evenly.
  const metaById = new Map();
  const portGroups = new Map();

  for (const conn of connections) {
    const a = boxById[conn.agentA] || getNodeBox(conn.agentA, nodePositions, agentsById);
    const b = boxById[conn.agentB] || getNodeBox(conn.agentB, nodePositions, agentsById);
    const sides = chooseAttachmentSides(a, b);
    metaById.set(conn.id, { conn, a, b, ...sides });

    const keyA = `${a.id}:${sides.sideA}`;
    const keyB = `${b.id}:${sides.sideB}`;
    if (!portGroups.has(keyA)) portGroups.set(keyA, []);
    if (!portGroups.has(keyB)) portGroups.set(keyB, []);
    portGroups.get(keyA).push({
      connId: conn.id,
      sortKey: sides.sideA === "left" || sides.sideA === "right" ? b.cy : b.cx,
    });
    portGroups.get(keyB).push({
      connId: conn.id,
      sortKey: sides.sideB === "left" || sides.sideB === "right" ? a.cy : a.cx,
    });
  }

  const portFraction = new Map();
  for (const [key, list] of portGroups.entries()) {
    list.sort((u, v) => u.sortKey - v.sortKey || u.connId.localeCompare(v.connId));
    const count = list.length;
    list.forEach((item, idx) => {
      const frac = count === 1 ? 0.5 : (idx + 0.5) / count;
      portFraction.set(`${key}:${item.connId}`, { frac, idx, count });
    });
  }

  const placedLabels = [];
  let bypassLane = 0;

  for (const conn of connections) {
    const meta = metaById.get(conn.id);
    const { a, b, sideA, sideB, axis } = meta;
    const exclude = new Set([a.id, b.id]);

    const infoA = portFraction.get(`${a.id}:${sideA}:${conn.id}`) || { frac: 0.5, idx: 0, count: 1 };
    const infoB = portFraction.get(`${b.id}:${sideB}:${conn.id}`) || { frac: 0.5, idx: 0, count: 1 };

    const start = portPoint(a, sideA, infoA.frac);
    const end = portPoint(b, sideB, infoB.frac);

    const candidates = [];
    const laneOffset = ((infoA.idx - (infoA.count - 1) / 2) || 0) * 12;

    if (axis === "h") {
      const span = end.x - start.x;
      const baseMidX = (start.x + end.x) / 2;
      const clampedOffset = Math.max(-Math.abs(span) * 0.25, Math.min(Math.abs(span) * 0.25, laneOffset));
      const midX = baseMidX + clampedOffset;
      candidates.push([
        start,
        { x: midX, y: start.y },
        { x: midX, y: end.y },
        end,
      ]);
    } else {
      const span = end.y - start.y;
      const baseMidY = (start.y + end.y) / 2;
      const clampedOffset = Math.max(-Math.abs(span) * 0.25, Math.min(Math.abs(span) * 0.25, laneOffset));
      const midY = baseMidY + clampedOffset;
      candidates.push([
        start,
        { x: start.x, y: midY },
        { x: end.x, y: midY },
        end,
      ]);
    }

    // Unbounded obstacle-aware corridor bypasses (local first, then outer perimeter).
    const stagger = (bypassLane % 4) * 14;
    const localTopY = Math.min(a.y, b.y) - 34 - stagger;
    const localBotY = Math.max(a.y + a.h, b.y + b.h) + 34 + stagger;
    const localRightX = Math.max(a.x + a.w, b.x + b.w) + 38 + stagger;
    const localLeftX = Math.min(a.x, b.x) - 38 - stagger;

    const topA = portPoint(a, "top", infoA.frac);
    const topB = portPoint(b, "top", infoB.frac);
    const botA = portPoint(a, "bottom", infoA.frac);
    const botB = portPoint(b, "bottom", infoB.frac);
    const rightA = portPoint(a, "right", infoA.frac);
    const rightB = portPoint(b, "right", infoB.frac);
    const leftA = portPoint(a, "left", infoA.frac);
    const leftB = portPoint(b, "left", infoB.frac);

    candidates.push(
      [topA, { x: topA.x, y: localTopY }, { x: topB.x, y: localTopY }, topB],
      [botA, { x: botA.x, y: localBotY }, { x: botB.x, y: localBotY }, botB],
      [rightA, { x: localRightX, y: rightA.y }, { x: localRightX, y: rightB.y }, rightB],
      [leftA, { x: localLeftX, y: leftA.y }, { x: localLeftX, y: leftB.y }, leftB],
      [topA, { x: topA.x, y: minAllY - 40 - stagger }, { x: topB.x, y: minAllY - 40 - stagger }, topB],
      [botA, { x: botA.x, y: maxAllY + 40 + stagger }, { x: botB.x, y: maxAllY + 40 + stagger }, botB],
      [rightA, { x: maxAllX + 44 + stagger, y: rightA.y }, { x: maxAllX + 44 + stagger, y: rightB.y }, rightB],
      [leftA, { x: minAllX - 44 - stagger, y: leftA.y }, { x: minAllX - 44 - stagger, y: leftB.y }, leftB]
    );

    let chosen = candidates[0];
    let usedBypass = false;
    for (let i = 0; i < candidates.length; i++) {
      if (!pathHitsAnyNode(candidates[i], exclude, allBoxes, 8)) {
        chosen = candidates[i];
        usedBypass = i > 0;
        break;
      }
    }
    if (usedBypass) bypassLane += 1;

    const clean = dedupePoints(chosen);
    const labelPos = conn.label
      ? computeLabelPosition(clean, placedLabels, allBoxes)
      : getPolylineMidpoint(clean);

    result.set(conn.id, {
      points: clean,
      d: polylineToSvgPath(clean),
      labelPos,
    });
  }

  return result;
}

/**
 * Computes clean orthogonal waypoints for a single connection.
 * Preserves canonical legacy routes for DashboardController's default layout
 * and dynamically routes around obstacles in unbounded world coordinates otherwise.
 */
export function computeConnectionGeometry(
  connection,
  nodePositions,
  agents = INITIAL_AGENTS
) {
  const map = computeAllConnectionGeometries([connection], nodePositions, agents);
  return map.get(connection.id);
}

export function polylineToSvgPath(points) {
  if (!points || points.length === 0) return "";
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L${points[i].x} ${points[i].y}`;
  }
  return d;
}

export function reversePolyline(points) {
  const out = [];
  for (let i = points.length - 1; i >= 0; i--) {
    out.push({ x: points[i].x, y: points[i].y });
  }
  return out;
}

/**
 * Offsets a directed polyline to its right-hand side by `offsetPx`.
 * Opposite-direction messages on a bidirectional link occupy cleanly separated visual lanes.
 */
export function offsetPolyline(points, offsetPx) {
  if (!offsetPx || Math.abs(offsetPx) < 0.01 || points.length < 2) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const segNormals = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy) || 1;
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
        const scale =
          Math.min(Math.abs(offsetPx) * 1.6, Math.abs(offsetPx) / dot) *
          Math.sign(offsetPx);
        result.push({ x: pt.x + ux * scale, y: pt.y + uy * scale });
      }
    }
  }
  return result;
}

export function measurePolyline(points) {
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
export function samplePolyline(points, distance) {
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
 */
export function slicePolylineTail(points, endDist, tailLength) {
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

export function getPolylineMidpoint(points) {
  if (!points || points.length === 0) return { x: 0, y: 0 };
  const { total } = measurePolyline(points);
  const mid = samplePolyline(points, total / 2);
  return { x: Math.round(mid.x * 10) / 10, y: Math.round(mid.y * 10) / 10 };
}

/**
 * Computes a readable visual animation duration (2200-3900 ms at 1x) scaled gently
 * by connection length. Represents visual communication clarity only.
 */
export function computeAnimationDurationMs(lengthPx) {
  const safeLen = Number.isFinite(lengthPx) && lengthPx > 0 ? lengthPx : 250;
  const raw = Math.round(1950 + safeLen * 1.8);
  return Math.max(2200, Math.min(3900, raw));
}
