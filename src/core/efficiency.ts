import type {
  EfficiencyDecision,
  EfficiencyEvidence,
  EquivalenceDimension,
  TaskId,
  WorkEffect,
} from "../contracts/index.js";

export const MAX_EFFICIENCY_RECORDS = 1_000;
export const MAX_EFFICIENCY_CANDIDATES = 256;
const MAX_CANONICAL_LENGTH = 8_192;
const MAX_CANONICAL_DEPTH = 8;

export const WORK_EFFECTS: ReadonlySet<string> = new Set<WorkEffect>([
  "pure_query", "reads_external_state", "mutates_state", "external_effects",
]);

/** Exact, delimited and order-independent form of JSON-like data; no text normalization. */
export function canonicalize(value: unknown): string | undefined {
  let budget = MAX_CANONICAL_LENGTH;
  const walk = (v: unknown, depth: number): string | undefined => {
    if (depth > MAX_CANONICAL_DEPTH) return undefined;
    let out: string | undefined;
    if (v === null || typeof v === "boolean" || typeof v === "string") out = JSON.stringify(v);
    else if (typeof v === "number") out = Number.isFinite(v) ? JSON.stringify(v) : undefined;
    else if (Array.isArray(v)) {
      const items: string[] = [];
      for (const item of v) {
        const text = walk(item, depth + 1);
        if (text === undefined) return undefined;
        items.push(text);
      }
      out = `[${items.join(",")}]`;
    } else if (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      const items: string[] = [];
      for (const key of Object.keys(v).sort()) {
        const text = walk((v as Record<string, unknown>)[key], depth + 1);
        if (text === undefined) return undefined;
        items.push(`${JSON.stringify(key)}:${text}`);
      }
      out = `{${items.join(",")}}`;
    }
    if (out === undefined) return undefined;
    budget -= out.length;
    return budget < 0 ? undefined : out;
  };
  return walk(value, 0);
}

export interface WorkProfile {
  readonly taskType: string;
  readonly parameters: string | null;
  readonly constraints: string | null;
  readonly scope: string | null;
}

/** Reads `metadata.equivalence`; any malformed or oversized value counts as missing. */
export function readProfile(metadata: Readonly<Record<string, unknown>> | undefined): WorkProfile | undefined {
  const raw = metadata?.["equivalence"];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const { taskType, parameters, constraints, scopeId, ...extra } = raw as Record<string, unknown>;
  if (typeof taskType !== "string" || taskType.length === 0 || Object.keys(extra).length > 0) return undefined;
  if (scopeId !== undefined && (typeof scopeId !== "string" || scopeId.length === 0)) return undefined;
  const parts: (string | null)[] = [];
  for (const part of [parameters, constraints]) {
    if (part === undefined) { parts.push(null); continue; }
    if (typeof part !== "object" || part === null || Array.isArray(part)) return undefined;
    const text = canonicalize(part);
    if (text === undefined) return undefined;
    parts.push(text);
  }
  return { taskType, parameters: parts[0]!, constraints: parts[1]!, scope: scopeId ?? null };
}

export interface WorkIdentity {
  readonly description: string;
  readonly profile: WorkProfile | undefined;
  /** Sorted reference keys, or undefined when they cannot be verified. */
  readonly references: readonly string[] | undefined;
  readonly providerId: string | undefined;
}

export type Equivalence = "exact" | "potential" | "insufficient" | "not_equivalent";

export function referenceKey(ref: { scopeId: string; contextId: string; version: number; versionId: string }): string {
  return JSON.stringify([ref.scopeId, ref.contextId, ref.version, ref.versionId]);
}

function same(a: unknown, b: unknown, known: boolean): EfficiencyEvidence["outcome"] {
  return !known ? "unknown" : a === b ? "equal" : "different";
}

export function compareWork(a: WorkIdentity, b: WorkIdentity) {
  const both = a.profile !== undefined && b.profile !== undefined;
  const refs = a.references !== undefined && b.references !== undefined;
  const evidence: EfficiencyEvidence[] = [
    { dimension: "description", outcome: same(a.description, b.description, true) },
    { dimension: "taskType", outcome: same(a.profile?.taskType, b.profile?.taskType, both) },
    { dimension: "parameters", outcome: same(a.profile?.parameters, b.profile?.parameters, both) },
    { dimension: "constraints", outcome: same(a.profile?.constraints, b.profile?.constraints, both) },
    { dimension: "scope", outcome: same(a.profile?.scope, b.profile?.scope, both) },
    { dimension: "contextReferences", outcome: same(a.references?.join("|"), b.references?.join("|"), refs) },
    { dimension: "provider", outcome: same(a.providerId, b.providerId, a.providerId !== undefined && b.providerId !== undefined) },
  ];
  const outcomeOf = (d: EquivalenceDimension) => evidence.find(e => e.dimension === d)!.outcome;
  let verdict: Equivalence = "exact";
  if (evidence.some(e => e.outcome === "different")) verdict = "not_equivalent";
  else if (outcomeOf("taskType") === "unknown") verdict = "potential";
  else if (evidence.some(e => e.outcome === "unknown")) verdict = "insufficient";
  return { verdict, evidence: Object.freeze(evidence.map(e => Object.freeze(e))) };
}

const RANK: Record<string, number> = {
  reusable_result: 0, in_flight_equivalent: 1, not_eligible: 2, insufficient_evidence: 3,
  textual_match_only: 4, execute: 5,
};

export function decisionRank(decision: Pick<EfficiencyDecision, "kind" | "reason">): number {
  return RANK[decision.reason] ?? RANK[decision.kind] ?? 5;
}

/** Bounded in-memory trusted classifications and the latest decision per caller and task. */
export class EfficiencyLog {
  readonly #effects = new Map<TaskId, WorkEffect>();
  readonly #decisions = new Map<string, EfficiencyDecision>();

  effectOf(taskId: TaskId): WorkEffect | undefined {
    return this.#effects.get(taskId);
  }

  /** A classification is immutable once set; repeating it is a no-op. */
  classify(taskId: TaskId, effect: WorkEffect): void {
    const current = this.#effects.get(taskId);
    if (current === effect) return;
    if (current !== undefined) throw new Error("Task effect is already classified differently.");
    if (this.#effects.size >= MAX_EFFICIENCY_RECORDS) throw new RangeError("Efficiency record limit reached.");
    this.#effects.set(taskId, effect);
  }

  /** Overwrites the previous decision so repeated evaluation never double counts. */
  record(callerId: string, decision: EfficiencyDecision): void {
    const key = JSON.stringify([callerId, decision.taskId]);
    if (!this.#decisions.has(key) && this.#decisions.size >= MAX_EFFICIENCY_RECORDS) return;
    this.#decisions.set(key, decision);
  }

  /** True when a new decision can no longer be retained; existing ones can still be updated. */
  get full(): boolean {
    return this.#decisions.size >= MAX_EFFICIENCY_RECORDS;
  }

  /** True when a new task effect classification can no longer be retained. */
  get effectsFull(): boolean {
    return this.#effects.size >= MAX_EFFICIENCY_RECORDS;
  }

  recorded(callerId: string, taskId: TaskId): EfficiencyDecision | undefined {
    return this.#decisions.get(JSON.stringify([callerId, taskId]));
  }
}
