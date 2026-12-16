import { CodexCliAdapter } from "../../src/adapters/codex.js";

export class MeteredTestCodex extends CodexCliAdapter {
  override async checkQuota(cwd: string, threshold: number) {
    return {
      ...await super.checkQuota(cwd, threshold),
      status: "ok" as const,
      remainingPercent: 80,
      paidCreditsUsed: "confirmed_zero" as const,
      source: "cli_usage" as const,
    };
  }
}
