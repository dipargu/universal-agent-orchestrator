import type {
  ContextContent,
  ContextId,
  ContextKind,
  ContextProvenance,
  ContextRecord,
  ContextReference,
  ContextScopeId,
  ContextVersionId,
  ContextVersionStatus,
  IsoTimestamp,
  Subject,
  SubjectId,
  TaskContextReferenceStatus,
  TaskId,
} from "../contracts/index.js";
import {
  ContextInvalidatedError,
  ContextLimitError,
  ContextNotFoundError,
  ContextScopeMismatchError,
  ContextVersionConflictError,
  ContextVersionNotFoundError,
  DuplicateEntityError,
} from "./errors.js";
import { clonePlainInput } from "./immutable.js";
import { platformUtf8ByteLength } from "./platform.js";
import {
  assertClock,
  assertIdGenerator,
  assertNonEmptyString,
  assertPlainObject,
  assertSafePlainObject,
  assertValidIdentifier,
  defaultIdGenerator,
  generateIdentifier,
  readClock,
  readOwnDataProperty,
  systemClock,
  type Clock,
  type IdGenerator,
} from "./runtime.js";
import { containsKnownSecret } from "./sanitization.js";

export const CONTEXT_KINDS: readonly ContextKind[] = Object.freeze([
  "requirement",
  "technical_decision",
  "finding",
  "task_result",
  "component_contract",
  "file_reference",
  "progress_summary",
  "continuity_summary",
  "constraint",
]);

export const DEFAULT_MAX_CONTEXT_ENTRIES = 1_000;
export const MAX_CONTEXT_ENTRIES_LIMIT = 50_000;

export const DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY = 50;
export const MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT = 1_000;

export const DEFAULT_MAX_CONTEXT_CONTENT_BYTES = 32_768;
export const MAX_CONTEXT_CONTENT_BYTES_LIMIT = 262_144;

export const MAX_CONTEXT_TITLE_LENGTH = 200;
export const MAX_CONTEXT_METADATA_BYTES = 8_192;
export const MAX_CONTEXT_TAGS = 16;
export const MAX_CONTEXT_REFERENCES = 32;
export const MAX_TASK_CONTEXT_REFERENCES = 64;

const MAX_CONTEXT_SEGMENT_LENGTH = 60;
const MAX_CONTEXT_SOURCE_LENGTH = 128;
const MAX_CONTEXT_URI_LENGTH = 512;
const MAX_CONTEXT_DIGEST_LENGTH = 128;
const MAX_CONTEXT_REASON_LENGTH = 256;

// Forbid `:` in scopeId and contextId so `${scopeId}:${contextId}` is strictly injective.
const CONTEXT_SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const TAG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,47}$/;
const RESERVED_CONTEXT_IDS: ReadonlySet<string> = new Set(["all", "new"]);
const CONTEXT_KIND_SET: ReadonlySet<ContextKind> = new Set(CONTEXT_KINDS);

// Reject object fields commonly used to carry credentials even when values are opaque.
const SECRET_FIELD_KEY_PATTERN =
  /(?:^|[_-])(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|secret[_-]?key|client[_-]?secret|private[_-]?key|password|passwd|secret|token|authorization)$/i;

const ALLOWED_TEXT_CONTENT_KEYS: ReadonlySet<string> = new Set(["kind", "text"]);
const ALLOWED_STRUCTURED_CONTENT_KEYS: ReadonlySet<string> = new Set([
  "kind",
  "data",
]);
const ALLOWED_REFERENCE_CONTENT_KEYS: ReadonlySet<string> = new Set([
  "kind",
  "uri",
  "label",
  "digest",
]);
const ALLOWED_REFERENCE_INPUT_KEYS: ReadonlySet<string> = new Set([
  "scopeId",
  "contextId",
  "version",
]);
const ALLOWED_FILTER_KEYS: ReadonlySet<string> = new Set([
  "kind",
  "status",
  "tag",
  "sourceTaskId",
]);

export interface ContextReferenceInput {
  readonly scopeId: ContextScopeId;
  readonly contextId: ContextId;
  readonly version: number;
}

export interface ContextListFilter {
  readonly kind?: ContextKind;
  readonly status?: "active" | "invalidated";
  readonly tag?: string;
  readonly sourceTaskId?: TaskId;
}

export interface SharedContextStoreOptions {
  readonly clock?: Clock;
  readonly idGenerator?: IdGenerator;
  readonly maxEntries?: number;
  readonly maxVersionsPerEntry?: number;
  readonly maxContentBytes?: number;
}

export interface StoreCreateContextInput {
  readonly id?: ContextId;
  readonly scopeId: ContextScopeId;
  readonly kind: ContextKind;
  readonly title: string;
  readonly content: ContextContent;
  readonly actor: Subject;
  readonly sourceTaskId?: TaskId;
  readonly source?: string;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly references?: readonly ContextReferenceInput[];
}

export interface StoreUpdateContextInput {
  readonly expectedVersion: number;
  readonly title?: string;
  readonly content: ContextContent;
  readonly actor: Subject;
  readonly sourceTaskId?: TaskId;
  readonly source?: string;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly references?: readonly ContextReferenceInput[];
  /** Controls whether conflict errors may reveal the current version number. */
  readonly revealCurrentVersionOnConflict: boolean;
}

export interface StoreInvalidateContextInput {
  readonly expectedVersion?: number;
  readonly reason?: string;
  readonly actor: Subject;
  readonly revealCurrentVersionOnConflict: boolean;
}

interface InternalContextVersion {
  readonly version: number;
  readonly versionId: ContextVersionId;
  readonly title: string;
  readonly content: ContextContent;
  readonly createdAt: IsoTimestamp;
  readonly provenance: ContextProvenance;
  readonly previousVersionId?: ContextVersionId;
  readonly references?: readonly ContextReference[];
}

interface InternalContextEntry {
  readonly id: ContextId;
  readonly scopeId: ContextScopeId;
  readonly kind: ContextKind;
  readonly ownerSubjectId: SubjectId;
  readonly versions: readonly InternalContextVersion[];
  readonly invalidatedAt: IsoTimestamp | undefined;
  readonly invalidationReason: string | undefined;
  readonly invalidatedBySubjectId: SubjectId | undefined;
  readonly lastTimestamp: IsoTimestamp;
}

interface PreparedContextWrite {
  readonly record: ContextRecord;
  readonly commit: () => void;
}

interface InternalTaskContextRef {
  readonly taskId: TaskId;
  readonly scopeId: ContextScopeId;
  readonly contextId: ContextId;
  readonly version: number;
  readonly versionId: ContextVersionId;
  readonly referencedAt: IsoTimestamp;
  readonly referencedBySubjectId: SubjectId;
}

interface InternalTaskRefBucket {
  readonly scopeId: ContextScopeId;
  readonly refs: InternalTaskContextRef[];
  readonly byKey: Map<string, InternalTaskContextRef>;
}

export function isContextKind(value: unknown): value is ContextKind {
  return typeof value === "string" && CONTEXT_KIND_SET.has(value as ContextKind);
}

export function assertValidContextScopeId(
  value: unknown,
  label = "Context scopeId",
): asserts value is ContextScopeId {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_CONTEXT_SEGMENT_LENGTH ||
    !CONTEXT_SEGMENT_PATTERN.test(value)
  ) {
    throw new TypeError(`${label} must be a valid context scope identifier.`);
  }
  assertNoSecretsInString(value, label);
}

export function assertValidContextId(
  value: unknown,
  label = "Context id",
): asserts value is ContextId {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_CONTEXT_SEGMENT_LENGTH ||
    !CONTEXT_SEGMENT_PATTERN.test(value) ||
    RESERVED_CONTEXT_IDS.has(value)
  ) {
    throw new TypeError(`${label} must be a valid context identifier.`);
  }
  assertNoSecretsInString(value, label);
}

export function assertContextTaskId(value: unknown): asserts value is TaskId {
  assertValidIdentifier(value, "Context task id");
  assertNoSecretsInString(value, "Context task id");
}

export function assertValidContextVersion(
  value: unknown,
  label = "Context version",
): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(`${label} must be a positive safe integer.`);
  }
}

export function assertValidMaxContextEntries(
  value: unknown,
  label = "maxContextEntries",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_CONTEXT_ENTRIES_LIMIT
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_CONTEXT_ENTRIES_LIMIT}.`,
    );
  }
}

export function assertValidMaxContextVersionsPerEntry(
  value: unknown,
  label = "maxContextVersionsPerEntry",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT}.`,
    );
  }
}

export function assertValidMaxContextContentBytes(
  value: unknown,
  label = "maxContextContentBytes",
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_CONTEXT_CONTENT_BYTES_LIMIT
  ) {
    throw new TypeError(
      `${label} must be a safe integer between 1 and ${MAX_CONTEXT_CONTENT_BYTES_LIMIT}.`,
    );
  }
}

export function toContextResourceId(
  scopeId: ContextScopeId,
  contextId: ContextId,
): string {
  return `${scopeId}:${contextId}`;
}

export function toContextVersionId(
  contextId: ContextId,
  version: number,
): ContextVersionId {
  return `${contextId}:v${version}`;
}

export function snapshotContextInput<T extends object>(
  input: T,
  allowed: ReadonlySet<string>,
  label: string,
): T {
  const snapshot = clonePlainInput(input, label);
  assertAllowedKeys(snapshot, allowed, label);
  return snapshot;
}

function assertAllowedKeys(
  obj: object,
  allowed: ReadonlySet<string>,
  label: string,
): void {
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (!allowed.has(key)) {
      throw new TypeError(`${label} contains an unexpected property.`);
    }
  }
}

function assertNoSecretsInString(value: string, label: string): void {
  if (containsKnownSecret(value)) {
    throw new TypeError(
      `${label} appears to contain a credential or secret and cannot be stored in shared context.`,
    );
  }
}

function assertNoSecretsInPlainData(value: unknown, label: string): void {
  if (typeof value === "string") {
    assertNoSecretsInString(value, label);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoSecretsInPlainData(item, label);
    }
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, entryValue] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (
        SECRET_FIELD_KEY_PATTERN.test(key) &&
        entryValue !== null &&
        entryValue !== undefined &&
        (typeof entryValue !== "string" || entryValue.trim().length > 0)
      ) {
        throw new TypeError(
          `${label} cannot store credential or secret fields in shared context.`,
        );
      }
      assertNoSecretsInPlainData(entryValue, label);
    }
  }
}

function normalizeBoundedText(
  value: unknown,
  label: string,
  maxLength: number,
): string {
  assertNonEmptyString(value, label);
  if (value.length > maxLength) {
    throw new ContextLimitError(label, maxLength);
  }
  assertNoSecretsInString(value, label);
  return value;
}

function normalizeTags(value: unknown): readonly string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new TypeError("Context tags must be an array of strings.");
  }
  if (value.length > MAX_CONTEXT_TAGS) {
    throw new ContextLimitError("maxContextTags", MAX_CONTEXT_TAGS);
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const rawTag of value as readonly unknown[]) {
    if (typeof rawTag !== "string" || !TAG_PATTERN.test(rawTag)) {
      throw new TypeError("Context tag is invalid.");
    }
    assertNoSecretsInString(rawTag, "Context tag");
    if (!seen.has(rawTag)) {
      seen.add(rawTag);
      normalized.push(rawTag);
    }
  }
  return Object.freeze(normalized);
}

function normalizeMetadata(
  value: unknown,
): Readonly<Record<string, unknown>> | undefined {
  if (value === undefined) {
    return undefined;
  }
  assertPlainObject(value, "Context metadata");
  const bytes = platformUtf8ByteLength(JSON.stringify(value));
  if (bytes > MAX_CONTEXT_METADATA_BYTES) {
    throw new ContextLimitError(
      "maxContextMetadataBytes",
      MAX_CONTEXT_METADATA_BYTES,
    );
  }
  assertNoSecretsInPlainData(value, "Context metadata");
  return value;
}

function normalizeContent(
  raw: unknown,
  maxContentBytes: number,
): ContextContent {
  assertSafePlainObject(raw, "Context content");
  const kindProp = readOwnDataProperty(raw, "kind");
  if (!kindProp.present || !kindProp.valid) {
    throw new TypeError("Context content kind is missing or invalid.");
  }
  const kind = kindProp.value;

  if (kind === "text") {
    assertAllowedKeys(raw, ALLOWED_TEXT_CONTENT_KEYS, "TextContextContent");
    const textProp = readOwnDataProperty(raw, "text");
    if (!textProp.present || !textProp.valid) {
      throw new TypeError("Context text content is missing or invalid.");
    }
    assertNonEmptyString(textProp.value, "Context content text");
    const bytes = platformUtf8ByteLength(textProp.value);
    if (bytes > maxContentBytes) {
      throw new ContextLimitError("maxContextContentBytes", maxContentBytes);
    }
    assertNoSecretsInString(textProp.value, "Context content text");
    return Object.freeze({ kind: "text", text: textProp.value });
  }

  if (kind === "structured") {
    assertAllowedKeys(
      raw,
      ALLOWED_STRUCTURED_CONTENT_KEYS,
      "StructuredContextContent",
    );
    const dataProp = readOwnDataProperty(raw, "data");
    if (!dataProp.present || !dataProp.valid) {
      throw new TypeError("Context structured data is missing or invalid.");
    }
    const cloned = dataProp.value;
    assertPlainObject(cloned, "Context structured data");
    const bytes = platformUtf8ByteLength(JSON.stringify(cloned));
    if (bytes > maxContentBytes) {
      throw new ContextLimitError("maxContextContentBytes", maxContentBytes);
    }
    assertNoSecretsInPlainData(cloned, "Context structured data");
    return Object.freeze({ kind: "structured", data: cloned });
  }

  if (kind === "reference") {
    assertAllowedKeys(
      raw,
      ALLOWED_REFERENCE_CONTENT_KEYS,
      "ReferenceContextContent",
    );
    const uriProp = readOwnDataProperty(raw, "uri");
    if (!uriProp.present || !uriProp.valid) {
      throw new TypeError("Context reference uri is missing or invalid.");
    }
    const uri = normalizeBoundedText(
      uriProp.value,
      "Context reference uri",
      MAX_CONTEXT_URI_LENGTH,
    );
    const labelProp = readOwnDataProperty(raw, "label");
    let label: string | undefined;
    if (labelProp.present) {
      if (!labelProp.valid) {
        throw new TypeError("Context reference label is invalid.");
      }
      if (labelProp.value !== undefined) {
        label = normalizeBoundedText(
          labelProp.value,
          "Context reference label",
          MAX_CONTEXT_TITLE_LENGTH,
        );
      }
    }
    const digestProp = readOwnDataProperty(raw, "digest");
    let digest: string | undefined;
    if (digestProp.present) {
      if (!digestProp.valid) {
        throw new TypeError("Context reference digest is invalid.");
      }
      if (digestProp.value !== undefined) {
        digest = normalizeBoundedText(
          digestProp.value,
          "Context reference digest",
          MAX_CONTEXT_DIGEST_LENGTH,
        );
      }
    }
    return Object.freeze({
      kind: "reference",
      uri,
      ...(label !== undefined ? { label } : {}),
      ...(digest !== undefined ? { digest } : {}),
    });
  }

  throw new TypeError("Context content kind is invalid.");
}

/** Validates raw reference inputs and enforces scope isolation. */
export function normalizeContextReferenceInputs(
  raw: unknown,
  expectedScopeId: ContextScopeId,
): readonly ContextReferenceInput[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!Array.isArray(raw)) {
    throw new TypeError("Context references must be an array.");
  }
  if (raw.length > MAX_CONTEXT_REFERENCES) {
    throw new ContextLimitError("maxContextReferences", MAX_CONTEXT_REFERENCES);
  }
  const seen = new Set<string>();
  const result: ContextReferenceInput[] = [];
  for (const item of raw as readonly unknown[]) {
    assertSafePlainObject(item, "Context reference");
    assertAllowedKeys(item, ALLOWED_REFERENCE_INPUT_KEYS, "Context reference");
    const scopeProp = readOwnDataProperty(item, "scopeId");
    const contextProp = readOwnDataProperty(item, "contextId");
    const versionProp = readOwnDataProperty(item, "version");
    const scopeId =
      scopeProp.present && scopeProp.valid ? scopeProp.value : undefined;
    const contextId =
      contextProp.present && contextProp.valid ? contextProp.value : undefined;
    const version =
      versionProp.present && versionProp.valid ? versionProp.value : undefined;
    assertValidContextScopeId(scopeId, "Context reference scopeId");
    assertValidContextId(contextId, "Context reference contextId");
    assertValidContextVersion(version, "Context reference version");
    if (scopeId !== expectedScopeId) {
      throw new ContextScopeMismatchError(expectedScopeId, scopeId);
    }
    const dedupKey = `${contextId}:v${version}`;
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      result.push(Object.freeze({ scopeId, contextId, version }));
    }
  }
  return Object.freeze(result);
}

export function normalizeContextListFilter(
  raw: unknown,
): ContextListFilter | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const filter = clonePlainInput(raw, "ContextListFilter");
  assertSafePlainObject(filter, "ContextListFilter");
  assertAllowedKeys(filter, ALLOWED_FILTER_KEYS, "ContextListFilter");

  const kindProp = readOwnDataProperty(filter, "kind");
  let kind: ContextKind | undefined;
  if (kindProp.present) {
    if (!kindProp.valid) {
      throw new TypeError("ContextListFilter kind is invalid.");
    }
    if (kindProp.value !== undefined) {
      if (!isContextKind(kindProp.value)) {
        throw new TypeError("ContextListFilter kind is invalid.");
      }
      kind = kindProp.value;
    }
  }

  const statusProp = readOwnDataProperty(filter, "status");
  let status: "active" | "invalidated" | undefined;
  if (statusProp.present) {
    if (!statusProp.valid) {
      throw new TypeError("ContextListFilter status is invalid.");
    }
    if (statusProp.value !== undefined) {
      if (statusProp.value !== "active" && statusProp.value !== "invalidated") {
        throw new TypeError("ContextListFilter status is invalid.");
      }
      status = statusProp.value;
    }
  }

  const tagProp = readOwnDataProperty(filter, "tag");
  let tag: string | undefined;
  if (tagProp.present) {
    if (!tagProp.valid) {
      throw new TypeError("ContextListFilter tag is invalid.");
    }
    if (tagProp.value !== undefined) {
      if (typeof tagProp.value !== "string" || !TAG_PATTERN.test(tagProp.value)) {
        throw new TypeError("ContextListFilter tag is invalid.");
      }
      tag = tagProp.value;
    }
  }

  const sourceTaskProp = readOwnDataProperty(filter, "sourceTaskId");
  let sourceTaskId: TaskId | undefined;
  if (sourceTaskProp.present) {
    if (!sourceTaskProp.valid) {
      throw new TypeError("ContextListFilter sourceTaskId is invalid.");
    }
    if (sourceTaskProp.value !== undefined) {
      assertContextTaskId(sourceTaskProp.value);
      sourceTaskId = sourceTaskProp.value;
    }
  }

  return Object.freeze({
    ...(kind !== undefined ? { kind } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(tag !== undefined ? { tag } : {}),
    ...(sourceTaskId !== undefined ? { sourceTaskId } : {}),
  });
}

function buildContextRecord(
  entry: InternalContextEntry,
  snapshot: InternalContextVersion,
): ContextRecord {
  const latest = entry.versions[entry.versions.length - 1];
  if (latest === undefined) {
    throw new Error("Context entry invariant violated: no versions stored.");
  }
  const isInvalidated = entry.invalidatedAt !== undefined;
  const isCurrent = !isInvalidated && snapshot.version === latest.version;
  const status: ContextVersionStatus = isInvalidated
    ? "invalidated"
    : isCurrent
      ? "active"
      : "superseded";

  return Object.freeze({
    id: entry.id,
    scopeId: entry.scopeId,
    kind: entry.kind,
    title: snapshot.title,
    content: snapshot.content,
    version: snapshot.version,
    versionId: snapshot.versionId,
    createdAt: snapshot.createdAt,
    ownerSubjectId: entry.ownerSubjectId,
    provenance: snapshot.provenance,
    status,
    isCurrent,
    latestVersion: latest.version,
    latestVersionId: latest.versionId,
    ...(snapshot.previousVersionId !== undefined
      ? { previousVersionId: snapshot.previousVersionId }
      : {}),
    ...(snapshot.references !== undefined
      ? { references: snapshot.references }
      : {}),
    ...(entry.invalidatedAt !== undefined
      ? { invalidatedAt: entry.invalidatedAt }
      : {}),
    ...(entry.invalidationReason !== undefined
      ? { invalidationReason: entry.invalidationReason }
      : {}),
  });
}

/**
 * In-memory versioned shared context store (internal to the core).
 * Enforces scope isolation, append-only versioning, immutability, secret
 * rejection, and bounded capacity. Access control is enforced by TaskEngine.
 */
export class SharedContextStore {
  readonly #entries = new Map<string, InternalContextEntry>();
  readonly #scopeIndex = new Map<ContextScopeId, Set<ContextId>>();
  readonly #taskReferences = new Map<TaskId, InternalTaskRefBucket>();
  readonly #clock: Clock;
  readonly #idGenerator: IdGenerator;
  readonly #maxEntries: number;
  readonly #maxVersionsPerEntry: number;
  readonly #maxContentBytes: number;

  constructor(options: SharedContextStoreOptions = {}) {
    assertSafePlainObject(options, "SharedContextStore options");
    if (options.clock !== undefined) {
      assertClock(options.clock, "SharedContextStore clock");
    }
    if (options.idGenerator !== undefined) {
      assertIdGenerator(options.idGenerator, "SharedContextStore idGenerator");
    }
    if (options.maxEntries !== undefined) {
      assertValidMaxContextEntries(options.maxEntries);
    }
    if (options.maxVersionsPerEntry !== undefined) {
      assertValidMaxContextVersionsPerEntry(options.maxVersionsPerEntry);
    }
    if (options.maxContentBytes !== undefined) {
      assertValidMaxContextContentBytes(options.maxContentBytes);
    }

    this.#clock = options.clock ?? systemClock;
    this.#idGenerator = options.idGenerator ?? defaultIdGenerator;
    this.#maxEntries = options.maxEntries ?? DEFAULT_MAX_CONTEXT_ENTRIES;
    this.#maxVersionsPerEntry =
      options.maxVersionsPerEntry ?? DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY;
    this.#maxContentBytes =
      options.maxContentBytes ?? DEFAULT_MAX_CONTEXT_CONTENT_BYTES;
  }

  // No collaborator runs between the final state check and publication.
  #prepareEntry(
    entry: InternalContextEntry,
    snapshot: InternalContextVersion,
    previous?: InternalContextEntry,
  ): PreparedContextWrite {
    const key = toContextResourceId(entry.scopeId, entry.id);
    return {
      record: buildContextRecord(entry, snapshot),
      commit: () => {
        if (this.#entries.get(key) !== previous ||
            (previous === undefined && this.#entries.size >= this.#maxEntries) ||
            entry.versions.length > this.#maxVersionsPerEntry ||
            snapshot.version !== entry.versions.length) {
          throw new Error("Context changed before commit.");
        }
        this.#entries.set(key, entry);
        if (previous === undefined) {
          const ids = this.#scopeIndex.get(entry.scopeId) ?? new Set<ContextId>();
          ids.add(entry.id);
          this.#scopeIndex.set(entry.scopeId, ids);
        }
      },
    };
  }

  prepareCreate(input: StoreCreateContextInput): PreparedContextWrite {
    assertValidContextScopeId(input.scopeId, "Context scopeId");
    if (!isContextKind(input.kind)) {
      throw new TypeError("Context kind is invalid.");
    }

    let id: ContextId;
    if (input.id !== undefined) {
      assertValidContextId(input.id, "Context id");
      id = input.id;
    } else {
      const generated = generateIdentifier(this.#idGenerator, "Context id");
      assertValidContextId(generated, "Context id");
      id = generated;
    }

    const storageKey = toContextResourceId(input.scopeId, id);
    if (this.#entries.has(storageKey)) {
      throw new DuplicateEntityError("context", storageKey);
    }
    if (this.#entries.size >= this.#maxEntries) {
      throw new ContextLimitError("maxContextEntries", this.#maxEntries);
    }

    const title = normalizeBoundedText(
      input.title,
      "Context title",
      MAX_CONTEXT_TITLE_LENGTH,
    );
    const content = normalizeContent(input.content, this.#maxContentBytes);
    const source =
      input.source !== undefined
        ? normalizeBoundedText(
            input.source,
            "Context provenance source",
            MAX_CONTEXT_SOURCE_LENGTH,
          )
        : undefined;
    const tags = normalizeTags(input.tags);
    const metadata = normalizeMetadata(input.metadata);
    const references = this.#resolveReferences(input.scopeId, input.references);

    if (input.sourceTaskId !== undefined) {
      assertValidIdentifier(input.sourceTaskId, "Context sourceTaskId");
    }

    const createdAt = readClock(this.#clock, "SharedContextStore clock");
    const provenance: ContextProvenance = Object.freeze({
      producerSubjectId: input.actor.id,
      producerKind: input.actor.kind,
      ...(input.actor.agentId !== undefined
        ? { producerAgentId: input.actor.agentId }
        : {}),
      ...(input.sourceTaskId !== undefined
        ? { sourceTaskId: input.sourceTaskId }
        : {}),
      ...(source !== undefined ? { source } : {}),
      ...(tags !== undefined ? { tags } : {}),
      ...(metadata !== undefined ? { metadata } : {}),
    });

    const versionSnapshot: InternalContextVersion = Object.freeze({
      version: 1,
      versionId: toContextVersionId(id, 1),
      title,
      content,
      createdAt,
      provenance,
      ...(references !== undefined && references.length > 0
        ? { references }
        : {}),
    });

    const entry: InternalContextEntry = {
      id,
      scopeId: input.scopeId,
      kind: input.kind,
      ownerSubjectId: input.actor.id,
      versions: [versionSnapshot],
      invalidatedAt: undefined,
      invalidationReason: undefined,
      invalidatedBySubjectId: undefined,
      lastTimestamp: createdAt,
    };

    return this.#prepareEntry(entry, versionSnapshot);
  }

  prepareUpdate(
    scopeId: ContextScopeId,
    contextId: ContextId,
    input: StoreUpdateContextInput,
  ): PreparedContextWrite {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    assertValidContextVersion(input.expectedVersion, "Context expectedVersion");

    const entry = this.#requireEntry(scopeId, contextId);
    if (entry.invalidatedAt !== undefined) {
      throw new ContextInvalidatedError(scopeId, contextId);
    }

    const latest = entry.versions[entry.versions.length - 1];
    if (latest === undefined) {
      throw new Error("Context entry invariant violated: no versions stored.");
    }
    if (input.expectedVersion !== latest.version) {
      throw new ContextVersionConflictError(
        scopeId,
        contextId,
        input.expectedVersion,
        input.revealCurrentVersionOnConflict ? latest.version : undefined,
      );
    }
    if (entry.versions.length >= this.#maxVersionsPerEntry) {
      throw new ContextLimitError(
        "maxContextVersionsPerEntry",
        this.#maxVersionsPerEntry,
      );
    }

    // Validate every field before mutating entry state so invalid updates are atomic.
    const title =
      input.title !== undefined
        ? normalizeBoundedText(
            input.title,
            "Context title",
            MAX_CONTEXT_TITLE_LENGTH,
          )
        : latest.title;
    const content = normalizeContent(input.content, this.#maxContentBytes);
    const source =
      input.source !== undefined
        ? normalizeBoundedText(
            input.source,
            "Context provenance source",
            MAX_CONTEXT_SOURCE_LENGTH,
          )
        : undefined;
    const tags = normalizeTags(input.tags);
    const metadata = normalizeMetadata(input.metadata);
    const references = this.#resolveReferences(scopeId, input.references);

    if (input.sourceTaskId !== undefined) {
      assertValidIdentifier(input.sourceTaskId, "Context sourceTaskId");
    }

    const createdAt = readClock(
      this.#clock,
      "SharedContextStore clock",
      entry.lastTimestamp,
    );
    const nextVersion = latest.version + 1;
    const provenance: ContextProvenance = Object.freeze({
      producerSubjectId: input.actor.id,
      producerKind: input.actor.kind,
      ...(input.actor.agentId !== undefined
        ? { producerAgentId: input.actor.agentId }
        : {}),
      ...(input.sourceTaskId !== undefined
        ? { sourceTaskId: input.sourceTaskId }
        : {}),
      ...(source !== undefined ? { source } : {}),
      ...(tags !== undefined ? { tags } : {}),
      ...(metadata !== undefined ? { metadata } : {}),
    });

    const nextSnapshot: InternalContextVersion = Object.freeze({
      version: nextVersion,
      versionId: toContextVersionId(contextId, nextVersion),
      title,
      content,
      createdAt,
      provenance,
      previousVersionId: latest.versionId,
      ...(references !== undefined && references.length > 0
        ? { references }
        : {}),
    });

    return this.#prepareEntry({
      ...entry,
      versions: [...entry.versions, nextSnapshot],
      lastTimestamp: createdAt,
    }, nextSnapshot, entry);
  }

  prepareInvalidation(
    scopeId: ContextScopeId,
    contextId: ContextId,
    input: StoreInvalidateContextInput,
  ): PreparedContextWrite {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    if (input.expectedVersion !== undefined) {
      assertValidContextVersion(
        input.expectedVersion,
        "Context expectedVersion",
      );
    }

    const entry = this.#requireEntry(scopeId, contextId);
    if (entry.invalidatedAt !== undefined) {
      throw new ContextInvalidatedError(scopeId, contextId);
    }

    const latest = entry.versions[entry.versions.length - 1];
    if (latest === undefined) {
      throw new Error("Context entry invariant violated: no versions stored.");
    }
    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== latest.version
    ) {
      throw new ContextVersionConflictError(
        scopeId,
        contextId,
        input.expectedVersion,
        input.revealCurrentVersionOnConflict ? latest.version : undefined,
      );
    }

    const reason =
      input.reason !== undefined
        ? normalizeBoundedText(
            input.reason,
            "Context invalidation reason",
            MAX_CONTEXT_REASON_LENGTH,
          )
        : undefined;

    const invalidatedAt = readClock(
      this.#clock,
      "SharedContextStore clock",
      entry.lastTimestamp,
    );

    return this.#prepareEntry({
      ...entry,
      invalidatedAt,
      invalidationReason: reason,
      invalidatedBySubjectId: input.actor.id,
      lastTimestamp: invalidatedAt,
    }, latest, entry);
  }

  getOwnerSubjectId(
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): SubjectId | undefined {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    return this.#entries.get(toContextResourceId(scopeId, contextId))
      ?.ownerSubjectId;
  }

  get(
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): ContextRecord | undefined {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
    if (entry === undefined) {
      return undefined;
    }
    const latest = entry.versions[entry.versions.length - 1];
    return latest !== undefined ? buildContextRecord(entry, latest) : undefined;
  }

  getVersion(
    scopeId: ContextScopeId,
    contextId: ContextId,
    version: number,
  ): ContextRecord | undefined {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    assertValidContextVersion(version, "Context version");
    const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
    if (entry === undefined) {
      return undefined;
    }
    const snapshot = entry.versions[version - 1];
    return snapshot !== undefined
      ? buildContextRecord(entry, snapshot)
      : undefined;
  }

  getHistory(
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): readonly ContextRecord[] | undefined {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
    if (entry === undefined) {
      return undefined;
    }
    return Object.freeze(
      entry.versions.map((snapshot) => buildContextRecord(entry, snapshot)),
    );
  }

  has(scopeId: ContextScopeId, contextId: ContextId): boolean {
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    return this.#entries.has(toContextResourceId(scopeId, contextId));
  }

  listByScope(scopeId: ContextScopeId): readonly ContextRecord[] {
    assertValidContextScopeId(scopeId, "Context scopeId");
    const ids = this.#scopeIndex.get(scopeId);
    if (ids === undefined || ids.size === 0) {
      return Object.freeze([]);
    }
    const records: ContextRecord[] = [];
    for (const id of ids) {
      const entry = this.#entries.get(toContextResourceId(scopeId, id));
      if (entry === undefined) {
        continue;
      }
      const latest = entry.versions[entry.versions.length - 1];
      if (latest === undefined) {
        continue;
      }
      records.push(buildContextRecord(entry, latest));
    }
    return Object.freeze(records);
  }

  prepareTaskReference(
    taskId: TaskId,
    scopeId: ContextScopeId,
    contextId: ContextId,
    version: number,
    actorSubjectId: SubjectId,
    canRead: (scopeId: ContextScopeId, contextId: ContextId) => boolean,
  ): {
    readonly reference: TaskContextReferenceStatus;
    readonly kind: ContextKind;
    readonly commit?: () => void;
  } {
    assertValidIdentifier(taskId, "Task id");
    assertValidContextScopeId(scopeId, "Context scopeId");
    assertValidContextId(contextId, "Context id");
    assertValidContextVersion(version, "Context version");

    const { entry, snapshot } = this.#referenceTarget(scopeId, contextId, version);
    const existingBucket = this.#taskReferences.get(taskId);
    if (existingBucket !== undefined && existingBucket.scopeId !== scopeId) {
      if (!existingBucket.refs.some((ref) => canRead(ref.scopeId, ref.contextId))) {
        throw new Error("Cannot attach this context reference to the task.");
      }
      throw new ContextScopeMismatchError(existingBucket.scopeId, scopeId);
    }

    const refKey = `${contextId}:v${version}`;
    if (existingBucket !== undefined) {
      const alreadyRecorded = existingBucket.byKey.get(refKey);
      if (alreadyRecorded !== undefined) {
        return {
          reference: this.#buildTaskRefStatus(alreadyRecorded, entry),
          kind: entry.kind,
        };
      }
      if (existingBucket.refs.length >= MAX_TASK_CONTEXT_REFERENCES) {
        throw new ContextLimitError(
          "maxTaskContextReferences",
          MAX_TASK_CONTEXT_REFERENCES,
        );
      }
    }

    const referencedAt = readClock(
      this.#clock,
      "SharedContextStore clock",
      snapshot.createdAt,
    );
    const ref: InternalTaskContextRef = Object.freeze({
      taskId,
      scopeId,
      contextId,
      version,
      versionId: snapshot.versionId,
      referencedAt,
      referencedBySubjectId: actorSubjectId,
    });

    const bucket = existingBucket ?? {
      scopeId,
      refs: [],
      byKey: new Map<string, InternalTaskContextRef>(),
    };
    return {
      reference: this.#buildTaskRefStatus(ref, entry),
      kind: entry.kind,
      commit: () => {
        if (this.#taskReferences.get(taskId) !== existingBucket ||
            this.#requireEntry(scopeId, contextId) !== entry ||
            bucket.byKey.has(refKey) || bucket.refs.length >= MAX_TASK_CONTEXT_REFERENCES) {
          throw new Error("Context reference changed before commit.");
        }
        bucket.refs.push(ref);
        bucket.byKey.set(refKey, ref);
        this.#taskReferences.set(taskId, bucket);
      },
    };
  }

  getTaskReferences(taskId: TaskId): readonly TaskContextReferenceStatus[] {
    assertValidIdentifier(taskId, "Task id");
    const bucket = this.#taskReferences.get(taskId);
    if (bucket === undefined || bucket.refs.length === 0) {
      return Object.freeze([]);
    }
    const results: TaskContextReferenceStatus[] = [];
    for (const ref of bucket.refs) {
      const entry = this.#entries.get(
        toContextResourceId(ref.scopeId, ref.contextId),
      );
      if (entry === undefined) {
        continue;
      }
      results.push(this.#buildTaskRefStatus(ref, entry));
    }
    return Object.freeze(results);
  }

  #requireEntry(
    scopeId: ContextScopeId,
    contextId: ContextId,
  ): InternalContextEntry {
    const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
    if (entry === undefined) {
      throw new ContextNotFoundError(scopeId, contextId);
    }
    return entry;
  }

  #referenceTarget(scopeId: ContextScopeId, contextId: ContextId, version: number) {
    const entry = this.#requireEntry(scopeId, contextId);
    if (entry.invalidatedAt !== undefined) {
      throw new ContextInvalidatedError(scopeId, contextId);
    }
    const snapshot = entry.versions[version - 1];
    if (snapshot === undefined) {
      throw new ContextVersionNotFoundError(scopeId, contextId, version);
    }
    return { entry, snapshot };
  }

  #resolveReferences(
    scopeId: ContextScopeId,
    inputs: readonly ContextReferenceInput[] | undefined,
  ): readonly ContextReference[] | undefined {
    if (inputs === undefined || inputs.length === 0) {
      return undefined;
    }
    const resolved: ContextReference[] = [];
    for (const ref of inputs) {
      if (ref.scopeId !== scopeId) {
        throw new ContextScopeMismatchError(scopeId, ref.scopeId);
      }
      const { snapshot } = this.#referenceTarget(ref.scopeId, ref.contextId, ref.version);
      resolved.push(
        Object.freeze({
          scopeId: ref.scopeId,
          contextId: ref.contextId,
          version: ref.version,
          versionId: snapshot.versionId,
        }),
      );
    }
    return Object.freeze(resolved);
  }

  #buildTaskRefStatus(
    ref: InternalTaskContextRef,
    entry: InternalContextEntry,
  ): TaskContextReferenceStatus {
    const latest = entry.versions[entry.versions.length - 1];
    if (latest === undefined) {
      throw new Error("Context entry invariant violated: no versions stored.");
    }
    const status: ContextVersionStatus =
      entry.invalidatedAt !== undefined
        ? "invalidated"
        : ref.version === latest.version
          ? "active"
          : "superseded";
    return Object.freeze({
      taskId: ref.taskId,
      scopeId: ref.scopeId,
      contextId: ref.contextId,
      version: ref.version,
      versionId: ref.versionId,
      referencedAt: ref.referencedAt,
      referencedBySubjectId: ref.referencedBySubjectId,
      status,
      stale: status !== "active",
      latestVersion: latest.version,
      latestVersionId: latest.versionId,
    });
  }
}
