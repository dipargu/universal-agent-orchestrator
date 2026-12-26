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
  async function openDemo() {
    const frame = document.createElement("iframe");
    frame.src = "/universal-agent-orchestrator/";
    frame.width = 1366;
    frame.height = 768;
    document.body.append(frame);
    await wait(() => frame.contentDocument?.getElementById("guideExampleBtn"), "H load");
    return frame.contentDocument;
  }
  const doc = await openDemo();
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
  const other = await openDemo();
  other.getElementById("wbTab-agents").click();
  assert(other.getElementById("wbAgentList").innerText.includes("Reader"), "F restore");
  other.getElementById("wbAgentName").value = "Another";
  other.getElementById("wbAddAgentBtn").click();
  await wait(() => el("reset").innerText.includes("Conflict"), "G conflict");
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
    res.setHeader("Content-Type", "text/html");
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
    once(server, "result", { signal: AbortSignal.timeout(45000) }),
    once(browser, "exit").then(() => { throw Error("Browser exited early"); }),
  ]);
  if (result !== "ok") throw Error(result);
  console.log("Browser integrity A-H passed");
} finally {
  server.close();
  server.closeAllConnections();
  if (browser.kill()) await once(browser, "exit");
  rmSync(profile, { recursive: true, force: true, maxRetries: 10 });
}
