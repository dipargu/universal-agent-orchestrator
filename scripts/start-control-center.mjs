#!/usr/bin/env node
// Starts the UAO local Control Center bound strictly to loopback (127.0.0.1).
// Requires `npm run build` first. Never prints authentication or CSRF tokens.

import {
  DEFAULT_CONTROL_CENTER_HOST,
  DEFAULT_CONTROL_CENTER_PORT,
  createControlCenterServer,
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

const server = createControlCenterServer({
  host,
  port,
  mockDelayMs,
});

const addr = await server.start();
console.log(`UAO Control Center (LOCAL mode) listening on ${addr.url}`);
console.log("Mode: LOCAL (real TaskEngine + PermissionEngine + MockProvider [simulated])");
console.log("Live Antigravity smoke: disabled by default (requires isolated WSL2 uaosmoke boundary)");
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
