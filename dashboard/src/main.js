/**
 * Browser bootstrap for the Universal Agent Orchestrator dashboard.
 * Wires the local SimulatedDataSource to DashboardController.
 */

import { DashboardController } from "./controller.js";

export function mountDashboard(root = document, options = {}) {
  return new DashboardController({ root, ...options });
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
