import { performance } from "node:perf_hooks";
import type {
  AgentMetrics, Duration, ExecutionMetrics, RuntimeObservation, SubjectKind,
  TaskId, TaskTelemetry, TaskTerminationReason, TelemetryCoverage, TokenUsage,
} from "../contracts/index.js";
import { isIsoUtcTimestamp, isValidIdentifier, systemClock } from "./runtime.js";
import { containsKnownSecret } from "./sanitization.js";
import { isTerminalTaskStatus } from "./task-state-machine.js";

type Phase = RuntimeObservation["phase"];
type Interval = readonly [number, number];

interface Trace {
  readonly points: Map<Phase, { observation: RuntimeObservation; tick: number }>;
  coverage: TelemetryCoverage;
  lastTick: number;
}

// One execution per task. Never evict an identity and admit its replay as new work.
export class TelemetryLog {
  readonly #traces = new Map<TaskId, Trace>();
  readonly #limit: number;

  constructor(limit = 1_000) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10_000) {
      throw new TypeError("maxTelemetryTasks must be an integer from 1 to 10000.");
    }
    this.#limit = limit;
  }

  // Only committed engine facts enter here. No provider data or external callbacks.
  observe(
    taskId: TaskId,
    phase: Phase,
    timestamp?: string,
    actorKind: SubjectKind = "system",
    reason?: TaskTerminationReason,
  ): void {
    let trace = this.#traces.get(taskId);
    try {
      if (!trace) {
        if (phase !== "created" || this.#traces.size >= this.#limit ||
            !isValidIdentifier(taskId) || containsKnownSecret(taskId)) return;
        trace = { points: new Map(), coverage: "complete", lastTick: 0 };
        this.#traces.set(taskId, trace);
      }
      const previous = trace.points.get(phase)?.observation;
      const at = timestamp ?? previous?.timestamp ?? systemClock();
      if (!isIsoUtcTimestamp(at)) throw new TypeError();
      if (previous) {
        if (previous.timestamp !== at || previous.actorKind !== actorKind || previous.reason !== reason) {
          trace.coverage = "conflict";
        }
        return;
      }
      const tick = performance.now();
      if (!Number.isFinite(tick) || tick < trace.lastTick || tick > Number.MAX_SAFE_INTEGER) {
        throw new RangeError();
      }
      const observation = Object.freeze({
        phase, timestamp: at, actorKind, ...(reason !== undefined ? { reason } : {}),
      });
      trace.points.set(phase, { observation, tick });
      trace.lastTick = tick;
    } catch {
      if (trace && trace.coverage !== "conflict") trace.coverage = "incomplete";
    }
  }

  snapshot(taskId: TaskId) {
    const trace = this.#traces.get(taskId);
    const points = trace?.points;
    const start = points?.get("invoked")?.tick;
    const end = points?.get("settled")?.tick;
    const interval: Interval | undefined = start !== undefined && end !== undefined
      ? [start, end] : undefined;
    const terminal = points?.get("terminal")?.tick;
    const created = points?.get("created")?.tick;
    const queued = points?.get("queued")?.tick;
    const queueEnd = points?.get("started")?.tick ??
      (trace?.coverage === "complete" ? terminal : undefined);
    let coverage: TelemetryCoverage = trace?.coverage ?? "incomplete";
    if (coverage === "complete" && start !== undefined && end === undefined) coverage = "incomplete";
    return {
      interval,
      timing: {
        coverage,
        observations: Object.freeze(Array.from(points?.values() ?? [], p => p.observation)),
        lifetimeMs: duration(created, terminal),
        queueMs: duration(queued, queueEnd),
        executionMs: duration(start, end),
      },
    };
  }
}

function duration(start?: number, end?: number): Duration {
  return start !== undefined && end !== undefined && end >= start ? end - start : "unknown";
}

export function measureIntervals(intervals: readonly Interval[]) {
  if (!intervals.length) return undefined;
  const sorted = [...intervals].sort(([a], [b]) => a - b);
  let sum = 0;
  let union = 0;
  let last = 0;
  for (const [start, end] of sorted) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return undefined;
    sum += end - start;
    union += Math.max(0, end - Math.max(start, last));
    last = Math.max(last, end);
  }
  if (sum > Number.MAX_SAFE_INTEGER || last > Number.MAX_SAFE_INTEGER) return undefined;
  return { sum, union, elapsed: last - sorted[0]![0] };
}

interface Execution {
  readonly metrics: TaskTelemetry;
  readonly interval: Interval | undefined;
}

function totalUsage(rows: readonly Execution[]): TokenUsage | "unknown" {
  let inputTokens = 0;
  let outputTokens = 0;
  for (const { metrics } of rows) {
    if (metrics.usage === "unknown") return "unknown";
    inputTokens += metrics.usage.inputTokens;
    outputTokens += metrics.usage.outputTokens;
  }
  if (!Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens)) return "unknown";
  return Object.freeze({ inputTokens, outputTokens });
}

function summarize(rows: readonly Execution[]) {
  const intervals = measureIntervals(rows.flatMap(row => row.interval ? [row.interval] : []));
  let coverage: TelemetryCoverage = "complete";
  if (rows.some(row => row.metrics.coverage === "conflict")) coverage = "conflict";
  else if (!intervals || rows.some(row => !row.interval || row.metrics.coverage !== "complete")) {
    coverage = "incomplete";
  }
  return { coverage, times: coverage === "complete" ? intervals : undefined };
}

// Rows have already been authorized and deduplicated by task identity.
export function aggregateExecutions(rows: readonly Execution[]): ExecutionMetrics {
  const groups = new Map<string, Execution[]>();
  for (const row of rows) {
    const agentId = row.metrics.agentId;
    if (agentId === undefined) continue;
    const group = groups.get(agentId) ?? [];
    group.push(row);
    groups.set(agentId, group);
  }
  const agents: AgentMetrics[] = [];
  for (const [agentId, group] of groups) {
    const first = group[0]!.metrics;
    const { coverage, times } = summarize(group);
    agents.push(Object.freeze({
      agentId, providerId: first.providerId!, simulated: first.simulated,
      tasks: group.length,
      completed: group.filter(row => isTerminalTaskStatus(row.metrics.status)).length,
      executionMs: times?.sum ?? "unknown",
      usage: totalUsage(group),
      coverage,
    }));
  }
  const { coverage, times } = summarize(rows);
  return Object.freeze({
    includesSimulations: rows.some(row => row.metrics.simulated),
    agents: Object.freeze(agents),
    summedExecutionMs: times?.sum ?? "unknown",
    elapsedExecutionMs: times?.elapsed ?? "unknown",
    occupiedMs: times?.union ?? "unknown",
    activityMs: "unknown",
    coverage,
  });
}
