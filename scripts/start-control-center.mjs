#!/usr/bin/env node
// Starts the UAO local Control Center bound strictly to loopback (127.0.0.1).
// Requires `npm run build` first. Never prints authentication or CSRF tokens.
//
// Live Antigravity WSL2 smoke execution is disabled by default.
// To opt in explicitly after verifying WSL2 Ubuntu user `uaosmoke` isolation:
//   $env:UAO_ENABLE_LIVE_WSL_SMOKE = "1"; npm run control-center

import {
  DEFAULT_CONTROL_CENTER_HOST,
  DEFAULT_CONTROL_CENTER_PORT,
  createControlCenterServer,
  probeWslSmokeRuntime,
} from "../dist/index.js";

const host = process.env["UAO_CONTROL_CENTER_HOST"] ?? DEFAULT_CONTROL_CENTER_HOST;
const rawPort = process.env["UAO_CONTROL_CENTER_PORT"];
const port =
  rawPort !== undefined && rawPort.trim().length > 0
    ? Number.parseInt(rawPort, 10)
    : DEFAULT_CONTROL_CENTER_PORT;

const rawDelay = process.env["UAO_MOCK_DELAY_MS"];
const mockDelayMs =
  rawDelay !== undefined && rawDelay.trim().length > 0
    ? Number.parseInt(rawDelay, 10)
    : 350;

const liveSmokeBridgeEnabled =
  process.env["UAO_ENABLE_LIVE_WSL_SMOKE"] === "1";

let wslRuntimeProbe;
if (liveSmokeBridgeEnabled) {
  console.log("Probing isolated WSL2 Ubuntu (uaosmoke) prerequisites (read-only, no inference)...");
  try {
    wslRuntimeProbe = await probeWslSmokeRuntime();
  } catch {
    wslRuntimeProbe = Object.freeze({
      available: false,
      checkedAt: new Date().toISOString(),
      reason: "WSL2 runtime probe failed unexpectedly.",
      checks: Object.freeze({
        wslBinaryPresent: false,
        userIsUaosmoke: false,
        notRoot: false,
        runtimeDirPresent: false,
        smokeScriptPresent: false,
        agyExecutablePresent: false,
        windowsDrivesUnmounted: false,
        wslInteropDisabled: false,
      }),
    });
  }
  console.log(
    `WSL2 runtime probe: ${wslRuntimeProbe.available === true ? "AVAILABLE" : "UNAVAILABLE"} — ${wslRuntimeProbe.reason}`,
  );
}

const server = createControlCenterServer({
  host,
  port,
  mockDelayMs,
  liveSmokeBridgeEnabled,
  ...(liveSmokeBridgeEnabled ? { probeWslRuntime: probeWslSmokeRuntime } : {}),
  ...(wslRuntimeProbe !== undefined ? { wslRuntimeProbe } : {}),
});

const addr = await server.start();
console.log(`UAO Control Center (LOCAL mode) listening on ${addr.url}`);
console.log("Mode: LOCAL (real TaskEngine + PermissionEngine + MockProvider [simulated])");
if (liveSmokeBridgeEnabled) {
  console.log(
    wslRuntimeProbe?.available === true
      ? "Live Antigravity WSL2 smoke: ENABLED (opt-in; requires per-execution confirmation in dashboard)"
      : "Live Antigravity WSL2 smoke: OPT-IN REQUESTED BUT RUNTIME UNAVAILABLE",
  );
} else {
  console.log(
    "Live Antigravity WSL2 smoke: DISABLED by default (set UAO_ENABLE_LIVE_WSL_SMOKE=1 to opt in)",
  );
}
console.log("Press Ctrl+C to stop.");

const shutdown = async () => {
  await server.stop();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
