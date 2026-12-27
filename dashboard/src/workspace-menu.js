import { createEl } from "./dom-utils.js";
import { WORKSPACE_LIMIT } from "./workspace-file.js";

export function workspaceMenu(doc, trigger, actions) {
  const dialog = createEl(doc, "dialog", "workspace-dialog");
  dialog.setAttribute("aria-label", "Workspace");
  const heading = createEl(doc, "h2", "", "Workspace");
  const status = createEl(doc, "p", "small");
  status.setAttribute("role", "status");
  const note = createEl(doc, "p", "small muted",
    "Local to this browser. Clearing site data removes your save. Exports include agents, graph layout, applied permissions, preferences and all context versions. Content may be sensitive. Keep files private. Tasks and drafts last only this session. Resetting panel layout restores default panels without modifying workspace data.");
  const message = createEl(doc, "p", "small");
  message.setAttribute("role", "alert");
  const controls = createEl(doc, "div", "workspace-actions");
  const file = createEl(doc, "input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.hidden = true;
  dialog.append(heading, status, note, message, controls, file);
  doc.body.appendChild(dialog);
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-live", "polite");

  function button(label, click) {
    const b = createEl(doc, "button", "", label);
    b.addEventListener("click", click);
    return b;
  }

  function preview(label, summary, replace) {
    message.textContent = summary + " Replace this workspace and discard session tasks and drafts?";
    const cancel = button("Cancel", () => dialog.close());
    controls.replaceChildren(cancel, button(label, () => {
      if (!actions.replace(replace)) {
        message.textContent = "Wait for the current run to finish, then try again.";
        return;
      }
      dialog.close();
    }));
    cancel.focus?.();
  }

  let attempt = 0;
  dialog.addEventListener("close", () => { attempt++; });
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = "";
    const current = ++attempt;
    try {
      if (selected.size > WORKSPACE_LIMIT) throw new Error("Workspace exceeds 1 MiB.");
      const raw = await selected.text();
      if (current !== attempt) return;
      const candidate = actions.decode(raw);
      const snap = candidate.engine.getSnapshot();
      preview("Replace workspace",
        `${snap.agents.length} agents, ${snap.directedRoutes.length} directed routes, ${snap.contexts.length} context entries. Context will be republished by you.`, candidate);
    } catch (error) {
      if (current !== attempt) return;
      message.textContent = "Import failed. " + error.message + " Current workspace unchanged.";
    }
  });

  trigger.addEventListener("click", () => {
    message.textContent = "";
    const items = [
      button("Export workspace", () => {
        try {
          const link = createEl(doc, "a");
          link.href = URL.createObjectURL(new Blob([actions.encode()], { type: "application/json" }));
          link.download = "uao-workspace.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        } catch (error) { message.textContent = "Export failed. " + error.message; }
      }),
      button("Import workspace", () => file.click()),
    ];
    if (typeof actions.resetLayout === "function") {
      items.push(
        button("Reset panel layout", () => {
          actions.resetLayout();
          dialog.close();
        })
      );
    }
    items.push(
      button("Reset workspace", () => {
        attempt++;
        preview("Confirm reset", "Restore the original example team and welcome guide.", null);
      }),
      button("Close", () => dialog.close())
    );
    controls.replaceChildren(...items);
    dialog.showModal();
  });
  return (label, detail) => {
    trigger.textContent = label ? "Workspace · " + label : "Workspace";
    trigger.title = detail;
    status.textContent = detail;
  };
}
