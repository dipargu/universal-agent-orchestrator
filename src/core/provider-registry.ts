import type { Provider, ProviderId } from "../contracts/index.js";
import { DuplicateEntityError } from "./errors.js";
import {
  assertNonEmptyString,
  assertValidIdentifier,
  readSafeDataProperty,
  simulatedProviders,
} from "./runtime.js";

export type ProviderProvenance = "real" | "simulated";

export interface RegisterProviderOptions {
  readonly provenance?: ProviderProvenance;
}

/** Immutable provider metadata without exposing `execute` or internal state. */
export interface ProviderSummary {
  readonly id: ProviderId;
  readonly name: string;
}

interface RegisteredProvider {
  readonly summary: ProviderSummary;
  readonly provider: Provider;
  readonly provenance: ProviderProvenance;
}

/**
 * In-memory provider registry.
 * Keeps live provider instances while freezing `id` and `name` at registration time.
 */
export class ProviderRegistry {
  private readonly providers = new Map<ProviderId, RegisteredProvider>();

  register(
    provider: Provider,
    verifiedId?: ProviderId,
    provenance?: ProviderProvenance,
  ): Provider {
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

    const isSimulatedAdapter = simulatedProviders.has(provider);
    if (
      provenance !== undefined &&
      provenance !== "real" &&
      provenance !== "simulated"
    ) {
      throw new TypeError(
        "Provider provenance must be 'real' or 'simulated'.",
      );
    }
    if (isSimulatedAdapter && provenance === "real") {
      throw new TypeError(
        "Simulated providers cannot be registered with real provenance.",
      );
    }
    const resolvedProvenance: ProviderProvenance = isSimulatedAdapter
      ? "simulated"
      : (provenance ?? "real");

    const summary: ProviderSummary = Object.freeze({
      id: rawId,
      name: rawName,
    });
    this.providers.set(
      rawId,
      Object.freeze({
        summary,
        provider,
        provenance: resolvedProvenance,
      }),
    );
    return provider;
  }

  getProvenance(id: ProviderId): ProviderProvenance | undefined {
    assertValidIdentifier(id, "Provider id");
    return this.providers.get(id)?.provenance;
  }

  get(id: ProviderId): Provider | undefined {
    assertValidIdentifier(id, "Provider id");
    return this.providers.get(id)?.provider;
  }

  getSummary(id: ProviderId): ProviderSummary | undefined {
    assertValidIdentifier(id, "Provider id");
    return this.providers.get(id)?.summary;
  }

  has(id: ProviderId): boolean {
    assertValidIdentifier(id, "Provider id");
    return this.providers.has(id);
  }

  list(): readonly Provider[] {
    return Object.freeze(
      [...this.providers.values()].map((entry) => entry.provider),
    );
  }

  listSummaries(): readonly ProviderSummary[] {
    return Object.freeze(
      [...this.providers.values()].map((entry) => entry.summary),
    );
  }
}
