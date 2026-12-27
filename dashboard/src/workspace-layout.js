import { createEl, createSvgEl } from "./dom-utils.js";

const navigationPaths = {
  graphTab: "M4 5h5v5H4zM15 14h5v5h-5zM9 8h9v6M6 10v7h9",
  tasks: "M9 6h11M9 12h11M9 18h11M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2",
  agents: "M4 6h16v13H4zM12 3v3M9 11v2m6-2v2M9 16h6M2 11v3m20-3v3",
  context: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h6",
  matrixTab: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5",
  efficiency: "M3 20h18M6 16v-5m6 5V4m6 12V8",
  rail: "M3 4h18v16H3zM9 4v16",
  activity: "M4 12h3l2.5-6 3.5 12 2.5-6H20",
  summary: "M4 5h16M4 10h10M4 15h13M4 20h7",
};

function icon(doc, key) {
  const svg = createSvgEl(doc, "svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
  svg.appendChild(createSvgEl(doc, "path", { d: navigationPaths[key] }));
  return svg;
}

// Reuse the shared dashboard controls without changing the local runtime's layout.
export function mountWorkspaceLayout(doc, refs, tabs, guideToggle, dismiss) {
  const { mainEl: main, workspaceEl: workspace, graphTab, matrixTab } = refs;
  const inspector = workspace.querySelector(".inspector");
  const deck = doc.getElementById("webWorkbenchPanel");
  const canvas = workspace.querySelector(".network-panel");
  const footer = main.querySelector("footer");
  const bottom = main.querySelector(".bottom");
  const feedback = doc.getElementById("wbFeedback");
  const controller = new AbortController();
  const { signal } = controller;
  doc.body.classList.add("web");
  const button = (parent, id, label, action) => {
    const b = createEl(doc, "button", "", label);
    b.type = "button";
    b.id = id;
    b.addEventListener("click", action, { signal });
    parent.append(b);
    return b;
  };
  doc.querySelector(".topright").append(guideToggle, refs.resetBtn);
  main.insertBefore(feedback, workspace);
  const nav = createEl(doc, "nav", "rail");
  nav.setAttribute("aria-label", "Workspace views");
  workspace.prepend(nav);
  const collapse = button(nav, "railToggle", "", () => {
    const compact = nav.classList.toggle("compact");
    collapse.setAttribute("aria-expanded", String(!compact));
  });
  collapse.setAttribute("aria-label", "Toggle navigation labels");
  collapse.setAttribute("aria-expanded", "true");
  collapse.dataset.help = "Toggle navigation labels";
  collapse.append(icon(doc, "rail"), createEl(doc, "span", "", "Views"));
  const views = [graphTab, tabs.tasks, tabs.agents, tabs.context, matrixTab, tabs.efficiency];
  for (const view of views) {
    const key = view.dataset.wbTab || view.id;
    const label = view.textContent;
    view.setAttribute("aria-label", label);
    view.dataset.help = label;
    view.dataset.short = ({ context: "Context", matrixTab: "Policy", efficiency: "Reuse" })[key] || label;
    view.replaceChildren(icon(doc, key), createEl(doc, "span", "", label));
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

  const deckHead = deck.querySelector(".panel-head");
  deckHead.querySelector(".tabs").remove();
  const heading = createEl(doc, "h2");
  deckHead.prepend(heading);
  const activeTab = () => views.find((b) => b.dataset.wbTab && b.getAttribute("aria-pressed") === "true");
  const closeDeck = () => {
    const previous = activeTab();
    deck.hidden = true;
    sync();
    (previous || graphTab).focus();
  };
  button(deckHead, "closePanel", "Close", closeDeck).setAttribute("aria-label", "Close work panel");
  inspector.id = "selectionPanel";
  button(inspector.querySelector(".panel-head"), "closeInspector", "Close", () => dismiss(true))
    .setAttribute("aria-label", "Close inspector");

  const canvasTitle = canvas.querySelector("h2");
  const controls = canvas.querySelector(".graph-tools");
  controls.querySelector(".tabs").remove();
  controls.append(refs.editConnectionsBtn);
  const legend = canvas.querySelector(".legend");
  legend.querySelector(".finding-legend")?.remove();
  legend.lastElementChild.remove();
  const note = canvas.querySelector(".graph-note");
  note.textContent = "Drag nodes freely · Drag background to pan · Scroll to zoom · Shift to align";
  legend.append(note);
  const headingBar = main.querySelector(".heading");
  main.prepend(headingBar.querySelector("h1"));
  main.querySelector("h1").className = "sr-only";
  headingBar.hidden = true;
  footer.prepend(refs.runLabel);
  bottom.id = "operations";
  const dock = createEl(doc, "div", "dock");
  dock.setAttribute("role", "group");
  dock.setAttribute("aria-label", "Bottom workspace panels");
  footer.prepend(dock);
  const activity = bottom.querySelector(".events");
  const summary = bottom.querySelector(".summary");
  let currentDock;
  function showDock(panel) {
    currentDock = currentDock === panel ? null : panel;
    bottom.hidden = !currentDock;
    activity.hidden = currentDock !== activity;
    summary.hidden = currentDock !== summary;
    for (const [toggle, target] of [
      [activityToggle, activity],
      [summaryToggle, summary],
    ]) {
      toggle.setAttribute("aria-expanded", String(currentDock === target));
      toggle.setAttribute("aria-controls", bottom.id);
    }
  }
  const activityToggle = button(dock, "activityToggle", "", () => showDock(activity));
  activityToggle.classList.add("dock-tab");
  activityToggle.append(icon(doc, "activity"), createEl(doc, "span", "", "Activity"));
  activityToggle.title = "Toggle Activity log panel";

  const summaryToggle = button(dock, "summaryToggle", "", () => showDock(summary));
  summaryToggle.classList.add("dock-tab");
  summaryToggle.append(icon(doc, "summary"), createEl(doc, "span", "", "Run summary"));
  summaryToggle.title = "Toggle Run summary panel";
  showDock(null);

  let origin;
  function sync() {
    const tab = tabs[deck.dataset.tab];
    const graph = refs.matrixViewEl.classList.contains("hidden");
    heading.textContent = tab?.textContent || "";
    for (const b of views) {
      const active = b.dataset.wbTab
        ? !deck.hidden && b === tab
        : deck.hidden && b === (graph ? graphTab : matrixTab);
      b.setAttribute("aria-pressed", String(active));
    }
    canvasTitle.textContent = graph ? "Agent network" : "Permissions";
    refs.activeOnlyInput.closest(".graph-filters").hidden = !graph;
    refs.zoomResetBtn.parentElement.hidden = !graph;
    if (refs.orientationControlsEl) refs.orientationControlsEl.hidden = !graph;
    legend.hidden = !graph;
  }
  function remember() {
    const el = doc.activeElement;
    if (!inspector.contains(el)) origin = el === doc.body ? null : el;
  }
  function hideInspector(restore = false) {
    inspector.hidden = true;
    refs.editConnectionsBtn.setAttribute("aria-pressed", "false");
    if (restore) {
      const target = doc.getElementById(origin?.id) || origin;
      (target?.getClientRects().length ? target : activeTab() || graphTab).focus();
    }
  }
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || doc.querySelector("dialog[open]")) return;
      if (currentDock && (bottom.contains(event.target) || dock.contains(event.target))) {
        const toggle = currentDock === activity ? activityToggle : summaryToggle;
        toggle.click();
        toggle.focus();
      } else if (!inspector.hidden) dismiss(true);
      else if (!deck.hidden) closeDeck();
      else if (currentDock) showDock(null);
      else if (!refs.matrixViewEl.classList.contains("hidden")) graphTab.click();
    },
    { signal }
  );
  inspector.hidden = true;
  return {
    sync,
    remember,
    hideInspector,
    get inspecting() {
      return !inspector.hidden;
    },
    showInspector() {
      inspector.hidden = false;
      refs.editConnectionsBtn.setAttribute("aria-pressed", String(!!doc.getElementById("addConnAgentA")));
    },
    showPanel(tab) {
      hideInspector();
      deck.hidden = !tab;
      if (tab) deck.querySelector(".workbench-body").scrollTop = 0;
    },
    dispose() {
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
