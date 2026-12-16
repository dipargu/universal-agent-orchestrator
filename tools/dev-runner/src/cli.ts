#!/usr/bin/env node
// Minimal CLI entrypoint for the internal UAO development queue runner.

import { resolve } from "node:path";
import { QueueController } from "./controller.js";
import { loadQueueConfig } from "./queue-store.js";

function parseArgs(argv: readonly string[]): {
  readonly command: string;
  readonly configPath: string;
  readonly runtimeDir: string;
  readonly repoRoot: string;
  readonly reason: string;
  readonly acknowledgeFailure: boolean;
} {
  let command = "help";
  let configPath = "tools/dev-runner/config/queue.example.json";
  let runtimeDir = "tools/dev-runner/.runtime";
  let repoRoot = process.cwd();
  let reason = "Paused by operator";
  let acknowledgeFailure = false;

  const positional: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--config" && argv[i + 1]) {
      configPath = argv[i + 1]!;
      i += 1;
    } else if (arg === "--runtime-dir" && argv[i + 1]) {
      runtimeDir = argv[i + 1]!;
      i += 1;
    } else if (arg === "--repo-root" && argv[i + 1]) {
      repoRoot = argv[i + 1]!;
      i += 1;
    } else if (arg === "--reason" && argv[i + 1]) {
      reason = argv[i + 1]!;
      i += 1;
    } else if (arg === "--acknowledge-failure") {
      acknowledgeFailure = true;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  if (positional[0]) {
    command = positional[0];
  }

  return { command, configPath, runtimeDir, repoRoot, reason, acknowledgeFailure };
}

function printUsage(): void {
  console.log(
    [
      "UAO Development Queue Runner (internal tool)",
      "",
      "Usage:",
      "  node dist-dev-runner/src/cli.js <command> [options]",
      "",
      "Commands:",
      "  status        Show queue and task state",
      "  simulate      Validate config, branch, budget gate, prompts, and print dry-run plan",
      "  check-quota   Query official CLI quota interfaces (never invents percentages)",
      "  run           Execute authorized pending tasks in queue order",
      "  pause         Request pause (confirmed immediately if idle, or by active writer)",
      "  resume        Resume paused queue without repeating completed tasks",
      "",
      "Options:",
      "  --config <path>        Queue JSON config (default: tools/dev-runner/config/queue.example.json)",
      "  --runtime-dir <path>   Runtime state/checkpoints dir (default: tools/dev-runner/.runtime)",
      "  --repo-root <path>     Repository root (default: cwd)",
      "  --reason <text>        Reason recorded when running pause",
      "  --acknowledge-failure  Explicit manual acknowledgement required to resume after a definitive failure",
    ].join("\n"),
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === "help" || args.command === "--help" || args.command === "-h") {
    printUsage();
    return;
  }

  const repoRoot = resolve(args.repoRoot);
  const configFull = resolve(repoRoot, args.configPath);
  const runtimeFull = resolve(repoRoot, args.runtimeDir);
  const config = await loadQueueConfig(configFull, repoRoot);

  const controller = new QueueController({
    repoRoot,
    runtimeDir: runtimeFull,
    config,
  });

  const abortController = new AbortController();
  const handleSignal = (): void => {
    abortController.abort();
  };
  process.on("SIGINT", handleSignal);
  process.on("SIGTERM", handleSignal);

  try {
    switch (args.command) {
      case "status": {
        const status = await controller.getStatus();
        console.log(JSON.stringify(status, null, 2));
        break;
      }
      case "simulate": {
        const report = await controller.simulate();
        console.log(JSON.stringify(report, null, 2));
        if (!report.branchSafe || report.tasks.some((t) => !t.promptExists)) {
          process.exitCode = 1;
        }
        break;
      }
      case "check-quota": {
        const quotas = await controller.checkQuotas();
        console.log(JSON.stringify(quotas, null, 2));
        break;
      }
      case "run": {
        const state = await controller.run({ signal: abortController.signal });
        console.log(JSON.stringify(state, null, 2));
        if (state.queueStatus === "failed") {
          process.exitCode = 1;
        }
        break;
      }
      case "pause": {
        const state = await controller.pause(args.reason);
        console.log(JSON.stringify(state, null, 2));
        break;
      }
      case "resume": {
        const state = await controller.resume({
          signal: abortController.signal,
          acknowledgeFailure: args.acknowledgeFailure,
        });
        console.log(JSON.stringify(state, null, 2));
        if (state.queueStatus === "failed") {
          process.exitCode = 1;
        }
        break;
      }
      default: {
        console.error(`Unknown command: ${args.command}`);
        printUsage();
        process.exitCode = 2;
      }
    }
  } finally {
    process.off("SIGINT", handleSignal);
    process.off("SIGTERM", handleSignal);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
