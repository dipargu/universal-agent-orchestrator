/**
 * Lightweight deterministic DOM, SVG, Timer, and rAF test harness
 * for running full dashboard UI tests under Node.js `node:test` with zero dependencies.
 */

class MockClassList {
  constructor(el) {
    this._el = el;
  }

  _set() {
    const raw = this._el.getAttribute("class") || "";
    return new Set(raw.split(/\s+/).filter(Boolean));
  }

  _write(set) {
    this._el.setAttribute("class", Array.from(set).join(" "));
  }

  add(...tokens) {
    const s = this._set();
    for (const t of tokens) if (t) s.add(t);
    this._write(s);
  }

  remove(...tokens) {
    const s = this._set();
    for (const t of tokens) s.delete(t);
    this._write(s);
  }

  toggle(token, force) {
    const s = this._set();
    const shouldHave = force !== undefined ? Boolean(force) : !s.has(token);
    if (shouldHave) s.add(token);
    else s.delete(token);
    this._write(s);
    return shouldHave;
  }

  contains(token) {
    return this._set().has(token);
  }
}

export class MockElement {
  constructor(tagName, ownerDocument, namespaceURI = null) {
    this.tagName = tagName.toLowerCase();
    this.ownerDocument = ownerDocument;
    this.namespaceURI = namespaceURI;
    this.attributes = new Map();
    this.childNodes = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.style = {};
    this._textContent = "";
    this.checked = false;
    this.disabled = false;
    this.value = "";
    this.selected = false;
    this.type = "";
    this.title = "";
    this.classList = new MockClassList(this);
  }

  get id() {
    return this.attributes.get("id") || "";
  }

  set id(val) {
    this.setAttribute("id", String(val));
  }

  get className() {
    return this.attributes.get("class") || "";
  }

  set className(val) {
    this.setAttribute("class", String(val));
  }

  get textContent() {
    if (this.childNodes.length === 0) return this._textContent;
    return this.childNodes.map((c) => c.textContent).join("");
  }

  set textContent(val) {
    this.childNodes = [];
    this._textContent = String(val);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "value") this.value = String(value);
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  appendChild(child) {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore(child, refChild) {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    const idx = refChild ? this.childNodes.indexOf(refChild) : -1;
    if (idx === -1) {
      this.childNodes.push(child);
    } else {
      this.childNodes.splice(idx, 0, child);
    }
    return child;
  }

  append(...children) {
    for (const c of children) {
      if (typeof c === "string") {
        this._textContent += c;
      } else {
        this.appendChild(c);
      }
    }
  }

  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  replaceChildren(...nodes) {
    for (const c of this.childNodes) {
      c.parentNode = null;
    }
    this.childNodes = [];
    this._textContent = "";
    for (const n of nodes) {
      this.appendChild(n);
    }
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type).add(fn);
  }

  removeEventListener(type, fn) {
    const set = this.listeners.get(type);
    if (set) set.delete(fn);
  }

  dispatchEvent(ev) {
    const eventObj = {
      type: ev.type,
      key: ev.key,
      target: this,
      preventDefault() {},
      stopPropagation() {},
      ...ev,
    };
    const set = this.listeners.get(eventObj.type);
    if (set) {
      for (const fn of Array.from(set)) {
        fn(eventObj);
      }
    }
  }

  click() {
    if (this.disabled) return;
    if (this.tagName === "input" && this.type === "checkbox") {
      this.checked = !this.checked;
      this.dispatchEvent({ type: "change" });
      return;
    }
    this.dispatchEvent({ type: "click" });
  }

  _matches(selector) {
    const sel = selector.trim();
    if (sel.startsWith("#")) {
      return this.id === sel.slice(1);
    }
    if (sel.startsWith(".")) {
      return this.classList.contains(sel.slice(1));
    }
    const attrMatch = sel.match(/^([a-z0-9_-]*)\[([^=\]]+)(?:="([^"]*)")?\]$/i);
    if (attrMatch) {
      const [, tag, attr, val] = attrMatch;
      if (tag && this.tagName !== tag.toLowerCase()) return false;
      if (!this.attributes.has(attr)) return false;
      return val === undefined ? true : this.attributes.get(attr) === val;
    }
    return this.tagName === sel.toLowerCase();
  }

  querySelectorAll(selector) {
    const results = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child._matches(selector)) results.push(child);
        walk(child);
      }
    };
    walk(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

export class MockDocument {
  constructor() {
    this.readyState = "complete";
    this.documentElement = new MockElement("html", this);
    this.body = new MockElement("body", this);
    this.documentElement.appendChild(this.body);
  }

  createElement(tag) {
    return new MockElement(tag, this);
  }

  createElementNS(ns, tag) {
    return new MockElement(tag, this, ns);
  }

  getElementById(id) {
    return this.documentElement.querySelector(`#${id}`);
  }

  querySelector(selector) {
    return this.documentElement.querySelector(selector);
  }

  querySelectorAll(selector) {
    return this.documentElement.querySelectorAll(selector);
  }
}

/**
 * Builds the exact DOM skeleton required by `DashboardController` matching `dashboard/index.html`.
 */
export function createDashboardDocument() {
  const doc = new MockDocument();
  const make = (tag, id, attrs = {}) => {
    const el = doc.createElement(tag);
    if (id) el.id = id;
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "type") el.type = v;
      else el.setAttribute(k, v);
    }
    return el;
  };

  const playBtn = make("button", "play");
  const playSvg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  const playPath = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  playPath.setAttribute("d", "m5 3 8 5-8 5z");
  playSvg.appendChild(playPath);
  const playSpan = make("span");
  playSpan.textContent = "Start demo";
  playBtn.append(playSvg, playSpan);

  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = "network";
  svg.setAttribute("viewBox", "0 0 1000 550");
  const edges = doc.createElementNS("http://www.w3.org/2000/svg", "g");
  edges.id = "edges";
  const messages = doc.createElementNS("http://www.w3.org/2000/svg", "g");
  messages.id = "messages";
  const nodes = doc.createElementNS("http://www.w3.org/2000/svg", "g");
  nodes.id = "nodes";
  svg.append(edges, messages, nodes);

  const activityFilters = make("div", "activityFilters");
  for (const f of ["all", "delivered", "denied", "reuse", "finding", "policy", "lifecycle"]) {
    const b = make("button", "", { "data-filter": f, "aria-pressed": f === "all" ? "true" : "false" });
    b.textContent = f;
    activityFilters.appendChild(b);
  }

  const speedControls = make("div", "speedControls");
  for (const sp of [0.5, 1, 2, 4]) {
    const b = make("button", "", {
      "data-speed": String(sp),
      "aria-pressed": sp === 1 ? "true" : "false",
    });
    b.textContent = `${sp}x`;
    speedControls.appendChild(b);
  }

  const mainEl = make("main");
  const workspaceEl = make("div", "", { class: "workspace" });
  const summaryBodyEl = make("div", "", { class: "summary-body" });

  const summaryElements = [
    make("dd", "delivered"),
    make("dd", "inTransit"),
    make("dd", "pendingMessages"),
    make("dd", "denied"),
    make("dd", "reused"),
    make("dd", "tasksCompleted"),
    make("dd", "blockedTasks"),
    make("dd", "activeAgents"),
    make("dd", "pausedStoppedAgents"),
    make("dd", "tokensCost"),
    make("div", "progress"),
    make("p", "progressText"),
  ];
  for (const el of summaryElements) {
    summaryBodyEl.appendChild(el);
  }

  const elements = [
    make("button", "brandHomeBtn", { class: "brand brand-btn", type: "button" }),
    make("span", "workspaceLabel"),
    make("span", "modeIndicator"),
    make("i", "modeDot"),
    make("span", "modeLabel"),
    make("span", "runObjective"),
    make("span", "runLabel"),
    speedControls,
    make("button", "editConnections", { "aria-pressed": "false" }),
    make("button", "reset"),
    make("button", "step"),
    playBtn,
    workspaceEl,
    make("div", "graphFiltersWrap"),
    make("input", "activeOnly", { type: "checkbox" }),
    make("input", "recentOnly", { type: "checkbox" }),
    make("div", "orientationControls", { class: "orientation-group hidden" }),
    make("button", "layoutLR", { "aria-pressed": "true" }),
    make("button", "layoutTB", { "aria-pressed": "false" }),
    make("div", "zoomControlsWrap"),
    make("button", "zoomOut"),
    make("button", "zoomReset"),
    make("button", "zoomIn"),
    make("button", "fitView", { class: "hidden" }),
    make("button", "resetLayout", { class: "hidden" }),
    make("button", "graphTab", { "aria-pressed": "true" }),
    make("button", "matrixTab", { "aria-pressed": "false" }),
    make("span", "legendRelKey", { class: "rel-legend hidden" }),
    make("div", "graphView"),
    make("div", "matrixView", { class: "hidden" }),
    make("div", "matrixToolbar"),
    make("div", "matrixTable"),
    svg,
    make("span", "inspectType"),
    make("div", "inspector"),
    activityFilters,
    make("span", "eventCount"),
    make("div", "eventList"),
    make("span", "summaryMode"),
    summaryBodyEl,
    make("span", "footerStatus"),
    make("span", "footerPolicy"),
  ];

  for (const el of elements) {
    mainEl.appendChild(el);
  }
  doc.body.appendChild(mainEl);

  return doc;
}

/**
 * Deterministic virtual clock + timer + rAF scheduler for fast, flake-free tests.
 */
export class FakeScheduler {
  constructor(startMs = Date.UTC(2026, 11, 16, 12, 0, 0)) {
    this.nowMs = startMs;
    this._nextTimerId = 1;
    this._timers = new Map();
    this._nextRafId = 1;
    this._rafs = new Map();
  }

  now = () => this.nowMs;

  setTimeout = (fn, delay = 0) => {
    const id = this._nextTimerId++;
    this._timers.set(id, { id, dueAt: this.nowMs + Math.max(0, delay), fn });
    return id;
  };

  clearTimeout = (id) => {
    this._timers.delete(id);
  };

  requestAnimationFrame = (fn) => {
    const id = this._nextRafId++;
    this._rafs.set(id, fn);
    return id;
  };

  cancelAnimationFrame = (id) => {
    this._rafs.delete(id);
  };

  get pendingTimersCount() {
    return this._timers.size;
  }

  get pendingRafsCount() {
    return this._rafs.size;
  }

  /**
   * Advances virtual time in 20ms steps, firing both timers and rAF callbacks in order.
   */
  advance(totalMs, stepMs = 20) {
    const target = this.nowMs + Math.max(0, totalMs);
    while (this.nowMs < target) {
      const nextTick = Math.min(target, this.nowMs + stepMs);
      this.nowMs = nextTick;

      // Run due timers
      const due = Array.from(this._timers.values())
        .filter((t) => t.dueAt <= this.nowMs)
        .sort((a, b) => a.dueAt - b.dueAt);
      for (const t of due) {
        if (!this._timers.has(t.id)) continue;
        this._timers.delete(t.id);
        t.fn();
      }

      // Run current rAF queue once per frame step
      const rafs = Array.from(this._rafs.entries());
      this._rafs.clear();
      for (const [, fn] of rafs) {
        fn(this.nowMs);
      }
    }
  }
}

export class MemoryStorage {
  constructor() {
    this._map = new Map();
  }
  getItem(k) {
    return this._map.has(k) ? this._map.get(k) : null;
  }
  setItem(k, v) {
    this._map.set(k, String(v));
  }
  removeItem(k) {
    this._map.delete(k);
  }
}
