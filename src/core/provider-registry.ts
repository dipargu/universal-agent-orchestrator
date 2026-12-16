import type { Provider, ProviderId } from "../contracts/index.js";
import { DuplicateEntityError } from "./errors.js";

function assertNonEmptyString(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

/**
 * Registro en memoria de proveedores.
 *
 * El registro conserva las instancias de proveedor para que puedan mantener
 * su propio estado interno; los metadatos de la lista devuelta son inmutables.
 */
export class ProviderRegistry {
  private readonly providers = new Map<ProviderId, Provider>();

  /** Registra un proveedor y rechaza identificadores duplicados. */
  register(provider: Provider): Provider {
    assertNonEmptyString(provider.id, "Provider id");
    assertNonEmptyString(provider.name, "Provider name");
    if (typeof provider.execute !== "function") {
      throw new TypeError("Provider execute must be a function.");
    }
    if (this.providers.has(provider.id)) {
      throw new DuplicateEntityError("provider", provider.id);
    }
    this.providers.set(provider.id, provider);
    return provider;
  }

  /** Devuelve el proveedor o `undefined` si no existe. */
  get(id: ProviderId): Provider | undefined {
    return this.providers.get(id);
  }

  /** Indica si existe un proveedor con ese identificador. */
  has(id: ProviderId): boolean {
    return this.providers.has(id);
  }

  /** Devuelve una lista congelada de proveedores en orden de inserción. */
  list(): readonly Provider[] {
    return Object.freeze([...this.providers.values()]);
  }
}
