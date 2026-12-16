/**
 * Clona datos planos (objetos y arrays) y los congela para evitar mutaciones
 * accidentales a través de referencias externas. Los valores no planos se
 * conservan tal cual; los metadatos deben ser datos serializables sencillos.
 */
function cloneValue(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (seen.has(value)) {
    return seen.get(value);
  }

  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) {
      copy.push(cloneValue(item, seen));
    }
    return Object.freeze(copy);
  }

  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype === Object.prototype || prototype === null) {
    const copy: Record<string, unknown> = {};
    seen.set(value, copy);
    for (const [key, nested] of Object.entries(value)) {
      copy[key] = cloneValue(nested, seen);
    }
    return Object.freeze(copy);
  }

  return value;
}

/** Devuelve una copia inmutable de un valor plano. */
export function cloneImmutable<T>(value: T): T {
  return cloneValue(value, new WeakMap<object, unknown>()) as T;
}
