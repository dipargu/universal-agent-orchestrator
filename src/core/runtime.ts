import { platformRandomUUID } from "./platform.js";

import type { IsoTimestamp, Provider, TokenUsage } from "../contracts/index.js";

// Adapter identity, independent of user-supplied names, IDs and result fields.
export const simulatedProviders = new WeakSet<Provider>();

export type Clock = () => IsoTimestamp;

export type IdGenerator = () => string;

export const systemClock: Clock = () => new Date().toISOString();

export const defaultIdGenerator: IdGenerator = () => platformRandomUUID();

const ISO_UTC_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const MAX_IDENTIFIER_LENGTH = 128;

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/** Checks that the value is a valid ISO 8601 UTC calendar timestamp. */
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

// Reject prototype-pollution keys.
export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function assertPlainObject(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
}

export type OwnDataPropertyRead =
  | { readonly present: false }
  | { readonly present: true; readonly valid: false }
  | { readonly present: true; readonly valid: true; readonly value: unknown };

// Read an own data property without invoking getters or walking the prototype.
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

// Walk the prototype chain to read a data property while rejecting own or inherited accessors.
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

// Reject plain objects with symbol keys, forbidden keys, or accessor properties.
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

export function assertNonEmptyString(
  value: unknown,
  label: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

export function isValidIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_IDENTIFIER_LENGTH &&
    IDENTIFIER_PATTERN.test(value)
  );
}

export function assertValidIdentifier(
  value: unknown,
  label: string,
): asserts value is string {
  if (!isValidIdentifier(value)) {
    throw new TypeError(`${label} must be a valid identifier.`);
  }
}

export function assertClock(
  value: unknown,
  label: string,
): asserts value is Clock {
  if (typeof value !== "function") {
    throw new TypeError(`${label} must be a function.`);
  }
}

export function assertIdGenerator(
  value: unknown,
  label: string,
): asserts value is IdGenerator {
  if (typeof value !== "function") {
    throw new TypeError(`${label} must be a function.`);
  }
}

// Check calendar order only. This clock cannot measure elapsed time.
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

export function generateIdentifier(
  idGenerator: IdGenerator,
  label: string,
): string {
  const value: unknown = idGenerator();
  assertValidIdentifier(value, label);
  return value;
}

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
