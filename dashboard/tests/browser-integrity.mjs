import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { once } from "node:events";

async function checks() {
  function assert(ok, message) { if (!ok) throw Error(message); }
  async function wait(test, label) {
    for (let i = 0; i < 120; i++) {
      if (test()) return;
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    throw Error(label);
  }
  async function openDemo(width = 1366, height = 768) {
    const frame = document.createElement("iframe");
    frame.src = "/universal-agent-orchestrator/";
    frame.width = width;
    frame.height = height;
    document.body.append(frame);
    await wait(() => frame.contentDocument?.getElementById("guideExampleBtn"), "H load");
    return frame;
  }
  const mainFrame = await openDemo();
  const doc = mainFrame.contentDocument;
  const el = id => doc.getElementById(id);
  const click = id => el(id).click();
  const fill = (id, value) => {
    const field = el(id);
    field.closest("details")?.setAttribute("open", "");
    field.value = value;
    assert(field.value === value, id);
    field.dispatchEvent(new Event("change"));
  };
  const button = (parent, label) => [...doc.querySelectorAll(parent + " button")].find(b => b.textContent === label);
  const menu = label => button("dialog", label).click();
  const progress = n => el("uaoGuide").innerText.includes(n + " of 5 done");
  const copies = () => doc.querySelectorAll("[id^=duplicate-]");
  async function run(description, type = "pure_query") {
    const n = copies().length;
    fill("wbTaskDescription", description);
    fill("wbTaskEffect", type);
    click("wbCreateAndRunBtn");
    await wait(() => copies().length > n && !copies()[0].disabled, description);
  }
  function verify(active) {
    for (const id of ["wbTaskList", "inspector"]) {
      assert(el(id).textContent.includes("Reuse recommended") === active, "B " + id);
    }
    click("wbTab-efficiency");
    const pane = el("wbPane-efficiency");
    const count = [...pane.querySelectorAll("dt")].find(t => t.textContent === "Recommended reuse (advisory)");
    assert(count.nextElementSibling.textContent === String(Number(active)), "C summary");
    assert([...pane.querySelectorAll(".wb-rec")].some(row => row.textContent.includes("Check timeout")) === active, "C panel");
  }

  // Inactive actors cannot be selected in the UI. Test the generated engine directly.
  const { BrowserWorkspaceEngine } = await import("/core.js");
  const ws = new BrowserWorkspaceEngine();
  assert(ws.removeAgent("design").ok, "A remove");
  for (const actorAgentId of ["unknown", "design"]) {
    assert(!ws.publishContext({ title: "Test", text: "Rejected", actorAgentId }).ok, "A publish");
  }
  assert(!ws.getSnapshot().contexts.length, "A mutation");
  for (const scratch of [false, true]) {
    click(scratch ? "guideScratchBtn" : "guideExampleBtn");
    if (scratch) {
      for (const name of ["Writer", "Reader"]) {
        fill("wbAgentName", name);
        if (name === "Reader") fill("wbAgentContextPolicy", "readonly");
        click("wbAddAgentBtn");
      }
    } else {
      click("wbTab-agents");
      click("workerName");
    }
    click("wbTab-tasks");
    await run("First");
    doc.querySelector("[id^=result-]").click();
    click("editConnections");
    fill("addConnAgentA", scratch ? "writer" : "frontend");
    fill("addConnAgentB", scratch ? "reader-readonly" : "backend");
    click("openPairEditorBtn");
    doc.querySelector(".dir-presets button[aria-pressed=false]").click();
    button(".inspector", "Apply").click();
    assert(progress(4), "four steps");
    click("wbTab-context");
    fill("wbContextTitle", "Policy");
    fill("wbContextText", "15 minutes");
    if (scratch) {
      fill("wbContextActor", "reader-readonly");
      click("wbPublishContextBtn");
      assert(!doc.querySelector("[id^=use-]") && /denied/i.test(el("wbFeedback").innerText), "F permissions");
      fill("wbContextActor", "operator");
    }
    click("wbPublishContextBtn");
    doc.querySelector("[id^=use-]").click();
    await run("Change timeout", "mutates_state");
    copies()[0].click();
    await wait(() => !copies()[0].disabled, "duplicate settled");
    assert(progress(4), "D first");
    copies()[0].click();
    await wait(() => !copies()[0].disabled, "duplicate settled");
    assert(progress(4) && el("wbTaskList").innerText.includes("Possible duplicate"), "D repeated");
    await run("Check timeout");
    copies()[0].click();
    await wait(() => !copies()[0].disabled, "duplicate settled");
    assert(progress(5), "E");
    verify(true);
    click("wbTab-context");
    button("#wbContextList", "Invalidate").click();
    assert(el("inspector").textContent.includes("Recommendation expired"), "B reason");
    verify(false);
    if (!scratch) {
      click("reset");
      menu("Reset workspace");
      menu("Confirm reset");
    }
  }
  const saved = () => el("reset").innerText.includes("Saved");
  await wait(saved, "F save");
  // Capture the export without touching Downloads.
  let raw;
  doc.defaultView.HTMLAnchorElement.prototype.click = async function () {
    raw = await (await fetch(this.href)).text();
  };
  click("reset");
  menu("Export workspace");
  await wait(() => raw, "G export");
  const data = JSON.parse(raw);
  assert(data.contexts[0].invalidated && data.agents.length === 3, "G contents");
  const file = doc.querySelector("input[type=file]");
  const transfer = new DataTransfer();
  transfer.items.add(new File([raw], "workspace.json"));
  file.files = transfer.files;
  file.dispatchEvent(new Event("change"));
  await wait(() => button("dialog", "Replace workspace"), "G preview");
  menu("Replace workspace");
  await wait(saved, "G import");
  assert(!copies().length, "G session cleared");
  const otherFrame = await openDemo();
  const other = otherFrame.contentDocument;
  other.getElementById("wbTab-agents").click();
  assert(other.getElementById("wbAgentList").innerText.includes("Reader"), "F restore");
  other.getElementById("wbAgentName").value = "Another";
  other.getElementById("wbAddAgentBtn").click();
  await wait(() => el("reset").innerText.includes("Conflict"), "G conflict");
  mainFrame.remove();
  otherFrame.remove();

  // --- I–M: 0.8.7 workflow, focus, SVG node readability, and queue usability ---
  const uxFrame = await openDemo(1440, 900);
  const udoc = uxFrame.contentDocument;
  const uel = id => udoc.getElementById(id);
  const ubtn = (parent, label) => [...udoc.querySelectorAll(parent + " button")].find(b => b.textContent === label);
  const ufill = (id, value) => {
    const field = uel(id);
    field.closest("details")?.setAttribute("open", "");
    field.value = value;
    field.dispatchEvent(new Event("change"));
  };
  // Reset cleanly so we start from default example team
  uel("reset").click();
  ubtn("dialog", "Reset workspace").click();
  ubtn("dialog", "Confirm reset").click();
  await wait(() => uel("guideExampleBtn"), "I reset");

  // J: Guide auto-advancement, manual review of completed step, and hidden guide preservation
  uel("guideExampleBtn").click();
  // Explicitly toggle step 1 closed then open while incomplete
  uel("guideStep1").click();
  uel("guideStep1").click();
  assert(uel("guideStep1").getAttribute("aria-expanded") === "true", "J step1 expanded");
  uel("wbTab-agents").click();
  uel("workerName").click();
  assert(uel("guideStep2").getAttribute("aria-expanded") === "true", "J auto-advance to step 2");
  // Manual review of completed step 1 stays open
  uel("guideStep1").click();
  assert(uel("guideStep1").getAttribute("aria-expanded") === "true", "J manual review step 1");
  // Hide guide, run task (completes step 2) -> guide stays hidden
  uel("guideCloseBtn").click();
  assert(uel("uaoGuide").classList.contains("hidden"), "J hidden");
  uel("wbTab-tasks").click();
  ufill("wbTaskDescription", "First desktop task");
  uel("wbCreateAndRunBtn").click();
  await wait(() => udoc.querySelector("[id^=result-]"), "J task1 done");
  assert(uel("uaoGuide").classList.contains("hidden"), "J stays hidden on completion");
  uel("guideToggle").click();
  assert(!uel("uaoGuide").classList.contains("hidden"), "J reopened");

  // K: View result focuses inspectorHeading and keeps inspector visible
  udoc.querySelector("[id^=result-]").click();
  assert(udoc.activeElement?.id === "inspectorHeading", "K focus on View result");

  // Complete step 4 (connection)
  uel("editConnections").click();
  ufill("addConnAgentA", "frontend");
  ufill("addConnAgentB", "backend");
  uel("openPairEditorBtn").click();
  udoc.querySelector(".dir-presets button[aria-pressed=false]").click();
  ubtn(".inspector", "Apply").click();
  // Auto-advances to step 5 when step 4 completes? Let's click step 5 to verify progressive milestones
  uel("guideStep5").click();
  assert(uel("guideStep5Action").textContent.includes("Next (1/6)"), "I milestone 1");
  // Opening Efficiency early does NOT complete step 5
  uel("wbTab-efficiency").click();
  assert(!uel("guideStep5").getAttribute("aria-label").includes("completed"), "I efficiency early no-op");
  // Publish context -> milestone 2
  uel("guideLocate").click();
  assert(uel("wbContextTitle").classList.contains("guide-target"), "I locate m1");
  ufill("wbContextTitle", "Session policy");
  ufill("wbContextText", "Sessions expire in 15 minutes");
  uel("wbPublishContextBtn").click();
  assert(uel("guideStep5Action").textContent.includes("Next (2/6)"), "I milestone 2");
  udoc.querySelector("[id^=use-]").click();
  // Switch to mutates_state -> milestone 3; collapse details, then Show me where reveals wbTaskEffect without mutating
  ufill("wbTaskEffect", "mutates_state");
  uel("wbTaskEffect").closest("details").open = false;
  assert(uel("guideStep5Action").textContent.includes("Next (3/6)"), "I milestone 3");
  uel("guideLocate").click();
  assert(uel("wbTaskEffect").closest("details").open === true, "I locate opens details");
  assert(uel("wbTaskEffect").value === "mutates_state", "I locate does not mutate");
  // Switch back to read-only -> milestone 4; run a failing task to verify recovery note
  ufill("wbTaskEffect", "pure_query");
  assert(uel("guideStep5Action").textContent.includes("Next (4/6)"), "I milestone 4");
  ufill("wbTaskDescription", "[simulate:fail] bad check");
  uel("wbCreateAndRunBtn").click();
  await wait(() => udoc.querySelector(".local-task-row[data-status=failed]"), "I failed task");
  assert(uel("guideStep5Action").textContent.includes("Next (4/6)"), "I stays on m4 after fail");
  assert(/failed/i.test(uel("guideStep5Action").textContent), "I recovery note after fail");

  // Run valid read-only task -> milestone 5 -> Duplicate -> milestone 6 -> Efficiency
  ufill("wbTaskDescription", "Check session timeout");
  uel("wbCreateAndRunBtn").click();
  await wait(() => [...udoc.querySelectorAll("[id^=duplicate-]")].length >= 2, "I valid task succeeded");
  assert(uel("guideStep5Action").textContent.includes("Next (5/6)"), "I milestone 5");
  const dupBtns = [...udoc.querySelectorAll("[id^=duplicate-]")];
  dupBtns[0].click();
  await wait(() => !dupBtns[0].disabled && uel("guideStep5").getAttribute("aria-label").includes("completed"), "I step 5 complete");
  assert(uel("guideStep5Action").textContent.includes("Next (6/6)"), "I milestone 6");
  uel("wbTab-efficiency").click();
  assert([...uel("guideStep5Milestones").querySelectorAll("li")].every(li => li.classList.contains("done")), "I all 6 milestones done");

  // K (cont): Efficiency View task -> View matching task -> Back to originating task with focus
  ubtn("#wbEfficiencyRecs", "View task").click();
  assert(udoc.activeElement?.id === "inspectorHeading", "K focus on View task");
  uel("viewMatchingTaskBtn").click();
  assert(udoc.activeElement?.id === "inspectorHeading", "K focus on View matching task");
  assert(uel("inspectorBackTaskBtn"), "K back button present");
  uel("inspectorBackTaskBtn").click();
  assert(udoc.activeElement?.id === "inspectorHeading", "K focus on Back to originating");
  assert(!uel("inspectorBackTaskBtn"), "K back button cleared");

  // L: Long agent labels stay inside SVG node boundaries and retain full text
  uel("wbTab-agents").click();
  const longName = "Enterprise Security & Compliance Auditor";
  const longRole = "Continuous Static Analysis & Policy Verification";
  ufill("wbAgentName", longName);
  ufill("wbAgentRole", longRole);
  ufill("wbAgentContextPolicy", "readonly");
  uel("wbAddAgentBtn").click();
  const addedNode = [...udoc.querySelectorAll(".node")].find(n => n.getAttribute("aria-label")?.includes(longName));
  assert(addedNode, "L node rendered");
  const bgRect = addedNode.querySelector(".node-bg").getBoundingClientRect();
  for (const sel of [".name", ".role", ".status"]) {
    const tEl = addedNode.querySelector(sel);
    const tRect = tEl.getBoundingClientRect();
    assert(tRect.right <= bgRect.right + 1, `L ${sel} overflows node right edge (${tRect.right} > ${bgRect.right})`);
    assert(tRect.left >= bgRect.left - 1, `L ${sel} overflows node left edge`);
  }
  assert(addedNode.querySelector(".name").textContent.includes("\u2026"), "L name truncated");
  assert(addedNode.querySelector("title").textContent.includes(longName), "L title retains full name");

  // M: Queue interactions during active execution via visible controls
  uel("wbTab-tasks").click();
  ufill("wbTaskDescription", "Active task for queue check");
  uel("wbCreateAndRunBtn").click();
  await wait(() => udoc.querySelector(".local-task-row[data-status=running]"), "M task running");
  assert(uel("wbCreateAndRunBtn").disabled === true, "M Run task disabled while busy");
  assert(uel("wbQueueTaskBtn").disabled === false, "M Queue for later enabled while busy");
  ufill("wbTaskDescription", "Queued while active");
  uel("wbQueueTaskBtn").click();
  await wait(() => [...udoc.querySelectorAll(".local-task-row[data-status=queued]")].some(r => r.textContent.includes("Queued while active")), "M queued created");
  const queuedRow = [...udoc.querySelectorAll(".local-task-row[data-status=queued]")].find(r => r.textContent.includes("Queued while active"));
  const queuedRunBtn = queuedRow.querySelector("[id^=run-]");
  assert(queuedRunBtn.disabled === true, "M queued Run disabled while busy");
  // Cancel the running task via visible Cancel button
  const runningRow = udoc.querySelector(".local-task-row[data-status=running]");
  [...runningRow.querySelectorAll("button")].find(b => b.textContent === "Cancel").click();
  await wait(() => {
    if (udoc.querySelector(".local-task-row[data-status=running]")) return false;
    const row = [...udoc.querySelectorAll(".local-task-row[data-status=queued]")].find(r => r.textContent.includes("Queued while active"));
    const btn = row?.querySelector("[id^=run-]");
    return Boolean(btn && !btn.disabled);
  }, "M queued Run enabled after cancel");
  const refreshedQueuedRow = [...udoc.querySelectorAll(".local-task-row[data-status=queued]")].find(r => r.textContent.includes("Queued while active"));
  const refreshedRunBtn = refreshedQueuedRow.querySelector("[id^=run-]");
  assert(refreshedRunBtn.disabled === false, "M queued Run enabled after cancel");
  refreshedRunBtn.click();
  await wait(() => [...udoc.querySelectorAll(".local-task-row[data-status=succeeded]")].some(r => r.textContent.includes("Queued while active")), "M queued task succeeded");
  uxFrame.remove();

  // N: Responsive onboarding & layout check at 1440, 760, and 390 pixel widths
  for (const [vw, vh] of [[1440, 900], [760, 900], [390, 844]]) {
    const rf = await openDemo(vw, vh);
    const rdoc = rf.contentDocument;
    const rel = id => rdoc.getElementById(id);
    const rbtn = (parent, label) => [...rdoc.querySelectorAll(parent + " button")].find(b => b.textContent === label);
    const rfill = (id, value) => {
      const f = rel(id);
      f.closest("details")?.setAttribute("open", "");
      f.value = value;
      f.dispatchEvent(new Event("change"));
    };
    rel("reset").click();
    rbtn("dialog", "Reset workspace").click();
    rbtn("dialog", "Confirm reset").click();
    await wait(() => rel("guideExampleBtn"), `N ${vw} reset`);
    rel("guideExampleBtn").click();
    // Complete onboarding steps at this viewport
    rel("wbTab-agents").click();
    rel("workerName").click();
    rel("wbTab-tasks").click();
    rfill("wbTaskDescription", `Responsive task ${vw}`);
    rel("wbCreateAndRunBtn").click();
    await wait(() => rdoc.querySelector("[id^=result-]"), `N ${vw} run`);
    rdoc.querySelector("[id^=result-]").click();
    assert(rdoc.activeElement?.id === "inspectorHeading", `N ${vw} inspector focus`);
    rel("editConnections").click();
    rfill("addConnAgentA", "frontend");
    rfill("addConnAgentB", "backend");
    rel("openPairEditorBtn").click();
    rdoc.querySelector(".dir-presets button[aria-pressed=false]").click();
    rbtn(".inspector", "Apply").click();
    rel("wbTab-context").click();
    rfill("wbContextTitle", "Policy");
    rfill("wbContextText", "15m");
    rel("wbPublishContextBtn").click();
    rdoc.querySelector("[id^=use-]").click();
    rfill("wbTaskDescription", `Context check ${vw}`);
    rel("wbCreateAndRunBtn").click();
    await wait(() => rdoc.querySelectorAll("[id^=duplicate-]").length >= 2, `N ${vw} ctx run`);
    rdoc.querySelectorAll("[id^=duplicate-]")[0].click();
    await wait(() => rel("uaoGuide").innerText.includes("5 of 5 done"), `N ${vw} 5/5 done`);
    const overflow = rdoc.documentElement.scrollWidth - rdoc.documentElement.clientWidth;
    assert(overflow <= 1, `N ${vw} horizontal overflow (${overflow}px)`);
    const guideHeight = rel("uaoGuide").getBoundingClientRect().height;
    assert(guideHeight > 0 && guideHeight < 520, `N ${vw} guide height reasonable (${guideHeight}px)`);
    rf.remove();
  }
}

const base = "/universal-agent-orchestrator/";
const files = new Map([
  [base, ["text/html", "../../demo/index.html"]],
  [base + "dashboard.css", ["text/css", "../../demo/dashboard.css"]],
  [base + "demo-bundle.js", ["text/javascript", "../../demo/demo-bundle.js"]],
  ["/core.js", ["text/javascript", "../src/uao-browser-core.js"]],
]);
const server = createServer((req, res) => {
  if (req.url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(`<!doctype html><body><script type="module">
      try { await (${checks})(); await fetch('/result', { method:'POST', body:'ok' }); }
      catch(e) { await fetch('/result', { method:'POST', body:String(e.stack || e) }); }
    </script>`);
  }
  if (req.url === "/result" && req.method === "POST") {
    let result = "";
    req.on("data", chunk => result += chunk);
    req.on("end", () => { res.end(); server.emit("result", result); });
    return;
  }
  const asset = files.get(req.url);
  if (!asset) return res.writeHead(404).end();
  res.setHeader("Content-Type", asset[0] + "; charset=utf-8");
  res.end(readFileSync(new URL(asset[1], import.meta.url)));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const profile = mkdtempSync(join(process.cwd(), "tmp-uao-browser-"));
const browser = spawn(process.argv[2] || "chromium", [
  "--headless=new", "--disable-background-networking", "--disable-sync", "--no-first-run",
  "--disable-component-update", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
  "--user-data-dir=" + profile, "http://127.0.0.1:" + server.address().port,
], { windowsHide: true, stdio: "ignore" });
try {
  const [result] = await Promise.race([
    once(server, "result", { signal: AbortSignal.timeout(90000) }),
    once(browser, "exit").then(() => { throw Error("Browser exited early"); }),
  ]);
  if (result !== "ok") throw Error(result);
  console.log("Browser integrity A-H and 0.8.7 acceptance I-N passed");
} finally {
  server.close();
  server.closeAllConnections();
  if (browser.kill()) await once(browser, "exit");
  rmSync(profile, { recursive: true, force: true, maxRetries: 10 });
}
