import { platformIsProxy } from "./platform.js";

import { assertPlainObject, isForbiddenKey } from "./runtime.js";

export const MAX_IMMUTABLE_DEPTH = 32;

const MAX_IMMUTABLE_NODES = 10_000;

interface CloneBudget {
  nodes: number;
  readonly strict?: boolean;
}

// Deep-clone and freeze plain data while rejecting accessors, symbols, cycles, and forbidden keys.
function cloneValue(
  value: unknown,
  ancestors: Set<object>,
  depth: number,
  budget: CloneBudget,
): unknown {
  if (
    value === null ||
    value === undefined ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError("Immutable data cannot contain non-finite numbers.");
    }
    return value;
  }

  if (typeof value !== "object") {
    throw new TypeError(
      `Unsupported value type in immutable data: ${typeof value}.`,
    );
  }

  if (budget.strict && platformIsProxy(value)) {
    throw new TypeError("Proxies are not plain data.");
  }
  if (ancestors.has(value)) {
    throw new TypeError("Circular reference detected in immutable data.");
  }

  if (depth > MAX_IMMUTABLE_DEPTH) {
    throw new TypeError(
      `Maximum clone depth (${MAX_IMMUTABLE_DEPTH}) exceeded.`,
    );
  }

  budget.nodes += 1;
  if (budget.nodes > MAX_IMMUTABLE_NODES) {
    throw new TypeError(
      `Maximum immutable node count (${MAX_IMMUTABLE_NODES}) exceeded.`,
    );
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getOwnPropertySymbols(value).length > 0) {
        throw new TypeError("Symbol keys are not allowed in immutable data.");
      }
      const keys = Object.getOwnPropertyNames(value);
      if (
        budget.strict &&
        (Object.getPrototypeOf(value) !== Array.prototype ||
          keys.length !== value.length + 1 ||
          keys.some((key, index) => index < value.length && key !== String(index)))
      ) {
        throw new TypeError("Expected a dense plain array.");
      }
      for (const key of keys) {
        if (isForbiddenKey(key)) {
          throw new TypeError(`Forbidden key in immutable data: ${key}`);
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (descriptor !== undefined && !("value" in descriptor)) {
          throw new TypeError(
            `Accessor property is not allowed in immutable data: ${key}`,
          );
        }
      }
      const copy: unknown[] = [];
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, index);
        if (descriptor === undefined) {
          copy.push(undefined);
          continue;
        }
        if (descriptor.get !== undefined || descriptor.set !== undefined) {
          throw new TypeError(
            `Accessor property is not allowed in immutable data: ${index}`,
          );
        }
        copy.push(cloneValue(descriptor.value, ancestors, depth + 1, budget));
      }
      return Object.freeze(copy);
    }

    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(
        "Immutable data must contain only plain objects, arrays, and primitive values.",
      );
    }

    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new TypeError("Symbol keys are not allowed in immutable data.");
    }

    const copy: Record<string, unknown> =
      prototype === null ? (Object.create(null) as Record<string, unknown>) : {};

    for (const key of Object.getOwnPropertyNames(value)) {
      if (isForbiddenKey(key)) {
        throw new TypeError(`Forbidden key in immutable data: ${key}`);
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined) {
        continue;
      }
      if (!("value" in descriptor)) {
        throw new TypeError(
          `Accessor property is not allowed in immutable data: ${key}`,
        );
      }
      if (!descriptor.enumerable) {
        if (budget.strict) throw new TypeError("Expected enumerable data.");
        continue;
      }
      Object.defineProperty(copy, key, {
        value: cloneValue(descriptor.value, ancestors, depth + 1, budget),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }

    return Object.freeze(copy);
  } finally {
    ancestors.delete(value);
  }
}

/** Returns a deeply frozen copy of validated plain data. */
export function cloneImmutable<T>(value: T): T {
  return cloneValue(value, new Set<object>(), 0, { nodes: 0 }) as T;
}

// Snapshot untrusted inputs before invoking collaborators. Never echo user keys.
export function clonePlainInput<T>(value: T, label: string): T {
  try {
    const copy = cloneValue(value, new Set(), 0, { nodes: 0, strict: true });
    assertPlainObject(copy, label);
    return copy as T;
  } catch {
    throw new TypeError(`${label} must contain only plain data properties.`);
  }
}

export function cloneMetadata(
  value: unknown,
  label: string,
): Readonly<Record<string, unknown>> {
  assertPlainObject(value, label);
  return cloneImmutable(value);
}
