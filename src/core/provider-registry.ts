import type { Provider, ProviderId } from "../contracts/index.js";
import { DuplicateEntityError } from "./errors.js";
import {
  assertNonEmptyString,
  assertValidIdentifier,
  readSafeDataProperty,
} from "./runtime.js";

/** Resumen inmutable de un proveedor sin exponer `execute` ni estado interno. */
export interface ProviderSummary {
  readonly id: ProviderId;
  readonly name: string;
}

interface RegisteredProvider {
  readonly summary: ProviderSummary;
  readonly provider: Provider;
}

/**
 * Registro en memoria de proveedores.
 *
 * El registro conserva las instancias de proveedor para que puedan mantener
 * su propio estado interno, pero congela su identidad (`id` y `name`) en el
 * momento del registro para evitar inconsistencias o mutaciones posteriores.
 */
export class ProviderRegistry {
  private readonly providers = new Map<ProviderId, RegisteredProvider>();

  /** Registra un proveedor bajo un identificador verificado y rechaza duplicados. */
  register(provider: Provider, verifiedId?: ProviderId): Provider {
    if (
      typeof provider !== "object" ||
      provider === null ||
      Array.isArray(provider)
    ) {
      throw new TypeError("Provider must be an object.");
    }

    const rawId =
      verifiedId !== undefined
        ? verifiedId
        : readSafeDataProperty(provider, "id", "Provider id");
    assertValidIdentifier(rawId, "Provider id");

    const rawName = readSafeDataProperty(provider, "name", "Provider name");
    assertNonEmptyString(rawName, "Provider name");

    const rawExecute = readSafeDataProperty(
      provider,
      "execute",
      "Provider execute",
    );
    if (typeof rawExecute !== "function") {
      throw new TypeError("Provider execute must be a function.");
    }

    if (this.providers.has(rawId)) {
      throw new DuplicateEntityError("provider", rawId);
    }

    const summary: ProviderSummary = Object.freeze({
      id: rawId,
      name: rawName,
    });
    this.providers.set(
      rawId,
      Object.freeze({
        summary,
        provider,
      }),
    );
    return provider;
  }

  /** Devuelve el proveedor o `undefined` si no existe. */
  get(id: ProviderId): Provider | undefined {
    assertValidIdentifier(id, "Provider id");
    return this.providers.get(id)?.provider;
  }

  /** Devuelve el resumen inmutable capturado en el registro o `undefined`. */
  getSummary(id: ProviderId): ProviderSummary | undefined {
    assertValidIdentifier(id, "Provider id");
    return this.providers.get(id)?.summary;
  }

  /** Indica si existe un proveedor con ese identificador. */
  has(id: ProviderId): boolean {
    assertValidIdentifier(id, "Provider id");
    return this.providers.has(id);
  }

  /** Devuelve una lista congelada de proveedores en orden de inserción. */
  list(): readonly Provider[] {
    return Object.freeze(
      [...this.providers.values()].map((entry) => entry.provider),
    );
  }

  /** Devuelve una lista congelada de resúmenes inmutables en orden de inserción. */
  listSummaries(): readonly ProviderSummary[] {
    return Object.freeze(
      [...this.providers.values()].map((entry) => entry.summary),
    );
  }
}
