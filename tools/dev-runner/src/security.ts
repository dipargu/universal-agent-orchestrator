// Security guards: secret redaction, scope/path checks, integrity hashes, and writer lock.

import { createHash } from "node:crypto";
import { open, readFile, unlink, mkdir, stat } from "node:fs/promises";
import { dirname, isAbsolute, normalize, relative, resolve } from "node:path";

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bghp_[0-9A-Za-z]{20,}\b/g,
  /\bgithub_pat_[0-9A-Za-z_]{20,}\b/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/-]+=*\b/gi,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|secret[_-]?key|password)\s*[:=]\s*["']?[^\s"']{8,}["']?/gi,
];

const FORBIDDEN_PATH_FRAGMENTS = ["runehalo"];

const FORBIDDEN_CLI_FLAGS = [
  "--dangerously-skip-permissions",
  "--dangerously-bypass-approvals-and-sandbox",
  "--dangerously-bypass-hook-trust",
  "danger-full-access",
];

export const PROTECTED_RUNNER_PREFIXES: readonly string[] = [
  "tools/dev-runner/src/",
  "tools/dev-runner/config/",
  "tools/dev-runner/tsconfig.json",
  "package.json",
  "tsconfig.json",
  "tsconfig.test.json",
];

export function redactSecrets(input: string): string {
  let output = input;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, "[REDACTED]");
  }
  return output;
}

export function scanForSecrets(input: string): string[] {
  const findings: string[] = [];
  for (const pattern of SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(input)) {
      findings.push(`Matched secret pattern: ${pattern.source.slice(0, 32)}`);
    }
    pattern.lastIndex = 0;
  }
  return findings;
}

export function truncateSafe(input: string, maxChars: number): string {
  const clean = redactSecrets(input);
  if (clean.length <= maxChars) {
    return clean;
  }
  return `${clean.slice(0, maxChars)}\n...[truncated]`;
}

export function assertNotNestedRunner(env: NodeJS.ProcessEnv = process.env): void {
  if (env["UAO_DEV_RUNNER_ACTIVE"] === "1") {
    throw new Error("Recursive dev-runner invocation is forbidden.");
  }
}

export function assertSafeBranch(actualBranch: string, expectedBranch: string): void {
  const trimmed = actualBranch.trim();
  if (trimmed === "" || trimmed === "main" || trimmed === "master") {
    throw new Error(`Refusing to execute on protected or detached branch: "${trimmed || "(detached)"}".`);
  }
  if (trimmed !== expectedBranch) {
    throw new Error(`Current branch "${trimmed}" does not match expected branch "${expectedBranch}".`);
  }
}

export function normalizeRepoRelativePath(repoRoot: string, filePath: string): string {
  const resolved = isAbsolute(filePath) ? resolve(filePath) : resolve(repoRoot, filePath);
  const rel = relative(resolve(repoRoot), resolved).replace(/\\/g, "/");
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`Path escapes repository root: "${filePath}"`);
  }
  const lower = rel.toLowerCase();
  for (const fragment of FORBIDDEN_PATH_FRAGMENTS) {
    if (lower.includes(fragment)) {
      throw new Error(`Path references forbidden external target: "${filePath}"`);
    }
  }
  return normalize(rel).replace(/\\/g, "/");
}

export function assertNoForbiddenCliArgs(args: readonly string[]): void {
  for (const arg of args) {
    for (const forbidden of FORBIDDEN_CLI_FLAGS) {
      if (arg === forbidden || arg.includes(forbidden)) {
        throw new Error(`Forbidden unsafe CLI argument detected: "${arg}"`);
      }
    }
  }
}

export function matchesScopePattern(filePath: string, pattern: string): boolean {
  const normFile = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  const normPattern = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  if (normPattern === normFile) {
    return true;
  }
  if (normPattern.endsWith("/**")) {
    const prefix = normPattern.slice(0, -3);
    return normFile === prefix || normFile.startsWith(`${prefix}/`);
  }
  if (normPattern.endsWith("/")) {
    return normFile.startsWith(normPattern);
  }
  if (normPattern.includes("*")) {
    const escaped = normPattern
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*/g, ".*")
      .replace(/\*/g, "[^/]*");
    return new RegExp(`^${escaped}$`).test(normFile);
  }
  return false;
}

export function isPathInAllowedScope(filePath: string, allowedScope: readonly string[]): boolean {
  return allowedScope.some((pattern) => matchesScopePattern(filePath, pattern));
}

export function isProtectedPath(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  return PROTECTED_RUNNER_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? norm.startsWith(prefix) : norm === prefix,
  );
}

export async function snapshotFileHashes(
  repoRoot: string,
  relativePaths: readonly string[],
): Promise<ReadonlyMap<string, string | null>> {
  const hashes = new Map<string, string | null>();
  for (const relPath of relativePaths) {
    const full = resolve(repoRoot, relPath);
    try {
      const info = await stat(full);
      if (!info.isFile()) {
        hashes.set(relPath, null);
        continue;
      }
      const content = await readFile(full);
      hashes.set(relPath, createHash("sha256").update(content).digest("hex"));
    } catch {
      hashes.set(relPath, null);
    }
  }
  return hashes;
}

export interface WriterLockHandle {
  readonly lockPath: string;
  readonly pid: number;
  release(): Promise<void>;
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }
}

export async function acquireWriterLock(
  lockPath: string,
  ownerLabel: string,
): Promise<WriterLockHandle> {
  await mkdir(dirname(lockPath), { recursive: true });
  const payload = JSON.stringify({
    pid: process.pid,
    owner: ownerLabel,
    acquiredAt: new Date().toISOString(),
  });

  try {
    const fh = await open(lockPath, "wx");
    try {
      await fh.writeFile(payload, "utf8");
    } finally {
      await fh.close();
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "EEXIST") {
      throw err;
    }

    // Check whether the existing lock belongs to a live process.
    let existingPid = -1;
    let existingOwner = "unknown";
    try {
      const raw = await readFile(lockPath, "utf8");
      const parsed = JSON.parse(raw) as { pid?: unknown; owner?: unknown };
      if (typeof parsed.pid === "number") {
        existingPid = parsed.pid;
      }
      if (typeof parsed.owner === "string") {
        existingOwner = parsed.owner;
      }
    } catch {
      // Unreadable lock file is treated as active until manually cleared.
      throw new Error(`Active or unreadable writer lock exists at ${lockPath}`);
    }

    if (isPidAlive(existingPid)) {
      throw new Error(
        `Another writer is already active (pid=${existingPid}, owner=${existingOwner}).`,
      );
    }

    // Stale lock from a dead process: remove and retry atomically once.
    await unlink(lockPath).catch(() => undefined);
    const fh = await open(lockPath, "wx");
    try {
      await fh.writeFile(payload, "utf8");
    } finally {
      await fh.close();
    }
  }

  let released = false;
  return {
    lockPath,
    pid: process.pid,
    async release(): Promise<void> {
      if (released) {
        return;
      }
      released = true;
      await unlink(lockPath).catch(() => undefined);
    },
  };
}
