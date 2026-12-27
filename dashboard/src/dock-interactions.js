/**
 * Pointer and keyboard interaction controllers for dockable panel drag-and-drop
 * and resizable zone/group splitters.
 *
 * Uses frame-scheduled updates, pointer capture, strict cancellation on Escape /
 * blur / pointercancel / resize, and never triggers graph gestures or synchronous
 * storage writes during pointer movement.
 */

import { createEl } from "./dom-utils.js";
import {
  DOCK_MAX_GROUPS_PER_ZONE,
  DOCK_MIN_GROUP_RATIO,
  DOCK_PANELS,
  DOCK_ZONE_LIMITS,
  clampDockZoneSize,
  findDockPanelLocation,
} from "./dock-layout-model.js";

const DOCK_DRAG_THRESHOLD_PX = 6;
const DOCK_EDGE_STRIP_W = 76;
const DOCK_EDGE_STRIP_H = 64;

function pointInRect(x, y, rect) {
  return (
    rect &&
    rect.width > 0 &&
    rect.height > 0 &&
    x >= rect.left &&
    x <= rect.right &&
    y >= rect.top &&
    y <= rect.bottom
  );
}

/**
 * Computes the eligible docking target under `(clientX, clientY)` given live
 * DOM containers and current layout state. Returns `null` when over an invalid
 * drop region (such as the central graph body or outside the workspace).
 */
export function resolveDockDropTarget({
  clientX,
  clientY,
  panelId,
  state,
  workspaceRect,
  canvasRect,
  zoneEls,
}) {
  if (!workspaceRect || workspaceRect.width <= 0 || workspaceRect.height <= 0) {
    return null;
  }

  const src = findDockPanelLocation(state, panelId);

  // 1. Check existing visible dock groups first (tab bar insertion or body split/tab).
  for (const zone of ["left", "right", "bottom"]) {
    const zoneEl = zoneEls[zone];
    if (!zoneEl || zoneEl.hidden) continue;
    const groups = zoneEl.querySelectorAll(".dock-group");
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const groupEl = groups[groupIndex];
      const gRect = groupEl.getBoundingClientRect();
      if (!pointInRect(clientX, clientY, gRect)) continue;

      const groupState = state.zones[zone]?.groups[groupIndex];
      if (!groupState) continue;

      const isSameGroup = Boolean(src && src.zone === zone && src.groupIndex === groupIndex);
      const isSoloSelf = isSameGroup && groupState.tabs.length === 1;

      const headEl = groupEl.querySelector(".dock-group-head");
      const headRect = headEl?.getBoundingClientRect();

      // 1a. Tab bar: insert or reorder tabs cleanly.
      if (pointInRect(clientX, clientY, headRect)) {
        const tabItems = Array.from(groupEl.querySelectorAll(".dock-tab-item"));
        let insertIndex = tabItems.length;
        let lineX = headRect.left + 8;
        if (tabItems.length > 0) {
          lineX = tabItems[tabItems.length - 1].getBoundingClientRect().right;
          for (let i = 0; i < tabItems.length; i++) {
            const tr = tabItems[i].getBoundingClientRect();
            const midX = tr.left + tr.width / 2;
            if (clientX < midX) {
              insertIndex = i;
              lineX = tr.left;
              break;
            }
          }
        }
        // Dropping a solo tab onto its own tab bar is a clean no-op.
        if (isSoloSelf) return null;
        return {
          kind: "tab",
          zone,
          groupIndex,
          insertIndex,
          label: isSameGroup ? "Reorder tab" : `Add tab in ${zone}`,
          previewRect: {
            left: headRect.left,
            top: headRect.top,
            width: headRect.width,
            height: headRect.height,
          },
          insertLineRect: {
            left: Math.max(headRect.left + 2, Math.min(lineX - 1, headRect.right - 4)),
            top: headRect.top + 4,
            width: 3,
            height: Math.max(16, headRect.height - 8),
          },
        };
      }

      // 1b. Group body: edge bands split; center groups as a tab.
      const bodyEl = groupEl.querySelector(".dock-group-body");
      const bRect = bodyEl?.getBoundingClientRect() || gRect;
      const canSplitZone =
        !isSoloSelf &&
        (state.zones[zone].groups.length < DOCK_MAX_GROUPS_PER_ZONE ||
          (src && src.zone === zone && state.zones[src.zone].groups[src.groupIndex].tabs.length === 1));

      if (zone === "bottom") {
        const relX = (clientX - bRect.left) / Math.max(1, bRect.width);
        if (canSplitZone && relX < 0.28) {
          return {
            kind: "split",
            zone: "bottom",
            groupIndex,
            position: "before",
            label: "Split left",
            previewRect: {
              left: gRect.left,
              top: gRect.top,
              width: Math.round(gRect.width * 0.5),
              height: gRect.height,
            },
          };
        }
        if (canSplitZone && relX > 0.72) {
          return {
            kind: "split",
            zone: "bottom",
            groupIndex,
            position: "after",
            label: "Split right",
            previewRect: {
              left: Math.round(gRect.left + gRect.width * 0.5),
              top: gRect.top,
              width: Math.round(gRect.width * 0.5),
              height: gRect.height,
            },
          };
        }
      } else {
        const relY = (clientY - bRect.top) / Math.max(1, bRect.height);
        if (canSplitZone && relY < 0.28) {
          return {
            kind: "split",
            zone,
            groupIndex,
            position: "before",
            label: "Split above",
            previewRect: {
              left: gRect.left,
              top: gRect.top,
              width: gRect.width,
              height: Math.round(gRect.height * 0.5),
            },
          };
        }
        if (canSplitZone && relY > 0.72) {
          return {
            kind: "split",
            zone,
            groupIndex,
            position: "after",
            label: "Split below",
            previewRect: {
              left: gRect.left,
              top: Math.round(gRect.top + gRect.height * 0.5),
              width: gRect.width,
              height: Math.round(gRect.height * 0.5),
            },
          };
        }
      }

      if (isSameGroup) return null;
      return {
        kind: "tab",
        zone,
        groupIndex,
        insertIndex: groupState.tabs.length,
        label: `Group as tab (${zone})`,
        previewRect: {
          left: gRect.left,
          top: gRect.top,
          width: gRect.width,
          height: gRect.height,
        },
      };
    }
  }

  // 2. Check edge docking strips along the central canvas for empty zones.
  const refRect = canvasRect && canvasRect.width > 0 ? canvasRect : workspaceRect;
  if (pointInRect(clientX, clientY, refRect)) {
    const distLeft = clientX - refRect.left;
    const distRight = refRect.right - clientX;
    const distBottom = refRect.bottom - clientY;

    const leftEmpty = state.zones.left.groups.length === 0;
    const rightEmpty = state.zones.right.groups.length === 0;
    const bottomEmpty = state.zones.bottom.groups.length === 0;

    const candidates = [];
    if (leftEmpty && distLeft <= DOCK_EDGE_STRIP_W) {
      const previewW = Math.min(Math.round(refRect.width * 0.34), Math.max(200, state.zones.left.size));
      candidates.push({
        dist: distLeft,
        target: {
          kind: "zone",
          zone: "left",
          label: "Dock left",
          previewRect: {
            left: refRect.left,
            top: refRect.top,
            width: previewW,
            height: refRect.height,
          },
        },
      });
    }
    if (rightEmpty && distRight <= DOCK_EDGE_STRIP_W) {
      const previewW = Math.min(Math.round(refRect.width * 0.34), Math.max(200, state.zones.right.size));
      candidates.push({
        dist: distRight,
        target: {
          kind: "zone",
          zone: "right",
          label: "Dock right",
          previewRect: {
            left: refRect.right - previewW,
            top: refRect.top,
            width: previewW,
            height: refRect.height,
          },
        },
      });
    }
    if (bottomEmpty && distBottom <= DOCK_EDGE_STRIP_H) {
      const previewH = Math.min(Math.round(refRect.height * 0.38), Math.max(140, state.zones.bottom.size));
      candidates.push({
        dist: distBottom,
        target: {
          kind: "zone",
          zone: "bottom",
          label: "Dock bottom",
          previewRect: {
            left: workspaceRect.left,
            top: refRect.bottom - previewH,
            width: workspaceRect.width,
            height: previewH,
          },
        },
      });
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      return candidates[0].target;
    }
  }

  return null;
}

/**
 * Manages drag-and-drop docking for panel tabs and headers.
 */
export function createDockDragController({
  doc,
  win,
  workspaceEl,
  canvasEl,
  zoneEls,
  getState,
  getMode,
  onDrop,
  signal,
}) {
  const ghost = createEl(doc, "div", "dock-drag-ghost");
  ghost.hidden = true;
  ghost.setAttribute("aria-hidden", "true");
  const ghostTitle = createEl(doc, "span", "dock-drag-ghost-title");
  const ghostHint = createEl(doc, "span", "dock-drag-ghost-hint small muted");
  ghost.append(ghostTitle, ghostHint);

  const preview = createEl(doc, "div", "dock-drop-preview");
  preview.hidden = true;
  preview.setAttribute("aria-hidden", "true");
  const previewLabel = createEl(doc, "span", "dock-drop-preview-label");
  preview.appendChild(previewLabel);

  const insertLine = createEl(doc, "div", "dock-tab-insert-line");
  insertLine.hidden = true;
  insertLine.setAttribute("aria-hidden", "true");

  // Subtle edge target hints shown while dragging when a zone is empty.
  const edgeOverlay = createEl(doc, "div", "dock-edge-hints");
  edgeOverlay.hidden = true;
  edgeOverlay.setAttribute("aria-hidden", "true");
  const edgeHintEls = {
    left: createEl(doc, "div", "dock-edge-hint dock-edge-hint-left", "Left"),
    right: createEl(doc, "div", "dock-edge-hint dock-edge-hint-right", "Right"),
    bottom: createEl(doc, "div", "dock-edge-hint dock-edge-hint-bottom", "Bottom"),
  };
  edgeOverlay.append(edgeHintEls.left, edgeHintEls.right, edgeHintEls.bottom);

  doc.body.append(edgeOverlay, preview, insertLine, ghost);

  let session = null;
  let rafId = null;
  let suppressClickUntil = 0;
  let suppressClickEl = null;

  const cancelFrame = () => {
    if (rafId !== null && typeof win?.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
  };

  const hideOverlays = () => {
    ghost.hidden = true;
    preview.hidden = true;
    insertLine.hidden = true;
    edgeOverlay.hidden = true;
    doc.body.classList.remove("dock-dragging");
  };

  const positionEdgeHints = () => {
    const state = getState();
    const refRect = canvasEl?.getBoundingClientRect();
    const wsRect = workspaceEl?.getBoundingClientRect();
    if (!refRect || !wsRect || refRect.width <= 0 || refRect.height <= 0) {
      edgeOverlay.hidden = true;
      return;
    }
    const leftEmpty = state.zones.left.groups.length === 0;
    const rightEmpty = state.zones.right.groups.length === 0;
    const bottomEmpty = state.zones.bottom.groups.length === 0;
    if (!leftEmpty && !rightEmpty && !bottomEmpty) {
      edgeOverlay.hidden = true;
      return;
    }
    edgeOverlay.hidden = false;

    edgeHintEls.left.hidden = !leftEmpty;
    if (leftEmpty) {
      edgeHintEls.left.style.left = `${Math.round(refRect.left + 6)}px`;
      edgeHintEls.left.style.top = `${Math.round(refRect.top + 8)}px`;
      edgeHintEls.left.style.height = `${Math.max(40, Math.round(refRect.height - 16))}px`;
    }

    edgeHintEls.right.hidden = !rightEmpty;
    if (rightEmpty) {
      edgeHintEls.right.style.left = `${Math.round(refRect.right - 46)}px`;
      edgeHintEls.right.style.top = `${Math.round(refRect.top + 8)}px`;
      edgeHintEls.right.style.height = `${Math.max(40, Math.round(refRect.height - 16))}px`;
    }

    edgeHintEls.bottom.hidden = !bottomEmpty;
    if (bottomEmpty) {
      edgeHintEls.bottom.style.left = `${Math.round(refRect.left + 48)}px`;
      edgeHintEls.bottom.style.top = `${Math.round(refRect.bottom - 42)}px`;
      edgeHintEls.bottom.style.width = `${Math.max(80, Math.round(refRect.width - 96))}px`;
    }
  };

  const renderFrame = () => {
    rafId = null;
    if (!session || !session.active) return;

    const { clientX, clientY, panelId } = session;
    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 1440;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 900;
    const ghostW = ghost.offsetWidth || 168;
    const ghostH = ghost.offsetHeight || 46;
    const x = Math.round(Math.max(8, Math.min(clientX + 14, vw - ghostW - 8)));
    const y = Math.round(Math.max(8, Math.min(clientY + 14, vh - ghostH - 8)));
    ghost.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    const target = resolveDockDropTarget({
      clientX,
      clientY,
      panelId,
      state: getState(),
      workspaceRect: workspaceEl?.getBoundingClientRect(),
      canvasRect: canvasEl?.getBoundingClientRect(),
      zoneEls,
    });
    session.target = target;

    if (target) {
      ghostHint.textContent = target.label;
      preview.hidden = false;
      preview.dataset.dropKind = target.kind;
      preview.style.left = `${Math.round(target.previewRect.left)}px`;
      preview.style.top = `${Math.round(target.previewRect.top)}px`;
      preview.style.width = `${Math.max(4, Math.round(target.previewRect.width))}px`;
      preview.style.height = `${Math.max(4, Math.round(target.previewRect.height))}px`;
      previewLabel.textContent = target.label;

      if (target.insertLineRect) {
        insertLine.hidden = false;
        insertLine.style.left = `${Math.round(target.insertLineRect.left)}px`;
        insertLine.style.top = `${Math.round(target.insertLineRect.top)}px`;
        insertLine.style.width = `${Math.round(target.insertLineRect.width)}px`;
        insertLine.style.height = `${Math.round(target.insertLineRect.height)}px`;
      } else {
        insertLine.hidden = true;
      }

      for (const z of ["left", "right", "bottom"]) {
        edgeHintEls[z].classList.toggle("is-hot", target.kind === "zone" && target.zone === z);
      }
    } else {
      ghostHint.textContent = "Drop on a dock zone or tab bar";
      preview.hidden = true;
      insertLine.hidden = true;
      for (const z of ["left", "right", "bottom"]) {
        edgeHintEls[z].classList.remove("is-hot");
      }
    }
  };

  const scheduleRender = () => {
    if (rafId !== null) return;
    if (typeof win?.requestAnimationFrame === "function") {
      rafId = win.requestAnimationFrame(renderFrame);
    } else {
      renderFrame();
    }
  };

  const cleanup = () => {
    cancelFrame();
    if (session?.captureEl && typeof session.captureEl.releasePointerCapture === "function") {
      try {
        session.captureEl.releasePointerCapture(session.pointerId);
      } catch {
        // Ignore if capture was already released.
      }
    }
    session = null;
    hideOverlays();
  };

  const cancel = () => {
    if (!session) return;
    if (session.active) {
      suppressClickEl = session.captureEl;
      suppressClickUntil = Date.now() + 250;
    }
    cleanup();
  };

  const onPointerDown = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (getMode() === "mobile") return;
    if (session) cancel();

    const targetEl = ev.target;
    if (!targetEl || typeof targetEl.closest !== "function") return;
    if (
      targetEl.closest(
        ".dock-tab-close, .dock-menu-btn, .context-help, #closePanel, #closeInspector, .dock-group-close, input, select, textarea"
      )
    ) {
      return;
    }

    const tabBtn = targetEl.closest(".dock-tab-btn[data-panel-id]");
    const head = !tabBtn ? targetEl.closest(".dock-group-head[data-active-panel]") : null;
    const handle = tabBtn || head;
    if (!handle) return;

    const panelId = tabBtn ? tabBtn.dataset.panelId : head.dataset.activePanel;
    if (!panelId || !DOCK_PANELS[panelId]) return;

    session = {
      panelId,
      pointerId: ev.pointerId ?? 0,
      startX: ev.clientX,
      startY: ev.clientY,
      clientX: ev.clientX,
      clientY: ev.clientY,
      active: false,
      target: null,
      captureEl: handle,
    };
  };

  const onPointerMove = (ev) => {
    if (!session) return;
    if (ev.pointerId !== undefined && ev.pointerId !== session.pointerId) return;

    session.clientX = ev.clientX;
    session.clientY = ev.clientY;

    if (!session.active) {
      const dist = Math.hypot(ev.clientX - session.startX, ev.clientY - session.startY);
      if (dist < DOCK_DRAG_THRESHOLD_PX) return;

      session.active = true;
      doc.body.classList.add("dock-dragging");
      ghostTitle.textContent = DOCK_PANELS[session.panelId].title;
      ghostHint.textContent = "Drop on a dock zone or tab bar";
      ghost.hidden = false;
      positionEdgeHints();
      if (typeof session.captureEl?.setPointerCapture === "function") {
        try {
          session.captureEl.setPointerCapture(session.pointerId);
        } catch {
          // Ignore pointer capture errors in synthetic event tests.
        }
      }
      // Run immediately so synchronous test drags observe the drop preview without waiting a frame.
      renderFrame();
      return;
    }

    if (typeof ev.preventDefault === "function") ev.preventDefault();
    scheduleRender();
  };

  const onPointerUp = (ev) => {
    if (!session) return;
    if (ev.pointerId !== undefined && ev.pointerId !== session.pointerId) return;

    if (!session.active) {
      cleanup();
      return;
    }

    // Re-evaluate final drop target at release coordinates for accuracy.
    session.clientX = ev.clientX;
    session.clientY = ev.clientY;
    const finalTarget = resolveDockDropTarget({
      clientX: ev.clientX,
      clientY: ev.clientY,
      panelId: session.panelId,
      state: getState(),
      workspaceRect: workspaceEl?.getBoundingClientRect(),
      canvasRect: canvasEl?.getBoundingClientRect(),
      zoneEls,
    });
    const panelId = session.panelId;
    suppressClickEl = session.captureEl;
    suppressClickUntil = Date.now() + 250;
    cleanup();

    if (finalTarget) {
      onDrop(panelId, finalTarget);
    }
  };

  const onKeyDown = (ev) => {
    if (ev.key === "Escape" && session?.active) {
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    }
  };

  const onClickCapture = (ev) => {
    if (
      suppressClickEl &&
      Date.now() < suppressClickUntil &&
      (ev.target === suppressClickEl || suppressClickEl.contains?.(ev.target))
    ) {
      suppressClickEl = null;
      ev.preventDefault();
      ev.stopPropagation();
    }
  };

  doc.addEventListener("pointerdown", onPointerDown, { signal });
  doc.addEventListener("pointermove", onPointerMove, { signal });
  doc.addEventListener("pointerup", onPointerUp, { signal });
  doc.addEventListener("pointercancel", cancel, { signal });
  doc.addEventListener("lostpointercapture", cancel, { signal });
  doc.addEventListener("keydown", onKeyDown, { capture: true, signal });
  doc.addEventListener("click", onClickCapture, { capture: true, signal });
  win?.addEventListener("blur", cancel, { signal });
  win?.addEventListener("resize", cancel, { signal });

  return {
    get active() {
      return Boolean(session?.active);
    },
    cancel,
    dispose() {
      cancel();
      edgeOverlay.remove();
      preview.remove();
      insertLine.remove();
      ghost.remove();
    },
  };
}

/**
 * Attaches pointer, double-click, and keyboard resizing to a `role="separator"` element.
 */
export function bindDockSplitter(splitterEl, config) {
  const {
    doc,
    win,
    kind,
    zone,
    boundaryIndex = 0,
    orientation,
    getStartValue,
    getBounds,
    onPreview,
    onCommit,
    onReset,
    signal,
  } = config;

  let activeResize = null;
  let rafId = null;

  const cancelFrame = () => {
    if (rafId !== null && typeof win?.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
  };

  const stop = (revert) => {
    if (!activeResize) return;
    cancelFrame();
    const { startValue, lastValue, pointerId } = activeResize;
    activeResize = null;
    doc.body.classList.remove("dock-resizing");
    splitterEl.classList.remove("is-active");
    if (typeof splitterEl.releasePointerCapture === "function") {
      try {
        splitterEl.releasePointerCapture(pointerId);
      } catch {
        // Ignore already released capture.
      }
    }
    if (revert) {
      onPreview(startValue);
    } else {
      onCommit(lastValue);
    }
  };

  const computeNext = (ev) => {
    if (!activeResize) return 0;
    const { startX, startY, startValue, bounds } = activeResize;
    if (kind === "zone") {
      let delta = 0;
      if (zone === "left") delta = ev.clientX - startX;
      else if (zone === "right") delta = startX - ev.clientX;
      else if (zone === "bottom") delta = startY - ev.clientY;
      const limits = DOCK_ZONE_LIMITS[zone];
      const max = bounds?.max ?? limits.max;
      const min = bounds?.min ?? limits.min;
      return Math.round(Math.max(min, Math.min(max, startValue + delta)));
    }
    // Internal split ratio adjustment
    const span = Math.max(1, bounds?.spanPx ?? 300);
    const deltaPx = orientation === "vertical" ? ev.clientX - startX : ev.clientY - startY;
    const deltaRatio = deltaPx / span;
    const pairTotal = bounds?.pairTotal ?? 1;
    const minR = Math.min(DOCK_MIN_GROUP_RATIO, pairTotal / 2);
    return Math.max(minR, Math.min(pairTotal - minR, startValue + deltaRatio));
  };

  const onPointerDown = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();

    const startValue = getStartValue();
    const bounds = getBounds();
    const pid = ev.pointerId ?? 0;

    activeResize = {
      pointerId: pid,
      startX: ev.clientX,
      startY: ev.clientY,
      startValue,
      lastValue: startValue,
      bounds,
    };

    doc.body.classList.add("dock-resizing");
    splitterEl.classList.add("is-active");
    if (typeof splitterEl.setPointerCapture === "function") {
      try {
        splitterEl.setPointerCapture(pid);
      } catch {
        // Ignore in headless/synthetic harnesses.
      }
    }
  };

  const onPointerMove = (ev) => {
    if (!activeResize) return;
    if (ev.pointerId !== undefined && ev.pointerId !== activeResize.pointerId) return;
    ev.preventDefault();
    activeResize.lastValue = computeNext(ev);

    if (rafId === null) {
      if (typeof win?.requestAnimationFrame === "function") {
        rafId = win.requestAnimationFrame(() => {
          rafId = null;
          if (activeResize) onPreview(activeResize.lastValue);
        });
      } else {
        onPreview(activeResize.lastValue);
      }
    }
  };

  const onPointerUp = (ev) => {
    if (!activeResize) return;
    if (ev.pointerId !== undefined && ev.pointerId !== activeResize.pointerId) return;
    activeResize.lastValue = computeNext(ev);
    stop(false);
  };

  const onCancel = () => stop(true);

  const onKeyDown = (ev) => {
    if (ev.key === "Escape" && activeResize) {
      ev.preventDefault();
      ev.stopPropagation();
      stop(true);
      return;
    }
    if (ev.target !== splitterEl) return;

    const cur = getStartValue();
    const bounds = getBounds();

    if (ev.key === "Enter" || ev.key === "0") {
      ev.preventDefault();
      onReset();
      return;
    }

    if (kind === "zone") {
      const step = ev.shiftKey ? 48 : 16;
      const limits = DOCK_ZONE_LIMITS[zone];
      const min = bounds?.min ?? limits.min;
      const max = bounds?.max ?? limits.max;
      let next = null;

      if (zone === "left") {
        if (ev.key === "ArrowRight") next = cur + step;
        else if (ev.key === "ArrowLeft") next = cur - step;
      } else if (zone === "right") {
        if (ev.key === "ArrowLeft") next = cur + step;
        else if (ev.key === "ArrowRight") next = cur - step;
      } else if (zone === "bottom") {
        if (ev.key === "ArrowUp") next = cur + step;
        else if (ev.key === "ArrowDown") next = cur - step;
      }

      if (ev.key === "Home") next = min;
      else if (ev.key === "End") next = max;

      if (next !== null) {
        ev.preventDefault();
        onCommit(clampDockZoneSize(zone, Math.max(min, Math.min(max, next))));
      }
      return;
    }

    // Internal split keyboard resizing
    const step = ev.shiftKey ? 0.12 : 0.05;
    const pairTotal = bounds?.pairTotal ?? 1;
    const minR = Math.min(DOCK_MIN_GROUP_RATIO, pairTotal / 2);
    let next = null;
    if (orientation === "vertical") {
      if (ev.key === "ArrowRight") next = cur + step;
      else if (ev.key === "ArrowLeft") next = cur - step;
    } else {
      if (ev.key === "ArrowDown") next = cur + step;
      else if (ev.key === "ArrowUp") next = cur - step;
    }
    if (ev.key === "Home") next = minR;
    else if (ev.key === "End") next = pairTotal - minR;

    if (next !== null) {
      ev.preventDefault();
      onCommit(Math.max(minR, Math.min(pairTotal - minR, next)));
    }
  };

  splitterEl.addEventListener("pointerdown", onPointerDown, { signal });
  splitterEl.addEventListener("dblclick", (ev) => {
    ev.preventDefault();
    onReset();
  }, { signal });
  splitterEl.addEventListener("keydown", onKeyDown, { signal });
  doc.addEventListener("pointermove", onPointerMove, { signal });
  doc.addEventListener("pointerup", onPointerUp, { signal });
  doc.addEventListener("pointercancel", onCancel, { signal });
  doc.addEventListener("lostpointercapture", onCancel, { signal });
  doc.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && activeResize) {
      ev.preventDefault();
      ev.stopPropagation();
      stop(true);
    }
  }, { capture: true, signal });
  win?.addEventListener("blur", onCancel, { signal });
}
