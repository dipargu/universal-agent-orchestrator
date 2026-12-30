import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import { describe, it } from "node:test";

import {
  AntigravityWslSmokeProvider,
  LIVE_SMOKE_AGENT_ID,
  LIVE_SMOKE_CONFIRMATION_PHRASE,
  LOCAL_OPERATOR_SUBJECT,
  LOCAL_SYSTEM_SUBJECT,
  MAX_REQUEST_BYTES,
  MockProvider,
  PermissionEngine,
  TaskEngine,
  createControlCenterServer,
  createDefaultOperatorPolicies,
  type ControlCenterStateResponse,
  type WslSpawnFn,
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
      liveSmokeRunner: async () => ({
        ok: true,
        report: { status: "succeeded", processSettled: true },
      }),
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
        return {
          ok: true,
          report: { status: "succeeded", exactMatch: true, processSettled: true },
        };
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

      const okPrepare = await sendRawRequest({
        port: linuxAddr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${linuxAddr.port}`,
          Authorization: linuxAuth["Authorization"]!,
          "X-UAO-CSRF": linuxAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(okPrepare.statusCode, 200);
      const { confirmationToken } = JSON.parse(okPrepare.body) as {
        confirmationToken: string;
      };
      assert.ok(typeof confirmationToken === "string" && confirmationToken.length > 0);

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
          confirmationToken,
        }),
      });
      assert.ok(okRes.statusCode === 200 || okRes.statusCode === 202);
      assert.equal(runnerCalled, 1);

      // Reusing the same confirmationToken must be rejected (non-reusable).
      const replayRes = await sendRawRequest({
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
          confirmationToken,
        }),
      });
      assert.equal(replayRes.statusCode, 403);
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

function createFakeWslChild(options: {
  readonly stdout?: string;
  readonly exitCode?: number;
  readonly delayMs?: number;
  readonly hangUntilKilled?: boolean;
}): ChildProcess {
  const proc = new EventEmitter() as ChildProcess & {
    killed: boolean;
    kill: (sig?: NodeJS.Signals | number) => boolean;
  };
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  Object.defineProperty(proc, "pid", { value: 9001, configurable: true });
  Object.defineProperty(proc, "stdout", { value: stdout, configurable: true });
  Object.defineProperty(proc, "stderr", { value: stderr, configurable: true });
  proc.killed = false;
  let closed = false;
  const finish = (code: number | null, sig: NodeJS.Signals | null) => {
    if (closed) return;
    closed = true;
    stdout.end();
    stderr.end();
    proc.emit("close", code, sig);
  };
  proc.kill = (sig?: NodeJS.Signals | number) => {
    proc.killed = true;
    setImmediate(() => finish(null, typeof sig === "string" ? sig : "SIGTERM"));
    return true;
  };
  if (!options.hangUntilKilled) {
    setTimeout(() => {
      if (closed) return;
      if (options.stdout) stdout.write(options.stdout);
      finish(options.exitCode ?? 0, null);
    }, options.delayMs ?? 15);
  }
  return proc;
}

describe("Local Control Center — 0.7-B audit regressions & live WSL2 bridge", () => {
  it("Audit A: bounds UTF-8 + JSON-escaped previews, preserves full TaskEngine output, and retains the active task under tight response byte limits", async () => {
    const permissions = new PermissionEngine({
      policies: createDefaultOperatorPolicies(),
    });
    const engine = new TaskEngine({ permissions });
    // Produce multi-byte UTF-8 emoji + JSON-escaped quotes/backslashes/newlines.
    const hugeUtf8Output = '😀"\\\n'.repeat(2_000);
    const bigProvider = new MockProvider({
      id: "mock-big",
      name: "Mock Big Output",
      defaultResponse: {
        kind: "success",
        output: hugeUtf8Output,
        delayMs: 0,
      },
    });
    const slowProvider = new MockProvider({
      id: "mock-slow",
      name: "Mock Slow",
      defaultResponse: {
        kind: "success",
        delayMs: 600,
        respectAbort: true,
      },
    });
    engine.registerProvider(LOCAL_SYSTEM_SUBJECT, bigProvider, { provenance: "simulated" });
    engine.registerProvider(LOCAL_SYSTEM_SUBJECT, slowProvider, { provenance: "simulated" });
    engine.registerAgent(LOCAL_SYSTEM_SUBJECT, {
      id: "big-agent",
      name: "Big",
      providerId: bigProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });
    engine.registerAgent(LOCAL_SYSTEM_SUBJECT, {
      id: "slow-agent",
      name: "Slow",
      providerId: slowProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    const maxResponseBytes = 8_000;
    const server = createControlCenterServer({
      port: 0,
      engine,
      maxResponseBytes,
      maxTaskPreviewBytes: 512,
      providerProvenance: new Map([
        [bigProvider.id, "simulated"],
        [slowProvider.id, "simulated"],
      ]),
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      // Create several completed tasks with huge UTF-8 + escaped outputs.
      const completedIds: string[] = [];
      for (let i = 0; i < 6; i++) {
        const res = await sendRawRequest({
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
            agentId: "big-agent",
            description: `Big task ${i}`,
            autoStart: true,
          }),
        });
        assert.equal(res.statusCode, 201);
        const body = JSON.parse(res.body) as { task: { id: string } };
        completedIds.push(body.task.id);
        await waitForTaskStatus(addr.port, auth, body.task.id, "succeeded");
      }

      // Start a slow active task.
      const activeRes = await sendRawRequest({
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
          agentId: "slow-agent",
          description: "Currently running active task",
          autoStart: true,
        }),
      });
      assert.equal(activeRes.statusCode, 201);
      const activeTaskId = (JSON.parse(activeRes.body) as { task: { id: string } }).task.id;

      // GET /api/state MUST succeed (200), stay strictly <= maxResponseBytes UTF-8,
      // indicate previewTruncated, keep activeTaskId, and preserve full output in TaskEngine.
      const stateRes = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(stateRes.statusCode, 200);
      assert.ok(Buffer.byteLength(stateRes.body, "utf8") <= maxResponseBytes);

      const state = JSON.parse(stateRes.body) as ControlCenterStateResponse;
      assert.ok(
        state.tasks.some((t) => t.task.id === activeTaskId),
        "Active running task must always be retained in bounded state response",
      );
      const anyTruncated = state.tasks.find((t) => t.previewTruncated === true);
      if (anyTruncated) {
        assert.ok(
          Buffer.byteLength(JSON.stringify(anyTruncated.result?.output ?? ""), "utf8") <= 512,
        );
      }
      // Full result MUST still be preserved untouched in TaskEngine.
      const fullResult = engine.getResult(LOCAL_OPERATOR_SUBJECT, completedIds[0]!);
      assert.equal(fullResult?.output, hugeUtf8Output);

      // Cleanly cancel the active task before stopping.
      await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${activeTaskId}/cancel`,
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
    } finally {
      await server.stop();
    }
  });

  it("Audit B: rejects autoStart while busy BEFORE creating a task so no duplicate queued tasks leak", async () => {
    const server = createControlCenterServer({ port: 0, mockDelayMs: 400 });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      const first = await sendRawRequest({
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
          agentId: "frontend",
          description: "First running task",
          autoStart: true,
        }),
      });
      assert.equal(first.statusCode, 201);
      const firstId = (JSON.parse(first.body) as { task: { id: string } }).task.id;

      // Attempt autoStart while busy -> 409 engine_busy, and ZERO new tasks created!
      const second = await sendRawRequest({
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
          description: "Should not be silently created",
          autoStart: true,
        }),
      });
      assert.equal(second.statusCode, 409);
      assert.ok(second.body.includes("engine_busy"));
      assert.equal(server.engine.taskRegistry.list(LOCAL_OPERATOR_SUBJECT).length, 1);

      // Explicit Queue task (autoStart: false) while busy still succeeds cleanly.
      const queued = await sendRawRequest({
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
          description: "Explicitly queued task",
          autoStart: false,
        }),
      });
      assert.equal(queued.statusCode, 201);
      assert.equal(server.engine.taskRegistry.list(LOCAL_OPERATOR_SUBJECT).length, 2);

      await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${firstId}/cancel`,
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
    } finally {
      await server.stop();
    }
  });

  it("Audit C + Live WSL2 bridge: routes live smoke through TaskEngine single-slot, blocks bypass via /api/tasks, and prevents conflicts", async () => {
    let wslSpawnCount = 0;
    const spawnFn: WslSpawnFn = () => {
      wslSpawnCount += 1;
      return createFakeWslChild({
        stdout: JSON.stringify({
          status: "succeeded",
          exactMatch: true,
          normalCompletion: true,
          outputLength: 10,
          stopReason: "end_turn",
          errorCode: null,
          processSettled: true,
          unsettledShutdown: false,
          executionPhase: "idle",
          providerSettled: true,
          orphanedExecutions: 0,
          deniedPermissionRequests: 0,
          rejectedUnsupportedRequests: 0,
          tempDirCleaned: true,
          tempDirPreserved: false,
          telemetry: {
            simulated: false,
            executionMs: 8230.99,
            usage: "unknown",
            usageSource: "unknown",
            cost: "unknown",
            quota: "unknown",
          },
        }),
        exitCode: 0,
        delayMs: 80,
      });
    };

    const wslProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn,
      skipExecutableAccessCheck: true,
    });

    const server = createControlCenterServer({
      port: 0,
      platform: "win32",
      mockDelayMs: 300,
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: wslProvider,
      wslRuntimeProbe: {
        available: true,
        checkedAt: "2026-12-21T18:00:00.000Z",
        reason: "Isolated WSL2 uaosmoke runtime verified.",
        checks: {
          wslBinaryPresent: true,
          userIsUaosmoke: true,
          notRoot: true,
          runtimeDirPresent: true,
          smokeScriptPresent: true,
          agyExecutablePresent: true,
          windowsDrivesUnmounted: true,
          wslInteropDisabled: true,
        },
      },
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      // 1. Ordinary /api/tasks MUST NOT bypass live authorization to invoke the live agent.
      const bypassAttempt = await sendRawRequest({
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
          agentId: LIVE_SMOKE_AGENT_ID,
          description: "Reply with exactly: UAO_ACP_OK",
          autoStart: true,
        }),
      });
      assert.equal(bypassAttempt.statusCode, 403);
      assert.ok(bypassAttempt.body.includes("live_authorization_required"));
      assert.equal(wslSpawnCount, 0);

      // 2. While a local MockProvider task is running, live smoke preparation is blocked (409).
      const localTask = await sendRawRequest({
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
          description: "Local task occupying single slot",
          autoStart: true,
        }),
      });
      assert.equal(localTask.statusCode, 201);
      const localId = (JSON.parse(localTask.body) as { task: { id: string } }).task.id;

      const blockedPrepare = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(blockedPrepare.statusCode, 409);

      // Wait for local task to finish.
      await waitForTaskStatus(addr.port, auth, localId, "succeeded");

      // 3. Prepare and authorize 1 live WSL2 execution.
      const prep = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(prep.statusCode, 200);
      const { confirmationToken } = JSON.parse(prep.body) as {
        confirmationToken: string;
      };

      const liveStart = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
          confirmationToken,
        }),
      });
      assert.equal(liveStart.statusCode, 202);
      const liveTaskId = (JSON.parse(liveStart.body) as { task: { id: string } }).task.id;

      // Duplicate submission while running is rejected.
      const dupPrep = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(dupPrep.statusCode, 409);

      // Wait for live task completion and verify provenance + bridge/Linux metrics.
      const finalState = await waitForTaskStatus(addr.port, auth, liveTaskId, "succeeded");
      assert.equal(wslSpawnCount, 1);

      const liveView = finalState.tasks.find((t) => t.task.id === liveTaskId);
      const localView = finalState.tasks.find((t) => t.task.id === localId);
      assert.ok(liveView && localView);
      assert.equal(liveView.result?.output, "UAO_ACP_OK");
      assert.equal(liveView.telemetry?.simulated, false);
      assert.equal(localView.telemetry?.simulated, true);
      assert.equal(liveView.liveExecution?.linuxExecutionMs, 8230.99);
      assert.equal(liveView.liveExecution?.linuxProcessSettled, true);
      assert.equal(liveView.liveExecution?.settlementEvidence, "linux_report");
      assert.equal(typeof liveView.liveExecution?.bridgeDurationMs, "number");
    } finally {
      await server.stop();
    }
  });
});

function createPositiveWslProbe(): {
  readonly available: true;
  readonly checkedAt: string;
  readonly reason: string;
  readonly checks: {
    readonly wslBinaryPresent: true;
    readonly userIsUaosmoke: true;
    readonly notRoot: true;
    readonly runtimeDirPresent: true;
    readonly smokeScriptPresent: true;
    readonly agyExecutablePresent: true;
    readonly windowsDrivesUnmounted: true;
    readonly wslInteropDisabled: true;
  };
} {
  return {
    available: true,
    checkedAt: "2026-12-21T18:00:00.000Z",
    reason: "Isolated WSL2 uaosmoke runtime verified.",
    checks: {
      wslBinaryPresent: true,
      userIsUaosmoke: true,
      notRoot: true,
      runtimeDirPresent: true,
      smokeScriptPresent: true,
      agyExecutablePresent: true,
      windowsDrivesUnmounted: true,
      wslInteropDisabled: true,
    },
  };
}

describe("Local Control Center — 0.7-B-R targeted remediation regressions (B2, B3, B4)", () => {
  it("B2 regression: blocks recovery while live settlement is unconfirmed, preserves containment after external TaskEngine recovery, and preserves generic recovery for unrelated providers", async () => {
    let wslSpawnCount = 0;
    const hangingWslProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      timeoutMs: 1_000,
      spawnFn: () => {
        wslSpawnCount += 1;
        return createFakeWslChild({ hangUntilKilled: true });
      },
      verifyLinuxSettlement: async () => false,
      skipExecutableAccessCheck: true,
    });

    const policies = [
      ...createDefaultOperatorPolicies(),
      {
        id: "allow-operator-recover",
        effect: "allow" as const,
        subjects: [LOCAL_OPERATOR_SUBJECT.id],
        actions: ["system.recover"],
        resources: ["system:execution"],
      },
    ];
    const permissions = new PermissionEngine({ policies });
    const engine = new TaskEngine({ permissions, executionTimeoutMs: 60 });
    const mock = new MockProvider({
      id: "mock-local",
      name: "Mock Local",
      defaultResponse: { kind: "success", delayMs: 5 },
    });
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
      platform: "win32",
      engine,
      providerProvenance: new Map([[mock.id, "simulated"]]),
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: hangingWslProvider,
      wslRuntimeProbe: createPositiveWslProbe(),
      liveSmokeTimeoutMs: 60,
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      // Queue an ordinary task beforehand to verify it cannot start while live execution is unsettled.
      const queuedOrdinaryRes = await sendRawRequest({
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
          description: "Ordinary queued task",
          autoStart: false,
        }),
      });
      assert.equal(queuedOrdinaryRes.statusCode, 201);
      const ordinaryTaskId = (
        JSON.parse(queuedOrdinaryRes.body) as { task: { id: string } }
      ).task.id;

      // Prepare and start a live WSL execution that hangs and times out unsettled.
      const prep = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(prep.statusCode, 200);
      const { confirmationToken } = JSON.parse(prep.body) as {
        confirmationToken: string;
      };

      const startLive = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
          confirmationToken,
        }),
      });
      assert.equal(startLive.statusCode, 202);
      const liveTaskId = (
        JSON.parse(startLive.body) as { task: { id: string } }
      ).task.id;

      // Wait for timeout -> task fails, TaskEngine drains, provider remains unsettled.
      await waitForTaskStatus(addr.port, auth, liveTaskId, "failed");
      await new Promise((r) => setTimeout(r, 30));

      assert.equal(hangingWslProvider.containmentState.unsettled, true);

      // 1. Recovery via Control Center MUST be rejected while live settlement is unconfirmed.
      const recoverRes = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/execution/recover",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(recoverRes.statusCode, 409);
      assert.ok(recoverRes.body.includes("live_settlement_unconfirmed"));

      // 2. Even if TaskEngine's generic recovery releases its logical slot directly,
      // containment MUST still hold across capability, prepare, execute, and ordinary task starts.
      engine.recoverExecutionSlot(LOCAL_OPERATOR_SUBJECT);
      assert.equal(engine.getExecutionState(LOCAL_OPERATOR_SUBJECT).phase, "idle");

      const stateRes = await sendRawRequest({
        port: addr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
        },
      });
      assert.equal(stateRes.statusCode, 200);
      const state = JSON.parse(stateRes.body) as ControlCenterStateResponse;
      assert.equal(state.liveCapability.available, false);

      const prepBlocked = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(prepBlocked.statusCode, 409);
      assert.ok(prepBlocked.body.includes("live_execution_unsettled"));

      // Ordinary autoStart and ordinary task start are also blocked while live execution is unresolved.
      const ordinaryAutoStart = await sendRawRequest({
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
          description: "Should not conflict with unresolved live execution",
          autoStart: true,
        }),
      });
      assert.equal(ordinaryAutoStart.statusCode, 409);
      assert.ok(ordinaryAutoStart.body.includes("live_execution_unsettled"));

      const ordinaryStart = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${ordinaryTaskId}/start`,
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(ordinaryStart.statusCode, 409);
      assert.ok(ordinaryStart.body.includes("live_execution_unsettled"));
      assert.equal(wslSpawnCount, 1);
    } finally {
      await server.stop();
    }

    // 3. Unrelated non-live provider recovery through /api/execution/recover still works.
    const simPolicies = [
      ...createDefaultOperatorPolicies(),
      {
        id: "allow-operator-recover-sim",
        effect: "allow" as const,
        subjects: [LOCAL_OPERATOR_SUBJECT.id],
        actions: ["system.recover"],
        resources: ["system:execution"],
      },
    ];
    const simEngine = new TaskEngine({
      permissions: new PermissionEngine({ policies: simPolicies }),
      executionTimeoutMs: 50,
    });
    const hangingMock = {
      id: "mock-hang",
      name: "Mock Hang",
      execute: () => new Promise<never>(() => {}),
    };
    simEngine.registerProvider(LOCAL_SYSTEM_SUBJECT, hangingMock, { provenance: "simulated" });
    simEngine.registerAgent(LOCAL_SYSTEM_SUBJECT, {
      id: "hang-agent",
      name: "Hang",
      providerId: hangingMock.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });
    const simServer = createControlCenterServer({
      port: 0,
      engine: simEngine,
      providerProvenance: new Map([[hangingMock.id, "simulated"]]),
    });
    const simAddr = await simServer.start();
    const simAuth = simServer.getAuthHeaders();
    try {
      const startSim = await sendRawRequest({
        port: simAddr.port,
        method: "POST",
        path: "/api/tasks",
        headers: {
          Host: `127.0.0.1:${simAddr.port}`,
          Authorization: simAuth["Authorization"]!,
          "X-UAO-CSRF": simAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId: "hang-agent",
          description: "Simulated hanging task",
          autoStart: true,
        }),
      });
      assert.equal(startSim.statusCode, 201);
      const simTaskId = (JSON.parse(startSim.body) as { task: { id: string } }).task.id;
      await waitForTaskStatus(simAddr.port, simAuth, simTaskId, "failed");

      const recoverSim = await sendRawRequest({
        port: simAddr.port,
        method: "POST",
        path: "/api/execution/recover",
        headers: {
          Host: `127.0.0.1:${simAddr.port}`,
          Authorization: simAuth["Authorization"]!,
          "X-UAO-CSRF": simAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(recoverSim.statusCode, 200);
    } finally {
      await simServer.stop();
    }
  });

  it("B2 regression: single-flight guard on liveSmokeRunner blocks concurrent submissions and repeated preparation", async () => {
    let runnerCalls = 0;
    let releaseRunner: (() => void) | null = null;
    const server = createControlCenterServer({
      port: 0,
      platform: "linux",
      liveSmokeEnabled: true,
      liveSmokeRunner: async () => {
        runnerCalls += 1;
        await new Promise<void>((resolve) => {
          releaseRunner = resolve;
        });
        return {
          ok: true,
          report: { status: "succeeded", processSettled: true },
        };
      },
    });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      const prep = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${addr.port}`,
          Authorization: auth["Authorization"]!,
          "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(prep.statusCode, 200);
      const { confirmationToken } = JSON.parse(prep.body) as {
        confirmationToken: string;
      };

      const body = JSON.stringify({
        authorizeLiveExecution: true,
        confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
        confirmationToken,
      });
      const headers = {
        Host: `127.0.0.1:${addr.port}`,
        Authorization: auth["Authorization"]!,
        "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
        "Content-Type": "application/json",
      };

      // Concurrent submissions with the same confirmation token: only one may execute
      // (the second is rejected with 409 live_execution_unsettled or 403 live_confirmation_invalid).
      const [r1, r2] = await Promise.all([
        sendRawRequest({ port: addr.port, method: "POST", path: "/api/live/smoke", headers, body }),
        sendRawRequest({ port: addr.port, method: "POST", path: "/api/live/smoke", headers, body }),
      ]);
      const statuses = [r1.statusCode, r2.statusCode].sort();
      assert.equal(statuses[0], 202);
      assert.ok(statuses[1] === 403 || statuses[1] === 409);
      assert.equal(runnerCalls, 1);

      // Repeated preparation while running is rejected.
      const prepWhileRunning = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers,
        body: JSON.stringify({}),
      });
      assert.equal(prepWhileRunning.statusCode, 409);

      if (releaseRunner) {
        (releaseRunner as () => void)();
      }
      const startedBody = JSON.parse(r1.statusCode === 202 ? r1.body : r2.body) as {
        task: { id: string };
      };
      await waitForTaskStatus(addr.port, auth, startedBody.task.id, "succeeded");

      // Reusing the already-consumed confirmation token after completion is rejected with 403.
      const replayAfterDone = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers,
        body,
      });
      assert.equal(replayAfterDone.statusCode, 403);
      assert.ok(replayAfterDone.body.includes("live_confirmation_invalid"));
      assert.equal(runnerCalls, 1);
    } finally {
      await server.stop();
    }
  });

  it("B3 regression: rejects missing/undefined probe and rechecks changed runtime conditions before prepare and execute", async () => {
    let spawnCount = 0;
    const wslProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn: () => {
        spawnCount += 1;
        return createFakeWslChild({ stdout: "{}", exitCode: 0 });
      },
      skipExecutableAccessCheck: true,
    });

    // 1. Missing (undefined) wslRuntimeProbe MUST block live execution.
    const missingProbeServer = createControlCenterServer({
      port: 0,
      platform: "win32",
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: wslProvider,
      // wslRuntimeProbe intentionally omitted
    });
    const mAddr = await missingProbeServer.start();
    const mAuth = missingProbeServer.getAuthHeaders();
    try {
      const stateRes = await sendRawRequest({
        port: mAddr.port,
        method: "GET",
        path: "/api/state",
        headers: {
          Host: `127.0.0.1:${mAddr.port}`,
          Authorization: mAuth["Authorization"]!,
        },
      });
      const state = JSON.parse(stateRes.body) as ControlCenterStateResponse;
      assert.equal(state.liveCapability.available, false);

      const prepRes = await sendRawRequest({
        port: mAddr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${mAddr.port}`,
          Authorization: mAuth["Authorization"]!,
          "X-UAO-CSRF": mAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(prepRes.statusCode, 503);
      assert.ok(prepRes.body.includes("live_runtime_unavailable"));
      assert.equal(spawnCount, 0);
    } finally {
      await missingProbeServer.stop();
    }

    // 2. Startup probe passes, then runtime conditions degrade (e.g. WSL restart mounts Windows drives).
    let runtimeHealthy = true;
    const degradedServer = createControlCenterServer({
      port: 0,
      platform: "win32",
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: wslProvider,
      wslRuntimeProbe: createPositiveWslProbe(),
      probeWslRuntime: async () =>
        runtimeHealthy
          ? createPositiveWslProbe()
          : {
              available: false,
              checkedAt: "2026-12-21T18:05:00.000Z",
              reason: "WSL2 isolation prerequisites failed: Windows drives mounted.",
              checks: {
                wslBinaryPresent: true,
                userIsUaosmoke: true,
                notRoot: true,
                runtimeDirPresent: true,
                smokeScriptPresent: true,
                agyExecutablePresent: true,
                windowsDrivesUnmounted: false,
                wslInteropDisabled: true,
              },
            },
    });
    const dAddr = await degradedServer.start();
    const dAuth = degradedServer.getAuthHeaders();
    try {
      const prepOk = await sendRawRequest({
        port: dAddr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: {
          Host: `127.0.0.1:${dAddr.port}`,
          Authorization: dAuth["Authorization"]!,
          "X-UAO-CSRF": dAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(prepOk.statusCode, 200);
      const { confirmationToken } = JSON.parse(prepOk.body) as {
        confirmationToken: string;
      };

      // Runtime degrades before /api/live/smoke is submitted.
      runtimeHealthy = false;
      const execBlocked = await sendRawRequest({
        port: dAddr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: {
          Host: `127.0.0.1:${dAddr.port}`,
          Authorization: dAuth["Authorization"]!,
          "X-UAO-CSRF": dAuth["X-UAO-CSRF"]!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
          confirmationToken,
        }),
      });
      assert.equal(execBlocked.statusCode, 503);
      assert.ok(execBlocked.body.includes("live_runtime_unavailable"));
      assert.equal(spawnCount, 0);
    } finally {
      await degradedServer.stop();
    }
  });

  it("B4 regression: blocks ordinary start of live agents, custom live-backed agents, missing agent.read, and cancels queued task on failed live dispatch", async () => {
    let spawnCount = 0;
    const wslProvider = new AntigravityWslSmokeProvider({
      authorized: true,
      spawnFn: () => {
        spawnCount += 1;
        return createFakeWslChild({ stdout: "{}", exitCode: 0 });
      },
      skipExecutableAccessCheck: true,
    });

    const server = createControlCenterServer({
      port: 0,
      platform: "win32",
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: wslProvider,
      wslRuntimeProbe: createPositiveWslProbe(),
    });
    // Register a custom agent backed by the live provider.
    server.engine.registerAgent(LOCAL_SYSTEM_SUBJECT, {
      id: "custom-live-agent",
      name: "Custom Live Agent",
      providerId: wslProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });

    // Directly queue tasks for both the dedicated live agent and the custom live-backed agent.
    const tDedicated = server.engine.createTask(LOCAL_OPERATOR_SUBJECT, {
      description: "Reply with exactly: UAO_ACP_OK",
    });
    server.engine.queueTask(LOCAL_OPERATOR_SUBJECT, tDedicated.id, LIVE_SMOKE_AGENT_ID);

    const tCustom = server.engine.createTask(LOCAL_OPERATOR_SUBJECT, {
      description: "Reply with exactly: UAO_ACP_OK",
    });
    server.engine.queueTask(LOCAL_OPERATOR_SUBJECT, tCustom.id, "custom-live-agent");

    const addr = await server.start();
    const auth = server.getAuthHeaders();
    const headers = {
      Host: `127.0.0.1:${addr.port}`,
      Authorization: auth["Authorization"]!,
      "X-UAO-CSRF": auth["X-UAO-CSRF"]!,
      "Content-Type": "application/json",
    };

    try {
      // 1. POST /api/tasks/:taskId/start on dedicated live agent -> 403
      const startDedicated = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${tDedicated.id}/start`,
        headers,
        body: JSON.stringify({}),
      });
      assert.equal(startDedicated.statusCode, 403);
      assert.ok(startDedicated.body.includes("live_authorization_required"));

      // 2. POST /api/tasks and POST /api/tasks/:taskId/start on custom live-backed agent -> 403
      const createCustom = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: "/api/tasks",
        headers,
        body: JSON.stringify({
          agentId: "custom-live-agent",
          description: "Reply with exactly: UAO_ACP_OK",
          autoStart: false,
        }),
      });
      assert.equal(createCustom.statusCode, 403);
      assert.ok(createCustom.body.includes("live_authorization_required"));

      const startCustom = await sendRawRequest({
        port: addr.port,
        method: "POST",
        path: `/api/tasks/${tCustom.id}/start`,
        headers,
        body: JSON.stringify({}),
      });
      assert.equal(startCustom.statusCode, 403);
      assert.ok(startCustom.body.includes("live_authorization_required"));
      assert.equal(spawnCount, 0);
    } finally {
      await server.stop();
    }

    // 3. Missing agent.read permission MUST NOT be swallowed to bypass live restrictions.
    const noAgentReadPolicies = [
      {
        id: "allow-bootstrap",
        effect: "allow" as const,
        subjects: [LOCAL_SYSTEM_SUBJECT.id],
        actions: ["provider.register", "agent.register"],
        resources: ["provider:*", "agent:*"],
      },
      {
        id: "allow-op-without-agent-read",
        effect: "allow" as const,
        subjects: [LOCAL_OPERATOR_SUBJECT.id],
        actions: [
          "provider.read",
          "task.create",
          "task.queue",
          "task.start",
          "task.read",
          "system.read",
        ],
        resources: ["*"],
      },
    ];
    const restrictedEngine = new TaskEngine({
      permissions: new PermissionEngine({ policies: noAgentReadPolicies }),
    });
    const restrictedServer = createControlCenterServer({
      port: 0,
      platform: "win32",
      engine: restrictedEngine,
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: wslProvider,
      wslRuntimeProbe: createPositiveWslProbe(),
    });
    restrictedEngine.registerAgent(LOCAL_SYSTEM_SUBJECT, {
      id: "custom-live-no-read",
      name: "Custom Live No Read",
      providerId: wslProvider.id,
      role: "worker",
      tier: "free",
      enabled: true,
    });
    const tNoRead = restrictedEngine.createTask(LOCAL_OPERATOR_SUBJECT, {
      description: "Reply with exactly: UAO_ACP_OK",
    });
    restrictedEngine.queueTask(
      LOCAL_OPERATOR_SUBJECT,
      tNoRead.id,
      "custom-live-no-read",
    );

    const rAddr = await restrictedServer.start();
    const rAuth = restrictedServer.getAuthHeaders();
    const rHeaders = {
      Host: `127.0.0.1:${rAddr.port}`,
      Authorization: rAuth["Authorization"]!,
      "X-UAO-CSRF": rAuth["X-UAO-CSRF"]!,
      "Content-Type": "application/json",
    };
    try {
      const createRes = await sendRawRequest({
        port: rAddr.port,
        method: "POST",
        path: "/api/tasks",
        headers: rHeaders,
        body: JSON.stringify({
          agentId: "custom-live-no-read",
          description: "Bypass attempt without agent.read",
          autoStart: true,
        }),
      });
      assert.equal(createRes.statusCode, 403);
      assert.ok(createRes.body.includes("permission_denied"));

      const startRes = await sendRawRequest({
        port: rAddr.port,
        method: "POST",
        path: `/api/tasks/${tNoRead.id}/start`,
        headers: rHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(startRes.statusCode, 403);
      assert.ok(startRes.body.includes("permission_denied"));
      assert.equal(spawnCount, 0);
    } finally {
      await restrictedServer.stop();
    }

    // 4. Failed live dispatch (task.start denied after task.create/queue) safely cancels queued task.
    const noStartPolicies = [
      {
        id: "allow-bootstrap",
        effect: "allow" as const,
        subjects: [LOCAL_SYSTEM_SUBJECT.id],
        actions: ["provider.register", "agent.register"],
        resources: ["provider:*", "agent:*"],
      },
      {
        id: "allow-create-queue-cancel-no-start",
        effect: "allow" as const,
        subjects: [LOCAL_OPERATOR_SUBJECT.id],
        actions: [
          "agent.read",
          "provider.read",
          "task.create",
          "task.queue",
          "task.cancel",
          "task.list",
          "task.read",
          "system.read",
        ],
        resources: ["*"],
      },
    ];
    const noStartEngine = new TaskEngine({
      permissions: new PermissionEngine({ policies: noStartPolicies }),
    });
    const noStartServer = createControlCenterServer({
      port: 0,
      platform: "win32",
      engine: noStartEngine,
      liveSmokeBridgeEnabled: true,
      wslSmokeProvider: wslProvider,
      wslRuntimeProbe: createPositiveWslProbe(),
    });
    const nAddr = await noStartServer.start();
    const nAuth = noStartServer.getAuthHeaders();
    const nHeaders = {
      Host: `127.0.0.1:${nAddr.port}`,
      Authorization: nAuth["Authorization"]!,
      "X-UAO-CSRF": nAuth["X-UAO-CSRF"]!,
      "Content-Type": "application/json",
    };
    try {
      const prep = await sendRawRequest({
        port: nAddr.port,
        method: "POST",
        path: "/api/live/smoke/prepare",
        headers: nHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(prep.statusCode, 200);
      const { confirmationToken } = JSON.parse(prep.body) as {
        confirmationToken: string;
      };

      const failDispatch = await sendRawRequest({
        port: nAddr.port,
        method: "POST",
        path: "/api/live/smoke",
        headers: nHeaders,
        body: JSON.stringify({
          authorizeLiveExecution: true,
          confirmation: LIVE_SMOKE_CONFIRMATION_PHRASE,
          confirmationToken,
        }),
      });
      assert.equal(failDispatch.statusCode, 403);
      assert.ok(failDispatch.body.includes("permission_denied"));

      const tasks = noStartEngine.taskRegistry.list(LOCAL_OPERATOR_SUBJECT);
      assert.equal(tasks.length, 1);
      assert.equal(tasks[0]?.status, "cancelled");
      assert.equal(spawnCount, 0);
    } finally {
      await noStartServer.stop();
    }
  });

  it("handles IPv6 loopback (::1) requests and serves /src/graph-layout.js while rejecting path traversal", async () => {
    const server = createControlCenterServer({ host: "::1", port: 0, mockDelayMs: 10 });
    const addr = await server.start();
    const auth = server.getAuthHeaders();

    try {
      const fetchV6 = (reqPath: string, headers: Record<string, string>) =>
        new Promise<RawHttpResponse>((resolve, reject) => {
          const req = http.request(
            {
              host: "::1",
              port: addr.port,
              method: "GET",
              path: reqPath,
              headers,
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
          req.end();
        });

      const hostHeader = `[::1]:${addr.port}`;
      const indexRes = await fetchV6("/", { Host: hostHeader });
      assert.equal(indexRes.statusCode, 200);
      assert.ok(indexRes.body.includes("/src/local-main.js"));

      const layoutModRes = await fetchV6("/src/graph-layout.js", { Host: hostHeader });
      assert.equal(layoutModRes.statusCode, 200);
      assert.ok(layoutModRes.body.includes("computeCameraViewBox"));

      const stateRes = await fetchV6("/api/state", {
        Host: hostHeader,
        Authorization: auth["Authorization"]!,
      });
      assert.equal(stateRes.statusCode, 200);

      const traversalRes = await fetchV6("/src/../package.json", { Host: hostHeader });
      assert.equal(traversalRes.statusCode, 404);
    } finally {
      await server.stop();
    }
  });
});
