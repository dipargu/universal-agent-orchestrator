/**
 * Comprehensive functional verification suite for the UAO Dashboard & Public Demo.
 * Covers all 30 functional test items from the official dashboard specification.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { DashboardController } from "../src/controller.js";
import { decodeWorkspace } from "../src/workspace-file.js";
import { BrowserWorkbenchApp } from "../src/web-workbench.js";
import { CoreDataSource } from "../src/core-data-source.js";
import { INITIAL_AGENTS, STORAGE_KEY, loadLocalState } from "../src/model.js";
import { computeAllConnectionGeometries, computeConnectionGeometry } from "../src/geometry.js";
import {
  computeCameraViewBox,
  computeFitCamera,
  computeHierarchicalLayout,
  computeResetZoomCamera,
  panCameraByScreenDelta,
  screenToWorld,
  worldToScreen,
  zoomCameraAtPoint,
} from "../src/graph-layout.js";
import {
  DOCK_LAYOUT_STORAGE_KEY,
  DOCK_MAX_GROUPS_PER_ZONE,
  DOCK_MIN_GRAPH_WIDTH,
  DOCK_PANEL_IDS,
  DOCK_ZONE_DEFAULTS,
  DOCK_ZONE_LIMITS,
  closeDockGroup,
  closeDockPanel,
  closeDockZone,
  computeEffectiveZoneLayout,
  createDefaultDockLayout,
  decodeDockLayout,
  encodeDockLayout,
  findDockPanelLocation,
  isDockPanelOpen,
  loadDockLayout,
  moveDockPanel,
  normalizeDockLayout,
  openDockPanel,
  resetDockSplit,
  resetDockZoneSize,
  resizeDockSplit,
  resizeDockZone,
  saveDockLayout,
  setDockActiveTab,
} from "../src/dock-layout-model.js";
import { resolveDockDropTarget } from "../src/dock-interactions.js";
import {
  assembleDemoAssets,
  buildDemoAssets,
  normalizeLineEndings,
} from "../scripts/build-demo.mjs";
import {
  FakeScheduler,
  MemoryStorage,
  createDashboardDocument,
} from "./dom-harness.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");

function createTestDashboard(opts = {}) {
  const doc = createDashboardDocument();
  const scheduler = new FakeScheduler();
  const storage = opts.storage || new MemoryStorage();
  const reducedMotion = opts.reducedMotion || (() => false);

  const ctrl = new DashboardController({
    root: doc,
    storage,
    setTimeoutFn: scheduler.setTimeout,
    clearTimeoutFn: scheduler.clearTimeout,
    requestFrame: scheduler.requestAnimationFrame,
    cancelFrame: scheduler.cancelAnimationFrame,
    nowFn: scheduler.now,
    reducedMotion,
  });

  return { doc, scheduler, storage, ctrl };
}

describe("UAO Dashboard — Initial topology & rendering", () => {
  it("1-3. renders 5 agents, 9 visible connections, and 16 directed permissions", () => {
    const { doc, ctrl } = createTestDashboard();

    const nodes = doc.getElementById("nodes").querySelectorAll(".node");
    assert.equal(nodes.length, 5);
    assert.deepEqual(
      nodes.map((n) => n.getAttribute("data-agent-id")),
      ["orchestrator", "design", "frontend", "backend", "review"]
    );

    const edges = doc.getElementById("edges").querySelectorAll(".edge");
    assert.equal(edges.length, 9);
    assert.equal(ctrl.policyStore.getDirectedPermissionCount(), 16);

    // Orchestrator sits at top center above all subagents
    const orch = INITIAL_AGENTS.find((a) => a.id === "orchestrator");
    for (const sub of INITIAL_AGENTS.filter((a) => a.id !== "orchestrator")) {
      assert.ok(orch.y < sub.y, "Orchestrator must remain above subagents");
    }

    assert.equal(doc.getElementById("modeLabel").textContent, "Local simulation");
    assert.equal(doc.getElementById("tokensCost").textContent, "Unknown");
    ctrl.dispose();
  });

  it("4. protects required bidirectional orchestrator connections from removal", () => {
    const { doc, ctrl } = createTestDashboard();

    for (const subId of ["design", "frontend", "backend", "review"]) {
      const r1 = ctrl.policyStore.stageRoute("orchestrator", subId, false);
      const r2 = ctrl.policyStore.stageRoute(subId, "orchestrator", false);
      assert.equal(r1.ok, false);
      assert.equal(r2.ok, false);
      assert.equal(ctrl.policyStore.canSend("orchestrator", subId), true);
      assert.equal(ctrl.policyStore.canSend(subId, "orchestrator"), true);
    }

    ctrl.select("connection", "of");
    const inspector = doc.getElementById("inspector");
    assert.ok(inspector.textContent.includes("Required"));
    assert.equal(doc.getElementById("toggleRouteAB").disabled, true);
    assert.equal(doc.getElementById("toggleRouteBA").disabled, true);
    ctrl.dispose();
  });

  it("5-7 & 27. supports node selection, connection selection, keyboard activation, and Graph/Permissions tab switch", () => {
    const { doc, ctrl } = createTestDashboard();

    // Node selection via keyboard Enter
    const frontendNode = doc.getElementById("node-frontend");
    frontendNode.dispatchEvent({ type: "keydown", key: "Enter" });
    assert.equal(frontendNode.classList.contains("selected"), true);
    assert.equal(doc.getElementById("inspectType").textContent, "agent");
    assert.ok(doc.getElementById("inspector").textContent.includes("Frontend"));

    // Connection selection via keyboard Space
    const dfHit = doc.getElementById("hit-df");
    dfHit.dispatchEvent({ type: "keydown", key: " " });
    assert.equal(doc.getElementById("inspectType").textContent, "connection");
    assert.equal(doc.getElementById("line-df").classList.contains("selected"), true);

    // Tab switch Graph <-> Permissions
    doc.getElementById("matrixTab").click();
    assert.equal(doc.getElementById("graphView").classList.contains("hidden"), true);
    assert.equal(doc.getElementById("matrixView").classList.contains("hidden"), false);
    assert.equal(doc.getElementById("matrixTab").getAttribute("aria-pressed"), "true");

    doc.getElementById("graphTab").click();
    assert.equal(doc.getElementById("graphView").classList.contains("hidden"), false);
    assert.equal(doc.getElementById("matrixView").classList.contains("hidden"), true);
    ctrl.dispose();
  });
});

describe("UAO Dashboard — Directed permission editing & synchronization", () => {
  it("8-10. edits unidirectional route, converts to bidirectional, and removes a direct connection coherently", () => {
    const { doc, ctrl } = createTestDashboard();

    // Initially df is Designer -> Frontend (unidirectional)
    ctrl.select("connection", "df");
    const lineDf = doc.getElementById("line-df");
    assert.equal(lineDf.classList.contains("dir-ab"), true);
    assert.equal(lineDf.classList.contains("dir-ba"), false);

    // 9. Convert Designer -> Frontend to bidirectional via inspector toggle + Apply
    doc.getElementById("toggleRouteBA").click();
    assert.equal(ctrl.policyStore.hasPendingChanges(), true);
    doc.getElementById("applyPolicyBtn").click();

    assert.equal(ctrl.policyStore.canSend("frontend", "design"), true);
    assert.equal(ctrl.policyStore.getDirectedPermissionCount(), 17);
    assert.equal(doc.getElementById("line-df").classList.contains("bi"), true);
    assert.equal(doc.getElementById("line-df").classList.contains("dir-ba"), true);

    // 8. Reverse to Frontend -> Designer only
    doc.getElementById("toggleRouteAB").click();
    doc.getElementById("applyPolicyBtn").click();
    assert.equal(ctrl.policyStore.canSend("design", "frontend"), false);
    assert.equal(ctrl.policyStore.canSend("frontend", "design"), true);
    assert.equal(doc.getElementById("line-df").classList.contains("dir-ab"), false);
    assert.equal(doc.getElementById("line-df").classList.contains("dir-ba"), true);

    // 10. Remove direct connection completely
    doc.getElementById("toggleRouteBA").click();
    doc.getElementById("applyPolicyBtn").click();
    assert.equal(doc.getElementById("line-df"), null);
    assert.equal(doc.getElementById("edges").querySelectorAll(".edge").length, 8);
    assert.ok(
      doc.getElementById("inspector").textContent.includes("Channel is not currently active")
    );
    ctrl.dispose();
  });

  it("11-12. creates a non-existent connection (Designer <-> Backend) via matrix and keeps graph, matrix, and inspector synchronized", () => {
    const { doc, ctrl } = createTestDashboard();

    assert.equal(doc.getElementById("line-db"), null);

    // Edit initially denied cell design -> backend in matrix
    doc.getElementById("matrixTab").click();
    const cellBtn = doc
      .getElementById("matrixTable")
      .querySelectorAll("button")
      .find(
        (b) =>
          b.getAttribute("data-from") === "design" &&
          b.getAttribute("data-to") === "backend"
      );
    assert.ok(cellBtn);
    cellBtn.click();

    // Changing design -> backend must NOT automatically change backend -> design
    assert.equal(ctrl.policyStore.getStagedCanSend("design", "backend"), true);
    assert.equal(ctrl.policyStore.getStagedCanSend("backend", "design"), false);

    doc.getElementById("matrixApplyBtn").click();

    assert.equal(ctrl.policyStore.canSend("design", "backend"), true);
    assert.equal(ctrl.policyStore.canSend("backend", "design"), false);
    assert.equal(ctrl.policyStore.getDirectedPermissionCount(), 17);
    assert.equal(doc.getElementById("edges").querySelectorAll(".edge").length, 10);
    assert.ok(doc.getElementById("line-db"), "Graph must now contain db edge");

    // Verify db route does not cross through Frontend node interior (x:396..604, y:230..318)
    const dbGeom = computeConnectionGeometry(
      ctrl.policyStore.getConnectionById("db"),
      null
    );
    for (const pt of dbGeom.points) {
      const insideFrontend =
        pt.x > 396 && pt.x < 604 && pt.y > 230 && pt.y < 318;
      assert.equal(insideFrontend, false);
    }

    // Verify Add Connection UI also lists unconnected pairs & validates same-agent selection
    ctrl.openAddConnection("design");
    assert.equal(doc.getElementById("inspectType").textContent, "new route");
    ctrl.dispose();
  });
});

describe("UAO Dashboard — Concurrent animations, policy enforcement, and controls", () => {
  it("13-16 & 18. runs concurrent messages across edges, same edge, and opposing lanes with oriented direction", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Wave 1: 3 simultaneous messages from Orchestrator to Designer, Backend, Frontend
    ctrl.dataSource.step();
    scheduler.advance(600);
    const wave1Tokens = ctrl.animator.getActiveTokens();
    assert.equal(wave1Tokens.length, 3);
    const wave1Conns = new Set(wave1Tokens.map((t) => t.connectionId));
    assert.deepEqual(wave1Conns, new Set(["od", "ob", "of"]));

    // Every token has dot, tail, and oriented arrowhead in DOM
    const domTokens = doc.getElementById("messages").querySelectorAll(".msg-token");
    assert.equal(domTokens.length, 3);
    for (const tok of domTokens) {
      assert.ok(tok.querySelector(".msg-tail"));
      assert.ok(tok.querySelector(".msg-dot"));
      assert.ok(tok.querySelector(".msg-head"));
    }

    // Complete Wave 1, Wave 2, Wave 3 (policy denial)
    scheduler.advance(3200);
    assert.equal(ctrl.dataSource.getSnapshot().metrics.delivered, 3);

    // Wave 2: Designer -> Frontend and Backend -> Frontend simultaneously
    ctrl.dataSource.step();
    scheduler.advance(400);
    assert.equal(ctrl.animator.getActiveTokens().length, 2);
    scheduler.advance(2800);
    assert.equal(ctrl.dataSource.getSnapshot().metrics.delivered, 5);

    // 13. Wave 3: Frontend -> Designer denied by default policy
    ctrl.dataSource.step();
    scheduler.advance(100);
    assert.equal(ctrl.dataSource.getSnapshot().metrics.denied, 1);
    assert.equal(ctrl.animator.activeCount, 0);

    // 16. Wave 4: Simultaneous opposite-direction messages on `of` (Orchestrator <-> Frontend)
    ctrl.dataSource.step();
    scheduler.advance(400);
    const wave4Tokens = ctrl.animator.getActiveTokens();
    assert.equal(wave4Tokens.length, 2);
    const fwd = wave4Tokens.find((t) => t.from === "orchestrator" && t.to === "frontend");
    const rev = wave4Tokens.find((t) => t.from === "frontend" && t.to === "orchestrator");
    assert.ok(fwd && rev);
    assert.equal(fwd.connectionId, "of");
    assert.equal(rev.connectionId, "of");
    // Opposing right-hand lanes separate X coordinates on vertical path x=500
    assert.notEqual(Math.round(fwd.pose.x), Math.round(rev.pose.x));
    assert.ok(fwd.pose.x < 500 && rev.pose.x > 500);
    // Tangent angles point strictly opposite (+90 down vs -90 up)
    assert.equal(Math.round(fwd.pose.angleDeg), 90);
    assert.equal(Math.round(rev.pose.angleDeg), -90);

    // 15. Multiple simultaneous messages in the SAME direction on the SAME connection
    ctrl.dataSource.dispatchCustomMessage({
      from: "orchestrator",
      to: "frontend",
      text: "Second concurrent downstream notice.",
      durationMs: 900,
    });
    scheduler.advance(40);
    const sameDirTokens = ctrl.animator
      .getActiveTokens()
      .filter((t) => t.from === "orchestrator" && t.to === "frontend");
    assert.equal(sameDirTokens.length, 2);
    assert.notEqual(sameDirTokens[0].pose.laneOffset, sameDirTokens[1].pose.laneOffset);

    ctrl.dispose();
  });

  it("17 & 25. broadcasts QA-01 to 4 agents simultaneously, respects per-route revocations, and Active only shows all active edges", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Disable review -> backend before broadcast to verify broadcast respects policy
    ctrl.policyStore.stageRoute("review", "backend", false);
    ctrl.policyStore.applyPending();

    // Advance through waves 1–5
    for (let i = 0; i < 5; i++) {
      ctrl.dataSource.step();
      scheduler.advance(4600);
    }

    // Enable Active only filter before Wave 6 (QA-01 broadcast)
    doc.getElementById("activeOnly").click();

    // Wave 6: Bug reviewer broadcasts QA-01 to 4 targets (3 allowed, 1 denied)
    ctrl.dataSource.step();
    scheduler.advance(640);

    const activeTokens = ctrl.animator.getActiveTokens();
    assert.equal(activeTokens.length, 3);
    assert.deepEqual(
      new Set(activeTokens.map((t) => t.to)),
      new Set(["orchestrator", "design", "frontend"])
    );

    // Active only must keep ALL 3 active connections visible simultaneously, hiding inactive ones
    assert.equal(doc.getElementById("line-or").classList.contains("hidden"), false);
    assert.equal(doc.getElementById("line-rd").classList.contains("hidden"), false);
    assert.equal(doc.getElementById("line-rf").classList.contains("hidden"), false);
    assert.equal(doc.getElementById("line-od").classList.contains("hidden"), true);
    assert.equal(doc.getElementById("line-df").classList.contains("hidden"), true);

    scheduler.advance(4600);
    const snap = ctrl.dataSource.getSnapshot();
    // Denied count = 1 (Wave 3 frontend->design) + 1 (Wave 6 review->backend)
    assert.equal(snap.metrics.denied, 2);
    // Shared finding QA-01 recorded once per involved agent (not duplicated as 4 discoveries)
    assert.deepEqual(snap.agentStats.review.findings, ["QA-01"]);
    assert.deepEqual(snap.agentStats.frontend.findings, ["QA-01"]);
    assert.deepEqual(snap.agentStats.backend.findings, []);

    ctrl.dispose();
  });

  it("19-24. Pause/Continue freezes animations, policy revocation cancels in-transit messages, Reset preserves custom permissions, and Replay completes cleanly", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Start demo
    doc.getElementById("play").click();
    assert.equal(ctrl.dataSource.getSnapshot().status, "Running");
    scheduler.advance(600);
    assert.equal(ctrl.animator.activeCount, 3);

    // 19. Pause freezes exact elapsedMs of in-transit animations
    doc.getElementById("play").click();
    assert.equal(ctrl.dataSource.getSnapshot().status, "Paused");
    const frozenElapsed = ctrl.animator.getActiveTokens().map((t) => t.elapsedMs);
    scheduler.advance(800);
    const afterWaitElapsed = ctrl.animator.getActiveTokens().map((t) => t.elapsedMs);
    assert.deepEqual(afterWaitElapsed, frozenElapsed);

    // Continue resumes smoothly without duplicating events
    doc.getElementById("play").click();
    assert.equal(ctrl.dataSource.getSnapshot().status, "Running");
    scheduler.advance(35000);
    const doneSnap = ctrl.dataSource.getSnapshot();
    assert.equal(doneSnap.status, "Complete");
    assert.equal(doneSnap.metrics.delivered, 15);
    assert.equal(doneSnap.metrics.denied, 1);
    assert.equal(doneSnap.metrics.reused, 1);
    assert.equal(doneSnap.metrics.tasksCompleted, 5);
    assert.equal(doc.getElementById("play").querySelector("span").textContent, "Replay");

    // Customize a permission and verify Reset keeps it while clearing run state & timers
    ctrl.policyStore.stageRoute("frontend", "design", true);
    ctrl.policyStore.applyPending();

    // 21 & 23. Reset clears run, animations, and timers without wiping permissions
    doc.getElementById("reset").click();
    assert.equal(ctrl.dataSource.getSnapshot().status, "Ready");
    assert.equal(ctrl.dataSource.getSnapshot().metrics.delivered, 0);
    assert.equal(ctrl.animator.activeCount, 0);
    assert.equal(scheduler.pendingTimersCount, 0);
    assert.equal(ctrl.policyStore.canSend("frontend", "design"), true);

    // 22. Replay runs with the newly permitted route (now all 16 messages deliver, 0 denied!)
    doc.getElementById("play").click();
    scheduler.advance(36000);
    const replaySnap = ctrl.dataSource.getSnapshot();
    assert.equal(replaySnap.status, "Complete");
    assert.equal(replaySnap.metrics.delivered, 16);
    assert.equal(replaySnap.metrics.denied, 0);

    // Revoking an in-transit message cancels it cleanly
    ctrl.dataSource.reset();
    ctrl.dataSource.step(); // wave 1
    scheduler.advance(3600);
    ctrl.dataSource.step(); // wave 2 (design -> frontend & backend -> frontend in transit)
    scheduler.advance(400);
    assert.equal(ctrl.animator.activeCount, 2);
    ctrl.policyStore.stageRoute("design", "frontend", false);
    ctrl.applyPolicyChanges(false);
    // Revoked design -> frontend token removed immediately; backend -> frontend continues
    assert.equal(ctrl.animator.activeCount, 1);
    assert.equal(ctrl.dataSource.getSnapshot().metrics.denied, 1);

    ctrl.dispose();
  });

  it("26. respects prefers-reduced-motion using static directional badges instead of moving tokens", () => {
    const { doc, scheduler, ctrl } = createTestDashboard({
      reducedMotion: () => true,
    });

    ctrl.dataSource.step();
    scheduler.advance(60);

    // No moving .msg-token dots; static .msg-batch-badge indicators shown instead
    assert.equal(doc.getElementById("messages").querySelectorAll(".msg-token").length, 0);
    assert.ok(
      doc.getElementById("messages").querySelectorAll(".msg-batch-badge").length >= 1
    );

    // Messages still deliver deterministically
    scheduler.advance(1000);
    assert.equal(ctrl.dataSource.getSnapshot().metrics.delivered, 3);
    ctrl.dispose();
  });

  it("handles high-volume batching, non-interrupting selection/tab-switch, Pause & Apply, activity filters, zoom, and default permission restore", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // High-volume batching: 6 concurrent messages in same direction on `of`
    for (let i = 0; i < 6; i++) {
      ctrl.dataSource.dispatchCustomMessage({
        from: "orchestrator",
        to: "frontend",
        text: `Batch message ${i + 1}`,
        durationMs: 800,
      });
    }
    scheduler.advance(100);
    const activeTokens = ctrl.animator.getActiveTokens();
    assert.equal(activeTokens.length, 6);
    const batchedCount = activeTokens.filter((t) => t.batched).length;
    assert.equal(batchedCount, 2, "Messages beyond per-lane cap should be batched");
    assert.ok(
      doc.getElementById("messages").querySelectorAll(".msg-batch-badge").length >= 1
    );

    // Selecting a node or switching tabs must NOT reset or interrupt active animations
    const elapsedBefore = ctrl.animator.getActiveTokens().map((t) => t.elapsedMs);
    ctrl.select("agent", "backend");
    doc.getElementById("matrixTab").click();
    doc.getElementById("graphTab").click();
    const elapsedAfter = ctrl.animator.getActiveTokens().map((t) => t.elapsedMs);
    assert.deepEqual(elapsedAfter, elapsedBefore);

    // All 6 batched + visible messages deliver without losing any log event
    scheduler.advance(900);
    assert.equal(ctrl.dataSource.getSnapshot().metrics.delivered, 6);
    assert.equal(ctrl.dataSource.getSnapshot().events.length, 6);

    // Activity filter + selecting an event opens the Event inspector
    const firstEvId = ctrl.dataSource.getSnapshot().events[0].id;
    ctrl.select("event", firstEvId);
    assert.equal(doc.getElementById("inspectType").textContent, "event");
    assert.ok(doc.getElementById("inspector").textContent.includes("Batch message 1"));

    // Activity category filtering
    const policyFilterBtn = doc
      .getElementById("activityFilters")
      .querySelectorAll("button")
      .find((b) => b.getAttribute("data-filter") === "policy");
    policyFilterBtn.click();
    assert.ok(doc.getElementById("eventList").textContent.includes("No events match"));

    // Zoom in / out / fit to view
    doc.getElementById("zoomIn").click();
    assert.equal(ctrl.graphView.getZoom(), 1.15);
    doc.getElementById("zoomOut").click();
    assert.equal(ctrl.graphView.getZoom(), 1);
    doc.getElementById("zoomOut").click();
    assert.equal(ctrl.graphView.getZoom(), 0.85);
    doc.getElementById("zoomReset").click();
    assert.equal(ctrl.graphView.getZoom(), 1);

    // Pause & Apply while running pauses execution and commits policy change
    ctrl.dataSource.reset();
    doc.getElementById("play").click();
    scheduler.advance(100);
    assert.equal(ctrl.dataSource.getSnapshot().status, "Running");
    ctrl.policyStore.stageRoute("design", "backend", true);
    ctrl.applyPolicyChanges(true);
    assert.equal(ctrl.dataSource.getSnapshot().status, "Paused");
    assert.equal(ctrl.policyStore.canSend("design", "backend"), true);

    // Restore default permissions returns to 16 directed routes
    ctrl.resetPermissionsToDefaults();
    assert.equal(ctrl.policyStore.getDirectedPermissionCount(), 16);
    assert.equal(ctrl.policyStore.canSend("design", "backend"), false);

    ctrl.dispose();
  });
});

describe("UAO Dashboard — Safety, responsive CSS, persistence, and standalone public demo", () => {
  it("28-30. validates local storage, ensures zero innerHTML/external assets, checks mobile CSS, and verifies demo/ sync + VM execution", () => {
    // Validated local storage rejects corrupt payloads safely
    const badStorage = new MemoryStorage();
    badStorage.setItem(STORAGE_KEY, "{not-valid-json");
    assert.equal(loadLocalState(badStorage), null);

    badStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ routes: ["orchestrator->orchestrator", "evil->x"], zoom: 99 })
    );
    const cleaned = loadLocalState(badStorage);
    assert.deepEqual(cleaned.routes, []);
    assert.equal(cleaned.zoom, undefined);

    // Check CSS responsive breakpoints and absence of external URLs/glows
    const css = readFileSync(
      resolve(repoRoot, "dashboard/styles/dashboard.css"),
      "utf8"
    );
    assert.ok(css.includes("@media (max-width: 1050px)"));
    assert.ok(css.includes("@media (max-width: 800px)"));
    assert.ok(css.includes("prefers-reduced-motion: reduce"));
    assert.ok(css.includes("overflow-x: hidden"));
    assert.equal(/https?:\/\//i.test(css), false, "CSS must not load external resources");

    // Verify demo/ files are strictly in sync with dashboard/ and contain no external URLs or Design reference
    const expected = buildDemoAssets();
    const demoHtml = readFileSync(resolve(repoRoot, "demo/index.html"), "utf8");
    const demoCss = readFileSync(resolve(repoRoot, "demo/dashboard.css"), "utf8");
    const demoBundle = readFileSync(resolve(repoRoot, "demo/demo-bundle.js"), "utf8");

    assert.equal(demoHtml, expected.demoHtml);
    assert.equal(demoCss, expected.css);
    assert.equal(demoBundle, expected.bundleJs);
    assert.equal(demoHtml.includes("\r"), false, "demo/index.html must use LF line endings");
    assert.equal(demoCss.includes("\r"), false, "demo/dashboard.css must use LF line endings");
    assert.equal(demoBundle.includes("\r"), false, "demo/demo-bundle.js must use LF line endings");
    assert.equal(demoHtml.includes("Design reference"), false);
    assert.equal(/https?:\/\//i.test(demoHtml), false);
    assert.equal(
      /\.\s*innerHTML\b|["']innerHTML["']/i.test(demoBundle),
      false,
      "No innerHTML usage allowed in frontend bundle"
    );

    // Execute demo/demo-bundle.js inside a clean VM context with mock DOM and Web Platform APIs
    const doc = createDashboardDocument();
    const scheduler = new FakeScheduler();
    const sandbox = {
      document: doc,
      window: {
        localStorage: new MemoryStorage(),
        matchMedia: () => ({ matches: false }),
      },
      setTimeout: scheduler.setTimeout,
      clearTimeout: scheduler.clearTimeout,
      requestAnimationFrame: scheduler.requestAnimationFrame,
      cancelAnimationFrame: scheduler.cancelAnimationFrame,
      crypto: globalThis.crypto,
      performance: globalThis.performance,
      TextEncoder: globalThis.TextEncoder,
      AbortController: globalThis.AbortController,
      console,
    };
    vm.runInNewContext(demoBundle, sandbox, { filename: "demo-bundle.js" });
    assert.ok(sandbox.window.__UAO_DASHBOARD__, "Standalone demo bundle must mount cleanly");
    assert.equal(doc.getElementById("nodes").querySelectorAll(".node").length, 5);
    assert.equal(doc.getElementById("edges").querySelectorAll(".edge").length, 9);
    sandbox.window.__UAO_DASHBOARD__.dispose();
  });

  it("produces byte-identical LF demo outputs for equivalent LF and CRLF inputs while detecting real content changes", () => {
    const lfModules = [
      {
        filename: "dom-utils.js",
        source: "export function greet(name) {\n  return `hi ${name}`;\n}\n",
      },
      {
        filename: "main.js",
        source:
          'import { greet } from "./dom-utils.js";\nexport const message = greet("uao");\n',
      },
    ];
    const lfCss = "body {\n  margin: 0;\n  color: #e9e9e6;\n}\n";
    const lfHtml =
      '<!doctype html>\n<link rel="stylesheet" href="./styles/dashboard.css">\n<script type="module" src="./src/main.js"></script>\n';

    const toCrlf = (text) => normalizeLineEndings(text).replace(/\n/g, "\r\n");

    const fromLf = assembleDemoAssets({
      modules: lfModules,
      css: lfCss,
      dashboardHtml: lfHtml,
    });
    const fromCrlf = assembleDemoAssets({
      modules: lfModules.map((m) => ({
        filename: m.filename,
        source: toCrlf(m.source),
      })),
      css: toCrlf(lfCss),
      dashboardHtml: toCrlf(lfHtml),
    });

    assert.equal(fromCrlf.bundleJs, fromLf.bundleJs);
    assert.equal(fromCrlf.css, fromLf.css);
    assert.equal(fromCrlf.demoHtml, fromLf.demoHtml);
    assert.equal(fromCrlf.bundleJs.includes("\r"), false);
    assert.equal(fromCrlf.css.includes("\r"), false);
    assert.equal(fromCrlf.demoHtml.includes("\r"), false);

    // Real content differences must still change the output.
    const modified = assembleDemoAssets({
      modules: [
        lfModules[0],
        {
          filename: "main.js",
          source:
            'import { greet } from "./dom-utils.js";\nexport const message = greet("changed");\n',
        },
      ],
      css: lfCss,
      dashboardHtml: lfHtml,
    });
    assert.notEqual(modified.bundleJs, fromLf.bundleJs);
  });
});

describe("UAO Dashboard — Playback speed & length-adjusted animation pacing", () => {
  it("uses 2.2s–3.9s length-adjusted durations at 1x and scales cleanly across 0.5x/1x/2x/4x mid-flight", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Step Wave 1: od/ob (~364px -> ~2605ms) and of (~110px -> 2200ms)
    ctrl.dataSource.step();
    scheduler.advance(500);
    const tokens = ctrl.animator.getActiveTokens();
    assert.equal(tokens.length, 3);
    const ofTok = tokens.find((t) => t.connectionId === "of");
    const odTok = tokens.find((t) => t.connectionId === "od");
    assert.ok(ofTok.durationMs >= 2000 && ofTok.durationMs <= 4000);
    assert.ok(odTok.durationMs >= 2000 && odTok.durationMs <= 4000);
    assert.ok(
      odTok.durationMs > ofTok.durationMs,
      "Longer connection od must have longer duration than shorter connection of"
    );

    // Record exact progress before switching speed mid-flight to 2x
    const elapsedBefore = ofTok.elapsedMs;
    const speedBtn2x = doc
      .getElementById("speedControls")
      .querySelectorAll("button")
      .find((b) => b.getAttribute("data-speed") === "2");
    assert.ok(speedBtn2x);
    speedBtn2x.click();

    assert.equal(ctrl.dataSource.getPlaybackSpeed(), 2);
    assert.equal(ctrl.animator.getSpeed(), 2);
    assert.equal(speedBtn2x.getAttribute("aria-pressed"), "true");

    // Token progress must NOT reset on speed change
    const ofAfterSwitch = ctrl.animator
      .getActiveTokens()
      .find((t) => t.id === ofTok.id);
    assert.equal(ofAfterSwitch.elapsedMs, elapsedBefore);

    // Advancing 100ms real time at 2x advances elapsedMs by 200ms
    scheduler.advance(100);
    const ofAfter2x = ctrl.animator
      .getActiveTokens()
      .find((t) => t.id === ofTok.id);
    assert.equal(ofAfter2x.elapsedMs, elapsedBefore + 200);

    // Switch to 0.5x mid-flight: advancing 100ms real time advances elapsedMs by 50ms
    const speedBtnHalf = doc
      .getElementById("speedControls")
      .querySelectorAll("button")
      .find((b) => b.getAttribute("data-speed") === "0.5");
    speedBtnHalf.click();
    const beforeHalf = ofAfter2x.elapsedMs;
    scheduler.advance(100);
    const ofAfterHalf = ctrl.animator
      .getActiveTokens()
      .find((t) => t.id === ofTok.id);
    assert.equal(ofAfterHalf.elapsedMs, beforeHalf + 50);

    // Switch to 4x and run to completion: no duplicate events, no lost deliveries, permissions intact
    const speedBtn4x = doc
      .getElementById("speedControls")
      .querySelectorAll("button")
      .find((b) => b.getAttribute("data-speed") === "4");
    speedBtn4x.click();
    doc.getElementById("play").click();
    scheduler.advance(10000);
    const done = ctrl.dataSource.getSnapshot();
    assert.equal(done.status, "Complete");
    assert.equal(done.metrics.delivered, 15);
    assert.equal(done.metrics.denied, 1);
    assert.equal(ctrl.policyStore.getDirectedPermissionCount(), 16);

    ctrl.dispose();
  });
});

describe("UAO Dashboard — Individual agent lifecycle, continuity summaries & dependencies", () => {
  it("pauses a subagent (Pausing -> Paused), broadcasts continuity summary only to authorized targets, and preserves orchestrator protection", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Orchestrator must NOT expose individual Pause/Stop buttons
    ctrl.select("agent", "orchestrator");
    assert.equal(doc.getElementById("pauseAgentBtn"), null);
    assert.equal(doc.getElementById("stopAgentBtn"), null);
    assert.equal(ctrl.dataSource.pauseAgent("orchestrator").ok, false);
    assert.equal(ctrl.dataSource.stopAgent("orchestrator").ok, false);

    // Run Wave 1 so Designer receives task assignment and has real progress
    ctrl.dataSource.step();
    scheduler.advance(3200);
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.design, "Working");

    // Select Designer and click Pause agent
    ctrl.select("agent", "design");
    const pauseBtn = doc.getElementById("pauseAgentBtn");
    assert.ok(pauseBtn, "Active subagent must show Pause agent button");
    assert.ok(doc.getElementById("stopAgentBtn"), "Active subagent must show Stop agent button");
    pauseBtn.click();

    // Immediately transitions to Pausing (not yet Paused)
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.design, "Pausing");

    // After transition delay, Designer becomes Paused and broadcasts continuity summary
    // Authorized send targets for Designer in default policy: orchestrator, frontend, review (NOT backend!)
    scheduler.advance(320);
    const snap = ctrl.dataSource.getSnapshot();
    assert.equal(snap.agentStatuses.design, "Paused");
    assert.equal(snap.metrics.pausedAgents, 1);
    assert.equal(doc.getElementById("pausedStoppedAgents").textContent, "1 / 0");

    // Node remains visible with data-status="Paused" and Resume/Stop controls shown
    assert.equal(doc.getElementById("node-design").getAttribute("data-status"), "Paused");
    assert.ok(doc.getElementById("resumeAgentBtn"), "Paused subagent must show Resume agent");

    const summary = snap.agentLifecycle.design.lastSummary;
    assert.ok(summary, "Continuity summary must be recorded");
    assert.equal(summary.agentId, "design");
    assert.equal(summary.taskId, "task-ui-spec");
    assert.ok(summary.completedWork.includes("Accepted task assignment"));
    assert.deepEqual(
      new Set(summary.recipients),
      new Set(["orchestrator", "frontend", "review"])
    );
    assert.equal(
      summary.recipients.includes("backend"),
      false,
      "Denied target Backend must never receive continuity summary"
    );

    // Simultaneous animated continuity messages in transit to all 3 authorized recipients
    const continuityTokens = ctrl.animator
      .getActiveTokens()
      .filter((t) => t.from === "design");
    assert.equal(continuityTokens.length, 3);
    assert.deepEqual(
      new Set(continuityTokens.map((t) => t.to)),
      new Set(["orchestrator", "frontend", "review"])
    );

    // Let continuity messages deliver and verify shared summaryId without duplicate findings
    scheduler.advance(3000);
    const afterDelivery = ctrl.dataSource.getSnapshot();
    const sentEvents = afterDelivery.events.filter(
      (e) => e.type === "continuity.summary_sent"
    );
    const deliveredEvents = afterDelivery.events.filter(
      (e) => e.type === "continuity.summary_delivered"
    );
    assert.equal(sentEvents.length, 1);
    assert.equal(deliveredEvents.length, 3);
    for (const ev of deliveredEvents) {
      assert.equal(ev.summaryId, summary.summaryId);
    }
    assert.deepEqual(afterDelivery.agentStats.design.findings, []);

    ctrl.dispose();
  });

  it("blocks dependent tasks when Designer is paused, allows independent Backend to continue, and unblocks cleanly on Resume", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Complete Wave 1
    ctrl.dataSource.step();
    scheduler.advance(3200);

    // Pause Designer
    ctrl.dataSource.pauseAgent("design");
    scheduler.advance(3200);
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.design, "Paused");

    // Step Wave 2: Design -> Frontend is deferred (blocking Frontend), while Backend -> Frontend continues!
    ctrl.dataSource.step();
    scheduler.advance(3200);
    const snap = ctrl.dataSource.getSnapshot();
    assert.equal(snap.agentStatuses.backend, "Completed", "Independent Backend must complete");
    assert.equal(snap.agentStatuses.frontend, "Blocked", "Dependent Frontend must be Blocked");
    assert.equal(snap.metrics.blockedTasks, 1);
    assert.equal(doc.getElementById("blockedTasks").textContent, "1");
    assert.ok(
      snap.events.some((e) => e.type === "task.blocked_by_lifecycle"),
      "Blocked dependency must be logged"
    );

    // Resume Designer -> unblocks Frontend and delivers deferred UI spec without losing Backend work
    ctrl.select("agent", "design");
    doc.getElementById("resumeAgentBtn").click();
    scheduler.advance(3200);
    const resumedSnap = ctrl.dataSource.getSnapshot();
    assert.equal(resumedSnap.agentStatuses.design, "Completed");
    assert.equal(resumedSnap.agentStatuses.backend, "Completed");
    assert.equal(resumedSnap.metrics.blockedTasks, 0);
    assert.ok(resumedSnap.events.some((e) => e.type === "agent.resumed"));

    ctrl.dispose();
  });

  it("defers inbound messages while paused and re-checks live permissions on Resume (dropping revoked routes)", () => {
    const { scheduler, ctrl } = createTestDashboard();

    // Complete Wave 1 and pause Frontend
    ctrl.dataSource.step();
    scheduler.advance(3200);
    ctrl.dataSource.pauseAgent("frontend");
    scheduler.advance(3200);
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.frontend, "Paused");

    // Step Wave 2: both Design -> Frontend and Backend -> Frontend are authorized, so both are deferred
    ctrl.dataSource.step();
    scheduler.advance(400);
    const midSnap = ctrl.dataSource.getSnapshot();
    assert.equal(midSnap.metrics.pendingMessages, 2);
    assert.equal(midSnap.agentLifecycle.frontend.deferredCount, 2);
    assert.equal(
      midSnap.events.filter((e) => e.type === "message.deferred").length,
      2
    );

    // Revoke Backend -> Frontend permission BEFORE resuming Frontend
    ctrl.policyStore.stageRoute("backend", "frontend", false);
    ctrl.applyPolicyChanges(false);

    // Resume Frontend: Design -> Frontend delivers; Backend -> Frontend is dropped as revoked!
    const deliveredBefore = ctrl.dataSource.getSnapshot().metrics.delivered;
    const deniedBefore = ctrl.dataSource.getSnapshot().metrics.denied;
    ctrl.dataSource.resumeAgent("frontend");
    scheduler.advance(3200);

    const afterSnap = ctrl.dataSource.getSnapshot();
    assert.equal(afterSnap.metrics.pendingMessages, 0);
    assert.equal(afterSnap.metrics.denied, deniedBefore + 1);
    // Delivered increases by 2: Design -> Frontend + Frontend resumed notice to Orchestrator
    assert.equal(afterSnap.metrics.delivered, deliveredBefore + 2);
    assert.ok(
      afterSnap.events.some(
        (e) => e.type === "message.denied" && e.outcome === "Revoked before resume"
      )
    );

    ctrl.dispose();
  });

  it("requires confirmation for Stop agent, cancels pending work, preserves available results, blocks dependents, and rejects Resume", () => {
    const { doc, scheduler, ctrl } = createTestDashboard();

    // Complete Wave 1 so Designer has recorded progress
    ctrl.dataSource.step();
    scheduler.advance(3200);

    // Select Designer and click Stop agent -> must show inline confirmation, NOT stop immediately
    ctrl.select("agent", "design");
    doc.getElementById("stopAgentBtn").click();
    assert.ok(doc.getElementById("stopConfirmBox"), "Stop confirmation box must appear");
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.design, "Working");

    // Confirm stop -> transitions Stopping -> Stopped
    doc.getElementById("confirmStopAgentBtn").click();
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.design, "Stopping");

    scheduler.advance(320);
    const stoppedSnap = ctrl.dataSource.getSnapshot();
    assert.equal(stoppedSnap.agentStatuses.design, "Stopped");
    assert.equal(stoppedSnap.metrics.stoppedAgents, 1);
    assert.equal(doc.getElementById("pausedStoppedAgents").textContent, "0 / 1");
    assert.equal(doc.getElementById("resumeAgentBtn"), null, "Stopped agent must not show Resume");

    // Available work preserved and partial limitation documented
    const summary = stoppedSnap.agentLifecycle.design.lastSummary;
    assert.ok(summary);
    assert.equal(summary.partial, true);
    assert.ok(summary.limitation && summary.limitation.includes("Stopped"));
    assert.ok(summary.completedWork.includes("Accepted task assignment"));

    // Programmatic Resume on a stopped agent is strictly rejected
    const resumeAttempt = ctrl.dataSource.resumeAgent("design");
    assert.equal(resumeAttempt.ok, false);
    assert.equal(ctrl.dataSource.getSnapshot().agentStatuses.design, "Stopped");

    // Step Wave 2: Designer does NOT fabricate delivery; Frontend becomes Blocked; Backend still completes
    ctrl.dataSource.step();
    scheduler.advance(3200);
    const afterWave2 = ctrl.dataSource.getSnapshot();
    assert.equal(afterWave2.agentStatuses.design, "Stopped");
    assert.equal(afterWave2.agentStatuses.backend, "Completed");
    assert.equal(afterWave2.agentStatuses.frontend, "Blocked");

    // Sending a custom message to a stopped agent is rejected
    const rejected = ctrl.dataSource.dispatchCustomMessage({
      from: "orchestrator",
      to: "design",
      text: "New assignment after stop",
    });
    assert.equal(rejected, null);
    assert.ok(
      ctrl.dataSource
        .getSnapshot()
        .events.some((e) => e.type === "message.rejected_stopped")
    );

    ctrl.dispose();
  });
});

describe("UAO Dashboard — CoreDataSource local mode projection & demo separation", () => {
  it("maps real TaskEngine state and telemetry honestly without fabricating messages or tokens", async () => {
    const fakeState = {
      mode: "local",
      workspace: "local / TaskEngine",
      liveCapability: {
        available: false,
        platform: "win32",
        reason: "Blocked on native Windows",
        approvedPrompt: "Reply with exactly: UAO_ACP_OK",
        requiredConfirmation: "RUN_UAO_ACP_SMOKE",
        runtimeHint: "WSL2 user uaosmoke",
      },
      executionState: {
        phase: "idle",
        busy: false,
        logicallyFinished: true,
        providerSettled: true,
        orphanedExecutions: 0,
      },
      providers: [
        { id: "mock-local", name: "Mock Provider (Local Simulated)", provenance: "simulated" },
      ],
      agents: [
        { id: "frontend", name: "Frontend", providerId: "mock-local", role: "worker", tier: "free", enabled: true },
      ],
      tasks: [
        {
          task: {
            id: "task-1",
            description: "Check real core mapping",
            status: "succeeded",
            priority: "normal",
            createdAt: "2026-12-21T17:00:00.000Z",
            assignedAgentId: "frontend",
          },
          result: {
            taskId: "task-1",
            agentId: "frontend",
            status: "succeeded",
            output: "mock:task-1:frontend",
            error: null,
            startedAt: "2026-12-21T17:00:00.000Z",
            finishedAt: "2026-12-21T17:00:00.100Z",
          },
          telemetry: {
            taskId: "task-1",
            status: "succeeded",
            agentId: "frontend",
            providerId: "mock-local",
            simulated: true,
            coverage: "complete",
            observations: [],
            references: [],
            lifetimeMs: 100,
            queueMs: 5,
            executionMs: 95,
            activityMs: "unknown",
            usage: "unknown",
            usageSource: "unknown",
            cost: "unknown",
            quota: "unknown",
          },
        },
      ],
      metrics: {
        includesSimulations: true,
        agents: [],
        summedExecutionMs: 95,
        elapsedExecutionMs: 95,
        occupiedMs: 95,
        activityMs: "unknown",
        coverage: "complete",
      },
      events: [
        {
          id: "evt-1",
          type: "task.succeeded",
          timestamp: "2026-12-21T17:00:00.100Z",
          taskId: "task-1",
          agentId: "frontend",
          payload: { status: "succeeded", previousStatus: "running", reason: "completed" },
        },
      ],
    };

    const calls = [];
    const ds = new CoreDataSource({
      apiBase: "/api",
      authToken: "tok-test",
      csrfToken: "csrf-test",
      fetchFn: async (url, init) => {
        calls.push({ url, init });
        return { ok: true, status: 200, json: async () => fakeState };
      },
    });

    await ds.refresh();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].init.headers.Authorization, "Bearer tok-test");

    const snap = ds.getSnapshot();
    assert.equal(snap.mode, "connected");
    assert.equal(snap.simulated, true);
    assert.equal(snap.agentStatuses.frontend, "Completed");
    assert.equal(snap.inTransitMessages.length, 0);
    assert.equal(snap.metrics.tasksCompleted, 1);
    assert.equal(snap.metrics.tasksTotal, 1);
    assert.equal(snap.metrics.durationMs, 95);
    assert.equal(snap.metrics.inputTokens, null);
    assert.equal(snap.metrics.costUsd, null);
    assert.equal(snap.events.length, 1);
    assert.equal(snap.events[0].type, "task.succeeded");

    // Verify demo bundle never imports or references local backend
    const demoBundle = readFileSync(resolve(repoRoot, "demo", "demo-bundle.js"), "utf8");
    assert.equal(demoBundle.includes("CoreDataSource"), false);
    assert.equal(demoBundle.includes("/api/state"), false);
    ds.dispose();
  });

  it("sends single-use confirmationToken and CSRF headers for live smoke prepare and execute", async () => {
    const requests = [];
    const ds = new CoreDataSource({
      apiBase: "/api",
      authToken: "tok-live",
      csrfToken: "csrf-live",
      fetchFn: async (url, init) => {
        requests.push({ url, init });
        if (url.endsWith("/live/smoke/prepare")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              confirmationToken: "once-123",
              approvedPrompt: "Reply with exactly: UAO_ACP_OK",
              requiredConfirmation: "RUN_UAO_ACP_SMOKE",
              expiresAt: "2026-12-21T19:00:00.000Z",
            }),
          };
        }
        if (url.endsWith("/live/smoke")) {
          return {
            ok: true,
            status: 202,
            json: async () => ({ ok: true, started: true, task: { id: "live-1" } }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            mode: "local",
            workspace: "local / TaskEngine",
            executionState: { phase: "running", busy: true, logicallyFinished: false, providerSettled: false, orphanedExecutions: 0 },
            providers: [],
            agents: [],
            tasks: [],
            metrics: { includesSimulations: false, agents: [], summedExecutionMs: 0, elapsedExecutionMs: 0, occupiedMs: 0, activityMs: "unknown", coverage: "complete" },
            events: [],
          }),
        };
      },
    });

    const prep = await ds.prepareLiveSmoke();
    assert.equal(prep.confirmationToken, "once-123");

    const runRes = await ds.runLiveSmoke({
      confirmation: "RUN_UAO_ACP_SMOKE",
      confirmationToken: prep.confirmationToken,
    });
    assert.equal(runRes.ok, true);

    assert.equal(requests[0].url, "/api/live/smoke/prepare");
    assert.equal(requests[0].init.headers["X-UAO-CSRF"], "csrf-live");
    assert.equal(requests[1].url, "/api/live/smoke");
    const body = JSON.parse(requests[1].init.body);
    assert.equal(body.authorizeLiveExecution, true);
    assert.equal(body.confirmation, "RUN_UAO_ACP_SMOKE");
    assert.equal(body.confirmationToken, "once-123");
    ds.dispose();
  });
});

describe("UAO Public Web Edition — BrowserWorkbenchApp & static deployment compatibility", () => {
  it("runs example workflow, empty workspace, agent/task/context lifecycle, redundancy detection, and reset", async () => {
    const doc = createDashboardDocument();
    const scheduler = new FakeScheduler();
    const app = new BrowserWorkbenchApp({
      root: doc,
      preset: "example",
      providerDelayMs: 0,
      requestFrame: scheduler.requestAnimationFrame,
      cancelFrame: scheduler.cancelAnimationFrame,
      reducedMotion: () => true,
    });

    assert.equal(doc.getElementById("nodes").querySelectorAll(".node").length, 5);
    assert.equal(doc.getElementById("modeLabel").textContent, "Simulated");
    assert.ok(
      doc.querySelector(".permission-note").textContent.includes("not a host security boundary")
    );

    // Revoking a newly allowed route while a message is in transit prevents delivery counting.
    app.policyStore.stageRoute("frontend", "design", true);
    app.applyPolicyChanges();
    app._handleTestRoute("frontend", "design");
    assert.equal(app.animator.activeCount, 1);
    app.policyStore.stageRoute("frontend", "design", false);
    app.applyPolicyChanges();
    assert.equal(app.animator.activeCount, 0);
    scheduler.advance(4000);
    assert.equal(app._connectionStats.get("df")?.delivered ?? 0, 0);

    // 1. Run guided example workflow.
    await app.runExampleWorkflow();
    const snap = app.workspace.getSnapshot();
    assert.equal(snap.efficiencySummary.executed, 2);
    assert.equal(snap.efficiencySummary.pending, 1);
    assert.equal(snap.efficiencySummary.reuseRecommended, 1);
    assert.equal(snap.efficiencySummary.savings, "unknown");
    assert.ok(doc.getElementById("wbTaskList").textContent.includes("Reuse recommended"));
    assert.ok(doc.querySelector(".summary-body").textContent.includes("Unknown"));

    // 2. Start empty workspace, add custom worker, create & run custom task, then reset.
    app.startEmptyWorkspace();
    assert.equal(doc.getElementById("nodes").querySelectorAll(".node").length, 1);

    doc.getElementById("wbAgentName").value = "Security Reviewer";
    doc.getElementById("wbAgentRole").value = "Permission audit";
    doc.getElementById("wbAgentContextPolicy").value = "readonly";
    app._handleAddAgent();
    assert.equal(doc.getElementById("nodes").querySelectorAll(".node").length, 2);

    const addedId = app.workspace.getSnapshot().agents[1].id;
    doc.getElementById("wbTaskAgent").value = addedId;
    doc.getElementById("wbTaskDescription").value = "Verify static asset paths";
    await app._handleCreateTask(true);

    const afterRun = app.workspace.getSnapshot();
    assert.equal(afterRun.tasks.length, 1);
    assert.equal(afterRun.tasks[0].task.status, "succeeded");
    assert.ok(afterRun.tasks[0].result.output.includes("Verify static asset paths"));

    // Reset clears tasks while keeping custom workspace preset.
    app.resetWorkspace();
    assert.equal(app.workspace.getSnapshot().tasks.length, 0);
    app.dispose();
  });

  it("locates missing prerequisites and completed steps without changing the workspace", () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, reducedMotion: () => true });
    const byId = id => doc.getElementById(id);
    byId("guideScratchBtn").click();
    for (const [step, id] of [[4, "wbAgentName"], [3, "wbTaskDescription"], [5, "wbContextTitle"]]) {
      byId("guideStep" + step).click();
      assert.equal(byId("guideStep" + step).getAttribute("aria-expanded"), "true");
      byId("guideLocate").click();
      assert.ok(byId(id).classList.contains("guide-target"));
    }
    assert.equal(app.workspace.getSnapshot().tasks.length, 0);
    assert.equal(app.workspace.getSnapshot().contexts.length, 0);
    byId("wbAgentName").value = "Reviewer";
    app._handleAddAgent();
    byId("guideStep1").click();
    assert.match(byId("guideStep1").getAttribute("aria-label"), /completed/);
    byId("guideCloseBtn").click();
    byId("guideToggle").click();
    assert.equal(byId("guideStep1").getAttribute("aria-expanded"), "true");
    assert.equal(app.workspace.getSnapshot().agents.length, 2);
    app.dispose();
  });

  it("rejects unrelated recommendations and failed or queued tasks as guide progress", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    const byId = id => doc.getElementById(id);
    app.startExampleTour();
    byId("wbTaskDescription").value = "[simulate:fail] private input";
    await app._handleCreateTask(true);
    app._openTaskResult(app.workspace.getSnapshot().tasks[0].task.id);
    assert.match(byId("uaoGuide").textContent, /0 of 5/);
    assert.doesNotMatch(byId("wbFeedback").textContent, /private input/);
    assert.match(byId("wbFeedback").textContent, /Technical details/);
    byId("wbTaskDescription").value = "Review";
    await app._handleCreateTask(true);
    const original = app.workspace.getSnapshot().tasks[1];
    await app._handleDuplicateTask(original);
    byId("wbContextTitle").value = "Policy";
    byId("wbContextText").value = "One hour";
    app._handlePublishContext();
    const { current } = app.workspace.getSnapshot().contexts[0];
    byId("wbTaskContextRef").value = `${current.scopeId}|${current.id}|1`;
    byId("wbTaskDescription").value = "Read policy";
    await app._handleCreateTask(false);
    assert.doesNotMatch(byId("guideStep5").getAttribute("aria-label"), /completed/);
    await app._handleStartTask(app.workspace.getSnapshot().tasks.at(-1).task.id);
    byId("guideStep5").click();
    byId("guideLocate").click();
    const source = app.workspace.getSnapshot().tasks.at(-1);
    assert.ok(byId("duplicate-" + source.task.id).classList.contains("guide-target"));
    assert.equal(source.task.status, "succeeded");
    await app._handleDuplicateTask(source);
    assert.match(byId("guideStep5").getAttribute("aria-label"), /completed/);
    assert.equal(app.workspace.getSnapshot().tasks.at(-1).task.status, "queued");
    app.dispose();
  });

  it("snaps nearby coordinates only with Shift and clears guides on cancellation", () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, reducedMotion: () => true });
    const node = doc.getElementById("node-frontend");
    const start = app._nodePositions.frontend;
    const target = app._nodePositions.orchestrator;
    node.dispatchEvent({ type: "pointerdown", clientX: start.x, clientY: start.y });
    const move = { type: "pointermove", clientX: target.x + 3, clientY: start.y + 20 };
    node.dispatchEvent(move);
    assert.equal(app._nodePositions.frontend.x, target.x + 3);
    node.dispatchEvent({ ...move, shiftKey: true });
    assert.equal(app._nodePositions.frontend.x, target.x);
    assert.ok(doc.querySelector(".alignment-guide"));
    node.dispatchEvent({ type: "pointercancel" });
    assert.equal(doc.querySelector(".alignment-guide"), null);
    app.dispose();
  });

  it("supports first-time guide progression, direction presets, context versioning, and direct duplication", async () => {
    const doc = createDashboardDocument();
    const scheduler = new FakeScheduler();
    const app = new BrowserWorkbenchApp({
      root: doc,
      preset: "example",
      providerDelayMs: 0,
      requestFrame: scheduler.requestAnimationFrame,
      cancelFrame: scheduler.cancelAnimationFrame,
      reducedMotion: () => true,
    });

    // Welcome guide shows both starting choices and can be hidden/reopened.
    const guide = doc.getElementById("uaoGuide");
    assert.ok(guide.textContent.includes("Try example workflow"));
    assert.ok(guide.textContent.includes("Start from scratch"));
    doc.getElementById("guideCloseBtn").click();
    assert.ok(guide.classList.contains("hidden"));
    doc.getElementById("guideToggle").click();
    assert.equal(guide.classList.contains("hidden"), false);

    // Start interactive example tour and complete all 5 steps via real actions.
    doc.getElementById("guideExampleBtn").click();
    assert.ok(guide.textContent.includes("0 of 5 done"));

    // Step 1: select agent (prefills sample description and selects that agent).
    app.select("agent", "frontend");
    assert.ok(guide.textContent.includes("1 of 5 done"));
    assert.equal(doc.getElementById("wbTaskAgent").value, "frontend");
    assert.ok(doc.getElementById("wbTaskDescription").value.length > 0);

    // Step 2: run task; Step 3: inspect result.
    await app._handleCreateTask(true);
    assert.ok(guide.textContent.includes("2 of 5 done"));
    const firstTaskId = app.workspace.getSnapshot().tasks[0].task.id;
    app._openTaskResult(firstTaskId);
    assert.ok(guide.textContent.includes("3 of 5 done"));
    assert.ok(doc.getElementById("inspector").textContent.includes("Simulated output"));

    // Step 4: edit connection via direction presets and verify denied/allowed feedback.
    const dfConn = app.policyStore.getConnectionForPair("design", "frontend");
    app.select("connection", dfConn.id);
    const presetWrap = doc.querySelector(".dir-presets");
    assert.ok(presetWrap);
    const presetBtns = presetWrap.querySelectorAll("button");
    assert.equal(presetBtns.length, 4);
    assert.ok(presetBtns.some((b) => b.textContent === "Both directions"));
    assert.ok(presetBtns.some((b) => b.textContent === "No connection"));
    presetBtns.find((b) => b.textContent === "No connection").click();
    app.applyPolicyChanges();
    assert.ok(guide.textContent.includes("4 of 5 done"));

    app._handleTestRoute("frontend", "design");
    assert.ok(doc.getElementById("wbFeedback").textContent.includes("Denied:"));

    // Step 5: create shared context, attach to task, update version, and duplicate task.
    doc.getElementById("wbContextTitle").value = "Session policy";
    doc.getElementById("wbContextText").value = "Sessions expire in 15 minutes";
    app._handlePublishContext();
    const ctx = app.workspace.getSnapshot().contexts[0];
    assert.equal(ctx.current.version, 1);

    doc.getElementById("wbTaskContextRef").value = `${ctx.current.scopeId}|${ctx.current.id}|1`;
    doc.getElementById("wbTaskDescription").value = "Check session timeout";
    await app._handleCreateTask(true);

    // Updating context to v2 marks referencing tasks as outdated.
    app._handleUpdateContext(ctx, "Sessions expire in 30 minutes");
    assert.ok(doc.getElementById("wbTaskList").textContent.includes("Outdated context"));

    // Direct duplication queues a task and surfaces an advisory recommendation (never auto-skipped).
    const secondTask = app.workspace.getSnapshot().tasks[1];
    await app._handleDuplicateTask(secondTask);
    assert.ok(guide.textContent.includes("5 of 5 done"));
    assert.ok(doc.getElementById("wbFeedback").textContent.includes("Reuse recommended"));
    assert.ok(doc.getElementById("wbFeedback").textContent.includes("Nothing was skipped automatically"));

    // Optional agent role falls back to sensible default.
    doc.getElementById("wbAgentName").value = "Release Checker";
    doc.getElementById("wbAgentRole").value = "";
    app._handleAddAgent();
    const added = app.workspace.getSnapshot().agents.find((a) => a.name === "Release Checker");
    assert.ok(added);
    assert.equal(added.role, "Custom agent");

    app.dispose();
  });

  it("ensures static GitHub Pages compatibility with relative paths and zero backend/Node/credential leakage", () => {
    const demoHtml = readFileSync(resolve(repoRoot, "demo/index.html"), "utf8");
    const demoCss = readFileSync(resolve(repoRoot, "demo/dashboard.css"), "utf8");
    const demoBundle = readFileSync(resolve(repoRoot, "demo/demo-bundle.js"), "utf8");

    // Relative asset paths compatible with /universal-agent-orchestrator/ subpath.
    assert.ok(demoHtml.includes('href="./dashboard.css"'));
    assert.ok(demoHtml.includes('src="./demo-bundle.js"'));
    assert.equal(/href="\//i.test(demoHtml), false, "HTML must not use root-absolute asset paths");
    assert.equal(/src="\//i.test(demoHtml), false, "HTML must not use root-absolute script paths");
    assert.equal(/https?:\/\//i.test(demoHtml), false);
    assert.equal(/https?:\/\//i.test(demoCss), false);

    // Zero Node-only, localhost, Control Center, or WSL references in public bundle.
    for (const forbidden of [
      "node:crypto",
      "node:perf_hooks",
      "node:util/types",
      "child_process",
      "CoreDataSource",
      "/api/state",
      "AntigravityWslSmokeProvider",
      "AcpProvider",
      "localhost",
      "127.0.0.1",
      "wsl.exe",
      "uaosmoke",
    ]) {
      assert.equal(
        demoBundle.includes(forbidden),
        false,
        `Public bundle must not contain "${forbidden}"`
      );
    }
  });
});

describe("Public workspace persistence", () => {
  function browser() {
    return {
      localStorage: new MemoryStorage(),
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };
  }

  function mount(host) {
    return new BrowserWorkbenchApp({
      root: createDashboardDocument(), browser: host, reducedMotion: () => true,
    });
  }

  it("starts fresh, saves applied changes and restores exact worker IDs, positions, policies and preferences", () => {
    const host = browser();
    const app = mount(host);
    assert.equal(host.localStorage._map.size, 0);
    assert.ok(app._byId("guideScratchBtn"));
    app.startEmptyWorkspace();
    const worker = { name: "Reader", specialty: "Proof", icon: "check", contextWriteAllowed: false };
    const first = app.workspace.addAgent(worker).agent;
    const second = app.workspace.addAgent(worker).agent;
    app.workspace.removeAgent(first.id);
    app.workspace.addAgent({ name: "Writer", specialty: "Text" });
    app.policyStore.stageRoute("writer", second.id, true);
    app.applyPolicyChanges();
    app.policyStore.stageRoute(second.id, "writer", true);
    app._byId("guideCloseBtn").click();
    app._refs.zoomInBtn.click();
    const node = app._byId("node-writer");
    const before = host.localStorage.getItem("uao.public.workspace");
    node.dispatchEvent({ type: "pointerdown", clientX: 20, clientY: 20, button: 0 });
    node.dispatchEvent({ type: "pointermove", clientX: 50, clientY: 50 });
    assert.equal(host.localStorage.getItem("uao.public.workspace"), before);
    node.dispatchEvent({ type: "pointerup" });
    assert.notEqual(host.localStorage.getItem("uao.public.workspace"), before);
    const restored = mount(host);
    assert.equal(restored._encode(), app._encode());
    assert.equal(restored._tour.hidden, true);
    assert.equal(restored._zoom, 1.15);
    assert.equal(restored.policyStore.canSend("writer", "reader-readonly-2"), true);
    assert.equal(restored.policyStore.canSend(second.id, "writer"), false);
    assert.equal(restored.workspace.publishContext({ title: "Test", text: "Denied", actorAgentId: second.id }).denied, true);
    restored.resetWorkspace();
    const fresh = mount(host);
    assert.equal(fresh.workspace.getSnapshot().agents.length, 5);
    assert.equal(fresh._tour.hidden, false);
    assert.equal(fresh._zoom, 1);
  });

  it("round trips all text versions and invalidation without tasks, provenance claims or execution metrics", async () => {
    const host = browser();
    const app = mount(host);
    const ws = app.workspace;
    ws.publishContext({ id: "spec", title: "Spec", text: "<b>v1</b>", actorAgentId: "design" });
    ws.updateContext({ contextId: "spec", expectedVersion: 1, text: "v2" });
    ws.invalidateContext({ contextId: "spec", expectedVersion: 2 });
    await ws.createTask({ description: "Private draft", agentId: "frontend", autoStart: false });
    const raw = app._encode();
    assert.doesNotMatch(raw, /Private draft|auditSnapshot|providerId|producerSubjectId|executionMetrics/);
    const next = mount(host);
    const snap = next.workspace.getSnapshot();
    assert.equal(next._encode(), raw);
    assert.deepEqual(snap.contexts[0].history.map(v => v.content.text), ["<b>v1</b>", "v2"]);
    assert.equal(snap.contexts[0].current.status, "invalidated");
    assert.equal(snap.contexts[0].current.ownerSubjectId, "operator:workspace");
    assert.equal(snap.tasks.length, 0);
    assert.equal(snap.executionState.busy, false);
    assert.deepEqual(snap.executionMetrics.agents, []);
    assert.equal(snap.executionMetrics.summedExecutionMs, "unknown");
    const other = mount(browser());
    other._replaceWorkspace(decodeWorkspace(raw));
    assert.equal(other._encode(), raw);
  });

  it("rejects malformed, oversized, contradictory or privileged input before replacement", () => {
    const app = mount(browser());
    app.workspace.addAgent({ name: "Custom", specialty: "Task" });
    app.workspace.publishContext({ title: "Spec", text: "Test" });
    const raw = app._encode();
    for (const bad of ["{", "null", " ".repeat(1024 * 1024 + 1)]) assert.throws(() => decodeWorkspace(bad));
    for (const change of [
      d => d.version++, d => d.live = true, d => d.agents[0].id = "worker",
      d => d.agents[1].id = "review", d => d.agents.at(-1).id = "other",
      d => d.agents.at(-1).contextWriteAllowed = "false",
      d => d.agents.at(-1).icon = "hub", d => d.agents[4].contextWriteAllowed = true,
      d => d.agents[0].x = -100000, d => d.agents[0].y = 1.5, d => d.agents[1].command = "external",
      d => d.view = { orientation: "diagonal" },
      d => d.view = { camera: { x: 100000, y: 0 } },
      d => d.view = { extra: true },
      d => d.view = { layouts: { lr: { missing: { x: 10, y: 10 } } } },
      d => d.routes.pop(), d => d.routes.push("design->missing"), d => d.routes.push("design->design"),
      d => d.contexts[0].kind = "unknown", d => d.contexts[0].versions = [],
      d => d.contexts[0].versions[0].actor = "operator", d => d.contexts.push(d.contexts[0]),
    ]) {
      const data = JSON.parse(raw);
      change(data);
      assert.throws(() => decodeWorkspace(JSON.stringify(data)), String(change));
    }
    assert.equal(app._encode(), raw);
  });

  it("bounds replay work even when small versions fit the file size limit", () => {
    const data = JSON.parse(mount(browser())._encode());
    data.contexts = Array.from({ length: 21 }, (_, i) => ({
      id: "spec-" + i, kind: "requirement", invalidated: false,
      versions: Array(50).fill({ title: "Spec", text: "Text" }),
    }));
    assert.throws(() => decodeWorkspace(JSON.stringify(data)), /Context limit/);
  });

  it("coalesces pending edits and checks the revision inside the lock", () => {
    const host = browser();
    const writes = [];
    host.navigator.locks.request = (_, write) => writes.push(write);
    const first = mount(host);
    const second = mount(host);
    first.startEmptyWorkspace();
    first.workspace.addAgent({ name: "Operator", specialty: "Worker" });
    second.startEmptyWorkspace();
    writes.shift()();
    assert.equal(host.localStorage._map.size, 0);
    for (const write of writes) write();
    assert.match(second._refs.resetBtn.textContent, /Conflict/);
    const restored = mount(host);
    assert.equal(restored._encode(), first._encode());
    assert.notEqual(restored.workspace.getSnapshot().agents[1].id, "operator");
  });

  it("keeps the active instance on failed or cancelled file previews", async () => {
    const app = mount(browser());
    const original = app.workspace;
    const dialog = app._doc.querySelector("dialog");
    dialog.showModal = () => {};
    dialog.close = () => dialog.dispatchEvent({ type: "close" });
    const input = dialog.querySelector("input");
    const select = async raw => {
      input.files = [{ size: raw.length, text: async () => raw }];
      input.dispatchEvent({ type: "change" });
      await Promise.resolve();
    };
    app._refs.resetBtn.click();
    await select("{");
    assert.match(dialog.textContent, /Import failed/);
    const incoming = mount(browser());
    incoming.startEmptyWorkspace();
    await select(incoming._encode());
    dialog.querySelectorAll("button").find(b => b.textContent === "Cancel").click();
    assert.equal(app.workspace, original);
    assert.equal(app.workspace.getSnapshot().agents.length, 5);
  });

  it("preserves the last save on quota failure and retries without bypassing a stale tab", async () => {
    const host = browser();
    const app = mount(host);
    app.startEmptyWorkspace();
    const stale = mount(host);
    const write = host.localStorage.setItem;
    host.localStorage.setItem = () => { throw new Error("quota"); };
    app.workspace.addAgent({ name: "Plan", specialty: "Text" });
    await Promise.resolve();
    assert.match(app._refs.resetBtn.textContent, /Save failed/);
    assert.equal(mount(host).workspace.getSnapshot().agents.length, 1);
    host.localStorage.setItem = write;
    await app._save();
    assert.equal(mount(host)._encode(), app._encode());
    stale.resetWorkspace();
    assert.match(stale._refs.resetBtn.textContent, /Conflict/);
    assert.equal(mount(host)._encode(), app._encode());
  });

  it("protects unreadable local data until explicit recovery and tolerates disabled storage", () => {
    const host = browser();
    host.localStorage.setItem("uao.public.workspace", "broken");
    const app = mount(host);
    app.startEmptyWorkspace();
    assert.match(app._refs.resetBtn.textContent, /Restore failed/);
    assert.equal(host.localStorage.getItem("uao.public.workspace"), "broken");
    app.resetWorkspace();
    assert.equal(mount(host)._encode(), app._encode());
    const offline = mount({ get localStorage() { throw new Error("disabled"); } });
    offline.startEmptyWorkspace();
    assert.match(offline._refs.resetBtn.textContent, /Unsaved/);
    assert.equal(decodeWorkspace(offline._encode()).engine.getSnapshot().agents.length, 1);
  });
});


describe("UAO 0.8.5 workspace layout and usability", () => {
  const mount = () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    return { doc, app };
  };

  it("places the guide above the workspace and the graph between editor and inspector", () => {
    const doc = createDashboardDocument();
    const workspace = doc.querySelector(".workspace");
    const networkPanel = doc.createElement("section");
    networkPanel.setAttribute("class", "panel network-panel");
    const inspectorPanel = doc.createElement("aside");
    inspectorPanel.setAttribute("class", "panel inspector");
    workspace.append(networkPanel, inspectorPanel);
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const main = doc.querySelector("main");
      const panel = doc.getElementById("webWorkbenchPanel");
      assert.ok(panel.parentNode === workspace, "workbench panel should mount inside .workspace");
      const children = Array.from(workspace.childNodes);
      const order = [panel, networkPanel, inspectorPanel].map(el => children.indexOf(el));
      assert.deepEqual(order, [...order].sort((a, b) => a - b));
      assert.ok(order.every(i => i >= 0));
      const mainChildren = Array.from(main.childNodes);
      assert.ok(mainChildren.indexOf(doc.getElementById("uaoGuide")) < mainChildren.indexOf(workspace));
    } finally {
      app.dispose();
    }
  });

  it("labels the task form by purpose and keeps guide instructions in sync with those labels", () => {
    const { doc, app } = mount();
    const form = doc.getElementById("wbTaskForm").textContent;
    for (const label of ["New task", "Task description", "Assign to agent", "Shared context (optional)"]) {
      assert.ok(form.includes(label) || doc.getElementById("wbTaskContextRef").parentNode.textContent.includes(label), label);
    }
    app.startExampleTour();
    app._tour.expanded = 1;
    app._renderGuide(app.workspace.getSnapshot());
    assert.match(doc.getElementById("guideDetail").textContent, /Assign to agent/);
    app._tour.expanded = 4;
    app._renderGuide(app.workspace.getSnapshot());
    assert.match(doc.getElementById("guideDetail").textContent, /Shared context \(optional\)/);
    app.dispose();
  });

  it("shows a task count and keeps a failed task visibly distinct", async () => {
    const { doc, app } = mount();
    assert.equal(doc.getElementById("wbPane-tasks").textContent.includes("Tasks ("), false);
    doc.getElementById("wbTaskDescription").value = "[simulate:fail] check";
    await app._handleCreateTask(true);
    doc.getElementById("wbTaskDescription").value = "Plain task";
    await app._handleCreateTask(false);
    assert.match(doc.getElementById("wbPane-tasks").textContent, /Tasks \(2\)/);
    const rows = doc.getElementById("wbTaskList").querySelectorAll(".local-task-row");
    assert.deepEqual(Array.from(rows).map(r => r.getAttribute("data-status")).sort(), ["failed", "queued"]);
    assert.equal(app.workspace.getSnapshot().tasks.filter(t => t.task.status === "running").length, 0);
    app.dispose();
  });

  it("explains the difference between duplicate, reuse and non-reusable work without claiming execution", () => {
    const { doc, app } = mount();
    const text = doc.getElementById("wbPane-efficiency").textContent;
    assert.match(text, /Possible duplicate: similar work exists/);
    assert.match(text, /Reuse recommended: an identical read-only task already succeeded/);
    assert.match(text, /change state are never reused/);
    assert.match(text, /nothing has been executed or skipped/);
    app.dispose();
  });

  it("states that model inference is simulated in the header", () => {
    const { doc, app } = mount();
    assert.match(doc.getElementById("modeIndicator").title, /simulated, not real AI inference/);
    app.dispose();
  });

  it("keeps the responsive layout rules in the stylesheet and the generated demo copy", () => {
    const css = readFileSync(resolve(repoRoot, "dashboard", "styles", "dashboard.css"), "utf8");
    assert.match(css, /@media \(max-width: 1239px\)/);
    assert.match(css, /\.web \.workspace \{\s*grid-row: 3;\s*display: flex/);
    assert.match(css, /grid-template-rows: auto minmax\(0, 1fr\)/);
    assert.match(css, /@media \(max-width: 540px\)/);
    assert.equal(readFileSync(resolve(repoRoot, "demo", "dashboard.css"), "utf8"), css);
  });
});
describe("Browser recommendation integrity", () => {
  it("expires the copy across the list, inspector and Efficiency without dispatching it", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0 });
    const ws = app.workspace;
    const text = id => doc.getElementById(id).textContent;
    try {
      ws.publishContext({ id: "a", title: "title", text: "text" });
      await ws.createTask({ description: "Check", agentId: "frontend", autoStart: true,
        contextRefs: [{ scopeId: "workspace", contextId: "a", version: 1 }] });
      await app._handleDuplicateTask(ws.getSnapshot().tasks[0]);
      assert.match(text("wbTaskList"), /Reuse recommended/);
      assert.match(text("inspector"), /Reuse recommended/);
      assert.match(text("wbPane-efficiency"), /Recommended reuse \(advisory\)1/);
      assert.match(text("wbFeedback"), /Reuse recommended/);
      ws.invalidateContext({ contextId: "a" });
      assert.doesNotMatch(text("wbTaskList") + text("inspector") + text("wbFeedback"), /Reuse recommended/);
      assert.match(text("inspector"), /Recommendation expired: attached context was invalidated/);
      assert.match(text("wbPane-efficiency"), /No current recommendations/);
      assert.match(text("wbPane-efficiency"), /Recommended reuse \(advisory\)0/);
      assert.equal(ws.getSnapshot().tasks[1].task.status, "queued");
    } finally { app.dispose(); }
  });

  it("requires the selected source to be the verified match, even with identical earlier work", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0 });
    const ws = app.workspace;
    try {
      doc.getElementById("guideExampleBtn").click();
      ws.publishContext({ id: "a", title: "title", text: "text" });
      const task = { description: "Check", agentId: "frontend", autoStart: true,
        contextRefs: [{ scopeId: "workspace", contextId: "a", version: 1 }] };
      await ws.createTask(task);
      await ws.createTask(task);
      const [older, newer] = ws.getSnapshot().tasks;
      const progress = () => doc.getElementById("guideStep5").getAttribute("aria-label");
      await app._handleDuplicateTask(older);
      assert.equal(ws.getSnapshot().tasks.at(-1).efficiencyDecision.candidateTaskId, newer.task.id);
      assert.doesNotMatch(progress(), /completed/);
      ws.invalidateContext({ contextId: "a" });
      await app._handleDuplicateTask(ws.getSnapshot().tasks[1]);
      assert.doesNotMatch(progress(), /completed/);
      assert.equal(ws.getSnapshot().tasks.length, 3);
    } finally { app.dispose(); }
  });
});

describe("UAO 0.8.7 — Guided workflow, inspector navigation, node readability, and queue usability", () => {
  it("guides step 5 progressively across all 6 milestones and adapts Show me where without mutating state", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    const byId = id => doc.getElementById(id);
    try {
      byId("guideExampleBtn").click();
      byId("guideStep5").click();

      // Milestone 1: publish shared context
      assert.match(byId("guideStep5Action").textContent, /Next \(1\/5\)/);
      byId("guideLocate").click();
      assert.ok(byId("wbContextTitle").classList.contains("guide-target"));

      // Opening Efficiency early must not complete step 5 or milestone 6
      byId("wbTab-efficiency").click();
      assert.doesNotMatch(byId("guideStep5").getAttribute("aria-label"), /completed/);
      assert.equal(app._tour.flags.efficiencyReviewed, undefined);

      // Publish valid context -> advances to milestone 2 (attach context)
      byId("wbContextTitle").value = "Session policy";
      byId("wbContextText").value = "Sessions expire in 15 minutes";
      app._handlePublishContext();
      assert.match(byId("guideStep5Action").textContent, /Next \(2\/5\)/);
      const ctx = app.workspace.getSnapshot().contexts[0].current;
      byId("guideLocate").click();
      assert.ok(byId("use-" + ctx.id).classList.contains("guide-target"));

      // Attach context + switch to mutates_state -> milestone 3 (read-only type)
      byId("use-" + ctx.id).click();
      byId("wbTaskEffect").value = "mutates_state";
      byId("wbTaskEffect").dispatchEvent({ type: "change" });
      assert.match(byId("guideStep5Action").textContent, /Next \(3\/5\)/);
      byId("guideLocate").click();
      assert.ok(byId("wbTaskEffect").classList.contains("guide-target"));
      // Show me where reveals enclosing <details> without changing the select value
      assert.equal(byId("wbTaskEffect").value, "mutates_state");
      assert.equal(byId("wbTaskEffect").parentNode.parentNode.parentNode.open, true);

      // Switch to pure_query -> milestone 4 (run to success)
      byId("wbTaskEffect").value = "pure_query";
      byId("wbTaskEffect").dispatchEvent({ type: "change" });
      assert.match(byId("guideStep5Action").textContent, /Next \(4\/5\)/);

      // Failed task shows recovery note and stays on milestone 4
      byId("wbTaskDescription").value = "[simulate:fail] bad run";
      await app._handleCreateTask(true);
      assert.match(byId("guideStep5Action").textContent, /Next \(4\/5\)/);
      assert.match(byId("guideStep5Action").textContent, /failed/i);

      // Successful read-only task -> milestone 5 (duplicate)
      byId("wbTaskDescription").value = "Check session timeout";
      await app._handleCreateTask(true);
      const source = app.workspace.getSnapshot().tasks.at(-1);
      assert.match(byId("guideStep5Action").textContent, /Next \(5\/5\)/);
      byId("guideLocate").click();
      assert.ok(byId("duplicate-" + source.task.id).classList.contains("guide-target"));

      // Duplicate -> step 5 done, copy remains queued, unambiguous completed messaging (never Next 6/6)
      await app._handleDuplicateTask(source);
      assert.match(byId("guideStep5").getAttribute("aria-label"), /completed/);
      assert.equal(app.workspace.getSnapshot().tasks.at(-1).task.status, "queued");
      assert.doesNotMatch(byId("uaoGuide").textContent, /Next \(6\/6\)/);
      assert.match(byId("guideStep5Action").textContent, /Completed/);

      // Opening Efficiency with active reuse recommendation completes milestone 6
      byId("wbTab-efficiency").click();
      const milestones = byId("guideStep5Milestones").querySelectorAll("li");
      assert.equal(milestones.length, 6);
      assert.ok(milestones.every(li => li.classList.contains("done")));
    } finally {
      app.dispose();
    }
  });

  it("auto-advances expanded guidance on genuine completion while preserving manual review and hidden state", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    const byId = id => doc.getElementById(id);
    try {
      byId("guideExampleBtn").click();
      // Explicitly click step 1 while incomplete; completing it must advance to step 2
      byId("guideStep1").click(); // collapses step 1
      byId("guideStep1").click(); // expands step 1 explicitly
      assert.equal(byId("guideStep1").getAttribute("aria-expanded"), "true");
      app.select("agent", "frontend");
      assert.equal(byId("guideStep2").getAttribute("aria-expanded"), "true");

      // Manually inspect completed step 1 -> stays on step 1
      byId("guideStep1").click();
      assert.equal(byId("guideStep1").getAttribute("aria-expanded"), "true");

      // Hide guide, complete step 2 -> guide must remain hidden
      byId("guideCloseBtn").click();
      assert.ok(byId("uaoGuide").classList.contains("hidden"));
      byId("wbTaskDescription").value = "Check layout";
      await app._handleCreateTask(true);
      assert.ok(byId("uaoGuide").classList.contains("hidden"));
    } finally {
      app.dispose();
    }
  });

  it("navigates inspector reliably between result, matching task, and originating task with predictable focus", async () => {
    const doc = createDashboardDocument();
    const focused = [];
    const origCreate = doc.createElement.bind(doc);
    doc.createElement = tag => {
      const el = origCreate(tag);
      el.focus = () => focused.push(el.id || el.tagName);
      return el;
    };
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    const byId = id => doc.getElementById(id);
    try {
      byId("wbContextTitle").value = "API";
      byId("wbContextText").value = "v1 contract";
      app._handlePublishContext();
      const ctx = app.workspace.getSnapshot().contexts[0].current;
      byId("use-" + ctx.id).click();
      byId("wbTaskDescription").value = "Audit API";
      await app._handleCreateTask(true);
      const original = app.workspace.getSnapshot().tasks[0];
      await app._handleDuplicateTask(original);
      const copy = app.workspace.getSnapshot().tasks[1];

      // Open copy from Efficiency -> stays on Efficiency, selects copy, focuses heading
      byId("wbTab-efficiency").click();
      const viewTaskBtn = byId("wbEfficiencyRecs").querySelectorAll("button").find(b => b.textContent === "View task");
      assert.ok(viewTaskBtn);
      viewTaskBtn.click();
      assert.equal(app._activeWorkbenchTab, "efficiency");
      assert.equal(app._selection.id, copy.task.id);
      assert.equal(focused.at(-1), "inspectorHeading");

      // Click View matching task -> selects original, shows Back button, focuses heading
      const matchBtn = byId("viewMatchingTaskBtn");
      assert.ok(matchBtn);
      matchBtn.click();
      assert.equal(app._selection.id, original.task.id);
      assert.ok(byId("inspectorBackTaskBtn"));
      assert.equal(focused.at(-1), "inspectorHeading");

      // Click Back to originating task -> returns to copy and clears Back button
      byId("inspectorBackTaskBtn").click();
      assert.equal(app._selection.id, copy.task.id);
      assert.equal(byId("inspectorBackTaskBtn"), null);
      assert.equal(focused.at(-1), "inspectorHeading");
    } finally {
      app.dispose();
    }
  });

  it("truncates long graph node labels safely with clipPath while retaining full accessible text", () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const longName = "Enterprise Security & Compliance Auditor";
      const longRole = "Continuous Static Analysis & Policy Verification";
      const res = app.workspace.addAgent({
        name: longName,
        specialty: longRole,
        contextWriteAllowed: false,
      });
      assert.equal(res.ok, true);
      const node = doc.getElementById("node-" + res.agent.id);
      assert.ok(node);
      assert.ok(node.querySelector("clipPath"), "node must include clipPath boundary");
      const title = node.querySelector("title");
      assert.ok(title && title.textContent.includes(longName) && title.textContent.includes(longRole));
      assert.ok(node.getAttribute("aria-label").includes(longName));
      const nameEl = node.querySelector(".name");
      const roleEl = node.querySelector(".role");
      assert.ok(nameEl.textContent.endsWith("…"));
      assert.ok(roleEl.textContent.endsWith("…"));
      assert.equal(nameEl.getAttribute("data-full-text"), longName);
      assert.ok(roleEl.getAttribute("data-full-text").includes(longRole));
      assert.equal(node.querySelector(".node-bg").getAttribute("width"), "208");
      assert.equal(node.querySelector(".node-bg").getAttribute("height"), "88");
    } finally {
      app.dispose();
    }
  });

  it("allows queuing and cancelling tasks cleanly while another task is actively running", async () => {
    const doc = createDashboardDocument();
    const scheduler = new FakeScheduler();
    const app = new BrowserWorkbenchApp({
      root: doc,
      providerDelayMs: 80,
      requestFrame: scheduler.requestAnimationFrame,
      cancelFrame: scheduler.cancelAnimationFrame,
      reducedMotion: () => true,
    });
    const byId = id => doc.getElementById(id);
    try {
      byId("wbTaskDescription").value = "Long running task";
      const runPromise = app._handleCreateTask(true);
      await new Promise(resolve => setTimeout(resolve, 10));

      // While task 1 is running: input already cleared, Run task disabled, Queue for later ENABLED
      assert.equal(byId("wbTaskDescription").value, "");
      assert.equal(byId("wbCreateAndRunBtn").disabled, true);
      assert.equal(byId("wbQueueTaskBtn").disabled, false);

      // User can queue task 2 while task 1 is running
      byId("wbTaskDescription").value = "Queued while busy";
      await app._handleCreateTask(false);
      assert.equal(app.workspace.getSnapshot().tasks.length, 2);
      const [t1, t2] = app.workspace.getSnapshot().tasks;
      assert.equal(t1.task.status, "running");
      assert.equal(t2.task.status, "queued");
      assert.equal(byId("run-" + t2.task.id).disabled, true);
      assert.doesNotMatch(byId("wbFeedback").textContent, /Run now/);

      // Trying to Run task while busy refuses cleanly without creating a third task
      byId("wbTaskDescription").value = "Should not start yet";
      await app._handleCreateTask(true);
      assert.equal(app.workspace.getSnapshot().tasks.length, 2);
      assert.match(byId("wbFeedback").textContent, /Queue for later/);

      // Cancel running task 1 -> frees engine and re-enables Run on task 2
      app._handleCancelTask(t1.task.id);
      await runPromise;
      assert.equal(app.workspace.getSnapshot().tasks[0].task.status, "cancelled");
      assert.equal(byId("wbCreateAndRunBtn").disabled, false);
      assert.equal(byId("run-" + t2.task.id).disabled, false);
      assert.doesNotMatch(byId("wbFeedback").textContent, /View result/);

      // Now task 2 can be explicitly started and finishes cleanly
      await app._handleStartTask(t2.task.id);
      assert.equal(app.workspace.getSnapshot().tasks[1].task.status, "succeeded");
    } finally {
      app.dispose();
    }
  });
});

describe("Web workspace interaction regressions", () => {
  it("accepts a single submission before the create promise settles", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0 });
    try {
      doc.getElementById("wbTaskDescription").value = "One request";
      const pending = app._handleCreateTask(true);
      assert.equal(doc.getElementById("wbCreateAndRunBtn").disabled, true);
      await app._handleCreateTask(false);
      await pending;
      const { tasks } = app.workspace.getSnapshot();
      assert.equal(tasks.length, 1);
      assert.equal(tasks[0].task.status, "succeeded");
    } finally { app.dispose(); }
  });

  it("keeps an unrelated context version from completing the selected workflow", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0 });
    try {
      app.startExampleTour();
      const ws = app.workspace;
      ws.publishContext({ id: "policy", title: "Policy", text: "First" });
      await ws.createTask({ description: "First check", agentId: "frontend", autoStart: true,
        contextRefs: [{ scopeId: "workspace", contextId: "policy", version: 1 }] });
      app._handleUpdateContext(ws.getSnapshot().contexts[0], "Second");
      doc.getElementById("wbTaskContextRef").value = "workspace|policy|2";
      await app._handleDuplicateTask(ws.getSnapshot().tasks[0]);
      assert.equal(ws.getSnapshot().tasks.at(-1).efficiencyDecision.kind, "reusable_result");
      assert.doesNotMatch(doc.getElementById("guideStep5").getAttribute("aria-label"), /completed/);
      app.select("context", "policy");
      assert.match(doc.getElementById("inspector").textContent, /Version 2.*Second.*Version 1.*First/);
    } finally { app.dispose(); }
  });

  it("keeps manual positions when a new worker would occupy one and rejects overlapping drops", () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc });
    try {
      const node = doc.getElementById("node-design");
      const startDesign = { ...app._nodePositions.design };
      const frontendPos = { ...app._nodePositions.frontend };
      const drag = (dx, dy) => {
        node.dispatchEvent({ type: "pointerdown", clientX: 100, clientY: 100 });
        node.dispatchEvent({ type: "pointermove", clientX: 100 + dx, clientY: 100 + dy });
        node.dispatchEvent({ type: "pointerup" });
      };
      // Dropping Designer directly onto Frontend reverts to original position.
      drag(frontendPos.x - startDesign.x, frontendPos.y - startDesign.y);
      assert.deepEqual(app._nodePositions.design, startDesign);
      // Dragging Designer into open space below Bug reviewer is preserved when adding a worker.
      drag(0, 390);
      const movedDesign = { ...app._nodePositions.design };
      assert.equal(movedDesign.y, startDesign.y + 390);
      const worker = app.workspace.addAgent({ name: "Reader", specialty: "Proof" }).agent;
      assert.deepEqual(app._nodePositions.design, movedDesign);
      const { x, y } = app._nodePositions[worker.id];
      assert.ok(Math.abs(x - movedDesign.x) >= worker.w || Math.abs(y - movedDesign.y) >= worker.h);
    } finally { app.dispose(); }
  });

  it("does not amplify permission audit entries during node drags, selection, tab switching or audit inspection", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const initialSnap = app._snap();
      const initialRecorded = initialSnap.auditSnapshot.totalRecorded;
      assert.equal(initialRecorded, 19);
      assert.equal(initialSnap.auditSnapshot.droppedEntries, 0);

      // Simulate repeated node drag moves, selection, tab switching, filters and audit inspection.
      const node = doc.getElementById("node-design");
      node.dispatchEvent({ type: "pointerdown", clientX: 100, clientY: 100, pointerId: 1 });
      for (let i = 1; i <= 50; i++) {
        node.dispatchEvent({ type: "pointermove", clientX: 100 + (i % 10), clientY: 100 + i * 2, pointerId: 1 });
      }
      node.dispatchEvent({ type: "pointerup", clientX: 100, clientY: 200, pointerId: 1 });

      app.select("agent", "backend");
      app.select("agent", "frontend");
      app.setNetworkTab("matrix");
      app.setNetworkTab("graph");
      doc.getElementById("wbTab-efficiency").click();
      doc.getElementById("guideToggle").click();
      doc.getElementById("guideToggle").click();
      doc.getElementById("zoomIn").click();
      doc.getElementById("zoomOut").click();
      doc.getElementById("zoomReset").click();

      const afterUiSnap = app._snap();
      assert.equal(afterUiSnap.auditSnapshot.totalRecorded, initialRecorded);
      assert.match(doc.getElementById("footerPolicy").textContent, new RegExp(`${initialRecorded} audit decisions`));
      assert.match(
        doc.getElementById("wbPane-efficiency").textContent,
        new RegExp(`Permission audit log \\(${initialRecorded} recorded · ${initialRecorded}/1000 retained\\)`)
      );

      // Executing one task still records legitimate core permission decisions without overflow.
      doc.getElementById("wbTaskDescription").value = "Audit regression check";
      await app._handleCreateTask(true);
      const afterTaskSnap = app._snap();
      const taskDelta = afterTaskSnap.auditSnapshot.totalRecorded - initialRecorded;
      assert.ok(taskDelta > 0 && taskDelta < 120, `expected modest audit delta for 1 task, got ${taskDelta}`);
      assert.equal(afterTaskSnap.auditSnapshot.droppedEntries, 0);
      const recordedActions = new Set(afterTaskSnap.auditSnapshot.entries.map(e => e.action));
      for (const required of ["task.create", "task.queue", "task.start", "audit.read"]) {
        assert.ok(recordedActions.has(required), `missing legitimate audit action: ${required}`);
      }

      // Explicit denial for read-only agent remains enforced and audited with opaque refs.
      const denied = app.workspace.publishContext({
        title: "Blocked write",
        text: "Should be denied",
        actorAgentId: "review",
      });
      assert.equal(denied.ok, false);
      assert.equal(denied.denied, true);
      const afterDeny = app._snap().auditSnapshot;
      const denyEntry = afterDeny.entries.find(e => !e.allowed && e.action === "context.create");
      assert.ok(denyEntry, "expected denied context.create entry in audit log");
      assert.match(denyEntry.subjectId, /^opaque:subject:[0-9a-f]{16}$/);
      assert.match(doc.getElementById("footerPolicy").textContent, new RegExp(`${afterDeny.totalRecorded} audit decisions`));
    } finally { app.dispose(); }
  });

  it("distinguishes recorded, retained and evicted audit counts in labels when bounded retention overflows", () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const base = app._snap();
      const overflowSnap = {
        ...base,
        auditSnapshot: {
          ...base.auditSnapshot,
          maxEntries: 1000,
          totalRecorded: 1250,
          droppedEntries: 250,
          entries: base.auditSnapshot.entries,
        },
      };
      app._renderEfficiencyTab(overflowSnap);
      app._renderFooter(overflowSnap);
      assert.match(
        doc.getElementById("footerPolicy").textContent,
        /1250 audit decisions \(\d+ retained\)/
      );
      assert.match(
        doc.getElementById("wbPane-efficiency").textContent,
        /Permission audit log \(1250 recorded · \d+\/1000 retained · 250 evicted\)/
      );
    } finally { app.dispose(); }
  });

  it("keeps cached presentation snapshot fresh across permissions, context, tasks, agents, reset, import and restore", async () => {
    const browser = {
      localStorage: new MemoryStorage(),
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({
      root: doc,
      browser,
      providerDelayMs: 0,
      reducedMotion: () => true,
    });
    try {
      // 1. Permission application and revocation update cached snapshot and live enforcement.
      const rev0 = app._snap().policyRevision;
      app.policyStore.stageRoute("frontend", "design", true);
      app.applyPolicyChanges();
      assert.equal(app._snap().policyRevision, rev0 + 1);
      assert.ok(app._snap().directedRoutes.includes("frontend->design"));
      assert.equal(app.workspace.evaluateCommunication("frontend", "design").allowed, true);

      app.policyStore.stageRoute("frontend", "design", false);
      app.applyPolicyChanges();
      assert.equal(app._snap().policyRevision, rev0 + 2);
      assert.equal(app._snap().directedRoutes.includes("frontend->design"), false);
      assert.equal(app.workspace.evaluateCommunication("frontend", "design").allowed, false);
      app._handleTestRoute("frontend", "design");
      assert.equal(app._snap().counts.denied, 1);

      // 2. Context publication and invalidation update cached snapshot immediately.
      doc.getElementById("wbContextTitle").value = "Freshness spec";
      doc.getElementById("wbContextText").value = "Initial policy text";
      app._handlePublishContext();
      assert.equal(app._snap().contexts.length, 1);
      assert.equal(app._snap().contexts[0].current.status, "active");
      app._handleInvalidateContext(app._snap().contexts[0]);
      assert.equal(app._snap().contexts[0].current.status, "invalidated");
      assert.match(doc.getElementById("wbContextList").textContent, /invalidated/);

      // 3. Task creation, execution, completion and cancellation update cached snapshot.
      doc.getElementById("wbTaskDescription").value = "Run to completion";
      await app._handleCreateTask(true);
      assert.equal(app._snap().tasks.length, 1);
      assert.equal(app._snap().tasks[0].task.status, "succeeded");
      assert.equal(app._snap().executionState.busy, false);

      doc.getElementById("wbTaskDescription").value = "Queue then cancel";
      await app._handleCreateTask(false);
      assert.equal(app._snap().tasks.length, 2);
      const queuedId = app._snap().tasks[1].task.id;
      assert.equal(app._snap().tasks[1].task.status, "queued");
      app._handleCancelTask(queuedId);
      assert.equal(app._snap().tasks.find(t => t.task.id === queuedId).task.status, "cancelled");

      // 4. Agent addition and removal update cached snapshot and clear stale selection.
      doc.getElementById("wbAgentName").value = "Temp Auditor";
      doc.getElementById("wbAgentRole").value = "Freshness check";
      app._handleAddAgent();
      const added = app._snap().agents.find(a => a.name === "Temp Auditor");
      assert.ok(added, "added agent must appear in cached snapshot");
      app.select("agent", added.id);
      app._handleRemoveAgent(added.id);
      assert.equal(app._snap().agents.some(a => a.id === added.id), false);
      assert.equal(app._selection.type, "none");

      // 5. Workspace replacement/import, reset and storage restoration refresh cached snapshot.
      const encoded = app._encode();
      app.startEmptyWorkspace();
      assert.equal(app._snap().preset, "empty");
      assert.equal(app._snap().agents.length, 1);
      assert.equal(app._snap().tasks.length, 0);

      const imported = decodeWorkspace(encoded, app._engineOptions);
      assert.equal(app._replaceWorkspace(imported), true);
      await Promise.resolve();
      assert.equal(app._snap().agents.length, 5);
      assert.equal(app._snap().contexts.length, 1);
      assert.equal(app._snap().contexts[0].current.status, "invalidated");
      assert.equal(app._snap().tasks.length, 0);

      // Fresh app restores persisted workspace from storage into its initial cached snapshot.
      const doc2 = createDashboardDocument();
      const restoredApp = new BrowserWorkbenchApp({
        root: doc2,
        browser,
        providerDelayMs: 0,
        reducedMotion: () => true,
      });
      try {
        assert.equal(restoredApp._snap().agents.length, 5);
        assert.equal(restoredApp._snap().contexts.length, 1);
        assert.equal(restoredApp._snap().contexts[0].current.status, "invalidated");
        assert.equal(restoredApp._snap().tasks.length, 0);

        restoredApp.resetWorkspace();
        assert.equal(restoredApp._snap().contexts.length, 0);
        assert.equal(restoredApp._snap().tasks.length, 0);
      } finally {
        restoredApp.dispose();
      }
    } finally { app.dispose(); }
  });
});

describe("UAO 0.9.1 — Graph camera, hierarchical layout, persistence, navigation, copy and onboarding", () => {
  it("converts world<->screen coordinates accurately across pan offsets and zoom levels and supports pointer-anchored zoom", () => {
    const cases = [
      { cam: { x: 0, y: 0, zoom: 1 }, pt: { x: 250, y: 120 } },
      { cam: { x: -420.5, y: -180.25, zoom: 0.5 }, pt: { x: -120, y: 400 } },
      { cam: { x: 960, y: -320, zoom: 2.25 }, pt: { x: 1120, y: -45 } },
      { cam: { x: -1500, y: 2400, zoom: 0.25 }, pt: { x: -800, y: 2800 } },
    ];
    for (const { cam, pt } of cases) {
      const screen = worldToScreen(pt.x, pt.y, cam);
      const back = screenToWorld(screen.x, screen.y, cam);
      assert.ok(Math.abs(back.x - pt.x) < 1e-6);
      assert.ok(Math.abs(back.y - pt.y) < 1e-6);
    }

    // Pointer-anchored zoom keeps the world coordinate under the cursor stationary on screen.
    const cam0 = { x: -200, y: 150, zoom: 0.8 };
    const anchorScreen = { x: 340, y: 210 };
    const worldBefore = screenToWorld(anchorScreen.x, anchorScreen.y, cam0);
    const cam1 = zoomCameraAtPoint(cam0, 1.75, anchorScreen.x, anchorScreen.y);
    const screenAfter = worldToScreen(worldBefore.x, worldBefore.y, cam1);
    assert.ok(Math.abs(screenAfter.x - anchorScreen.x) < 0.05);
    assert.ok(Math.abs(screenAfter.y - anchorScreen.y) < 0.05);

    // Panning delta scales inversely with zoom.
    const panned = panCameraByScreenDelta({ x: 100, y: 50, zoom: 2 }, 40, -20);
    assert.equal(panned.x, 80);
    assert.equal(panned.y, 60);

    // ViewBox maps 1 world unit = zoom CSS pixels (no inverse shrinking on resize).
    const vbWide = computeCameraViewBox({ x: 10, y: 20, zoom: 1 }, 1200, 700);
    const vbNarrow = computeCameraViewBox({ x: 10, y: 20, zoom: 1 }, 600, 700);
    assert.equal(vbWide.width, 1200);
    assert.equal(vbNarrow.width, 600);
    assert.equal(vbWide.x, vbNarrow.x);

    // Fit vs Reset zoom have distinct behavior.
    const nodes = [
      { id: "a", w: 208, h: 88 },
      { id: "b", w: 208, h: 88 },
    ];
    const farPositions = { a: { x: -1600, y: -900 }, b: { x: 1400, y: 800 } };
    const fitCam = computeFitCamera(nodes, farPositions, 1000, 600, { padding: 48 });
    assert.ok(fitCam.zoom < 1, "Fit view must zoom out to frame distant nodes");
    for (const n of nodes) {
      const topLeft = worldToScreen(farPositions[n.id].x, farPositions[n.id].y, fitCam);
      const botRight = worldToScreen(farPositions[n.id].x + n.w, farPositions[n.id].y + n.h, fitCam);
      assert.ok(topLeft.x >= -1 && topLeft.y >= -1 && botRight.x <= 1001 && botRight.y <= 601);
    }
    const resetCam = computeResetZoomCamera(fitCam, 1000, 600);
    assert.equal(resetCam.zoom, 1);
  });

  it("supports unbounded dragging into negative/far world coords across zoom levels, Shift alignment, wheel zoom, background pan, keyboard nav and cancel recovery", () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const node = doc.getElementById("node-design");
      const startPos = { ...app._nodePositions.design };

      // Drag at zoom 0.5x into negative world coordinates beyond legacy bounds.
      app.graphView.setCamera({ x: -100, y: -50, zoom: 0.5 });
      node.dispatchEvent({ type: "pointerdown", clientX: 200, clientY: 200, pointerId: 3, button: 0 });
      node.dispatchEvent({ type: "pointermove", clientX: 0, clientY: 50, pointerId: 3 });
      // At zoom 0.5, -200 screen px = -400 world units, -150 screen px = -300 world units.
      assert.equal(app._nodePositions.design.x, startPos.x - 400);
      assert.equal(app._nodePositions.design.y, startPos.y - 300);
      assert.ok(app._nodePositions.design.x < 0, "must allow negative X coordinates");
      assert.ok(app._nodePositions.design.y < 0, "must allow negative Y coordinates");
      assert.ok(doc.body.classList.contains("graph-interacting"));
      node.dispatchEvent({ type: "pointerup", clientX: 0, clientY: 50, pointerId: 3 });
      assert.equal(doc.body.classList.contains("graph-interacting"), false);

      // Drag at zoom 2x far past the old 1000x550 boundary.
      const movedPos = { ...app._nodePositions.design };
      app.graphView.setCamera({ x: 0, y: 0, zoom: 2 });
      node.dispatchEvent({ type: "pointerdown", clientX: 100, clientY: 100, pointerId: 4, button: 0 });
      node.dispatchEvent({ type: "pointermove", clientX: 3100, clientY: 2100, pointerId: 4 });
      // At zoom 2, +3000 screen px = +1500 world units, +2000 screen px = +1000 world units.
      assert.equal(app._nodePositions.design.x, movedPos.x + 1500);
      assert.equal(app._nodePositions.design.y, movedPos.y + 1000);
      assert.ok(app._nodePositions.design.x > 1000 && app._nodePositions.design.y > 550);
      node.dispatchEvent({ type: "pointerup", clientX: 3100, clientY: 2100, pointerId: 4 });

      // Pointer cancellation restores origin cleanly and clears interaction lock.
      const beforeCancel = { ...app._nodePositions.design };
      node.dispatchEvent({ type: "pointerdown", clientX: 100, clientY: 100, pointerId: 5, button: 0 });
      node.dispatchEvent({ type: "pointermove", clientX: 260, clientY: 260, pointerId: 5, shiftKey: true });
      node.dispatchEvent({ type: "pointercancel", clientX: 260, clientY: 260, pointerId: 5 });
      assert.deepEqual(app._nodePositions.design, beforeCancel);
      assert.equal(doc.body.classList.contains("graph-interacting"), false);

      // Shift alignment works in negative coordinates too.
      app._nodePositions.backend = { x: -320, y: -180 };
      app.graphView.setCamera({ x: -500, y: -300, zoom: 1 });
      const revNode = doc.getElementById("node-review");
      const revOrigin = { ...app._nodePositions.review };
      revNode.dispatchEvent({ type: "pointerdown", clientX: 400, clientY: 400, pointerId: 6, button: 0 });
      revNode.dispatchEvent({
        type: "pointermove",
        clientX: 400 + (-318 - revOrigin.x),
        clientY: 400 + (-40 - revOrigin.y),
        pointerId: 6,
        shiftKey: true,
      });
      assert.equal(app._nodePositions.review.x, -320, "Shift should snap in negative world coordinates");
      revNode.dispatchEvent({ type: "pointerup", pointerId: 6 });

      // Fit view recovers off-screen nodes; Reset zoom restores 100% without destroying camera pan.
      doc.getElementById("fitView").click();
      assert.ok(app.graphView.getZoom() < 1);
      doc.getElementById("zoomReset").click();
      assert.equal(app.graphView.getZoom(), 1);
      assert.equal(doc.getElementById("zoomReset").textContent, "100%");

      // Wheel zoom preserves Ctrl+wheel (does not preventDefault) while plain wheel zooms the graph.
      const svg = doc.getElementById("network");
      let ctrlPrevented = false;
      svg.dispatchEvent({
        type: "wheel",
        ctrlKey: true,
        deltaY: -120,
        clientX: 300,
        clientY: 200,
        preventDefault() { ctrlPrevented = true; },
      });
      assert.equal(ctrlPrevented, false, "Ctrl+wheel must remain untouched for native browser zoom");

      let plainPrevented = false;
      const zoomBeforeWheel = app.graphView.getZoom();
      svg.dispatchEvent({
        type: "wheel",
        ctrlKey: false,
        deltaY: -150,
        clientX: 300,
        clientY: 200,
        preventDefault() { plainPrevented = true; },
      });
      assert.equal(plainPrevented, true);
      assert.ok(app.graphView.getZoom() > zoomBeforeWheel);

      // Keyboard navigation pans/zooms/fits without intercepting Ctrl shortcuts.
      const camBeforeKey = app.graphView.getCamera();
      let ctrlPlusPrevented = false;
      svg.dispatchEvent({
        type: "keydown",
        key: "+",
        ctrlKey: true,
        preventDefault() { ctrlPlusPrevented = true; },
      });
      assert.equal(ctrlPlusPrevented, false);

      svg.dispatchEvent({ type: "keydown", key: "ArrowRight" });
      assert.ok(app.graphView.getCamera().x > camBeforeKey.x);
      svg.dispatchEvent({ type: "keydown", key: "0" });
      assert.equal(app.graphView.getZoom(), 1);
      svg.dispatchEvent({ type: "keydown", key: "f" });
      assert.ok(app.graphView.getZoom() <= 1);
    } finally {
      app.dispose();
    }
  });

  it("computes deterministic LR and TB hierarchical layouts including example team levels, cycles, multiple parents, disconnected nodes and large graphs without mutating permissions", () => {
    // Example team exact visual levels (LR default and TB alternative).
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const lr = app._nodePositions;
      assert.equal(app._orientation, "lr");
      assert.ok(lr.orchestrator.x < lr.design.x);
      assert.equal(lr.design.x, lr.frontend.x);
      assert.equal(lr.frontend.x, lr.review.x);
      assert.ok(lr.frontend.x < lr.backend.x);
      assert.ok(lr.design.y < lr.frontend.y && lr.frontend.y < lr.review.y);

      // Move a node manually in LR, switch to TB, move a node in TB, switch back -> both preserved!
      app._nodePositions.design = { x: -240, y: -120 };
      const routesBefore = [...app.policyStore.exportRoutes()].sort();
      const revBefore = app._snap().policyRevision;
      const auditBefore = app._snap().auditSnapshot.totalRecorded;

      doc.getElementById("layoutTB").click();
      assert.equal(app._orientation, "tb");
      const tb = app._nodePositions;
      assert.ok(tb.orchestrator.y < tb.design.y);
      assert.equal(tb.design.y, tb.frontend.y);
      assert.equal(tb.frontend.y, tb.review.y);
      assert.ok(tb.frontend.y < tb.backend.y);
      app._nodePositions.backend = { x: 920, y: 640 };

      doc.getElementById("layoutLR").click();
      assert.deepEqual(app._nodePositions.design, { x: -240, y: -120 });

      doc.getElementById("layoutTB").click();
      assert.deepEqual(app._nodePositions.backend, { x: 920, y: 640 });

      // Explicit Auto-arrange resets active orientation only and preserves the other orientation!
      doc.getElementById("resetLayout").click();
      assert.notDeepEqual(app._nodePositions.backend, { x: 920, y: 640 });
      assert.ok(app._nodePositions.frontend.y < app._nodePositions.backend.y);

      doc.getElementById("layoutLR").click();
      assert.deepEqual(app._nodePositions.design, { x: -240, y: -120 });

      // Changing communication routes never alters hierarchical layout or permissions during auto-arrange.
      assert.deepEqual([...app.policyStore.exportRoutes()].sort(), routesBefore);
      assert.equal(app._snap().policyRevision, revBefore);
      assert.equal(app._snap().auditSnapshot.totalRecorded, auditBefore);
    } finally {
      app.dispose();
    }

    // Cycle handling, multiple parents (DAG), disconnected agents, missing parents, variable dimensions.
    const complexAgents = [
      { id: "orchestrator", coreRole: "orchestrator", w: 220, h: 88 },
      { id: "a", w: 208, h: 88, delegationParentId: "orchestrator" },
      { id: "b", w: 240, h: 96, delegationParentIds: ["a", "c"] }, // cycle b <-> c & multi-parent
      { id: "c", w: 208, h: 88, delegationParentId: "b" },
      { id: "d", w: 260, h: 104, delegationParentIds: ["a", "b"] }, // multi-parent downstream
      { id: "orphan", w: 208, h: 88, delegationParentId: "removed-agent" },
      { id: "isolated", w: 208, h: 88, delegationParentIds: [] },
    ];
    for (const orientation of ["lr", "tb"]) {
      const layout = computeHierarchicalLayout(complexAgents, {
        orientation,
        useExampleVisualHints: false,
        fallbackToOrchestrator: false,
      });
      assert.equal(Object.keys(layout).length, complexAgents.length);
      for (const ag of complexAgents) {
        assert.ok(Number.isFinite(layout[ag.id].x) && Number.isFinite(layout[ag.id].y));
      }
      // Verify zero pairwise overlaps across all variable-dimension nodes.
      for (let i = 0; i < complexAgents.length; i++) {
        for (let j = i + 1; j < complexAgents.length; j++) {
          const u = complexAgents[i];
          const v = complexAgents[j];
          const pu = layout[u.id];
          const pv = layout[v.id];
          const overlaps = !(
            pu.x + u.w <= pv.x ||
            pv.x + v.w <= pu.x ||
            pu.y + u.h <= pv.y ||
            pv.y + v.h <= pu.y
          );
          assert.equal(overlaps, false, `Overlap in ${orientation} between ${u.id} and ${v.id}`);
        }
      }
      // Downstream node d must sit strictly after a along primary axis.
      if (orientation === "lr") {
        assert.ok(layout.orchestrator.x < layout.a.x && layout.a.x < layout.d.x);
      } else {
        assert.ok(layout.orchestrator.y < layout.a.y && layout.a.y < layout.d.y);
      }
    }

    // Large graph (40 nodes) completes deterministically with zero overlaps.
    const largeAgents = Array.from({ length: 40 }, (_, i) => ({
      id: i === 0 ? "orchestrator" : `agent-${i}`,
      coreRole: i === 0 ? "orchestrator" : "worker",
      w: i === 0 ? 220 : 208,
      h: 88,
      delegationParentId: i === 0 ? null : i <= 5 ? "orchestrator" : `agent-${Math.floor((i - 1) / 3)}`,
    }));
    const largeLayout = computeHierarchicalLayout(largeAgents, {
      orientation: "lr",
      useExampleVisualHints: false,
    });
    assert.equal(Object.keys(largeLayout).length, 40);
    for (let i = 0; i < largeAgents.length; i++) {
      for (let j = i + 1; j < largeAgents.length; j++) {
        const u = largeAgents[i];
        const v = largeAgents[j];
        const pu = largeLayout[u.id];
        const pv = largeLayout[v.id];
        const overlaps = !(
          pu.x + u.w <= pv.x ||
          pv.x + v.w <= pu.x ||
          pu.y + u.h <= pv.y ||
          pv.y + v.h <= pu.y
        );
        assert.equal(overlaps, false, `Large graph overlap between ${u.id} and ${v.id}`);
      }
    }
  });

  it("preserves legacy 0.9.0 v1 workspaces without clamping and persists negative positions, orientation, camera and independent layouts", () => {
    const legacyV1 = JSON.stringify({
      format: "uao-workspace",
      version: 1,
      preset: "example",
      guideHidden: true,
      zoom: 1.15,
      agents: [
        { id: "orchestrator", name: "Orchestrator", role: "Main agent · routing & policy", icon: "hub", contextWriteAllowed: true, x: 390, y: 32 },
        { id: "design", name: "Designer", role: "UI specification", icon: "design", contextWriteAllowed: true, x: 72, y: 230 },
        { id: "frontend", name: "Frontend", role: "Interface implementation", icon: "code", contextWriteAllowed: true, x: 396, y: 230 },
        { id: "backend", name: "Backend", role: "API implementation", icon: "database", contextWriteAllowed: true, x: 720, y: 230 },
        { id: "review", name: "Bug reviewer", role: "QA · read-only context", icon: "check", contextWriteAllowed: false, x: 396, y: 430 },
      ],
      routes: [
        "orchestrator->design", "design->orchestrator",
        "orchestrator->frontend", "frontend->orchestrator",
        "orchestrator->backend", "backend->orchestrator",
        "orchestrator->review", "review->orchestrator",
      ],
      contexts: [],
    });

    const decodedLegacy = decodeWorkspace(legacyV1);
    assert.deepEqual(decodedLegacy.positions.orchestrator, { x: 390, y: 32 });
    assert.deepEqual(decodedLegacy.positions.design, { x: 72, y: 230 });
    assert.equal(decodedLegacy.zoom, 1.15);
    assert.equal(decodedLegacy.guideHidden, true);

    // Round-trip negative coords, orientation, camera pan/zoom, and independent layouts.
    const host = {
      localStorage: new MemoryStorage(),
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };
    const app1 = new BrowserWorkbenchApp({ root: createDashboardDocument(), browser: host, reducedMotion: () => true });
    try {
      app1._nodePositions.design = { x: -380, y: -210 };
      app1.setLayoutOrientation("tb");
      app1._nodePositions.backend = { x: 1420, y: 980 };
      app1.graphView.setCamera({ x: -125.5, y: 240.25, zoom: 0.75 }, { persist: true });
      app1._save();

      const app2 = new BrowserWorkbenchApp({ root: createDashboardDocument(), browser: host, reducedMotion: () => true });
      try {
        assert.equal(app2._orientation, "tb");
        assert.deepEqual(app2._nodePositions.backend, { x: 1420, y: 980 });
        assert.equal(app2.graphView.getCamera().x, -125.5);
        assert.equal(app2.graphView.getCamera().y, 240.25);
        assert.equal(app2.graphView.getZoom(), 0.75);

        app2.setLayoutOrientation("lr");
        assert.deepEqual(app2._nodePositions.design, { x: -380, y: -210 });
      } finally {
        app2.dispose();
      }
    } finally {
      app1.dispose();
    }
  });

  it("fans out connection ports cleanly and keeps endpoints attached in negative/unbounded coordinates", () => {
    const agents = [
      { id: "orchestrator", w: 220, h: 88, x: -400, y: -100 },
      { id: "design", w: 208, h: 88, x: -76, y: -228 },
      { id: "frontend", w: 208, h: 88, x: -76, y: -100 },
      { id: "review", w: 208, h: 88, x: -76, y: 28 },
    ];
    const positions = Object.fromEntries(agents.map((a) => [a.id, { x: a.x, y: a.y }]));
    const conns = [
      { id: "od", agentA: "orchestrator", agentB: "design", aToB: true, bToA: true, bidirectional: true, peer: false, label: "" },
      { id: "of", agentA: "orchestrator", agentB: "frontend", aToB: true, bToA: true, bidirectional: true, peer: false, label: "" },
      { id: "or", agentA: "orchestrator", agentB: "review", aToB: true, bToA: true, bidirectional: true, peer: false, label: "" },
    ];
    const geoms = computeAllConnectionGeometries(conns, positions, agents);
    const startYs = conns.map((c) => geoms.get(c.id).points[0].y);
    assert.equal(new Set(startYs).size, 3, "Ports leaving Orchestrator must fan out cleanly");
    for (const c of conns) {
      const pts = geoms.get(c.id).points;
      assert.ok(pts[0].x >= -180 && pts[0].x <= -175, "Start endpoint attached to Orchestrator right edge");
      assert.ok(pts.at(-1).x >= -80 && pts.at(-1).x <= -75, "End endpoint attached to target left edge");
    }
  });

  it("provides brand home navigation, actionable footer audit link, Copy result across views, completed guide state, and zero UI audit inflation", async () => {
    const doc = createDashboardDocument();
    let clipboardText = null;
    let clipboardShouldFail = false;
    const app = new BrowserWorkbenchApp({ root: doc, providerDelayMs: 0, reducedMotion: () => true });
    doc.defaultView = {
      navigator: {
        clipboard: {
          writeText: async (txt) => {
            if (clipboardShouldFail) throw new Error("denied");
            clipboardText = txt;
          },
        },
      },
      confirm: () => true,
    };
    try {
      // Create and run a task to produce a result.
      doc.getElementById("wbTaskDescription").value = "Verify copy result flow";
      await app._handleCreateTask(true);
      const taskView = app._snap().tasks[0];
      const expectedOutput = taskView.result.output;
      assert.equal(typeof expectedOutput, "string");

      // Record audit count after real task execution; all subsequent UI operations must add 0 audit entries.
      const auditAfterTask = app._snap().auditSnapshot.totalRecorded;

      // 1. Copy result from result notification banner.
      const bannerCopy = doc.getElementById("feedbackCopyResult");
      assert.ok(bannerCopy, "Result notification should include Copy result action");
      bannerCopy.click();
      await Promise.resolve();
      assert.equal(clipboardText, expectedOutput);

      // 2. Copy result from completed task card without modifying task state.
      clipboardText = null;
      const cardCopy = doc.getElementById("copy-" + taskView.task.id);
      assert.ok(cardCopy, "Completed task card should include Copy result button");
      cardCopy.click();
      await Promise.resolve();
      assert.equal(clipboardText, expectedOutput);
      assert.equal(app._snap().tasks.length, 1);

      // 3. Copy result from agent inspector latest result view.
      clipboardText = null;
      app.select("agent", taskView.task.assignedAgentId);
      const agentCopy = doc.getElementById("agentCopyResult");
      assert.ok(agentCopy, "Agent inspector should expose Copy result for its latest succeeded task");
      agentCopy.click();
      await Promise.resolve();
      assert.equal(clipboardText, expectedOutput);

      // 4. Graceful clipboard failure opens inspector manual-copy fallback without mutating task state.
      clipboardShouldFail = true;
      await app._copyTaskOutput(taskView.task.id, expectedOutput);
      const fallbackArea = doc.getElementById("inspector").querySelector("textarea");
      assert.ok(fallbackArea && fallbackArea.value === expectedOutput);
      assert.match(doc.getElementById("wbFeedback").textContent, /Clipboard unavailable/);

      // 5. UAO brand home button returns to Graph without discarding drafts, tasks, or custom coordinates.
      doc.getElementById("wbTaskDescription").value = "Unsent draft";
      app._nodePositions.design = { x: -200, y: -150 };
      app.setNetworkTab("matrix");
      doc.getElementById("brandHomeBtn").click();
      assert.equal(app._activeNetworkTab, "graph");
      assert.equal(doc.getElementById("wbTaskDescription").value, "Unsent draft");
      assert.equal(app._snap().tasks.length, 1);
      assert.deepEqual(app._nodePositions.design, { x: -200, y: -150 });

      // 6. Actionable footer audit button opens Efficiency -> Permission audit log with zero new audit decisions.
      const footerAuditBtn = doc.getElementById("footerAuditBtn");
      assert.ok(footerAuditBtn, "Footer must render interactive audit decision counter button");
      assert.match(footerAuditBtn.textContent, new RegExp(`${auditAfterTask} audit decisions`));
      footerAuditBtn.click();
      assert.equal(app._activeWorkbenchTab, "efficiency");
      assert.equal(doc.getElementById("wbAuditDetails").open, true);

      // 7. Orientation switch, auto-arrange, panning, zooming, and panel navigation must NOT append audit decisions.
      doc.getElementById("layoutTB").click();
      doc.getElementById("resetLayout").click();
      doc.getElementById("layoutLR").click();
      doc.getElementById("fitView").click();
      doc.getElementById("zoomReset").click();
      app.graphView.panByScreenDelta(80, -40);
      assert.equal(app._snap().auditSnapshot.totalRecorded, auditAfterTask);

      // 8. Completed onboarding state shows unambiguous compact state without "Next (6/6)".
      app._tour = {
        kind: "example",
        hidden: false,
        flags: { agentSelected: true, resultViewed: true, routeApplied: true, contextDuplicate: true },
        prevDone: [true, true, true, true, false],
        expanded: 4,
      };
      app._renderGuide(app._snap());
      const guideText = doc.getElementById("uaoGuide").textContent;
      assert.match(guideText, /5 of 5 done · Complete/);
      assert.doesNotMatch(guideText, /Next \(6\/6\)/);
      assert.ok(doc.getElementById("guideEfficiencyBtn"), "Completed guide must keep Efficiency accessible");
      assert.equal(doc.getElementById("guideDetail").hidden, true, "Completed guide starts compact");
      // Clicking step 5 lets user review it cleanly without implying another required step.
      doc.getElementById("guideStep5").click();
      assert.equal(doc.getElementById("guideDetail").hidden, false);
      assert.doesNotMatch(doc.getElementById("guideDetail").textContent, /Next \(6\/6\)/);
      assert.match(doc.getElementById("guideDetail").textContent, /Completed/);
      // Hiding and reopening guide works cleanly.
      doc.getElementById("guideCloseBtn").click();
      assert.ok(doc.getElementById("uaoGuide").classList.contains("hidden"));
      doc.getElementById("guideToggle").click();
      assert.equal(doc.getElementById("uaoGuide").classList.contains("hidden"), false);
      // Still zero audit inflation!
      assert.equal(app._snap().auditSnapshot.totalRecorded, auditAfterTask);
    } finally {
      app.dispose();
    }
  });

  it("highlights incoming, outgoing and bidirectional connections on hover, focus and selection without mutating permissions, storage or audit", () => {
    const storage = new MemoryStorage();
    let setItemCalls = 0;
    const origSetItem = storage.setItem.bind(storage);
    storage.setItem = (k, v) => {
      setItemCalls += 1;
      return origSetItem(k, v);
    };
    const host = {
      localStorage: storage,
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({ root: doc, browser: host, providerDelayMs: 0, reducedMotion: () => true });
    try {
      const edge = (id) => doc.getElementById("line-" + id);
      const node = (id) => doc.getElementById("node-" + id);
      const legendRel = doc.getElementById("legendRelKey");

      // Neutral state by default (no hover, focus, or selection).
      assert.equal(app.graphView.getActiveHighlightAgentId(), null);
      assert.equal(edge("df").classList.contains("rel-outgoing"), false);
      assert.equal(edge("bf").classList.contains("dimmed"), false);
      assert.equal(node("backend").classList.contains("dimmed"), false);
      assert.equal(legendRel.classList.contains("hidden"), true);

      const auditBefore = app._snap().auditSnapshot.totalRecorded;
      const writesBefore = setItemCalls;
      const routesBefore = [...app.policyStore.exportRoutes()].sort();

      // 1. Hover Designer -> outgoing df (green), bidirectional od/rd (purple), unrelated edges/backend dimmed.
      node("design").dispatchEvent({ type: "pointerenter" });
      assert.equal(app.graphView.getActiveHighlightAgentId(), "design");
      assert.equal(edge("df").classList.contains("rel-outgoing"), true);
      assert.equal(edge("df").getAttribute("data-relation"), "outgoing");
      assert.equal(edge("od").classList.contains("rel-bidirectional"), true);
      assert.equal(edge("rd").classList.contains("rel-bidirectional"), true);
      assert.equal(edge("bf").classList.contains("dimmed"), true);
      assert.equal(edge("ob").classList.contains("dimmed"), true);
      assert.equal(node("design").classList.contains("focus-subject"), true);
      assert.equal(node("frontend").classList.contains("related"), true);
      assert.equal(node("orchestrator").classList.contains("related"), true);
      assert.equal(node("review").classList.contains("related"), true);
      assert.equal(node("backend").classList.contains("dimmed"), true);
      assert.equal(legendRel.classList.contains("hidden"), false);

      // Leave Designer -> neutral restored cleanly.
      node("design").dispatchEvent({ type: "pointerleave" });
      assert.equal(app.graphView.getActiveHighlightAgentId(), null);
      assert.equal(edge("df").classList.contains("rel-outgoing"), false);
      assert.equal(edge("bf").classList.contains("dimmed"), false);
      assert.equal(node("backend").classList.contains("dimmed"), false);
      assert.equal(legendRel.classList.contains("hidden"), true);

      // 2. Select Frontend -> incoming df & bf (blue), bidirectional of & rf (purple).
      app.select("agent", "frontend");
      assert.equal(edge("df").classList.contains("rel-incoming"), true);
      assert.equal(edge("bf").classList.contains("rel-incoming"), true);
      assert.equal(edge("of").classList.contains("rel-bidirectional"), true);
      assert.equal(edge("rf").classList.contains("rel-bidirectional"), true);
      assert.equal(edge("od").classList.contains("dimmed"), true);
      assert.equal(edge("rb").classList.contains("dimmed"), true);

      // Temporary hover on Backend previews Backend without destroying Frontend selection.
      node("backend").dispatchEvent({ type: "pointerenter" });
      assert.equal(app._selection.id, "frontend");
      assert.equal(edge("bf").classList.contains("rel-outgoing"), true);
      assert.equal(edge("ob").classList.contains("rel-bidirectional"), true);
      assert.equal(edge("df").classList.contains("dimmed"), true);
      assert.equal(node("design").classList.contains("dimmed"), true);

      // Ending hover restores selected Frontend's highlighting.
      node("backend").dispatchEvent({ type: "pointerleave" });
      assert.equal(app.graphView.getActiveHighlightAgentId(), "frontend");
      assert.equal(edge("df").classList.contains("rel-incoming"), true);
      assert.equal(edge("bf").classList.contains("rel-incoming"), true);

      // 3. Keyboard focusin temporarily previews Designer, focusout restores Frontend selection.
      node("design").dispatchEvent({ type: "focusin" });
      assert.equal(app.graphView.getActiveHighlightAgentId(), "design");
      assert.equal(edge("df").classList.contains("rel-outgoing"), true);
      node("design").dispatchEvent({ type: "focusout" });
      assert.equal(app.graphView.getActiveHighlightAgentId(), "frontend");
      assert.equal(edge("df").classList.contains("rel-incoming"), true);

      // 4. Clearing selection restores neutral state.
      app._dismissInspector(false);
      assert.equal(app.graphView.getActiveHighlightAgentId(), null);
      assert.equal(edge("df").classList.contains("rel-incoming"), false);
      assert.equal(edge("od").classList.contains("dimmed"), false);
      assert.equal(legendRel.classList.contains("hidden"), true);

      // Zero mutations, zero storage writes, zero audit entries from highlighting interactions!
      assert.equal(setItemCalls, writesBefore);
      assert.equal(app._snap().auditSnapshot.totalRecorded, auditBefore);
      assert.deepEqual([...app.policyStore.exportRoutes()].sort(), routesBefore);

      // 5. Highlighting works identically across TB orientation and manual repositioning (never inferred from coordinates).
      app.setLayoutOrientation("tb");
      app._nodePositions.design = { x: 950, y: 120 };
      app._nodePositions.frontend = { x: -120, y: 500 };
      app.graphView.setNodePositions(app._nodePositions);
      app._renderGraph(app._snap());
      node("design").dispatchEvent({ type: "pointerenter" });
      assert.equal(edge("df").classList.contains("rel-outgoing"), true);
      node("design").dispatchEvent({ type: "pointerleave" });

      // 6. Changing directed permissions immediately updates highlight semantics.
      app.policyStore.stageRoute("design", "frontend", false);
      app.policyStore.stageRoute("frontend", "design", true);
      app.applyPolicyChanges();
      node("design").dispatchEvent({ type: "pointerenter" });
      assert.equal(edge("df").classList.contains("rel-incoming"), true);
      assert.equal(edge("df").classList.contains("rel-outgoing"), false);
      node("design").dispatchEvent({ type: "pointerleave" });

      // 7. Removing an agent while hovered/selected cleanly clears highlighting and leaves no dimmed remnants.
      const added = app.workspace.addAgent({ name: "Temp Analyst", specialty: "Review" }).agent;
      app.select("agent", added.id);
      node(added.id).dispatchEvent({ type: "pointerenter" });
      assert.equal(app.graphView.getActiveHighlightAgentId(), added.id);
      app.workspace.removeAgent(added.id);
      assert.equal(app.graphView.getActiveHighlightAgentId(), null);
      assert.equal(node("orchestrator").classList.contains("dimmed"), false);
      assert.equal(edge("od").classList.contains("dimmed"), false);

      // 8. Active-only filter keeps inactive edges hidden even while hovering an agent.
      doc.getElementById("activeOnly").click();
      node("design").dispatchEvent({ type: "pointerenter" });
      assert.equal(edge("df").classList.contains("hidden"), true);
      node("design").dispatchEvent({ type: "pointerleave" });
    } finally {
      app.dispose();
    }
  });

  it("preserves legacy 0.9.0 saved layouts without overwriting them while supporting orientation switching, auto-arrange and agent addition", () => {
    const legacyRaw = JSON.stringify({
      format: "uao-workspace",
      version: 1,
      preset: "example",
      guideHidden: false,
      zoom: 1,
      agents: [
        { id: "orchestrator", name: "Orchestrator", role: "Main agent · routing & policy", icon: "hub", contextWriteAllowed: true, x: 390, y: 32 },
        { id: "design", name: "Designer", role: "UI specification", icon: "design", contextWriteAllowed: true, x: 72, y: 230 },
        { id: "frontend", name: "Frontend", role: "Interface implementation", icon: "code", contextWriteAllowed: true, x: 396, y: 230 },
        { id: "backend", name: "Backend", role: "API implementation", icon: "database", contextWriteAllowed: true, x: 720, y: 230 },
        { id: "review", name: "Bug reviewer", role: "QA · read-only context", icon: "check", contextWriteAllowed: false, x: 396, y: 430 },
      ],
      routes: [
        "orchestrator->design", "design->orchestrator",
        "orchestrator->frontend", "frontend->orchestrator",
        "orchestrator->backend", "backend->orchestrator",
        "orchestrator->review", "review->orchestrator",
      ],
      contexts: [],
    });

    const storage = new MemoryStorage();
    storage.setItem("uao.public.workspace", "11111111-1111-4111-8111-111111111111\n" + legacyRaw);
    const host = {
      localStorage: storage,
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };

    const app = new BrowserWorkbenchApp({ root: createDashboardDocument(), browser: host, reducedMotion: () => true });
    try {
      // Legacy workspace loads safely with default L->R selected while preserving exact legacy coordinates.
      assert.equal(app._orientation, "lr");
      assert.deepEqual(app._nodePositions.orchestrator, { x: 390, y: 32 });
      assert.deepEqual(app._nodePositions.design, { x: 72, y: 230 });

      // Adding a new agent does NOT move any existing manually/legacy positioned agent.
      const added = app.workspace.addAgent({ name: "Extra Worker", specialty: "Testing" }).agent;
      assert.deepEqual(app._nodePositions.orchestrator, { x: 390, y: 32 });
      assert.deepEqual(app._nodePositions.design, { x: 72, y: 230 });
      assert.ok(app._nodePositions[added.id]);

      // Switching to T->B computes vertical hierarchy while preserving LR positions independently.
      app.setLayoutOrientation("tb");
      assert.ok(app._nodePositions.orchestrator.y < app._nodePositions.design.y);
      app.setLayoutOrientation("lr");
      assert.deepEqual(app._nodePositions.orchestrator, { x: 390, y: 32 });

      // Explicit Auto-arrange applies true L->R hierarchy (Orchestrator leftmost).
      app.autoArrangeLayout();
      assert.ok(app._nodePositions.orchestrator.x < app._nodePositions.design.x);
      assert.ok(app._nodePositions.frontend.x < app._nodePositions.backend.x);
    } finally {
      app.dispose();
    }
  });
});

describe("UAO 0.9.2 — Dockable & resizable workspace layout model, persistence & invariants", () => {
  it("enforces default layout, unique panel membership, empty-group cleanup, and deterministic activeTab fallbacks", () => {
    const def = createDefaultDockLayout();
    assert.deepEqual(def.zones.left.groups[0].tabs, ["tasks"]);
    assert.equal(def.zones.left.groups[0].activeTab, "tasks");
    assert.equal(def.zones.right.groups.length, 0);
    assert.equal(def.zones.bottom.groups.length, 0);
    assert.equal(def.zones.left.size, DOCK_ZONE_DEFAULTS.left);

    // Malformed state with duplicates, unknown panel IDs, empty groups, invalid activeTab, and extreme sizes.
    const messy = normalizeDockLayout({
      railCompact: true,
      zones: {
        left: {
          size: -999,
          groups: [
            { tabs: [], activeTab: "tasks", ratio: 0 },
            { tabs: ["tasks", "unknown_panel", "tasks", "agents"], activeTab: "bogus", ratio: -5 },
            { tabs: ["agents", "context"], activeTab: "context", ratio: 0.5 },
            { tabs: ["permissions"], activeTab: "permissions", ratio: 0.5 },
            { tabs: ["efficiency"], activeTab: "efficiency", ratio: 0.5 },
          ],
        },
        right: {
          size: 99999,
          groups: [{ tabs: ["tasks", "inspector"], activeTab: "tasks", ratio: NaN }],
        },
        bottom: {
          size: NaN,
          groups: [{ tabs: ["activity", "summary"], activeTab: "summary", ratio: 1 }],
        },
      },
    });

    // Every panel appears at most once across all zones.
    const seen = [];
    for (const z of ["left", "right", "bottom"]) {
      assert.ok(messy.zones[z].groups.length <= DOCK_MAX_GROUPS_PER_ZONE);
      for (const g of messy.zones[z].groups) {
        assert.ok(g.tabs.length > 0, "Empty groups must be removed");
        assert.ok(g.tabs.includes(g.activeTab), "activeTab must exist in group tabs");
        for (const t of g.tabs) {
          assert.ok(DOCK_PANEL_IDS.includes(t), "Unknown panel IDs must be stripped");
          assert.ok(!seen.includes(t), `Duplicate panel "${t}" must not exist`);
          seen.push(t);
        }
      }
    }
    assert.equal(messy.zones.left.size, DOCK_ZONE_LIMITS.left.min);
    assert.equal(messy.zones.right.size, DOCK_ZONE_LIMITS.right.max);
    assert.equal(messy.zones.bottom.size, DOCK_ZONE_DEFAULTS.bottom);
    assert.equal(messy.zones.left.groups[0].activeTab, "tasks");
    // Right lost duplicate "tasks", so activeTab falls back deterministically to "inspector".
    assert.deepEqual(messy.zones.right.groups[0].tabs, ["inspector"]);
    assert.equal(messy.zones.right.groups[0].activeTab, "inspector");
  });

  it("supports all required docking moves, tab grouping, reordering, splitting, closing, and preferred-location reopening", () => {
    let state = createDefaultDockLayout();

    // Config 1: Tasks & Agents grouped on Left, Inspector on Right, Activity at Bottom.
    state = openDockPanel(state, "agents");
    state = openDockPanel(state, "inspector");
    state = openDockPanel(state, "activity");
    assert.deepEqual(state.zones.left.groups[0].tabs, ["tasks", "agents"]);
    assert.equal(state.zones.left.groups[0].activeTab, "agents");
    assert.deepEqual(state.zones.right.groups[0].tabs, ["inspector"]);
    assert.deepEqual(state.zones.bottom.groups[0].tabs, ["activity"]);

    // Repeated open never duplicates a panel.
    state = openDockPanel(state, "tasks");
    assert.deepEqual(state.zones.left.groups[0].tabs, ["tasks", "agents"]);
    assert.equal(state.zones.left.groups[0].activeTab, "tasks");

    // Reorder tabs within the same group (forward & backward).
    state = moveDockPanel(state, "tasks", { kind: "tab", zone: "left", groupIndex: 0, insertIndex: 2 });
    assert.deepEqual(state.zones.left.groups[0].tabs, ["agents", "tasks"]);
    state = moveDockPanel(state, "tasks", { kind: "tab", zone: "left", groupIndex: 0, insertIndex: 0 });
    assert.deepEqual(state.zones.left.groups[0].tabs, ["tasks", "agents"]);

    // Config 2: Tasks above Agents on Left (simultaneous vertical split) + Inspector on Right.
    state = moveDockPanel(state, "agents", { kind: "split", zone: "left", groupIndex: 0, position: "after" });
    assert.equal(state.zones.left.groups.length, 2);
    assert.deepEqual(state.zones.left.groups[0].tabs, ["tasks"]);
    assert.deepEqual(state.zones.left.groups[1].tabs, ["agents"]);
    assert.ok(Math.abs(state.zones.left.groups[0].ratio + state.zones.left.groups[1].ratio - 1) < 0.01);

    // Config 3: Shared Context and Efficiency grouped on Right.
    state = moveDockPanel(state, "context", { kind: "zone", zone: "right" });
    state = moveDockPanel(state, "efficiency", { kind: "tab", zone: "right", groupIndex: 0 });
    assert.ok(state.zones.right.groups[0].tabs.includes("context"));
    assert.ok(state.zones.right.groups[0].tabs.includes("efficiency"));

    // Config 4: Activity and Run Summary side by side at Bottom.
    state = openDockPanel(state, "summary");
    state = moveDockPanel(state, "summary", { kind: "split", zone: "bottom", groupIndex: 0, position: "after" });
    assert.equal(state.zones.bottom.groups.length, 2);
    assert.deepEqual(state.zones.bottom.groups[0].tabs, ["activity"]);
    assert.deepEqual(state.zones.bottom.groups[1].tabs, ["summary"]);

    // Config 5: Tasks moved to Right, Inspector moved to Left.
    state = moveDockPanel(state, "tasks", { kind: "zone", zone: "right" });
    state = moveDockPanel(state, "inspector", { kind: "zone", zone: "left" });
    assert.equal(findDockPanelLocation(state, "tasks")?.zone, "right");
    assert.equal(findDockPanelLocation(state, "inspector")?.zone, "left");

    // Closing Tasks and reopening retains its remembered Right location!
    state = closeDockPanel(state, "tasks");
    assert.equal(isDockPanelOpen(state, "tasks"), false);
    assert.equal(state.panelPrefs.tasks.zone, "right");
    state = openDockPanel(state, "tasks");
    assert.equal(findDockPanelLocation(state, "tasks")?.zone, "right");

    // Moving the last panel out of a group removes the empty group cleanly.
    const soloBottomBefore = state.zones.bottom.groups.length;
    state = moveDockPanel(state, "summary", { kind: "zone", zone: "left" });
    assert.equal(state.zones.bottom.groups.length, soloBottomBefore - 1);

    // Closing an entire zone collapses it while retaining panel preferences.
    state = closeDockZone(state, "bottom");
    assert.equal(state.zones.bottom.groups.length, 0);
    assert.equal(state.panelPrefs.activity.zone, "bottom");
    state = openDockPanel(state, "activity");
    assert.equal(findDockPanelLocation(state, "activity")?.zone, "bottom");

    // Closing a group preserves activeTab fallback and cleans up.
    state = closeDockGroup(state, "left", 0);
    assert.ok(state.zones.left.groups.every((g) => g.tabs.length > 0));
  });

  it("clamps zone sizes, split ratios, and responsive viewport projections without mutating preferred desktop sizes", () => {
    let state = createDefaultDockLayout();
    state = openDockPanel(state, "inspector");
    state = openDockPanel(state, "activity");
    state = resizeDockZone(state, "left", 520);
    state = resizeDockZone(state, "right", 480);
    state = resizeDockZone(state, "bottom", 340);
    assert.equal(state.zones.left.size, 520);
    assert.equal(state.zones.right.size, 480);
    assert.equal(state.zones.bottom.size, 340);

    // Extreme values clamp safely.
    assert.equal(resizeDockZone(state, "left", -100).zones.left.size, DOCK_ZONE_LIMITS.left.min);
    assert.equal(resizeDockZone(state, "left", 5000).zones.left.size, DOCK_ZONE_LIMITS.left.max);
    assert.equal(resetDockZoneSize(state, "left").zones.left.size, DOCK_ZONE_DEFAULTS.left);

    // Split ratio clamping & reset.
    state = openDockPanel(state, "agents");
    state = moveDockPanel(state, "agents", { kind: "split", zone: "left", groupIndex: 0, position: "after" });
    const resizedSplit = resizeDockSplit(state, "left", 0, 0.99);
    assert.ok(resizedSplit.zones.left.groups[1].ratio >= 0.17);
    const equalized = resetDockSplit(resizedSplit, "left", 0);
    assert.ok(Math.abs(equalized.zones.left.groups[0].ratio - 0.5) < 0.01);

    // Wide desktop: both side zones visible with preferred sizes.
    const wide = computeEffectiveZoneLayout(state, { viewportWidth: 1920, mainHeight: 960, railWidth: 156 });
    assert.equal(wide.mode, "desktop");
    assert.equal(wide.showLeft, true);
    assert.equal(wide.showRight, true);
    assert.equal(wide.leftWidth, 520);
    assert.equal(wide.rightWidth, 480);

    // Mid desktop (1280px): scales side widths down proportionally so graph keeps >= DOCK_MIN_GRAPH_WIDTH.
    const mid = computeEffectiveZoneLayout(state, { viewportWidth: 1280, mainHeight: 640, railWidth: 156 });
    assert.equal(mid.mode, "desktop");
    const remainingGraphW = 1280 - 156 - mid.leftWidth - mid.rightWidth - 12;
    assert.ok(remainingGraphW >= DOCK_MIN_GRAPH_WIDTH, `Graph width must stay >= ${DOCK_MIN_GRAPH_WIDTH}, got ${remainingGraphW}`);

    // Compact desktop (860px): shows only lastActiveSideZone alongside Graph.
    const compact = computeEffectiveZoneLayout(state, {
      viewportWidth: 860,
      mainHeight: 600,
      railWidth: 76,
      lastActiveSideZone: "right",
    });
    assert.equal(compact.mode, "compact-desktop");
    assert.equal(compact.showLeft, false);
    assert.equal(compact.showRight, true);

    // Mobile (390px): enters mobile single-view mode without mutating preferred desktop sizes!
    const mobile = computeEffectiveZoneLayout(state, { viewportWidth: 390, mainHeight: 740, railWidth: 0 });
    assert.equal(mobile.mode, "mobile");
    assert.equal(state.zones.left.size, 520, "Preferred left desktop width must survive mobile resize");
    assert.equal(state.zones.right.size, 480, "Preferred right desktop width must survive mobile resize");
    assert.equal(state.zones.bottom.size, 340, "Preferred bottom desktop height must survive mobile resize");
  });

  it("persists validated layout preferences separately from uao-workspace and recovers cleanly from corruption or storage errors", () => {
    const storage = new MemoryStorage();
    let custom = createDefaultDockLayout();
    custom = moveDockPanel(custom, "tasks", { kind: "zone", zone: "right" });
    custom = openDockPanel(custom, "activity");
    custom = resizeDockZone(custom, "right", 412);

    assert.equal(saveDockLayout(storage, custom), true);
    const raw = storage.getItem(DOCK_LAYOUT_STORAGE_KEY);
    assert.ok(raw && raw.includes('"format":"uao-layout"'));
    // Must never store workspace document key or transient data.
    assert.equal(storage.getItem("uao.public.workspace"), null);

    const restored = loadDockLayout(storage);
    assert.equal(restored.ok, true);
    assert.equal(restored.restored, true);
    assert.equal(findDockPanelLocation(restored.layout, "tasks")?.zone, "right");
    assert.equal(restored.layout.zones.right.size, 412);
    assert.equal(findDockPanelLocation(restored.layout, "activity")?.zone, "bottom");

    // Malformed payloads must safely fall back to default layout.
    for (const bad of [
      "",
      "{not valid json",
      JSON.stringify([]),
      JSON.stringify({ format: "uao-layout", version: 99, zones: {} }),
      JSON.stringify({ format: "wrong", version: 1, zones: {} }),
      JSON.stringify({ format: "uao-layout", version: 1, zones: {}, tasks: ["secret"] }),
      JSON.stringify({ format: "uao-layout", version: 1, zones: { left: "broken" } }),
      "x".repeat(20 * 1024),
    ]) {
      const dec = decodeDockLayout(bad);
      assert.equal(dec.ok, false);
      assert.deepEqual(dec.layout.zones.left.groups[0].tabs, ["tasks"]);
    }

    // Throwing storage (disabled / quota exceeded) never crashes.
    const failingStorage = {
      getItem() {
        throw new Error("SecurityError");
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };
    const loadedFail = loadDockLayout(failingStorage);
    assert.equal(loadedFail.ok, false);
    assert.deepEqual(loadedFail.layout.zones.left.groups[0].tabs, ["tasks"]);
    assert.equal(saveDockLayout(failingStorage, custom), false);
    assert.equal(encodeDockLayout(setDockActiveTab(custom, "right", 0, "tasks")).includes('"version":1'), true);
  });

  it("resolves drop targets accurately for tab insertion, splits, empty edges, and rejects graph center / self drops", () => {
    const state = openDockPanel(createDefaultDockLayout(), "agents");
    // Mock live group geometry for left zone (x: 156..496, y: 50..650).
    const makeRect = (left, top, width, height) => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
    });
    const fakeLeftGroup = {
      getBoundingClientRect: () => makeRect(156, 50, 340, 600),
      querySelector(sel) {
        if (sel === ".dock-group-head") return { getBoundingClientRect: () => makeRect(156, 50, 340, 38) };
        if (sel === ".dock-group-body") return { getBoundingClientRect: () => makeRect(156, 88, 340, 562) };
        return null;
      },
      querySelectorAll(sel) {
        if (sel === ".dock-tab-item") {
          return [
            { getBoundingClientRect: () => makeRect(160, 50, 110, 38) },
            { getBoundingClientRect: () => makeRect(272, 50, 110, 38) },
          ];
        }
        return [];
      },
    };
    const zoneEls = {
      left: { hidden: false, querySelectorAll: () => [fakeLeftGroup] },
      right: { hidden: true, querySelectorAll: () => [] },
      bottom: { hidden: true, querySelectorAll: () => [] },
    };
    const workspaceRect = makeRect(0, 50, 1440, 600);
    const canvasRect = makeRect(502, 50, 938, 600);

    // 1. Center of graph canvas -> rejected (null; no floating panels, cannot replace graph).
    const graphCenter = resolveDockDropTarget({
      clientX: 950,
      clientY: 320,
      panelId: "agents",
      state,
      workspaceRect,
      canvasRect,
      zoneEls,
    });
    assert.equal(graphCenter, null);

    // 2. Right edge of canvas (empty right zone) -> Dock right!
    const rightEdge = resolveDockDropTarget({
      clientX: 1410,
      clientY: 320,
      panelId: "agents",
      state,
      workspaceRect,
      canvasRect,
      zoneEls,
    });
    assert.equal(rightEdge?.kind, "zone");
    assert.equal(rightEdge?.zone, "right");

    // 3. Bottom edge of canvas (empty bottom zone) -> Dock bottom!
    const bottomEdge = resolveDockDropTarget({
      clientX: 950,
      clientY: 630,
      panelId: "agents",
      state,
      workspaceRect,
      canvasRect,
      zoneEls,
    });
    assert.equal(bottomEdge?.kind, "zone");
    assert.equal(bottomEdge?.zone, "bottom");

    // 4. Bottom 28% of left group body -> Split below!
    const splitBelow = resolveDockDropTarget({
      clientX: 300,
      clientY: 610,
      panelId: "agents",
      state,
      workspaceRect,
      canvasRect,
      zoneEls,
    });
    assert.equal(splitBelow?.kind, "split");
    assert.equal(splitBelow?.zone, "left");
    assert.equal(splitBelow?.position, "after");

    // 5. Left edge of tab bar -> Reorder tab to index 0!
    const reorder = resolveDockDropTarget({
      clientX: 170,
      clientY: 65,
      panelId: "agents",
      state,
      workspaceRect,
      canvasRect,
      zoneEls,
    });
    assert.equal(reorder?.kind, "tab");
    assert.equal(reorder?.insertIndex, 0);

    // 6. Outside workspace -> rejected (null).
    const outside = resolveDockDropTarget({
      clientX: 500,
      clientY: 10,
      panelId: "agents",
      state,
      workspaceRect,
      canvasRect,
      zoneEls,
    });
    assert.equal(outside, null);
  });

  it("keeps domain state, agent coordinates, portable uao-workspace v1, and audit log completely invariant under layout preference writes", () => {
    const storage = new MemoryStorage();
    const host = {
      localStorage: storage,
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };
    const app = new BrowserWorkbenchApp({ root: createDashboardDocument(), browser: host, providerDelayMs: 0, reducedMotion: () => true });
    try {
      app._nodePositions.design = { x: -240, y: -110 };
      app._save();
      const wsBefore = storage.getItem("uao.public.workspace");
      const auditBefore = app._snap().auditSnapshot.totalRecorded;
      const routesBefore = [...app.policyStore.exportRoutes()].sort();

      // Write layout preferences to separate storage key.
      let layout = createDefaultDockLayout();
      layout = moveDockPanel(layout, "tasks", { kind: "zone", zone: "right" });
      layout = resizeDockZone(layout, "right", 420);
      saveDockLayout(storage, layout);

      // Workspace document, agent positions, permissions, and audit log must be untouched.
      assert.equal(storage.getItem("uao.public.workspace"), wsBefore);
      assert.deepEqual(app._nodePositions.design, { x: -240, y: -110 });
      assert.equal(app._snap().auditSnapshot.totalRecorded, auditBefore);
      assert.deepEqual([...app.policyStore.exportRoutes()].sort(), routesBefore);

      // Portable export remains strictly valid uao-workspace v1 without layout preference keys.
      const exported = app._encode();
      const parsed = JSON.parse(exported);
      assert.equal(parsed.format, "uao-workspace");
      assert.equal(parsed.version, 1);
      assert.equal("panelPrefs" in parsed, false);
      assert.equal("zones" in parsed, false);
      const decoded = decodeWorkspace(exported);
      assert.deepEqual(decoded.positions.design, { x: -240, y: -110 });
    } finally {
      app.dispose();
    }
  });
});

describe("UAO 0.9.3 — Interactive Product Value and Efficiency Demonstration", () => {
  it("completes all 5 interactive demonstration stages through real TaskEngine, PermissionEngine, SharedContextStore, and EfficiencyEngine with honest metrics", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({
      root: doc,
      providerDelayMs: 0,
      reducedMotion: () => true,
    });
    try {
      const demoBtn = doc.getElementById("guideDemoBtn");
      assert.ok(demoBtn, "Interactive value demo button must be discoverable in the welcome guide");

      // Clean starter workspace starts immediately without unnecessary confirmation.
      demoBtn.click();
      assert.equal(app._tour.kind, "demo");
      assert.match(doc.getElementById("uaoGuide").textContent, /0 of 5 done/);

      // Step 1: Shared context (v1) + read-only task + simulated result discovery.
      await app.runInteractiveDemoStep("context-task");
      let snap = app._snap();
      assert.equal(snap.contexts.length, 1);
      assert.equal(snap.contexts[0].current.id, "ui-spec");
      assert.equal(snap.contexts[0].current.version, 1);
      assert.equal(snap.tasks.length, 1);
      assert.equal(snap.tasks[0].task.status, "succeeded");
      assert.match(snap.tasks[0].result.output, /Simulated · Deterministic browser provider/);
      assert.match(doc.getElementById("inspector").textContent, /Simulated output from the deterministic browser provider/);
      assert.ok(doc.getElementById("copyResult"), "Inspector must expose Copy result for the completed task");

      // Step 2: Context versioning (v1 -> v2) + staleness visibility on Task 1.
      await app.runInteractiveDemoStep("versioning");
      snap = app._snap();
      const uiSpec = snap.contexts.find((c) => c.current.id === "ui-spec");
      assert.equal(uiSpec.current.version, 2);
      assert.equal(uiSpec.history.length, 2);
      const task1 = snap.tasks.find((t) => t.task.id === app._demoState.ids.task1Id);
      assert.ok(task1.contextRefs.some((r) => r.stale && r.version === 1 && r.latestVersion === 2));
      assert.match(doc.getElementById("inspector").textContent, /Version 2 · active/);
      assert.match(doc.getElementById("inspector").textContent, /Version 1 · superseded/);
      assert.match(doc.getElementById("wbTaskList").textContent, /Outdated context/);

      // Step 3: Deterministic permissions — 1 allowed route + 2 denied operations + HMAC audit.
      const auditBeforePerm = snap.auditSnapshot.totalRecorded;
      await app.runInteractiveDemoStep("permissions");
      snap = app._snap();
      assert.equal(app._demoState.outcomes.allowedRoute.ok, true);
      assert.equal(app._demoState.outcomes.deniedRoute.ok, false);
      assert.equal(app._demoState.outcomes.deniedRoute.denied, true);
      assert.equal(app._demoState.outcomes.deniedContextWrite.ok, false);
      assert.equal(app._demoState.outcomes.deniedContextWrite.denied, true);
      assert.ok(snap.counts.denied >= 2, "Denied route and denied context write must be counted");
      assert.ok(snap.auditSnapshot.totalRecorded > auditBeforePerm, "PermissionAuditLog must record decisions");

      // Step 4: Advisory redundancy detection & reuse recommendation on active context (no auto-skip).
      await app.runInteractiveDemoStep("redundancy");
      snap = app._snap();
      const dup = snap.tasks.find((t) => t.task.id === app._demoState.ids.duplicateTaskId);
      const task1AfterStep4 = snap.tasks.find((t) => t.task.id === app._demoState.ids.task1Id);
      const task2AfterStep4 = snap.tasks.find((t) => t.task.id === app._demoState.ids.task2Id);
      assert.equal(dup.task.status, "queued", "Duplicate task must stay queued (never auto-skipped)");
      assert.equal(dup.efficiencyDecision?.kind, "reusable_result");
      assert.equal(dup.efficiencyDecision?.candidateTaskId, task2AfterStep4.task.id, "Duplicate must match Task 2 with active context");
      assert.equal(
        dup.efficiencyDecision?.limitations.includes("superseded_context_version"),
        false,
        "Active-context duplicate must not carry superseded_context_version limitation"
      );
      assert.equal(dup.contextRefs.length, 2);
      assert.ok(dup.contextRefs.every((r) => r.status === "active" && !r.stale), "Duplicate context refs must be active and current");
      assert.ok(
        task1AfterStep4.contextRefs.some((r) => r.status === "superseded" && r.stale),
        "Task 1 must remain preserved as evidence of outdated context"
      );
      assert.equal(snap.efficiencySummary.reuseRecommended, 1);
      assert.equal(snap.efficiencySummary.applied, 0);
      assert.equal(snap.efficiencySummary.savings, "unknown");
      assert.match(doc.getElementById("wbPane-efficiency").textContent, /Reuse recommended/);
      assert.doesNotMatch(doc.getElementById("wbPane-efficiency").textContent, /historical context/i);

      // Explicit user disposition: cancelling duplicate increments cancelledWithoutInvocation.
      app._handleCancelTask(dup.task.id);
      snap = app._snap();
      assert.equal(snap.efficiencySummary.cancelledWithoutInvocation, 1);
      assert.equal(snap.efficiencySummary.applied, 0);

      // Step 5: Honest metrics & simulation boundary inspection.
      await app.runInteractiveDemoStep("honesty");
      snap = app._snap();
      assert.equal(snap.executionMetrics.includesSimulations, true);
      const effText = doc.getElementById("wbPane-efficiency").textContent;
      assert.match(effText, /Simulated/);
      assert.match(effText, /Unknown/);
      assert.match(effText, /0 \(advisory only\)/);
      assert.match(doc.getElementById("uaoGuide").textContent, /5 of 5 done · Complete/);
    } finally {
      app.dispose();
    }
  });

  it("protects existing user workspace data with explicit confirmation and export-first option before loading demo", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({
      root: doc,
      providerDelayMs: 0,
      reducedMotion: () => true,
    });
    try {
      // User adds a custom agent and publishes personal shared context.
      doc.getElementById("wbAgentName").value = "Security Auditor";
      app._handleAddAgent();
      doc.getElementById("wbContextTitle").value = "User note";
      doc.getElementById("wbContextText").value = "Keep this data safe";
      app._handlePublishContext();

      const agentCountBefore = app._snap().agents.length;
      const ctxBefore = app._snap().contexts.length;
      assert.equal(agentCountBefore, 6);
      assert.equal(ctxBefore, 1);

      // Clicking Interactive value demo MUST NOT overwrite user data; it opens inline safe confirmation.
      doc.getElementById("guideDemoBtn").click();
      assert.ok(doc.getElementById("demoSafeConfirm"), "Safe confirmation dialog must appear when user data exists");
      assert.equal(app._tour.kind, "welcome");
      assert.equal(app._snap().agents.length, 6);
      assert.equal(app._snap().contexts.length, 1);

      // Export workspace first keeps user data intact.
      doc.getElementById("demoConfirmExportBtn").click();
      assert.equal(app._snap().agents.length, 6);
      assert.equal(app._snap().contexts.length, 1);

      // Keep my workspace cancels safely with zero data loss.
      doc.getElementById("demoConfirmCancelBtn").click();
      assert.equal(doc.getElementById("demoSafeConfirm"), null);
      assert.equal(app._snap().agents.length, 6);
      assert.equal(app._snap().contexts[0].current.title, "User note");

      // Explicit confirmation proceeds and loads clean demo workspace.
      doc.getElementById("guideDemoBtn").click();
      doc.getElementById("demoConfirmProceedBtn").click();
      assert.equal(app._tour.kind, "demo");
      assert.equal(app._snap().agents.length, 5);
      assert.equal(app._snap().contexts.length, 0);
    } finally {
      app.dispose();
    }
  });

  it("is cleanly repeatable via Replay demo and preserves custom docking layout preferences", async () => {
    const storage = new MemoryStorage();
    let customLayout = createDefaultDockLayout();
    customLayout = moveDockPanel(customLayout, "tasks", { kind: "zone", zone: "right" });
    customLayout = resizeDockZone(customLayout, "right", 430);
    saveDockLayout(storage, customLayout);
    const savedLayoutRaw = storage.getItem("uao.public.workspace.layout.v1");

    const host = {
      localStorage: storage,
      navigator: { locks: { request: async (_, write) => write() } },
      crypto: globalThis.crypto,
    };
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({
      root: doc,
      browser: host,
      providerDelayMs: 0,
      reducedMotion: () => true,
    });
    try {
      // Run full demo once via Run all steps.
      doc.getElementById("guideDemoBtn").click();
      await app.runAllInteractiveDemoSteps();
      const guideTextAfterAll = doc.getElementById("uaoGuide").textContent;
      assert.match(guideTextAfterAll, /5 of 5 done · Complete/);
      assert.match(guideTextAfterAll, /2 executed, 1 queued \(?not executed\)?/);
      assert.equal(app._snap().tasks.length, 3);
      assert.equal(app._snap().contexts.length, 2);
      assert.equal(app._snap().efficiencySummary.executed, 2);
      assert.equal(app._snap().efficiencySummary.pending, 1);

      // Replay demo resets cleanly without accumulating tasks/contexts or touching custom layout prefs.
      doc.getElementById("demoReplayBtn").click();
      assert.equal(app._tour.kind, "demo");
      assert.equal(app._snap().tasks.length, 0);
      assert.equal(app._snap().contexts.length, 0);
      assert.match(doc.getElementById("uaoGuide").textContent, /0 of 5 done/);

      // Second complete run produces identical clean state.
      await app.runAllInteractiveDemoSteps();
      assert.equal(app._snap().tasks.length, 3);
      assert.equal(app._snap().contexts.length, 2);
      assert.equal(app._snap().efficiencySummary.reuseRecommended, 1);
      assert.equal(app._snap().efficiencySummary.applied, 0);
      assert.equal(
        storage.getItem("uao.public.workspace.layout.v1"),
        savedLayoutRaw,
        "Custom docking layout preferences must remain completely untouched across demo runs and replays"
      );
    } finally {
      app.dispose();
    }
  });

  it("supports result discovery and clipboard fallback cleanly when clipboard API is unavailable", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({
      root: doc,
      providerDelayMs: 0,
      reducedMotion: () => true,
    });
    try {
      doc.getElementById("guideDemoBtn").click();
      await app.runInteractiveDemoStep("context-task");
      const task1 = app._snap().tasks[0];
      assert.ok(task1 && typeof task1.result?.output === "string");

      // In headless test DOM without navigator.clipboard, _copyTaskOutput falls back gracefully to Inspector.
      const copied = await app._copyTaskOutput(task1.task.id, task1.result.output);
      assert.equal(copied, false);
      assert.match(doc.getElementById("wbFeedback").textContent, /Clipboard unavailable/);
      assert.match(doc.getElementById("inspector").textContent, /Define settings API contract/);
    } finally {
      app.dispose();
    }
  });

  it("distinguishes historical superseded-context reuse from current-context reuse and rejects cross-version reuse", async () => {
    const doc = createDashboardDocument();
    const app = new BrowserWorkbenchApp({
      root: doc,
      providerDelayMs: 0,
      reducedMotion: () => true,
    });
    try {
      doc.getElementById("guideDemoBtn").click();
      await app.runInteractiveDemoStep("versioning");

      const snapAfterV2 = app._snap();
      const task1 = snapAfterV2.tasks.find((t) => t.task.id === app._demoState.ids.task1Id);

      // 1. Same task description & agent on newer ui-spec v2 must NOT reuse Task 1's v1 result.
      const onV2 = await app.workspace.createTask({
        description: task1.task.description,
        agentId: task1.task.assignedAgentId,
        workEffect: "pure_query",
        contextRefs: [{ scopeId: "workspace", contextId: "ui-spec", version: 2 }],
        autoStart: false,
      });
      assert.equal(onV2.ok, true);
      assert.equal(onV2.decision?.kind, "execute");
      assert.equal(onV2.decision?.reason, "no_equivalent_work");

      // 2. Explicitly duplicating Task 1 (pinned to superseded ui-spec v1) preserves historical-version
      //    core semantics AND clearly labels it as historical context in Tasks, Efficiency, and Inspector.
      const historicalDup = await app.workspace.createTask({
        description: task1.task.description,
        agentId: task1.task.assignedAgentId,
        workEffect: "pure_query",
        contextRefs: [{ scopeId: "workspace", contextId: "ui-spec", version: 1 }],
        autoStart: false,
      });
      assert.equal(historicalDup.ok, true);
      assert.equal(historicalDup.decision?.kind, "reusable_result");
      assert.equal(historicalDup.decision?.candidateTaskId, task1.task.id);
      assert.ok(historicalDup.decision?.limitations.includes("superseded_context_version"));

      app.select("task", historicalDup.task.id);
      assert.match(doc.getElementById("wbTaskList").textContent, /Historical reuse/);
      assert.match(doc.getElementById("wbPane-efficiency").textContent, /Reuse recommended \(historical context\)/);
      assert.match(doc.getElementById("inspector").textContent, /Reuse recommended \(historical context\)/);
      assert.match(doc.getElementById("inspector").textContent, /superseded historical context version/i);
      assert.match(doc.getElementById("inspector").textContent, /Historical version \(superseded\)/);

      // 3. Invalidating ui-spec expires the historical recommendation cleanly.
      const inv = app.workspace.invalidateContext({
        contextId: "ui-spec",
        expectedVersion: 2,
        reason: "Retired",
      });
      assert.equal(inv.ok, true);
      assert.equal(app._snap().efficiencySummary.reuseRecommended, 0);
      assert.equal(app._snap().efficiencySummary.staleRecommendations, 1);
    } finally {
      app.dispose();
    }
  });

  it("rejects prototype-pollution keys in dock layout JSON and workspace imports", () => {
    for (const badLayout of [
      '{"format":"uao-layout","version":1,"zones":{"__proto__":{"polluted":true},"left":{"size":300,"groups":[]}}}',
      '{"format":"uao-layout","version":1,"zones":{"left":{"size":300,"groups":[]}},"panelPrefs":{"__proto__":{"zone":"left"}}}',
      '{"format":"uao-layout","version":1,"zones":{"unknownZone":{"size":300,"groups":[]}}}',
      '{"format":"uao-layout","version":1,"zones":{"left":{"size":300,"groups":[]}},"panelPrefs":{"unknownPanel":{"zone":"left"}}}',
    ]) {
      const dec = decodeDockLayout(badLayout);
      assert.equal(dec.ok, false);
      assert.deepEqual(dec.layout.zones.left.groups[0].tabs, ["tasks"]);
    }

    const baseAgent = {
      id: "orchestrator",
      name: "Orchestrator",
      role: "Main agent · routing & policy",
      icon: "hub",
      contextWriteAllowed: true,
      x: 0,
      y: 0,
    };
    const protoWorkspace =
      '{"format":"uao-workspace","version":1,"preset":"empty","guideHidden":false,"zoom":1,"agents":[' +
      JSON.stringify(baseAgent) +
      '],"routes":[],"contexts":[],"view":{"layouts":{"lr":{"__proto__":{"x":0,"y":0}}}}}';
    assert.throws(() => decodeWorkspace(protoWorkspace), /unknown agent/i);
    assert.equal(({}).polluted, undefined);
  });
});
