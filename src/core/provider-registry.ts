import type { Provider, ProviderId } from "../contracts/index.js";
import { DuplicateEntityError } from "./errors.js";
import { assertNonEmptyString, assertValidIdentifier } from "./runtime.js";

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
    if (
      typeof provider !== "object" ||
      provider === null ||
      Array.isArray(provider)
    ) {
      throw new TypeError("Provider must be an object.");
    }
    const idDescriptor = Object.getOwnPropertyDescriptor(provider, "id");
    if (
      idDescriptor !== undefined &&
      (idDescriptor.get !== undefined || idDescriptor.set !== undefined)
    ) {
      throw new TypeError("Provider id must not be an accessor property.");
    }
    const nameDescriptor = Object.getOwnPropertyDescriptor(provider, "name");
    if (
      nameDescriptor !== undefined &&
      (nameDescriptor.get !== undefined || nameDescriptor.set !== undefined)
    ) {
      throw new TypeError("Provider name must not be an accessor property.");
    }
    assertValidIdentifier(provider.id, "Provider id");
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
    assertValidIdentifier(id, "Provider id");
    return this.providers.get(id);
  }

  /** Indica si existe un proveedor con ese identificador. */
  has(id: ProviderId): boolean {
    assertValidIdentifier(id, "Provider id");
    return this.providers.has(id);
  }

  /** Devuelve una lista congelada de proveedores en orden de inserción. */
  list(): readonly Provider[] {
    return Object.freeze([...this.providers.values()]);
  }
}
