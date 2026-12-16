import type { AgentId, IsoTimestamp, TaskId } from "./common.js";

/**
 * Contratos del sistema de permisos.
 *
 * Son tipos puros: describen solicitudes, políticas y decisiones. El motor
 * determinista que los evalúa vive en `src/core/permission-engine.ts`.
 */

/** Identificador opaco de un sujeto autorizado. */
export type SubjectId = string;

/** Origen del sujeto dentro de la frontera de confianza. */
export type SubjectKind = "agent" | "system" | "operator";

/**
 * Identidad del solicitante.
 *
 * Debe construirse en una frontera de confianza (host, autenticación o
 * runtime de agentes). Nunca debe derivarse del contenido de una tarea,
 * descripción o metadatos, porque ese contenido no es una credencial.
 */
export interface Subject {
  /** Identificador único del sujeto. */
  readonly id: SubjectId;
  /** Tipo de sujeto. */
  readonly kind: SubjectKind;
  /** Agente asociado, obligatorio cuando `kind` es `agent`. */
  readonly agentId?: AgentId;
  /** Tarea asociada, si el sujeto actúa en un ámbito de tarea. */
  readonly taskId?: TaskId;
}

/** Acción solicitada, por ejemplo `task.create` o `task.start`. */
export type Action = string;

/** Alias explícito para evitar ambigüedad en el núcleo. */
export type PermissionAction = Action;

/** Tipos de recurso protegidos conocidos en esta fase. */
export type ResourceType =
  | "task"
  | "agent"
  | "provider"
  | "result"
  | "policy"
  | "audit"
  | "event"
  | "system";

/** Recurso sobre el que se solicita una acción. */
export interface Resource {
  /** Tipo de recurso. */
  readonly type: ResourceType;
  /** Identificador opaco del recurso. */
  readonly id: string;
}

/** Efecto de una política o de una decisión. */
export type Effect = "allow" | "deny";

/**
 * Regla de autorización.
 *
 * Los patrones admiten `*` como comodín. La coincidencia es exacta para el
 * resto de caracteres. La especificidad se calcula por número de caracteres
 * literales y el conflicto se resuelve según `docs/DECISIONS.md`.
 */
export interface Policy {
  /** Identificador único y estable de la política. */
  readonly id: string;
  /** Efecto que aplica cuando coincide. */
  readonly effect: Effect;
  /** Patrones de identificadores de sujeto. */
  readonly subjects: readonly string[];
  /** Patrones de acciones. */
  readonly actions: readonly string[];
  /** Patrones de recursos en formato `tipo:id` o `*`. */
  readonly resources: readonly string[];
  /** Descripción opcional para auditoría humana. */
  readonly description?: string;
}

/** Código verificable del motivo de una decisión. */
export type PermissionDecisionReason =
  | "explicit-deny"
  | "explicit-allow"
  | "default-deny";

/** Resultado determinista de evaluar una solicitud. */
export interface PermissionDecision {
  /** Indica si la operación queda autorizada. */
  readonly allowed: boolean;
  /** Efecto aplicado. */
  readonly effect: Effect;
  /** Código estable del motivo. */
  readonly reasonCode: PermissionDecisionReason;
  /** Explicación legible y determinista del motivo. */
  readonly reason: string;
  /** Política que decidió, si hubo coincidencia explícita. */
  readonly policyId?: string;
  /** Sujeto evaluado. */
  readonly subjectId: SubjectId;
  /** Acción evaluada. */
  readonly action: Action;
  /** Recurso evaluado. */
  readonly resource: Resource;
  /** Momento de la evaluación en ISO 8601 UTC. */
  readonly evaluatedAt: IsoTimestamp;
}

/** Entrada del motor de permisos. */
export interface PermissionRequest {
  /** Identidad procedente de la frontera de confianza. */
  readonly subject: Subject;
  /** Acción solicitada. */
  readonly action: Action;
  /** Recurso protegido. */
  readonly resource: Resource;
}

/** Categoría segura predefinida de la acción registrada en auditoría. */
export type AuditActionCategory =
  | "mutate"
  | "read"
  | "list"
  | "event"
  | "audit"
  | "system";

/** Alcance seguro predefinido del recurso registrado en auditoría. */
export type AuditResourceScope = "entity" | "collection" | "singleton";

/**
 * Registro inmutable de una decisión de permiso para auditoría en memoria.
 *
 * Almacena únicamente campos y categorías seguras predefinidas, sin payloads,
 * texto libre de motivos, descripciones, resultados ni secretos.
 */
export interface PermissionAuditEntry {
  /** Número de secuencia monotónico asignado por el registro de auditoría. */
  readonly sequence: number;
  /** Momento de la evaluación en ISO 8601 UTC. */
  readonly timestamp: IsoTimestamp;
  /** Identificador sanitizado del sujeto evaluado. */
  readonly subjectId: SubjectId;
  /** Tipo del sujeto evaluado. */
  readonly subjectKind: SubjectKind;
  /** Acción predefinida evaluada. */
  readonly action: Action;
  /** Categoría segura predefinida de la acción evaluada. */
  readonly actionCategory?: AuditActionCategory;
  /** Recurso protegido evaluado (con identificador sanitizado). */
  readonly resource: Resource;
  /** Alcance seguro predefinido del recurso evaluado. */
  readonly resourceScope?: AuditResourceScope;
  /** Indica si la operación quedó autorizada. */
  readonly allowed: boolean;
  /** Efecto aplicado (`allow` o `deny`). */
  readonly effect: Effect;
  /** Código estable y verificable del motivo. */
  readonly reasonCode: PermissionDecisionReason;
  /** Política coincidente sanitizada, si hubo coincidencia explícita. */
  readonly policyId?: string;
}

/** Instantánea acotada e inmutable del registro de auditoría en memoria. */
export interface PermissionAuditSnapshot {
  /** Entradas retenidas actualmente en orden cronológico de registro. */
  readonly entries: readonly PermissionAuditEntry[];
  /** Capacidad máxima configurada para el registro acotado. */
  readonly maxEntries: number;
  /** Total acumulado de decisiones registradas desde la creación del motor. */
  readonly totalRecorded: number;
  /** Número de entradas antiguas descartadas al superar la capacidad máxima. */
  readonly droppedEntries: number;
}
