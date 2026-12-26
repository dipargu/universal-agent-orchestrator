/**
 * Interactive directed Permissions Matrix view.
 *
 * Rows = senders, columns = receivers. Each non-diagonal cell controls exactly
 * one directed permission (changing A -> B never alters B -> A). Supports editing
 * initially denied routes to create new connections, with staged Apply / Cancel
 * and required orchestrator protection.
 */

import { getPairDefinition } from "./model.js";
import { createEl } from "./dom-utils.js";

export class MatrixView {
  /**
   * @param {{
   *   containerEl: HTMLElement,
   *   toolbarEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onToggleCell: (from: string, to: string, nextAllowed: boolean) => void,
   *   onInspectPair: (connectionId: string) => void,
   *   onApplyPending: (pauseFirst: boolean) => void,
   *   onCancelPending: () => void,
   *   onResetPermissions: () => void,
   * }} options
   */
  constructor(options) {
    this._container = options.containerEl;
    this._toolbar = options.toolbarEl;
    this._doc = options.containerEl.ownerDocument || document;
    this._agents = options.agents;
    this._onToggleCell = options.onToggleCell;
    this._onInspectPair = options.onInspectPair;
    this._onApplyPending = options.onApplyPending;
    this._onCancelPending = options.onCancelPending;
    this._onResetPermissions = options.onResetPermissions;
  }

  setAgents(agents) {
    this._agents = agents;
  }

  render({ policyStore, snapshot }) {
    this._renderToolbar(policyStore, snapshot);
    this._container.replaceChildren();

    const table = createEl(this._doc, "table");
    const thead = createEl(this._doc, "thead");
    const headRow = createEl(this._doc, "tr");
    headRow.appendChild(createEl(this._doc, "th", "", "Sender ↓ / Receiver →"));
    for (const colAgent of this._agents) {
      headRow.appendChild(createEl(this._doc, "th", "", colAgent.name));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = createEl(this._doc, "tbody");
    for (const rowAgent of this._agents) {
      const tr = createEl(this._doc, "tr");
      tr.appendChild(createEl(this._doc, "th", "", rowAgent.name));

      for (const colAgent of this._agents) {
        const td = createEl(this._doc, "td");
        if (rowAgent.id === colAgent.id) {
          const diag = createEl(this._doc, "span", "diagonal", "—");
          diag.setAttribute("aria-label", `${rowAgent.name} cannot send to itself`);
          td.appendChild(diag);
        } else {
          const allowed = policyStore.getStagedCanSend(rowAgent.id, colAgent.id);
          const staged = policyStore.isRouteStaged(rowAgent.id, colAgent.id);
          const required = policyStore.isRequiredRoute(rowAgent.id, colAgent.id);
          const pair = policyStore.getConnectionForPair(rowAgent.id, colAgent.id);

          const btnCls = [
            "matrix-cell-btn",
            allowed ? "allowed" : "blocked",
            staged ? "is-pending" : "",
            required ? "is-required" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const btn = createEl(this._doc, "button", btnCls, allowed ? "→" : "×");
          btn.type = "button";
          btn.id = "matrix-" + rowAgent.id + "-to-" + colAgent.id;
          btn.setAttribute("data-from", rowAgent.id);
          btn.setAttribute("data-to", colAgent.id);
          btn.setAttribute("aria-pressed", String(allowed));

          const statusDesc = allowed ? "allowed" : "denied";
          const suffix = required
            ? " (required orchestrator route)"
            : staged
              ? " (pending confirmation)"
              : " — click to toggle";
          const aria = `${rowAgent.name} to ${colAgent.name}: ${statusDesc}${suffix}`;
          btn.title = aria;
          btn.setAttribute("aria-label", aria);

          if (required) {
            btn.setAttribute("aria-disabled", "true");
            btn.addEventListener("click", () => {
              if (pair) this._onInspectPair(pair.id);
            });
          } else {
            btn.addEventListener("click", () => {
              this._onToggleCell(rowAgent.id, colAgent.id, !allowed);
              if (pair) this._onInspectPair(pair.id);
            });
          }

          td.appendChild(btn);
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    this._container.appendChild(table);
  }

  _renderToolbar(policyStore, snapshot) {
    this._toolbar.replaceChildren();
    const pending = policyStore.getPendingChanges();
    const isRunning = snapshot.status === "Running";

    const left = createEl(
      this._doc,
      "span",
      "small muted",
      pending.length > 0
        ? `${pending.length} pending route change${pending.length === 1 ? "" : "s"} (policy v${policyStore.revision} simulated)`
        : `${policyStore.getDirectedPermissionCount()} directed routes allowed · Policy v${policyStore.revision} (simulated)`
    );

    const actions = createEl(this._doc, "div", "matrix-actions");
    if (pending.length > 0) {
      const applyBtn = createEl(
        this._doc,
        "button",
        "primary",
        isRunning ? "Pause & Apply" : "Apply changes"
      );
      applyBtn.type = "button";
      applyBtn.id = "matrixApplyBtn";
      applyBtn.addEventListener("click", () => this._onApplyPending(isRunning));

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "matrixCancelBtn";
      cancelBtn.addEventListener("click", () => this._onCancelPending());

      actions.append(applyBtn, cancelBtn);
    }

    const resetBtn = createEl(this._doc, "button", "btn-subtle", "Reset defaults");
    resetBtn.type = "button";
    resetBtn.id = "matrixResetBtn";
    resetBtn.title = "Restore the default routes for this workspace";
    resetBtn.addEventListener("click", () => this._onResetPermissions());
    actions.appendChild(resetBtn);

    this._toolbar.append(left, actions);
  }
}
