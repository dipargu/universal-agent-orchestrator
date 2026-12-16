import { randomUUID } from "node:crypto";

import type { IsoTimestamp } from "../contracts/index.js";

/** Reloj inyectable que devuelve instantes ISO 8601 UTC. */
export type Clock = () => IsoTimestamp;

/** Generador inyectable de identificadores opacos. */
export type IdGenerator = () => string;

/** Reloj del sistema en UTC. */
export const systemClock: Clock = () => new Date().toISOString();

/** Generador por defecto basado en UUID aleatorio. */
export const defaultIdGenerator: IdGenerator = () => randomUUID();

const ISO_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** Comprueba que el valor es una cadena ISO 8601 UTC válida. */
export function isIsoUtcTimestamp(value: unknown): value is IsoTimestamp {
  return (
    typeof value === "string" &&
    ISO_UTC_PATTERN.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}
