import { platformHmacSha256Hex, platformRandomBytes } from "./platform.js";

import type {
  Action,
  AuditActionCategory,
  AuditResourceScope,
  Effect,
  PermissionAuditEntry,
  PermissionAuditSnapshot,
  PermissionDecision,
  PermissionDecisionReason,
  ResourceType,
  SubjectKind,
} from "../contracts/index.js";
import {
  assertSafePlainObject,
  assertValidIdentifier,
  isIsoUtcTimestamp,
  readOwnDataProperty,
} from "./runtime.js";

export const DEFAULT_MAX_AUDIT_ENTRIES = 1_000;

/** Upper bound to prevent excessive in-memory buffer allocation. */
export const MAX_AUDIT_ENTRIES_LIMIT = 100_000;

export interface PermissionAuditLogOptions {
  readonly maxEntries?: number;
}

const ALLOWED_OPTIONS_KEYS: ReadonlySet<string> = new Set(["maxEntries"]);

const AUDIT_SUBJECT_KINDS: ReadonlySet<SubjectKind> = new Set<SubjectKind>([
  "agent",
  "system",
  "operator",
]);

const AUDIT_RESOURCE_TYPES: ReadonlySet<ResourceType> = new Set<ResourceType>([
  "task",
  "agent",
  "provider",
  "result",
  "policy",
  "audit",
  "event",
  "system",
  "context",
]);

const AUDIT_EFFECTS: ReadonlySet<Effect> = new Set<Effect>(["allow", "deny"]);

const AUDIT_REASON_CODES: ReadonlySet<PermissionDecisionReason> =
  new Set<PermissionDecisionReason>([
    "explicit-deny",
    "explicit-allow",
    "default-deny",
  ]);

const AUDIT_RESOURCE_SCOPES: ReadonlySet<AuditResourceScope> =
  new Set<AuditResourceScope>(["entity", "collection", "singleton"]);

type AuditActionSpec =
  | {
      readonly category: AuditActionCategory;
      readonly resourceType: ResourceType;
      readonly kind: "entity";
    }
  | {
      readonly category: AuditActionCategory;
      readonly resourceType: ResourceType;
      readonly kind: "collection";
      readonly fixedResourceId: "all";
    }
  | {
      readonly category: AuditActionCategory;
      readonly resourceType: "context";
      readonly kind: "scoped-collection";
    }
  | {
      readonly category: AuditActionCategory;
      readonly resourceType: ResourceType;
      readonly kind: "singleton";
      readonly fixedResourceIds: readonly ("task" | "context" | "permissions" | "execution" | "efficiency")[];
    }
  | {
      readonly category: AuditActionCategory;
      readonly resourceType: "task";
      readonly kind: "task-create";
      readonly singletonResourceId: "new";
    };

const AUDIT_ACTION_SPECS: ReadonlyMap<Action, AuditActionSpec> = new Map<
  Action,
  AuditActionSpec
>([
  [
    "provider.register",
    { category: "mutate", resourceType: "provider", kind: "entity" },
  ],
  [
    "provider.read",
    { category: "read", resourceType: "provider", kind: "entity" },
  ],
  [
    "provider.list",
    {
      category: "list",
      resourceType: "provider",
      kind: "collection",
      fixedResourceId: "all",
    },
  ],
  [
    "agent.register",
    { category: "mutate", resourceType: "agent", kind: "entity" },
  ],
  ["agent.read", { category: "read", resourceType: "agent", kind: "entity" }],
  [
    "agent.list",
    {
      category: "list",
      resourceType: "agent",
      kind: "collection",
      fixedResourceId: "all",
    },
  ],
  [
    "task.create",
    {
      category: "mutate",
      resourceType: "task",
      kind: "task-create",
      singletonResourceId: "new",
    },
  ],
  ["task.queue", { category: "mutate", resourceType: "task", kind: "entity" }],
  ["task.start", { category: "mutate", resourceType: "task", kind: "entity" }],
  ["task.cancel", { category: "mutate", resourceType: "task", kind: "entity" }],
  ["task.read", { category: "read", resourceType: "task", kind: "entity" }],
  [
    "task.list",
    {
      category: "list",
      resourceType: "task",
      kind: "collection",
      fixedResourceId: "all",
    },
  ],
  ["result.read", { category: "read", resourceType: "result", kind: "entity" }],
  ["telemetry.task", { category: "read", resourceType: "task", kind: "entity" }],
  ["telemetry.agent", { category: "read", resourceType: "agent", kind: "entity" }],
  ["telemetry.context", { category: "read", resourceType: "context", kind: "entity" }],
  ["telemetry.scope", { category: "list", resourceType: "context", kind: "scoped-collection" }],
  ["telemetry.aggregate", {
    category: "read", resourceType: "system", kind: "singleton", fixedResourceIds: ["execution"],
  }],
  ["efficiency.evaluate", { category: "read", resourceType: "task", kind: "entity" }],
  ["efficiency.classify", { category: "mutate", resourceType: "task", kind: "entity" }],
  ["efficiency.aggregate", {
    category: "read", resourceType: "system", kind: "singleton", fixedResourceIds: ["efficiency"],
  }],
  [
    "context.create",
    { category: "mutate", resourceType: "context", kind: "entity" },
  ],
  [
    "context.read",
    { category: "read", resourceType: "context", kind: "entity" },
  ],
  [
    "context.list",
    {
      category: "list",
      resourceType: "context",
      kind: "scoped-collection",
    },
  ],
  [
    "context.update",
    { category: "mutate", resourceType: "context", kind: "entity" },
  ],
  [
    "context.update-any",
    { category: "mutate", resourceType: "context", kind: "entity" },
  ],
  [
    "context.invalidate",
    { category: "mutate", resourceType: "context", kind: "entity" },
  ],
  [
    "context.invalidate-any",
    { category: "mutate", resourceType: "context", kind: "entity" },
  ],
  [
    "context.reference",
    { category: "mutate", resourceType: "context", kind: "entity" },
  ],
  [
    "event.subscribe",
    {
      category: "event",
      resourceType: "event",
      kind: "singleton",
      fixedResourceIds: ["task", "context"],
    },
  ],
  [
    "audit.read",
    {
      category: "audit",
      resourceType: "audit",
      kind: "singleton",
      fixedResourceIds: ["permissions"],
    },
  ],
  [
    "system.read",
    {
      category: "system",
      resourceType: "system",
      kind: "singleton",
      fixedResourceIds: ["execution"],
    },
  ],
  [
    "system.recover",
    {
      category: "system",
      resourceType: "system",
      kind: "singleton",
      fixedResourceIds: ["execution"],
    },
  ],
]);

export const AUDIT_ACTION_CATEGORIES: ReadonlyMap<Action, AuditActionCategory> =
  new Map<Action, AuditActionCategory>(
    Array.from(AUDIT_ACTION_SPECS.entries(), ([action, spec]) => [
      action,
      spec.category,
    ]),
  );

export function assertValidMaxAuditEntries(
  value: unknown,
  label = "maxAuditEntries",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_AUDIT_ENTRIES_LIMIT
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_AUDIT_ENTRIES_LIMIT}.`,
    );
  }
}

type OpaqueRefNamespace = "subject" | "entity" | "policy";

const OPAQUE_REF_HEX_LENGTH = 16;

function resolveResourceScope(
  spec: AuditActionSpec,
  resourceType: ResourceType,
  rawResourceId: string,
  explicitScope?: AuditResourceScope,
): AuditResourceScope {
  if (resourceType !== spec.resourceType) {
    throw new TypeError(
      "PermissionAuditLog resource.type does not match action.",
    );
  }
  if (
    explicitScope !== undefined &&
    (typeof explicitScope !== "string" ||
      !AUDIT_RESOURCE_SCOPES.has(explicitScope))
  ) {
    throw new TypeError("PermissionAuditLog resourceScope is invalid.");
  }

  switch (spec.kind) {
    case "entity":
      if (explicitScope !== undefined && explicitScope !== "entity") {
        throw new TypeError(
          "PermissionAuditLog entity action requires entity resourceScope.",
        );
      }
      return "entity";
    case "collection":
      if (rawResourceId !== spec.fixedResourceId) {
        throw new TypeError(
          "PermissionAuditLog collection action requires predefined collection resource.",
        );
      }
      if (explicitScope !== undefined && explicitScope !== "collection") {
        throw new TypeError(
          "PermissionAuditLog collection action requires collection resourceScope.",
        );
      }
      return "collection";
    case "scoped-collection":
      if (!rawResourceId.endsWith(":all") || rawResourceId.length <= ":all".length) {
        throw new TypeError(
          "PermissionAuditLog scoped collection action requires <scope>:all resource.",
        );
      }
      if (explicitScope !== undefined && explicitScope !== "collection") {
        throw new TypeError(
          "PermissionAuditLog scoped collection action requires collection resourceScope.",
        );
      }
      return "collection";
    case "singleton":
      if (
        !spec.fixedResourceIds.includes(
          rawResourceId as "task" | "context" | "permissions" | "execution",
        )
      ) {
        throw new TypeError(
          "PermissionAuditLog singleton action requires predefined singleton resource.",
        );
      }
      if (explicitScope !== undefined && explicitScope !== "singleton") {
        throw new TypeError(
          "PermissionAuditLog singleton action requires singleton resourceScope.",
        );
      }
      return "singleton";
    case "task-create":
      if (explicitScope === "collection") {
        throw new TypeError(
          "PermissionAuditLog task.create cannot use collection resourceScope.",
        );
      }
      if (explicitScope === "singleton") {
        if (rawResourceId !== spec.singletonResourceId) {
          throw new TypeError(
            "PermissionAuditLog task.create singleton requires predefined resource.",
          );
        }
        return "singleton";
      }
      if (explicitScope === "entity") {
        return "entity";
      }
      return rawResourceId === spec.singletonResourceId
        ? "singleton"
        : "entity";
  }
}

function requireOwnField(
  source: Record<string, unknown>,
  key: string,
  label: string,
): unknown {
  const prop = readOwnDataProperty(source, key);
  if (!prop.present || !prop.valid) {
    throw new TypeError(`${label} is missing or invalid.`);
  }
  return prop.value;
}

/**
 * Bounded in-memory permission audit log (internal to the core).
 * Replaces sensitive IDs (`subjectId`, entity `resource.id`, `policyId`) with
 * per-instance opaque HMAC refs and never stores payloads, free text, or raw IDs.
 */
export class PermissionAuditLog {
  #entries: PermissionAuditEntry[] = [];
  #maxEntries: number;
  #sequence = 0;
  #droppedEntries = 0;
  readonly #opaqueKey: Uint8Array = platformRandomBytes(32);

  constructor(options: PermissionAuditLogOptions = {}) {
    assertSafePlainObject(options, "PermissionAuditLog options");
    for (const key of Object.getOwnPropertyNames(options)) {
      if (!ALLOWED_OPTIONS_KEYS.has(key)) {
        throw new TypeError(
          `PermissionAuditLog options contains unexpected property: ${key}`,
        );
      }
    }
    if (options.maxEntries !== undefined) {
      assertValidMaxAuditEntries(options.maxEntries);
      this.#maxEntries = options.maxEntries;
    } else {
      this.#maxEntries = DEFAULT_MAX_AUDIT_ENTRIES;
    }
  }

  /** Records a minimized decision, dropping the oldest entry when full. */
  record(
    decision: PermissionDecision,
    subjectKind: SubjectKind,
    explicitResourceScope?: AuditResourceScope,
  ): PermissionAuditEntry {
    assertSafePlainObject(decision, "PermissionAuditLog decision");
    if (
      typeof subjectKind !== "string" ||
      !AUDIT_SUBJECT_KINDS.has(subjectKind)
    ) {
      throw new TypeError("PermissionAuditLog subjectKind is invalid.");
    }

    const timestamp = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "evaluatedAt",
      "PermissionAuditLog timestamp",
    );
    if (!isIsoUtcTimestamp(timestamp)) {
      throw new TypeError("PermissionAuditLog timestamp must be ISO UTC.");
    }

    const rawSubjectId = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "subjectId",
      "PermissionAuditLog subjectId",
    );
    assertValidIdentifier(rawSubjectId, "PermissionAuditLog subjectId");
    const subjectId = this.#toOpaqueRef("subject", rawSubjectId);

    const rawAction = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "action",
      "PermissionAuditLog action",
    );
    const actionSpec =
      typeof rawAction === "string"
        ? AUDIT_ACTION_SPECS.get(rawAction)
        : undefined;
    if (typeof rawAction !== "string" || actionSpec === undefined) {
      throw new TypeError("PermissionAuditLog action is not a predefined safe action.");
    }
    const actionCategory = actionSpec.category;

    const rawResource = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "resource",
      "PermissionAuditLog resource",
    );
    assertSafePlainObject(rawResource, "PermissionAuditLog resource");
    const rawResourceType = requireOwnField(
      rawResource,
      "type",
      "PermissionAuditLog resource.type",
    );
    if (
      typeof rawResourceType !== "string" ||
      !AUDIT_RESOURCE_TYPES.has(rawResourceType as ResourceType)
    ) {
      throw new TypeError("PermissionAuditLog resource.type is invalid.");
    }
    const resourceType = rawResourceType as ResourceType;

    const rawResourceId = requireOwnField(
      rawResource,
      "id",
      "PermissionAuditLog resource.id",
    );
    assertValidIdentifier(rawResourceId, "PermissionAuditLog resource.id");
    const resourceScope = resolveResourceScope(
      actionSpec,
      resourceType,
      rawResourceId,
      explicitResourceScope,
    );
    const resourceId =
      resourceScope === "entity" || actionSpec.kind === "scoped-collection"
        ? this.#toOpaqueRef("entity", rawResourceId)
        : rawResourceId;

    const allowed = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "allowed",
      "PermissionAuditLog allowed",
    );
    const effect = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "effect",
      "PermissionAuditLog effect",
    );
    const reasonCode = requireOwnField(
      decision as unknown as Record<string, unknown>,
      "reasonCode",
      "PermissionAuditLog reasonCode",
    );

    if (
      typeof effect !== "string" ||
      !AUDIT_EFFECTS.has(effect as Effect)
    ) {
      throw new TypeError("PermissionAuditLog effect is invalid.");
    }
    if (
      typeof reasonCode !== "string" ||
      !AUDIT_REASON_CODES.has(reasonCode as PermissionDecisionReason)
    ) {
      throw new TypeError("PermissionAuditLog reasonCode is invalid.");
    }
    if (typeof allowed !== "boolean" || allowed !== (effect === "allow")) {
      throw new TypeError("PermissionAuditLog allowed must match effect.");
    }
    if (effect === "allow" && reasonCode !== "explicit-allow") {
      throw new TypeError("PermissionAuditLog allow decision must use explicit-allow.");
    }
    if (effect === "deny" && reasonCode === "explicit-allow") {
      throw new TypeError("PermissionAuditLog deny decision cannot use explicit-allow.");
    }

    const policyProp = readOwnDataProperty(
      decision as unknown as Record<string, unknown>,
      "policyId",
    );
    if (policyProp.present && !policyProp.valid) {
      throw new TypeError("PermissionAuditLog policyId is invalid.");
    }
    let policyId: string | undefined;
    if (policyProp.present && policyProp.value !== undefined) {
      if (reasonCode === "default-deny") {
        throw new TypeError("PermissionAuditLog default-deny cannot declare policyId.");
      }
      assertValidIdentifier(policyProp.value, "PermissionAuditLog policyId");
      policyId = this.#toOpaqueRef("policy", policyProp.value);
    } else if (reasonCode !== "default-deny") {
      throw new TypeError("PermissionAuditLog explicit decision requires policyId.");
    }

    this.#sequence += 1;
    const entry: PermissionAuditEntry = Object.freeze({
      sequence: this.#sequence,
      timestamp,
      subjectId,
      subjectKind,
      action: rawAction,
      actionCategory,
      resource: Object.freeze({
        type: resourceType,
        id: resourceId,
      }),
      resourceScope,
      allowed,
      effect: effect as Effect,
      reasonCode: reasonCode as PermissionDecisionReason,
      ...(policyId !== undefined ? { policyId } : {}),
    });

    if (this.#entries.length >= this.#maxEntries) {
      this.#entries.shift();
      this.#droppedEntries += 1;
    }
    this.#entries.push(entry);
    return entry;
  }

  // Derive a stable per-instance opaque ref without keeping the raw identifier.
  #toOpaqueRef(namespace: OpaqueRefNamespace, value: string): string {
    const digest = platformHmacSha256Hex(
      this.#opaqueKey,
      `${namespace}\0${value}`,
    ).slice(0, OPAQUE_REF_HEX_LENGTH);
    return `opaque:${namespace}:${digest}`;
  }

  list(): readonly PermissionAuditEntry[] {
    return Object.freeze([...this.#entries]);
  }

  snapshot(): PermissionAuditSnapshot {
    return Object.freeze({
      entries: Object.freeze([...this.#entries]),
      maxEntries: this.#maxEntries,
      totalRecorded: this.#sequence,
      droppedEntries: this.#droppedEntries,
    });
  }
}
