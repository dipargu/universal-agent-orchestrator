import { createHmac, randomBytes } from "node:crypto";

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

/** Capacidad por defecto del registro de auditoría en memoria. */
export const DEFAULT_MAX_AUDIT_ENTRIES = 1_000;

/** Límite superior configurable para evitar reservas desproporcionadas en memoria. */
export const MAX_AUDIT_ENTRIES_LIMIT = 100_000;

/** Opciones internas del registro acotado de auditoría de permisos. */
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
      readonly resourceType: ResourceType;
      readonly kind: "singleton";
      readonly fixedResourceId: "task" | "permissions" | "execution";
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
  [
    "event.subscribe",
    {
      category: "event",
      resourceType: "event",
      kind: "singleton",
      fixedResourceId: "task",
    },
  ],
  [
    "audit.read",
    {
      category: "audit",
      resourceType: "audit",
      kind: "singleton",
      fixedResourceId: "permissions",
    },
  ],
  [
    "system.read",
    {
      category: "system",
      resourceType: "system",
      kind: "singleton",
      fixedResourceId: "execution",
    },
  ],
  [
    "system.recover",
    {
      category: "system",
      resourceType: "system",
      kind: "singleton",
      fixedResourceId: "execution",
    },
  ],
]);

/** Mapa predefinido de acciones permitidas en auditoría a sus categorías seguras. */
export const AUDIT_ACTION_CATEGORIES: ReadonlyMap<Action, AuditActionCategory> =
  new Map<Action, AuditActionCategory>(
    Array.from(AUDIT_ACTION_SPECS.entries(), ([action, spec]) => [
      action,
      spec.category,
    ]),
  );

/** Valida el límite de entradas configurado para auditoría en memoria. */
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
    case "singleton":
      if (rawResourceId !== spec.fixedResourceId) {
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
 * Registro acotado en memoria de decisiones de autorización (`allow`/`deny`).
 *
 * Es interno del núcleo y no se exporta públicamente de forma mutable; los
 * consumidores autorizados acceden únicamente a través de una vista congelada
 * de solo lectura protegida por `PermissionEngine`.
 *
 * Minimiza los datos almacenados mediante una lista estricta de campos y
 * categorías seguras predefinidas, sustituyendo todos los identificadores
 * potencialmente sensibles (`subjectId`, `resource.id` de entidad y `policyId`)
 * por referencias opacas internas generadas con una clave efímera por instancia,
 * sin conservar los valores originales ni depender de patrones de secretos.
 */
export class PermissionAuditLog {
  #entries: PermissionAuditEntry[] = [];
  #maxEntries: number;
  #sequence = 0;
  #droppedEntries = 0;
  readonly #opaqueKey: Buffer = randomBytes(32);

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

  /**
   * Registra una decisión validada minimizando sus campos a categorías seguras
   * predefinidas y sin almacenar payloads, descripciones, texto libre de
   * motivos ni secretos. Si el búfer está lleno, descarta la entrada más antigua.
   */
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
      resourceScope === "entity"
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

  /**
   * Genera una referencia opaca estable dentro de esta instancia de auditoría
   * sin conservar el identificador original en memoria.
   */
  #toOpaqueRef(namespace: OpaqueRefNamespace, value: string): string {
    const digest = createHmac("sha256", this.#opaqueKey)
      .update(`${namespace}\0${value}`)
      .digest("hex")
      .slice(0, OPAQUE_REF_HEX_LENGTH);
    return `opaque:${namespace}:${digest}`;
  }

  /** Devuelve una instantánea congelada de las entradas retenidas. */
  list(): readonly PermissionAuditEntry[] {
    return Object.freeze([...this.#entries]);
  }

  /** Devuelve las entradas retenidas junto con los contadores del búfer acotado. */
  snapshot(): PermissionAuditSnapshot {
    return Object.freeze({
      entries: Object.freeze([...this.#entries]),
      maxEntries: this.#maxEntries,
      totalRecorded: this.#sequence,
      droppedEntries: this.#droppedEntries,
    });
  }
}
