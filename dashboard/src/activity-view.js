/**
 * Activity log panel view.
 *
 * Strictly uses textContent / safe DOM node creation (never innerHTML) to prevent
 * injection when real provider data is later connected. Supports category filters
 * and keyboard/mouse selection to inspect any event in the lateral Inspector.
 */

import { createEl } from "./dom-utils.js";

function formatUtcClock(iso) {
  if (typeof iso !== "string" || iso.length < 19) return "--:--:--";
  return iso.slice(11, 19);
}

const MAX_RENDERED_ROWS = 80;

export class ActivityView {
  /**
   * @param {{
   *   listEl: HTMLElement,
   *   countEl: HTMLElement,
   *   filtersEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onSelectEvent: (eventId: string) => void,
   *   onFilterChange: (filter: string) => void,
   * }} options
   */
  constructor(options) {
    this._listEl = options.listEl;
    this._countEl = options.countEl;
    this._filtersEl = options.filtersEl;
    this._doc = options.listEl.ownerDocument || document;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._onSelectEvent = options.onSelectEvent;
    this._onFilterChange = options.onFilterChange;
    this._filter = "all";

    this._bindFilterButtons();
  }

  setAgents(agents) {
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
  }

  _bindFilterButtons() {
    if (!this._filtersEl) return;
    const buttons = this._filtersEl.querySelectorAll("button[data-filter]");
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-filter") || "all";
        this._filter = next;
        this._onFilterChange(next);
      });
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  render({ events, filter, selectedEventId }) {
    if (filter) this._filter = filter;

    if (this._filtersEl) {
      const buttons = this._filtersEl.querySelectorAll("button[data-filter]");
      for (const btn of buttons) {
        const active = btn.getAttribute("data-filter") === this._filter;
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    const filtered =
      this._filter === "all"
        ? events
        : events.filter((ev) => ev.category === this._filter);

    const totalCount = events.length;
    this._countEl.textContent =
      this._filter === "all"
        ? `${totalCount} event${totalCount === 1 ? "" : "s"}`
        : `${filtered.length} / ${totalCount} events`;

    this._listEl.replaceChildren();

    if (filtered.length === 0) {
      const msg =
        totalCount === 0
          ? "No activity yet. Run a task to see events here."
          : "No events match the selected filter.";
      this._listEl.appendChild(createEl(this._doc, "div", "empty", msg));
      return;
    }

    const visible = filtered.slice(-MAX_RENDERED_ROWS).reverse();

    for (const ev of visible) {
      const row = createEl(this._doc, "button", "event-row");
      row.type = "button";
      row.id = "event-" + ev.id;
      row.setAttribute("data-event-id", ev.id);
      row.setAttribute("data-category", ev.category);
      if (selectedEventId === ev.id) {
        row.classList.add("selected");
      }

      const seq = createEl(
        this._doc,
        "span",
        "time",
        `${String(ev.sequence).padStart(2, "0")} · ${formatUtcClock(ev.timestamp)}`
      );

      const routeText =
        ev.from && ev.to
          ? `${this._name(ev.from)} → ${this._name(ev.to)}`
          : ev.from
            ? this._name(ev.from)
            : ev.category === "policy"
              ? "Policy update"
              : "System";
      const route = createEl(this._doc, "span", "route", routeText);

      const bodyWrap = createEl(this._doc, "span", "event-body");
      const msgCls = [
        "message",
        ev.category === "denied" || ev.category === "failed" ? "denied" : "",
        ev.category === "reuse" ? "reuse" : "",
        ev.category === "finding" ? "finding" : "",
        ev.category === "policy" ? "policy" : "",
        ev.category === "lifecycle" ? "lifecycle" : "",
      ]
        .filter(Boolean)
        .join(" ");
      bodyWrap.appendChild(createEl(this._doc, "span", msgCls, ev.text));

      const outcome = createEl(
        this._doc,
        "span",
        `outcome-tag outcome-${ev.category}`,
        ev.outcome
      );

      row.append(seq, route, bodyWrap, outcome);
      row.addEventListener("click", () => this._onSelectEvent(ev.id));
      this._listEl.appendChild(row);
    }
  }
}
