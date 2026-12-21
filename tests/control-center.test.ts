import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { describe, it } from "node:test";

import {
  LIVE_SMOKE_CONFIRMATION_PHRASE,
  LOCAL_OPERATOR_SUBJECT,
  LOCAL_SYSTEM_SUBJECT,
  MAX_REQUEST_BYTES,
  MockProvider,
  PermissionEngine,
  TaskEngine,
  createControlCenterServer,
  type ControlCenterStateResponse,
} from "../src/index.js";

interface RawHttpResponse {
  readonly statusCode: number;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: string;
}

function sendRawRequest(options: {
  port: number;
  method: string;
  path: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: options.port,
        method: options.method,
        path: options.path,
        headers: options.headers ?? {},
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

async function waitForTaskStatus(
  port: number,
  authHeaders: Readonly<Record<string, string>>,
  taskId: string,
  expectedStatus: string,
  timeoutMs = 3_000,
): Promise<ControlCenterStateResponse> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await sendRawRequest({
      port,
      method: "GET",
      path: "/api/state",
      headers: {
        Host: `127.0.0.1:${port}`,
        Authorization: authHeaders["Authorization"]!,
      },
    });
    assert.equal(res.statusCode, 200);
    const state = JSON.parse(res.body) as ControlCenterStateResponse;
    const match = state.tasks.find((t) => t.task.id === taskId);
    if (match && match.task.status === expectedStatus) {
      return state;
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`Timed out waiting for task ${taskId} to reach ${expectedStatus}`);
}

describe("Local Control Center — TaskEngine lifecycle & telemetry", () => {
  it("runs a deterministic MockProvider task end-to-end through real TaskEngine with honest simulated telemetry", async () => {
    const server = createControlCenterServer({ port: 0, mockDelayMs: 25 });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      // Initial state exposes registered providers & agents from TaskEngine.
      const initRes = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(initRes.statusCode, 200);
      assert.equal(initRes.headers["access-control-allow-origin"], undefined);
      const initState = JSON.parse(initRes.body) as ControlCenterStateResponse;
      assert.equal(initState.mode, "local");
      assert.equal(initState.providers.length, 1);
      assert.equal(initState.providers[0]?.id, "mock-local");
      assert.equal(initState.providers[0]?.provenance, "simulated");
      assert.equal(initState.agents.length, 4);

      // Create & queue task without autoStart.
      const createRes = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Origin: `http://127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: "frontend",
          description: "Verify local control center vertical slice",
          priority: "high",
          autoStart: false,
        }),
      });
      assert.equal(createRes.statusCode, 201);
      const created = JSON.parse(createRes.body) as { task: { id: string; status: string } };
      assert.equal(created.task.status, "queued");

      // Start execution.
      const startRes = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${created.task.id}/start`,
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Origin: `http://127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.ok(startRes.statusCode === 200 || startRes.statusCode === 202);

      // Wait for real completion and inspect telemetry & events.
      const finalState = await waitForTaskStatus(
        addr.port,
        auth,
        created.task.id,
        "succeeded",
      );
      const taskEntry = finalState.tasks.find((t) => t.task.id === created.task.id);
      assert.ok(taskEntry);
      assert.equal(taskEntry.result?.status, "succeeded");
      assert.equal(taskEntry.result?.output, `mock:${created.task.id}:frontend`);
      assert.equal(taskEntry.telemetry?.simulated, true);
      assert.equal(typeof taskEntry.telemetry?.executionMs, "number");
      assert.equal(taskEntry.telemetry?.activityMs, "unknown");
      assert.equal(taskEntry.telemetry?.cost, "unknown");
      assert.equal(taskEntry.telemetry?.quota, "unknown");
      assert.equal(finalState.metrics.includesSimulations, true);

      const eventTypes = finalState.events
        .filter((e) => e.taskId === created.task.id)
        .map((e) => e.type);
      assert.deepEqual(eventTypes, [
        "task.created",
        "task.queued",
        "task.started",
        "task.succeeded",
      ]);
    } finally {
      await server.stop();
    }
  });

  it("cancels an active running task through authorized TaskEngine.cancelTask", async () => {
    const server = createControlCenterServer({ port: 0, mockDelayMs: 500 });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      const createRes = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: "backend",
          description: "Long task to cancel",
          autoStart: true,
        }),
      });
      assert.equal(createRes.statusCode, 201);
      const { task } = JSON.parse(createRes.body) as { task: { id: string } };

      const cancelRes = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${task.id}/cancel`,
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(cancelRes.statusCode, 200);
      const cancelBody = JSON.parse(cancelRes.body) as { task: { status: string } };
      assert.equal(cancelBody.task.status, "cancelled");

      const state = await waitForTaskStatus(addr.port, auth, task.id, "cancelled");
      const eventTypes = state.events
        .filter((e) => e.taskId === task.id)
        .map((e) => e.type);
      assert.ok(eventTypes.includes("task.cancelled"));
      assert.ok(!eventTypes.includes("task.succeeded"));
    } finally {
      await server.stop();
    }
  });
});

describe("Local Control Center — Security & permission boundaries", () => {
  it("refuses to bind to non-loopback hosts", () => {
    assert.throws(
      () => createControlCenterServer({ host: "0.0.0.0", port: 0 }),
      /loopback/i,
    );
    assert.throws(
      () => createControlCenterServer({ host: "::", port: 0 }),
      /loopback/i,
    );
  });

  it("enforces authentication, CSRF, Host, Origin, Sec-Fetch-Site, and payload size limits", async () => {
    const server = createControlCenterServer({ port: 0, mockDelayMs: 0 });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      // Missing Authorization header -> 401
      const noAuth = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: { Host: `127.0.0.1:${addr.port}` },
      });
      assert.equal(noAuth.statusCode, 401);

      // Wrong Authorization token -> 401
      const badAuth = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: "Bearer wrong-token",
        },
      });
      assert.equal(badAuth.statusCode, 401);

      // Invalid Host header (DNS rebinding) -> 403
      const badHost = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: "evil.example.com",
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(badHost.statusCode, 403);

      // Foreign Origin header -> 403
      const badOrigin = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Origin: "https://evil.example.com",
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(badOrigin.statusCode, 403);

      // Cross-site Sec-Fetch-Site -> 403
      const crossSite = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          "Sec-Fetch-Site": "cross-site",
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(crossSite.statusCode, 403);

      // Missing CSRF token on POST -> 403
      const noCsrf = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ agentId: "design", description: "test" }),
      });
      assert.equal(noCsrf.statusCode, 403);

      // Client-supplied Subject identity rejected -> 400
      const spoofedSubject = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: "design",
          description: "attempt subject spoof",
          subject: { id: "system:admin", kind: "system" },
        }),
      });
      assert.equal(spoofedSubject.statusCode, 400);
      assert.ok(spoofedSubject.body.includes("untrusted_subject_rejected"));

      // Oversized payload -> 413
      const huge = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: "design",
          description: "x".repeat(MAX_REQUEST_BYTES + 100),
        }),
      });
      assert.equal(huge.statusCode, 413);

      // Path traversal attempt on static assets -> 404
      const traversal = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/src/../../package.json",
        headers: { Host: `127.0.0.1:${addr.port}` },
      });
      assert.equal(traversal.statusCode, 404);
    } finally {
      await server.stop();
    }
  });

  it("enforces PermissionEngine denials without bypassing authorization", async () => {
    const permissions = new PermissionEngine({
      policies: [
        {
          id: "allow-bootstrap",
          effect: "allow",
          subjects: [LOCAL_SYSTEM_SUBJECT.id],
          actions: ["provider.register", "agent.register"],
          resources: ["provider:*", "agent:*"],
        },
        {
          id: "allow-readonly-operator",
          effect: "allow",
          subjects: [LOCAL_OPERATOR_SUBJECT.id],
          actions: [
            "agent.list",
            "agent.read",
            "provider.list",
            "provider.read",
            "task.list",
            "task.read",
            "result.read",
            "system.read",
            "telemetry.task",
            "telemetry.agent",
            "telemetry.aggregate",
            "event.subscribe",
          ],
          resources: ["*"],
        },
      ],
    });
    const engine = new TaskEngine({ permissions });
    const mock = new MockProvider({ id: "mock-ro", name: "Mock RO" });
    engine.registerProvider(LOCAL_SYSTEM_SUBJECT, mock, { provenance: "simulated" });
    engine.registerAgent(LOCAL_SYSTEM_SUBJECT, {
      id: "design",
      name: "Designer",
      providerId: mock.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    const server = createControlCenterServer({
      port: 0,
      engine,
      operatorSubject: LOCAL_OPERATOR_SUBJECT,
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      const readRes = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(readRes.statusCode, 200);

      const createDenied = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ agentId: "design", description: "should fail" }),
      });
      assert.equal(createDenied.statusCode, 403);
      assert.ok(createDenied.body.includes("permission_denied"));
    } finally {
      await server.stop();
    }
  });

  it("blocks live smoke on win32 and requires explicit host flag + per-request confirmation on Linux", async () => {
    // 1. Native Windows is always blocked even if liveSmokeEnabled is true.
    const winServer = createControlCenterServer({
      port: 0,
      platform: "win32",
      liveSmokeEnabled: true,
      liveSmokeRunner: async () => ({ ok: true, report: { status: "succeeded" } }),
    });
    const winAddr = await winServer.start();
    const winAuth = winServer.getAuthHeaders();

    try {
      const res = await sendRawRequest({
        port: winAddr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: {
          Host: `127.0.0.1:${winAddr.port}`,
          Authorization: winAuth["Authorization"]!,
          "X-UAO-CSRF": winAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        }),
      });
      assert.equal(res.statusCode, 403);
      assert.ok(res.body.includes("windows_isolation_blocked"));
    } finally {
      await winServer.stop();
    }

    // 2. Linux with liveSmokeEnabled: true requires exact confirmation and runs injected offline runner.
    let runnerCalled = 0;
    const linuxServer = createControlCenterServer({
      port: 0,
      platform: "linux",
      liveSmokeEnabled: true,
      liveSmokeRunner: async () => {
        runnerCalled += 1;
        return { ok: true, report: { status: "succeeded", exactMatch: true } };
      },
    });
    const linuxAddr = await linuxServer.start();
    const linuxAuth = linuxServer.getAuthHeaders();

    try {
      const missingConfirm = await sendRawRequest({
        port: linuxAddr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: {
          Host: `127.0.0.1:${linuxAddr.port}`,
          Authorization: linuxAuth["Authorization"]!,
          "X-UAO-CSRF": linuxAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ authorizeLiveExecution: true, confirmation: "WRONG" }),
      });
      assert.equal(missingConfirm.statusCode, 403);
      assert.equal(runnerCalled, 0);

      const okRes = await sendRawRequest({
        port: linuxAddr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: {
          Host: `127.0.0.1:${linuxAddr.port}`,
          Authorization: linuxAuth["Authorization"]!,
          "X-UAO-CSRF": linuxAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        }),
      });
      assert.equal(okRes.statusCode, 200);
      assert.equal(runnerCalled, 1);
    } finally {
      await linuxServer.stop();
    }
  });

  it("keeps standalone demo completely separated from the local control center backend", async () => {
    const server = createControlCenterServer({ port: 0, mockDelayMs: 0 });
    const addr = await server.start();

    try {
      const indexRes = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/",
        headers: { Host: `127.0.0.1:${addr.port}` },
      });
      assert.equal(indexRes.statusCode, 200);
      assert.equal(indexRes.headers["cache-control"], "no-store");
      assert.ok(indexRes.body.includes('id="uao-local-config"'));
      assert.ok(indexRes.body.includes('./src/local-main.js'));

      // Static public demo must NEVER contain local config, local-main, or /api/ references.
      const demoHtml = readFileSync(
        path.resolve(process.cwd(), "demo", "index.html"),
        "utf8",
      );
      const demoBundle = readFileSync(
        path.resolve(process.cwd(), "demo", "demo-bundle.js"),
        "utf8",
      );
      assert.equal(demoHtml.includes("uao-local-config"), false);
      assert.equal(demoHtml.includes("local-main.js"), false);
      assert.equal(demoBundle.includes("/api/state"), false);
      assert.equal(demoBundle.includes("CoreDataSource"), false);
    } finally {
      await server.stop();
    }
  });
});
