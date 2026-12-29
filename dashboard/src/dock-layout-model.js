/**
 * Pure dockable workspace layout state model, responsive constraint solver,
 * and validated local preference persistence.
 *
 * Strictly stores structural UI layout preferences only (zone membership,
 * tab groups, split ratios, zone sizes, rail collapse state, and remembered
 * panel locations). Never stores task data, context data, selections,
 * credentials, or transient drag state.
 */

export const DOCK_LAYOUT_STORAGE_KEY = "uao.public.workspace.layout.v1";
export const DOCK_LAYOUT_FORMAT = "uao-layout";
export const DOCK_LAYOUT_VERSION = 1;
export const DOCK_LAYOUT_MAX_BYTES = 16 * 1024;

export const DOCK_ZONES = Object.freeze(["left", "right", "bottom"]);
export const DOCK_MAX_GROUPS_PER_ZONE = 3;
export const DOCK_MIN_GROUP_RATIO = 0.18;
export const DOCK_MIN_GRAPH_WIDTH = 320;
export const DOCK_MIN_GRAPH_HEIGHT = 200;
export const DOCK_SPLITTER_THICKNESS = 6;

export const DOCK_ZONE_DEFAULTS = Object.freeze({
  left: 344,
  right: 344,
  bottom: 224,
});

export const DOCK_ZONE_LIMITS = Object.freeze({
  left: Object.freeze({ min: 232, max: 620 }),
  right: Object.freeze({ min: 232, max: 620 }),
  bottom: Object.freeze({ min: 140, max: 480 }),
});

export const DOCK_PANELS = Object.freeze({
  tasks: Object.freeze({
    id: "tasks",
    title: "Tasks",
    shortTitle: "Tasks",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 0,
    iconKey: "tasks",
    workbenchTab: true,
  }),
  agents: Object.freeze({
    id: "agents",
    title: "Agents",
    shortTitle: "Agents",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 1,
    iconKey: "agents",
    workbenchTab: true,
  }),
  context: Object.freeze({
    id: "context",
    title: "Shared context",
    shortTitle: "Context",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 2,
    iconKey: "context",
    workbenchTab: true,
  }),
  permissions: Object.freeze({
    id: "permissions",
    title: "Permissions",
    shortTitle: "Policy",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 3,
    iconKey: "matrixTab",
    workbenchTab: false,
  }),
  efficiency: Object.freeze({
    id: "efficiency",
    title: "Efficiency",
    shortTitle: "Reuse",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 4,
    iconKey: "efficiency",
    workbenchTab: true,
  }),
  inspector: Object.freeze({
    id: "inspector",
    title: "Inspector",
    shortTitle: "Inspector",
    defaultZone: "right",
    defaultGroupIndex: 0,
    defaultTabIndex: 0,
    iconKey: "inspector",
    workbenchTab: false,
  }),
  activity: Object.freeze({
    id: "activity",
    title: "Activity",
    shortTitle: "Activity",
    defaultZone: "bottom",
    defaultGroupIndex: 0,
    defaultTabIndex: 0,
    iconKey: "activity",
    workbenchTab: false,
  }),
  summary: Object.freeze({
    id: "summary",
    title: "Run summary",
    shortTitle: "Summary",
    defaultZone: "bottom",
    defaultGroupIndex: 0,
    defaultTabIndex: 1,
    iconKey: "summary",
    workbenchTab: false,
  }),
});

export const DOCK_PANEL_IDS = Object.freeze(Object.keys(DOCK_PANELS));
const DOCK_PANEL_SET = new Set(DOCK_PANEL_IDS);
const DOCK_ZONE_SET = new Set(DOCK_ZONES);

function isDockPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isDockPanelId(value) {
  return typeof value === "string" && DOCK_PANEL_SET.has(value);
}

export function isDockZoneId(value) {
  return typeof value === "string" && DOCK_ZONE_SET.has(value);
}

export function clampDockZoneSize(zone, value) {
  const limits = DOCK_ZONE_LIMITS[zone] || DOCK_ZONE_LIMITS.left;
  const fallback = DOCK_ZONE_DEFAULTS[zone] ?? 320;
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.max(limits.min, Math.min(limits.max, value)));
}

function createDefaultPanelPrefs() {
  const prefs = {};
  for (const id of DOCK_PANEL_IDS) {
    const def = DOCK_PANELS[id];
    prefs[id] = {
      zone: def.defaultZone,
      groupIndex: def.defaultGroupIndex,
      tabIndex: def.defaultTabIndex,
    };
  }
  return prefs;
}

function normalizeGroupRatios(groups) {
  if (groups.length === 0) return [];
  if (groups.length === 1) {
    return [{ ...groups[0], ratio: 1 }];
  }
  const minRatio = Math.min(DOCK_MIN_GROUP_RATIO, 1 / groups.length);
  const raw = groups.map((g) =>
    typeof g.ratio === "number" && Number.isFinite(g.ratio) && g.ratio > 0 ? g.ratio : 1
  );
  const sum = raw.reduce((acc, v) => acc + v, 0) || groups.length;
  const clamped = raw.map((v) => Math.max(minRatio, v / sum));
  const clampedSum = clamped.reduce((acc, v) => acc + v, 0);
  const normalized = clamped.map((v) => Math.round((v / clampedSum) * 10000) / 10000);
  // Adjust last ratio so the sum equals 1 within rounding precision.
  const partialSum = normalized.slice(0, -1).reduce((acc, v) => acc + v, 0);
  normalized[normalized.length - 1] = Math.max(
    minRatio,
    Math.round((1 - partialSum) * 10000) / 10000
  );
  return groups.map((g, idx) => ({ ...g, ratio: normalized[idx] }));
}

function cloneLayoutMutable(state) {
  const zones = {};
  for (const z of DOCK_ZONES) {
    const zState = state.zones[z];
    zones[z] = {
      size: zState.size,
      groups: zState.groups.map((g) => ({
        id: g.id,
        tabs: [...g.tabs],
        activeTab: g.activeTab,
        ratio: g.ratio,
      })),
    };
  }
  const panelPrefs = {};
  for (const id of DOCK_PANEL_IDS) {
    const pref = state.panelPrefs[id];
    panelPrefs[id] = {
      zone: pref.zone,
      groupIndex: pref.groupIndex,
      tabIndex: pref.tabIndex,
    };
  }
  return {
    railCompact: Boolean(state.railCompact),
    zones,
    panelPrefs,
  };
}

/**
 * Enforces every structural invariant on a candidate layout state:
 * - Unique panel membership across all zones and groups.
 * - Unknown panels removed.
 * - Empty groups removed; bounded max groups per zone.
 * - Valid deterministic activeTab fallback.
 * - Valid clamped zone sizes and normalized split ratios.
 * - Synchronized remembered panelPrefs for all open panels.
 */
export function normalizeDockLayout(candidate) {
  const seen = new Set();
  const rawZones = isDockPlainObject(candidate?.zones) ? candidate.zones : {};
  const rawPrefs = isDockPlainObject(candidate?.panelPrefs) ? candidate.panelPrefs : {};
  const defaults = createDefaultPanelPrefs();

  const panelPrefs = {};
  for (const id of DOCK_PANEL_IDS) {
    const pref = rawPrefs[id];
    const zone = isDockZoneId(pref?.zone) ? pref.zone : defaults[id].zone;
    const groupIndex =
      typeof pref?.groupIndex === "number" && Number.isInteger(pref.groupIndex) && pref.groupIndex >= 0
        ? Math.min(pref.groupIndex, DOCK_MAX_GROUPS_PER_ZONE - 1)
        : defaults[id].groupIndex;
    const tabIndex =
      typeof pref?.tabIndex === "number" && Number.isInteger(pref.tabIndex) && pref.tabIndex >= 0
        ? Math.min(pref.tabIndex, DOCK_PANEL_IDS.length)
        : defaults[id].tabIndex;
    panelPrefs[id] = { zone, groupIndex, tabIndex };
  }

  const zones = {};
  for (const z of DOCK_ZONES) {
    const rawZone = isDockPlainObject(rawZones[z]) ? rawZones[z] : {};
    const size = clampDockZoneSize(z, rawZone.size);
    const rawGroups = Array.isArray(rawZone.groups) ? rawZone.groups : [];
    const groups = [];

    for (const rawGroup of rawGroups) {
      if (!isDockPlainObject(rawGroup) || !Array.isArray(rawGroup.tabs)) continue;
      const cleanTabs = [];
      for (const tabId of rawGroup.tabs) {
        if (!isDockPanelId(tabId) || seen.has(tabId)) continue;
        seen.add(tabId);
        cleanTabs.push(tabId);
      }
      if (cleanTabs.length === 0) continue;

      if (groups.length < DOCK_MAX_GROUPS_PER_ZONE) {
        const activeTab = cleanTabs.includes(rawGroup.activeTab)
          ? rawGroup.activeTab
          : cleanTabs[0];
        const ratio =
          typeof rawGroup.ratio === "number" && Number.isFinite(rawGroup.ratio) && rawGroup.ratio > 0
            ? rawGroup.ratio
            : 1;
        groups.push({
          id: `${z}-${groups.length}`,
          tabs: cleanTabs,
          activeTab,
          ratio,
        });
      } else {
        // Merge excess groups cleanly into the last allowed group.
        const target = groups[groups.length - 1];
        target.tabs.push(...cleanTabs);
      }
    }

    const normalizedGroups = normalizeGroupRatios(groups).map((g, gi) => ({
      id: `${z}-${gi}`,
      tabs: g.tabs,
      activeTab: g.tabs.includes(g.activeTab) ? g.activeTab : g.tabs[0],
      ratio: g.ratio,
    }));

    normalizedGroups.forEach((g, gi) => {
      g.tabs.forEach((tabId, ti) => {
        panelPrefs[tabId] = { zone: z, groupIndex: gi, tabIndex: ti };
      });
    });

    zones[z] = {
      size,
      groups: normalizedGroups,
    };
  }

  return {
    railCompact: Boolean(candidate?.railCompact),
    zones,
    panelPrefs,
  };
}

/**
 * Creates the compact, graph-centered default 0.9.2 layout preserving the
 * 0.9.1 startup experience (Tasks open on the left; right and bottom closed).
 */
export function createDefaultDockLayout() {
  return normalizeDockLayout({
    railCompact: false,
    zones: {
      left: {
        size: DOCK_ZONE_DEFAULTS.left,
        groups: [{ id: "left-0", tabs: ["tasks"], activeTab: "tasks", ratio: 1 }],
      },
      right: {
        size: DOCK_ZONE_DEFAULTS.right,
        groups: [],
      },
      bottom: {
        size: DOCK_ZONE_DEFAULTS.bottom,
        groups: [],
      },
    },
    panelPrefs: createDefaultPanelPrefs(),
  });
}

export function findDockPanelLocation(state, panelId) {
  if (!isDockPanelId(panelId) || !state?.zones) return null;
  for (const zone of DOCK_ZONES) {
    const groups = state.zones[zone]?.groups || [];
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const group = groups[groupIndex];
      const tabIndex = group.tabs.indexOf(panelId);
      if (tabIndex !== -1) {
        return { zone, groupIndex, tabIndex, group };
      }
    }
  }
  return null;
}

export function isDockPanelOpen(state, panelId) {
  return findDockPanelLocation(state, panelId) !== null;
}

export function isDockPanelActive(state, panelId) {
  const loc = findDockPanelLocation(state, panelId);
  return Boolean(loc && loc.group.activeTab === panelId);
}

/**
 * Reveals a panel without duplicating or forcibly relocating it.
 * If closed, opens it in its remembered zone/group (respecting prior moves).
 */
export function openDockPanel(state, panelId, options = {}) {
  if (!isDockPanelId(panelId)) return state;
  const next = cloneLayoutMutable(state);
  const existing = findDockPanelLocation(next, panelId);
  if (existing) {
    next.zones[existing.zone].groups[existing.groupIndex].activeTab = panelId;
    return normalizeDockLayout(next);
  }

  const pref = next.panelPrefs[panelId] || createDefaultPanelPrefs()[panelId];
  const zone = isDockZoneId(options.zone) ? options.zone : pref.zone;
  const zoneGroups = next.zones[zone].groups;

  if (zoneGroups.length === 0) {
    zoneGroups.push({
      id: `${zone}-0`,
      tabs: [panelId],
      activeTab: panelId,
      ratio: 1,
    });
  } else {
    const gi = Math.max(0, Math.min(pref.groupIndex ?? 0, zoneGroups.length - 1));
    const group = zoneGroups[gi];
    const insertAt = Math.max(0, Math.min(pref.tabIndex ?? group.tabs.length, group.tabs.length));
    group.tabs.splice(insertAt, 0, panelId);
    group.activeTab = panelId;
  }

  return normalizeDockLayout(next);
}

/**
 * Closes a single panel while preserving its remembered docking location.
 */
export function closeDockPanel(state, panelId) {
  if (!isDockPanelId(panelId)) return state;
  const next = cloneLayoutMutable(state);
  const loc = findDockPanelLocation(next, panelId);
  if (!loc) return state;

  const group = next.zones[loc.zone].groups[loc.groupIndex];
  next.panelPrefs[panelId] = {
    zone: loc.zone,
    groupIndex: loc.groupIndex,
    tabIndex: loc.tabIndex,
  };
  group.tabs.splice(loc.tabIndex, 1);

  if (group.tabs.length === 0) {
    next.zones[loc.zone].groups.splice(loc.groupIndex, 1);
  } else if (group.activeTab === panelId) {
    const fallbackIdx = Math.min(loc.tabIndex, group.tabs.length - 1);
    group.activeTab = group.tabs[fallbackIdx];
  }

  return normalizeDockLayout(next);
}

export function closeDockGroup(state, zone, groupIndex) {
  if (!isDockZoneId(zone)) return state;
  const next = cloneLayoutMutable(state);
  const groups = next.zones[zone].groups;
  if (groupIndex < 0 || groupIndex >= groups.length) return state;
  const [removed] = groups.splice(groupIndex, 1);
  removed.tabs.forEach((tabId, ti) => {
    next.panelPrefs[tabId] = { zone, groupIndex, tabIndex: ti };
  });
  return normalizeDockLayout(next);
}

export function closeDockZone(state, zone) {
  if (!isDockZoneId(zone)) return state;
  const next = cloneLayoutMutable(state);
  const groups = next.zones[zone].groups;
  if (groups.length === 0) return state;
  groups.forEach((group, gi) => {
    group.tabs.forEach((tabId, ti) => {
      next.panelPrefs[tabId] = { zone, groupIndex: gi, tabIndex: ti };
    });
  });
  next.zones[zone].groups = [];
  return normalizeDockLayout(next);
}

export function setDockActiveTab(state, zone, groupIndex, panelId) {
  if (!isDockZoneId(zone) || !isDockPanelId(panelId)) return state;
  const next = cloneLayoutMutable(state);
  const group = next.zones[zone].groups[groupIndex];
  if (!group || !group.tabs.includes(panelId)) return state;
  group.activeTab = panelId;
  return normalizeDockLayout(next);
}

/**
 * Moves a panel to a target zone, tab group, tab index, or new split group.
 *
 * `target`:
 * - `{ kind: "zone", zone }`
 * - `{ kind: "tab", zone, groupIndex, insertIndex? }`
 * - `{ kind: "split", zone, groupIndex?, position: "before" | "after" }`
 */
export function moveDockPanel(state, panelId, target) {
  if (!isDockPanelId(panelId) || !target || !isDockZoneId(target.zone)) {
    return state;
  }
  const next = cloneLayoutMutable(state);
  const src = findDockPanelLocation(next, panelId);

  // Guard no-op split of a solo panel onto itself.
  if (
    src &&
    target.kind === "split" &&
    src.zone === target.zone &&
    src.groupIndex === (target.groupIndex ?? 0) &&
    next.zones[src.zone].groups[src.groupIndex].tabs.length === 1
  ) {
    return state;
  }

  let targetZone = target.zone;
  let targetGroupIndex =
    typeof target.groupIndex === "number" && Number.isInteger(target.groupIndex)
      ? target.groupIndex
      : 0;
  let targetInsertIndex =
    typeof target.insertIndex === "number" && Number.isInteger(target.insertIndex)
      ? target.insertIndex
      : null;

  // Remove from current group first (adjusting target indices if same zone/group).
  if (src) {
    const srcGroup = next.zones[src.zone].groups[src.groupIndex];
    const sameGroup =
      target.kind === "tab" &&
      src.zone === targetZone &&
      src.groupIndex === targetGroupIndex;

    srcGroup.tabs.splice(src.tabIndex, 1);
    if (sameGroup && targetInsertIndex !== null && src.tabIndex < targetInsertIndex) {
      targetInsertIndex -= 1;
    }

    if (srcGroup.tabs.length === 0) {
      next.zones[src.zone].groups.splice(src.groupIndex, 1);
      if (src.zone === targetZone && src.groupIndex < targetGroupIndex) {
        targetGroupIndex -= 1;
      }
    } else if (srcGroup.activeTab === panelId) {
      srcGroup.activeTab = srcGroup.tabs[Math.min(src.tabIndex, srcGroup.tabs.length - 1)];
    }
  }

  const destGroups = next.zones[targetZone].groups;

  if (target.kind === "split") {
    if (destGroups.length === 0) {
      destGroups.push({
        id: `${targetZone}-0`,
        tabs: [panelId],
        activeTab: panelId,
        ratio: 1,
      });
    } else if (destGroups.length >= DOCK_MAX_GROUPS_PER_ZONE) {
      // Bounded fallback: append as tab into the nearest valid group.
      const clampedIdx = Math.max(0, Math.min(targetGroupIndex, destGroups.length - 1));
      destGroups[clampedIdx].tabs.push(panelId);
      destGroups[clampedIdx].activeTab = panelId;
    } else {
      const clampedIdx = Math.max(0, Math.min(targetGroupIndex, destGroups.length - 1));
      const baseGroup = destGroups[clampedIdx];
      const splitRatio = Math.max(DOCK_MIN_GROUP_RATIO, (baseGroup.ratio || 1) / 2);
      baseGroup.ratio = splitRatio;
      const newGroup = {
        id: `${targetZone}-new`,
        tabs: [panelId],
        activeTab: panelId,
        ratio: splitRatio,
      };
      const insertAt = target.position === "before" ? clampedIdx : clampedIdx + 1;
      destGroups.splice(insertAt, 0, newGroup);
    }
  } else if (target.kind === "tab" && destGroups.length > 0) {
    const clampedIdx = Math.max(0, Math.min(targetGroupIndex, destGroups.length - 1));
    const group = destGroups[clampedIdx];
    const insertAt =
      targetInsertIndex !== null
        ? Math.max(0, Math.min(targetInsertIndex, group.tabs.length))
        : group.tabs.length;
    group.tabs.splice(insertAt, 0, panelId);
    group.activeTab = panelId;
  } else {
    // target.kind === "zone" or target group empty.
    if (destGroups.length === 0) {
      destGroups.push({
        id: `${targetZone}-0`,
        tabs: [panelId],
        activeTab: panelId,
        ratio: 1,
      });
    } else {
      destGroups[0].tabs.push(panelId);
      destGroups[0].activeTab = panelId;
    }
  }

  return normalizeDockLayout(next);
}

export function resizeDockZone(state, zone, nextSize) {
  if (!isDockZoneId(zone)) return state;
  const clamped = clampDockZoneSize(zone, nextSize);
  if (state.zones[zone].size === clamped) return state;
  const next = cloneLayoutMutable(state);
  next.zones[zone].size = clamped;
  return normalizeDockLayout(next);
}

export function resetDockZoneSize(state, zone) {
  if (!isDockZoneId(zone)) return state;
  return resizeDockZone(state, zone, DOCK_ZONE_DEFAULTS[zone]);
}

export function resizeDockSplit(state, zone, boundaryIndex, nextFirstRatio) {
  if (!isDockZoneId(zone)) return state;
  const groups = state.zones[zone]?.groups || [];
  if (boundaryIndex < 0 || boundaryIndex >= groups.length - 1) return state;
  if (typeof nextFirstRatio !== "number" || !Number.isFinite(nextFirstRatio)) return state;

  const next = cloneLayoutMutable(state);
  const first = next.zones[zone].groups[boundaryIndex];
  const second = next.zones[zone].groups[boundaryIndex + 1];
  const pairTotal = (first.ratio || 0.5) + (second.ratio || 0.5);
  const minR = Math.min(DOCK_MIN_GROUP_RATIO, pairTotal / 2);
  const clampedFirst = Math.max(minR, Math.min(pairTotal - minR, nextFirstRatio));
  first.ratio = clampedFirst;
  second.ratio = pairTotal - clampedFirst;
  return normalizeDockLayout(next);
}

export function resetDockSplit(state, zone, boundaryIndex) {
  if (!isDockZoneId(zone)) return state;
  const groups = state.zones[zone]?.groups || [];
  if (boundaryIndex < 0 || boundaryIndex >= groups.length - 1) return state;
  const pairTotal = (groups[boundaryIndex].ratio || 0.5) + (groups[boundaryIndex + 1].ratio || 0.5);
  return resizeDockSplit(state, zone, boundaryIndex, pairTotal / 2);
}

export function setDockRailCompact(state, compact) {
  const nextVal = Boolean(compact);
  if (state.railCompact === nextVal) return state;
  const next = cloneLayoutMutable(state);
  next.railCompact = nextVal;
  return normalizeDockLayout(next);
}

/**
 * Pure responsive layout solver: derives effective displayed dimensions and
 * zone visibility from the user's preferred layout and actual container size
 * without ever mutating or destroying preferred desktop dimensions.
 */
export function computeEffectiveZoneLayout(state, metrics) {
  const vw =
    typeof metrics?.viewportWidth === "number" && Number.isFinite(metrics.viewportWidth) && metrics.viewportWidth > 0
      ? metrics.viewportWidth
      : 1440;
  const mainH =
    typeof metrics?.mainHeight === "number" && Number.isFinite(metrics.mainHeight) && metrics.mainHeight > 0
      ? metrics.mainHeight
      : 720;
  const railW =
    typeof metrics?.railWidth === "number" && Number.isFinite(metrics.railWidth) && metrics.railWidth >= 0
      ? metrics.railWidth
      : vw <= 1239
        ? 76
        : state.railCompact
          ? 60
          : 156;
  const lastSide = metrics?.lastActiveSideZone === "right" ? "right" : "left";

  const hasLeft = state.zones.left.groups.length > 0;
  const hasRight = state.zones.right.groups.length > 0;
  const hasBottom = state.zones.bottom.groups.length > 0;

  if (vw <= 800) {
    const maxBottomH = Math.max(140, Math.min(DOCK_ZONE_LIMITS.bottom.max, Math.round(mainH * 0.42)));
    return {
      mode: "mobile",
      showLeft: hasLeft,
      showRight: hasRight,
      showBottom: hasBottom,
      leftWidth: vw,
      rightWidth: vw,
      bottomHeight: hasBottom ? Math.min(state.zones.bottom.size, maxBottomH) : 0,
      minGraphWidth: 0,
    };
  }

  const availW = Math.max(0, vw - railW);
  const leftMin = DOCK_ZONE_LIMITS.left.min;
  const rightMin = DOCK_ZONE_LIMITS.right.min;
  const minGraphW = DOCK_MIN_GRAPH_WIDTH;

  let mode = "desktop";
  let showLeft = hasLeft;
  let showRight = hasRight;
  let leftWidth = 0;
  let rightWidth = 0;

  if (hasLeft && hasRight) {
    const bothMinNeeded = leftMin + rightMin + DOCK_SPLITTER_THICKNESS * 2 + minGraphW;
    if (availW < bothMinNeeded) {
      mode = "compact-desktop";
      showLeft = lastSide === "left";
      showRight = lastSide === "right";
    }
  }

  if (showLeft && showRight) {
    const budget = Math.max(leftMin + rightMin, availW - minGraphW - DOCK_SPLITTER_THICKNESS * 2);
    const prefL = clampDockZoneSize("left", state.zones.left.size);
    const prefR = clampDockZoneSize("right", state.zones.right.size);
    if (prefL + prefR <= budget) {
      leftWidth = prefL;
      rightWidth = prefR;
    } else {
      // Scale proportionally above minimums so both zones remain usable and graph stays >= minGraphW.
      const excessBudget = Math.max(0, budget - leftMin - rightMin);
      const prefExcessL = Math.max(0, prefL - leftMin);
      const prefExcessR = Math.max(0, prefR - rightMin);
      const totalPrefExcess = prefExcessL + prefExcessR;
      if (totalPrefExcess > 0) {
        leftWidth = Math.round(leftMin + (excessBudget * prefExcessL) / totalPrefExcess);
        rightWidth = Math.max(rightMin, budget - leftWidth);
      } else {
        leftWidth = leftMin;
        rightWidth = rightMin;
      }
    }
  } else if (showLeft) {
    const maxAllowed = Math.max(leftMin, Math.min(DOCK_ZONE_LIMITS.left.max, availW - minGraphW - DOCK_SPLITTER_THICKNESS));
    leftWidth = Math.max(leftMin, Math.min(clampDockZoneSize("left", state.zones.left.size), maxAllowed));
  } else if (showRight) {
    const maxAllowed = Math.max(rightMin, Math.min(DOCK_ZONE_LIMITS.right.max, availW - minGraphW - DOCK_SPLITTER_THICKNESS));
    rightWidth = Math.max(rightMin, Math.min(clampDockZoneSize("right", state.zones.right.size), maxAllowed));
  }

  let bottomHeight = 0;
  if (hasBottom) {
    const minGraphH = mainH >= 520 ? DOCK_MIN_GRAPH_HEIGHT : 140;
    const maxAllowedH = Math.max(
      DOCK_ZONE_LIMITS.bottom.min,
      Math.min(DOCK_ZONE_LIMITS.bottom.max, mainH - minGraphH - DOCK_SPLITTER_THICKNESS)
    );
    bottomHeight = Math.max(
      DOCK_ZONE_LIMITS.bottom.min,
      Math.min(clampDockZoneSize("bottom", state.zones.bottom.size), maxAllowedH)
    );
  }

  return {
    mode,
    showLeft,
    showRight,
    showBottom: hasBottom,
    leftWidth,
    rightWidth,
    bottomHeight,
    minGraphWidth: minGraphW,
  };
}

export function encodeDockLayout(state) {
  const norm = normalizeDockLayout(state);
  const payload = {
    format: DOCK_LAYOUT_FORMAT,
    version: DOCK_LAYOUT_VERSION,
    railCompact: norm.railCompact,
    zones: {
      left: {
        size: norm.zones.left.size,
        groups: norm.zones.left.groups.map((g) => ({
          tabs: g.tabs,
          activeTab: g.activeTab,
          ratio: g.ratio,
        })),
      },
      right: {
        size: norm.zones.right.size,
        groups: norm.zones.right.groups.map((g) => ({
          tabs: g.tabs,
          activeTab: g.activeTab,
          ratio: g.ratio,
        })),
      },
      bottom: {
        size: norm.zones.bottom.size,
        groups: norm.zones.bottom.groups.map((g) => ({
          tabs: g.tabs,
          activeTab: g.activeTab,
          ratio: g.ratio,
        })),
      },
    },
    panelPrefs: norm.panelPrefs,
  };
  return JSON.stringify(payload);
}

/**
 * Validates and decodes persisted layout JSON.
 * Any malformed, unknown-version, oversized, or contradictory input falls back
 * cleanly to the default layout without throwing.
 */
export function decodeDockLayout(raw) {
  const fallback = createDefaultDockLayout();
  if (typeof raw !== "string" || raw.length === 0 || raw.length > DOCK_LAYOUT_MAX_BYTES) {
    return { ok: false, reason: "Missing or oversized layout record.", layout: fallback };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "Invalid layout JSON.", layout: fallback };
  }
  if (!isDockPlainObject(parsed)) {
    return { ok: false, reason: "Layout record must be a plain object.", layout: fallback };
  }
  if (parsed.format !== DOCK_LAYOUT_FORMAT || parsed.version !== DOCK_LAYOUT_VERSION) {
    return { ok: false, reason: "Unsupported layout format or version.", layout: fallback };
  }
  if (!isDockPlainObject(parsed.zones)) {
    return { ok: false, reason: "Missing zones map.", layout: fallback };
  }
  const allowedTop = new Set(["format", "version", "railCompact", "zones", "panelPrefs"]);
  for (const key of Object.keys(parsed)) {
    if (!allowedTop.has(key)) {
      return { ok: false, reason: `Unexpected layout field "${key}".`, layout: fallback };
    }
  }
  for (const key of Object.keys(parsed.zones)) {
    if (!DOCK_ZONE_SET.has(key)) {
      return { ok: false, reason: `Unexpected zone "${key}".`, layout: fallback };
    }
  }
  for (const z of DOCK_ZONES) {
    if (parsed.zones[z] !== undefined && !isDockPlainObject(parsed.zones[z])) {
      return { ok: false, reason: `Invalid zone "${z}".`, layout: fallback };
    }
  }
  if (parsed.panelPrefs !== undefined) {
    if (!isDockPlainObject(parsed.panelPrefs)) {
      return { ok: false, reason: "Invalid panel preferences map.", layout: fallback };
    }
    for (const key of Object.keys(parsed.panelPrefs)) {
      if (!DOCK_PANEL_SET.has(key)) {
        return { ok: false, reason: `Unexpected panel preference "${key}".`, layout: fallback };
      }
    }
  }
  return {
    ok: true,
    reason: null,
    layout: normalizeDockLayout(parsed),
  };
}

export function loadDockLayout(storage) {
  const fallback = createDefaultDockLayout();
  if (!storage || typeof storage.getItem !== "function") {
    return { ok: false, restored: false, layout: fallback };
  }
  let raw;
  try {
    raw = storage.getItem(DOCK_LAYOUT_STORAGE_KEY);
  } catch {
    return { ok: false, restored: false, layout: fallback };
  }
  if (raw === null || raw === undefined) {
    return { ok: true, restored: false, layout: fallback };
  }
  const decoded = decodeDockLayout(raw);
  return {
    ok: decoded.ok,
    restored: decoded.ok,
    reason: decoded.reason,
    layout: decoded.layout,
  };
}

export function saveDockLayout(storage, state) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    const encoded = encodeDockLayout(state);
    if (encoded.length > DOCK_LAYOUT_MAX_BYTES) return false;
    storage.setItem(DOCK_LAYOUT_STORAGE_KEY, encoded);
    return true;
  } catch {
    return false;
  }
}

export function clearDockLayout(storage) {
  if (!storage || typeof storage.removeItem !== "function") return false;
  try {
    storage.removeItem(DOCK_LAYOUT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
