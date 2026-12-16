import type {
  Action,
  PermissionDecision,
  PermissionRequest,
  Policy,
  Resource,
  ResourceType,
  Subject,
} from "../contracts/index.js";
import { isIsoUtcTimestamp, systemClock, type Clock } from "./runtime.js";

/** Opciones del motor de permisos. */
export interface PermissionEngineOptions {
  /** Políticas iniciales; por defecto no hay ninguna (denegación por defecto). */
  readonly policies?: readonly Policy[];
  /** Reloj inyectable para decisiones deterministas. */
  readonly clock?: Clock;
}

interface CompiledPattern {
  readonly pattern: string;
  readonly regex: RegExp;
  readonly specificity: number;
}

interface CompiledPolicy {
  readonly policy: Policy;
  readonly subjects: readonly CompiledPattern[];
  readonly actions: readonly CompiledPattern[];
  readonly resources: readonly CompiledPattern[];
}

interface Match {
  readonly compiled: CompiledPolicy;
  readonly score: number;
}

const SUBJECT_KINDS: readonly Subject["kind"][] = Object.freeze([
  "agent",
  "system",
  "operator",
]);

const RESOURCE_TYPES: ReadonlySet<ResourceType> = new Set<ResourceType>([
  "task",
  "agent",
  "provider",
  "result",
  "policy",
  "system",
]);

const POLICY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const SUBJECT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const SUBJECT_PATTERN = /^[A-Za-z0-9*][A-Za-z0-9*._:-]*$/;
const ACTION_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9-]*)+$/;
const ACTION_POLICY_PATTERN = /^(?:\*|[a-z][a-z0-9]*(?:\.(?:[a-z][a-z0-9-]*|\*))+)$/;
const RESOURCE_TYPE_PATTERN = /^[a-z][a-z0-9-]*$/;
const RESOURCE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const RESOURCE_PATTERN =
  /^(?:\*|[a-z][a-z0-9-]*:(?:[A-Za-z0-9*][A-Za-z0-9*._:-]*|\*))$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function patternToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped.replace(/\*/g, ".*")}$`);
}

function patternSpecificity(pattern: string): number {
  return pattern.replace(/\*/g, "").length;
}

function compilePatterns(patterns: readonly string[]): readonly CompiledPattern[] {
  return Object.freeze(
    patterns.map((pattern) =>
      Object.freeze({
        pattern,
        regex: patternToRegExp(pattern),
        specificity: patternSpecificity(pattern),
      }),
    ),
  );
}

function validatePatternList(
  value: unknown,
  label: string,
  policyId: string,
  pattern: RegExp,
): readonly string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError(`Policy "${policyId}" must define a non-empty ${label} list.`);
  }
  const result: string[] = [];
  for (const raw of value as readonly unknown[]) {
    if (typeof raw !== "string" || !pattern.test(raw)) {
      throw new TypeError(`Policy "${policyId}" has an invalid ${label} pattern.`);
    }
    result.push(raw);
  }
  return Object.freeze(result);
}

function validatePolicy(raw: unknown, index: number): Policy {
  if (!isRecord(raw)) {
    throw new TypeError(`Policy at index ${index} must be an object.`);
  }
  const id = raw["id"];
  if (typeof id !== "string" || !POLICY_ID_PATTERN.test(id)) {
    throw new TypeError(`Policy at index ${index} has an invalid id.`);
  }
  const effect = raw["effect"];
  if (effect !== "allow" && effect !== "deny") {
    throw new TypeError(`Policy "${id}" has an invalid effect.`);
  }
  const subjects = validatePatternList(raw["subjects"], "subjects", id, SUBJECT_PATTERN);
  const actions = validatePatternList(raw["actions"], "actions", id, ACTION_POLICY_PATTERN);
  const resources = validatePatternList(raw["resources"], "resources", id, RESOURCE_PATTERN);
  let description: string | undefined;
  if (raw["description"] !== undefined) {
    const rawDescription = raw["description"];
    if (typeof rawDescription !== "string" || rawDescription.trim().length === 0) {
      throw new TypeError(`Policy "${id}" has an invalid description.`);
    }
    description = rawDescription;
  }
  const policy: Policy = {
    id,
    effect,
    subjects,
    actions,
    resources,
    ...(description !== undefined ? { description } : {}),
  };
  return Object.freeze(policy);
}

function compilePolicies(policies: readonly unknown[]): readonly CompiledPolicy[] {
  const seen = new Set<string>();
  const compiled: CompiledPolicy[] = [];
  for (const [index, raw] of policies.entries()) {
    const policy = validatePolicy(raw, index);
    if (seen.has(policy.id)) {
      throw new TypeError(`Duplicate policy id: ${policy.id}`);
    }
    seen.add(policy.id);
    compiled.push({
      policy,
      subjects: compilePatterns(policy.subjects),
      actions: compilePatterns(policy.actions),
      resources: compilePatterns(policy.resources),
    });
  }
  return Object.freeze(compiled);
}

function validateSubject(value: unknown): Subject {
  if (!isRecord(value)) {
    throw new TypeError("Permission subject must be an object.");
  }
  const id = value["id"];
  if (typeof id !== "string" || !SUBJECT_ID_PATTERN.test(id)) {
    throw new TypeError("Permission subject id is invalid.");
  }
  const kind = value["kind"];
  if (typeof kind !== "string" || !SUBJECT_KINDS.includes(kind as Subject["kind"])) {
    throw new TypeError("Permission subject kind is invalid.");
  }
  const rawAgentId = value["agentId"];
  let agentId: string | undefined;
  if (kind === "agent") {
    if (typeof rawAgentId !== "string" || !RESOURCE_ID_PATTERN.test(rawAgentId)) {
      throw new TypeError("Agent subject requires a valid agentId.");
    }
    agentId = rawAgentId;
  } else if (rawAgentId !== undefined) {
    throw new TypeError("Only agent subjects may declare agentId.");
  }
  const rawTaskId = value["taskId"];
  let taskId: string | undefined;
  if (rawTaskId !== undefined) {
    if (typeof rawTaskId !== "string" || !RESOURCE_ID_PATTERN.test(rawTaskId)) {
      throw new TypeError("Permission subject taskId is invalid.");
    }
    taskId = rawTaskId;
  }
  const subject: Subject = {
    id,
    kind: kind as Subject["kind"],
    ...(agentId !== undefined ? { agentId } : {}),
    ...(taskId !== undefined ? { taskId } : {}),
  };
  return Object.freeze(subject);
}

function validateAction(value: unknown): Action {
  if (typeof value !== "string" || !ACTION_PATTERN.test(value)) {
    throw new TypeError("Permission action is invalid.");
  }
  return value;
}

function validateResource(value: unknown): Resource {
  if (!isRecord(value)) {
    throw new TypeError("Permission resource must be an object.");
  }
  const type = value["type"];
  if (
    typeof type !== "string" ||
    !RESOURCE_TYPE_PATTERN.test(type) ||
    !RESOURCE_TYPES.has(type as ResourceType)
  ) {
    throw new TypeError("Permission resource type is invalid.");
  }
  const id = value["id"];
  if (typeof id !== "string" || !RESOURCE_ID_PATTERN.test(id)) {
    throw new TypeError("Permission resource id is invalid.");
  }
  const resource: Resource = { type: type as ResourceType, id };
  return Object.freeze(resource);
}

function bestPatternSpecificity(
  patterns: readonly CompiledPattern[],
  value: string,
): number | undefined {
  let best: number | undefined;
  for (const pattern of patterns) {
    if (pattern.regex.test(value)) {
      if (best === undefined || pattern.specificity > best) {
        best = pattern.specificity;
      }
    }
  }
  return best;
}

function scorePolicy(
  compiled: CompiledPolicy,
  subjectId: string,
  action: string,
  resource: string,
): number | undefined {
  const subjectScore = bestPatternSpecificity(compiled.subjects, subjectId);
  const actionScore = bestPatternSpecificity(compiled.actions, action);
  const resourceScore = bestPatternSpecificity(compiled.resources, resource);
  if (subjectScore === undefined || actionScore === undefined || resourceScore === undefined) {
    return undefined;
  }
  return subjectScore + actionScore + resourceScore;
}

function pickMoreSpecific(current: Match | undefined, candidate: Match): Match {
  if (current === undefined) {
    return candidate;
  }
  if (candidate.score > current.score) {
    return candidate;
  }
  if (
    candidate.score === current.score &&
    candidate.compiled.policy.id < current.compiled.policy.id
  ) {
    return candidate;
  }
  return current;
}

function freezeDecision(decision: PermissionDecision): PermissionDecision {
  return Object.freeze(decision);
}

/**
 * Motor determinista de permisos.
 *
 * Reglas de resolución:
 * 1. Cualquier política `deny` coincidente deniega, aunque exista un `allow`
 *    más específico.
 * 2. Si no hay `deny` y alguna política `allow` coincide, se permite.
 * 3. Si no coincide ninguna política, se deniega por defecto.
 *
 * Entre políticas del mismo efecto prevalece la más específica (mayor número
 * de caracteres literales en los patrones coincidentes) y, en empate, el
 * identificador de política lexicográficamente menor.
 */
export class PermissionEngine {
  #policies: readonly CompiledPolicy[];
  #clock: Clock;

  constructor(options: PermissionEngineOptions = {}) {
    const policies = options.policies ?? [];
    if (!Array.isArray(policies)) {
      throw new TypeError("Permission policies must be an array.");
    }
    this.#clock = options.clock ?? systemClock;
    this.#policies = compilePolicies(policies);
  }

  /** Evalúa una solicitud sin efectos secundarios ni dependencias externas. */
  authorize(request: PermissionRequest): PermissionDecision {
    if (!isRecord(request)) {
      throw new TypeError("Permission request must be an object.");
    }
    const subject = validateSubject(request.subject);
    const action = validateAction(request.action);
    const resource = validateResource(request.resource);
    const canonicalResource = `${resource.type}:${resource.id}`;

    let denyWinner: Match | undefined;
    let allowWinner: Match | undefined;
    for (const compiled of this.#policies) {
      const score = scorePolicy(compiled, subject.id, action, canonicalResource);
      if (score === undefined) {
        continue;
      }
      const candidate: Match = { compiled, score };
      if (compiled.policy.effect === "deny") {
        denyWinner = pickMoreSpecific(denyWinner, candidate);
      } else {
        allowWinner = pickMoreSpecific(allowWinner, candidate);
      }
    }

    const evaluatedAt = this.#clock();
    if (!isIsoUtcTimestamp(evaluatedAt)) {
      throw new TypeError("Permission engine clock returned an invalid ISO UTC timestamp.");
    }

    if (denyWinner !== undefined) {
      return this.#decision({
        allowed: false,
        effect: "deny",
        reasonCode: "explicit-deny",
        reason: `Policy "${denyWinner.compiled.policy.id}" denies action "${action}" on resource "${canonicalResource}" for subject "${subject.id}".`,
        policyId: denyWinner.compiled.policy.id,
        subjectId: subject.id,
        action,
        resource,
        evaluatedAt,
      });
    }
    if (allowWinner !== undefined) {
      return this.#decision({
        allowed: true,
        effect: "allow",
        reasonCode: "explicit-allow",
        reason: `Policy "${allowWinner.compiled.policy.id}" allows action "${action}" on resource "${canonicalResource}" for subject "${subject.id}".`,
        policyId: allowWinner.compiled.policy.id,
        subjectId: subject.id,
        action,
        resource,
        evaluatedAt,
      });
    }
    return this.#decision({
      allowed: false,
      effect: "deny",
      reasonCode: "default-deny",
      reason: `No policy matched action "${action}" on resource "${canonicalResource}" for subject "${subject.id}"; denied by default.`,
      subjectId: subject.id,
      action,
      resource,
      evaluatedAt,
    });
  }

  /** Devuelve una instantánea congelada de las políticas registradas. */
  listPolicies(): readonly Policy[] {
    return Object.freeze(this.#policies.map((compiled) => compiled.policy));
  }

  #decision(decision: PermissionDecision): PermissionDecision {
    return freezeDecision(decision);
  }
}
