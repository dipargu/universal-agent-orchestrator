/**
 * Browser bootstrap for the Universal Agent Orchestrator public web edition.
 * Mounts the real in-browser TaskEngine / PermissionEngine workbench (`BrowserWorkbenchApp`).
 */

import { BrowserWorkbenchApp } from "./web-workbench.js";

export function mountDashboard(root = document, options = {}) {
  return new BrowserWorkbenchApp({ root, ...options });
}

if (typeof document !== "undefined") {
  const boot = () => {
    if (document.getElementById("network")) {
      window.__UAO_DASHBOARD__ = mountDashboard(document);
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}
