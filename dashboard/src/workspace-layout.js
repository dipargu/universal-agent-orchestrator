/**
 * Dockable and resizable workspace layout host for the UAO Public Web Edition.
 *
 * Manages Left, Right, and Bottom docking zones around the fixed central Graph
 * workspace, tabbed and split panel groups, drag-and-drop docking, resizable
 * splitters, accessible non-drag panel menus, local layout preference persistence,
 * and responsive desktop/compact/mobile projections without destroying panel DOM.
 */

import { createEl, createSvgEl } from "./dom-utils.js";
import {
  DOCK_MAX_GROUPS_PER_ZONE,
  DOCK_PANELS,
  DOCK_PANEL_IDS,
  DOCK_ZONE_LIMITS,
  DOCK_ZONES,
  closeDockGroup,
  closeDockPanel,
  closeDockZone,
  computeEffectiveZoneLayout,
  createDefaultDockLayout,
  findDockPanelLocation,
  isDockPanelActive,
  isDockPanelOpen,
  loadDockLayout,
  moveDockPanel,
  openDockPanel,
  resetDockSplit,
  resetDockZoneSize,
  resizeDockSplit,
  resizeDockZone,
  saveDockLayout,
  setDockActiveTab,
  setDockRailCompact,
} from "./dock-layout-model.js";
import { bindDockSplitter, createDockDragController } from "./dock-interactions.js";

const DOCK_NAV_PATHS = {
  graphTab: "M4 5h5v5H4zM15 14h5v5h-5zM9 8h9v6M6 10v7h9",
  tasks: "M9 6h11M9 12h11M9 18h11M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2",
  agents: "M4 6h16v13H4zM12 3v3M9 11v2m6-2v2M9 16h6M2 11v3m20-3v3",
  context: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h6",
  matrixTab: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5",
  efficiency: "M3 20h18M6 16v-5m6 5V4m6 12V8",
  inspector: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2",
  rail: "M3 4h18v16H3zM9 4v16",
  activity: "M4 12h3l2.5-6 3.5 12 2.5-6H20",
  summary: "M4 5h16M4 10h10M4 15h13M4 20h7",
  menu: "M5 12h.01M12 12h.01M19 12h.01",
  reset: "M4 12a8 8 0 1 0 2.3-5.6L4 8.5M4 4v4.5h4.5",
};

const WORKBENCH_HELP_TEXT = {
  tasks:
    "Output is simulated locally without a model. Running tasks execute now. Queued tasks wait for Run. Duplicate queues a copy with the same context version.",
  agents:
    "Can send allows outgoing messages. Can receive allows incoming messages. Apply commits the change. Orchestrator links stay open both ways.",
  context:
    "Use in task selects the latest version for a new task. Editing creates a version and leaves earlier attachments unchanged.",
  efficiency:
    "Check matching tasks before running a copy. Recommendations never execute, cancel or merge tasks.",
};

function dockIcon(doc, key, size = 18) {
  const svg = createSvgEl(doc, "svg", {
    viewBox: "0 0 24 24",
    width: String(size),
    height: String(size),
    "aria-hidden": "true",
  });
  svg.appendChild(createSvgEl(doc, "path", { d: DOCK_NAV_PATHS[key] || DOCK_NAV_PATHS.tasks }));
  return svg;
}

function createDockSplitterEl(doc, { id, orientation, label, min, max, now }) {
  const el = createEl(doc, "div", `dock-splitter dock-splitter-${orientation}`);
  if (id) el.id = id;
  el.setAttribute("role", "separator");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-orientation", orientation);
  el.setAttribute("aria-label", label);
  el.setAttribute("aria-valuemin", String(Math.round(min)));
  el.setAttribute("aria-valuemax", String(Math.round(max)));
  el.setAttribute("aria-valuenow", String(Math.round(now)));
  el.title = `${label} (drag, arrow keys, or double-click to reset)`;
  return el;
}

// Reuse the shared dashboard controls without changing the local runtime's layout.
export function mountWorkspaceLayout(doc, refs, tabs, guideToggle, dismiss, options = {}) {
  const win = options.win ?? doc.defaultView;
  const storage = options.storage !== undefined ? options.storage : win?.localStorage ?? null;
  const { mainEl: main, workspaceEl: workspace, graphTab, matrixTab } = refs;
  const origInspector = workspace.querySelector(".inspector");
  const origDeck = doc.getElementById("webWorkbenchPanel");
  const canvas = workspace.querySelector(".network-panel");
  const footer = main.querySelector("footer");
  const bottom = main.querySelector(".bottom");
  const feedback = doc.getElementById("wbFeedback");
  const controller = new AbortController();
  const { signal } = controller;

  doc.body.classList.add("web");

  const mkButton = (parent, id, label, action) => {
    const b = createEl(doc, "button", "", label);
    b.type = "button";
    if (id) b.id = id;
    b.addEventListener("click", action, { signal });
    if (parent) parent.append(b);
    return b;
  };

  // Topbar and feedback placement
  doc.querySelector(".topright").append(guideToggle, refs.resetBtn);
  main.insertBefore(feedback, workspace);

  // Extract persistent panel content nodes once so moving/switching never destroys state.
  const helpButton = origDeck.querySelector(".context-help");
  const tasksPaneContent = doc.getElementById("wbPane-tasks");
  const agentsPaneContent = doc.getElementById("wbPane-agents");
  const contextPaneContent = doc.getElementById("wbPane-context");
  const efficiencyPaneContent = doc.getElementById("wbPane-efficiency");
  const matrixContent = refs.matrixViewEl;
  const inspectorBody = refs.inspectorBodyEl;
  const inspectTypeEl = refs.inspectTypeEl;
  const origActivitySection = bottom.querySelector(".events");
  const origSummarySection = bottom.querySelector(".summary");
  const activityFilters = origActivitySection.querySelector(".activity-head-right");
  const eventList = refs.eventListEl;
  const summaryMode = refs.summaryModeEl;
  const summaryBody = refs.summaryBodyEl;

  // Preserve original deck tab buttons in the left rail before removing old chrome.
  const nav = createEl(doc, "nav", "rail");
  nav.setAttribute("aria-label", "Workspace views");
  const collapse = mkButton(nav, "railToggle", "", () => {
    setState(setDockRailCompact(layoutState, !layoutState.railCompact), { persist: true });
  });
  collapse.setAttribute("aria-label", "Toggle navigation labels");
  collapse.setAttribute("aria-expanded", "true");
  collapse.dataset.help = "Toggle navigation labels";
  collapse.append(dockIcon(doc, "rail"), createEl(doc, "span", "", "Views"));

  const views = [graphTab, tabs.tasks, tabs.agents, tabs.context, matrixTab, tabs.efficiency];
  const navButtonByPanel = {
    tasks: tabs.tasks,
    agents: tabs.agents,
    context: tabs.context,
    permissions: matrixTab,
    efficiency: tabs.efficiency,
  };

  for (const view of views) {
    const key = view.dataset.wbTab || view.id;
    const label = view.textContent;
    view.setAttribute("aria-label", label);
    view.dataset.help = label;
    view.dataset.short = ({ context: "Context", matrixTab: "Policy", efficiency: "Reuse" })[key] || label;
    view.replaceChildren(dockIcon(doc, key), createEl(doc, "span", "", label));
    nav.append(view);
  }
  nav.addEventListener(
    "keydown",
    (event) => {
      const index = views.indexOf(event.target);
      if (index < 0) return;
      const next = {
        ArrowRight: index + 1,
        ArrowDown: index + 1,
        ArrowLeft: index - 1,
        ArrowUp: index - 1,
        Home: 0,
        End: -1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      views.at(next % views.length).focus();
    },
    { signal }
  );

  // Clean up canvas header/legend/heading exactly like 0.9.1.
  const canvasTitle = canvas.querySelector("h2");
  canvasTitle.textContent = "Agent network";
  const controls = canvas.querySelector(".graph-tools");
  controls.querySelector(".tabs")?.remove();
  controls.append(refs.editConnectionsBtn);
  const legend = canvas.querySelector(".legend");
  legend.querySelector(".finding-legend")?.remove();
  legend.lastElementChild?.remove();
  const note = canvas.querySelector(".graph-note");
  note.textContent = "Drag nodes freely · Drag background to pan · Scroll to zoom · Shift to align";
  legend.append(note);
  const headingBar = main.querySelector(".heading");
  main.prepend(headingBar.querySelector("h1"));
  main.querySelector("h1").className = "sr-only";
  headingBar.hidden = true;

  // Build persistent pane wrappers for all 8 dockable panels (never recreated).
  const parking = createEl(doc, "div", "dock-parking");
  parking.hidden = true;
  parking.setAttribute("aria-hidden", "true");
  doc.body.appendChild(parking);

  const paneEls = {};
  const scrollByPanel = new Map();

  const wrapWorkbenchPane = (id, contentEl) => {
    const pane = createEl(doc, "div", "dock-panel-pane workbench-body");
    pane.id = `dockPane-${id}`;
    pane.setAttribute("role", "tabpanel");
    pane.dataset.panelId = id;
    contentEl.classList.remove("hidden");
    pane.appendChild(contentEl);
    parking.appendChild(pane);
    paneEls[id] = pane;
  };
  wrapWorkbenchPane("tasks", tasksPaneContent);
  wrapWorkbenchPane("agents", agentsPaneContent);
  wrapWorkbenchPane("context", contextPaneContent);
  wrapWorkbenchPane("efficiency", efficiencyPaneContent);

  // Permissions matrix pane
  const permPane = createEl(doc, "div", "dock-panel-pane dock-pane-permissions");
  permPane.id = "dockPane-permissions";
  permPane.setAttribute("role", "tabpanel");
  permPane.dataset.panelId = "permissions";
  matrixContent.classList.remove("hidden");
  permPane.appendChild(matrixContent);
  parking.appendChild(permPane);
  paneEls.permissions = permPane;

  // Inspector pane (preserves `.inspector` selector for Apply button & styling)
  const inspPane = createEl(doc, "div", "dock-panel-pane inspector dock-pane-inspector");
  inspPane.id = "dockPane-inspector";
  inspPane.setAttribute("role", "tabpanel");
  inspPane.dataset.panelId = "inspector";
  const inspMeta = createEl(doc, "div", "dock-pane-subbar");
  inspMeta.append(createEl(doc, "span", "small muted", "Inspecting"), inspectTypeEl);
  inspPane.append(inspMeta, inspectorBody);
  parking.appendChild(inspPane);
  paneEls.inspector = inspPane;

  // Activity pane
  const actPane = createEl(doc, "div", "dock-panel-pane events dock-pane-activity");
  actPane.id = "dockPane-activity";
  actPane.setAttribute("role", "tabpanel");
  actPane.dataset.panelId = "activity";
  const actBar = createEl(doc, "div", "dock-pane-subbar dock-activity-subbar");
  actBar.appendChild(activityFilters);
  actPane.append(actBar, eventList);
  parking.appendChild(actPane);
  paneEls.activity = actPane;

  // Run summary pane
  const sumPane = createEl(doc, "div", "dock-panel-pane summary dock-pane-summary");
  sumPane.id = "dockPane-summary";
  sumPane.setAttribute("role", "tabpanel");
  sumPane.dataset.panelId = "summary";
  const sumBar = createEl(doc, "div", "dock-pane-subbar");
  sumBar.append(createEl(doc, "span", "small muted", "Execution mode"), summaryMode);
  sumPane.append(sumBar, summaryBody);
  parking.appendChild(sumPane);
  paneEls.summary = sumPane;

  // Remove old static panel shells now that their live content is safely wrapped.
  origDeck.remove();
  origInspector.remove();
  bottom.replaceChildren();

  // Build docking zone containers and zone edge splitters.
  const leftZoneEl = createEl(doc, "div", "dock-zone dock-zone-left");
  leftZoneEl.id = "webWorkbenchPanel";
  leftZoneEl.dataset.zone = "left";
  leftZoneEl.setAttribute("aria-label", "Left docked panels");

  const leftSplitterEl = createDockSplitterEl(doc, {
    id: "dockSplitterLeft",
    orientation: "vertical",
    label: "Resize left dock zone",
    min: DOCK_ZONE_LIMITS.left.min,
    max: DOCK_ZONE_LIMITS.left.max,
    now: 344,
  });

  const rightSplitterEl = createDockSplitterEl(doc, {
    id: "dockSplitterRight",
    orientation: "vertical",
    label: "Resize right dock zone",
    min: DOCK_ZONE_LIMITS.right.min,
    max: DOCK_ZONE_LIMITS.right.max,
    now: 344,
  });

  const rightZoneEl = createEl(doc, "aside", "dock-zone dock-zone-right");
  rightZoneEl.id = "selectionPanel";
  rightZoneEl.dataset.zone = "right";
  rightZoneEl.setAttribute("aria-label", "Right docked panels");

  const bottomSplitterEl = createDockSplitterEl(doc, {
    id: "dockSplitterBottom",
    orientation: "horizontal",
    label: "Resize bottom dock zone",
    min: DOCK_ZONE_LIMITS.bottom.min,
    max: DOCK_ZONE_LIMITS.bottom.max,
    now: 224,
  });

  bottom.id = "operations";
  bottom.className = "bottom dock-zone dock-zone-bottom";
  bottom.dataset.zone = "bottom";
  bottom.setAttribute("aria-label", "Bottom docked panels");

  // Assemble workspace row: Rail | LeftZone | LeftSplitter | Central Graph | RightSplitter | RightZone
  workspace.replaceChildren(nav, leftZoneEl, leftSplitterEl, canvas, rightSplitterEl, rightZoneEl);
  main.insertBefore(bottomSplitterEl, bottom);

  // Footer controls: Activity, Run summary, Reset layout (desktop), run label, policy/audit
  footer.prepend(refs.runLabel);
  const dock = createEl(doc, "div", "dock");
  dock.setAttribute("role", "group");
  dock.setAttribute("aria-label", "Workspace panel toggles");
  footer.prepend(dock);

  const toggleBottomStylePanel = (panelId) => {
    const loc = findDockPanelLocation(layoutState, panelId);
    const active = Boolean(loc && loc.group.activeTab === panelId);
    const zoneVisible = loc && isZoneCurrentlyShown(loc.zone, panelId);
    if (active && zoneVisible) {
      closePanelById(panelId, { focusFallback: panelId === "activity" ? activityToggle : summaryToggle });
    } else {
      openPanelById(panelId);
    }
  };

  const activityToggle = mkButton(dock, "activityToggle", "", () => toggleBottomStylePanel("activity"));
  activityToggle.classList.add("dock-tab");
  activityToggle.append(dockIcon(doc, "activity", 14), createEl(doc, "span", "", "Activity"));
  activityToggle.title = "Toggle Activity panel";

  const summaryToggle = mkButton(dock, "summaryToggle", "", () => toggleBottomStylePanel("summary"));
  summaryToggle.classList.add("dock-tab");
  summaryToggle.append(dockIcon(doc, "summary", 14), createEl(doc, "span", "", "Run summary"));
  summaryToggle.title = "Toggle Run summary panel";

  const resetLayoutBtn = mkButton(dock, "resetDockLayoutBtn", "", () => resetLayout());
  resetLayoutBtn.classList.add("dock-tab", "dock-reset-btn");
  resetLayoutBtn.append(dockIcon(doc, "reset", 14), createEl(doc, "span", "", "Reset layout"));
  resetLayoutBtn.title = "Reset panel layout to default (keeps agents, tasks, permissions, context, and graph positions)";
  resetLayoutBtn.setAttribute("aria-label", "Reset workspace panel layout to default");

  const zoneEls = {
    left: leftZoneEl,
    right: rightZoneEl,
    bottom: bottom,
  };

  // --- State & responsive tracking ---
  const loaded = loadDockLayout(storage);
  let layoutState = loaded.layout;
  let lastActiveSideZone =
    layoutState.zones.left.groups.length > 0
      ? "left"
      : layoutState.zones.right.groups.length > 0
        ? "right"
        : "left";
  let mobileActivePanel =
    layoutState.zones.left.groups[0]?.activeTab ||
    layoutState.zones.right.groups[0]?.activeTab ||
    null;
  let mobileActiveBottomPanel = layoutState.zones.bottom.groups[0]?.activeTab || null;
  let effectiveLayout = {
    mode: "desktop",
    showLeft: true,
    showRight: false,
    showBottom: false,
    leftWidth: layoutState.zones.left.size,
    rightWidth: layoutState.zones.right.size,
    bottomHeight: layoutState.zones.bottom.size,
    minGraphWidth: 320,
  };
  let inspectorOrigin = null;
  let zoneSplitControllers = { left: null, right: null, bottom: null };
  let lastMeasuredKey = "";
  let sizeRafId = null;

  // --- Non-drag accessible panel actions menu ---
  const menuEl = createEl(doc, "div", "dock-menu");
  menuEl.id = "dockPanelMenu";
  menuEl.setAttribute("role", "menu");
  menuEl.hidden = true;
  doc.body.appendChild(menuEl);
  let menuOwnerBtn = null;

  const closeMenu = (restoreFocus = false) => {
    if (menuEl.hidden) return;
    menuEl.hidden = true;
    menuEl.replaceChildren();
    const owner = menuOwnerBtn;
    menuOwnerBtn = null;
    if (owner) {
      owner.setAttribute("aria-expanded", "false");
      if (restoreFocus && owner.isConnected) {
        owner.focus();
      }
    }
  };

  const openPanelMenu = (triggerBtn, panelId, zone, groupIndex) => {
    if (menuOwnerBtn === triggerBtn && !menuEl.hidden) {
      closeMenu(true);
      return;
    }
    closeMenu(false);
    menuOwnerBtn = triggerBtn;
    triggerBtn.setAttribute("aria-expanded", "true");
    menuEl.replaceChildren();

    const def = DOCK_PANELS[panelId];
    const group = layoutState.zones[zone]?.groups[groupIndex];
    const canSplitHere =
      group &&
      group.tabs.length > 1 &&
      layoutState.zones[zone].groups.length < DOCK_MAX_GROUPS_PER_ZONE;

    const addItem = (label, onSelect, opts = {}) => {
      const btn = createEl(doc, "button", opts.danger ? "dock-menu-item is-danger" : "dock-menu-item", label);
      btn.type = "button";
      btn.setAttribute("role", "menuitem");
      if (opts.id) btn.id = opts.id;
      if (opts.disabled) btn.disabled = true;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu(false);
        onSelect();
      });
      menuEl.appendChild(btn);
      return btn;
    };

    const addSep = () => {
      const sep = createEl(doc, "div", "dock-menu-sep");
      sep.setAttribute("role", "separator");
      menuEl.appendChild(sep);
    };

    const zoneLabels = { left: "Left", right: "Right", bottom: "Bottom" };
    for (const targetZone of DOCK_ZONES) {
      const alreadySoloHere =
        zone === targetZone && layoutState.zones[zone].groups.length === 1 && group?.tabs.length === 1;
      if (alreadySoloHere) continue;
      if (zone === targetZone) continue;
      addItem(`Move to ${zoneLabels[targetZone]}`, () => {
        commitMove(panelId, { kind: "zone", zone: targetZone });
      });
    }

    // Group into another existing open group as a tab
    const otherGroups = [];
    for (const z of DOCK_ZONES) {
      layoutState.zones[z].groups.forEach((g, gi) => {
        if (z === zone && gi === groupIndex) return;
        const activeTitle = DOCK_PANELS[g.activeTab]?.title || g.activeTab;
        otherGroups.push({ zone: z, groupIndex: gi, label: `Tab with ${activeTitle} (${zoneLabels[z]})` });
      });
    }
    if (otherGroups.length > 0) {
      addSep();
      for (const og of otherGroups) {
        addItem(og.label, () => {
          commitMove(panelId, { kind: "tab", zone: og.zone, groupIndex: og.groupIndex });
        });
      }
    }

    // Split within current zone or into another zone with existing panels
    if (canSplitHere) {
      addSep();
      addItem(zone === "bottom" ? "Split right (side by side)" : "Split below (stacked)", () => {
        commitMove(panelId, { kind: "split", zone, groupIndex, position: "after" });
      });
    } else if (group && group.tabs.length === 1) {
      // Allow splitting directly into another non-empty zone
      for (const z of DOCK_ZONES) {
        if (z === zone) continue;
        const zGroups = layoutState.zones[z].groups;
        if (zGroups.length > 0 && zGroups.length < DOCK_MAX_GROUPS_PER_ZONE) {
          addItem(
            z === "bottom" ? `Split side-by-side in ${zoneLabels[z]}` : `Split stacked in ${zoneLabels[z]}`,
            () => {
              commitMove(panelId, { kind: "split", zone: z, groupIndex: zGroups.length - 1, position: "after" });
            }
          );
        }
      }
    }

    addSep();
    addItem(`Close ${def.title}`, () => {
      if (panelId === "inspector") {
        dismiss(true);
      } else {
        closePanelById(panelId, { focusFallback: navButtonByPanel[panelId] || graphTab });
      }
    });
    addItem("Reset layout", () => resetLayout());

    menuEl.hidden = false;
    const rect = triggerBtn.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth || win?.innerWidth || 1200;
    const vh = doc.documentElement.clientHeight || win?.innerHeight || 800;
    const menuW = menuEl.offsetWidth || 200;
    const menuH = menuEl.offsetHeight || 220;
    const left = Math.max(8, Math.min(rect.right - menuW, vw - menuW - 8));
    const top =
      rect.bottom + menuH + 8 <= vh ? rect.bottom + 4 : Math.max(8, rect.top - menuH - 4);
    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.style.top = `${Math.round(top)}px`;

    const firstItem = menuEl.querySelector("[role='menuitem']:not(:disabled)");
    firstItem?.focus();
  };

  menuEl.addEventListener(
    "keydown",
    (ev) => {
      if (menuEl.hidden) return;
      const items = Array.from(menuEl.querySelectorAll("[role='menuitem']:not(:disabled)"));
      const idx = items.indexOf(doc.activeElement);
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu(true);
      } else if (ev.key === "ArrowDown") {
        ev.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (ev.key === "Home") {
        ev.preventDefault();
        items[0]?.focus();
      } else if (ev.key === "End") {
        ev.preventDefault();
        items.at(-1)?.focus();
      } else if (ev.key === "Tab") {
        closeMenu(false);
      }
    },
    { signal }
  );

  doc.addEventListener(
    "pointerdown",
    (ev) => {
      if (!menuEl.hidden && !menuEl.contains(ev.target) && ev.target !== menuOwnerBtn) {
        closeMenu(false);
      }
    },
    { signal }
  );

  // --- Helpers ---
  function isZoneCurrentlyShown(zone, panelId = null) {
    if (effectiveLayout.mode === "mobile") {
      if (zone === "bottom") {
        if (!effectiveLayout.showBottom) return false;
        if (!panelId) return true;
        return mobileActiveBottomPanel === panelId;
      }
      if (!panelId) return mobileActivePanel !== null;
      return mobileActivePanel === panelId;
    }
    if (zone === "left") return effectiveLayout.showLeft;
    if (zone === "right") return effectiveLayout.showRight;
    if (zone === "bottom") return effectiveLayout.showBottom;
    return false;
  }

  function saveScrollPositions() {
    for (const id of DOCK_PANEL_IDS) {
      const pane = paneEls[id];
      if (pane && !pane.hidden && pane.parentNode !== parking) {
        scrollByPanel.set(id, pane.scrollTop);
      }
    }
  }

  function restoreScrollPositions() {
    for (const id of DOCK_PANEL_IDS) {
      const pane = paneEls[id];
      if (pane && !pane.hidden && pane.parentNode !== parking && scrollByPanel.has(id)) {
        pane.scrollTop = scrollByPanel.get(id);
      }
    }
  }

  function measureMetrics() {
    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 1440;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 900;
    const mainRect = main.getBoundingClientRect?.();
    const railRect = nav.getBoundingClientRect?.();
    const mainHeight = mainRect && mainRect.height > 0 ? mainRect.height : Math.max(360, vh - 88);
    const railWidth =
      vw <= 800
        ? 0
        : railRect && railRect.width > 0
          ? railRect.width
          : vw <= 1239
            ? 76
            : layoutState.railCompact
              ? 60
              : 156;
    return {
      viewportWidth: vw,
      mainHeight,
      railWidth,
      lastActiveSideZone,
    };
  }

  function applyEffectiveDimensions(previewOverrides = null) {
    const stateForCalc = previewOverrides
      ? {
          ...layoutState,
          zones: {
            left: {
              ...layoutState.zones.left,
              size: previewOverrides.left ?? layoutState.zones.left.size,
            },
            right: {
              ...layoutState.zones.right,
              size: previewOverrides.right ?? layoutState.zones.right.size,
            },
            bottom: {
              ...layoutState.zones.bottom,
              size: previewOverrides.bottom ?? layoutState.zones.bottom.size,
            },
          },
        }
      : layoutState;

    const prevMode = effectiveLayout.mode;
    const prevShowLeft = effectiveLayout.showLeft;
    const prevShowRight = effectiveLayout.showRight;
    effectiveLayout = computeEffectiveZoneLayout(stateForCalc, measureMetrics());

    const isMobile = effectiveLayout.mode === "mobile";
    doc.body.classList.toggle("dock-mode-mobile", isMobile);
    doc.body.classList.toggle("dock-mode-compact", effectiveLayout.mode === "compact-desktop");

    // In mobile mode, keep active single side panel coherent with open panels.
    if (isMobile) {
      if (mobileActivePanel && !isDockPanelOpen(layoutState, mobileActivePanel)) {
        const fallbackLeft = layoutState.zones.left.groups[0]?.activeTab;
        const fallbackRight = layoutState.zones.right.groups[0]?.activeTab;
        mobileActivePanel = fallbackLeft || fallbackRight || null;
      }
      const mobileLoc = mobileActivePanel ? findDockPanelLocation(layoutState, mobileActivePanel) : null;
      const showMobileSide = Boolean(mobileLoc && (mobileLoc.zone === "left" || mobileLoc.zone === "right"));
      doc.body.classList.toggle("dock-mobile-panel-open", showMobileSide);

      leftZoneEl.hidden = !(showMobileSide && mobileLoc.zone === "left");
      rightZoneEl.hidden = !(showMobileSide && mobileLoc.zone === "right");
      leftSplitterEl.hidden = true;
      rightSplitterEl.hidden = true;
      bottom.hidden = !effectiveLayout.showBottom;
      bottomSplitterEl.hidden = true;
      bottom.style.height = effectiveLayout.showBottom ? `${effectiveLayout.bottomHeight}px` : "";
      leftZoneEl.style.width = "";
      rightZoneEl.style.width = "";
    } else {
      doc.body.classList.remove("dock-mobile-panel-open");
      leftZoneEl.hidden = !effectiveLayout.showLeft;
      leftSplitterEl.hidden = !effectiveLayout.showLeft;
      rightZoneEl.hidden = !effectiveLayout.showRight;
      rightSplitterEl.hidden = !effectiveLayout.showRight;
      bottom.hidden = !effectiveLayout.showBottom;
      bottomSplitterEl.hidden = !effectiveLayout.showBottom;

      if (effectiveLayout.showLeft) {
        leftZoneEl.style.width = `${effectiveLayout.leftWidth}px`;
        leftSplitterEl.setAttribute("aria-valuenow", String(effectiveLayout.leftWidth));
      } else {
        leftZoneEl.style.width = "";
      }

      if (effectiveLayout.showRight) {
        rightZoneEl.style.width = `${effectiveLayout.rightWidth}px`;
        rightSplitterEl.setAttribute("aria-valuenow", String(effectiveLayout.rightWidth));
      } else {
        rightZoneEl.style.width = "";
      }

      if (effectiveLayout.showBottom) {
        bottom.style.height = `${effectiveLayout.bottomHeight}px`;
        bottomSplitterEl.setAttribute("aria-valuenow", String(effectiveLayout.bottomHeight));
      } else {
        bottom.style.height = "";
      }
    }

    if (
      prevMode !== effectiveLayout.mode ||
      prevShowLeft !== effectiveLayout.showLeft ||
      prevShowRight !== effectiveLayout.showRight
    ) {
      syncMobileGroupVisibility();
      syncChromeState();
    }
  }

  function syncMobileGroupVisibility() {
    const isMobile = effectiveLayout.mode === "mobile";
    for (const zone of ["left", "right"]) {
      const groups = zoneEls[zone].querySelectorAll(".dock-group");
      const splitters = zoneEls[zone].querySelectorAll(".dock-group-splitter");
      groups.forEach((gEl, gi) => {
        if (!isMobile) {
          gEl.hidden = false;
        } else {
          const gState = layoutState.zones[zone].groups[gi];
          gEl.hidden = !(gState && gState.tabs.includes(mobileActivePanel));
        }
      });
      splitters.forEach((sEl) => {
        sEl.hidden = isMobile;
      });
    }
    // In mobile mode, keep bottom zone single-group full-width without mutating desktop splits.
    const bottomGroups = zoneEls.bottom.querySelectorAll(".dock-group");
    const bottomSplitters = zoneEls.bottom.querySelectorAll(".dock-group-splitter");
    if (isMobile) {
      const bottomLoc = mobileActiveBottomPanel
        ? findDockPanelLocation(layoutState, mobileActiveBottomPanel)
        : null;
      if (!bottomLoc || bottomLoc.zone !== "bottom") {
        mobileActiveBottomPanel = layoutState.zones.bottom.groups[0]?.activeTab || null;
      }
    }
    bottomGroups.forEach((gEl, gi) => {
      if (!isMobile) {
        gEl.hidden = false;
      } else {
        const gState = layoutState.zones.bottom.groups[gi];
        gEl.hidden = !(gState && gState.tabs.includes(mobileActiveBottomPanel));
      }
    });
    bottomSplitters.forEach((sEl) => {
      sEl.hidden = isMobile;
    });
  }

  function applyGroupRatios(zone, previewGroupIndex = null, previewFirstRatio = null) {
    const groups = layoutState.zones[zone].groups;
    const groupEls = zoneEls[zone].querySelectorAll(".dock-group");
    const splitEls = zoneEls[zone].querySelectorAll(".dock-group-splitter");
    const ratios = groups.map((g) => g.ratio || 1 / Math.max(1, groups.length));
    if (
      previewGroupIndex !== null &&
      previewFirstRatio !== null &&
      previewGroupIndex >= 0 &&
      previewGroupIndex < ratios.length - 1
    ) {
      const pairTotal = ratios[previewGroupIndex] + ratios[previewGroupIndex + 1];
      ratios[previewGroupIndex] = previewFirstRatio;
      ratios[previewGroupIndex + 1] = Math.max(0.05, pairTotal - previewFirstRatio);
    }
    groupEls.forEach((gEl, gi) => {
      const r = ratios[gi] ?? 1;
      gEl.style.flexGrow = String(Math.round(r * 10000) / 10000);
      gEl.style.flexBasis = "0px";
    });
    splitEls.forEach((sEl, bi) => {
      const pct = Math.round((ratios[bi] ?? 0.5) * 100);
      sEl.setAttribute("aria-valuenow", String(pct));
    });
  }

  function renderZoneStructure() {
    closeMenu(false);
    saveScrollPositions();

    // Move all panes temporarily to parking so rebuilding group wrappers preserves every live child.
    for (const id of DOCK_PANEL_IDS) {
      const pane = paneEls[id];
      pane.hidden = true;
      parking.appendChild(pane);
    }
    if (helpButton && helpButton.parentNode !== parking) {
      parking.appendChild(helpButton);
    }

    // Decide which group receives `#closePanel` and `.workbench-head` (unique in document).
    let primaryWorkbenchGroupKey = null;
    for (const zone of ["left", "right", "bottom"]) {
      const groups = layoutState.zones[zone].groups;
      for (let gi = 0; gi < groups.length; gi++) {
        const active = groups[gi].activeTab;
        if (DOCK_PANELS[active]?.workbenchTab) {
          primaryWorkbenchGroupKey = `${zone}:${gi}`;
          break;
        }
      }
      if (primaryWorkbenchGroupKey) break;
    }
    if (!primaryWorkbenchGroupKey && layoutState.zones.left.groups.length > 0) {
      const firstLeftActive = layoutState.zones.left.groups[0].activeTab;
      if (firstLeftActive !== "inspector") {
        primaryWorkbenchGroupKey = "left:0";
      }
    }

    for (const zone of DOCK_ZONES) {
      zoneSplitControllers[zone]?.abort();
      zoneSplitControllers[zone] = new AbortController();
      const zoneSignal = zoneSplitControllers[zone].signal;

      const zoneEl = zoneEls[zone];
      zoneEl.replaceChildren();
      const groups = layoutState.zones[zone].groups;

      groups.forEach((group, groupIndex) => {
        if (groupIndex > 0) {
          const orientation = zone === "bottom" ? "vertical" : "horizontal";
          const boundaryIndex = groupIndex - 1;
          const splitEl = createDockSplitterEl(doc, {
            orientation,
            label:
              zone === "bottom"
                ? `Resize bottom panels split ${boundaryIndex + 1}`
                : `Resize ${zone} panels split ${boundaryIndex + 1}`,
            min: 18,
            max: 82,
            now: Math.round((groups[boundaryIndex].ratio || 0.5) * 100),
          });
          splitEl.classList.add("dock-group-splitter");
          splitEl.dataset.zone = zone;
          splitEl.dataset.boundaryIndex = String(boundaryIndex);
          zoneEl.appendChild(splitEl);

          bindDockSplitter(splitEl, {
            doc,
            win,
            kind: "split",
            zone,
            boundaryIndex,
            orientation,
            getStartValue: () => layoutState.zones[zone].groups[boundaryIndex]?.ratio ?? 0.5,
            getBounds: () => {
              const rect = zoneEl.getBoundingClientRect();
              const gA = layoutState.zones[zone].groups[boundaryIndex];
              const gB = layoutState.zones[zone].groups[boundaryIndex + 1];
              const pairTotal = (gA?.ratio ?? 0.5) + (gB?.ratio ?? 0.5);
              return {
                spanPx: orientation === "vertical" ? rect.width : rect.height,
                pairTotal,
              };
            },
            onPreview: (nextFirstRatio) => {
              applyGroupRatios(zone, boundaryIndex, nextFirstRatio);
            },
            onCommit: (nextFirstRatio) => {
              setState(resizeDockSplit(layoutState, zone, boundaryIndex, nextFirstRatio), {
                persist: true,
                skipStructure: true,
              });
              applyGroupRatios(zone);
            },
            onReset: () => {
              setState(resetDockSplit(layoutState, zone, boundaryIndex), {
                persist: true,
                skipStructure: true,
              });
              applyGroupRatios(zone);
            },
            signal: zoneSignal,
          });
        }

        const groupKey = `${zone}:${groupIndex}`;
        const isPrimaryWb = groupKey === primaryWorkbenchGroupKey;
        const activeId = group.activeTab;
        const activeDef = DOCK_PANELS[activeId];

        const groupEl = createEl(doc, "section", "dock-group panel");
        groupEl.dataset.zone = zone;
        groupEl.dataset.groupIndex = String(groupIndex);
        groupEl.dataset.activePanel = activeId;
        groupEl.setAttribute("aria-label", `${activeDef.title} panel group`);

        const head = createEl(
          doc,
          "div",
          isPrimaryWb ? "panel-head dock-group-head workbench-head" : "panel-head dock-group-head"
        );
        head.dataset.zone = zone;
        head.dataset.groupIndex = String(groupIndex);
        head.dataset.activePanel = activeId;

        const tablist = createEl(doc, "div", "dock-tablist");
        tablist.setAttribute("role", "tablist");
        tablist.setAttribute("aria-label", `${zone} panel tabs`);

        const tabButtons = [];
        group.tabs.forEach((tabId) => {
          const def = DOCK_PANELS[tabId];
          const isActive = tabId === activeId;
          const item = createEl(doc, "div", isActive ? "dock-tab-item is-active" : "dock-tab-item");
          item.dataset.panelId = tabId;

          const tabBtn = createEl(doc, "button", "dock-tab-btn");
          tabBtn.type = "button";
          tabBtn.id = `dockTab-${tabId}`;
          tabBtn.setAttribute("role", "tab");
          tabBtn.setAttribute("aria-selected", String(isActive));
          tabBtn.setAttribute("aria-controls", `dockPane-${tabId}`);
          tabBtn.tabIndex = isActive ? 0 : -1;
          tabBtn.dataset.panelId = tabId;
          tabBtn.title = `${def.title} — Drag tab to move or split`;
          tabBtn.append(
            createEl(doc, "span", "dock-grip", ""),
            dockIcon(doc, def.iconKey, 14),
            createEl(doc, "span", "dock-tab-label", def.title)
          );
          tabBtn.addEventListener("click", () => {
            activatePanelTab(zone, groupIndex, tabId);
          });
          tabButtons.push(tabBtn);

          const tabCloseBtn = createEl(doc, "button", "dock-tab-close", "×");
          tabCloseBtn.type = "button";
          tabCloseBtn.setAttribute("aria-label", `Close ${def.title}`);
          tabCloseBtn.title = `Close ${def.title}`;
          tabCloseBtn.dataset.closePanel = tabId;
          tabCloseBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (tabId === "inspector") {
              dismiss(true);
            } else {
              closePanelById(tabId, { focusFallback: navButtonByPanel[tabId] || graphTab });
            }
          });

          item.append(tabBtn, tabCloseBtn);
          tablist.appendChild(item);
        });

        tablist.addEventListener("keydown", (ev) => {
          const idx = tabButtons.indexOf(ev.target);
          if (idx < 0) return;
          const map = {
            ArrowRight: (idx + 1) % tabButtons.length,
            ArrowLeft: (idx - 1 + tabButtons.length) % tabButtons.length,
            Home: 0,
            End: tabButtons.length - 1,
          };
          if (map[ev.key] === undefined) return;
          ev.preventDefault();
          const targetBtn = tabButtons[map[ev.key]];
          targetBtn.focus();
          targetBtn.click();
        });

        const actions = createEl(doc, "div", "dock-group-actions");

        // Place contextual help `?` button in the primary active workbench group header.
        if (isPrimaryWb && activeDef.workbenchTab && helpButton) {
          const helpText = WORKBENCH_HELP_TEXT[activeId] || "";
          helpButton.setAttribute("aria-label", `Help for ${activeDef.title}`);
          helpButton.setAttribute("data-help", helpText);
          helpButton.setAttribute("aria-description", helpText);
          actions.appendChild(helpButton);
        }

        // Non-drag panel layout menu button (`⋯`)
        const menuBtn = createEl(doc, "button", "dock-menu-btn", "⋯");
        menuBtn.type = "button";
        menuBtn.id = `dockMenu-${zone}-${groupIndex}`;
        menuBtn.setAttribute("aria-haspopup", "menu");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.setAttribute("aria-label", `Layout actions for ${activeDef.title}`);
        menuBtn.title = `Move, split, or reset ${activeDef.title}`;
        menuBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openPanelMenu(menuBtn, activeId, zone, groupIndex);
        });
        actions.appendChild(menuBtn);

        // Close button (preserves #closeInspector and #closePanel IDs cleanly)
        const closeBtn = createEl(doc, "button", "dock-group-close", "Close");
        closeBtn.type = "button";
        if (activeId === "inspector") {
          closeBtn.id = "closeInspector";
          closeBtn.setAttribute("aria-label", "Close inspector");
          closeBtn.addEventListener("click", () => dismiss(true));
        } else {
          if (isPrimaryWb) {
            closeBtn.id = "closePanel";
            closeBtn.setAttribute("aria-label", "Close work panel");
          } else {
            closeBtn.setAttribute("aria-label", `Close ${activeDef.title} panel group`);
          }
          closeBtn.addEventListener("click", () => {
            const fallback =
              zone === "bottom"
                ? activeId === "summary"
                  ? summaryToggle
                  : activityToggle
                : navButtonByPanel[activeId] || graphTab;
            closeGroupByIndex(zone, groupIndex, fallback);
          });
        }
        actions.appendChild(closeBtn);

        head.append(tablist, actions);

        const body = createEl(doc, "div", "dock-group-body");
        group.tabs.forEach((tabId) => {
          const pane = paneEls[tabId];
          pane.hidden = tabId !== activeId;
          pane.setAttribute("aria-labelledby", `dockTab-${tabId}`);
          body.appendChild(pane);
        });

        groupEl.append(head, body);
        zoneEl.appendChild(groupEl);
      });

      applyGroupRatios(zone);
    }

    // Update rail compact visual state
    nav.classList.toggle("compact", Boolean(layoutState.railCompact));
    collapse.setAttribute("aria-expanded", String(!layoutState.railCompact));

    applyEffectiveDimensions();
    syncMobileGroupVisibility();
    syncChromeState();
    restoreScrollPositions();
  }

  function syncChromeState() {
    // Sync nav rail aria-pressed states to reflect open & active panels regardless of zone.
    let anyNavPanelActive = false;
    for (const [panelId, btn] of Object.entries(navButtonByPanel)) {
      const loc = findDockPanelLocation(layoutState, panelId);
      const isVisible = Boolean(
        loc &&
          loc.group.activeTab === panelId &&
          isZoneCurrentlyShown(loc.zone, panelId)
      );
      if (isVisible) anyNavPanelActive = true;
      btn.setAttribute("aria-pressed", String(isVisible));
    }
    graphTab.setAttribute("aria-pressed", String(!anyNavPanelActive));

    // Sync footer toggles (reflects visibility even if Activity/Summary moved to left/right!)
    for (const [panelId, toggleBtn] of [
      ["activity", activityToggle],
      ["summary", summaryToggle],
    ]) {
      const loc = findDockPanelLocation(layoutState, panelId);
      const expanded = Boolean(
        loc &&
          loc.group.activeTab === panelId &&
          isZoneCurrentlyShown(loc.zone, panelId)
      );
      toggleBtn.setAttribute("aria-expanded", String(expanded));
      toggleBtn.setAttribute("aria-controls", `dockPane-${panelId}`);
    }

    // Keep editConnections aria-pressed accurate
    const inspOpen = isInspectorVisible();
    refs.editConnectionsBtn.setAttribute(
      "aria-pressed",
      String(inspOpen && Boolean(doc.getElementById("addConnAgentA")))
    );

    // Notify workbench if Permissions panel is currently visible so matrix renders live.
    if (isPanelVisible("permissions")) {
      options.onPermissionsVisible?.();
    }
  }

  function setState(nextState, { persist = false, skipStructure = false } = {}) {
    layoutState = nextState;
    if (persist) {
      saveDockLayout(storage, layoutState);
    }
    if (!skipStructure) {
      renderZoneStructure();
    } else {
      applyEffectiveDimensions();
      syncChromeState();
    }
  }

  function activatePanelTab(zone, groupIndex, panelId) {
    if (zone === "left" || zone === "right") {
      lastActiveSideZone = zone;
      mobileActivePanel = panelId;
    } else if (zone === "bottom") {
      mobileActiveBottomPanel = panelId;
    }
    setState(setDockActiveTab(layoutState, zone, groupIndex, panelId), { persist: true });
    if (DOCK_PANELS[panelId]?.workbenchTab) {
      options.onWorkbenchPanelActivated?.(panelId);
    } else if (panelId === "permissions") {
      options.onPermissionsVisible?.();
    }
  }

  function openPanelById(panelId, opts = {}) {
    if (!DOCK_PANELS[panelId]) return;
    const next = openDockPanel(layoutState, panelId);
    const loc = findDockPanelLocation(next, panelId);
    if (loc && (loc.zone === "left" || loc.zone === "right")) {
      lastActiveSideZone = loc.zone;
      mobileActivePanel = panelId;
    } else if (loc && loc.zone === "bottom") {
      mobileActiveBottomPanel = panelId;
    }
    const persist = opts.persist !== false;
    setState(next, { persist });
    if (DOCK_PANELS[panelId]?.workbenchTab) {
      options.onWorkbenchPanelActivated?.(panelId);
    } else if (panelId === "permissions") {
      options.onPermissionsVisible?.();
    }
  }

  function closePanelById(panelId, { focusFallback = null, persist = true } = {}) {
    if (!isDockPanelOpen(layoutState, panelId)) return;
    const next = closeDockPanel(layoutState, panelId);
    if (mobileActivePanel === panelId) {
      mobileActivePanel =
        next.zones.left.groups[0]?.activeTab ||
        next.zones.right.groups[0]?.activeTab ||
        null;
    }
    setState(next, { persist });
    if (focusFallback && focusFallback.isConnected) {
      focusFallback.focus();
    }
  }

  function closeGroupByIndex(zone, groupIndex, focusFallback = null) {
    const group = layoutState.zones[zone]?.groups[groupIndex];
    if (!group) return;
    const hadInspector = group.tabs.includes("inspector");
    const next = closeDockGroup(layoutState, zone, groupIndex);
    if (mobileActivePanel && group.tabs.includes(mobileActivePanel)) {
      mobileActivePanel =
        next.zones.left.groups[0]?.activeTab ||
        next.zones.right.groups[0]?.activeTab ||
        null;
    }
    setState(next, { persist: true });
    if (hadInspector) {
      dismiss(false);
    }
    if (focusFallback && focusFallback.isConnected) {
      focusFallback.focus();
    }
  }

  function commitMove(panelId, target) {
    const next = moveDockPanel(layoutState, panelId, target);
    const loc = findDockPanelLocation(next, panelId);
    if (loc && (loc.zone === "left" || loc.zone === "right")) {
      lastActiveSideZone = loc.zone;
      mobileActivePanel = panelId;
    } else if (loc && loc.zone === "bottom") {
      mobileActiveBottomPanel = panelId;
    }
    setState(next, { persist: true });
    if (DOCK_PANELS[panelId]?.workbenchTab) {
      options.onWorkbenchPanelActivated?.(panelId);
    } else if (panelId === "permissions") {
      options.onPermissionsVisible?.();
    }
    const tabBtn = doc.getElementById(`dockTab-${panelId}`);
    tabBtn?.focus?.({ preventScroll: true });
  }

  function resetLayout() {
    closeMenu(false);
    const defaults = createDefaultDockLayout();
    lastActiveSideZone = "left";
    mobileActivePanel = "tasks";
    setState(defaults, { persist: true });
    options.onWorkbenchPanelActivated?.("tasks");
    options.onLayoutReset?.();
  }

  function isInspectorVisible() {
    const loc = findDockPanelLocation(layoutState, "inspector");
    return Boolean(loc && loc.group.activeTab === "inspector" && isZoneCurrentlyShown(loc.zone, "inspector"));
  }

  function isPanelVisible(panelId) {
    const loc = findDockPanelLocation(layoutState, panelId);
    return Boolean(loc && loc.group.activeTab === panelId && isZoneCurrentlyShown(loc.zone, panelId));
  }

  // --- Bind Zone Edge Splitters ---
  bindDockSplitter(leftSplitterEl, {
    doc,
    win,
    kind: "zone",
    zone: "left",
    orientation: "vertical",
    getStartValue: () => effectiveLayout.leftWidth || layoutState.zones.left.size,
    getBounds: () => {
      const m = measureMetrics();
      const rightTaken = effectiveLayout.showRight ? effectiveLayout.rightWidth + 6 : 0;
      const max = Math.min(
        DOCK_ZONE_LIMITS.left.max,
        Math.max(DOCK_ZONE_LIMITS.left.min, m.viewportWidth - m.railWidth - rightTaken - effectiveLayout.minGraphWidth - 6)
      );
      return { min: DOCK_ZONE_LIMITS.left.min, max };
    },
    onPreview: (nextW) => applyEffectiveDimensions({ left: nextW }),
    onCommit: (nextW) => {
      setState(resizeDockZone(layoutState, "left", nextW), { persist: true, skipStructure: true });
    },
    onReset: () => {
      setState(resetDockZoneSize(layoutState, "left"), { persist: true, skipStructure: true });
    },
    signal,
  });

  bindDockSplitter(rightSplitterEl, {
    doc,
    win,
    kind: "zone",
    zone: "right",
    orientation: "vertical",
    getStartValue: () => effectiveLayout.rightWidth || layoutState.zones.right.size,
    getBounds: () => {
      const m = measureMetrics();
      const leftTaken = effectiveLayout.showLeft ? effectiveLayout.leftWidth + 6 : 0;
      const max = Math.min(
        DOCK_ZONE_LIMITS.right.max,
        Math.max(DOCK_ZONE_LIMITS.right.min, m.viewportWidth - m.railWidth - leftTaken - effectiveLayout.minGraphWidth - 6)
      );
      return { min: DOCK_ZONE_LIMITS.right.min, max };
    },
    onPreview: (nextW) => applyEffectiveDimensions({ right: nextW }),
    onCommit: (nextW) => {
      setState(resizeDockZone(layoutState, "right", nextW), { persist: true, skipStructure: true });
    },
    onReset: () => {
      setState(resetDockZoneSize(layoutState, "right"), { persist: true, skipStructure: true });
    },
    signal,
  });

  bindDockSplitter(bottomSplitterEl, {
    doc,
    win,
    kind: "zone",
    zone: "bottom",
    orientation: "horizontal",
    getStartValue: () => effectiveLayout.bottomHeight || layoutState.zones.bottom.size,
    getBounds: () => {
      const m = measureMetrics();
      const max = Math.min(
        DOCK_ZONE_LIMITS.bottom.max,
        Math.max(DOCK_ZONE_LIMITS.bottom.min, m.mainHeight - 200 - 6)
      );
      return { min: DOCK_ZONE_LIMITS.bottom.min, max };
    },
    onPreview: (nextH) => applyEffectiveDimensions({ bottom: nextH }),
    onCommit: (nextH) => {
      setState(resizeDockZone(layoutState, "bottom", nextH), { persist: true, skipStructure: true });
    },
    onReset: () => {
      setState(resetDockZoneSize(layoutState, "bottom"), { persist: true, skipStructure: true });
    },
    signal,
  });

  // --- Bind Drag-and-Drop Docking Controller ---
  const dragController = createDockDragController({
    doc,
    win,
    workspaceEl: workspace,
    canvasEl: canvas,
    zoneEls,
    getState: () => layoutState,
    getMode: () => effectiveLayout.mode,
    onDrop: (panelId, target) => commitMove(panelId, target),
    signal,
  });

  // --- Responsive ResizeObserver (coalesced via rAF, loop-safe) ---
  const scheduleMeasure = () => {
    if (sizeRafId !== null) return;
    const run = () => {
      sizeRafId = null;
      const m = measureMetrics();
      const key = `${Math.round(m.viewportWidth)}x${Math.round(m.mainHeight)}x${Math.round(m.railWidth)}`;
      if (key === lastMeasuredKey) return;
      lastMeasuredKey = key;
      applyEffectiveDimensions();
    };
    if (typeof win?.requestAnimationFrame === "function") {
      sizeRafId = win.requestAnimationFrame(run);
    } else {
      run();
    }
  };

  let resizeObserver = null;
  if (typeof win?.ResizeObserver === "function") {
    resizeObserver = new win.ResizeObserver(() => scheduleMeasure());
    resizeObserver.observe(main);
  }
  win?.addEventListener("resize", scheduleMeasure, { signal });

  // --- Keyboard Escape handling ---
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || doc.querySelector("dialog[open]")) return;
      if (dragController.active) return;
      if (!menuEl.hidden) {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      const bottomOpen = layoutState.zones.bottom.groups.length > 0;
      if (bottomOpen && (bottom.contains(event.target) || dock.contains(event.target))) {
        const activeBottomId = layoutState.zones.bottom.groups[0]?.activeTab;
        const fallback = activeBottomId === "summary" ? summaryToggle : activityToggle;
        setState(closeDockZone(layoutState, "bottom"), { persist: true });
        fallback.focus();
      } else if (isInspectorVisible()) {
        dismiss(true);
      } else if (layoutState.zones.left.groups.length > 0 && effectiveLayout.showLeft) {
        const activeLeftId = layoutState.zones.left.groups[0]?.activeTab;
        closeGroupByIndex("left", 0, navButtonByPanel[activeLeftId] || graphTab);
      } else if (bottomOpen) {
        setState(closeDockZone(layoutState, "bottom"), { persist: true });
      }
    },
    { signal }
  );

  // Initial render
  renderZoneStructure();

  function remember() {
    const el = doc.activeElement;
    if (!paneEls.inspector.contains(el)) {
      inspectorOrigin = el === doc.body ? null : el;
    }
  }

  function hideInspector(restore = false) {
    if (isDockPanelOpen(layoutState, "inspector")) {
      closePanelById("inspector", { persist: true });
    }
    refs.editConnectionsBtn.setAttribute("aria-pressed", "false");
    if (restore) {
      const target = (inspectorOrigin?.id && doc.getElementById(inspectorOrigin.id)) || inspectorOrigin;
      const activeNav = views.find((b) => b.getAttribute("aria-pressed") === "true");
      (target?.getClientRects?.().length ? target : activeNav || graphTab).focus();
    }
  }

  return {
    sync: syncChromeState,
    remember,
    hideInspector,
    resetLayout,
    getState: () => layoutState,
    getEffectiveLayout: () => ({ ...effectiveLayout }),
    get inspecting() {
      return isInspectorVisible();
    },
    isPanelVisible,
    isPanelOpen: (id) => isDockPanelOpen(layoutState, id),
    findPanel: (id) => findDockPanelLocation(layoutState, id),
    movePanel: (panelId, target) => commitMove(panelId, target),
    openPanel: (panelId, opts) => openPanelById(panelId, opts),
    closePanel: (panelId, opts) => closePanelById(panelId, opts),
    showInspector() {
      openPanelById("inspector", { persist: true });
      refs.editConnectionsBtn.setAttribute("aria-pressed", String(Boolean(doc.getElementById("addConnAgentA"))));
    },
    showPanel(tab) {
      if (!tab) {
        // Focus Graph: on mobile, return cleanly to full graph canvas without altering desktop prefs.
        if (effectiveLayout.mode === "mobile") {
          mobileActivePanel = null;
          applyEffectiveDimensions();
          syncMobileGroupVisibility();
          syncChromeState();
        }
        return;
      }
      openPanelById(tab, { persist: true });
    },
    focusGraph() {
      if (effectiveLayout.mode === "mobile") {
        mobileActivePanel = null;
        applyEffectiveDimensions();
        syncMobileGroupVisibility();
        syncChromeState();
      }
      refs.graphViewEl?.focus?.({ preventScroll: true });
    },
    dispose() {
      if (sizeRafId !== null && typeof win?.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(sizeRafId);
      }
      resizeObserver?.disconnect();
      for (const z of DOCK_ZONES) {
        zoneSplitControllers[z]?.abort();
      }
      dragController.dispose();
      menuEl.remove();
      parking.remove();
      controller.abort();
    },
  };
}

/**
 * Shared safe clipboard utility. Only writes explicitly supplied output strings
 * and gracefully reports unavailability or denial without throwing.
 */
export async function copyTextToClipboard(doc, output) {
  if (typeof output !== "string") return false;
  const clipboard = doc?.defaultView?.navigator?.clipboard;
  if (!clipboard || typeof clipboard.writeText !== "function") {
    return false;
  }
  try {
    await clipboard.writeText(output);
    return true;
  } catch {
    return false;
  }
}

export function appendResultCopy(doc, body, output, options = {}) {
  if (typeof output !== "string") return null;
  const copy = createEl(doc, "button", "", options.label || "Copy result");
  copy.type = "button";
  copy.id = options.id || "copyResult";
  const message = createEl(doc, "span", "small");
  message.setAttribute("role", "status");
  const row = createEl(doc, "div", "inspector-actions");
  row.append(copy, message);
  body.append(row);

  const showManualFallback = () => {
    message.textContent = "Clipboard unavailable. Select and copy the result manually.";
    let field = row.querySelector("textarea");
    if (!field) {
      field = createEl(doc, "textarea");
      field.readOnly = true;
      field.setAttribute("aria-label", "Result for manual copying");
      field.value = output;
      row.append(field);
    }
    field.focus?.();
    field.select?.();
  };

  copy.addEventListener("click", async () => {
    const ok = await copyTextToClipboard(doc, output);
    if (!row.isConnected && row.parentNode == null) return;
    if (ok) {
      message.textContent = "Result copied.";
    } else {
      showManualFallback();
    }
  });

  return { row, button: copy, message, showManualFallback };
}
