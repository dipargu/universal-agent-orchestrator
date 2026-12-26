/**
 * SVG graph geometry, canonical & dynamic obstacle-aware edge routing,
 * polyline sampling, tangent orientation, and bidirectional lane separation.
 */

import { INITIAL_AGENTS, VIEWBOX } from "./model.js";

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
  return agents.every(a => {
    const p = positions[a.id];
    return a.id === agent.id || !p || x + agent.w <= p.x || p.x + a.w <= x ||
      y + agent.h <= p.y || p.y + a.h <= y;
  });
}

// Only place new nodes. Existing workspace coordinates always take priority.
export function availablePosition(agent, positions, agents) {
  const others = agents.filter(a => a.id !== agent.id && positions[a.id]);
  const free = (x, y) => positionFree(agent, { x, y }, positions, others);
  const { x, y } = agent;
  if (free(x, y)) return { x, y };
  const xs = [16, ...others.map(a => positions[a.id].x + a.w + 12), ...others.map(a => positions[a.id].x + a.w)];
  const ys = [16, ...others.map(a => positions[a.id].y + a.h + 12), ...others.map(a => positions[a.id].y + a.h)];
  for (const top of ys) {
    for (const left of xs) {
      if (left + agent.w <= VIEWBOX.width - 16 && top + agent.h <= VIEWBOX.height - 16 &&
          free(left, top)) return { x: left, y: top };
    }
  }
  return { x, y };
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
export function computeConnectionGeometry(
  connection,
  nodePositions,
  agents = INITIAL_AGENTS
) {
  const canonical = CANONICAL_ROUTES[connection.id];
  if (canonical && isDefaultLayout(nodePositions, agents)) {
    const pts = canonical.points.map((p) => ({ x: p.x, y: p.y }));
    return {
      points: pts,
      d: polylineToSvgPath(pts),
      labelPos: canonical.labelPos
        ? { ...canonical.labelPos }
        : getPolylineMidpoint(pts),
    };
  }

  const agentsById = Object.fromEntries(agents.map((ag) => [ag.id, ag]));
  const a = getNodeBox(connection.agentA, nodePositions, agentsById);
  const b = getNodeBox(connection.agentB, nodePositions, agentsById);
  const allBoxes = agents.map((ag) => getNodeBox(ag.id, nodePositions, agentsById));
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
 * Because right-hand normal reverses when travel direction reverses,
 * opposite-direction messages on a bidirectional link naturally occupy
 * two cleanly separated visual lanes without overlapping.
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
 * Accurately follows 90-degree bends and never extends backward before the path start.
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
 * Computes a readable visual animation duration (2200–3900 ms at 1x) scaled gently
 * by connection length so short and long edges maintain coherent visual pacing.
 * Represents visual communication clarity only, never real provider latency.
 */
export function computeAnimationDurationMs(lengthPx) {
  const safeLen = Number.isFinite(lengthPx) && lengthPx > 0 ? lengthPx : 250;
  const raw = Math.round(1950 + safeLen * 1.8);
  return Math.max(2200, Math.min(3900, raw));
}
