import { randomUUID } from "node:crypto";

import type { IsoTimestamp, TokenUsage } from "../contracts/index.js";

/** Reloj inyectable que devuelve instantes ISO 8601 UTC. */
export type Clock = () => IsoTimestamp;

/** Generador inyectable de identificadores opacos. */
export type IdGenerator = () => string;

/** Reloj del sistema en UTC. */
export const systemClock: Clock = () => new Date().toISOString();

/** Generador por defecto basado en UUID aleatorio. */
export const defaultIdGenerator: IdGenerator = () => randomUUID();

const ISO_UTC_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const MAX_IDENTIFIER_LENGTH = 128;

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/** Comprueba que el valor es una cadena ISO 8601 UTC válida y existente en calendario. */
export function isIsoUtcTimestamp(value: unknown): value is IsoTimestamp {
  if (typeof value !== "string") {
    return false;
  }
  const match = ISO_UTC_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = match[7] ?? "";
  const millisecond =
    fraction.length === 0 ? 0 : Number(fraction.padEnd(3, "0"));

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return false;
  }

  const epoch = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute,
    second,
    millisecond,
  );
  if (Number.isNaN(epoch)) {
    return false;
  }
  const date = new Date(epoch);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second &&
    date.getUTCMilliseconds() === millisecond
  );
}

/** Comprueba si una clave de objeto es peligrosa para contaminación de prototipo. */
export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key);
}

/** Comprueba que un valor es un objeto plano (sin arrays ni instancias de clase). */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Valida que un valor sea un objeto plano. */
export function assertPlainObject(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
}

/** Resultado de leer una propiedad propia de datos sin invocar getters. */
export type OwnDataPropertyRead =
  | { readonly present: false }
  | { readonly present: true; readonly valid: false }
  | { readonly present: true; readonly valid: true; readonly value: unknown };

/** Lee una propiedad propia de datos sin ejecutar getters ni recorrer el prototipo. */
export function readOwnDataProperty(
  target: Record<string, unknown>,
  key: string,
): OwnDataPropertyRead {
  const descriptor = Object.getOwnPropertyDescriptor(target, key);
  if (descriptor === undefined) {
    return { present: false };
  }
  if (descriptor.get !== undefined || descriptor.set !== undefined) {
    return { present: true, valid: false };
  }
  return { present: true, valid: true, value: descriptor.value };
}

/**
 * Lee una propiedad de datos recorriendo la cadena de prototipos sin invocar
 * getters y rechazando cualquier descriptor accessor (propio o heredado).
 */
export function readSafeDataProperty(
  target: object,
  key: string,
  label: string,
): unknown {
  let current: object | null = target;
  const visited = new Set<object>();
  while (current !== null && current !== Object.prototype) {
    if (visited.has(current)) {
      break;
    }
    visited.add(current);
    const descriptor = Object.getOwnPropertyDescriptor(current, key);
    if (descriptor !== undefined) {
      if (descriptor.get !== undefined || descriptor.set !== undefined) {
        throw new TypeError(`${label} must not be an accessor property.`);
      }
      return descriptor.value;
    }
    current = Object.getPrototypeOf(current) as object | null;
  }
  return undefined;
}

/** Verifica que un objeto plano no contenga getters, símbolos ni claves peligrosas. */
export function assertSafePlainObject(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  assertPlainObject(value, label);
  if (Object.getOwnPropertySymbols(value).length > 0) {
    throw new TypeError(`${label} must not contain symbol keys.`);
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new TypeError(`${label} contains forbidden key: ${key}`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      descriptor !== undefined &&
      (descriptor.get !== undefined || descriptor.set !== undefined)
    ) {
      throw new TypeError(`${label} must not contain accessor property: ${key}`);
    }
  }
}

/** Comprueba que un valor es una cadena no vacía tras recortar espacios. */
export function assertNonEmptyString(
  value: unknown,
  label: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

/** Comprueba que un valor es un identificador seguro y compatible con políticas. */
export function isValidIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_IDENTIFIER_LENGTH &&
    IDENTIFIER_PATTERN.test(value)
  );
}

/** Valida un identificador opaco recibido en runtime. */
export function assertValidIdentifier(
  value: unknown,
  label: string,
): asserts value is string {
  if (!isValidIdentifier(value)) {
    throw new TypeError(`${label} must be a valid identifier.`);
  }
}

/** Valida que el reloj inyectado sea una función. */
export function assertClock(
  value: unknown,
  label: string,
): asserts value is Clock {
  if (typeof value !== "function") {
    throw new TypeError(`${label} must be a function.`);
  }
}

/** Valida que el generador de identificadores inyectado sea una función. */
export function assertIdGenerator(
  value: unknown,
  label: string,
): asserts value is IdGenerator {
  if (typeof value !== "function") {
    throw new TypeError(`${label} must be a function.`);
  }
}

/** Invoca un reloj y valida formato ISO UTC y coherencia temporal mínima. */
export function readClock(
  clock: Clock,
  label: string,
  notBefore?: IsoTimestamp,
): IsoTimestamp {
  const value: unknown = clock();
  if (!isIsoUtcTimestamp(value)) {
    throw new TypeError(`${label} returned an invalid ISO UTC timestamp.`);
  }
  if (notBefore !== undefined && Date.parse(value) < Date.parse(notBefore)) {
    throw new TypeError(
      `${label} returned a timestamp earlier than the previous reference.`,
    );
  }
  return value;
}

/** Invoca un generador de IDs y valida el identificador devuelto. */
export function generateIdentifier(
  idGenerator: IdGenerator,
  label: string,
): string {
  const value: unknown = idGenerator();
  assertValidIdentifier(value, label);
  return value;
}

/** Valida y congela un objeto `TokenUsage` en runtime. */
export function normalizeTokenUsage(value: unknown, label: string): TokenUsage {
  assertSafePlainObject(value, label);
  for (const key of Object.getOwnPropertyNames(value)) {
    if (key !== "inputTokens" && key !== "outputTokens") {
      throw new TypeError(`${label} contains unexpected property: ${key}`);
    }
  }
  const inputProp = readOwnDataProperty(value, "inputTokens");
  const outputProp = readOwnDataProperty(value, "outputTokens");
  if (!inputProp.present || !inputProp.valid || !outputProp.present || !outputProp.valid) {
    throw new TypeError(
      `${label} must contain non-negative safe integer token counts.`,
    );
  }
  const inputTokens = inputProp.value;
  const outputTokens = outputProp.value;
  if (
    typeof inputTokens !== "number" ||
    !Number.isSafeInteger(inputTokens) ||
    inputTokens < 0 ||
    typeof outputTokens !== "number" ||
    !Number.isSafeInteger(outputTokens) ||
    outputTokens < 0
  ) {
    throw new TypeError(
      `${label} must contain non-negative safe integer token counts.`,
    );
  }
  return Object.freeze({ inputTokens, outputTokens });
}
