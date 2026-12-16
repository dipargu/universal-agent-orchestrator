// Security guards: secret redaction, scope/path checks, recursive integrity hashes, and canonical writer lock.

import { lstatSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  readlink,
  realpath,
} from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, relative, resolve } from "node:path";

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

// Protected paths whose integrity must be verified before and after validation checks.
export const PROTECTED_RUNNER_PREFIXES: readonly string[] = [
  "tools/dev-runner/src/",
  "tools/dev-runner/config/",
  "tools/dev-runner/tests/",
  "tools/dev-runner/tsconfig.json",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "tsconfig.test.json",
];

const SAFE_IDENTIFIER_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

// In-process guard preventing two controllers in the same Node.js process from holding the same lock.
const ACTIVE_IN_PROCESS_LOCKS = new Set<string>();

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

export function sha256Hex(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  const obj = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = Object.create(null);
  for (const key of Object.keys(obj).sort()) {
    const val = obj[key];
    if (val !== undefined) {
      sorted[key] = canonicalizeValue(val);
    }
  }
  return sorted;
}

export function computeCanonicalJsonSha256(value: unknown): string {
  return sha256Hex(JSON.stringify(canonicalizeValue(value)));
}

export function assertSafeIdentifier(value: string, label: string): string {
  const trimmed = value.trim();
  if (!SAFE_IDENTIFIER_REGEX.test(trimmed) || trimmed.includes("..")) {
    throw new Error(
      `${label} "${value}" contains unsafe characters; allowed pattern is ${SAFE_IDENTIFIER_REGEX.source}.`,
    );
  }
  return trimmed;
}

export function assertSafeSubpath(baseDir: string, targetPath: string, label: string): string {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(targetPath);
  const rel = relative(resolvedBase, resolvedTarget).replace(/\\/g, "/");
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`${label} escapes allowed directory: "${targetPath}"`);
  }
  return resolvedTarget;
}

export function assertSupportedPlatform(): void {
  if (process.platform !== "linux") {
    throw new Error(
      `Real execution is restricted to Linux/WSL for reliable process-group containment (current platform: ${process.platform}).`,
    );
  }
}

export function assertNotNestedRunner(env: NodeJS.ProcessEnv = process.env): void {
  if (env["UAO_DEV_RUNNER_ACTIVE"] === "1") {
    throw new Error("Recursive dev-runner invocation is forbidden.");
  }
}

export function assertSafeBranch(actualBranch: string, expectedBranch: string): void {
  const trimmed = actualBranch.trim();
  if (trimmed === "" || trimmed === "HEAD" || trimmed === "main" || trimmed === "master") {
    throw new Error(
      `Refusing to execute on protected or detached branch: "${trimmed || "(detached)"}".`,
    );
  }
  if (trimmed !== expectedBranch) {
    throw new Error(
      `Current branch "${trimmed}" does not match expected branch "${expectedBranch}".`,
    );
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

async function hashSinglePath(fullPath: string): Promise<string | null> {
  try {
    const info = await lstat(fullPath);
    if (info.isSymbolicLink()) {
      const target = await readlink(fullPath);
      return `symlink:${sha256Hex(target)}`;
    }
    if (info.isFile()) {
      const content = await readFile(fullPath);
      return `file:${sha256Hex(content)}`;
    }
    return `other:${info.mode}`;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return null;
    }
    throw err;
  }
}

async function walkProtectedDir(
  repoRoot: string,
  relDir: string,
  out: Map<string, string | null>,
): Promise<void> {
  const fullDir = resolve(repoRoot, relDir);
  let entries;
  try {
    const info = await lstat(fullDir);
    if (info.isSymbolicLink()) {
      const target = await readlink(fullDir);
      out.set(relDir, `symlink:${sha256Hex(target)}`);
      return;
    }
    if (!info.isDirectory()) {
      out.set(relDir, await hashSinglePath(fullDir));
      return;
    }
    entries = await readdir(fullDir, { withFileTypes: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return;
    }
    throw err;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const childRel = `${relDir.replace(/\/$/, "")}/${entry.name}`;
    if (entry.isDirectory()) {
      await walkProtectedDir(repoRoot, childRel, out);
    } else {
      out.set(childRel, await hashSinglePath(resolve(repoRoot, childRel)));
    }
  }
}

export async function snapshotProtectedTree(
  repoRoot: string,
  protectedEntries: readonly string[] = PROTECTED_RUNNER_PREFIXES,
): Promise<ReadonlyMap<string, string | null>> {
  const hashes = new Map<string, string | null>();
  for (const entry of protectedEntries) {
    if (entry.endsWith("/")) {
      await walkProtectedDir(repoRoot, entry.slice(0, -1), hashes);
    } else {
      hashes.set(entry, await hashSinglePath(resolve(repoRoot, entry)));
    }
  }
  return hashes;
}

export function diffProtectedSnapshots(
  before: ReadonlyMap<string, string | null>,
  after: ReadonlyMap<string, string | null>,
): string[] {
  const violations = new Set<string>();
  for (const [path, beforeHash] of before.entries()) {
    if (after.get(path) !== beforeHash) {
      violations.add(path);
    }
  }
  for (const [path, afterHash] of after.entries()) {
    if (!before.has(path) && afterHash !== null) {
      violations.add(path);
    }
  }
  return [...violations].sort();
}

export async function snapshotFileHashes(
  repoRoot: string,
  relativePaths: readonly string[],
): Promise<ReadonlyMap<string, string | null>> {
  return await snapshotProtectedTree(repoRoot, relativePaths);
}

interface WriterLockPayload {
  readonly version: 2;
  readonly pid: number;
  readonly startTimeTicks: string | null;
  readonly repoRoot: string;
  readonly owner: string;
  readonly acquiredAt: string;
  readonly unconfirmedTermination?: boolean;
  readonly manualInterventionReason?: string;
}

export interface WriterLockHandle {
  readonly lockPath: string;
  readonly pid: number;
  markUnconfirmedTermination(reason: string): Promise<void>;
  release(): Promise<void>;
}

async function readLinuxProcessStartTicks(pid: number): Promise<string | null> {
  if (process.platform !== "linux" || !Number.isInteger(pid) || pid <= 0) {
    return null;
  }
  try {
    const raw = await readFile(`/proc/${pid}/stat`, "utf8");
    // Field 2 (comm) may contain spaces/parens, so split after the last ')'.
    const closeParen = raw.lastIndexOf(")");
    if (closeParen < 0) {
      return null;
    }
    const fields = raw.slice(closeParen + 2).trim().split(/\s+/);
    // After ')': index 0 is field 3 (state), so field 22 (starttime) is index 19.
    return fields[19] ?? null;
  } catch {
    return null;
  }
}

export async function resolveCanonicalWriterLockPath(repoRoot: string): Promise<string> {
  const canonicalRoot = await realpath(resolve(repoRoot));
  const dotGitPath = join(canonicalRoot, ".git");
  const info = await lstat(dotGitPath);
  if (info.isDirectory()) return join(dotGitPath, "uao-dev-runner.writer.lock");
  if (info.isFile()) {
    const content = await readFile(dotGitPath, "utf8");
    const gitDir = content.match(/^gitdir:\s*(.+)\s*$/)?.[1];
    if (gitDir) {
      return join(await realpath(resolve(canonicalRoot, gitDir.trim())), "uao-dev-runner.writer.lock");
    }
  }
  throw new Error("Cannot establish a canonical repository lock path.");
}

export async function acquireWriterLock(
  lockPath: string,
  ownerLabel: string,
  repoRoot = "",
): Promise<WriterLockHandle> {
  const canonicalLock = resolve(lockPath);
  if (repoRoot && canonicalLock !== await resolveCanonicalWriterLockPath(repoRoot)) {
    throw new Error("Writer lock does not belong to the canonical repository root.");
  }
  if (ACTIVE_IN_PROCESS_LOCKS.has(canonicalLock)) {
    throw new Error(`Another writer is already active in this process (${canonicalLock}).`);
  }

  await mkdir(dirname(canonicalLock), { recursive: true });
  const startTimeTicks = await readLinuxProcessStartTicks(process.pid);
  const payload: WriterLockPayload = {
    version: 2,
    pid: process.pid,
    startTimeTicks,
    repoRoot: repoRoot ? await realpath(repoRoot) : "",
    owner: ownerLabel,
    acquiredAt: new Date().toISOString(),
  };
  const payloadText = `${JSON.stringify(payload, null, 2)}\n`;

  const handle = await open(canonicalLock, "wx+", 0o600).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "EEXIST") {
      throw new Error(
        `Writer lock exists at ${canonicalLock}. If the owner is uncertain, manual intervention is required.`,
      );
    }
    throw err;
  });
  const identity = await handle.stat();
  try {
    await handle.writeFile(payloadText, "utf8");
  } catch (err) {
    await handle.close();
    throw err;
  }
  ACTIVE_IN_PROCESS_LOCKS.add(canonicalLock);
  let released = false;
  let keepLock = false;

  return {
    lockPath: canonicalLock,
    pid: process.pid,
    async markUnconfirmedTermination(reason: string): Promise<void> {
      keepLock = true;
      // Only write through the original descriptor, even if the path has been replaced.
      const blocked = {
        ...payload,
        unconfirmedTermination: true,
        manualInterventionReason: truncateSafe(reason, 500),
      };
      await handle.write(JSON.stringify(blocked, null, 2) + "\n", 0, "utf8");
    },
    async release(): Promise<void> {
      if (released) return;
      released = true;
      try {
        if (keepLock) return;
        const data = Buffer.alloc(Buffer.byteLength(payloadText) + 1);
        const { bytesRead } = await handle.read(data, 0, data.length, 0);
        if (data.toString("utf8", 0, bytesRead) !== payloadText) return;
        const current = lstatSync(canonicalLock, { throwIfNoEntry: false });
        if (!current) return;
        if (identity.dev === current.dev && identity.ino === current.ino) unlinkSync(canonicalLock);
      } finally {
        ACTIVE_IN_PROCESS_LOCKS.delete(canonicalLock);
        await handle.close();
      }
    },
  };
}
