import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { isProxy } from "node:util/types";

// Node.js platform primitives for core crypto, monotonic timing, and proxy detection.

export function platformRandomBytes(size: number): Uint8Array {
  return randomBytes(size);
}

export function platformHmacSha256Hex(key: Uint8Array, message: string): string {
  return createHmac("sha256", key).update(message).digest("hex");
}

export function platformRandomUUID(): string {
  return randomUUID();
}

export function platformNowMs(): number {
  return performance.now();
}

export function platformIsProxy(value: unknown): boolean {
  return isProxy(value);
}

export function platformUtf8ByteLength(value: string): number {
  return Buffer.byteLength(value, "utf8");
}
