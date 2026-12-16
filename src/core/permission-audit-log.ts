import type {
  PermissionAuditEntry,
  PermissionAuditSnapshot,
  PermissionDecision,
  SubjectKind,
} from "../contracts/index.js";
import { assertSafePlainObject } from "./runtime.js";

/** Capacidad por defecto del registro de auditoría en memoria. */
export const DEFAULT_MAX_AUDIT_ENTRIES = 1_000;

/** Límite superior configurable para evitar reservas desproporcionadas en memoria. */
export const MAX_AUDIT_ENTRIES_LIMIT = 100_000;

/** Opciones internas del registro acotado de auditoría de permisos. */
export interface PermissionAuditLogOptions {
  readonly maxEntries?: number;
}

const ALLOWED_OPTIONS_KEYS: ReadonlySet<string> = new Set(["maxEntries"]);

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

/**
 * Registro acotado en memoria de decisiones de autorización (`allow`/`deny`).
 *
 * Es interno del núcleo y no se exporta públicamente de forma mutable; los
 * consumidores autorizados acceden únicamente a través de una vista congelada
 * de solo lectura protegida por `PermissionEngine`.
 */
export class PermissionAuditLog {
  #entries: PermissionAuditEntry[] = [];
  #maxEntries: number;
  #sequence = 0;
  #droppedEntries = 0;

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
   * Registra una decisión validada sin almacenar payloads, descripciones ni
   * contenido sensible. Si el búfer está lleno, descarta la entrada más antigua.
   */
  record(
    decision: PermissionDecision,
    subjectKind: SubjectKind,
  ): PermissionAuditEntry {
    this.#sequence += 1;
    const entry: PermissionAuditEntry = Object.freeze({
      sequence: this.#sequence,
      timestamp: decision.evaluatedAt,
      subjectId: decision.subjectId,
      subjectKind,
      action: decision.action,
      resource: Object.freeze({
        type: decision.resource.type,
        id: decision.resource.id,
      }),
      allowed: decision.allowed,
      effect: decision.effect,
      reasonCode: decision.reasonCode,
      ...(decision.policyId !== undefined
        ? { policyId: decision.policyId }
        : {}),
    });

    if (this.#entries.length >= this.#maxEntries) {
      this.#entries.shift();
      this.#droppedEntries += 1;
    }
    this.#entries.push(entry);
    return entry;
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
