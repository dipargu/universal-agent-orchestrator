import path from "node:path";

import type { ProviderId } from "../../contracts/index.js";
import type { Clock, IdGenerator } from "../../core/runtime.js";
import { AcpProvider } from "./acp-provider.js";

/**
 * Locally verified Antigravity CLI 1.6.x ACP arguments for Windows (`agy.exe`) and Linux (`agy`).
 * Uses explicit `=false` boolean syntax and never passes permission-bypass flags.
 * Note: `--sandbox` requires Windows 11 24H2+ AppContainer on Windows or unprivileged kernel
 * sandboxing on Linux; hosts without native sandbox enforcement require external OS isolation.
 */
export const ANTIGRAVITY_ACP_ARGS: readonly string[] = Object.freeze([
  "acp",
  "--stdio",
  "--sandbox",
  "--disable-telemetry",
  "--include-default-customizations=false",
]);

export const DEFAULT_ANTIGRAVITY_EXECUTABLE = "agy";

// Supports bare/POSIX `agy` (Linux/Windows PATH) and `agy.exe` (Windows absolute paths).
const ALLOWED_ANTIGRAVITY_BASENAMES: ReadonlySet<string> = new Set([
  "agy",
  "agy.exe",
]);

function assertAntigravityExecutable(executable: string): string {
  if (executable === DEFAULT_ANTIGRAVITY_EXECUTABLE) {
    return executable;
  }
  if (!path.isAbsolute(executable)) {
    throw new TypeError(
      "Antigravity executable must be 'agy' or an absolute path to the agy binary.",
    );
  }
  const base = path.basename(executable).toLowerCase();
  if (!ALLOWED_ANTIGRAVITY_BASENAMES.has(base)) {
    throw new TypeError(
      "Antigravity executable path must point to an approved 'agy' binary.",
    );
  }
  return executable;
}

export interface AntigravityAcpProviderOptions {
  readonly id?: ProviderId;
  readonly name?: string;
  /** Optional explicit executable path (defaults to `agy`). */
  readonly executable?: string;
  /** Absolute isolated working directory configured by the trusted host. */
  readonly cwd: string;
  /** Must be explicitly `true` to authorize live execution. */
  readonly authorized: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
  readonly shutdownGraceMs?: number;
  readonly maxMessageBytes?: number;
  readonly maxPendingRequests?: number;
  readonly maxStderrBytes?: number;
  readonly maxOutputLength?: number;
  readonly maxErrorMessageLength?: number;
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
}

/**
 * Creates an `AcpProvider` pre-configured with Antigravity's verified stdio ACP arguments.
 * Does not perform authentication or execute inference until explicitly authorized and invoked.
 */
export function createAntigravityAcpProvider(
  options: AntigravityAcpProviderOptions,
): AcpProvider {
  const executable = assertAntigravityExecutable(
    options.executable ?? DEFAULT_ANTIGRAVITY_EXECUTABLE,
  );
  return new AcpProvider({
    id: options.id ?? "antigravity-acp",
    name: options.name ?? "Antigravity ACP",
    executable,
    args: ANTIGRAVITY_ACP_ARGS,
    cwd: options.cwd,
    authorized: options.authorized,
    ...(options.env !== undefined ? { env: options.env } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...(options.shutdownGraceMs !== undefined
      ? { shutdownGraceMs: options.shutdownGraceMs }
      : {}),
    ...(options.maxMessageBytes !== undefined
      ? { maxMessageBytes: options.maxMessageBytes }
      : {}),
    ...(options.maxPendingRequests !== undefined
      ? { maxPendingRequests: options.maxPendingRequests }
      : {}),
    ...(options.maxStderrBytes !== undefined
      ? { maxStderrBytes: options.maxStderrBytes }
      : {}),
    ...(options.maxOutputLength !== undefined
      ? { maxOutputLength: options.maxOutputLength }
      : {}),
    ...(options.maxErrorMessageLength !== undefined
      ? { maxErrorMessageLength: options.maxErrorMessageLength }
      : {}),
    ...(options.clock !== undefined ? { clock: options.clock } : {}),
    ...(options.idGenerator !== undefined
      ? { idGenerator: options.idGenerator }
      : {}),
  });
}
