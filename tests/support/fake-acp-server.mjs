// Deterministic fake ACP stdio server for offline transport tests.
// Behavior is selected via CLI mode argument (no network, no real inference).

const mode = process.argv[2] ?? "normal";

let buffer = "";
let activeSessionId = "sess_fake_01";
let pendingPromptId = null;
let waitingForClientRequestId = null;

function sendRaw(text) {
  process.stdout.write(text);
}

function sendJson(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function sendTextChunk(text, sessionId = activeSessionId) {
  sendJson({
    jsonrpc: "2.0",
    method: "session/update",
    params: {
      sessionId,
      update: {
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text },
      },
    },
  });
}

function sendFragmented(obj, done) {
  const full = Buffer.from(`${JSON.stringify(obj)}\n`, "utf8");
  const mid = Math.floor(full.byteLength / 2);
  sendRaw(full.subarray(0, mid));
  setTimeout(() => {
    sendRaw(full.subarray(mid));
    if (done) {
      done();
    }
  }, 15);
}

function handleMessage(msg) {
  // Response to a server->client request we sent.
  if (!("method" in msg) && "id" in msg) {
    if (msg.id === waitingForClientRequestId) {
      waitingForClientRequestId = null;
      if (pendingPromptId !== null) {
        const promptId = pendingPromptId;
        pendingPromptId = null;
        if (
          mode === "permission-deny-reject" ||
          mode === "permission-deny-cancel" ||
          mode === "perm-duplicate-ids" ||
          mode === "perm-wrong-session" ||
          mode === "perm-after-cancel"
        ) {
          const outcome = msg.result?.outcome;
          sendTextChunk(`perm:${JSON.stringify(outcome)}`);
          sendJson({
            jsonrpc: "2.0",
            id: promptId,
            result: {
              stopReason: mode === "perm-after-cancel" ? "cancelled" : "end_turn",
            },
          });
        } else if (mode === "unsupported-request") {
          const code = msg.error?.code;
          sendTextChunk(`unsupported:${String(code)}`);
          sendJson({
            jsonrpc: "2.0",
            id: promptId,
            result: { stopReason: "end_turn" },
          });
        }
      }
    }
    return;
  }

  if (msg.method === "initialize") {
    if (mode === "hang-init") {
      setInterval(() => {}, 10_000);
      return;
    }
    // Validate client capabilities structure.
    const caps = msg.params?.clientCapabilities;
    if (
      msg.params?.protocolVersion !== 1 ||
      caps?.fs?.readTextFile !== false ||
      caps?.fs?.writeTextFile !== false ||
      caps?.terminal !== false
    ) {
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32602, message: "Invalid initialize capabilities" },
      });
      return;
    }
    if (mode === "incompatible-version") {
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          protocolVersion: 99,
          agentInfo: { name: "fake-acp", version: "0.0.1" },
        },
      });
      return;
    }
    if (mode === "exit-on-init") {
      process.exit(2);
      return;
    }
    sendJson({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: 1,
        agentCapabilities: { loadSession: false },
        agentInfo: { name: "fake-acp", version: "0.0.1" },
      },
    });
    return;
  }

  if (msg.method === "session/new") {
    if (mode === "hang-session-new") {
      setInterval(() => {}, 10_000);
      return;
    }
    if (
      typeof msg.params?.cwd !== "string" ||
      msg.params.cwd.length === 0 ||
      !Array.isArray(msg.params?.mcpServers) ||
      msg.params.mcpServers.length !== 0
    ) {
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32602, message: "Invalid session/new params" },
      });
      return;
    }
    activeSessionId = "sess_fake_01";
    sendJson({
      jsonrpc: "2.0",
      id: msg.id,
      result: { sessionId: activeSessionId },
    });
    return;
  }

  if (msg.method === "session/cancel") {
    if (mode === "perm-after-cancel" && pendingPromptId !== null) {
      waitingForClientRequestId = "perm-after-cancel-1";
      sendJson({
        jsonrpc: "2.0",
        id: waitingForClientRequestId,
        method: "session/request_permission",
        params: {
          sessionId: activeSessionId,
          toolCall: { toolCallId: "tc-cancel", title: "Late request" },
          options: [
            { optionId: "reject_late", name: "Reject once", kind: "reject_once" },
          ],
        },
      });
      return;
    }
    if (mode === "cancel-ack-and-hang" && pendingPromptId !== null) {
      const id = pendingPromptId;
      pendingPromptId = null;
      sendJson({
        jsonrpc: "2.0",
        id,
        result: { stopReason: "cancelled" },
      });
      // Deliberately stay alive and ignore stdin EOF so client must confirm process exit via kill.
      setInterval(() => {}, 10_000);
      return;
    }
    if (pendingPromptId !== null) {
      const id = pendingPromptId;
      pendingPromptId = null;
      sendJson({
        jsonrpc: "2.0",
        id,
        result: { stopReason: "cancelled" },
      });
    }
    return;
  }

  if (msg.method === "session/prompt") {
    const promptText = msg.params?.prompt?.[0]?.text ?? "";

    if (mode === "normal") {
      sendTextChunk(`echo:${promptText}`);
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "exact-ok") {
      sendTextChunk("UAO_ACP_OK");
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "padded-ok") {
      sendTextChunk("  UAO_ACP_OK\n");
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "env-check") {
      const leaked = process.env["UAO_TEST_DUMMY_SECRET"] ?? "none";
      sendTextChunk(`env_val:${leaked}`);
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "utf8-fragmented") {
      const frame = Buffer.from(
        `${JSON.stringify({
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: activeSessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "hola 🚀 ACP" },
            },
          },
        })}\n`,
        "utf8",
      );
      // Split right inside the 4-byte UTF-8 rocket emoji.
      const emojiIdx = frame.indexOf(0xf0);
      sendRaw(frame.subarray(0, emojiIdx + 2));
      setTimeout(() => {
        sendRaw(frame.subarray(emojiIdx + 2));
        sendJson({
          jsonrpc: "2.0",
          id: msg.id,
          result: { stopReason: "end_turn" },
        });
      }, 15);
      return;
    }

    if (mode === "invalid-utf8") {
      sendRaw(Buffer.from([0x7b, 0xff, 0xfe, 0x0a]));
      return;
    }

    if (mode === "post-completion-update") {
      const batch = [
        JSON.stringify({
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: activeSessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "BEFORE" },
            },
          },
        }),
        JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          result: { stopReason: "end_turn" },
        }),
        JSON.stringify({
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: activeSessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "AFTER_LATE" },
            },
          },
        }),
      ].join("\n") + "\n";
      sendRaw(batch);
      return;
    }

    if (mode === "post-completion-malformed") {
      const batch =
        JSON.stringify({
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: activeSessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "OK" },
            },
          },
        }) +
        "\n" +
        JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          result: { stopReason: "end_turn" },
        }) +
        "\n{broken_json\n";
      sendRaw(batch);
      return;
    }

    if (mode.startsWith("stop-reason:")) {
      const reason = mode.slice("stop-reason:".length);
      sendTextChunk("partial");
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: reason },
      });
      return;
    }

    if (mode === "empty-chunks") {
      for (let i = 0; i < 20; i++) {
        sendTextChunk("");
      }
      sendTextChunk("non-empty");
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "long-output") {
      sendTextChunk("a".repeat(200));
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "perm-duplicate-ids") {
      pendingPromptId = msg.id;
      waitingForClientRequestId = "perm-dup-1";
      sendJson({
        jsonrpc: "2.0",
        id: waitingForClientRequestId,
        method: "session/request_permission",
        params: {
          sessionId: activeSessionId,
          options: [
            { optionId: "dup_id", name: "Allow", kind: "allow_once" },
            { optionId: "dup_id", name: "Reject", kind: "reject_once" },
          ],
        },
      });
      return;
    }

    if (mode === "perm-wrong-session") {
      pendingPromptId = msg.id;
      waitingForClientRequestId = "perm-wrong-1";
      sendJson({
        jsonrpc: "2.0",
        id: waitingForClientRequestId,
        method: "session/request_permission",
        params: {
          sessionId: "sess_other",
          options: [
            { optionId: "reject_1", name: "Reject once", kind: "reject_once" },
          ],
        },
      });
      return;
    }

    if (mode === "perm-after-cancel") {
      pendingPromptId = msg.id;
      setInterval(() => {}, 10_000);
      return;
    }

    if (mode === "fragmented-stream") {
      // Unrelated session update must be ignored by client.
      sendJson({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId: "sess_other",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "WRONG_SESSION" },
          },
        },
      });
      sendFragmented(
        {
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: activeSessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "Hello " },
            },
          },
        },
        () => {
          sendFragmented(
            {
              jsonrpc: "2.0",
              method: "session/update",
              params: {
                sessionId: activeSessionId,
                update: {
                  sessionUpdate: "agent_message_chunk",
                  content: { type: "text", text: "ACP" },
                },
              },
            },
            () => {
              sendJson({
                jsonrpc: "2.0",
                id: msg.id,
                result: { stopReason: "end_turn" },
              });
            },
          );
        },
      );
      return;
    }

    if (mode === "malformed") {
      sendRaw("{not valid json\n");
      return;
    }

    if (mode === "oversized") {
      sendRaw(`${"x".repeat(4096)}\n`);
      return;
    }

    if (mode === "permission-deny-reject") {
      pendingPromptId = msg.id;
      waitingForClientRequestId = "perm-req-1";
      sendJson({
        jsonrpc: "2.0",
        id: waitingForClientRequestId,
        method: "session/request_permission",
        params: {
          sessionId: activeSessionId,
          toolCall: { toolCallId: "tc-1", title: "Write file" },
          options: [
            { optionId: "allow_1", name: "Allow once", kind: "allow_once" },
            { optionId: "reject_1", name: "Reject once", kind: "reject_once" },
          ],
        },
      });
      return;
    }

    if (mode === "permission-deny-cancel") {
      pendingPromptId = msg.id;
      waitingForClientRequestId = "perm-req-2";
      sendJson({
        jsonrpc: "2.0",
        id: waitingForClientRequestId,
        method: "session/request_permission",
        params: {
          sessionId: activeSessionId,
          toolCall: { toolCallId: "tc-2", title: "Run shell" },
          options: [
            { optionId: "allow_only", name: "Allow once", kind: "allow_once" },
          ],
        },
      });
      return;
    }

    if (mode === "unsupported-request") {
      pendingPromptId = msg.id;
      waitingForClientRequestId = "fs-req-1";
      sendJson({
        jsonrpc: "2.0",
        id: waitingForClientRequestId,
        method: "fs/read_text_file",
        params: { path: "C:\\secret.txt" },
      });
      return;
    }

    if (mode === "secret-output") {
      process.stderr.write("debug token=ghp_123456789012345678901234567890\n");
      sendJson({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId: activeSessionId,
          update: {
            sessionUpdate: "agent_message_chunk",
            content: {
              type: "text",
              text: "key is sk-abcdefghijklmnopqrst123456",
            },
          },
        },
      });
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        result: { stopReason: "end_turn" },
      });
      return;
    }

    if (mode === "secret-rpc-error") {
      sendJson({
        jsonrpc: "2.0",
        id: msg.id,
        error: {
          code: -32000,
          message: "Auth failed for Bearer secret_token_1234567890",
        },
      });
      return;
    }

    if (mode === "unexpected-exit") {
      process.exit(1);
      return;
    }

    if (mode === "hang" || mode === "cancel-ack-and-hang") {
      pendingPromptId = msg.id;
      // Keep event loop alive until cancelled or killed.
      setInterval(() => {}, 10_000);
      return;
    }

    if (mode === "late-response") {
      // Send a response for an unknown ID, then answer the real request after a delay.
      sendJson({
        jsonrpc: "2.0",
        id: 9999,
        result: { stopReason: "end_turn" },
      });
      setTimeout(() => {
        sendJson({
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: activeSessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "after-late" },
            },
          },
        });
        sendJson({
          jsonrpc: "2.0",
          id: msg.id,
          result: { stopReason: "end_turn" },
        });
      }, 25);
      return;
    }
  }
}

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let idx = buffer.indexOf("\n");
  while (idx !== -1) {
    const line = buffer.slice(0, idx).replace(/\r$/, "");
    buffer = buffer.slice(idx + 1);
    if (line.length > 0) {
      handleMessage(JSON.parse(line));
    }
    idx = buffer.indexOf("\n");
  }
});

process.stdin.on("end", () => {
  if (mode === "cancel-ack-and-hang") {
    // Deliberately ignore stdin EOF to test forced termination and settlement.
    return;
  }
  process.exit(0);
});
