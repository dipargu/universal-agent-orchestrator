#!/usr/bin/env node
// Deterministic mock CLI process simulating Antigravity (`agy`) and Codex (`codex`) for tests.

import { writeSync, readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
const provider = args[0]; // "antigravity" or "codex"
const scenarioFile = args[1]; // JSON file describing scripted responses per call
const restArgs = args.slice(2);

let stdinText = "";
if (!process.stdin.isTTY) {
  try {
    stdinText = readFileSync(0, "utf8");
  } catch {
    stdinText = "";
  }
}

const scenario = JSON.parse(readFileSync(scenarioFile, "utf8"));
const counterFile = `${scenarioFile}.${provider}.count`;

function nextCallIndex(key) {
  const file = `${counterFile}.${key}`;
  let idx = 0;
  try {
    idx = Number.parseInt(readFileSync(file, "utf8").trim(), 10) || 0;
  } catch {
    idx = 0;
  }
  writeFileSync(file, String(idx + 1), "utf8");
  return idx;
}

function pickStep(list, idx) {
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }
  return list[Math.min(idx, list.length - 1)];
}

// Handle Antigravity `usage --json`
if (provider === "antigravity" && restArgs[0] === "usage") {
  const idx = nextCallIndex("usage");
  const step = pickStep(scenario.usage ?? [], idx) ?? { exitCode: 0, stdout: JSON.stringify({ remainingPercent: 80, paidCreditsUsed: false }) };
  if (step.hangMs) await new Promise((resolve) => setTimeout(resolve, step.hangMs));
  if (step.stdout) writeSync(1, step.stdout);
  if (step.stderr) writeSync(2, step.stderr);
  process.exit(step.exitCode ?? 0);
}

// Handle Antigravity `conversations compact`
if (provider === "antigravity" && restArgs[0] === "conversations" && restArgs[1] === "compact") {
  const idx = nextCallIndex("compact");
  const step = pickStep(scenario.compact ?? [], idx) ?? { exitCode: 0, stdout: "Compacted conversation." };
  if (step.hangMs) await new Promise((resolve) => setTimeout(resolve, step.hangMs));
  if (step.stdout) writeSync(1, step.stdout);
  if (step.stderr) writeSync(2, step.stderr);
  process.exit(step.exitCode ?? 0);
}

// Handle execution call
const idx = nextCallIndex("exec");
const step = pickStep(scenario.exec ?? [], idx) ?? {
  exitCode: 0,
  output: "Done",
  sessionId: `${provider}-session-1`,
};

if (scenario.logFile) {
  appendFileSync(
    scenario.logFile,
    `${JSON.stringify({ provider, idx, args: restArgs, stdinPreview: stdinText.slice(0, 200) })}\n`,
    "utf8",
  );
}

const finish = () => {
  if (step.writeFile && typeof step.writeFile.path === "string") {
    const target = join(process.cwd(), step.writeFile.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, step.writeFile.content ?? "// updated\n", "utf8");
  }

  if (step.rawStdout !== undefined) {
    writeSync(1, step.rawStdout);
  } else if (provider === "antigravity") {
    if (step.exitCode === 0 || step.exitCode === undefined) {
      const payload = {
        status: step.error ? "failed" : "completed",
        response: step.output ?? "Completed",
        conversationId: step.sessionId ?? "agy-conv-1",
        usage: step.usage ?? { input_tokens: 500, output_tokens: 120, cached_tokens: 50, reasoning_tokens: 40 },
        ...(step.error ? { is_error: true, error: step.error } : {}),
      };
      writeSync(1, `${JSON.stringify(payload)}\n`);
    } else if (step.error) {
      writeSync(1, `${JSON.stringify({ error: step.error })}\n`);
    }
  } else if (provider === "codex") {
    const events = [
      { type: "thread.started", thread_id: step.sessionId ?? "codex-thread-1" },
      ...(step.error
        ? [{ type: "error", message: step.error }]
        : [
            { type: "item.completed", item: { type: "agent_message", text: step.output ?? "Completed" } },
            {
              type: "turn.completed",
              usage: step.usage ?? { input_tokens: 400, output_tokens: 100, cached_input_tokens: 25 },
            },
          ]),
    ];
    for (const ev of events) {
      writeSync(1, `${JSON.stringify(ev)}\n`);
    }
  }

  if (step.stderr) {
    writeSync(2, step.stderr);
  }
  process.exitCode = step.exitCode ?? 0;
};

  if (step.spawnDescendantPidFile) {
    const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], {
      stdio: "ignore",
    });
    if (child.pid) {
      writeFileSync(step.spawnDescendantPidFile, String(child.pid), "utf8");
    }
  }

  if (step.hangMs && step.hangMs > 0) {
    setTimeout(finish, step.hangMs);
  } else {
    finish();
  }
