// Generated from dist/core/ (with platform.browser.js) and dist/browser/ by dashboard/scripts/build-demo.mjs.
// Do not edit directly; modify src/ and re-run `npm run build && node dashboard/scripts/build-demo.mjs`.

const __UAO_CORE_BUNDLE = (function () {
  "use strict";
  const __factories = Object.create(null);
  const __cache = Object.create(null);
  function __resolveId(fromId, spec) {
    const base = fromId.split("/").slice(0, -1);
    for (const seg of spec.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") base.pop();
      else base.push(seg);
    }
    return base.join("/");
  }
  function __load(id) {
    if (__cache[id]) return __cache[id];
    const factory = __factories[id];
    if (!factory) {
      throw new Error("Unknown browser core module: " + id);
    }
    const exportsObj = {};
    __cache[id] = exportsObj;
    factory((spec) => __load(__resolveId(id, spec)), exportsObj);
    return exportsObj;
  }
  __factories["core/platform.js"] = function (__req, __exp) {
// Browser platform adapter for core crypto, monotonic timing, and proxy checks.
// Uses Web Crypto CSPRNG + RFC 2104 HMAC-SHA256 so audit opaque references preserve
// the same cryptographic semantics as Node.js without external dependencies.
const SHA256_K = Object.freeze([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
function getWebCrypto() {
    const candidate = globalThis.crypto;
    if (!candidate || typeof candidate.getRandomValues !== "function") {
        throw new Error("Web Crypto CSPRNG (crypto.getRandomValues) is required.");
    }
    return candidate;
}
function encodeUtf8(input) {
    const Ctor = globalThis.TextEncoder;
    if (typeof Ctor === "function") {
        return new Ctor().encode(input);
    }
    const out = [];
    for (let i = 0; i < input.length; i += 1) {
        let code = input.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
            const next = input.charCodeAt(i + 1);
            if (next >= 0xdc00 && next <= 0xdfff) {
                code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
                i += 1;
            }
            else {
                code = 0xfffd;
            }
        }
        else if (code >= 0xd800 && code <= 0xdfff) {
            code = 0xfffd;
        }
        if (code <= 0x7f) {
            out.push(code);
        }
        else if (code <= 0x7ff) {
            out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        }
        else if (code <= 0xffff) {
            out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
        else {
            out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }
    return Uint8Array.from(out);
}
function rotr(value, bits) {
    return (value >>> bits) | (value << (32 - bits));
}
function sha256Bytes(data) {
    const bitLenHi = Math.floor(data.length / 0x20000000);
    const bitLenLo = (data.length << 3) >>> 0;
    const paddedLen = (((data.length + 9 + 63) >> 6) << 6);
    const padded = new Uint8Array(paddedLen);
    padded.set(data);
    padded[data.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(paddedLen - 8, bitLenHi, false);
    view.setUint32(paddedLen - 4, bitLenLo, false);
    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
        for (let i = 0; i < 16; i += 1) {
            w[i] = view.getUint32(offset + i * 4, false);
        }
        for (let i = 16; i < 64; i += 1) {
            const w15 = w[i - 15];
            const w2 = w[i - 2];
            const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
            const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let a = h0;
        let b = h1;
        let c = h2;
        let d = h3;
        let e = h4;
        let f = h5;
        let g = h6;
        let h = h7;
        for (let i = 0; i < 64; i += 1) {
            const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            const ch = (e & f) ^ (~e & g);
            const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
            const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const temp2 = (s0 + maj) >>> 0;
            h = g;
            g = f;
            f = e;
            e = (d + temp1) >>> 0;
            d = c;
            c = b;
            b = a;
            a = (temp1 + temp2) >>> 0;
        }
        h0 = (h0 + a) >>> 0;
        h1 = (h1 + b) >>> 0;
        h2 = (h2 + c) >>> 0;
        h3 = (h3 + d) >>> 0;
        h4 = (h4 + e) >>> 0;
        h5 = (h5 + f) >>> 0;
        h6 = (h6 + g) >>> 0;
        h7 = (h7 + h) >>> 0;
    }
    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, h0, false);
    outView.setUint32(4, h1, false);
    outView.setUint32(8, h2, false);
    outView.setUint32(12, h3, false);
    outView.setUint32(16, h4, false);
    outView.setUint32(20, h5, false);
    outView.setUint32(24, h6, false);
    outView.setUint32(28, h7, false);
    return out;
}
function bytesToHex(bytes) {
    let hex = "";
    for (let i = 0; i < bytes.length; i += 1) {
        hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
}
function platformRandomBytes(size) {
    const buf = new Uint8Array(size);
    getWebCrypto().getRandomValues(buf);
    return buf;
}
function platformHmacSha256Hex(key, message) {
    const blockSize = 64;
    const keyBlock = new Uint8Array(blockSize);
    if (key.length > blockSize) {
        keyBlock.set(sha256Bytes(key));
    }
    else {
        keyBlock.set(key);
    }
    const oKeyPad = new Uint8Array(blockSize + 32);
    const msgBytes = encodeUtf8(message);
    const iKeyPad = new Uint8Array(blockSize + msgBytes.length);
    for (let i = 0; i < blockSize; i += 1) {
        const k = keyBlock[i];
        oKeyPad[i] = k ^ 0x5c;
        iKeyPad[i] = k ^ 0x36;
    }
    iKeyPad.set(msgBytes, blockSize);
    oKeyPad.set(sha256Bytes(iKeyPad), blockSize);
    return bytesToHex(sha256Bytes(oKeyPad));
}
function platformRandomUUID() {
    const webCrypto = getWebCrypto();
    if (typeof webCrypto.randomUUID === "function") {
        return webCrypto.randomUUID();
    }
    // RFC 4122 v4 fallback for non-secure origins (e.g. file://) using CSPRNG.
    const bytes = platformRandomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytesToHex(bytes);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function platformNowMs() {
    const perf = globalThis.performance;
    if (perf && typeof perf.now === "function") {
        return perf.now();
    }
    return Date.now();
}
// Browsers have no native JS isProxy host check; plain-object, prototype,
// accessor, symbol, cycle, and depth checks in immutable.ts remain enforced.
function platformIsProxy(_value) {
    return false;
}
function platformUtf8ByteLength(value) {
    return encodeUtf8(value).byteLength;
}
__exp.platformRandomBytes = platformRandomBytes;
__exp.platformHmacSha256Hex = platformHmacSha256Hex;
__exp.platformRandomUUID = platformRandomUUID;
__exp.platformNowMs = platformNowMs;
__exp.platformIsProxy = platformIsProxy;
__exp.platformUtf8ByteLength = platformUtf8ByteLength;

  };
  __factories["core/errors.js"] = function (__req, __exp) {
class DuplicateEntityError extends Error {
    entity;
    entityId;
    constructor(entity, entityId) {
        super(`Duplicate ${entity} identifier: ${entityId}`);
        this.name = "DuplicateEntityError";
        this.entity = entity;
        this.entityId = entityId;
    }
}
class TaskNotFoundError extends Error {
    taskId;
    constructor(taskId) {
        super(`Task not found: ${taskId}`);
        this.name = "TaskNotFoundError";
        this.taskId = taskId;
    }
}
class UnknownAgentError extends Error {
    agentId;
    constructor(agentId) {
        super(agentId !== undefined ? `Unknown agent: ${agentId}` : "Unknown agent.");
        this.name = "UnknownAgentError";
        this.agentId = agentId;
    }
}
class AgentDisabledError extends Error {
    agentId;
    constructor(agentId) {
        super(agentId !== undefined
            ? `Agent is disabled: ${agentId}`
            : "Agent is disabled.");
        this.name = "AgentDisabledError";
        this.agentId = agentId;
    }
}
class UnknownProviderError extends Error {
    providerId;
    constructor(providerId) {
        super(providerId !== undefined
            ? `Unknown provider: ${providerId}`
            : "Unknown provider.");
        this.name = "UnknownProviderError";
        this.providerId = providerId;
    }
}
class AgentNotAssignedError extends Error {
    taskId;
    constructor(taskId) {
        super(`Task has no assigned agent: ${taskId}`);
        this.name = "AgentNotAssignedError";
        this.taskId = taskId;
    }
}
class InvalidTaskTransitionError extends Error {
    from;
    to;
    constructor(from, to) {
        super(from !== undefined
            ? `Invalid task transition: ${from} -> ${to}`
            : `Invalid task transition to ${to}.`);
        this.name = "InvalidTaskTransitionError";
        this.from = from;
        this.to = to;
    }
}
class EngineBusyError extends Error {
    activeTaskId;
    constructor(activeTaskId) {
        super(activeTaskId !== undefined
            ? `TaskEngine is busy executing task: ${activeTaskId}`
            : "TaskEngine is busy executing another task.");
        this.name = "EngineBusyError";
        this.activeTaskId = activeTaskId;
    }
}
/** Thrown when trying to recover a slot while a task is still actively running. */
class InvalidExecutionRecoveryError extends Error {
    activeTaskId;
    constructor(activeTaskId) {
        super(activeTaskId !== undefined
            ? `Cannot recover execution slot while task "${activeTaskId}" is still actively running; cancel it or wait for timeout first.`
            : "Cannot recover execution slot while a task is still actively running; cancel it or wait for timeout first.");
        this.name = "InvalidExecutionRecoveryError";
        this.activeTaskId = activeTaskId;
    }
}
class PermissionDeniedError extends Error {
    decision;
    constructor(decision) {
        super(`Permission denied: ${decision.action} on ${decision.resource.type}:${decision.resource.id} for subject ${decision.subjectId} (${decision.reasonCode}${decision.policyId !== undefined ? `: ${decision.policyId}` : ""})`);
        this.name = "PermissionDeniedError";
        this.decision = decision;
    }
}
class ContextNotFoundError extends Error {
    scopeId;
    contextId;
    constructor(scopeId, contextId) {
        super(`Context not found: ${scopeId}:${contextId}`);
        this.name = "ContextNotFoundError";
        this.scopeId = scopeId;
        this.contextId = contextId;
    }
}
class ContextVersionNotFoundError extends Error {
    scopeId;
    contextId;
    version;
    constructor(scopeId, contextId, version) {
        super(`Context version not found: ${scopeId}:${contextId}:v${version}`);
        this.name = "ContextVersionNotFoundError";
        this.scopeId = scopeId;
        this.contextId = contextId;
        this.version = version;
    }
}
/** Thrown when updating or invalidating context with an incompatible expected version. */
class ContextVersionConflictError extends Error {
    scopeId;
    contextId;
    expectedVersion;
    currentVersion;
    constructor(scopeId, contextId, expectedVersion, currentVersion) {
        super(currentVersion !== undefined
            ? `Context version conflict on ${scopeId}:${contextId}: expected v${expectedVersion}, current is v${currentVersion}.`
            : `Context version conflict on ${scopeId}:${contextId}.`);
        this.name = "ContextVersionConflictError";
        this.scopeId = scopeId;
        this.contextId = contextId;
        this.expectedVersion = expectedVersion;
        this.currentVersion = currentVersion;
    }
}
class ContextInvalidatedError extends Error {
    scopeId;
    contextId;
    constructor(scopeId, contextId) {
        super(`Context is invalidated: ${scopeId}:${contextId}`);
        this.name = "ContextInvalidatedError";
        this.scopeId = scopeId;
        this.contextId = contextId;
    }
}
class ContextScopeMismatchError extends Error {
    expectedScopeId;
    receivedScopeId;
    constructor(expectedScopeId, receivedScopeId) {
        super(`Context scope mismatch: expected "${expectedScopeId}", received "${receivedScopeId}".`);
        this.name = "ContextScopeMismatchError";
        this.expectedScopeId = expectedScopeId;
        this.receivedScopeId = receivedScopeId;
    }
}
class ContextLimitError extends Error {
    limit;
    max;
    constructor(limit, max) {
        super(`Context limit exceeded (${limit}): maximum allowed is ${max}.`);
        this.name = "ContextLimitError";
        this.limit = limit;
        this.max = max;
    }
}
__exp.DuplicateEntityError = DuplicateEntityError;
__exp.TaskNotFoundError = TaskNotFoundError;
__exp.UnknownAgentError = UnknownAgentError;
__exp.AgentDisabledError = AgentDisabledError;
__exp.UnknownProviderError = UnknownProviderError;
__exp.AgentNotAssignedError = AgentNotAssignedError;
__exp.InvalidTaskTransitionError = InvalidTaskTransitionError;
__exp.EngineBusyError = EngineBusyError;
__exp.InvalidExecutionRecoveryError = InvalidExecutionRecoveryError;
__exp.PermissionDeniedError = PermissionDeniedError;
__exp.ContextNotFoundError = ContextNotFoundError;
__exp.ContextVersionNotFoundError = ContextVersionNotFoundError;
__exp.ContextVersionConflictError = ContextVersionConflictError;
__exp.ContextInvalidatedError = ContextInvalidatedError;
__exp.ContextScopeMismatchError = ContextScopeMismatchError;
__exp.ContextLimitError = ContextLimitError;

  };
  __factories["core/runtime.js"] = function (__req, __exp) {
const { platformRandomUUID } = __req("./platform.js");
// Adapter identity, independent of user-supplied names, IDs and result fields.
const simulatedProviders = new WeakSet();
const systemClock = () => new Date().toISOString();
const defaultIdGenerator = () => platformRandomUUID();
const ISO_UTC_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const MAX_IDENTIFIER_LENGTH = 128;
const FORBIDDEN_KEYS = new Set([
    "__proto__",
    "constructor",
    "prototype",
]);
/** Checks that the value is a valid ISO 8601 UTC calendar timestamp. */
function isIsoUtcTimestamp(value) {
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
    const millisecond = fraction.length === 0 ? 0 : Number(fraction.padEnd(3, "0"));
    if (month < 1 ||
        month > 12 ||
        day < 1 ||
        day > 31 ||
        hour > 23 ||
        minute > 59 ||
        second > 59) {
        return false;
    }
    const epoch = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
    if (Number.isNaN(epoch)) {
        return false;
    }
    const date = new Date(epoch);
    return (date.getUTCFullYear() === year &&
        date.getUTCMonth() + 1 === month &&
        date.getUTCDate() === day &&
        date.getUTCHours() === hour &&
        date.getUTCMinutes() === minute &&
        date.getUTCSeconds() === second &&
        date.getUTCMilliseconds() === millisecond);
}
// Reject prototype-pollution keys.
function isForbiddenKey(key) {
    return FORBIDDEN_KEYS.has(key);
}
function isPlainObject(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return false;
    }
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}
function assertPlainObject(value, label) {
    if (!isPlainObject(value)) {
        throw new TypeError(`${label} must be a plain object.`);
    }
}
// Read an own data property without invoking getters or walking the prototype.
function readOwnDataProperty(target, key) {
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
function readSafeDataProperty(target, key, label) {
    let current = target;
    const visited = new Set();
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
        current = Object.getPrototypeOf(current);
    }
    return undefined;
}
// Reject plain objects with symbol keys, forbidden keys, or accessor properties.
function assertSafePlainObject(value, label) {
    assertPlainObject(value, label);
    if (Object.getOwnPropertySymbols(value).length > 0) {
        throw new TypeError(`${label} must not contain symbol keys.`);
    }
    for (const key of Object.getOwnPropertyNames(value)) {
        if (FORBIDDEN_KEYS.has(key)) {
            throw new TypeError(`${label} contains forbidden key: ${key}`);
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (descriptor !== undefined &&
            (descriptor.get !== undefined || descriptor.set !== undefined)) {
            throw new TypeError(`${label} must not contain accessor property: ${key}`);
        }
    }
}
function assertNonEmptyString(value, label) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new TypeError(`${label} must be a non-empty string.`);
    }
}
function isValidIdentifier(value) {
    return (typeof value === "string" &&
        value.length > 0 &&
        value.length <= MAX_IDENTIFIER_LENGTH &&
        IDENTIFIER_PATTERN.test(value));
}
function assertValidIdentifier(value, label) {
    if (!isValidIdentifier(value)) {
        throw new TypeError(`${label} must be a valid identifier.`);
    }
}
function assertClock(value, label) {
    if (typeof value !== "function") {
        throw new TypeError(`${label} must be a function.`);
    }
}
function assertIdGenerator(value, label) {
    if (typeof value !== "function") {
        throw new TypeError(`${label} must be a function.`);
    }
}
// Check calendar order only. This clock cannot measure elapsed time.
function readClock(clock, label, notBefore) {
    const value = clock();
    if (!isIsoUtcTimestamp(value)) {
        throw new TypeError(`${label} returned an invalid ISO UTC timestamp.`);
    }
    if (notBefore !== undefined && Date.parse(value) < Date.parse(notBefore)) {
        throw new TypeError(`${label} returned a timestamp earlier than the previous reference.`);
    }
    return value;
}
function generateIdentifier(idGenerator, label) {
    const value = idGenerator();
    assertValidIdentifier(value, label);
    return value;
}
function normalizeTokenUsage(value, label) {
    assertSafePlainObject(value, label);
    for (const key of Object.getOwnPropertyNames(value)) {
        if (key !== "inputTokens" && key !== "outputTokens") {
            throw new TypeError(`${label} contains unexpected property: ${key}`);
        }
    }
    const inputProp = readOwnDataProperty(value, "inputTokens");
    const outputProp = readOwnDataProperty(value, "outputTokens");
    if (!inputProp.present || !inputProp.valid || !outputProp.present || !outputProp.valid) {
        throw new TypeError(`${label} must contain non-negative safe integer token counts.`);
    }
    const inputTokens = inputProp.value;
    const outputTokens = outputProp.value;
    if (typeof inputTokens !== "number" ||
        !Number.isSafeInteger(inputTokens) ||
        inputTokens < 0 ||
        typeof outputTokens !== "number" ||
        !Number.isSafeInteger(outputTokens) ||
        outputTokens < 0) {
        throw new TypeError(`${label} must contain non-negative safe integer token counts.`);
    }
    return Object.freeze({ inputTokens, outputTokens });
}
__exp.simulatedProviders = simulatedProviders;
__exp.systemClock = systemClock;
__exp.defaultIdGenerator = defaultIdGenerator;
__exp.isIsoUtcTimestamp = isIsoUtcTimestamp;
__exp.isForbiddenKey = isForbiddenKey;
__exp.isPlainObject = isPlainObject;
__exp.assertPlainObject = assertPlainObject;
__exp.readOwnDataProperty = readOwnDataProperty;
__exp.readSafeDataProperty = readSafeDataProperty;
__exp.assertSafePlainObject = assertSafePlainObject;
__exp.assertNonEmptyString = assertNonEmptyString;
__exp.isValidIdentifier = isValidIdentifier;
__exp.assertValidIdentifier = assertValidIdentifier;
__exp.assertClock = assertClock;
__exp.assertIdGenerator = assertIdGenerator;
__exp.readClock = readClock;
__exp.generateIdentifier = generateIdentifier;
__exp.normalizeTokenUsage = normalizeTokenUsage;

  };
  __factories["core/immutable.js"] = function (__req, __exp) {
const { platformIsProxy } = __req("./platform.js");
const { assertPlainObject, isForbiddenKey } = __req("./runtime.js");
const MAX_IMMUTABLE_DEPTH = 32;
const MAX_IMMUTABLE_NODES = 10_000;
// Deep-clone and freeze plain data while rejecting accessors, symbols, cycles, and forbidden keys.
function cloneValue(value, ancestors, depth, budget) {
    if (value === null ||
        value === undefined ||
        typeof value === "string" ||
        typeof value === "boolean") {
        return value;
    }
    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            throw new TypeError("Immutable data cannot contain non-finite numbers.");
        }
        return value;
    }
    if (typeof value !== "object") {
        throw new TypeError(`Unsupported value type in immutable data: ${typeof value}.`);
    }
    if (budget.strict && platformIsProxy(value)) {
        throw new TypeError("Proxies are not plain data.");
    }
    if (ancestors.has(value)) {
        throw new TypeError("Circular reference detected in immutable data.");
    }
    if (depth > MAX_IMMUTABLE_DEPTH) {
        throw new TypeError(`Maximum clone depth (${MAX_IMMUTABLE_DEPTH}) exceeded.`);
    }
    budget.nodes += 1;
    if (budget.nodes > MAX_IMMUTABLE_NODES) {
        throw new TypeError(`Maximum immutable node count (${MAX_IMMUTABLE_NODES}) exceeded.`);
    }
    ancestors.add(value);
    try {
        if (Array.isArray(value)) {
            if (Object.getOwnPropertySymbols(value).length > 0) {
                throw new TypeError("Symbol keys are not allowed in immutable data.");
            }
            const keys = Object.getOwnPropertyNames(value);
            if (budget.strict &&
                (Object.getPrototypeOf(value) !== Array.prototype ||
                    keys.length !== value.length + 1 ||
                    keys.some((key, index) => index < value.length && key !== String(index)))) {
                throw new TypeError("Expected a dense plain array.");
            }
            for (const key of keys) {
                if (isForbiddenKey(key)) {
                    throw new TypeError(`Forbidden key in immutable data: ${key}`);
                }
                const descriptor = Object.getOwnPropertyDescriptor(value, key);
                if (descriptor !== undefined && !("value" in descriptor)) {
                    throw new TypeError(`Accessor property is not allowed in immutable data: ${key}`);
                }
            }
            const copy = [];
            for (let index = 0; index < value.length; index += 1) {
                const descriptor = Object.getOwnPropertyDescriptor(value, index);
                if (descriptor === undefined) {
                    copy.push(undefined);
                    continue;
                }
                if (descriptor.get !== undefined || descriptor.set !== undefined) {
                    throw new TypeError(`Accessor property is not allowed in immutable data: ${index}`);
                }
                copy.push(cloneValue(descriptor.value, ancestors, depth + 1, budget));
            }
            return Object.freeze(copy);
        }
        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
            throw new TypeError("Immutable data must contain only plain objects, arrays, and primitive values.");
        }
        if (Object.getOwnPropertySymbols(value).length > 0) {
            throw new TypeError("Symbol keys are not allowed in immutable data.");
        }
        const copy = prototype === null ? Object.create(null) : {};
        for (const key of Object.getOwnPropertyNames(value)) {
            if (isForbiddenKey(key)) {
                throw new TypeError(`Forbidden key in immutable data: ${key}`);
            }
            const descriptor = Object.getOwnPropertyDescriptor(value, key);
            if (descriptor === undefined) {
                continue;
            }
            if (!("value" in descriptor)) {
                throw new TypeError(`Accessor property is not allowed in immutable data: ${key}`);
            }
            if (!descriptor.enumerable) {
                if (budget.strict)
                    throw new TypeError("Expected enumerable data.");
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
    }
    finally {
        ancestors.delete(value);
    }
}
/** Returns a deeply frozen copy of validated plain data. */
function cloneImmutable(value) {
    return cloneValue(value, new Set(), 0, { nodes: 0 });
}
// Snapshot untrusted inputs before invoking collaborators. Never echo user keys.
function clonePlainInput(value, label) {
    try {
        const copy = cloneValue(value, new Set(), 0, { nodes: 0, strict: true });
        assertPlainObject(copy, label);
        return copy;
    }
    catch {
        throw new TypeError(`${label} must contain only plain data properties.`);
    }
}
function cloneMetadata(value, label) {
    assertPlainObject(value, label);
    return cloneImmutable(value);
}
__exp.MAX_IMMUTABLE_DEPTH = MAX_IMMUTABLE_DEPTH;
__exp.cloneImmutable = cloneImmutable;
__exp.clonePlainInput = clonePlainInput;
__exp.cloneMetadata = cloneMetadata;

  };
  __factories["core/sanitization.js"] = function (__req, __exp) {
const DEFAULT_MAX_OUTPUT_LENGTH = 65_536;
const MAX_OUTPUT_LENGTH_LIMIT = 1_048_576;
const DEFAULT_MAX_ERROR_MESSAGE_LENGTH = 1_024;
const MAX_ERROR_MESSAGE_LENGTH_LIMIT = 16_384;
const REDACTED_PLACEHOLDER = "[REDACTED]";
const TRUNCATED_SUFFIX = "...[truncated]";
const MAX_ERROR_CODE_LENGTH = 128;
const REDACTION_SCAN_MARGIN = 4_096;
// Linear regexes (no nested quantifiers) to avoid ReDoS while redacting common secrets.
const SECRET_REDACTION_RULES = Object.freeze([
    // PEM private key blocks (complete or truncated).
    {
        pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
        replace: REDACTED_PLACEHOLDER,
    },
    // Credentials in http/https URLs.
    {
        pattern: /(\bhttps?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
        replace: `$1${REDACTED_PLACEHOLDER}:${REDACTED_PLACEHOLDER}@`,
    },
    // Bearer and Basic auth headers.
    {
        pattern: /\b(Bearer|Basic)([ \t]+)[A-Za-z0-9._~+/=-]{8,}/gi,
        replace: `$1$2${REDACTED_PLACEHOLDER}`,
    },
    // JWT tokens.
    {
        pattern: /\beyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
        replace: REDACTED_PLACEHOLDER,
    },
    // OpenAI and Anthropic keys.
    {
        pattern: /\bsk-(?:proj-|ant-[a-z0-9-]+-)?[A-Za-z0-9_-]{16,}\b/g,
        replace: REDACTED_PLACEHOLDER,
    },
    // Google API keys.
    {
        pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
        replace: REDACTED_PLACEHOLDER,
    },
    // GitHub tokens (classic and fine-grained).
    {
        pattern: /\b(?:(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
        replace: REDACTED_PLACEHOLDER,
    },
    // AWS access key IDs.
    {
        pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
        replace: REDACTED_PLACEHOLDER,
    },
    // Key-value assignments for common secret names.
    {
        pattern: /(\b(?:[A-Za-z0-9_]*_)?(?:api[-_]?key|access[-_]?token|refresh[-_]?token|auth[-_]?token|secret[-_]?key|client[-_]?secret|private[-_]?key|password|passwd|secret|token)\b[ \t]*[:=][ \t]*)(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s,;}"']+)/gi,
        replace: `$1${REDACTED_PLACEHOLDER}`,
    },
]);
function assertValidMaxOutputLength(value, label = "maxOutputLength") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_OUTPUT_LENGTH_LIMIT) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_OUTPUT_LENGTH_LIMIT}.`);
    }
}
function assertValidMaxErrorMessageLength(value, label = "maxErrorMessageLength") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_ERROR_MESSAGE_LENGTH_LIMIT) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_ERROR_MESSAGE_LENGTH_LIMIT}.`);
    }
}
function redactSecrets(text) {
    let result = text;
    for (const rule of SECRET_REDACTION_RULES) {
        result = result.replace(rule.pattern, rule.replace);
    }
    return result;
}
/** Returns true if the input matches any known secret or credential pattern. */
function containsKnownSecret(text) {
    return redactSecrets(text) !== text;
}
function limitTextLength(text, maxLength, forceTruncated = false) {
    if (!forceTruncated && text.length <= maxLength) {
        return text;
    }
    if (maxLength <= TRUNCATED_SUFFIX.length) {
        return text.slice(0, maxLength);
    }
    const keep = maxLength - TRUNCATED_SUFFIX.length;
    return `${text.slice(0, keep)}${TRUNCATED_SUFFIX}`;
}
function sanitizeBoundedText(text, maxLength) {
    const preTruncated = text.length > maxLength + REDACTION_SCAN_MARGIN;
    const boundedInput = preTruncated
        ? text.slice(0, maxLength + REDACTION_SCAN_MARGIN)
        : text;
    const redacted = redactSecrets(boundedInput);
    return limitTextLength(redacted, maxLength, preTruncated);
}
function sanitizeOutput(text, maxLength = DEFAULT_MAX_OUTPUT_LENGTH) {
    assertValidMaxOutputLength(maxLength, "maxOutputLength");
    return sanitizeBoundedText(text, maxLength);
}
function sanitizeErrorMessage(text, maxLength = DEFAULT_MAX_ERROR_MESSAGE_LENGTH) {
    assertValidMaxErrorMessageLength(maxLength, "maxErrorMessageLength");
    return sanitizeBoundedText(text, maxLength);
}
/** Fall back to `provider_failure` if the code is empty or contains a secret. */
function sanitizeErrorCode(code) {
    const trimmed = code.trim();
    const redacted = redactSecrets(trimmed);
    if (redacted !== trimmed || redacted.length === 0) {
        return "provider_failure";
    }
    return redacted.length > MAX_ERROR_CODE_LENGTH
        ? redacted.slice(0, MAX_ERROR_CODE_LENGTH)
        : redacted;
}
function createSanitizedTaskError(code, message, retryable, maxMessageLength = DEFAULT_MAX_ERROR_MESSAGE_LENGTH) {
    return Object.freeze({
        code: sanitizeErrorCode(code),
        message: sanitizeErrorMessage(message, maxMessageLength),
        retryable,
    });
}
__exp.DEFAULT_MAX_OUTPUT_LENGTH = DEFAULT_MAX_OUTPUT_LENGTH;
__exp.MAX_OUTPUT_LENGTH_LIMIT = MAX_OUTPUT_LENGTH_LIMIT;
__exp.DEFAULT_MAX_ERROR_MESSAGE_LENGTH = DEFAULT_MAX_ERROR_MESSAGE_LENGTH;
__exp.MAX_ERROR_MESSAGE_LENGTH_LIMIT = MAX_ERROR_MESSAGE_LENGTH_LIMIT;
__exp.REDACTED_PLACEHOLDER = REDACTED_PLACEHOLDER;
__exp.TRUNCATED_SUFFIX = TRUNCATED_SUFFIX;
__exp.assertValidMaxOutputLength = assertValidMaxOutputLength;
__exp.assertValidMaxErrorMessageLength = assertValidMaxErrorMessageLength;
__exp.redactSecrets = redactSecrets;
__exp.containsKnownSecret = containsKnownSecret;
__exp.limitTextLength = limitTextLength;
__exp.sanitizeOutput = sanitizeOutput;
__exp.sanitizeErrorMessage = sanitizeErrorMessage;
__exp.sanitizeErrorCode = sanitizeErrorCode;
__exp.createSanitizedTaskError = createSanitizedTaskError;

  };
  __factories["core/task-state-machine.js"] = function (__req, __exp) {
const { InvalidTaskTransitionError } = __req("./errors.js");
const { assertSafePlainObject, assertValidIdentifier, isIsoUtcTimestamp } = __req("./runtime.js");
const TASK_STATUSES = Object.freeze([
    "pending",
    "queued",
    "running",
    "succeeded",
    "failed",
    "cancelled",
]);
/** Terminal statuses cannot transition to any other status. */
const TERMINAL_TASK_STATUSES = Object.freeze([
    "succeeded",
    "failed",
    "cancelled",
]);
function allow(...statuses) {
    return Object.freeze(statuses);
}
const ALLOWED_TRANSITIONS = Object.freeze({
    pending: allow("queued", "cancelled"),
    queued: allow("running", "cancelled"),
    running: allow("succeeded", "failed", "cancelled"),
    succeeded: allow(),
    failed: allow(),
    cancelled: allow(),
});
function isTaskStatus(value) {
    return (typeof value === "string" &&
        TASK_STATUSES.includes(value));
}
function isTerminalTaskStatus(status) {
    return TERMINAL_TASK_STATUSES.includes(status);
}
function getAllowedTaskTransitions(status) {
    return ALLOWED_TRANSITIONS[status];
}
function canTransitionTaskStatus(from, to) {
    return ALLOWED_TRANSITIONS[from].includes(to);
}
function assertTaskTransition(from, to) {
    if (!canTransitionTaskStatus(from, to)) {
        throw new InvalidTaskTransitionError(from, to);
    }
}
/** Applies a validated transition and returns a frozen copy; leaves the original task unchanged. */
function transitionTask(task, to, timestamp, options) {
    assertSafePlainObject(task, "Task");
    if (!isTaskStatus(task.status)) {
        throw new TypeError(`Unknown task status: ${String(task.status)}`);
    }
    if (!isTaskStatus(to)) {
        throw new TypeError(`Unknown task status: ${String(to)}`);
    }
    if (!isIsoUtcTimestamp(task.createdAt)) {
        throw new TypeError("Task createdAt must be a valid ISO UTC timestamp.");
    }
    if (!isIsoUtcTimestamp(timestamp)) {
        throw new TypeError("Transition timestamp must be a valid ISO UTC timestamp.");
    }
    if (Date.parse(timestamp) < Date.parse(task.createdAt)) {
        throw new TypeError("Transition timestamp cannot precede task creation timestamp.");
    }
    if (options !== undefined) {
        assertSafePlainObject(options, "Task transition options");
        if (options.assignedAgentId !== undefined) {
            assertValidIdentifier(options.assignedAgentId, "Task assignedAgentId");
        }
    }
    assertTaskTransition(task.status, to);
    const nextTask = Object.freeze({
        ...task,
        status: to,
        ...(options?.assignedAgentId !== undefined
            ? { assignedAgentId: options.assignedAgentId }
            : {}),
    });
    return Object.freeze({
        task: nextTask,
        from: task.status,
        to,
        timestamp,
    });
}
__exp.TASK_STATUSES = TASK_STATUSES;
__exp.TERMINAL_TASK_STATUSES = TERMINAL_TASK_STATUSES;
__exp.isTaskStatus = isTaskStatus;
__exp.isTerminalTaskStatus = isTerminalTaskStatus;
__exp.getAllowedTaskTransitions = getAllowedTaskTransitions;
__exp.canTransitionTaskStatus = canTransitionTaskStatus;
__exp.assertTaskTransition = assertTaskTransition;
__exp.transitionTask = transitionTask;

  };
  __factories["core/agent-registry.js"] = function (__req, __exp) {
const { DuplicateEntityError } = __req("./errors.js");
const { cloneMetadata } = __req("./immutable.js");
const { assertNonEmptyString, assertSafePlainObject, assertValidIdentifier } = __req("./runtime.js");
/** Stores frozen agent copies in memory without mutating caller inputs. */
class AgentRegistry {
    agents = new Map();
    register(agent) {
        assertSafePlainObject(agent, "Agent");
        assertValidIdentifier(agent.id, "Agent id");
        assertNonEmptyString(agent.name, "Agent name");
        assertValidIdentifier(agent.providerId, "Agent providerId");
        if (agent.role !== "orchestrator" && agent.role !== "worker") {
            throw new TypeError(`Unknown agent role: ${String(agent.role)}`);
        }
        if (agent.tier !== "free" && agent.tier !== "premium") {
            throw new TypeError(`Unknown agent tier: ${String(agent.tier)}`);
        }
        if (typeof agent.enabled !== "boolean") {
            throw new TypeError("Agent enabled must be a boolean.");
        }
        if (this.agents.has(agent.id)) {
            throw new DuplicateEntityError("agent", agent.id);
        }
        const metadata = agent.metadata !== undefined
            ? cloneMetadata(agent.metadata, "Agent metadata")
            : undefined;
        const stored = Object.freeze({
            id: agent.id,
            name: agent.name,
            providerId: agent.providerId,
            role: agent.role,
            tier: agent.tier,
            enabled: agent.enabled,
            ...(metadata !== undefined ? { metadata } : {}),
        });
        this.agents.set(agent.id, stored);
        return stored;
    }
    get(id) {
        assertValidIdentifier(id, "Agent id");
        return this.agents.get(id);
    }
    has(id) {
        assertValidIdentifier(id, "Agent id");
        return this.agents.has(id);
    }
    list() {
        return Object.freeze([...this.agents.values()]);
    }
}
__exp.AgentRegistry = AgentRegistry;

  };
  __factories["core/task-registry.js"] = function (__req, __exp) {
const { DuplicateEntityError, TaskNotFoundError } = __req("./errors.js");
const { cloneMetadata } = __req("./immutable.js");
const { assertClock, assertIdGenerator, assertNonEmptyString, assertSafePlainObject, assertValidIdentifier, defaultIdGenerator, generateIdentifier, isIsoUtcTimestamp, readClock, systemClock } = __req("./runtime.js");
const { isTaskStatus, transitionTask } = __req("./task-state-machine.js");
function isTaskPriority(value) {
    return value === "low" || value === "normal" || value === "high";
}
/** Stores frozen tasks in memory; updates happen only through validated transitions. */
class TaskRegistry {
    tasks = new Map();
    lastTimestamps = new Map();
    clock;
    idGenerator;
    constructor(options = {}) {
        assertSafePlainObject(options, "TaskRegistry options");
        if (options.clock !== undefined) {
            assertClock(options.clock, "TaskRegistry clock");
        }
        if (options.idGenerator !== undefined) {
            assertIdGenerator(options.idGenerator, "TaskRegistry idGenerator");
        }
        this.clock = options.clock ?? systemClock;
        this.idGenerator = options.idGenerator ?? defaultIdGenerator;
    }
    create(input) {
        assertSafePlainObject(input, "Task input");
        assertNonEmptyString(input.description, "Task description");
        const priority = input.priority ?? "normal";
        if (!isTaskPriority(priority)) {
            throw new TypeError(`Unknown task priority: ${String(priority)}`);
        }
        let id;
        if (input.id !== undefined) {
            assertValidIdentifier(input.id, "Task id");
            id = input.id;
        }
        else {
            id = generateIdentifier(this.idGenerator, "Task id");
        }
        if (this.tasks.has(id)) {
            throw new DuplicateEntityError("task", id);
        }
        if (input.parentId !== undefined) {
            assertValidIdentifier(input.parentId, "Task parentId");
            if (input.parentId === id) {
                throw new TypeError("Task parentId cannot reference the task itself.");
            }
        }
        if (input.assignedAgentId !== undefined) {
            assertValidIdentifier(input.assignedAgentId, "Task assignedAgentId");
        }
        const metadata = input.metadata !== undefined
            ? cloneMetadata(input.metadata, "Task metadata")
            : undefined;
        const createdAt = readClock(this.clock, "TaskRegistry clock");
        const task = Object.freeze({
            id,
            description: input.description,
            status: "pending",
            priority,
            createdAt,
            ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
            ...(input.assignedAgentId !== undefined
                ? { assignedAgentId: input.assignedAgentId }
                : {}),
            ...(metadata !== undefined ? { metadata } : {}),
        });
        this.tasks.set(id, task);
        this.lastTimestamps.set(id, createdAt);
        return task;
    }
    get(id) {
        assertValidIdentifier(id, "Task id");
        return this.tasks.get(id);
    }
    has(id) {
        assertValidIdentifier(id, "Task id");
        return this.tasks.has(id);
    }
    list() {
        return Object.freeze([...this.tasks.values()]);
    }
    listByStatus(status) {
        if (!isTaskStatus(status)) {
            throw new TypeError(`Unknown task status: ${String(status)}`);
        }
        return Object.freeze([...this.tasks.values()].filter((task) => task.status === status));
    }
    getLastTimestamp(id) {
        assertValidIdentifier(id, "Task id");
        return this.lastTimestamps.get(id) ?? this.tasks.get(id)?.createdAt;
    }
    transition(id, toStatus, update, explicitTimestamp) {
        assertValidIdentifier(id, "Task id");
        const current = this.tasks.get(id);
        if (current === undefined) {
            throw new TaskNotFoundError(id);
        }
        if (!isTaskStatus(toStatus)) {
            throw new TypeError(`Unknown task status: ${String(toStatus)}`);
        }
        if (update !== undefined) {
            assertSafePlainObject(update, "Task transition update");
            if (update.assignedAgentId !== undefined) {
                assertValidIdentifier(update.assignedAgentId, "Task assignedAgentId");
            }
        }
        const lastTimestamp = this.lastTimestamps.get(id) ?? current.createdAt;
        let timestamp;
        if (explicitTimestamp !== undefined) {
            if (!isIsoUtcTimestamp(explicitTimestamp)) {
                throw new TypeError("TaskRegistry transition timestamp must be a valid ISO UTC timestamp.");
            }
            if (Date.parse(explicitTimestamp) < Date.parse(lastTimestamp)) {
                throw new TypeError("TaskRegistry transition timestamp cannot precede the previous reference.");
            }
            timestamp = explicitTimestamp;
        }
        else {
            timestamp = readClock(this.clock, "TaskRegistry clock", lastTimestamp);
        }
        const transition = transitionTask(current, toStatus, timestamp, update);
        this.tasks.set(id, transition.task);
        this.lastTimestamps.set(id, timestamp);
        return transition.task;
    }
}
__exp.TaskRegistry = TaskRegistry;

  };
  __factories["core/provider-registry.js"] = function (__req, __exp) {
const { DuplicateEntityError } = __req("./errors.js");
const { assertNonEmptyString, assertValidIdentifier, readSafeDataProperty, simulatedProviders } = __req("./runtime.js");
/**
 * In-memory provider registry.
 * Keeps live provider instances while freezing `id` and `name` at registration time.
 */
class ProviderRegistry {
    providers = new Map();
    register(provider, verifiedId, provenance) {
        if (typeof provider !== "object" ||
            provider === null ||
            Array.isArray(provider)) {
            throw new TypeError("Provider must be an object.");
        }
        const rawId = verifiedId !== undefined
            ? verifiedId
            : readSafeDataProperty(provider, "id", "Provider id");
        assertValidIdentifier(rawId, "Provider id");
        const rawName = readSafeDataProperty(provider, "name", "Provider name");
        assertNonEmptyString(rawName, "Provider name");
        const rawExecute = readSafeDataProperty(provider, "execute", "Provider execute");
        if (typeof rawExecute !== "function") {
            throw new TypeError("Provider execute must be a function.");
        }
        if (this.providers.has(rawId)) {
            throw new DuplicateEntityError("provider", rawId);
        }
        const isSimulatedAdapter = simulatedProviders.has(provider);
        if (provenance !== undefined &&
            provenance !== "real" &&
            provenance !== "simulated") {
            throw new TypeError("Provider provenance must be 'real' or 'simulated'.");
        }
        if (isSimulatedAdapter && provenance === "real") {
            throw new TypeError("Simulated providers cannot be registered with real provenance.");
        }
        const resolvedProvenance = isSimulatedAdapter
            ? "simulated"
            : (provenance ?? "real");
        const summary = Object.freeze({
            id: rawId,
            name: rawName,
        });
        this.providers.set(rawId, Object.freeze({
            summary,
            provider,
            provenance: resolvedProvenance,
        }));
        return provider;
    }
    getProvenance(id) {
        assertValidIdentifier(id, "Provider id");
        return this.providers.get(id)?.provenance;
    }
    get(id) {
        assertValidIdentifier(id, "Provider id");
        return this.providers.get(id)?.provider;
    }
    getSummary(id) {
        assertValidIdentifier(id, "Provider id");
        return this.providers.get(id)?.summary;
    }
    has(id) {
        assertValidIdentifier(id, "Provider id");
        return this.providers.has(id);
    }
    list() {
        return Object.freeze([...this.providers.values()].map((entry) => entry.provider));
    }
    listSummaries() {
        return Object.freeze([...this.providers.values()].map((entry) => entry.summary));
    }
}
__exp.ProviderRegistry = ProviderRegistry;

  };
  __factories["core/permission-engine.js"] = function (__req, __exp) {
const { assertClock, assertSafePlainObject, isValidIdentifier, readClock, systemClock } = __req("./runtime.js");
const SUBJECT_KINDS = Object.freeze([
    "agent",
    "system",
    "operator",
]);
const RESOURCE_TYPES = new Set([
    "task",
    "agent",
    "provider",
    "result",
    "policy",
    "audit",
    "event",
    "system",
    "context",
]);
const ALLOWED_SUBJECT_KEYS = new Set([
    "id",
    "kind",
    "agentId",
    "taskId",
]);
const ALLOWED_RESOURCE_KEYS = new Set(["type", "id"]);
const ALLOWED_REQUEST_KEYS = new Set([
    "subject",
    "action",
    "resource",
]);
const SUBJECT_PATTERN = /^[A-Za-z0-9*][A-Za-z0-9*._:-]*$/;
const ACTION_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9-]*)+$/;
const ACTION_POLICY_PATTERN = /^(?:\*|[a-z][a-z0-9]*(?:\.(?:[a-z][a-z0-9-]*|\*))+)$/;
const RESOURCE_TYPE_PATTERN = /^[a-z][a-z0-9-]*$/;
const RESOURCE_PATTERN = /^(?:\*|[a-z][a-z0-9-]*:(?:[A-Za-z0-9*][A-Za-z0-9*._:-]*|\*))$/;
function patternToRegExp(pattern) {
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`^${escaped.replace(/\*/g, ".*")}$`);
}
function patternSpecificity(pattern) {
    return pattern.replace(/\*/g, "").length;
}
function compilePatterns(patterns) {
    return Object.freeze(patterns.map((pattern) => Object.freeze({
        pattern,
        regex: patternToRegExp(pattern),
        specificity: patternSpecificity(pattern),
    })));
}
function validatePatternList(value, label, policyId, pattern) {
    if (!Array.isArray(value) || value.length === 0) {
        throw new TypeError(`Policy "${policyId}" must define a non-empty ${label} list.`);
    }
    const result = [];
    for (const raw of value) {
        if (typeof raw !== "string" || !pattern.test(raw)) {
            throw new TypeError(`Policy "${policyId}" has an invalid ${label} pattern.`);
        }
        result.push(raw);
    }
    return Object.freeze(result);
}
function validatePolicy(raw, index) {
    assertSafePlainObject(raw, `Policy at index ${index}`);
    const id = raw["id"];
    if (!isValidIdentifier(id)) {
        throw new TypeError(`Policy at index ${index} has an invalid id.`);
    }
    const effect = raw["effect"];
    if (effect !== "allow" && effect !== "deny") {
        throw new TypeError(`Policy "${id}" has an invalid effect.`);
    }
    const subjects = validatePatternList(raw["subjects"], "subjects", id, SUBJECT_PATTERN);
    const actions = validatePatternList(raw["actions"], "actions", id, ACTION_POLICY_PATTERN);
    const resources = validatePatternList(raw["resources"], "resources", id, RESOURCE_PATTERN);
    let description;
    if (raw["description"] !== undefined) {
        const rawDescription = raw["description"];
        if (typeof rawDescription !== "string" || rawDescription.trim().length === 0) {
            throw new TypeError(`Policy "${id}" has an invalid description.`);
        }
        description = rawDescription;
    }
    const policy = {
        id,
        effect,
        subjects,
        actions,
        resources,
        ...(description !== undefined ? { description } : {}),
    };
    return Object.freeze(policy);
}
function compilePolicies(policies) {
    const seen = new Set();
    const compiled = [];
    for (const [index, raw] of policies.entries()) {
        const policy = validatePolicy(raw, index);
        if (seen.has(policy.id)) {
            throw new TypeError(`Duplicate policy id: ${policy.id}`);
        }
        seen.add(policy.id);
        compiled.push({
            policy,
            subjects: compilePatterns(policy.subjects),
            actions: compilePatterns(policy.actions),
            resources: compilePatterns(policy.resources),
        });
    }
    return Object.freeze(compiled);
}
/** Validates and freezes a `Subject` from a trust boundary. */
function normalizeSubject(value) {
    assertSafePlainObject(value, "Permission subject");
    for (const key of Object.getOwnPropertyNames(value)) {
        if (!ALLOWED_SUBJECT_KEYS.has(key)) {
            throw new TypeError(`Permission subject contains unexpected property: ${key}`);
        }
    }
    const id = value["id"];
    if (!isValidIdentifier(id)) {
        throw new TypeError("Permission subject id is invalid.");
    }
    const kind = value["kind"];
    if (typeof kind !== "string" || !SUBJECT_KINDS.includes(kind)) {
        throw new TypeError("Permission subject kind is invalid.");
    }
    const rawAgentId = value["agentId"];
    let agentId;
    if (kind === "agent") {
        if (!isValidIdentifier(rawAgentId)) {
            throw new TypeError("Agent subject requires a valid agentId.");
        }
        if (id.startsWith("system:") || id.startsWith("operator:")) {
            throw new TypeError("Agent subject id cannot use a non-agent prefix.");
        }
        if (id.startsWith("agent:") && id.slice("agent:".length) !== rawAgentId) {
            throw new TypeError("Agent subject id must match its declared agentId.");
        }
        agentId = rawAgentId;
    }
    else {
        if (rawAgentId !== undefined) {
            throw new TypeError("Only agent subjects may declare agentId.");
        }
        if (kind === "system" && (id.startsWith("agent:") || id.startsWith("operator:"))) {
            throw new TypeError("System subject id cannot use a non-system prefix.");
        }
        if (kind === "operator" && (id.startsWith("agent:") || id.startsWith("system:"))) {
            throw new TypeError("Operator subject id cannot use a non-operator prefix.");
        }
    }
    const rawTaskId = value["taskId"];
    let taskId;
    if (rawTaskId !== undefined) {
        if (!isValidIdentifier(rawTaskId)) {
            throw new TypeError("Permission subject taskId is invalid.");
        }
        taskId = rawTaskId;
    }
    const subject = {
        id,
        kind: kind,
        ...(agentId !== undefined ? { agentId } : {}),
        ...(taskId !== undefined ? { taskId } : {}),
    };
    return Object.freeze(subject);
}
function validateAction(value) {
    if (typeof value !== "string" || !ACTION_PATTERN.test(value)) {
        throw new TypeError("Permission action is invalid.");
    }
    return value;
}
function validateResource(value) {
    assertSafePlainObject(value, "Permission resource");
    for (const key of Object.getOwnPropertyNames(value)) {
        if (!ALLOWED_RESOURCE_KEYS.has(key)) {
            throw new TypeError(`Permission resource contains unexpected property: ${key}`);
        }
    }
    const type = value["type"];
    if (typeof type !== "string" ||
        !RESOURCE_TYPE_PATTERN.test(type) ||
        !RESOURCE_TYPES.has(type)) {
        throw new TypeError("Permission resource type is invalid.");
    }
    const id = value["id"];
    if (!isValidIdentifier(id)) {
        throw new TypeError("Permission resource id is invalid.");
    }
    const resource = { type: type, id };
    return Object.freeze(resource);
}
function bestPatternSpecificity(patterns, value) {
    let best;
    for (const pattern of patterns) {
        if (pattern.regex.test(value)) {
            if (best === undefined || pattern.specificity > best) {
                best = pattern.specificity;
            }
        }
    }
    return best;
}
function scorePolicy(compiled, subjectId, action, resource) {
    const subjectScore = bestPatternSpecificity(compiled.subjects, subjectId);
    const actionScore = bestPatternSpecificity(compiled.actions, action);
    const resourceScore = bestPatternSpecificity(compiled.resources, resource);
    if (subjectScore === undefined || actionScore === undefined || resourceScore === undefined) {
        return undefined;
    }
    return subjectScore + actionScore + resourceScore;
}
function pickMoreSpecific(current, candidate) {
    if (current === undefined) {
        return candidate;
    }
    if (candidate.score > current.score) {
        return candidate;
    }
    if (candidate.score === current.score &&
        candidate.compiled.policy.id < current.compiled.policy.id) {
        return candidate;
    }
    return current;
}
function freezeDecision(decision) {
    return Object.freeze(decision);
}
/**
 * Deterministic permission evaluator (deny by default).
 * Any matching `deny` overrides `allow`. Ties with the same effect pick the
 * most specific pattern (most literal characters), then lowest policy ID.
 */
class PermissionEngine {
    #policies;
    #clock;
    constructor(options = {}) {
        assertSafePlainObject(options, "PermissionEngine options");
        const policies = options.policies ?? [];
        if (!Array.isArray(policies)) {
            throw new TypeError("Permission policies must be an array.");
        }
        if (options.clock !== undefined) {
            assertClock(options.clock, "PermissionEngine clock");
        }
        this.#clock = options.clock ?? systemClock;
        this.#policies = compilePolicies(policies);
    }
    authorize(request) {
        assertSafePlainObject(request, "Permission request");
        for (const key of Object.getOwnPropertyNames(request)) {
            if (!ALLOWED_REQUEST_KEYS.has(key)) {
                throw new TypeError(`Permission request contains unexpected property: ${key}`);
            }
        }
        const subject = normalizeSubject(request.subject);
        const action = validateAction(request.action);
        const resource = validateResource(request.resource);
        const canonicalResource = `${resource.type}:${resource.id}`;
        let denyWinner;
        let allowWinner;
        for (const compiled of this.#policies) {
            const score = scorePolicy(compiled, subject.id, action, canonicalResource);
            if (score === undefined) {
                continue;
            }
            const candidate = { compiled, score };
            if (compiled.policy.effect === "deny") {
                denyWinner = pickMoreSpecific(denyWinner, candidate);
            }
            else {
                allowWinner = pickMoreSpecific(allowWinner, candidate);
            }
        }
        const evaluatedAt = readClock(this.#clock, "PermissionEngine clock");
        if (denyWinner !== undefined) {
            return this.#decision({
                allowed: false,
                effect: "deny",
                reasonCode: "explicit-deny",
                reason: `Policy "${denyWinner.compiled.policy.id}" denies action "${action}" on resource "${canonicalResource}" for subject "${subject.id}".`,
                policyId: denyWinner.compiled.policy.id,
                subjectId: subject.id,
                action,
                resource,
                evaluatedAt,
            });
        }
        if (allowWinner !== undefined) {
            return this.#decision({
                allowed: true,
                effect: "allow",
                reasonCode: "explicit-allow",
                reason: `Policy "${allowWinner.compiled.policy.id}" allows action "${action}" on resource "${canonicalResource}" for subject "${subject.id}".`,
                policyId: allowWinner.compiled.policy.id,
                subjectId: subject.id,
                action,
                resource,
                evaluatedAt,
            });
        }
        return this.#decision({
            allowed: false,
            effect: "deny",
            reasonCode: "default-deny",
            reason: `No policy matched action "${action}" on resource "${canonicalResource}" for subject "${subject.id}"; denied by default.`,
            subjectId: subject.id,
            action,
            resource,
            evaluatedAt,
        });
    }
    listPolicies() {
        return Object.freeze(this.#policies.map((compiled) => compiled.policy));
    }
    #decision(decision) {
        return freezeDecision(decision);
    }
}
__exp.normalizeSubject = normalizeSubject;
__exp.PermissionEngine = PermissionEngine;

  };
  __factories["core/permission-audit-log.js"] = function (__req, __exp) {
const { platformHmacSha256Hex, platformRandomBytes } = __req("./platform.js");
const { assertSafePlainObject, assertValidIdentifier, isIsoUtcTimestamp, readOwnDataProperty } = __req("./runtime.js");
const DEFAULT_MAX_AUDIT_ENTRIES = 1_000;
/** Upper bound to prevent excessive in-memory buffer allocation. */
const MAX_AUDIT_ENTRIES_LIMIT = 100_000;
const ALLOWED_OPTIONS_KEYS = new Set(["maxEntries"]);
const AUDIT_SUBJECT_KINDS = new Set([
    "agent",
    "system",
    "operator",
]);
const AUDIT_RESOURCE_TYPES = new Set([
    "task",
    "agent",
    "provider",
    "result",
    "policy",
    "audit",
    "event",
    "system",
    "context",
]);
const AUDIT_EFFECTS = new Set(["allow", "deny"]);
const AUDIT_REASON_CODES = new Set([
    "explicit-deny",
    "explicit-allow",
    "default-deny",
]);
const AUDIT_RESOURCE_SCOPES = new Set(["entity", "collection", "singleton"]);
const AUDIT_ACTION_SPECS = new Map([
    [
        "provider.register",
        { category: "mutate", resourceType: "provider", kind: "entity" },
    ],
    [
        "provider.read",
        { category: "read", resourceType: "provider", kind: "entity" },
    ],
    [
        "provider.list",
        {
            category: "list",
            resourceType: "provider",
            kind: "collection",
            fixedResourceId: "all",
        },
    ],
    [
        "agent.register",
        { category: "mutate", resourceType: "agent", kind: "entity" },
    ],
    ["agent.read", { category: "read", resourceType: "agent", kind: "entity" }],
    [
        "agent.list",
        {
            category: "list",
            resourceType: "agent",
            kind: "collection",
            fixedResourceId: "all",
        },
    ],
    [
        "task.create",
        {
            category: "mutate",
            resourceType: "task",
            kind: "task-create",
            singletonResourceId: "new",
        },
    ],
    ["task.queue", { category: "mutate", resourceType: "task", kind: "entity" }],
    ["task.start", { category: "mutate", resourceType: "task", kind: "entity" }],
    ["task.cancel", { category: "mutate", resourceType: "task", kind: "entity" }],
    ["task.read", { category: "read", resourceType: "task", kind: "entity" }],
    [
        "task.list",
        {
            category: "list",
            resourceType: "task",
            kind: "collection",
            fixedResourceId: "all",
        },
    ],
    ["result.read", { category: "read", resourceType: "result", kind: "entity" }],
    ["telemetry.task", { category: "read", resourceType: "task", kind: "entity" }],
    ["telemetry.agent", { category: "read", resourceType: "agent", kind: "entity" }],
    ["telemetry.context", { category: "read", resourceType: "context", kind: "entity" }],
    ["telemetry.scope", { category: "list", resourceType: "context", kind: "scoped-collection" }],
    ["telemetry.aggregate", {
            category: "read", resourceType: "system", kind: "singleton", fixedResourceIds: ["execution"],
        }],
    ["efficiency.evaluate", { category: "read", resourceType: "task", kind: "entity" }],
    ["efficiency.classify", { category: "mutate", resourceType: "task", kind: "entity" }],
    ["efficiency.aggregate", {
            category: "read", resourceType: "system", kind: "singleton", fixedResourceIds: ["efficiency"],
        }],
    [
        "context.create",
        { category: "mutate", resourceType: "context", kind: "entity" },
    ],
    [
        "context.read",
        { category: "read", resourceType: "context", kind: "entity" },
    ],
    [
        "context.list",
        {
            category: "list",
            resourceType: "context",
            kind: "scoped-collection",
        },
    ],
    [
        "context.update",
        { category: "mutate", resourceType: "context", kind: "entity" },
    ],
    [
        "context.update-any",
        { category: "mutate", resourceType: "context", kind: "entity" },
    ],
    [
        "context.invalidate",
        { category: "mutate", resourceType: "context", kind: "entity" },
    ],
    [
        "context.invalidate-any",
        { category: "mutate", resourceType: "context", kind: "entity" },
    ],
    [
        "context.reference",
        { category: "mutate", resourceType: "context", kind: "entity" },
    ],
    [
        "event.subscribe",
        {
            category: "event",
            resourceType: "event",
            kind: "singleton",
            fixedResourceIds: ["task", "context"],
        },
    ],
    [
        "audit.read",
        {
            category: "audit",
            resourceType: "audit",
            kind: "singleton",
            fixedResourceIds: ["permissions"],
        },
    ],
    [
        "system.read",
        {
            category: "system",
            resourceType: "system",
            kind: "singleton",
            fixedResourceIds: ["execution"],
        },
    ],
    [
        "system.recover",
        {
            category: "system",
            resourceType: "system",
            kind: "singleton",
            fixedResourceIds: ["execution"],
        },
    ],
]);
const AUDIT_ACTION_CATEGORIES = new Map(Array.from(AUDIT_ACTION_SPECS.entries(), ([action, spec]) => [
    action,
    spec.category,
]));
function assertValidMaxAuditEntries(value, label = "maxAuditEntries") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_AUDIT_ENTRIES_LIMIT) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_AUDIT_ENTRIES_LIMIT}.`);
    }
}
const OPAQUE_REF_HEX_LENGTH = 16;
function resolveResourceScope(spec, resourceType, rawResourceId, explicitScope) {
    if (resourceType !== spec.resourceType) {
        throw new TypeError("PermissionAuditLog resource.type does not match action.");
    }
    if (explicitScope !== undefined &&
        (typeof explicitScope !== "string" ||
            !AUDIT_RESOURCE_SCOPES.has(explicitScope))) {
        throw new TypeError("PermissionAuditLog resourceScope is invalid.");
    }
    switch (spec.kind) {
        case "entity":
            if (explicitScope !== undefined && explicitScope !== "entity") {
                throw new TypeError("PermissionAuditLog entity action requires entity resourceScope.");
            }
            return "entity";
        case "collection":
            if (rawResourceId !== spec.fixedResourceId) {
                throw new TypeError("PermissionAuditLog collection action requires predefined collection resource.");
            }
            if (explicitScope !== undefined && explicitScope !== "collection") {
                throw new TypeError("PermissionAuditLog collection action requires collection resourceScope.");
            }
            return "collection";
        case "scoped-collection":
            if (!rawResourceId.endsWith(":all") || rawResourceId.length <= ":all".length) {
                throw new TypeError("PermissionAuditLog scoped collection action requires <scope>:all resource.");
            }
            if (explicitScope !== undefined && explicitScope !== "collection") {
                throw new TypeError("PermissionAuditLog scoped collection action requires collection resourceScope.");
            }
            return "collection";
        case "singleton":
            if (!spec.fixedResourceIds.includes(rawResourceId)) {
                throw new TypeError("PermissionAuditLog singleton action requires predefined singleton resource.");
            }
            if (explicitScope !== undefined && explicitScope !== "singleton") {
                throw new TypeError("PermissionAuditLog singleton action requires singleton resourceScope.");
            }
            return "singleton";
        case "task-create":
            if (explicitScope === "collection") {
                throw new TypeError("PermissionAuditLog task.create cannot use collection resourceScope.");
            }
            if (explicitScope === "singleton") {
                if (rawResourceId !== spec.singletonResourceId) {
                    throw new TypeError("PermissionAuditLog task.create singleton requires predefined resource.");
                }
                return "singleton";
            }
            if (explicitScope === "entity") {
                return "entity";
            }
            return rawResourceId === spec.singletonResourceId
                ? "singleton"
                : "entity";
    }
}
function requireOwnField(source, key, label) {
    const prop = readOwnDataProperty(source, key);
    if (!prop.present || !prop.valid) {
        throw new TypeError(`${label} is missing or invalid.`);
    }
    return prop.value;
}
/**
 * Bounded in-memory permission audit log (internal to the core).
 * Replaces sensitive IDs (`subjectId`, entity `resource.id`, `policyId`) with
 * per-instance opaque HMAC refs and never stores payloads, free text, or raw IDs.
 */
class PermissionAuditLog {
    #entries = [];
    #maxEntries;
    #sequence = 0;
    #droppedEntries = 0;
    #opaqueKey = platformRandomBytes(32);
    constructor(options = {}) {
        assertSafePlainObject(options, "PermissionAuditLog options");
        for (const key of Object.getOwnPropertyNames(options)) {
            if (!ALLOWED_OPTIONS_KEYS.has(key)) {
                throw new TypeError(`PermissionAuditLog options contains unexpected property: ${key}`);
            }
        }
        if (options.maxEntries !== undefined) {
            assertValidMaxAuditEntries(options.maxEntries);
            this.#maxEntries = options.maxEntries;
        }
        else {
            this.#maxEntries = DEFAULT_MAX_AUDIT_ENTRIES;
        }
    }
    /** Records a minimized decision, dropping the oldest entry when full. */
    record(decision, subjectKind, explicitResourceScope) {
        assertSafePlainObject(decision, "PermissionAuditLog decision");
        if (typeof subjectKind !== "string" ||
            !AUDIT_SUBJECT_KINDS.has(subjectKind)) {
            throw new TypeError("PermissionAuditLog subjectKind is invalid.");
        }
        const timestamp = requireOwnField(decision, "evaluatedAt", "PermissionAuditLog timestamp");
        if (!isIsoUtcTimestamp(timestamp)) {
            throw new TypeError("PermissionAuditLog timestamp must be ISO UTC.");
        }
        const rawSubjectId = requireOwnField(decision, "subjectId", "PermissionAuditLog subjectId");
        assertValidIdentifier(rawSubjectId, "PermissionAuditLog subjectId");
        const subjectId = this.#toOpaqueRef("subject", rawSubjectId);
        const rawAction = requireOwnField(decision, "action", "PermissionAuditLog action");
        const actionSpec = typeof rawAction === "string"
            ? AUDIT_ACTION_SPECS.get(rawAction)
            : undefined;
        if (typeof rawAction !== "string" || actionSpec === undefined) {
            throw new TypeError("PermissionAuditLog action is not a predefined safe action.");
        }
        const actionCategory = actionSpec.category;
        const rawResource = requireOwnField(decision, "resource", "PermissionAuditLog resource");
        assertSafePlainObject(rawResource, "PermissionAuditLog resource");
        const rawResourceType = requireOwnField(rawResource, "type", "PermissionAuditLog resource.type");
        if (typeof rawResourceType !== "string" ||
            !AUDIT_RESOURCE_TYPES.has(rawResourceType)) {
            throw new TypeError("PermissionAuditLog resource.type is invalid.");
        }
        const resourceType = rawResourceType;
        const rawResourceId = requireOwnField(rawResource, "id", "PermissionAuditLog resource.id");
        assertValidIdentifier(rawResourceId, "PermissionAuditLog resource.id");
        const resourceScope = resolveResourceScope(actionSpec, resourceType, rawResourceId, explicitResourceScope);
        const resourceId = resourceScope === "entity" || actionSpec.kind === "scoped-collection"
            ? this.#toOpaqueRef("entity", rawResourceId)
            : rawResourceId;
        const allowed = requireOwnField(decision, "allowed", "PermissionAuditLog allowed");
        const effect = requireOwnField(decision, "effect", "PermissionAuditLog effect");
        const reasonCode = requireOwnField(decision, "reasonCode", "PermissionAuditLog reasonCode");
        if (typeof effect !== "string" ||
            !AUDIT_EFFECTS.has(effect)) {
            throw new TypeError("PermissionAuditLog effect is invalid.");
        }
        if (typeof reasonCode !== "string" ||
            !AUDIT_REASON_CODES.has(reasonCode)) {
            throw new TypeError("PermissionAuditLog reasonCode is invalid.");
        }
        if (typeof allowed !== "boolean" || allowed !== (effect === "allow")) {
            throw new TypeError("PermissionAuditLog allowed must match effect.");
        }
        if (effect === "allow" && reasonCode !== "explicit-allow") {
            throw new TypeError("PermissionAuditLog allow decision must use explicit-allow.");
        }
        if (effect === "deny" && reasonCode === "explicit-allow") {
            throw new TypeError("PermissionAuditLog deny decision cannot use explicit-allow.");
        }
        const policyProp = readOwnDataProperty(decision, "policyId");
        if (policyProp.present && !policyProp.valid) {
            throw new TypeError("PermissionAuditLog policyId is invalid.");
        }
        let policyId;
        if (policyProp.present && policyProp.value !== undefined) {
            if (reasonCode === "default-deny") {
                throw new TypeError("PermissionAuditLog default-deny cannot declare policyId.");
            }
            assertValidIdentifier(policyProp.value, "PermissionAuditLog policyId");
            policyId = this.#toOpaqueRef("policy", policyProp.value);
        }
        else if (reasonCode !== "default-deny") {
            throw new TypeError("PermissionAuditLog explicit decision requires policyId.");
        }
        this.#sequence += 1;
        const entry = Object.freeze({
            sequence: this.#sequence,
            timestamp,
            subjectId,
            subjectKind,
            action: rawAction,
            actionCategory,
            resource: Object.freeze({
                type: resourceType,
                id: resourceId,
            }),
            resourceScope,
            allowed,
            effect: effect,
            reasonCode: reasonCode,
            ...(policyId !== undefined ? { policyId } : {}),
        });
        if (this.#entries.length >= this.#maxEntries) {
            this.#entries.shift();
            this.#droppedEntries += 1;
        }
        this.#entries.push(entry);
        return entry;
    }
    // Derive a stable per-instance opaque ref without keeping the raw identifier.
    #toOpaqueRef(namespace, value) {
        const digest = platformHmacSha256Hex(this.#opaqueKey, `${namespace}\0${value}`).slice(0, OPAQUE_REF_HEX_LENGTH);
        return `opaque:${namespace}:${digest}`;
    }
    list() {
        return Object.freeze([...this.#entries]);
    }
    snapshot() {
        return Object.freeze({
            entries: Object.freeze([...this.#entries]),
            maxEntries: this.#maxEntries,
            totalRecorded: this.#sequence,
            droppedEntries: this.#droppedEntries,
        });
    }
}
__exp.DEFAULT_MAX_AUDIT_ENTRIES = DEFAULT_MAX_AUDIT_ENTRIES;
__exp.MAX_AUDIT_ENTRIES_LIMIT = MAX_AUDIT_ENTRIES_LIMIT;
__exp.AUDIT_ACTION_CATEGORIES = AUDIT_ACTION_CATEGORIES;
__exp.assertValidMaxAuditEntries = assertValidMaxAuditEntries;
__exp.PermissionAuditLog = PermissionAuditLog;

  };
  __factories["core/shared-context-store.js"] = function (__req, __exp) {
const { ContextInvalidatedError, ContextLimitError, ContextNotFoundError, ContextScopeMismatchError, ContextVersionConflictError, ContextVersionNotFoundError, DuplicateEntityError } = __req("./errors.js");
const { clonePlainInput } = __req("./immutable.js");
const { platformUtf8ByteLength } = __req("./platform.js");
const { assertClock, assertIdGenerator, assertNonEmptyString, assertPlainObject, assertSafePlainObject, assertValidIdentifier, defaultIdGenerator, generateIdentifier, readClock, readOwnDataProperty, systemClock } = __req("./runtime.js");
const { containsKnownSecret } = __req("./sanitization.js");
const CONTEXT_KINDS = Object.freeze([
    "requirement",
    "technical_decision",
    "finding",
    "task_result",
    "component_contract",
    "file_reference",
    "progress_summary",
    "continuity_summary",
    "constraint",
]);
const DEFAULT_MAX_CONTEXT_ENTRIES = 1_000;
const MAX_CONTEXT_ENTRIES_LIMIT = 50_000;
const DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY = 50;
const MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT = 1_000;
const DEFAULT_MAX_CONTEXT_CONTENT_BYTES = 32_768;
const MAX_CONTEXT_CONTENT_BYTES_LIMIT = 262_144;
const MAX_CONTEXT_TITLE_LENGTH = 200;
const MAX_CONTEXT_METADATA_BYTES = 8_192;
const MAX_CONTEXT_TAGS = 16;
const MAX_CONTEXT_REFERENCES = 32;
const MAX_TASK_CONTEXT_REFERENCES = 64;
const MAX_CONTEXT_SEGMENT_LENGTH = 60;
const MAX_CONTEXT_SOURCE_LENGTH = 128;
const MAX_CONTEXT_URI_LENGTH = 512;
const MAX_CONTEXT_DIGEST_LENGTH = 128;
const MAX_CONTEXT_REASON_LENGTH = 256;
// Forbid `:` in scopeId and contextId so `${scopeId}:${contextId}` is strictly injective.
const CONTEXT_SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const TAG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,47}$/;
const RESERVED_CONTEXT_IDS = new Set(["all", "new"]);
const CONTEXT_KIND_SET = new Set(CONTEXT_KINDS);
// Reject object fields commonly used to carry credentials even when values are opaque.
const SECRET_FIELD_KEY_PATTERN = /(?:^|[_-])(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|secret[_-]?key|client[_-]?secret|private[_-]?key|password|passwd|secret|token|authorization)$/i;
const ALLOWED_TEXT_CONTENT_KEYS = new Set(["kind", "text"]);
const ALLOWED_STRUCTURED_CONTENT_KEYS = new Set([
    "kind",
    "data",
]);
const ALLOWED_REFERENCE_CONTENT_KEYS = new Set([
    "kind",
    "uri",
    "label",
    "digest",
]);
const ALLOWED_REFERENCE_INPUT_KEYS = new Set([
    "scopeId",
    "contextId",
    "version",
]);
const ALLOWED_FILTER_KEYS = new Set([
    "kind",
    "status",
    "tag",
    "sourceTaskId",
]);
function isContextKind(value) {
    return typeof value === "string" && CONTEXT_KIND_SET.has(value);
}
function assertValidContextScopeId(value, label = "Context scopeId") {
    if (typeof value !== "string" ||
        value.length === 0 ||
        value.length > MAX_CONTEXT_SEGMENT_LENGTH ||
        !CONTEXT_SEGMENT_PATTERN.test(value)) {
        throw new TypeError(`${label} must be a valid context scope identifier.`);
    }
    assertNoSecretsInString(value, label);
}
function assertValidContextId(value, label = "Context id") {
    if (typeof value !== "string" ||
        value.length === 0 ||
        value.length > MAX_CONTEXT_SEGMENT_LENGTH ||
        !CONTEXT_SEGMENT_PATTERN.test(value) ||
        RESERVED_CONTEXT_IDS.has(value)) {
        throw new TypeError(`${label} must be a valid context identifier.`);
    }
    assertNoSecretsInString(value, label);
}
function assertContextTaskId(value) {
    assertValidIdentifier(value, "Context task id");
    assertNoSecretsInString(value, "Context task id");
}
function assertValidContextVersion(value, label = "Context version") {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
        throw new TypeError(`${label} must be a positive safe integer.`);
    }
}
function assertValidMaxContextEntries(value, label = "maxContextEntries") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_CONTEXT_ENTRIES_LIMIT) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_CONTEXT_ENTRIES_LIMIT}.`);
    }
}
function assertValidMaxContextVersionsPerEntry(value, label = "maxContextVersionsPerEntry") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT}.`);
    }
}
function assertValidMaxContextContentBytes(value, label = "maxContextContentBytes") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_CONTEXT_CONTENT_BYTES_LIMIT) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_CONTEXT_CONTENT_BYTES_LIMIT}.`);
    }
}
function toContextResourceId(scopeId, contextId) {
    return `${scopeId}:${contextId}`;
}
function toContextVersionId(contextId, version) {
    return `${contextId}:v${version}`;
}
function snapshotContextInput(input, allowed, label) {
    const snapshot = clonePlainInput(input, label);
    assertAllowedKeys(snapshot, allowed, label);
    return snapshot;
}
function assertAllowedKeys(obj, allowed, label) {
    for (const key of Object.getOwnPropertyNames(obj)) {
        if (!allowed.has(key)) {
            throw new TypeError(`${label} contains an unexpected property.`);
        }
    }
}
function assertNoSecretsInString(value, label) {
    if (containsKnownSecret(value)) {
        throw new TypeError(`${label} appears to contain a credential or secret and cannot be stored in shared context.`);
    }
}
function assertNoSecretsInPlainData(value, label) {
    if (typeof value === "string") {
        assertNoSecretsInString(value, label);
        return;
    }
    if (Array.isArray(value)) {
        for (const item of value) {
            assertNoSecretsInPlainData(item, label);
        }
        return;
    }
    if (typeof value === "object" && value !== null) {
        for (const [key, entryValue] of Object.entries(value)) {
            if (SECRET_FIELD_KEY_PATTERN.test(key) &&
                entryValue !== null &&
                entryValue !== undefined &&
                (typeof entryValue !== "string" || entryValue.trim().length > 0)) {
                throw new TypeError(`${label} cannot store credential or secret fields in shared context.`);
            }
            assertNoSecretsInPlainData(entryValue, label);
        }
    }
}
function normalizeBoundedText(value, label, maxLength) {
    assertNonEmptyString(value, label);
    if (value.length > maxLength) {
        throw new ContextLimitError(label, maxLength);
    }
    assertNoSecretsInString(value, label);
    return value;
}
function normalizeTags(value) {
    if (value === undefined) {
        return undefined;
    }
    if (!Array.isArray(value)) {
        throw new TypeError("Context tags must be an array of strings.");
    }
    if (value.length > MAX_CONTEXT_TAGS) {
        throw new ContextLimitError("maxContextTags", MAX_CONTEXT_TAGS);
    }
    const seen = new Set();
    const normalized = [];
    for (const rawTag of value) {
        if (typeof rawTag !== "string" || !TAG_PATTERN.test(rawTag)) {
            throw new TypeError("Context tag is invalid.");
        }
        assertNoSecretsInString(rawTag, "Context tag");
        if (!seen.has(rawTag)) {
            seen.add(rawTag);
            normalized.push(rawTag);
        }
    }
    return Object.freeze(normalized);
}
function normalizeMetadata(value) {
    if (value === undefined) {
        return undefined;
    }
    assertPlainObject(value, "Context metadata");
    const bytes = platformUtf8ByteLength(JSON.stringify(value));
    if (bytes > MAX_CONTEXT_METADATA_BYTES) {
        throw new ContextLimitError("maxContextMetadataBytes", MAX_CONTEXT_METADATA_BYTES);
    }
    assertNoSecretsInPlainData(value, "Context metadata");
    return value;
}
function normalizeContent(raw, maxContentBytes) {
    assertSafePlainObject(raw, "Context content");
    const kindProp = readOwnDataProperty(raw, "kind");
    if (!kindProp.present || !kindProp.valid) {
        throw new TypeError("Context content kind is missing or invalid.");
    }
    const kind = kindProp.value;
    if (kind === "text") {
        assertAllowedKeys(raw, ALLOWED_TEXT_CONTENT_KEYS, "TextContextContent");
        const textProp = readOwnDataProperty(raw, "text");
        if (!textProp.present || !textProp.valid) {
            throw new TypeError("Context text content is missing or invalid.");
        }
        assertNonEmptyString(textProp.value, "Context content text");
        const bytes = platformUtf8ByteLength(textProp.value);
        if (bytes > maxContentBytes) {
            throw new ContextLimitError("maxContextContentBytes", maxContentBytes);
        }
        assertNoSecretsInString(textProp.value, "Context content text");
        return Object.freeze({ kind: "text", text: textProp.value });
    }
    if (kind === "structured") {
        assertAllowedKeys(raw, ALLOWED_STRUCTURED_CONTENT_KEYS, "StructuredContextContent");
        const dataProp = readOwnDataProperty(raw, "data");
        if (!dataProp.present || !dataProp.valid) {
            throw new TypeError("Context structured data is missing or invalid.");
        }
        const cloned = dataProp.value;
        assertPlainObject(cloned, "Context structured data");
        const bytes = platformUtf8ByteLength(JSON.stringify(cloned));
        if (bytes > maxContentBytes) {
            throw new ContextLimitError("maxContextContentBytes", maxContentBytes);
        }
        assertNoSecretsInPlainData(cloned, "Context structured data");
        return Object.freeze({ kind: "structured", data: cloned });
    }
    if (kind === "reference") {
        assertAllowedKeys(raw, ALLOWED_REFERENCE_CONTENT_KEYS, "ReferenceContextContent");
        const uriProp = readOwnDataProperty(raw, "uri");
        if (!uriProp.present || !uriProp.valid) {
            throw new TypeError("Context reference uri is missing or invalid.");
        }
        const uri = normalizeBoundedText(uriProp.value, "Context reference uri", MAX_CONTEXT_URI_LENGTH);
        const labelProp = readOwnDataProperty(raw, "label");
        let label;
        if (labelProp.present) {
            if (!labelProp.valid) {
                throw new TypeError("Context reference label is invalid.");
            }
            if (labelProp.value !== undefined) {
                label = normalizeBoundedText(labelProp.value, "Context reference label", MAX_CONTEXT_TITLE_LENGTH);
            }
        }
        const digestProp = readOwnDataProperty(raw, "digest");
        let digest;
        if (digestProp.present) {
            if (!digestProp.valid) {
                throw new TypeError("Context reference digest is invalid.");
            }
            if (digestProp.value !== undefined) {
                digest = normalizeBoundedText(digestProp.value, "Context reference digest", MAX_CONTEXT_DIGEST_LENGTH);
            }
        }
        return Object.freeze({
            kind: "reference",
            uri,
            ...(label !== undefined ? { label } : {}),
            ...(digest !== undefined ? { digest } : {}),
        });
    }
    throw new TypeError("Context content kind is invalid.");
}
/** Validates raw reference inputs and enforces scope isolation. */
function normalizeContextReferenceInputs(raw, expectedScopeId) {
    if (raw === undefined) {
        return undefined;
    }
    if (!Array.isArray(raw)) {
        throw new TypeError("Context references must be an array.");
    }
    if (raw.length > MAX_CONTEXT_REFERENCES) {
        throw new ContextLimitError("maxContextReferences", MAX_CONTEXT_REFERENCES);
    }
    const seen = new Set();
    const result = [];
    for (const item of raw) {
        assertSafePlainObject(item, "Context reference");
        assertAllowedKeys(item, ALLOWED_REFERENCE_INPUT_KEYS, "Context reference");
        const scopeProp = readOwnDataProperty(item, "scopeId");
        const contextProp = readOwnDataProperty(item, "contextId");
        const versionProp = readOwnDataProperty(item, "version");
        const scopeId = scopeProp.present && scopeProp.valid ? scopeProp.value : undefined;
        const contextId = contextProp.present && contextProp.valid ? contextProp.value : undefined;
        const version = versionProp.present && versionProp.valid ? versionProp.value : undefined;
        assertValidContextScopeId(scopeId, "Context reference scopeId");
        assertValidContextId(contextId, "Context reference contextId");
        assertValidContextVersion(version, "Context reference version");
        if (scopeId !== expectedScopeId) {
            throw new ContextScopeMismatchError(expectedScopeId, scopeId);
        }
        const dedupKey = `${contextId}:v${version}`;
        if (!seen.has(dedupKey)) {
            seen.add(dedupKey);
            result.push(Object.freeze({ scopeId, contextId, version }));
        }
    }
    return Object.freeze(result);
}
function normalizeContextListFilter(raw) {
    if (raw === undefined) {
        return undefined;
    }
    const filter = clonePlainInput(raw, "ContextListFilter");
    assertSafePlainObject(filter, "ContextListFilter");
    assertAllowedKeys(filter, ALLOWED_FILTER_KEYS, "ContextListFilter");
    const kindProp = readOwnDataProperty(filter, "kind");
    let kind;
    if (kindProp.present) {
        if (!kindProp.valid) {
            throw new TypeError("ContextListFilter kind is invalid.");
        }
        if (kindProp.value !== undefined) {
            if (!isContextKind(kindProp.value)) {
                throw new TypeError("ContextListFilter kind is invalid.");
            }
            kind = kindProp.value;
        }
    }
    const statusProp = readOwnDataProperty(filter, "status");
    let status;
    if (statusProp.present) {
        if (!statusProp.valid) {
            throw new TypeError("ContextListFilter status is invalid.");
        }
        if (statusProp.value !== undefined) {
            if (statusProp.value !== "active" && statusProp.value !== "invalidated") {
                throw new TypeError("ContextListFilter status is invalid.");
            }
            status = statusProp.value;
        }
    }
    const tagProp = readOwnDataProperty(filter, "tag");
    let tag;
    if (tagProp.present) {
        if (!tagProp.valid) {
            throw new TypeError("ContextListFilter tag is invalid.");
        }
        if (tagProp.value !== undefined) {
            if (typeof tagProp.value !== "string" || !TAG_PATTERN.test(tagProp.value)) {
                throw new TypeError("ContextListFilter tag is invalid.");
            }
            tag = tagProp.value;
        }
    }
    const sourceTaskProp = readOwnDataProperty(filter, "sourceTaskId");
    let sourceTaskId;
    if (sourceTaskProp.present) {
        if (!sourceTaskProp.valid) {
            throw new TypeError("ContextListFilter sourceTaskId is invalid.");
        }
        if (sourceTaskProp.value !== undefined) {
            assertContextTaskId(sourceTaskProp.value);
            sourceTaskId = sourceTaskProp.value;
        }
    }
    return Object.freeze({
        ...(kind !== undefined ? { kind } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(tag !== undefined ? { tag } : {}),
        ...(sourceTaskId !== undefined ? { sourceTaskId } : {}),
    });
}
function buildContextRecord(entry, snapshot) {
    const latest = entry.versions[entry.versions.length - 1];
    if (latest === undefined) {
        throw new Error("Context entry invariant violated: no versions stored.");
    }
    const isInvalidated = entry.invalidatedAt !== undefined;
    const isCurrent = !isInvalidated && snapshot.version === latest.version;
    const status = isInvalidated
        ? "invalidated"
        : isCurrent
            ? "active"
            : "superseded";
    return Object.freeze({
        id: entry.id,
        scopeId: entry.scopeId,
        kind: entry.kind,
        title: snapshot.title,
        content: snapshot.content,
        version: snapshot.version,
        versionId: snapshot.versionId,
        createdAt: snapshot.createdAt,
        ownerSubjectId: entry.ownerSubjectId,
        provenance: snapshot.provenance,
        status,
        isCurrent,
        latestVersion: latest.version,
        latestVersionId: latest.versionId,
        ...(snapshot.previousVersionId !== undefined
            ? { previousVersionId: snapshot.previousVersionId }
            : {}),
        ...(snapshot.references !== undefined
            ? { references: snapshot.references }
            : {}),
        ...(entry.invalidatedAt !== undefined
            ? { invalidatedAt: entry.invalidatedAt }
            : {}),
        ...(entry.invalidationReason !== undefined
            ? { invalidationReason: entry.invalidationReason }
            : {}),
    });
}
/**
 * In-memory versioned shared context store (internal to the core).
 * Enforces scope isolation, append-only versioning, immutability, secret
 * rejection, and bounded capacity. Access control is enforced by TaskEngine.
 */
class SharedContextStore {
    #entries = new Map();
    #scopeIndex = new Map();
    #taskReferences = new Map();
    #clock;
    #idGenerator;
    #maxEntries;
    #maxVersionsPerEntry;
    #maxContentBytes;
    constructor(options = {}) {
        assertSafePlainObject(options, "SharedContextStore options");
        if (options.clock !== undefined) {
            assertClock(options.clock, "SharedContextStore clock");
        }
        if (options.idGenerator !== undefined) {
            assertIdGenerator(options.idGenerator, "SharedContextStore idGenerator");
        }
        if (options.maxEntries !== undefined) {
            assertValidMaxContextEntries(options.maxEntries);
        }
        if (options.maxVersionsPerEntry !== undefined) {
            assertValidMaxContextVersionsPerEntry(options.maxVersionsPerEntry);
        }
        if (options.maxContentBytes !== undefined) {
            assertValidMaxContextContentBytes(options.maxContentBytes);
        }
        this.#clock = options.clock ?? systemClock;
        this.#idGenerator = options.idGenerator ?? defaultIdGenerator;
        this.#maxEntries = options.maxEntries ?? DEFAULT_MAX_CONTEXT_ENTRIES;
        this.#maxVersionsPerEntry =
            options.maxVersionsPerEntry ?? DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY;
        this.#maxContentBytes =
            options.maxContentBytes ?? DEFAULT_MAX_CONTEXT_CONTENT_BYTES;
    }
    // No collaborator runs between the final state check and publication.
    #prepareEntry(entry, snapshot, previous) {
        const key = toContextResourceId(entry.scopeId, entry.id);
        return {
            record: buildContextRecord(entry, snapshot),
            commit: () => {
                if (this.#entries.get(key) !== previous ||
                    (previous === undefined && this.#entries.size >= this.#maxEntries) ||
                    entry.versions.length > this.#maxVersionsPerEntry ||
                    snapshot.version !== entry.versions.length) {
                    throw new Error("Context changed before commit.");
                }
                this.#entries.set(key, entry);
                if (previous === undefined) {
                    const ids = this.#scopeIndex.get(entry.scopeId) ?? new Set();
                    ids.add(entry.id);
                    this.#scopeIndex.set(entry.scopeId, ids);
                }
            },
        };
    }
    prepareCreate(input) {
        assertValidContextScopeId(input.scopeId, "Context scopeId");
        if (!isContextKind(input.kind)) {
            throw new TypeError("Context kind is invalid.");
        }
        let id;
        if (input.id !== undefined) {
            assertValidContextId(input.id, "Context id");
            id = input.id;
        }
        else {
            const generated = generateIdentifier(this.#idGenerator, "Context id");
            assertValidContextId(generated, "Context id");
            id = generated;
        }
        const storageKey = toContextResourceId(input.scopeId, id);
        if (this.#entries.has(storageKey)) {
            throw new DuplicateEntityError("context", storageKey);
        }
        if (this.#entries.size >= this.#maxEntries) {
            throw new ContextLimitError("maxContextEntries", this.#maxEntries);
        }
        const title = normalizeBoundedText(input.title, "Context title", MAX_CONTEXT_TITLE_LENGTH);
        const content = normalizeContent(input.content, this.#maxContentBytes);
        const source = input.source !== undefined
            ? normalizeBoundedText(input.source, "Context provenance source", MAX_CONTEXT_SOURCE_LENGTH)
            : undefined;
        const tags = normalizeTags(input.tags);
        const metadata = normalizeMetadata(input.metadata);
        const references = this.#resolveReferences(input.scopeId, input.references);
        if (input.sourceTaskId !== undefined) {
            assertValidIdentifier(input.sourceTaskId, "Context sourceTaskId");
        }
        const createdAt = readClock(this.#clock, "SharedContextStore clock");
        const provenance = Object.freeze({
            producerSubjectId: input.actor.id,
            producerKind: input.actor.kind,
            ...(input.actor.agentId !== undefined
                ? { producerAgentId: input.actor.agentId }
                : {}),
            ...(input.sourceTaskId !== undefined
                ? { sourceTaskId: input.sourceTaskId }
                : {}),
            ...(source !== undefined ? { source } : {}),
            ...(tags !== undefined ? { tags } : {}),
            ...(metadata !== undefined ? { metadata } : {}),
        });
        const versionSnapshot = Object.freeze({
            version: 1,
            versionId: toContextVersionId(id, 1),
            title,
            content,
            createdAt,
            provenance,
            ...(references !== undefined && references.length > 0
                ? { references }
                : {}),
        });
        const entry = {
            id,
            scopeId: input.scopeId,
            kind: input.kind,
            ownerSubjectId: input.actor.id,
            versions: [versionSnapshot],
            invalidatedAt: undefined,
            invalidationReason: undefined,
            invalidatedBySubjectId: undefined,
            lastTimestamp: createdAt,
        };
        return this.#prepareEntry(entry, versionSnapshot);
    }
    prepareUpdate(scopeId, contextId, input) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        assertValidContextVersion(input.expectedVersion, "Context expectedVersion");
        const entry = this.#requireEntry(scopeId, contextId);
        if (entry.invalidatedAt !== undefined) {
            throw new ContextInvalidatedError(scopeId, contextId);
        }
        const latest = entry.versions[entry.versions.length - 1];
        if (latest === undefined) {
            throw new Error("Context entry invariant violated: no versions stored.");
        }
        if (input.expectedVersion !== latest.version) {
            throw new ContextVersionConflictError(scopeId, contextId, input.expectedVersion, input.revealCurrentVersionOnConflict ? latest.version : undefined);
        }
        if (entry.versions.length >= this.#maxVersionsPerEntry) {
            throw new ContextLimitError("maxContextVersionsPerEntry", this.#maxVersionsPerEntry);
        }
        // Validate every field before mutating entry state so invalid updates are atomic.
        const title = input.title !== undefined
            ? normalizeBoundedText(input.title, "Context title", MAX_CONTEXT_TITLE_LENGTH)
            : latest.title;
        const content = normalizeContent(input.content, this.#maxContentBytes);
        const source = input.source !== undefined
            ? normalizeBoundedText(input.source, "Context provenance source", MAX_CONTEXT_SOURCE_LENGTH)
            : undefined;
        const tags = normalizeTags(input.tags);
        const metadata = normalizeMetadata(input.metadata);
        const references = this.#resolveReferences(scopeId, input.references);
        if (input.sourceTaskId !== undefined) {
            assertValidIdentifier(input.sourceTaskId, "Context sourceTaskId");
        }
        const createdAt = readClock(this.#clock, "SharedContextStore clock", entry.lastTimestamp);
        const nextVersion = latest.version + 1;
        const provenance = Object.freeze({
            producerSubjectId: input.actor.id,
            producerKind: input.actor.kind,
            ...(input.actor.agentId !== undefined
                ? { producerAgentId: input.actor.agentId }
                : {}),
            ...(input.sourceTaskId !== undefined
                ? { sourceTaskId: input.sourceTaskId }
                : {}),
            ...(source !== undefined ? { source } : {}),
            ...(tags !== undefined ? { tags } : {}),
            ...(metadata !== undefined ? { metadata } : {}),
        });
        const nextSnapshot = Object.freeze({
            version: nextVersion,
            versionId: toContextVersionId(contextId, nextVersion),
            title,
            content,
            createdAt,
            provenance,
            previousVersionId: latest.versionId,
            ...(references !== undefined && references.length > 0
                ? { references }
                : {}),
        });
        return this.#prepareEntry({
            ...entry,
            versions: [...entry.versions, nextSnapshot],
            lastTimestamp: createdAt,
        }, nextSnapshot, entry);
    }
    prepareInvalidation(scopeId, contextId, input) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        if (input.expectedVersion !== undefined) {
            assertValidContextVersion(input.expectedVersion, "Context expectedVersion");
        }
        const entry = this.#requireEntry(scopeId, contextId);
        if (entry.invalidatedAt !== undefined) {
            throw new ContextInvalidatedError(scopeId, contextId);
        }
        const latest = entry.versions[entry.versions.length - 1];
        if (latest === undefined) {
            throw new Error("Context entry invariant violated: no versions stored.");
        }
        if (input.expectedVersion !== undefined &&
            input.expectedVersion !== latest.version) {
            throw new ContextVersionConflictError(scopeId, contextId, input.expectedVersion, input.revealCurrentVersionOnConflict ? latest.version : undefined);
        }
        const reason = input.reason !== undefined
            ? normalizeBoundedText(input.reason, "Context invalidation reason", MAX_CONTEXT_REASON_LENGTH)
            : undefined;
        const invalidatedAt = readClock(this.#clock, "SharedContextStore clock", entry.lastTimestamp);
        return this.#prepareEntry({
            ...entry,
            invalidatedAt,
            invalidationReason: reason,
            invalidatedBySubjectId: input.actor.id,
            lastTimestamp: invalidatedAt,
        }, latest, entry);
    }
    getOwnerSubjectId(scopeId, contextId) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        return this.#entries.get(toContextResourceId(scopeId, contextId))
            ?.ownerSubjectId;
    }
    get(scopeId, contextId) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
        if (entry === undefined) {
            return undefined;
        }
        const latest = entry.versions[entry.versions.length - 1];
        return latest !== undefined ? buildContextRecord(entry, latest) : undefined;
    }
    getVersion(scopeId, contextId, version) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        assertValidContextVersion(version, "Context version");
        const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
        if (entry === undefined) {
            return undefined;
        }
        const snapshot = entry.versions[version - 1];
        return snapshot !== undefined
            ? buildContextRecord(entry, snapshot)
            : undefined;
    }
    getHistory(scopeId, contextId) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
        if (entry === undefined) {
            return undefined;
        }
        return Object.freeze(entry.versions.map((snapshot) => buildContextRecord(entry, snapshot)));
    }
    has(scopeId, contextId) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        return this.#entries.has(toContextResourceId(scopeId, contextId));
    }
    listByScope(scopeId) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        const ids = this.#scopeIndex.get(scopeId);
        if (ids === undefined || ids.size === 0) {
            return Object.freeze([]);
        }
        const records = [];
        for (const id of ids) {
            const entry = this.#entries.get(toContextResourceId(scopeId, id));
            if (entry === undefined) {
                continue;
            }
            const latest = entry.versions[entry.versions.length - 1];
            if (latest === undefined) {
                continue;
            }
            records.push(buildContextRecord(entry, latest));
        }
        return Object.freeze(records);
    }
    prepareTaskReference(taskId, scopeId, contextId, version, actorSubjectId, canRead) {
        assertValidIdentifier(taskId, "Task id");
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        assertValidContextVersion(version, "Context version");
        const { entry, snapshot } = this.#referenceTarget(scopeId, contextId, version);
        const existingBucket = this.#taskReferences.get(taskId);
        if (existingBucket !== undefined && existingBucket.scopeId !== scopeId) {
            if (!existingBucket.refs.some((ref) => canRead(ref.scopeId, ref.contextId))) {
                throw new Error("Cannot attach this context reference to the task.");
            }
            throw new ContextScopeMismatchError(existingBucket.scopeId, scopeId);
        }
        const refKey = `${contextId}:v${version}`;
        if (existingBucket !== undefined) {
            const alreadyRecorded = existingBucket.byKey.get(refKey);
            if (alreadyRecorded !== undefined) {
                return {
                    reference: this.#buildTaskRefStatus(alreadyRecorded, entry),
                    kind: entry.kind,
                };
            }
            if (existingBucket.refs.length >= MAX_TASK_CONTEXT_REFERENCES) {
                throw new ContextLimitError("maxTaskContextReferences", MAX_TASK_CONTEXT_REFERENCES);
            }
        }
        const referencedAt = readClock(this.#clock, "SharedContextStore clock", snapshot.createdAt);
        const ref = Object.freeze({
            taskId,
            scopeId,
            contextId,
            version,
            versionId: snapshot.versionId,
            referencedAt,
            referencedBySubjectId: actorSubjectId,
        });
        const bucket = existingBucket ?? {
            scopeId,
            refs: [],
            byKey: new Map(),
        };
        return {
            reference: this.#buildTaskRefStatus(ref, entry),
            kind: entry.kind,
            commit: () => {
                if (this.#taskReferences.get(taskId) !== existingBucket ||
                    this.#requireEntry(scopeId, contextId) !== entry ||
                    bucket.byKey.has(refKey) || bucket.refs.length >= MAX_TASK_CONTEXT_REFERENCES) {
                    throw new Error("Context reference changed before commit.");
                }
                bucket.refs.push(ref);
                bucket.byKey.set(refKey, ref);
                this.#taskReferences.set(taskId, bucket);
            },
        };
    }
    getTaskReferences(taskId) {
        assertValidIdentifier(taskId, "Task id");
        const bucket = this.#taskReferences.get(taskId);
        if (bucket === undefined || bucket.refs.length === 0) {
            return Object.freeze([]);
        }
        const results = [];
        for (const ref of bucket.refs) {
            const entry = this.#entries.get(toContextResourceId(ref.scopeId, ref.contextId));
            if (entry === undefined) {
                continue;
            }
            results.push(this.#buildTaskRefStatus(ref, entry));
        }
        return Object.freeze(results);
    }
    #requireEntry(scopeId, contextId) {
        const entry = this.#entries.get(toContextResourceId(scopeId, contextId));
        if (entry === undefined) {
            throw new ContextNotFoundError(scopeId, contextId);
        }
        return entry;
    }
    #referenceTarget(scopeId, contextId, version) {
        const entry = this.#requireEntry(scopeId, contextId);
        if (entry.invalidatedAt !== undefined) {
            throw new ContextInvalidatedError(scopeId, contextId);
        }
        const snapshot = entry.versions[version - 1];
        if (snapshot === undefined) {
            throw new ContextVersionNotFoundError(scopeId, contextId, version);
        }
        return { entry, snapshot };
    }
    #resolveReferences(scopeId, inputs) {
        if (inputs === undefined || inputs.length === 0) {
            return undefined;
        }
        const resolved = [];
        for (const ref of inputs) {
            if (ref.scopeId !== scopeId) {
                throw new ContextScopeMismatchError(scopeId, ref.scopeId);
            }
            const { snapshot } = this.#referenceTarget(ref.scopeId, ref.contextId, ref.version);
            resolved.push(Object.freeze({
                scopeId: ref.scopeId,
                contextId: ref.contextId,
                version: ref.version,
                versionId: snapshot.versionId,
            }));
        }
        return Object.freeze(resolved);
    }
    #buildTaskRefStatus(ref, entry) {
        const latest = entry.versions[entry.versions.length - 1];
        if (latest === undefined) {
            throw new Error("Context entry invariant violated: no versions stored.");
        }
        const status = entry.invalidatedAt !== undefined
            ? "invalidated"
            : ref.version === latest.version
                ? "active"
                : "superseded";
        return Object.freeze({
            taskId: ref.taskId,
            scopeId: ref.scopeId,
            contextId: ref.contextId,
            version: ref.version,
            versionId: ref.versionId,
            referencedAt: ref.referencedAt,
            referencedBySubjectId: ref.referencedBySubjectId,
            status,
            stale: status !== "active",
            latestVersion: latest.version,
            latestVersionId: latest.versionId,
        });
    }
}
__exp.CONTEXT_KINDS = CONTEXT_KINDS;
__exp.DEFAULT_MAX_CONTEXT_ENTRIES = DEFAULT_MAX_CONTEXT_ENTRIES;
__exp.MAX_CONTEXT_ENTRIES_LIMIT = MAX_CONTEXT_ENTRIES_LIMIT;
__exp.DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY = DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY;
__exp.MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT = MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT;
__exp.DEFAULT_MAX_CONTEXT_CONTENT_BYTES = DEFAULT_MAX_CONTEXT_CONTENT_BYTES;
__exp.MAX_CONTEXT_CONTENT_BYTES_LIMIT = MAX_CONTEXT_CONTENT_BYTES_LIMIT;
__exp.MAX_CONTEXT_TITLE_LENGTH = MAX_CONTEXT_TITLE_LENGTH;
__exp.MAX_CONTEXT_METADATA_BYTES = MAX_CONTEXT_METADATA_BYTES;
__exp.MAX_CONTEXT_TAGS = MAX_CONTEXT_TAGS;
__exp.MAX_CONTEXT_REFERENCES = MAX_CONTEXT_REFERENCES;
__exp.MAX_TASK_CONTEXT_REFERENCES = MAX_TASK_CONTEXT_REFERENCES;
__exp.isContextKind = isContextKind;
__exp.assertValidContextScopeId = assertValidContextScopeId;
__exp.assertValidContextId = assertValidContextId;
__exp.assertContextTaskId = assertContextTaskId;
__exp.assertValidContextVersion = assertValidContextVersion;
__exp.assertValidMaxContextEntries = assertValidMaxContextEntries;
__exp.assertValidMaxContextVersionsPerEntry = assertValidMaxContextVersionsPerEntry;
__exp.assertValidMaxContextContentBytes = assertValidMaxContextContentBytes;
__exp.toContextResourceId = toContextResourceId;
__exp.toContextVersionId = toContextVersionId;
__exp.snapshotContextInput = snapshotContextInput;
__exp.normalizeContextReferenceInputs = normalizeContextReferenceInputs;
__exp.normalizeContextListFilter = normalizeContextListFilter;
__exp.SharedContextStore = SharedContextStore;

  };
  __factories["core/registry-views.js"] = function (__req, __exp) {
const { assertValidIdentifier } = __req("./runtime.js");
const { assertValidContextId, assertValidContextScopeId, assertValidContextVersion, normalizeContextListFilter, toContextResourceId } = __req("./shared-context-store.js");
// Wrap internal registries in frozen read-only views so callers cannot mutate or bypass checks.
function toReadonlyTaskRegistry(registry, authorizer) {
    return Object.freeze({
        get: (subject, id) => {
            assertValidIdentifier(id, "Task id");
            authorizer.authorize(subject, "task.read", { type: "task", id }, "entity");
            return registry.get(id);
        },
        has: (subject, id) => {
            assertValidIdentifier(id, "Task id");
            authorizer.authorize(subject, "task.read", { type: "task", id }, "entity");
            return registry.has(id);
        },
        list: (subject) => {
            const caller = authorizer.authorize(subject, "task.list", {
                type: "task",
                id: "all",
            }, "collection");
            return Object.freeze(registry
                .list()
                .filter((task) => authorizer.isAllowed(caller, "task.read", {
                type: "task",
                id: task.id,
            })));
        },
        listByStatus: (subject, status) => {
            const caller = authorizer.authorize(subject, "task.list", {
                type: "task",
                id: "all",
            }, "collection");
            return Object.freeze(registry
                .listByStatus(status)
                .filter((task) => authorizer.isAllowed(caller, "task.read", {
                type: "task",
                id: task.id,
            })));
        },
    });
}
function toReadonlyAgentRegistry(registry, authorizer) {
    return Object.freeze({
        get: (subject, id) => {
            assertValidIdentifier(id, "Agent id");
            authorizer.authorize(subject, "agent.read", { type: "agent", id }, "entity");
            return registry.get(id);
        },
        has: (subject, id) => {
            assertValidIdentifier(id, "Agent id");
            authorizer.authorize(subject, "agent.read", { type: "agent", id }, "entity");
            return registry.has(id);
        },
        list: (subject) => {
            const caller = authorizer.authorize(subject, "agent.list", {
                type: "agent",
                id: "all",
            }, "collection");
            return Object.freeze(registry
                .list()
                .filter((agent) => authorizer.isAllowed(caller, "agent.read", {
                type: "agent",
                id: agent.id,
            })));
        },
    });
}
// Exposes frozen provider summaries only, hiding `execute` and internal state.
function toReadonlyProviderRegistry(registry, authorizer) {
    return Object.freeze({
        get: (subject, id) => {
            assertValidIdentifier(id, "Provider id");
            authorizer.authorize(subject, "provider.read", { type: "provider", id }, "entity");
            return registry.getSummary(id);
        },
        has: (subject, id) => {
            assertValidIdentifier(id, "Provider id");
            authorizer.authorize(subject, "provider.read", { type: "provider", id }, "entity");
            return registry.has(id);
        },
        list: (subject) => {
            const caller = authorizer.authorize(subject, "provider.list", {
                type: "provider",
                id: "all",
            }, "collection");
            return Object.freeze(registry
                .listSummaries()
                .filter((summary) => authorizer.isAllowed(caller, "provider.read", {
                type: "provider",
                id: summary.id,
            })));
        },
    });
}
function toReadonlyPermissionAuditLog(auditLog, authorizer) {
    return Object.freeze({
        list: (subject) => {
            authorizer.authorize(subject, "audit.read", {
                type: "audit",
                id: "permissions",
            }, "singleton");
            return auditLog.list();
        },
        snapshot: (subject) => {
            authorizer.authorize(subject, "audit.read", {
                type: "audit",
                id: "permissions",
            }, "singleton");
            return auditLog.snapshot();
        },
    });
}
// Exposes read-only, scope-bound, permission-filtered access to shared context.
function toReadonlyContextStore(store, authorizer, project) {
    function authorizeRead(subject, scopeId, contextId) {
        return authorizer.authorize(subject, "context.read", { type: "context", id: toContextResourceId(scopeId, contextId) }, "entity");
    }
    return Object.freeze({
        get: (subject, scopeId, contextId) => {
            assertValidContextScopeId(scopeId, "Context scopeId");
            assertValidContextId(contextId, "Context id");
            const caller = authorizeRead(subject, scopeId, contextId);
            const record = store.get(scopeId, contextId);
            return record && project(caller, record);
        },
        getVersion: (subject, scopeId, contextId, version) => {
            assertValidContextScopeId(scopeId, "Context scopeId");
            assertValidContextId(contextId, "Context id");
            assertValidContextVersion(version, "Context version");
            const caller = authorizeRead(subject, scopeId, contextId);
            const record = store.getVersion(scopeId, contextId, version);
            return record && project(caller, record);
        },
        getHistory: (subject, scopeId, contextId) => {
            assertValidContextScopeId(scopeId, "Context scopeId");
            assertValidContextId(contextId, "Context id");
            const caller = authorizeRead(subject, scopeId, contextId);
            const history = store.getHistory(scopeId, contextId);
            return history && Object.freeze(history.map((record) => project(caller, record)));
        },
        has: (subject, scopeId, contextId) => {
            assertValidContextScopeId(scopeId, "Context scopeId");
            assertValidContextId(contextId, "Context id");
            authorizeRead(subject, scopeId, contextId);
            return store.has(scopeId, contextId);
        },
        list: (subject, scopeId, filter) => {
            assertValidContextScopeId(scopeId, "Context scopeId");
            const { kind, status, tag, sourceTaskId } = normalizeContextListFilter(filter) ?? {};
            const caller = authorizer.authorize(subject, "context.list", {
                type: "context",
                id: `${scopeId}:all`,
            }, "collection");
            // Apply provenance filters only to fields this reader can see.
            const records = [];
            for (const record of store.listByScope(scopeId)) {
                if (!authorizer.isAllowed(caller, "context.read", {
                    type: "context",
                    id: toContextResourceId(scopeId, record.id),
                }))
                    continue;
                const visible = project(caller, record);
                if (kind !== undefined && visible.kind !== kind)
                    continue;
                if (status !== undefined && visible.status !== status)
                    continue;
                if (tag !== undefined && !visible.provenance.tags?.includes(tag))
                    continue;
                if (sourceTaskId !== undefined && visible.provenance.sourceTaskId !== sourceTaskId)
                    continue;
                records.push(visible);
            }
            return Object.freeze(records);
        },
    });
}
__exp.toReadonlyTaskRegistry = toReadonlyTaskRegistry;
__exp.toReadonlyAgentRegistry = toReadonlyAgentRegistry;
__exp.toReadonlyProviderRegistry = toReadonlyProviderRegistry;
__exp.toReadonlyPermissionAuditLog = toReadonlyPermissionAuditLog;
__exp.toReadonlyContextStore = toReadonlyContextStore;

  };
  __factories["core/telemetry.js"] = function (__req, __exp) {
const { platformNowMs } = __req("./platform.js");
const { isIsoUtcTimestamp, isValidIdentifier, systemClock } = __req("./runtime.js");
const { containsKnownSecret } = __req("./sanitization.js");
const { isTerminalTaskStatus } = __req("./task-state-machine.js");
// One execution per task. Never evict an identity and admit its replay as new work.
class TelemetryLog {
    #traces = new Map();
    #limit;
    constructor(limit = 1_000) {
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10_000) {
            throw new TypeError("maxTelemetryTasks must be an integer from 1 to 10000.");
        }
        this.#limit = limit;
    }
    // Only committed engine facts enter here. No provider data or external callbacks.
    observe(taskId, phase, timestamp, actorKind = "system", reason) {
        let trace = this.#traces.get(taskId);
        try {
            if (!trace) {
                if (phase !== "created" || this.#traces.size >= this.#limit ||
                    !isValidIdentifier(taskId) || containsKnownSecret(taskId))
                    return;
                trace = { points: new Map(), coverage: "complete", lastTick: 0 };
                this.#traces.set(taskId, trace);
            }
            const previous = trace.points.get(phase)?.observation;
            const at = timestamp ?? previous?.timestamp ?? systemClock();
            if (!isIsoUtcTimestamp(at))
                throw new TypeError();
            if (previous) {
                if (previous.timestamp !== at || previous.actorKind !== actorKind || previous.reason !== reason) {
                    trace.coverage = "conflict";
                }
                return;
            }
            const tick = platformNowMs();
            if (!Number.isFinite(tick) || tick < trace.lastTick || tick > Number.MAX_SAFE_INTEGER) {
                throw new RangeError();
            }
            const observation = Object.freeze({
                phase, timestamp: at, actorKind, ...(reason !== undefined ? { reason } : {}),
            });
            trace.points.set(phase, { observation, tick });
            trace.lastTick = tick;
        }
        catch {
            if (trace && trace.coverage !== "conflict")
                trace.coverage = "incomplete";
        }
    }
    snapshot(taskId) {
        const trace = this.#traces.get(taskId);
        const points = trace?.points;
        const start = points?.get("invoked")?.tick;
        const end = points?.get("settled")?.tick;
        const interval = start !== undefined && end !== undefined
            ? [start, end] : undefined;
        const terminal = points?.get("terminal")?.tick;
        const created = points?.get("created")?.tick;
        const queued = points?.get("queued")?.tick;
        const queueEnd = points?.get("started")?.tick ??
            (trace?.coverage === "complete" ? terminal : undefined);
        let coverage = trace?.coverage ?? "incomplete";
        if (coverage === "complete" && start !== undefined && end === undefined)
            coverage = "incomplete";
        return {
            interval,
            timing: {
                coverage,
                observations: Object.freeze(Array.from(points?.values() ?? [], p => p.observation)),
                lifetimeMs: duration(created, terminal),
                queueMs: duration(queued, queueEnd),
                executionMs: duration(start, end),
            },
        };
    }
}
function duration(start, end) {
    return start !== undefined && end !== undefined && end >= start ? end - start : "unknown";
}
function measureIntervals(intervals) {
    if (!intervals.length)
        return undefined;
    const sorted = [...intervals].sort(([a], [b]) => a - b);
    let sum = 0;
    let union = 0;
    let last = 0;
    for (const [start, end] of sorted) {
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start)
            return undefined;
        sum += end - start;
        union += Math.max(0, end - Math.max(start, last));
        last = Math.max(last, end);
    }
    if (sum > Number.MAX_SAFE_INTEGER || last > Number.MAX_SAFE_INTEGER)
        return undefined;
    return { sum, union, elapsed: last - sorted[0][0] };
}
function totalUsage(rows) {
    let inputTokens = 0;
    let outputTokens = 0;
    for (const { metrics } of rows) {
        if (metrics.usage === "unknown")
            return "unknown";
        inputTokens += metrics.usage.inputTokens;
        outputTokens += metrics.usage.outputTokens;
    }
    if (!Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens))
        return "unknown";
    return Object.freeze({ inputTokens, outputTokens });
}
function summarize(rows) {
    const intervals = measureIntervals(rows.flatMap(row => row.interval ? [row.interval] : []));
    let coverage = "complete";
    if (rows.some(row => row.metrics.coverage === "conflict"))
        coverage = "conflict";
    else if (!intervals || rows.some(row => !row.interval || row.metrics.coverage !== "complete")) {
        coverage = "incomplete";
    }
    return { coverage, times: coverage === "complete" ? intervals : undefined };
}
// Rows have already been authorized and deduplicated by task identity.
function aggregateExecutions(rows) {
    const groups = new Map();
    for (const row of rows) {
        const agentId = row.metrics.agentId;
        if (agentId === undefined)
            continue;
        const group = groups.get(agentId) ?? [];
        group.push(row);
        groups.set(agentId, group);
    }
    const agents = [];
    for (const [agentId, group] of groups) {
        const first = group[0].metrics;
        const { coverage, times } = summarize(group);
        agents.push(Object.freeze({
            agentId, providerId: first.providerId, simulated: first.simulated,
            tasks: group.length,
            completed: group.filter(row => isTerminalTaskStatus(row.metrics.status)).length,
            executionMs: times?.sum ?? "unknown",
            usage: totalUsage(group),
            coverage,
        }));
    }
    const { coverage, times } = summarize(rows);
    return Object.freeze({
        includesSimulations: rows.some(row => row.metrics.simulated),
        agents: Object.freeze(agents),
        summedExecutionMs: times?.sum ?? "unknown",
        elapsedExecutionMs: times?.elapsed ?? "unknown",
        occupiedMs: times?.union ?? "unknown",
        activityMs: "unknown",
        coverage,
    });
}
__exp.TelemetryLog = TelemetryLog;
__exp.measureIntervals = measureIntervals;
__exp.aggregateExecutions = aggregateExecutions;

  };
  __factories["core/efficiency.js"] = function (__req, __exp) {
const MAX_EFFICIENCY_RECORDS = 1_000;
const MAX_EFFICIENCY_CANDIDATES = 256;
const MAX_CANONICAL_LENGTH = 8_192;
const MAX_CANONICAL_DEPTH = 8;
const WORK_EFFECTS = new Set([
    "pure_query", "reads_external_state", "mutates_state", "external_effects",
]);
/** Exact, delimited and order-independent form of JSON-like data; no text normalization. */
function canonicalize(value) {
    let budget = MAX_CANONICAL_LENGTH;
    const walk = (v, depth) => {
        if (depth > MAX_CANONICAL_DEPTH)
            return undefined;
        let out;
        if (v === null || typeof v === "boolean" || typeof v === "string")
            out = JSON.stringify(v);
        else if (typeof v === "number")
            out = Number.isFinite(v) ? JSON.stringify(v) : undefined;
        else if (Array.isArray(v)) {
            const items = [];
            for (const item of v) {
                const text = walk(item, depth + 1);
                if (text === undefined)
                    return undefined;
                items.push(text);
            }
            out = `[${items.join(",")}]`;
        }
        else if (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
            const items = [];
            for (const key of Object.keys(v).sort()) {
                const text = walk(v[key], depth + 1);
                if (text === undefined)
                    return undefined;
                items.push(`${JSON.stringify(key)}:${text}`);
            }
            out = `{${items.join(",")}}`;
        }
        if (out === undefined)
            return undefined;
        budget -= out.length;
        return budget < 0 ? undefined : out;
    };
    return walk(value, 0);
}
/** Reads `metadata.equivalence`; any malformed or oversized value counts as missing. */
function readProfile(metadata) {
    const raw = metadata?.["equivalence"];
    if (typeof raw !== "object" || raw === null || Array.isArray(raw))
        return undefined;
    const { taskType, parameters, constraints, scopeId, ...extra } = raw;
    if (typeof taskType !== "string" || taskType.length === 0 || Object.keys(extra).length > 0)
        return undefined;
    if (scopeId !== undefined && (typeof scopeId !== "string" || scopeId.length === 0))
        return undefined;
    const parts = [];
    for (const part of [parameters, constraints]) {
        if (part === undefined) {
            parts.push(null);
            continue;
        }
        if (typeof part !== "object" || part === null || Array.isArray(part))
            return undefined;
        const text = canonicalize(part);
        if (text === undefined)
            return undefined;
        parts.push(text);
    }
    return { taskType, parameters: parts[0], constraints: parts[1], scope: scopeId ?? null };
}
function referenceKey(ref) {
    return JSON.stringify([ref.scopeId, ref.contextId, ref.version, ref.versionId]);
}
function same(a, b, known) {
    return !known ? "unknown" : a === b ? "equal" : "different";
}
function compareWork(a, b) {
    const both = a.profile !== undefined && b.profile !== undefined;
    const refs = a.references !== undefined && b.references !== undefined;
    const evidence = [
        { dimension: "description", outcome: same(a.description, b.description, true) },
        { dimension: "taskType", outcome: same(a.profile?.taskType, b.profile?.taskType, both) },
        { dimension: "parameters", outcome: same(a.profile?.parameters, b.profile?.parameters, both) },
        { dimension: "constraints", outcome: same(a.profile?.constraints, b.profile?.constraints, both) },
        { dimension: "scope", outcome: same(a.profile?.scope, b.profile?.scope, both) },
        { dimension: "contextReferences", outcome: same(a.references?.join("|"), b.references?.join("|"), refs) },
        { dimension: "provider", outcome: same(a.providerId, b.providerId, a.providerId !== undefined && b.providerId !== undefined) },
    ];
    const outcomeOf = (d) => evidence.find(e => e.dimension === d).outcome;
    let verdict = "exact";
    if (evidence.some(e => e.outcome === "different"))
        verdict = "not_equivalent";
    else if (outcomeOf("taskType") === "unknown")
        verdict = "potential";
    else if (evidence.some(e => e.outcome === "unknown"))
        verdict = "insufficient";
    return { verdict, evidence: Object.freeze(evidence.map(e => Object.freeze(e))) };
}
const RANK = {
    reusable_result: 0, in_flight_equivalent: 1, not_eligible: 2, insufficient_evidence: 3,
    textual_match_only: 4, execute: 5,
};
function decisionRank(decision) {
    return RANK[decision.reason] ?? RANK[decision.kind] ?? 5;
}
/** Bounded in-memory trusted classifications and the latest decision per caller and task. */
class EfficiencyLog {
    #effects = new Map();
    #decisions = new Map();
    effectOf(taskId) {
        return this.#effects.get(taskId);
    }
    /** A classification is immutable once set; repeating it is a no-op. */
    classify(taskId, effect) {
        const current = this.#effects.get(taskId);
        if (current === effect)
            return;
        if (current !== undefined)
            throw new Error("Task effect is already classified differently.");
        if (this.#effects.size >= MAX_EFFICIENCY_RECORDS)
            throw new RangeError("Efficiency record limit reached.");
        this.#effects.set(taskId, effect);
    }
    /** Overwrites the previous decision so repeated evaluation never double counts. */
    record(callerId, decision) {
        const key = JSON.stringify([callerId, decision.taskId]);
        if (!this.#decisions.has(key) && this.#decisions.size >= MAX_EFFICIENCY_RECORDS)
            return;
        this.#decisions.set(key, decision);
    }
    /** True when a new decision can no longer be retained; existing ones can still be updated. */
    get full() {
        return this.#decisions.size >= MAX_EFFICIENCY_RECORDS;
    }
    /** True when a new task effect classification can no longer be retained. */
    get effectsFull() {
        return this.#effects.size >= MAX_EFFICIENCY_RECORDS;
    }
    recorded(callerId, taskId) {
        return this.#decisions.get(JSON.stringify([callerId, taskId]));
    }
}
__exp.MAX_EFFICIENCY_RECORDS = MAX_EFFICIENCY_RECORDS;
__exp.MAX_EFFICIENCY_CANDIDATES = MAX_EFFICIENCY_CANDIDATES;
__exp.WORK_EFFECTS = WORK_EFFECTS;
__exp.canonicalize = canonicalize;
__exp.readProfile = readProfile;
__exp.referenceKey = referenceKey;
__exp.compareWork = compareWork;
__exp.decisionRank = decisionRank;
__exp.EfficiencyLog = EfficiencyLog;

  };
  __factories["core/task-engine.js"] = function (__req, __exp) {
const { platformIsProxy } = __req("./platform.js");
const { AgentRegistry } = __req("./agent-registry.js");
const { AgentDisabledError, AgentNotAssignedError, ContextNotFoundError, EngineBusyError, InvalidExecutionRecoveryError, InvalidTaskTransitionError, PermissionDeniedError, TaskNotFoundError, UnknownAgentError, UnknownProviderError } = __req("./errors.js");
const { cloneImmutable, clonePlainInput } = __req("./immutable.js");
const { PermissionAuditLog, assertValidMaxAuditEntries } = __req("./permission-audit-log.js");
const { PermissionEngine, normalizeSubject } = __req("./permission-engine.js");
const { ProviderRegistry } = __req("./provider-registry.js");
const { toReadonlyAgentRegistry, toReadonlyContextStore, toReadonlyPermissionAuditLog, toReadonlyProviderRegistry, toReadonlyTaskRegistry } = __req("./registry-views.js");
const { assertClock, assertIdGenerator, assertSafePlainObject, assertValidIdentifier, defaultIdGenerator, generateIdentifier, isIsoUtcTimestamp, normalizeTokenUsage, readClock, readOwnDataProperty, readSafeDataProperty, simulatedProviders, systemClock } = __req("./runtime.js");
const { DEFAULT_MAX_ERROR_MESSAGE_LENGTH, DEFAULT_MAX_OUTPUT_LENGTH, REDACTED_PLACEHOLDER, assertValidMaxErrorMessageLength, assertValidMaxOutputLength, containsKnownSecret, createSanitizedTaskError, sanitizeOutput } = __req("./sanitization.js");
const { SharedContextStore, assertContextTaskId, assertValidContextId, assertValidContextScopeId, assertValidContextVersion, assertValidMaxContextContentBytes, assertValidMaxContextEntries, assertValidMaxContextVersionsPerEntry, normalizeContextReferenceInputs, snapshotContextInput, toContextResourceId } = __req("./shared-context-store.js");
const { TaskRegistry } = __req("./task-registry.js");
const { canTransitionTaskStatus } = __req("./task-state-machine.js");
const { aggregateExecutions, TelemetryLog } = __req("./telemetry.js");
const { compareWork, decisionRank, EfficiencyLog, MAX_EFFICIENCY_CANDIDATES, readProfile, referenceKey, WORK_EFFECTS } = __req("./efficiency.js");
const DEFAULT_EXECUTION_TIMEOUT_MS = 60_000;
const MAX_EXECUTION_TIMEOUT_MS = 86_400_000;
const ALLOWED_START_OPTIONS_KEYS = new Set(["timeoutMs"]);
const ALLOWED_PUBLISH_CONTEXT_KEYS = new Set([
    "id",
    "scopeId",
    "kind",
    "title",
    "content",
    "sourceTaskId",
    "source",
    "tags",
    "metadata",
    "references",
]);
const ALLOWED_UPDATE_CONTEXT_KEYS = new Set([
    "expectedVersion",
    "title",
    "content",
    "sourceTaskId",
    "source",
    "tags",
    "metadata",
    "references",
]);
const ALLOWED_INVALIDATE_CONTEXT_KEYS = new Set([
    "expectedVersion",
    "reason",
]);
const ALLOWED_REFERENCE_TASK_CONTEXT_KEYS = new Set([
    "scopeId",
    "contextId",
    "version",
]);
const REDACTED_TIMESTAMP = "1970-01-01T00:00:00.000Z";
const REDACTED_RESULT_ERROR_CODE = "result_redacted";
function assertValidExecutionTimeoutMs(value, label = "executionTimeoutMs") {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > MAX_EXECUTION_TIMEOUT_MS) {
        throw new TypeError(`${label} must be a safe integer between 1 and ${MAX_EXECUTION_TIMEOUT_MS}.`);
    }
}
function telemetrySubject(subject) {
    try {
        return normalizeSubject(clonePlainInput(subject, "Subject"));
    }
    catch {
        throw new TypeError("Invalid telemetry subject.");
    }
}
function assertTelemetryTaskId(id) {
    assertValidIdentifier(id, "Task id");
    if (containsKnownSecret(id))
        throw new TypeError("Invalid telemetry task id.");
}
function isPromiseLike(value) {
    return ((typeof value === "object" || typeof value === "function") &&
        value !== null &&
        typeof value.then === "function");
}
function terminalEventType(status) {
    switch (status) {
        case "succeeded":
            return "task.succeeded";
        case "failed":
            return "task.failed";
        case "cancelled":
            return "task.cancelled";
    }
}
function maxTimestamp(...candidates) {
    let latest;
    let latestMs = Number.NEGATIVE_INFINITY;
    for (const candidate of candidates) {
        if (candidate === undefined) {
            continue;
        }
        const ms = Date.parse(candidate);
        if (ms >= latestMs) {
            latestMs = ms;
            latest = candidate;
        }
    }
    return latest ?? systemClock();
}
/**
 * In-memory task engine (one active task per instance).
 * Every public operation checks permissions with a trusted `Subject` and logs to
 * the bounded audit log. Consequent internal transitions are not re-authorized.
 */
class TaskEngine {
    taskRegistry;
    agentRegistry;
    providerRegistry;
    auditLog;
    contextStore;
    #permissions;
    #auditLog;
    #telemetry;
    #efficiency = new EfficiencyLog();
    #clock;
    #idGenerator;
    #executionTimeoutMs;
    #maxOutputLength;
    #maxErrorMessageLength;
    #tasks;
    #agents;
    #providers;
    #contextStore;
    #results = new Map();
    #lastEventTimestamps = new Map();
    #lastContextEventTimestamps = new Map();
    #subscriptions = new Set();
    #contextSubscriptions = new Set();
    #pendingEvents = [];
    #pendingContextEvents = [];
    #activeExecution;
    #orphanedExecutions = new Set();
    #fallbackEventSequence = 0;
    #emitting = false;
    #emittingContext = false;
    #writingContext = false;
    constructor(options) {
        assertSafePlainObject(options, "TaskEngine options");
        if (!(options.permissions instanceof PermissionEngine)) {
            throw new TypeError("TaskEngine permissions must be a PermissionEngine instance.");
        }
        if (options.clock !== undefined) {
            assertClock(options.clock, "TaskEngine clock");
        }
        if (options.idGenerator !== undefined) {
            assertIdGenerator(options.idGenerator, "TaskEngine idGenerator");
        }
        if (options.maxAuditEntries !== undefined) {
            assertValidMaxAuditEntries(options.maxAuditEntries, "TaskEngine maxAuditEntries");
        }
        if (options.executionTimeoutMs !== undefined) {
            assertValidExecutionTimeoutMs(options.executionTimeoutMs, "TaskEngine executionTimeoutMs");
        }
        if (options.maxOutputLength !== undefined) {
            assertValidMaxOutputLength(options.maxOutputLength, "TaskEngine maxOutputLength");
        }
        if (options.maxErrorMessageLength !== undefined) {
            assertValidMaxErrorMessageLength(options.maxErrorMessageLength, "TaskEngine maxErrorMessageLength");
        }
        if (options.maxContextEntries !== undefined) {
            assertValidMaxContextEntries(options.maxContextEntries, "TaskEngine maxContextEntries");
        }
        if (options.maxContextVersionsPerEntry !== undefined) {
            assertValidMaxContextVersionsPerEntry(options.maxContextVersionsPerEntry, "TaskEngine maxContextVersionsPerEntry");
        }
        if (options.maxContextContentBytes !== undefined) {
            assertValidMaxContextContentBytes(options.maxContextContentBytes, "TaskEngine maxContextContentBytes");
        }
        this.#permissions = options.permissions;
        this.#telemetry = new TelemetryLog(options.maxTelemetryTasks);
        this.#auditLog = new PermissionAuditLog(options.maxAuditEntries !== undefined
            ? { maxEntries: options.maxAuditEntries }
            : {});
        this.#clock = options.clock ?? systemClock;
        this.#idGenerator = options.idGenerator ?? defaultIdGenerator;
        this.#executionTimeoutMs =
            options.executionTimeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS;
        this.#maxOutputLength =
            options.maxOutputLength ?? DEFAULT_MAX_OUTPUT_LENGTH;
        this.#maxErrorMessageLength =
            options.maxErrorMessageLength ?? DEFAULT_MAX_ERROR_MESSAGE_LENGTH;
        this.#tasks = new TaskRegistry({
            clock: this.#clock,
            idGenerator: this.#idGenerator,
        });
        this.#agents = new AgentRegistry();
        this.#providers = new ProviderRegistry();
        this.#contextStore = new SharedContextStore({
            clock: this.#clock,
            idGenerator: this.#idGenerator,
            ...(options.maxContextEntries !== undefined
                ? { maxEntries: options.maxContextEntries }
                : {}),
            ...(options.maxContextVersionsPerEntry !== undefined
                ? { maxVersionsPerEntry: options.maxContextVersionsPerEntry }
                : {}),
            ...(options.maxContextContentBytes !== undefined
                ? { maxContentBytes: options.maxContextContentBytes }
                : {}),
        });
        const readAuthorizer = Object.freeze({
            authorize: (subject, action, resource, resourceScope) => this.#authorize(subject, action, resource, resourceScope),
            isAllowed: (subject, action, resource) => this.#isAllowed(subject, action, resource),
        });
        this.taskRegistry = toReadonlyTaskRegistry(this.#tasks, readAuthorizer);
        this.agentRegistry = toReadonlyAgentRegistry(this.#agents, readAuthorizer);
        this.providerRegistry = toReadonlyProviderRegistry(this.#providers, readAuthorizer);
        this.auditLog = toReadonlyPermissionAuditLog(this.#auditLog, readAuthorizer);
        this.contextStore = toReadonlyContextStore(this.#contextStore, readAuthorizer, (caller, record) => this.#projectContextLinks(caller, record));
    }
    registerProvider(subject, provider, options) {
        if (typeof provider !== "object" ||
            provider === null ||
            Array.isArray(provider)) {
            throw new TypeError("Provider must be an object.");
        }
        let provenance;
        if (options !== undefined) {
            assertSafePlainObject(options, "RegisterProviderOptions");
            for (const key of Object.getOwnPropertyNames(options)) {
                if (key !== "provenance") {
                    throw new TypeError(`RegisterProviderOptions contains unexpected property: ${key}`);
                }
            }
            if (options.provenance !== undefined) {
                if (options.provenance !== "real" && options.provenance !== "simulated") {
                    throw new TypeError("RegisterProviderOptions provenance must be 'real' or 'simulated'.");
                }
                provenance = options.provenance;
            }
        }
        const id = readSafeDataProperty(provider, "id", "Provider id");
        assertValidIdentifier(id, "Provider id");
        const resource = {
            type: "provider",
            id,
        };
        const normalizedSubject = normalizeSubject(subject);
        if (normalizedSubject.kind !== "system" &&
            normalizedSubject.kind !== "operator") {
            const evaluatedAt = readClock(this.#clock, "TaskEngine clock");
            const decision = Object.freeze({
                allowed: false,
                effect: "deny",
                reasonCode: "default-deny",
                reason: "Provider registration is restricted to authorized system or operator subjects.",
                subjectId: normalizedSubject.id,
                action: "provider.register",
                resource: Object.freeze({ ...resource }),
                evaluatedAt,
            });
            this.#auditLog.record(decision, normalizedSubject.kind, "entity");
            throw new PermissionDeniedError(decision);
        }
        this.#authorize(normalizedSubject, "provider.register", resource, "entity");
        return this.#providers.register(provider, id, provenance);
    }
    registerAgent(subject, agent) {
        assertSafePlainObject(agent, "Agent");
        const rawAgent = agent;
        const idProp = readOwnDataProperty(rawAgent, "id");
        const id = idProp.present && idProp.valid ? idProp.value : undefined;
        assertValidIdentifier(id, "Agent id");
        const nameProp = readOwnDataProperty(rawAgent, "name");
        const providerIdProp = readOwnDataProperty(rawAgent, "providerId");
        const roleProp = readOwnDataProperty(rawAgent, "role");
        const tierProp = readOwnDataProperty(rawAgent, "tier");
        const enabledProp = readOwnDataProperty(rawAgent, "enabled");
        const metadataProp = readOwnDataProperty(rawAgent, "metadata");
        const snapshot = {
            id,
            name: nameProp.present && nameProp.valid ? nameProp.value : undefined,
            providerId: providerIdProp.present && providerIdProp.valid
                ? providerIdProp.value
                : undefined,
            role: roleProp.present && roleProp.valid ? roleProp.value : undefined,
            tier: tierProp.present && tierProp.valid ? tierProp.value : undefined,
            enabled: enabledProp.present && enabledProp.valid ? enabledProp.value : undefined,
            ...(metadataProp.present &&
                metadataProp.valid &&
                metadataProp.value !== undefined
                ? { metadata: metadataProp.value }
                : {}),
        };
        this.#authorize(subject, "agent.register", {
            type: "agent",
            id,
        }, "entity");
        return this.#agents.register(snapshot);
    }
    createTask(subject, request) {
        assertSafePlainObject(request, "CreateTaskRequest");
        const rawRequest = request;
        const idProp = readOwnDataProperty(rawRequest, "id");
        const explicitId = idProp.present && idProp.valid ? idProp.value : undefined;
        if (explicitId !== undefined) {
            assertValidIdentifier(explicitId, "Task id");
        }
        const descriptionProp = readOwnDataProperty(rawRequest, "description");
        const priorityProp = readOwnDataProperty(rawRequest, "priority");
        const parentIdProp = readOwnDataProperty(rawRequest, "parentId");
        const metadataProp = readOwnDataProperty(rawRequest, "metadata");
        const description = descriptionProp.present && descriptionProp.valid
            ? descriptionProp.value
            : undefined;
        const priority = priorityProp.present && priorityProp.valid
            ? priorityProp.value
            : undefined;
        const parentId = parentIdProp.present && parentIdProp.valid
            ? parentIdProp.value
            : undefined;
        const metadata = metadataProp.present && metadataProp.valid
            ? metadataProp.value
            : undefined;
        const caller = this.#authorize(subject, "task.create", {
            type: "task",
            id: explicitId ?? "new",
        }, explicitId !== undefined ? "entity" : "singleton");
        const task = this.#tasks.create({
            ...(explicitId !== undefined ? { id: explicitId } : {}),
            description: description,
            ...(priority !== undefined ? { priority: priority } : {}),
            ...(parentId !== undefined ? { parentId: parentId } : {}),
            ...(metadata !== undefined
                ? { metadata: metadata }
                : {}),
        });
        this.#telemetry.observe(task.id, "created", task.createdAt, caller.kind);
        this.#emitTaskEvent("task.created", task, { status: "pending" });
        return task;
    }
    /**
     * Assigns an agent and moves the task to `queued`; keeps it `pending` if validation fails.
     * Redacts private task fields in the return value when the caller lacks `task.read`.
     */
    queueTask(subject, taskId, agentId) {
        assertValidIdentifier(taskId, "Task id");
        const caller = this.#authorize(subject, "task.queue", {
            type: "task",
            id: taskId,
        }, "entity");
        assertValidIdentifier(agentId, "Agent id");
        const task = this.#requireTask(taskId);
        if (task.status !== "pending") {
            throw new InvalidTaskTransitionError(this.#canReadTask(caller, taskId) ? task.status : undefined, "queued");
        }
        const agent = this.#agents.get(agentId);
        if (agent === undefined) {
            throw new UnknownAgentError(this.#canReadAgent(caller, agentId) ? agentId : undefined);
        }
        if (!agent.enabled) {
            throw new AgentDisabledError(this.#canReadAgent(caller, agent.id) ? agent.id : undefined);
        }
        if (!this.#providers.has(agent.providerId)) {
            const canSeeProviderId = this.#canReadAgent(caller, agent.id) &&
                this.#canReadProvider(caller, agent.providerId);
            throw new UnknownProviderError(canSeeProviderId ? agent.providerId : undefined);
        }
        const queued = this.#applyTransition(taskId, "queued", {
            assignedAgentId: agent.id,
        });
        this.#telemetry.observe(taskId, "queued", this.#tasks.getLastTimestamp(taskId), caller.kind);
        this.#emitTaskEvent("task.queued", queued, {
            status: "queued",
            previousStatus: "pending",
        });
        return this.#projectTaskForCaller(caller, queued);
    }
    /**
     * Runs a queued task through its agent's provider with the configured timeout.
     * Redacts the returned result when the caller lacks `result.read`, while storing the full result internally.
     */
    async startTask(subject, taskId, options) {
        assertValidIdentifier(taskId, "Task id");
        let timeoutMs = this.#executionTimeoutMs;
        if (options !== undefined) {
            assertSafePlainObject(options, "StartTaskOptions");
            for (const key of Object.getOwnPropertyNames(options)) {
                if (!ALLOWED_START_OPTIONS_KEYS.has(key)) {
                    throw new TypeError(`StartTaskOptions contains unexpected property: ${key}`);
                }
            }
            if (options.timeoutMs !== undefined) {
                assertValidExecutionTimeoutMs(options.timeoutMs, "StartTaskOptions timeoutMs");
                timeoutMs = options.timeoutMs;
            }
        }
        const caller = this.#authorize(subject, "task.start", {
            type: "task",
            id: taskId,
        }, "entity");
        const task = this.#requireTask(taskId);
        if (task.status !== "queued") {
            throw new InvalidTaskTransitionError(this.#canReadTask(caller, taskId) ? task.status : undefined, "running");
        }
        if (this.#activeExecution !== undefined) {
            const activeTaskId = this.#activeExecution.taskId;
            throw new EngineBusyError(this.#canReadTask(caller, activeTaskId) ? activeTaskId : undefined);
        }
        const agentId = task.assignedAgentId;
        if (agentId === undefined) {
            throw new AgentNotAssignedError(taskId);
        }
        const agent = this.#agents.get(agentId);
        if (agent === undefined) {
            const canSeeAgent = this.#canReadTask(caller, taskId) &&
                this.#canReadAgent(caller, agentId);
            throw new UnknownAgentError(canSeeAgent ? agentId : undefined);
        }
        if (!agent.enabled) {
            const canSeeAgent = this.#canReadTask(caller, taskId) &&
                this.#canReadAgent(caller, agent.id);
            throw new AgentDisabledError(canSeeAgent ? agent.id : undefined);
        }
        const provider = this.#providers.get(agent.providerId);
        if (provider === undefined) {
            const canSeeProvider = this.#canReadTask(caller, taskId) &&
                this.#canReadAgent(caller, agent.id) &&
                this.#canReadProvider(caller, agent.providerId);
            throw new UnknownProviderError(canSeeProvider ? agent.providerId : undefined);
        }
        const startedAt = readClock(this.#clock, "TaskEngine clock", task.createdAt);
        const runningTask = this.#applyTransition(taskId, "running");
        const abortController = new AbortController();
        const execution = {
            providerId: agent.providerId,
            taskId,
            agentId,
            startedAt,
            abortController,
            timeoutTimer: undefined,
            settleDelayTimer: undefined,
            logicallyFinished: false,
            logicalTermination: undefined,
            providerSettled: false,
            logicalResult: undefined,
            resolveLogical: undefined,
        };
        this.#activeExecution = execution;
        this.#telemetry.observe(taskId, "started", this.#tasks.getLastTimestamp(taskId), caller.kind);
        try {
            this.#emitTaskEventSafe("task.started", runningTask, {
                status: "running",
                previousStatus: "queued",
            });
            const afterStart = this.#tasks.get(taskId);
            if (afterStart === undefined || afterStart.status === "cancelled") {
                execution.logicallyFinished = true;
                execution.logicalTermination = "cancelled";
                execution.providerSettled = true;
                const cancelledResult = this.#ensureCancelledResult(taskId, agentId, startedAt);
                this.#releaseSlotIfActive(execution);
                return this.#projectResultForCaller(caller, taskId, cancelledResult);
            }
            if (afterStart.status !== "running") {
                execution.logicallyFinished = true;
                execution.providerSettled = true;
                this.#releaseSlotIfActive(execution);
                const existing = this.#results.get(taskId);
                if (existing !== undefined) {
                    return this.#projectResultForCaller(caller, taskId, existing);
                }
                return this.#projectResultForCaller(caller, taskId, this.#finalizeInternalError(taskId, agentId, startedAt));
            }
            const logicalPromise = new Promise((resolve) => {
                execution.resolveLogical = resolve;
            });
            this.#telemetry.observe(taskId, "invoked");
            const providerPromise = this.#invokeProvider(provider, runningTask, agent, abortController.signal);
            execution.timeoutTimer = setTimeout(() => {
                this.#handleExecutionTimeout(execution, timeoutMs);
            }, timeoutMs);
            void providerPromise.then((outcome) => {
                this.#handleProviderSettled(execution, outcome);
            });
            return this.#projectResultForCaller(caller, taskId, await logicalPromise);
        }
        catch {
            this.#clearExecutionTimers(execution);
            execution.logicallyFinished = true;
            execution.providerSettled = true;
            this.#releaseSlotIfActive(execution);
            return this.#projectResultForCaller(caller, taskId, this.#finalizeInternalError(taskId, agentId, startedAt));
        }
    }
    /**
     * Cancels a `pending`, `queued`, or `running` task.
     * For running tasks, aborts the signal and keeps the slot `draining` until the provider settles or `recoverExecutionSlot` is called.
     * Redacts private task fields when the caller lacks `task.read`.
     */
    cancelTask(subject, taskId) {
        assertValidIdentifier(taskId, "Task id");
        const caller = this.#authorize(subject, "task.cancel", {
            type: "task",
            id: taskId,
        }, "entity");
        const task = this.#requireTask(taskId);
        const previousStatus = task.status;
        if (!canTransitionTaskStatus(previousStatus, "cancelled")) {
            throw new InvalidTaskTransitionError(this.#canReadTask(caller, taskId) ? previousStatus : undefined, "cancelled");
        }
        const isRunningActive = previousStatus === "running" &&
            this.#activeExecution?.taskId === taskId;
        const cancelled = isRunningActive
            ? this.#applyTransitionSafe(taskId, "cancelled")
            : this.#applyTransition(taskId, "cancelled");
        this.#telemetry.observe(taskId, "terminal", this.#tasks.getLastTimestamp(taskId), caller.kind, "cancelled");
        if (isRunningActive && this.#activeExecution !== undefined) {
            const execution = this.#activeExecution;
            this.#clearExecutionTimers(execution);
            execution.logicallyFinished = true;
            execution.logicalTermination = "cancelled";
            // Materialize the cancelled result immediately and let a cooperative provider settle before resolving startTask once.
            const cancelledResult = this.#ensureCancelledResult(execution.taskId, execution.agentId, execution.startedAt);
            execution.logicalResult = cancelledResult;
            this.#abortSafely(execution.abortController);
            if (execution.providerSettled || execution.resolveLogical === undefined) {
                this.#resolveLogicalOnce(execution, cancelledResult);
            }
            else {
                execution.settleDelayTimer = setTimeout(() => {
                    execution.settleDelayTimer = undefined;
                    this.#resolveLogicalOnce(execution, cancelledResult);
                }, 0);
            }
        }
        const payload = {
            status: "cancelled",
            previousStatus,
            reason: "cancelled",
        };
        if (isRunningActive) {
            this.#emitTaskEventSafe("task.cancelled", cancelled, payload);
        }
        else {
            this.#emitTaskEvent("task.cancelled", cancelled, payload);
        }
        return this.#projectTaskForCaller(caller, cancelled);
    }
    /** Returns engine capacity state; includes `taskId` only if the caller has `task.read`. */
    getExecutionState(subject) {
        const caller = this.#authorize(subject, "system.read", {
            type: "system",
            id: "execution",
        }, "singleton");
        const execution = this.#activeExecution;
        if (execution === undefined) {
            return Object.freeze({
                phase: "idle",
                busy: false,
                logicallyFinished: false,
                providerSettled: true,
                orphanedExecutions: this.#orphanedExecutions.size,
            });
        }
        const phase = execution.logicallyFinished
            ? "draining"
            : "running";
        const canSeeTaskId = this.#canReadTask(caller, execution.taskId);
        return Object.freeze({
            phase,
            busy: true,
            ...(canSeeTaskId ? { taskId: execution.taskId } : {}),
            logicallyFinished: execution.logicallyFinished,
            ...(execution.logicalTermination !== undefined
                ? { logicalTermination: execution.logicalTermination }
                : {}),
            providerSettled: execution.providerSettled,
            orphanedExecutions: this.#orphanedExecutions.size,
        });
    }
    /**
     * Releases a slot stuck in `draining` when a provider ignored `AbortSignal`.
     * Rejects recovery if the task is still actively running.
     */
    recoverExecutionSlot(subject) {
        const caller = this.#authorize(subject, "system.recover", {
            type: "system",
            id: "execution",
        }, "singleton");
        const execution = this.#activeExecution;
        if (execution === undefined) {
            return Object.freeze({
                recovered: false,
                previousPhase: "idle",
                orphanedExecutions: this.#orphanedExecutions.size,
            });
        }
        const canSeeExecutionTaskId = this.#canReadTask(caller, execution.taskId) ||
            this.#isAllowed(caller, "system.read", {
                type: "system",
                id: "execution",
            });
        if (!execution.logicallyFinished) {
            throw new InvalidExecutionRecoveryError(canSeeExecutionTaskId ? execution.taskId : undefined);
        }
        this.#clearExecutionTimers(execution);
        this.#abortSafely(execution.abortController);
        this.#activeExecution = undefined;
        if (!execution.providerSettled) {
            this.#orphanedExecutions.add(execution);
            this.#telemetry.observe(execution.taskId, "orphaned", undefined, caller.kind);
        }
        if (execution.logicalTermination === "cancelled") {
            const cancelledResult = this.#ensureCancelledResult(execution.taskId, execution.agentId, execution.startedAt);
            this.#resolveLogicalOnce(execution, cancelledResult);
        }
        else if (execution.logicalResult !== undefined) {
            this.#resolveLogicalOnce(execution, execution.logicalResult);
        }
        return Object.freeze({
            recovered: true,
            previousPhase: "draining",
            ...(canSeeExecutionTaskId ? { abandonedTaskId: execution.taskId } : {}),
            ...(execution.logicalTermination !== undefined
                ? { logicalTermination: execution.logicalTermination }
                : {}),
            orphanedExecutions: this.#orphanedExecutions.size,
        });
    }
    getTaskTelemetry(subject, taskId) {
        assertTelemetryTaskId(taskId);
        const resource = { type: "task", id: taskId };
        const caller = this.#authorize(telemetrySubject(subject), "telemetry.task", resource, "entity");
        this.#authorize(caller, "task.read", resource, "entity");
        this.#authorize(caller, "result.read", { type: "result", id: taskId }, "entity");
        return this.#projectTelemetry(caller, taskId, true)?.metrics;
    }
    getExecutionMetrics(subject, taskIds) {
        const caller = this.#authorize(telemetrySubject(subject), "telemetry.aggregate", { type: "system", id: "execution" }, "singleton");
        this.#authorize(caller, "task.list", { type: "task", id: "all" }, "collection");
        this.#authorize(caller, "agent.list", { type: "agent", id: "all" }, "collection");
        const rows = [];
        for (const id of this.#readTaskIds(taskIds)) {
            if (!this.#isAllowed(caller, "telemetry.task", { type: "task", id }) ||
                !this.#canReadTask(caller, id) || !this.#canReadResult(caller, id))
                continue;
            const row = this.#projectTelemetry(caller, id, false);
            if (row?.metrics.agentId !== undefined)
                rows.push(row);
        }
        return aggregateExecutions(rows);
    }
    #readTaskIds(taskIds) {
        if (platformIsProxy(taskIds) || !Array.isArray(taskIds) || taskIds.length > 256) {
            throw new TypeError("Expected at most 256 task IDs.");
        }
        const { ids } = clonePlainInput({ ids: taskIds }, "Telemetry query");
        for (const id of ids)
            assertTelemetryTaskId(id);
        return new Set(ids);
    }
    /** Returns true when EfficiencyLog still has capacity to record a new task effect classification. */
    canClassifyTaskEffect(subject) {
        const resource = { type: "system", id: "efficiency" };
        const caller = this.#authorize(telemetrySubject(subject), "efficiency.aggregate", resource, "singleton");
        if (caller.kind === "agent") {
            const denied = {
                allowed: false,
                effect: "deny",
                reasonCode: "default-deny",
                reason: "Subject kind is not trusted to classify effects.",
                subjectId: caller.id,
                action: "efficiency.aggregate",
                resource,
                evaluatedAt: this.#safeReadClock("1970-01-01T00:00:00.000Z"),
            };
            this.#auditLog.record(denied, caller.kind, "singleton");
            throw new PermissionDeniedError(denied);
        }
        return !this.#efficiency.effectsFull;
    }
    /**
     * Trusted side-effect classification of a task (`efficiency.classify`).
     * It is immutable once set and is the only evidence that makes a result reusable.
     */
    classifyTaskEffect(subject, taskId, effect) {
        assertTelemetryTaskId(taskId);
        if (typeof effect !== "string" || !WORK_EFFECTS.has(effect))
            throw new TypeError("Invalid work effect.");
        const resource = { type: "task", id: taskId };
        const caller = this.#authorize(telemetrySubject(subject), "efficiency.classify", resource, "entity");
        this.#authorize(caller, "task.read", resource, "entity");
        // Only trusted hosts and operators classify; an agent must never shape its own reuse eligibility.
        if (caller.kind === "agent") {
            const denied = {
                allowed: false, effect: "deny", reasonCode: "default-deny", reason: "Subject kind is not trusted to classify effects.",
                subjectId: caller.id, action: "efficiency.classify", resource, evaluatedAt: this.#safeReadClock("1970-01-01T00:00:00.000Z"),
            };
            this.#auditLog.record(denied, caller.kind, "entity");
            throw new PermissionDeniedError(denied);
        }
        this.#requireTask(taskId);
        this.#efficiency.classify(taskId, effect);
    }
    /**
     * Advisory redundancy check before dispatch. Compares the task only with earlier tasks
     * the caller can fully read, by exact declared identity (never by text similarity).
     * It changes no task state; nothing is skipped, reused or counted as saved.
     */
    evaluateEfficiency(subject, taskId) {
        assertTelemetryTaskId(taskId);
        const resource = { type: "task", id: taskId };
        const caller = this.#authorize(telemetrySubject(subject), "efficiency.evaluate", resource, "entity");
        this.#authorize(caller, "task.read", resource, "entity");
        const task = this.#tasks.get(taskId);
        if (!task)
            return undefined;
        const agent = task.assignedAgentId === undefined ? undefined : this.#agents.get(task.assignedAgentId);
        if (agent) {
            this.#authorize(caller, "agent.read", { type: "agent", id: agent.id }, "entity");
            this.#authorize(caller, "provider.read", { type: "provider", id: agent.providerId }, "entity");
        }
        const evaluatedAt = this.#safeReadClock(task.createdAt);
        const make = (kind, reason, extra = {}) => Object.freeze({
            taskId, kind, reason, sharedContext: Object.freeze([]), evidence: Object.freeze([]),
            limitations: Object.freeze(["advisory_only"]), applied: false, evaluatedAt,
            examined: 0, searchComplete: true, ...extra,
        });
        let decision;
        if (task.status !== "pending" && task.status !== "queued") {
            decision = make("not_eligible", "task_already_dispatched");
        }
        else {
            decision = this.#searchRedundancy(caller, task, make);
        }
        this.#efficiency.record(caller.id, decision);
        return decision;
    }
    #identify(caller, task) {
        const agent = task.assignedAgentId === undefined ? undefined : this.#agents.get(task.assignedAgentId);
        if (task.assignedAgentId !== undefined && (!agent || !this.#canReadAgent(caller, agent.id) ||
            !this.#canReadProvider(caller, agent.providerId)))
            return undefined;
        const refs = this.#contextStore.getTaskReferences(task.id);
        const readable = refs.every(ref => this.#canReadContext(caller, ref.scopeId, ref.contextId));
        return {
            refs,
            identity: {
                description: task.description,
                profile: readProfile(task.metadata),
                references: readable ? refs.map(referenceKey).sort() : undefined,
                providerId: agent?.providerId,
            },
        };
    }
    #searchRedundancy(caller, task, make) {
        const mine = this.#identify(caller, task);
        const all = this.#tasks.list();
        let examined = 0;
        let searchComplete = true;
        let best;
        // Newest first; only tasks fully readable by the caller are ever compared or counted.
        for (let i = all.length - 1; i >= 0; i--) {
            const other = all[i];
            if (other.id === task.id || containsKnownSecret(other.id) || !this.#canReadTask(caller, other.id))
                continue;
            const theirs = this.#identify(caller, other);
            if (!theirs || theirs.identity.references === undefined)
                continue;
            const result = this.#results.get(other.id);
            const done = other.status === "succeeded" || other.status === "failed" || other.status === "cancelled";
            if (done && (!result || !this.#canReadResult(caller, other.id)))
                continue;
            if (examined >= MAX_EFFICIENCY_CANDIDATES) {
                searchComplete = false;
                break;
            }
            examined++;
            const { verdict, evidence } = compareWork(mine.identity, theirs.identity);
            if (verdict === "not_equivalent")
                continue;
            const mineKeys = new Set(mine.identity.references ?? []);
            const shared = theirs.refs.filter(ref => mineKeys.has(referenceKey(ref)));
            const sharedContext = Object.freeze(shared.map(({ scopeId, contextId, version, versionId }) => Object.freeze({ scopeId, contextId, version, versionId })));
            const limitations = ["advisory_only"];
            let kind;
            let reason;
            if (verdict === "potential")
                [kind, reason] = ["potential_duplicate", "textual_match_only"];
            else if (verdict === "insufficient")
                [kind, reason] = ["insufficient_evidence", "dimension_unverifiable"];
            else if (!done)
                [kind, reason] = ["potential_duplicate", "in_flight_equivalent"];
            else if (other.status !== "succeeded" || result.status !== "succeeded" || result.output === null ||
                result.error !== null || result.taskId !== other.id)
                [kind, reason] = ["not_eligible", "prior_not_successful"];
            else {
                const effects = [this.#efficiency.effectOf(task.id), this.#efficiency.effectOf(other.id)];
                if (effects.includes(undefined))
                    [kind, reason] = ["not_eligible", "effect_unclassified"];
                else if (effects.some(effect => effect !== "pure_query"))
                    [kind, reason] = ["not_eligible", "effect_not_reusable"];
                else if (shared.some(ref => ref.status === "invalidated"))
                    [kind, reason] = ["not_eligible", "context_invalidated"];
                else {
                    [kind, reason] = ["reusable_result", "verified_result"];
                    // Shared context says nothing about files or other state outside UAO.
                    limitations.push("external_state_not_verified");
                    if (shared.some(ref => ref.status === "superseded"))
                        limitations.push("superseded_context_version");
                }
            }
            const next = make(kind, reason, {
                candidateTaskId: other.id, sharedContext, evidence, limitations: Object.freeze(limitations),
            });
            if (!best || decisionRank(next) < decisionRank(best))
                best = next;
        }
        const final = best ?? make("execute", "no_equivalent_work");
        const limits = searchComplete ? final.limitations : Object.freeze([...final.limitations, "search_limit_reached"]);
        return Object.freeze({ ...final, limitations: limits, examined, searchComplete });
    }
    /** Cheap local revalidation of a retained recommendation; it never searches or records anything. */
    #stillValid(caller, task, decision) {
        const candidateId = decision.candidateTaskId;
        if (candidateId === undefined || (task.status !== "pending" && task.status !== "queued"))
            return false;
        const other = this.#tasks.get(candidateId);
        if (!other || !this.#canReadTask(caller, candidateId))
            return false;
        const isInFlight = decision.reason === "in_flight_equivalent";
        if (isInFlight) {
            if (other.status !== "pending" && other.status !== "queued" && other.status !== "running")
                return false;
        }
        else {
            const result = this.#results.get(candidateId);
            if (other.status !== "succeeded" || !result || result.status !== "succeeded" || !this.#canReadResult(caller, candidateId)) {
                return false;
            }
        }
        const taskRefs = this.#contextStore.getTaskReferences(task.id);
        const candidateRefs = this.#contextStore.getTaskReferences(candidateId);
        if (taskRefs.length !== decision.sharedContext.length || candidateRefs.length !== decision.sharedContext.length) {
            return false;
        }
        if (!taskRefs.every(ref => this.#canReadContext(caller, ref.scopeId, ref.contextId)) ||
            !candidateRefs.every(ref => this.#canReadContext(caller, ref.scopeId, ref.contextId))) {
            return false;
        }
        const expected = decision.sharedContext.map(referenceKey).sort();
        const mine = taskRefs.map(referenceKey).sort();
        const theirs = candidateRefs.map(referenceKey).sort();
        if (!expected.every((key, i) => mine[i] === key && theirs[i] === key))
            return false;
        return isInFlight || taskRefs.every(ref => ref.status !== "invalidated");
    }
    /** Work breakdown of visible tasks, kept separate so unexecuted work never degrades execution metrics. */
    getEfficiencySummary(subject, taskIds) {
        const caller = this.#authorize(telemetrySubject(subject), "efficiency.aggregate", { type: "system", id: "efficiency" }, "singleton");
        this.#authorize(caller, "task.list", { type: "task", id: "all" }, "collection");
        const counts = { executed: 0, pending: 0, cancelledWithoutInvocation: 0, unknown: 0 };
        const executedTaskIds = [];
        let evaluated = 0;
        let redundancyDetected = 0;
        let reuseRecommended = 0;
        let staleRecommendations = 0;
        let decisionCoverage = "complete";
        for (const id of this.#readTaskIds(taskIds)) {
            const task = this.#tasks.get(id);
            if (!task || !this.#canReadTask(caller, id) || !this.#canReadResult(caller, id))
                continue;
            const { timing } = this.#telemetry.snapshot(id);
            if (timing.observations.some(point => point.phase === "invoked")) {
                counts.executed++;
                executedTaskIds.push(id);
            }
            else if (timing.coverage !== "complete")
                counts.unknown++; // absence of observations proves nothing
            else if (task.status === "pending" || task.status === "queued" || task.status === "running")
                counts.pending++;
            else if (task.status === "cancelled")
                counts.cancelledWithoutInvocation++;
            else
                counts.unknown++;
            const decision = this.#efficiency.recorded(caller.id, id);
            if (!decision) {
                if (this.#efficiency.full)
                    decisionCoverage = "incomplete";
                continue;
            }
            evaluated++;
            if (decision.reason !== "in_flight_equivalent" && decision.reason !== "verified_result")
                continue;
            if (!this.#stillValid(caller, task, decision)) {
                staleRecommendations++;
                continue;
            }
            redundancyDetected++;
            if (decision.reason === "verified_result")
                reuseRecommended++;
        }
        return Object.freeze({
            ...counts, executedTaskIds: Object.freeze(executedTaskIds), evaluated, redundancyDetected,
            reuseRecommended, staleRecommendations, decisionCoverage, applied: 0, savings: "unknown",
        });
    }
    getScopeTelemetry(subject, scopeId) {
        assertValidContextScopeId(scopeId);
        const resource = { type: "context", id: `${scopeId}:all` };
        const caller = this.#authorize(telemetrySubject(subject), "telemetry.scope", resource, "collection");
        this.#authorize(caller, "context.list", resource, "collection");
        let published = 0;
        let updated = 0;
        let invalidated = 0;
        // Each committed version after the first represents one update.
        for (const record of this.#contextStore.listByScope(scopeId)) {
            if (!this.#canMeasureContext(caller, scopeId, record.id))
                continue;
            published++;
            updated += record.latestVersion - 1;
            if (record.invalidatedAt !== undefined)
                invalidated++;
        }
        return Object.freeze({ scopeId, published, updated, invalidated });
    }
    #canMeasureContext(caller, scopeId, contextId) {
        return this.#canReadContext(caller, scopeId, contextId) &&
            this.#isAllowed(caller, "telemetry.context", {
                type: "context", id: toContextResourceId(scopeId, contextId),
            });
    }
    #projectTelemetry(caller, taskId, includeReferences) {
        const task = this.#tasks.get(taskId);
        if (!task)
            return undefined;
        const agentId = task.assignedAgentId;
        const agent = agentId === undefined ? undefined : this.#agents.get(agentId);
        if (agentId !== undefined && (!agent || containsKnownSecret(agentId) ||
            containsKnownSecret(agent.providerId) || !this.#canReadAgent(caller, agentId) ||
            !this.#isAllowed(caller, "telemetry.agent", { type: "agent", id: agentId }) ||
            !this.#canReadProvider(caller, agent.providerId)))
            return undefined;
        const references = includeReferences ? this.#contextStore.getTaskReferences(taskId)
            .filter(ref => this.#canMeasureContext(caller, ref.scopeId, ref.contextId))
            .map(({ scopeId, contextId, version, versionId, referencedAt }) => Object.freeze({ scopeId, contextId, version, versionId, referencedAt })) : [];
        if (task !== this.#tasks.get(taskId))
            return undefined;
        const provider = agent && this.#providers.get(agent.providerId);
        const simulated = agent !== undefined &&
            provider !== undefined &&
            (simulatedProviders.has(provider) ||
                this.#providers.getProvenance(agent.providerId) === "simulated");
        const usage = this.#results.get(taskId)?.usage;
        const { timing, interval } = this.#telemetry.snapshot(taskId);
        const metrics = Object.freeze({
            taskId, status: task.status,
            ...(agent ? { agentId: agent.id, providerId: agent.providerId } : {}),
            simulated,
            ...timing,
            references: Object.freeze(references),
            activityMs: "unknown",
            usage: usage ?? "unknown",
            usageSource: !usage ? "unknown" : simulated ? "simulated" : "declared",
            cost: "unknown",
            quota: "unknown",
        });
        return { metrics, interval };
    }
    getTask(subject, taskId) {
        assertValidIdentifier(taskId, "Task id");
        this.#authorize(subject, "task.read", { type: "task", id: taskId }, "entity");
        return this.#tasks.get(taskId);
    }
    getResult(subject, taskId) {
        assertValidIdentifier(taskId, "Task id");
        this.#authorize(subject, "result.read", { type: "result", id: taskId }, "entity");
        return this.#results.get(taskId);
    }
    /**
     * Publishes a new versioned context item inside an explicit scope.
     * Redacts content and provenance in the returned record if the caller lacks `context.read`.
     */
    publishContext(subject, request) {
        return this.#writeContext(() => {
            const input = snapshotContextInput(request, ALLOWED_PUBLISH_CONTEXT_KEYS, "PublishContextRequest");
            const { id, scopeId } = input;
            assertValidContextScopeId(scopeId, "Context scopeId");
            if (id !== undefined)
                assertValidContextId(id, "Context id");
            const caller = this.#authorize(subject, "context.create", { type: "context", id: `${scopeId}:${id ?? "new"}` }, "entity");
            const links = this.#authorizeContextLinks(caller, scopeId, input);
            const change = this.#contextStore.prepareCreate({ ...input, ...links, actor: caller });
            return this.#commitContextRecord("context.created", change, caller);
        });
    }
    /** Appends a version only if the expected version is still current. */
    updateContext(subject, scopeId, contextId, request) {
        return this.#writeContext(() => {
            const input = snapshotContextInput(request, ALLOWED_UPDATE_CONTEXT_KEYS, "UpdateContextRequest");
            assertValidContextVersion(input.expectedVersion, "Context expectedVersion");
            const { caller, canRead } = this.#authorizeContextChange(subject, "context.update", scopeId, contextId);
            const links = this.#authorizeContextLinks(caller, scopeId, input);
            const change = this.#contextStore.prepareUpdate(scopeId, contextId, {
                ...input,
                ...links,
                actor: caller,
                revealCurrentVersionOnConflict: canRead,
            });
            return this.#commitContextRecord("context.updated", change, caller);
        });
    }
    /** Invalidates the item while preserving its historical versions. */
    invalidateContext(subject, scopeId, contextId, request) {
        return this.#writeContext(() => {
            const input = snapshotContextInput(request === undefined ? {} : request, ALLOWED_INVALIDATE_CONTEXT_KEYS, "InvalidateContextRequest");
            const { caller, canRead } = this.#authorizeContextChange(subject, "context.invalidate", scopeId, contextId);
            const change = this.#contextStore.prepareInvalidation(scopeId, contextId, {
                ...input,
                actor: caller,
                revealCurrentVersionOnConflict: canRead,
            });
            return this.#commitContextRecord("context.invalidated", change, caller);
        });
    }
    /** Records that a task consumed a specific authorized context version. */
    referenceTaskContext(subject, taskId, request) {
        return this.#writeContext(() => {
            assertContextTaskId(taskId);
            const { scopeId, contextId, version } = snapshotContextInput(request, ALLOWED_REFERENCE_TASK_CONTEXT_KEYS, "ReferenceTaskContextRequest");
            assertValidContextScopeId(scopeId, "Context scopeId");
            assertValidContextId(contextId, "Context id");
            assertValidContextVersion(version, "Context version");
            // Check both resources before looking up either one.
            const resource = { type: "context", id: toContextResourceId(scopeId, contextId) };
            const caller = this.#authorize(subject, "context.reference", resource, "entity");
            this.#authorize(caller, "context.read", resource, "entity");
            this.#authorize(caller, "task.read", { type: "task", id: taskId }, "entity");
            this.#requireTask(taskId);
            const { reference, kind, commit } = this.#contextStore.prepareTaskReference(taskId, scopeId, contextId, version, caller.id, (scope, id) => this.#canReadContext(caller, scope, id));
            if (commit) {
                this.#commitContextReference(reference, kind, caller, commit);
            }
            return reference;
        });
    }
    #authorizeContextChange(subject, action, scopeId, contextId) {
        assertValidContextScopeId(scopeId, "Context scopeId");
        assertValidContextId(contextId, "Context id");
        const resource = { type: "context", id: toContextResourceId(scopeId, contextId) };
        const caller = this.#authorize(subject, action, resource, "entity");
        const canRead = this.#canReadContext(caller, scopeId, contextId);
        const owner = this.#contextStore.getOwnerSubjectId(scopeId, contextId);
        // Without read access a missing item follows the same path as another owner's item.
        if (owner !== caller.id && (owner !== undefined || !canRead)) {
            this.#authorize(caller, `${action}-any`, resource, "entity");
        }
        if (owner === undefined)
            throw new ContextNotFoundError(scopeId, contextId);
        return { caller, canRead };
    }
    #authorizeContextLinks(caller, scopeId, input) {
        const { sourceTaskId } = input;
        const references = normalizeContextReferenceInputs(input.references, scopeId);
        if (sourceTaskId !== undefined) {
            assertContextTaskId(sourceTaskId);
            this.#authorize(caller, "task.read", { type: "task", id: sourceTaskId }, "entity");
        }
        for (const ref of references ?? []) {
            this.#authorize(caller, "context.read", { type: "context", id: toContextResourceId(ref.scopeId, ref.contextId) }, "entity");
        }
        if (sourceTaskId !== undefined)
            this.#requireTask(sourceTaskId);
        return references === undefined ? {} : { references };
    }
    #writeContext(write) {
        if (this.#writingContext)
            throw new Error("Context write already in progress.");
        this.#writingContext = true;
        try {
            return write();
        }
        finally {
            this.#writingContext = false;
            this.#drainContextEvents();
        }
    }
    /** Returns authorized context references recorded for a task with live staleness status. */
    getTaskContextReferences(subject, taskId) {
        assertContextTaskId(taskId);
        const caller = this.#authorize(subject, "task.read", { type: "task", id: taskId }, "entity");
        if (!this.#tasks.has(taskId)) {
            return Object.freeze([]);
        }
        return Object.freeze(this.#contextStore
            .getTaskReferences(taskId)
            .filter((ref) => this.#canReadContext(caller, ref.scopeId, ref.contextId)));
    }
    /** Subscribes to shared context lifecycle events for context items the caller can read. */
    subscribeContext(subject, listener) {
        if (typeof listener !== "function") {
            throw new TypeError("Event listener must be a function.");
        }
        const normalizedSubject = this.#authorize(subject, "event.subscribe", {
            type: "event",
            id: "context",
        }, "singleton");
        const subscription = Object.freeze({
            subject: normalizedSubject,
            listener,
        });
        this.#contextSubscriptions.add(subscription);
        let active = true;
        return () => {
            if (!active) {
                return;
            }
            active = false;
            this.#contextSubscriptions.delete(subscription);
        };
    }
    /** Subscribes to events for tasks the caller can read; returns an idempotent unsubscribe function. */
    subscribe(subject, listener) {
        if (typeof listener !== "function") {
            throw new TypeError("Event listener must be a function.");
        }
        const normalizedSubject = this.#authorize(subject, "event.subscribe", {
            type: "event",
            id: "task",
        }, "singleton");
        const subscription = Object.freeze({
            subject: normalizedSubject,
            listener,
        });
        this.#subscriptions.add(subscription);
        let active = true;
        return () => {
            if (!active) {
                return;
            }
            active = false;
            this.#subscriptions.delete(subscription);
        };
    }
    #authorize(subject, action, resource, resourceScope) {
        const normalizedSubject = normalizeSubject(subject);
        const decision = this.#permissions.authorize({
            subject: normalizedSubject,
            action,
            resource,
        });
        this.#auditLog.record(decision, normalizedSubject.kind, resourceScope);
        if (!decision.allowed) {
            throw new PermissionDeniedError(decision);
        }
        return normalizedSubject;
    }
    #isAllowed(subject, action, resource) {
        const decision = this.#permissions.authorize({
            subject,
            action,
            resource,
        });
        return decision.allowed;
    }
    #canReadTask(subject, taskId) {
        return this.#isAllowed(subject, "task.read", { type: "task", id: taskId });
    }
    #canReadResult(subject, taskId) {
        return this.#isAllowed(subject, "result.read", {
            type: "result",
            id: taskId,
        });
    }
    #canReadAgent(subject, agentId) {
        return this.#isAllowed(subject, "agent.read", {
            type: "agent",
            id: agentId,
        });
    }
    #canReadProvider(subject, providerId) {
        return this.#isAllowed(subject, "provider.read", {
            type: "provider",
            id: providerId,
        });
    }
    #canReadContext(subject, scopeId, contextId) {
        return this.#isAllowed(subject, "context.read", {
            type: "context",
            id: toContextResourceId(scopeId, contextId),
        });
    }
    #visibleReferences(caller, record) {
        return record.references?.filter((ref) => this.#canReadContext(caller, ref.scopeId, ref.contextId));
    }
    #projectContextLinks(caller, record) {
        const { provenance } = record;
        const { sourceTaskId, producerSubjectId, producerKind, producerAgentId } = provenance;
        const visible = this.#visibleReferences(caller, record);
        const taskVisible = sourceTaskId === undefined || this.#canReadTask(caller, sourceTaskId);
        if (taskVisible && visible?.length === record.references?.length)
            return record;
        // Free-form provenance can repeat private identifiers. Keep only structural attribution.
        const { references: _omitted, ...base } = record;
        return Object.freeze({
            ...base,
            provenance: Object.freeze({
                producerSubjectId,
                producerKind,
                ...(producerAgentId !== undefined ? { producerAgentId } : {}),
                ...(taskVisible && sourceTaskId !== undefined ? { sourceTaskId } : {}),
            }),
            ...(visible?.length ? { references: Object.freeze(visible) } : {}),
        });
    }
    #projectContextForCaller(caller, record) {
        if (this.#canReadContext(caller, record.scopeId, record.id)) {
            return this.#projectContextLinks(caller, record);
        }
        return Object.freeze({
            id: record.id,
            scopeId: record.scopeId,
            kind: record.kind,
            title: REDACTED_PLACEHOLDER,
            content: Object.freeze({ kind: "text", text: REDACTED_PLACEHOLDER }),
            version: record.version,
            versionId: record.versionId,
            createdAt: REDACTED_TIMESTAMP,
            ownerSubjectId: REDACTED_PLACEHOLDER,
            provenance: Object.freeze({
                producerSubjectId: REDACTED_PLACEHOLDER,
                producerKind: "system",
            }),
            status: record.status,
            isCurrent: record.isCurrent,
            latestVersion: record.latestVersion,
            latestVersionId: record.latestVersionId,
        });
    }
    #projectTaskForCaller(caller, task) {
        if (this.#canReadTask(caller, task.id)) {
            return task;
        }
        return Object.freeze({
            id: task.id,
            description: REDACTED_PLACEHOLDER,
            status: task.status,
            priority: "normal",
            createdAt: REDACTED_TIMESTAMP,
        });
    }
    #projectResultForCaller(caller, taskId, result) {
        if (this.#canReadResult(caller, taskId)) {
            return result;
        }
        return Object.freeze({
            taskId: result.taskId,
            agentId: REDACTED_PLACEHOLDER,
            status: result.status,
            output: result.status === "succeeded" ? REDACTED_PLACEHOLDER : null,
            error: result.status === "failed"
                ? Object.freeze({
                    code: REDACTED_RESULT_ERROR_CODE,
                    message: REDACTED_PLACEHOLDER,
                    retryable: false,
                })
                : null,
            startedAt: REDACTED_TIMESTAMP,
            finishedAt: REDACTED_TIMESTAMP,
        });
    }
    #handleExecutionTimeout(execution, timeoutMs) {
        this.#clearTimeoutTimer(execution);
        if (execution.logicallyFinished || execution.providerSettled) {
            return;
        }
        execution.logicallyFinished = true;
        execution.logicalTermination = "timeout";
        this.#abortSafely(execution.abortController);
        const timeoutResult = this.#createFailureResultSafe(execution.taskId, execution.agentId, execution.startedAt, "execution_timeout", `Task execution timed out after ${timeoutMs}ms.`, true);
        const finalized = this.#finalizeResultSafe(execution.taskId, timeoutResult, "timeout");
        execution.logicalResult = finalized;
        // Let a cooperative provider settle on the next turn before resolving `startTask`.
        if (execution.providerSettled) {
            this.#resolveLogicalOnce(execution, finalized);
            return;
        }
        execution.settleDelayTimer = setTimeout(() => {
            execution.settleDelayTimer = undefined;
            this.#resolveLogicalOnce(execution, finalized);
        }, 0);
    }
    #handleProviderSettled(execution, outcome) {
        this.#clearExecutionTimers(execution);
        execution.providerSettled = true;
        this.#telemetry.observe(execution.taskId, "settled");
        this.#orphanedExecutions.delete(execution);
        this.#releaseSlotIfActive(execution);
        if (execution.logicallyFinished) {
            if (execution.logicalTermination === "cancelled") {
                const cancelledResult = this.#ensureCancelledResult(execution.taskId, execution.agentId, execution.startedAt);
                this.#resolveLogicalOnce(execution, cancelledResult);
            }
            else if (execution.logicalResult !== undefined) {
                this.#resolveLogicalOnce(execution, execution.logicalResult);
            }
            return;
        }
        execution.logicallyFinished = true;
        try {
            const current = this.#tasks.get(execution.taskId);
            if (current === undefined || current.status !== "running") {
                const existing = this.#results.get(execution.taskId);
                if (existing !== undefined) {
                    this.#resolveLogicalOnce(execution, existing);
                    return;
                }
                const fallback = this.#finalizeInternalError(execution.taskId, execution.agentId, execution.startedAt);
                this.#resolveLogicalOnce(execution, fallback);
                return;
            }
            const normalized = outcome.thrown
                ? {
                    result: this.#createFailureResultSafe(execution.taskId, execution.agentId, execution.startedAt, "provider_error", "Provider execution failed.", false),
                    reason: "provider_error",
                }
                : this.#normalizeProviderResult(outcome.value, execution.taskId, execution.agentId, execution.providerId, execution.startedAt);
            const finalized = this.#finalizeResultSafe(execution.taskId, normalized.result, normalized.reason);
            execution.logicalResult = finalized;
            this.#resolveLogicalOnce(execution, finalized);
        }
        catch {
            const fallback = this.#finalizeInternalError(execution.taskId, execution.agentId, execution.startedAt);
            execution.logicalResult = fallback;
            this.#resolveLogicalOnce(execution, fallback);
        }
    }
    #resolveLogicalOnce(execution, result) {
        const resolve = execution.resolveLogical;
        if (resolve === undefined) {
            return;
        }
        execution.resolveLogical = undefined;
        resolve(result);
    }
    #releaseSlotIfActive(execution) {
        if (this.#activeExecution === execution) {
            this.#activeExecution = undefined;
        }
    }
    #clearTimeoutTimer(execution) {
        if (execution.timeoutTimer !== undefined) {
            clearTimeout(execution.timeoutTimer);
            execution.timeoutTimer = undefined;
        }
    }
    #clearExecutionTimers(execution) {
        this.#clearTimeoutTimer(execution);
        if (execution.settleDelayTimer !== undefined) {
            clearTimeout(execution.settleDelayTimer);
            execution.settleDelayTimer = undefined;
        }
    }
    #abortSafely(abortController) {
        if (abortController.signal.aborted) {
            return;
        }
        try {
            abortController.abort();
        }
        catch {
            // Isolate faulty abort listeners so cancellation and timeouts still complete.
        }
    }
    #safeReadClock(minTimestamp) {
        try {
            return readClock(this.#clock, "TaskEngine clock", minTimestamp);
        }
        catch {
            return minTimestamp;
        }
    }
    #safeGenerateEventId() {
        try {
            return generateIdentifier(this.#idGenerator, "Event id");
        }
        catch {
            this.#fallbackEventSequence += 1;
            return `evt-fallback-${this.#fallbackEventSequence}`;
        }
    }
    #minTaskTimestamp(taskId, floor) {
        const task = this.#tasks.get(taskId);
        return maxTimestamp(task?.createdAt, this.#tasks.getLastTimestamp(taskId), this.#lastEventTimestamps.get(taskId), floor);
    }
    #applyTransition(taskId, toStatus, update) {
        return this.#tasks.transition(taskId, toStatus, update);
    }
    #applyTransitionSafe(taskId, toStatus, update, floor) {
        const minTimestamp = this.#minTaskTimestamp(taskId, floor);
        const timestamp = this.#safeReadClock(minTimestamp);
        return this.#tasks.transition(taskId, toStatus, update, timestamp);
    }
    #requireTask(taskId) {
        const task = this.#tasks.get(taskId);
        if (task === undefined) {
            throw new TaskNotFoundError(taskId);
        }
        return task;
    }
    async #invokeProvider(provider, task, agent, signal) {
        try {
            const value = await provider.execute(task, agent, { signal });
            return { thrown: false, value };
        }
        catch {
            return { thrown: true };
        }
    }
    #finalizeResultSafe(taskId, result, reason) {
        const existing = this.#results.get(taskId);
        const current = this.#tasks.get(taskId);
        if (existing !== undefined || current === undefined || current.status !== "running") {
            return existing ?? result;
        }
        const updated = this.#applyTransitionSafe(taskId, result.status, undefined, result.startedAt);
        this.#results.set(taskId, result);
        this.#telemetry.observe(taskId, "terminal", this.#tasks.getLastTimestamp(taskId), "system", reason);
        const payload = {
            status: result.status,
            previousStatus: "running",
            reason,
            ...(result.status === "failed" && result.error !== null
                ? { errorCode: result.error.code }
                : {}),
        };
        this.#emitTaskEventSafe(terminalEventType(result.status), updated, payload);
        return result;
    }
    #finalizeInternalError(taskId, agentId, startedAt) {
        const existing = this.#results.get(taskId);
        if (existing !== undefined) {
            return existing;
        }
        const failure = this.#createFailureResultSafe(taskId, agentId, startedAt, "internal_error", "Internal runtime error during task execution.", false);
        return this.#finalizeResultSafe(taskId, failure, "internal_error");
    }
    #ensureCancelledResult(taskId, agentId, startedAt) {
        const existing = this.#results.get(taskId);
        if (existing !== undefined) {
            return existing;
        }
        const finishedAt = this.#safeReadClock(this.#minTaskTimestamp(taskId, startedAt));
        const result = Object.freeze({
            taskId,
            agentId,
            status: "cancelled",
            output: null,
            error: null,
            startedAt,
            finishedAt,
        });
        this.#results.set(taskId, result);
        return result;
    }
    #createFailureResultSafe(taskId, agentId, startedAt, code, message, retryable) {
        const finishedAt = this.#safeReadClock(this.#minTaskTimestamp(taskId, startedAt));
        const error = createSanitizedTaskError(code, message, retryable, this.#maxErrorMessageLength);
        return Object.freeze({
            taskId,
            agentId,
            status: "failed",
            output: null,
            error,
            startedAt,
            finishedAt,
        });
    }
    #normalizeProviderResult(raw, taskId, agentId, providerId, startedAt) {
        const invalid = () => ({
            result: this.#createFailureResultSafe(taskId, agentId, startedAt, "invalid_result", "Provider returned an invalid TaskResult.", false),
            reason: "invalid_result",
        });
        try {
            assertSafePlainObject(raw, "Provider result");
            const rawTaskId = readOwnDataProperty(raw, "taskId");
            const rawAgentId = readOwnDataProperty(raw, "agentId");
            const rawProviderId = readOwnDataProperty(raw, "providerId");
            if ((rawProviderId.present && (!rawProviderId.valid || rawProviderId.value !== providerId)) ||
                !rawTaskId.present ||
                !rawTaskId.valid ||
                rawTaskId.value !== taskId ||
                !rawAgentId.present ||
                !rawAgentId.valid ||
                rawAgentId.value !== agentId) {
                return invalid();
            }
            const rawStatus = readOwnDataProperty(raw, "status");
            if (!rawStatus.present || !rawStatus.valid) {
                return invalid();
            }
            const status = rawStatus.value;
            if (status !== "succeeded" &&
                status !== "failed" &&
                status !== "cancelled") {
                return invalid();
            }
            const rawStartedAt = readOwnDataProperty(raw, "startedAt");
            const rawFinishedAt = readOwnDataProperty(raw, "finishedAt");
            if (!rawStartedAt.present ||
                !rawStartedAt.valid ||
                !rawFinishedAt.present ||
                !rawFinishedAt.valid) {
                return invalid();
            }
            const resultStartedAt = rawStartedAt.value;
            const finishedAt = rawFinishedAt.value;
            if (!isIsoUtcTimestamp(resultStartedAt) ||
                !isIsoUtcTimestamp(finishedAt) ||
                Date.parse(finishedAt) < Date.parse(resultStartedAt)) {
                return invalid();
            }
            let usage;
            const rawUsageProp = readOwnDataProperty(raw, "usage");
            if (rawUsageProp.present) {
                if (!rawUsageProp.valid) {
                    return invalid();
                }
                if (rawUsageProp.value !== undefined) {
                    usage = normalizeTokenUsage(rawUsageProp.value, "Provider result usage");
                }
            }
            const rawOutputProp = readOwnDataProperty(raw, "output");
            const rawErrorProp = readOwnDataProperty(raw, "error");
            if (!rawOutputProp.present ||
                !rawOutputProp.valid ||
                !rawErrorProp.present ||
                !rawErrorProp.valid) {
                return invalid();
            }
            const output = rawOutputProp.value;
            const rawError = rawErrorProp.value;
            const common = {
                taskId,
                agentId,
                startedAt: resultStartedAt,
                finishedAt,
                ...(usage !== undefined ? { usage } : {}),
            };
            if (status === "succeeded") {
                if (typeof output !== "string" || rawError !== null) {
                    return invalid();
                }
                return {
                    result: Object.freeze({
                        ...common,
                        status,
                        output: sanitizeOutput(output, this.#maxOutputLength),
                        error: null,
                    }),
                    reason: "completed",
                };
            }
            if (status === "failed") {
                if (output !== null) {
                    return invalid();
                }
                assertSafePlainObject(rawError, "Provider result error");
                const codeProp = readOwnDataProperty(rawError, "code");
                const messageProp = readOwnDataProperty(rawError, "message");
                const retryableProp = readOwnDataProperty(rawError, "retryable");
                if (!codeProp.present ||
                    !codeProp.valid ||
                    !messageProp.present ||
                    !messageProp.valid ||
                    !retryableProp.present ||
                    !retryableProp.valid) {
                    return invalid();
                }
                const code = codeProp.value;
                const message = messageProp.value;
                const retryable = retryableProp.value;
                if (typeof code !== "string" ||
                    code.trim().length === 0 ||
                    typeof message !== "string" ||
                    typeof retryable !== "boolean") {
                    return invalid();
                }
                const error = createSanitizedTaskError(code, message, retryable, this.#maxErrorMessageLength);
                return {
                    result: Object.freeze({
                        ...common,
                        status,
                        output: null,
                        error,
                    }),
                    reason: "provider_failure",
                };
            }
            if (output !== null || rawError !== null) {
                return invalid();
            }
            return {
                result: Object.freeze({
                    ...common,
                    status,
                    output: null,
                    error: null,
                }),
                reason: "cancelled",
            };
        }
        catch {
            return invalid();
        }
    }
    #commitContextRecord(type, change, actor) {
        const { record, commit } = change;
        const response = this.#projectContextForCaller(actor, record);
        const resourceKey = toContextResourceId(record.scopeId, record.id);
        const minTimestamp = maxTimestamp(this.#lastContextEventTimestamps.get(resourceKey), record.createdAt, record.invalidatedAt);
        const timestamp = readClock(this.#clock, "TaskEngine clock", minTimestamp);
        const id = generateIdentifier(this.#idGenerator, "Event id");
        const payload = {
            scopeId: record.scopeId,
            contextId: record.id,
            kind: record.kind,
            version: record.version,
            versionId: record.versionId,
            ...(record.version > 1 ? { previousVersion: record.version - 1 } : {}),
            ...(record.previousVersionId !== undefined
                ? { previousVersionId: record.previousVersionId }
                : {}),
            status: record.status,
            actorSubjectId: actor.id,
            actorKind: actor.kind,
            ...(record.provenance.sourceTaskId !== undefined &&
                type !== "context.invalidated"
                ? { sourceTaskId: record.provenance.sourceTaskId }
                : {}),
            ...(record.references !== undefined && type !== "context.invalidated"
                ? { referenceCount: record.references.length }
                : {}),
        };
        const event = Object.freeze({
            id,
            type,
            timestamp,
            ...(payload.sourceTaskId !== undefined
                ? { taskId: payload.sourceTaskId }
                : {}),
            ...(actor.agentId !== undefined ? { agentId: actor.agentId } : {}),
            payload: cloneImmutable(payload),
        });
        this.#commitContextEvent(resourceKey, event, commit);
        return response;
    }
    #commitContextReference(reference, kind, actor, commit) {
        const resourceKey = toContextResourceId(reference.scopeId, reference.contextId);
        const minTimestamp = maxTimestamp(this.#lastContextEventTimestamps.get(resourceKey), reference.referencedAt);
        const timestamp = readClock(this.#clock, "TaskEngine clock", minTimestamp);
        const id = generateIdentifier(this.#idGenerator, "Event id");
        const payload = {
            scopeId: reference.scopeId,
            contextId: reference.contextId,
            kind,
            version: reference.version,
            versionId: reference.versionId,
            status: reference.status,
            actorSubjectId: actor.id,
            actorKind: actor.kind,
            referencedByTaskId: reference.taskId,
        };
        const event = Object.freeze({
            id,
            type: "context.referenced",
            timestamp,
            taskId: reference.taskId,
            ...(actor.agentId !== undefined ? { agentId: actor.agentId } : {}),
            payload: cloneImmutable(payload),
        });
        this.#commitContextEvent(resourceKey, event, commit);
    }
    #commitContextEvent(resourceKey, event, commit) {
        // All fallible collaborators have finished. Publish state and queue together.
        commit();
        this.#lastContextEventTimestamps.set(resourceKey, event.timestamp);
        this.#pendingContextEvents.push(event);
    }
    #drainContextEvents() {
        if (this.#emittingContext) {
            return;
        }
        this.#emittingContext = true;
        try {
            while (this.#pendingContextEvents.length > 0) {
                const next = this.#pendingContextEvents.shift();
                if (next !== undefined) {
                    this.#dispatchContextEvent(next);
                }
            }
        }
        finally {
            this.#emittingContext = false;
        }
    }
    #dispatchContextEvent(event) {
        const { sourceTaskId, referenceCount, ...fields } = event.payload;
        const { scopeId, contextId, referencedByTaskId } = fields;
        for (const { subject, listener } of [...this.#contextSubscriptions]) {
            try {
                if (!this.#canReadContext(subject, scopeId, contextId))
                    continue;
                if (referencedByTaskId !== undefined && !this.#canReadTask(subject, referencedByTaskId)) {
                    continue;
                }
                let delivered = event;
                if (sourceTaskId !== undefined || referenceCount !== undefined) {
                    const task = sourceTaskId !== undefined && this.#canReadTask(subject, sourceTaskId)
                        ? sourceTaskId : undefined;
                    // A previous observer may already have published a newer version.
                    const record = referenceCount === undefined ? undefined :
                        this.#contextStore.getVersion(scopeId, contextId, fields.version);
                    const count = record && this.#visibleReferences(subject, record)?.length;
                    delivered = Object.freeze({
                        id: event.id,
                        type: event.type,
                        timestamp: event.timestamp,
                        ...(event.agentId !== undefined ? { agentId: event.agentId } : {}),
                        ...(task !== undefined ? { taskId: task } : {}),
                        payload: Object.freeze({
                            ...fields,
                            ...(task !== undefined ? { sourceTaskId: task } : {}),
                            ...(count ? { referenceCount: count } : {}),
                        }),
                    });
                }
                const outcome = listener(delivered);
                if (isPromiseLike(outcome)) {
                    void Promise.resolve(outcome).catch(() => {
                        // Isolate async listener rejections.
                    });
                }
            }
            catch {
                // A failed authorization check or listener affects only this delivery.
            }
        }
    }
    #emitTaskEvent(type, task, payload) {
        const minTimestamp = this.#lastEventTimestamps.get(task.id) ?? task.createdAt;
        const timestamp = readClock(this.#clock, "TaskEngine clock", minTimestamp);
        const id = generateIdentifier(this.#idGenerator, "Event id");
        this.#enqueueTaskEvent(type, task, payload, id, timestamp);
    }
    #emitTaskEventSafe(type, task, payload) {
        const minTimestamp = this.#minTaskTimestamp(task.id);
        const timestamp = this.#safeReadClock(minTimestamp);
        const id = this.#safeGenerateEventId();
        this.#enqueueTaskEvent(type, task, payload, id, timestamp);
    }
    #enqueueTaskEvent(type, task, payload, id, timestamp) {
        this.#lastEventTimestamps.set(task.id, timestamp);
        const event = Object.freeze({
            id,
            type,
            timestamp,
            taskId: task.id,
            ...(task.assignedAgentId !== undefined
                ? { agentId: task.assignedAgentId }
                : {}),
            payload: cloneImmutable(payload),
        });
        this.#pendingEvents.push(event);
        if (this.#emitting) {
            return;
        }
        this.#emitting = true;
        try {
            while (this.#pendingEvents.length > 0) {
                const next = this.#pendingEvents.shift();
                if (next !== undefined) {
                    this.#dispatchEvent(next);
                }
            }
        }
        finally {
            this.#emitting = false;
        }
    }
    #dispatchEvent(event) {
        for (const subscription of [...this.#subscriptions]) {
            if (event.taskId === undefined ||
                !this.#canReadTask(subscription.subject, event.taskId)) {
                continue;
            }
            const deliveredEvent = event.payload.errorCode !== undefined &&
                !this.#canReadResult(subscription.subject, event.taskId)
                ? Object.freeze({
                    ...event,
                    payload: Object.freeze({
                        status: event.payload.status,
                        ...(event.payload.previousStatus !== undefined
                            ? { previousStatus: event.payload.previousStatus }
                            : {}),
                        ...(event.payload.reason !== undefined
                            ? { reason: event.payload.reason }
                            : {}),
                    }),
                })
                : event;
            try {
                const outcome = subscription.listener(deliveredEvent);
                if (isPromiseLike(outcome)) {
                    void Promise.resolve(outcome).catch(() => {
                        // Isolate async listener rejections.
                    });
                }
            }
            catch {
                // Isolate sync listener errors.
            }
        }
    }
}
__exp.DEFAULT_EXECUTION_TIMEOUT_MS = DEFAULT_EXECUTION_TIMEOUT_MS;
__exp.MAX_EXECUTION_TIMEOUT_MS = MAX_EXECUTION_TIMEOUT_MS;
__exp.assertValidExecutionTimeoutMs = assertValidExecutionTimeoutMs;
__exp.TaskEngine = TaskEngine;

  };
  __factories["core/index.js"] = function (__req, __exp) {
{ const __re = __req("./errors.js"); __exp.AgentDisabledError = __re.AgentDisabledError; __exp.AgentNotAssignedError = __re.AgentNotAssignedError; __exp.ContextInvalidatedError = __re.ContextInvalidatedError; __exp.ContextLimitError = __re.ContextLimitError; __exp.ContextNotFoundError = __re.ContextNotFoundError; __exp.ContextScopeMismatchError = __re.ContextScopeMismatchError; __exp.ContextVersionConflictError = __re.ContextVersionConflictError; __exp.ContextVersionNotFoundError = __re.ContextVersionNotFoundError; __exp.DuplicateEntityError = __re.DuplicateEntityError; __exp.EngineBusyError = __re.EngineBusyError; __exp.InvalidExecutionRecoveryError = __re.InvalidExecutionRecoveryError; __exp.InvalidTaskTransitionError = __re.InvalidTaskTransitionError; __exp.PermissionDeniedError = __re.PermissionDeniedError; __exp.TaskNotFoundError = __re.TaskNotFoundError; __exp.UnknownAgentError = __re.UnknownAgentError; __exp.UnknownProviderError = __re.UnknownProviderError; }
{ const __re = __req("./permission-audit-log.js"); __exp.DEFAULT_MAX_AUDIT_ENTRIES = __re.DEFAULT_MAX_AUDIT_ENTRIES; __exp.MAX_AUDIT_ENTRIES_LIMIT = __re.MAX_AUDIT_ENTRIES_LIMIT; }
{ const __re = __req("./permission-engine.js"); __exp.PermissionEngine = __re.PermissionEngine; }
{ const __re = __req("./runtime.js"); __exp.defaultIdGenerator = __re.defaultIdGenerator; __exp.isIsoUtcTimestamp = __re.isIsoUtcTimestamp; __exp.systemClock = __re.systemClock; }
{ const __re = __req("./sanitization.js"); __exp.DEFAULT_MAX_ERROR_MESSAGE_LENGTH = __re.DEFAULT_MAX_ERROR_MESSAGE_LENGTH; __exp.DEFAULT_MAX_OUTPUT_LENGTH = __re.DEFAULT_MAX_OUTPUT_LENGTH; __exp.MAX_ERROR_MESSAGE_LENGTH_LIMIT = __re.MAX_ERROR_MESSAGE_LENGTH_LIMIT; __exp.MAX_OUTPUT_LENGTH_LIMIT = __re.MAX_OUTPUT_LENGTH_LIMIT; __exp.REDACTED_PLACEHOLDER = __re.REDACTED_PLACEHOLDER; __exp.TRUNCATED_SUFFIX = __re.TRUNCATED_SUFFIX; __exp.containsKnownSecret = __re.containsKnownSecret; __exp.createSanitizedTaskError = __re.createSanitizedTaskError; __exp.limitTextLength = __re.limitTextLength; __exp.redactSecrets = __re.redactSecrets; __exp.sanitizeErrorCode = __re.sanitizeErrorCode; __exp.sanitizeErrorMessage = __re.sanitizeErrorMessage; __exp.sanitizeOutput = __re.sanitizeOutput; }
{ const __re = __req("./shared-context-store.js"); __exp.CONTEXT_KINDS = __re.CONTEXT_KINDS; __exp.DEFAULT_MAX_CONTEXT_CONTENT_BYTES = __re.DEFAULT_MAX_CONTEXT_CONTENT_BYTES; __exp.DEFAULT_MAX_CONTEXT_ENTRIES = __re.DEFAULT_MAX_CONTEXT_ENTRIES; __exp.DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY = __re.DEFAULT_MAX_CONTEXT_VERSIONS_PER_ENTRY; __exp.MAX_CONTEXT_CONTENT_BYTES_LIMIT = __re.MAX_CONTEXT_CONTENT_BYTES_LIMIT; __exp.MAX_CONTEXT_ENTRIES_LIMIT = __re.MAX_CONTEXT_ENTRIES_LIMIT; __exp.MAX_CONTEXT_METADATA_BYTES = __re.MAX_CONTEXT_METADATA_BYTES; __exp.MAX_CONTEXT_REFERENCES = __re.MAX_CONTEXT_REFERENCES; __exp.MAX_CONTEXT_TAGS = __re.MAX_CONTEXT_TAGS; __exp.MAX_CONTEXT_TITLE_LENGTH = __re.MAX_CONTEXT_TITLE_LENGTH; __exp.MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT = __re.MAX_CONTEXT_VERSIONS_PER_ENTRY_LIMIT; __exp.MAX_TASK_CONTEXT_REFERENCES = __re.MAX_TASK_CONTEXT_REFERENCES; __exp.isContextKind = __re.isContextKind; }
{ const __re = __req("./task-engine.js"); __exp.DEFAULT_EXECUTION_TIMEOUT_MS = __re.DEFAULT_EXECUTION_TIMEOUT_MS; __exp.MAX_EXECUTION_TIMEOUT_MS = __re.MAX_EXECUTION_TIMEOUT_MS; __exp.TaskEngine = __re.TaskEngine; }
{ const __re = __req("./task-state-machine.js"); __exp.TASK_STATUSES = __re.TASK_STATUSES; __exp.TERMINAL_TASK_STATUSES = __re.TERMINAL_TASK_STATUSES; __exp.assertTaskTransition = __re.assertTaskTransition; __exp.canTransitionTaskStatus = __re.canTransitionTaskStatus; __exp.getAllowedTaskTransitions = __re.getAllowedTaskTransitions; __exp.isTaskStatus = __re.isTaskStatus; __exp.isTerminalTaskStatus = __re.isTerminalTaskStatus; __exp.transitionTask = __re.transitionTask; }


  };
  __factories["browser/browser-provider.js"] = function (__req, __exp) {
const { assertClock, assertNonEmptyString, assertValidIdentifier, readClock, simulatedProviders, systemClock } = __req("../core/runtime.js");
function classifyPromptDomain(description) {
    const lower = description.toLowerCase();
    if (/(api|endpoint|schema|contract|backend|server|auth)/.test(lower)) {
        return "API & service specification";
    }
    if (/(ui|form|layout|css|panel|component|frontend|accessibility)/.test(lower)) {
        return "UI & interaction plan";
    }
    if (/(test|qa|bug|review|audit|verify|security|permission)/.test(lower)) {
        return "Verification & risk review";
    }
    if (/(refactor|clean|optimize|cache|reuse|context)/.test(lower)) {
        return "Architecture & reuse analysis";
    }
    return "Task execution breakdown";
}
function readMetadataString(metadata, key) {
    if (!metadata)
        return undefined;
    const val = metadata[key];
    return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}
function buildDeterministicOutput(task, agent) {
    const specialty = readMetadataString(agent.metadata, "specialty") ?? agent.role;
    const contextNote = readMetadataString(task.metadata, "contextSummary");
    const domain = classifyPromptDomain(task.description);
    const words = task.description.trim().split(/\s+/).filter(Boolean).length;
    const lines = [
        `[Simulated · Deterministic browser provider — not real LLM inference]`,
        `Agent: ${agent.name} (${specialty})`,
        `Focus: ${domain} · Priority: ${task.priority}`,
        `Input summary: "${task.description.trim()}" (${words} word${words === 1 ? "" : "s"})`,
    ];
    if (contextNote) {
        lines.push(`Referenced shared context: ${contextNote}`);
    }
    lines.push(`Deterministic result: Produced a structured ${domain.toLowerCase()} artifact for "${task.description.trim().slice(0, 80)}".`);
    return lines.join("\n");
}
function waitWithAbort(delayMs, signal) {
    if (signal?.aborted) {
        return Promise.resolve(true);
    }
    if (delayMs <= 0) {
        return Promise.resolve(false);
    }
    return new Promise((resolve) => {
        const onAbort = () => {
            clearTimeout(timer);
            resolve(true);
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve(false);
        }, delayMs);
        signal?.addEventListener("abort", onAbort, { once: true });
    });
}
/**
 * Deterministic browser-compatible simulated provider.
 * Registered in `simulatedProviders` so TaskEngine telemetry marks executions as simulated
 * and keeps unknown token usage, cost, and quota values honestly unknown.
 */
class BrowserSimulatedProvider {
    id;
    name;
    #delayMs;
    #clock;
    #invocations = [];
    constructor(options = {}) {
        const id = options.id ?? "browser-sim";
        const name = options.name ?? "Deterministic Browser Provider (Simulated)";
        assertValidIdentifier(id, "BrowserSimulatedProvider id");
        assertNonEmptyString(name, "BrowserSimulatedProvider name");
        const delayMs = options.delayMs ?? 380;
        if (typeof delayMs !== "number" || !Number.isFinite(delayMs) || delayMs < 0) {
            throw new TypeError("BrowserSimulatedProvider delayMs must be a non-negative finite number.");
        }
        const clock = options.clock ?? systemClock;
        assertClock(clock, "BrowserSimulatedProvider clock");
        this.id = id;
        this.name = name;
        this.#delayMs = delayMs;
        this.#clock = clock;
        simulatedProviders.add(this);
    }
    getInvocations() {
        return Object.freeze([...this.#invocations]);
    }
    async execute(task, agent, options) {
        const startedAt = readClock(this.#clock, "BrowserSimulatedProvider clock");
        const sequence = this.#invocations.length + 1;
        const aborted = await waitWithAbort(this.#delayMs, options?.signal);
        const finishedAt = readClock(this.#clock, "BrowserSimulatedProvider clock");
        if (aborted || options?.signal?.aborted) {
            this.#invocations.push(Object.freeze({
                sequence,
                taskId: task.id,
                agentId: agent.id,
                startedAt,
                finishedAt,
                outcome: "cancelled",
            }));
            return Object.freeze({
                taskId: task.id,
                agentId: agent.id,
                status: "cancelled",
                output: null,
                error: null,
                startedAt,
                finishedAt,
            });
        }
        const forceFail = task.description.includes("[simulate:fail]") ||
            task.metadata?.["simulateOutcome"] === "fail";
        if (forceFail) {
            this.#invocations.push(Object.freeze({
                sequence,
                taskId: task.id,
                agentId: agent.id,
                startedAt,
                finishedAt,
                outcome: "failed",
            }));
            return Object.freeze({
                taskId: task.id,
                agentId: agent.id,
                status: "failed",
                output: null,
                error: Object.freeze({
                    code: "simulated_task_failure",
                    message: `Simulated failure triggered for "${task.description.trim().slice(0, 80)}".`,
                    retryable: true,
                }),
                startedAt,
                finishedAt,
            });
        }
        this.#invocations.push(Object.freeze({
            sequence,
            taskId: task.id,
            agentId: agent.id,
            startedAt,
            finishedAt,
            outcome: "succeeded",
        }));
        return Object.freeze({
            taskId: task.id,
            agentId: agent.id,
            status: "succeeded",
            output: buildDeterministicOutput(task, agent),
            error: null,
            startedAt,
            finishedAt,
        });
    }
}
__exp.BrowserSimulatedProvider = BrowserSimulatedProvider;

  };
  __factories["browser/browser-workspace.js"] = function (__req, __exp) {
const { MAX_TASK_CONTEXT_REFERENCES, PermissionDeniedError, PermissionEngine, TaskEngine } = __req("../core/index.js");
const { MAX_EFFICIENCY_RECORDS, WORK_EFFECTS } = __req("../core/efficiency.js");
const { systemClock } = __req("../core/runtime.js");
const { containsKnownSecret } = __req("../core/sanitization.js");
const { BrowserSimulatedProvider } = __req("./browser-provider.js");
const DEFAULT_SCOPE = "workspace";
const PROVIDER_ID = "browser-sim";
const MAX_EVENTS = 160;
const OPERATOR_SUBJECT = Object.freeze({
    id: "operator:workspace",
    kind: "operator",
});
const EXAMPLE_AGENTS = Object.freeze([
    Object.freeze({
        id: "orchestrator",
        name: "Orchestrator",
        role: "Main agent · routing & policy",
        coreRole: "orchestrator",
        model: "Browser Core / Simulated",
        task: "Coordinate tasks and enforce policy",
        desc: "Assigns tasks through TaskEngine and maintains mandatory bidirectional control channels with active workers.",
        x: 390,
        y: 32,
        w: 220,
        h: 88,
        icon: "hub",
        removable: false,
        contextWriteAllowed: true,
        capabilities: Object.freeze({
            communication: "Required bidirectional channels with all workers",
            taskAuthority: "Creates, queues, and coordinates tasks via TaskEngine",
            fileRead: "No local filesystem access in browser edition",
            fileWrite: "No local filesystem access in browser edition",
            toolExecution: "Disabled in public browser edition",
            policyModification: "Browser session communication policy via PermissionEngine",
        }),
    }),
    Object.freeze({
        id: "design",
        name: "Designer",
        role: "UI specification",
        coreRole: "worker",
        model: "Browser Core / Simulated",
        task: "Define layout and components",
        desc: "Publishes UI specifications to shared context and delivers specs along permitted routes.",
        x: 72,
        y: 230,
        w: 208,
        h: 88,
        icon: "design",
        removable: true,
        contextWriteAllowed: true,
        capabilities: Object.freeze({
            communication: "Governed by directed PermissionEngine routes",
            taskAuthority: "Worker execution only",
            fileRead: "Shared context scope (workspace)",
            fileWrite: "Shared context create/update (own entries)",
            toolExecution: "Denied by default",
            policyModification: "Denied",
        }),
    }),
    Object.freeze({
        id: "frontend",
        name: "Frontend",
        role: "Interface implementation",
        coreRole: "worker",
        model: "Browser Core / Simulated",
        task: "Implement UI from shared specs",
        desc: "Consumes shared UI and API specs. Direct messages to Designer or Backend are denied unless allowed by policy.",
        x: 396,
        y: 230,
        w: 208,
        h: 88,
        icon: "code",
        removable: true,
        contextWriteAllowed: true,
        capabilities: Object.freeze({
            communication: "Governed by directed PermissionEngine routes",
            taskAuthority: "Worker execution only",
            fileRead: "Shared context scope (workspace)",
            fileWrite: "Shared context create/update (own entries)",
            toolExecution: "Denied by default",
            policyModification: "Denied",
        }),
    }),
    Object.freeze({
        id: "backend",
        name: "Backend",
        role: "API implementation",
        coreRole: "worker",
        model: "Browser Core / Simulated",
        task: "Define API contracts",
        desc: "Publishes API contract context and executes deterministic backend tasks.",
        x: 720,
        y: 230,
        w: 208,
        h: 88,
        icon: "database",
        removable: true,
        contextWriteAllowed: true,
        capabilities: Object.freeze({
            communication: "Governed by directed PermissionEngine routes",
            taskAuthority: "Worker execution only",
            fileRead: "Shared context scope (workspace)",
            fileWrite: "Shared context create/update (own entries)",
            toolExecution: "Denied by default",
            policyModification: "Denied",
        }),
    }),
    Object.freeze({
        id: "review",
        name: "Bug reviewer",
        role: "QA · read-only context",
        coreRole: "worker",
        model: "Browser Core / Simulated",
        task: "Inspect outputs and report findings",
        desc: "Read-only shared context policy: allowed to read and reference context, explicitly denied context writes.",
        x: 396,
        y: 430,
        w: 208,
        h: 88,
        icon: "check",
        removable: true,
        contextWriteAllowed: false,
        capabilities: Object.freeze({
            communication: "Findings routes checked per target via PermissionEngine",
            taskAuthority: "Worker execution only",
            fileRead: "Read-only shared context access",
            fileWrite: "Explicitly denied by PermissionEngine",
            toolExecution: "Denied by default",
            policyModification: "Denied",
        }),
    }),
]);
const EXAMPLE_DIRECTED_ROUTES = Object.freeze([
    "orchestrator->design",
    "design->orchestrator",
    "orchestrator->frontend",
    "frontend->orchestrator",
    "orchestrator->backend",
    "backend->orchestrator",
    "orchestrator->review",
    "review->orchestrator",
    "design->frontend",
    "backend->frontend",
    "review->design",
    "design->review",
    "review->frontend",
    "frontend->review",
    "review->backend",
    "backend->review",
]);
const DYNAMIC_SLOTS = Object.freeze([
    { x: 72, y: 230 },
    { x: 396, y: 230 },
    { x: 720, y: 230 },
    { x: 72, y: 430 },
    { x: 396, y: 430 },
    { x: 720, y: 430 },
    { x: 72, y: 48 },
    { x: 720, y: 48 },
]);
function routeKey(from, to) {
    return `${from}->${to}`;
}
function agentSubject(agentId) {
    return Object.freeze({
        id: `agent:${agentId}`,
        kind: "agent",
        agentId,
    });
}
function agentIdRoot(name, readOnly) {
    const maxBase = readOnly ? 18 : 24;
    const baseSlug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, maxBase)
        .replace(/-+$/, "");
    // Keep writable worker IDs outside reserved and prototype-sensitive namespaces.
    const reserved = ["operator", "constructor", "prototype", "review"].includes(baseSlug) || /-readonly(?:-|$)/.test(baseSlug);
    const rootBase = !baseSlug || (!readOnly && reserved) ? "worker" : baseSlug;
    return readOnly ? `${rootBase}-readonly` : rootBase;
}
function slugifyAgentId(name, existingIds, readOnly) {
    const root = agentIdRoot(name, readOnly);
    if (!existingIds.has(root) && root !== "orchestrator") {
        return root;
    }
    let suffix = 2;
    while (existingIds.has(`${root}-${suffix}`)) {
        suffix += 1;
    }
    return `${root}-${suffix}`;
}
function buildCorePolicies() {
    return Object.freeze([
        {
            id: "allow-workspace-operator",
            effect: "allow",
            subjects: ["operator:workspace"],
            actions: [
                "provider.register",
                "provider.read",
                "provider.list",
                "agent.register",
                "agent.read",
                "agent.list",
                "task.*",
                "result.read",
                "context.*",
                "event.subscribe",
                "audit.read",
                "system.read",
                "system.recover",
                "telemetry.*",
                "efficiency.*",
            ],
            resources: ["*"],
            description: "Trusted browser workspace operator permissions.",
        },
        {
            id: "allow-agents-context-read",
            effect: "allow",
            subjects: ["agent:*"],
            actions: ["context.read", "context.list", "context.reference", "task.read"],
            resources: ["context:workspace:*", "task:*"],
            description: "Workspace agents may read and reference workspace context.",
        },
        {
            id: "allow-agents-context-write",
            effect: "allow",
            subjects: ["agent:*"],
            actions: ["context.create", "context.update"],
            resources: ["context:workspace:*"],
            description: "Standard workspace agents may publish and update their own context.",
        },
        {
            id: "deny-reviewer-context-write",
            effect: "deny",
            subjects: ["agent:review", "agent:*-readonly", "agent:*-readonly-*"],
            actions: [
                "context.create",
                "context.update",
                "context.update-any",
                "context.invalidate",
                "context.invalidate-any",
            ],
            resources: ["context:*"],
            description: "Read-only agents cannot publish, modify, or invalidate shared context.",
        },
    ]);
}
function buildCommPermissionEngine(routes, clock) {
    const policies = [];
    let idx = 0;
    for (const key of routes) {
        const parts = key.split("->");
        if (parts.length !== 2)
            continue;
        const from = parts[0];
        const to = parts[1];
        idx += 1;
        policies.push({
            id: `route-${idx}-${from}-to-${to}`,
            effect: "allow",
            subjects: [`agent:${from}`],
            actions: ["agent.message"],
            resources: [`agent:${to}`],
            description: `Allow directed message from ${from} to ${to}.`,
        });
    }
    return new PermissionEngine({ policies, clock });
}
function mapTaskStatusToAgentStatus(status) {
    switch (status) {
        case "running":
            return "Working";
        case "queued":
        case "pending":
            return "Waiting";
        case "succeeded":
            return "Completed";
        case "failed":
            return "Failed";
        case "cancelled":
            return "Blocked";
        default:
            return "Ready";
    }
}
/**
 * Browser-native UAO workspace backed by the authentic TaskEngine, PermissionEngine,
 * SharedContextStore, TelemetryLog, EfficiencyEngine, and PermissionAuditLog.
 */
class BrowserWorkspaceEngine {
    #clock;
    #providerDelayMs;
    #onTransit;
    #listeners = new Set();
    #preset = "example";
    #engine;
    #provider;
    #commPermissions;
    #activeAgents = new Map();
    #registeredAgentIds = new Set();
    #directedRoutes = new Set();
    #policyRevision = 1;
    #events = [];
    #eventSequence = 0;
    #transitSequence = 0;
    #decisionsByTask = new Map();
    #startingTaskIds = new Set();
    #agentStats = new Map();
    #counts = { delivered: 0, denied: 0, reused: 0 };
    #exampleRunning = false;
    #sessionVersion = 0;
    #unsubTaskEvents = null;
    #unsubContextEvents = null;
    constructor(options = {}) {
        this.#clock = options.clock ?? systemClock;
        this.#providerDelayMs = options.providerDelayMs ?? 380;
        if (options.onTransit) {
            this.#onTransit = options.onTransit;
        }
        this.#initialize(options.preset ?? "example");
    }
    #initialize(preset, preserveRoutes) {
        this.#sessionVersion += 1;
        this.#exampleRunning = false;
        this.#unsubTaskEvents?.();
        this.#unsubContextEvents?.();
        this.#unsubTaskEvents = null;
        this.#unsubContextEvents = null;
        this.#preset = preset;
        this.#events = [];
        this.#eventSequence = 0;
        this.#decisionsByTask.clear();
        this.#startingTaskIds.clear();
        this.#activeAgents.clear();
        this.#registeredAgentIds.clear();
        this.#directedRoutes.clear();
        this.#agentStats.clear();
        this.#counts = { delivered: 0, denied: 0, reused: 0 };
        this.#policyRevision = 1;
        const permissions = new PermissionEngine({
            policies: buildCorePolicies(),
            clock: this.#clock,
        });
        this.#provider = new BrowserSimulatedProvider({
            id: PROVIDER_ID,
            delayMs: this.#providerDelayMs,
            clock: this.#clock,
        });
        this.#engine = new TaskEngine({
            permissions,
            clock: this.#clock,
            executionTimeoutMs: 30_000,
        });
        this.#engine.registerProvider(OPERATOR_SUBJECT, this.#provider, {
            provenance: "simulated",
        });
        const seedAgents = preset === "example" ? EXAMPLE_AGENTS : [EXAMPLE_AGENTS[0]];
        for (const descriptor of seedAgents) {
            this.#registerDescriptor(descriptor);
        }
        if (preserveRoutes && preserveRoutes.length > 0) {
            this.#applyRoutesInternal(preserveRoutes);
        }
        else if (preset === "example") {
            this.#applyRoutesInternal(EXAMPLE_DIRECTED_ROUTES);
        }
        else {
            this.#applyRoutesInternal([]);
        }
        this.#unsubTaskEvents = this.#engine.subscribe(OPERATOR_SUBJECT, (ev) => {
            this.#handleTaskEvent(ev);
        });
        this.#unsubContextEvents = this.#engine.subscribeContext(OPERATOR_SUBJECT, (ev) => {
            this.#handleContextEvent(ev);
        });
    }
    #registerDescriptor(descriptor) {
        const coreAgent = {
            id: descriptor.id,
            name: descriptor.name,
            providerId: PROVIDER_ID,
            role: descriptor.coreRole,
            tier: "free",
            enabled: true,
            metadata: {
                specialty: descriptor.role,
                description: descriptor.desc,
            },
        };
        this.#engine.registerAgent(OPERATOR_SUBJECT, coreAgent);
        this.#activeAgents.set(descriptor.id, descriptor);
        this.#registeredAgentIds.add(descriptor.id);
        this.#agentStats.set(descriptor.id, {
            sent: 0,
            received: 0,
            pending: 0,
            findings: [],
        });
    }
    #applyRoutesInternal(routes) {
        this.#directedRoutes.clear();
        for (const key of routes) {
            const parts = key.split("->");
            if (parts.length !== 2)
                continue;
            const from = parts[0];
            const to = parts[1];
            if (from === to)
                continue;
            if (!this.#activeAgents.has(from) || !this.#activeAgents.has(to))
                continue;
            this.#directedRoutes.add(routeKey(from, to));
        }
        // Always enforce mandatory bidirectional orchestrator links with active workers.
        for (const agent of this.#activeAgents.values()) {
            if (agent.id !== "orchestrator") {
                this.#directedRoutes.add(routeKey("orchestrator", agent.id));
                this.#directedRoutes.add(routeKey(agent.id, "orchestrator"));
            }
        }
        this.#commPermissions = buildCommPermissionEngine(this.#directedRoutes, this.#clock);
    }
    #pushEvent(input) {
        this.#eventSequence += 1;
        const ev = Object.freeze({
            id: `evt-${this.#eventSequence}`,
            sequence: this.#eventSequence,
            timestamp: this.#clock(),
            ...input,
        });
        this.#events.push(ev);
        if (this.#events.length > MAX_EVENTS) {
            this.#events.splice(0, this.#events.length - MAX_EVENTS);
        }
        return ev;
    }
    #emitTransit(from, to, category, text, taskId) {
        if (!this.#activeAgents.has(from) || !this.#activeAgents.has(to))
            return;
        const fromStats = this.#agentStats.get(from);
        const toStats = this.#agentStats.get(to);
        if (fromStats)
            fromStats.sent += 1;
        if (toStats)
            toStats.received += 1;
        this.#counts.delivered += 1;
        if (category === "reuse") {
            this.#counts.reused += 1;
        }
        if (this.#onTransit) {
            this.#transitSequence += 1;
            try {
                this.#onTransit({
                    id: `tr-${this.#transitSequence}`,
                    from,
                    to,
                    category,
                    text,
                    ...(taskId !== undefined ? { taskId } : {}),
                });
            }
            catch {
                // Isolate transit observer errors so lifecycle events and snapshots still update.
            }
        }
    }
    #handleTaskEvent(ev) {
        const task = ev.taskId ? this.#engine.getTask(OPERATOR_SUBJECT, ev.taskId) : undefined;
        const agentId = ev.agentId ?? task?.assignedAgentId ?? null;
        const shortDesc = task ? task.description.slice(0, 72) : (ev.taskId ?? "task");
        if (ev.type === "task.started" && agentId && agentId !== "orchestrator") {
            const decision = this.evaluateCommunication("orchestrator", agentId);
            if (decision.allowed) {
                this.#emitTransit("orchestrator", agentId, "delivered", `Dispatch: ${shortDesc}`, ev.taskId);
            }
        }
        else if ((ev.type === "task.succeeded" || ev.type === "task.failed") &&
            agentId &&
            agentId !== "orchestrator") {
            const decision = this.evaluateCommunication(agentId, "orchestrator");
            if (decision.allowed) {
                this.#emitTransit(agentId, "orchestrator", "delivered", `${ev.type === "task.succeeded" ? "Completed" : "Failed"}: ${shortDesc}`, ev.taskId);
            }
        }
        const category = ev.type === "task.failed"
            ? "denied"
            : ev.type === "task.succeeded"
                ? "delivered"
                : "lifecycle";
        this.#pushEvent({
            type: ev.type,
            category,
            from: ev.type === "task.started" ? "orchestrator" : agentId,
            to: ev.type === "task.started"
                ? agentId
                : ev.type === "task.succeeded" || ev.type === "task.failed"
                    ? "orchestrator"
                    : null,
            ...(ev.taskId !== undefined ? { taskId: ev.taskId } : {}),
            text: `${ev.type}: ${shortDesc}`,
            detail: `status=${ev.payload.status}${ev.payload.reason ? ` · reason=${ev.payload.reason}` : ""}`,
        });
        if (ev.type === "task.started") {
            this.#notify();
        }
    }
    #handleContextEvent(ev) {
        const actorAgent = ev.payload.actorSubjectId.startsWith("agent:")
            ? ev.payload.actorSubjectId.slice("agent:".length)
            : "orchestrator";
        const category = ev.type === "context.referenced" ? "reuse" : "lifecycle";
        this.#pushEvent({
            type: ev.type,
            category,
            from: this.#activeAgents.has(actorAgent) ? actorAgent : null,
            to: actorAgent !== "orchestrator" ? "orchestrator" : null,
            text: `${ev.type}: ${ev.payload.scopeId}/${ev.payload.contextId} v${ev.payload.version}`,
            detail: `kind=${ev.payload.kind} · status=${ev.payload.status}`,
        });
        if (ev.type === "context.created" || ev.type === "context.updated") {
            if (actorAgent !== "orchestrator" && this.evaluateCommunication(actorAgent, "orchestrator").allowed) {
                this.#emitTransit(actorAgent, "orchestrator", "delivered", `Context ${ev.payload.contextId} v${ev.payload.version}`);
            }
        }
    }
    #notify(existingSnap) {
        if (!this.#listeners.size)
            return;
        const snap = existingSnap ?? this.getSnapshot();
        for (const listener of this.#listeners) {
            try {
                listener(snap);
            }
            catch {
                // Isolate subscriber errors.
            }
        }
    }
    subscribe(listener) {
        this.#listeners.add(listener);
        return () => {
            this.#listeners.delete(listener);
        };
    }
    getEngine() {
        return this.#engine;
    }
    getOperatorSubject() {
        return OPERATOR_SUBJECT;
    }
    reset(preset = this.#preset, options) {
        const existingRoutes = options?.preserveRoutes ? Array.from(this.#directedRoutes) : undefined;
        // Cancel active task if any before resetting.
        const state = this.#engine.getExecutionState(OPERATOR_SUBJECT);
        if (state.taskId) {
            try {
                this.#engine.cancelTask(OPERATOR_SUBJECT, state.taskId);
            }
            catch {
                // Ignore if already terminal.
            }
        }
        this.#initialize(preset, existingRoutes);
        const snap = this.getSnapshot();
        this.#notify(snap);
        return snap;
    }
    setDirectedRoutes(routes) {
        this.#applyRoutesInternal(routes);
        this.#policyRevision += 1;
        this.#pushEvent({
            type: "policy.updated",
            category: "policy",
            from: null,
            to: null,
            text: `Communication policy v${this.#policyRevision} applied (${this.#directedRoutes.size} directed routes).`,
            detail: "Evaluated by PermissionEngine (deny-by-default).",
        });
        this.#notify();
        return this.#policyRevision;
    }
    evaluateCommunication(from, to) {
        return this.#commPermissions.authorize({
            subject: agentSubject(from),
            action: "agent.message",
            resource: { type: "agent", id: to },
        });
    }
    sendAgentMessage(input) {
        const text = input.text.trim();
        if (!text) {
            return { ok: false, reason: "Message text cannot be empty." };
        }
        if (!this.#activeAgents.has(input.from) || !this.#activeAgents.has(input.to)) {
            return { ok: false, reason: "Both sender and receiver must be active agents." };
        }
        if (input.from === input.to) {
            return { ok: false, reason: "An agent cannot send a direct message to itself." };
        }
        const decision = this.evaluateCommunication(input.from, input.to);
        if (!decision.allowed) {
            this.#counts.denied += 1;
            this.#pushEvent({
                type: "communication.denied",
                category: "denied",
                from: input.from,
                to: input.to,
                text: `Denied: ${text}`,
                detail: `${decision.reasonCode} — ${decision.reason}`,
                allowed: false,
                reasonCode: decision.reasonCode,
            });
            this.#notify();
            return {
                ok: false,
                denied: true,
                reason: `Route ${input.from} → ${input.to} denied by PermissionEngine (${decision.reasonCode}).`,
                reasonCode: decision.reasonCode,
            };
        }
        const cat = input.category ?? "delivered";
        this.#emitTransit(input.from, input.to, cat, text);
        this.#pushEvent({
            type: "communication.delivered",
            category: cat,
            from: input.from,
            to: input.to,
            text,
            detail: `${decision.reasonCode}${decision.policyId ? ` (${decision.policyId})` : ""}`,
            allowed: true,
            reasonCode: decision.reasonCode,
        });
        this.#notify();
        return { ok: true, decision };
    }
    addAgent(input, restoredId) {
        const name = input.name.trim();
        const specialty = input.specialty.trim();
        const description = input.description?.trim();
        if (containsKnownSecret(name) ||
            containsKnownSecret(specialty) ||
            (description !== undefined && containsKnownSecret(description))) {
            return { ok: false, reason: "Remove credentials from the agent name, role, or description." };
        }
        if (!name || name.length > 40) {
            return { ok: false, reason: "Agent name must be 1 to 40 characters." };
        }
        if (!specialty || specialty.length > 48) {
            return { ok: false, reason: "Agent role/specialty must be 1 to 48 characters." };
        }
        if (this.#activeAgents.size >= 8) {
            return { ok: false, reason: "Workspace supports up to 8 active agents for readable graph layout." };
        }
        const readOnly = input.contextWriteAllowed === false;
        const rawId = restoredId ?? slugifyAgentId(name, this.#registeredAgentIds, readOnly);
        if (restoredId !== undefined) {
            // Removed siblings can leave gaps in the generated suffixes.
            const root = agentIdRoot(name, readOnly);
            const suffix = rawId.slice(root.length);
            if (this.#registeredAgentIds.has(rawId) || !rawId.startsWith(root) ||
                (suffix && !/^-(?:[2-9]|[1-9]\d{1,8})$/.test(suffix))) {
                return { ok: false, reason: "Invalid restored worker identity." };
            }
        }
        const occupied = new Set(Array.from(this.#activeAgents.values()).map((a) => `${a.x},${a.y}`));
        const slot = DYNAMIC_SLOTS.find((s) => !occupied.has(`${s.x},${s.y}`)) ?? {
            x: 72 + ((this.#activeAgents.size * 140) % 640),
            y: 340,
        };
        const descriptor = Object.freeze({
            id: rawId,
            name,
            role: readOnly ? `${specialty} · read-only context` : specialty,
            coreRole: "worker",
            model: "Browser Core / Simulated",
            task: "Ready for assigned tasks",
            desc: input.description?.trim() ||
                (readOnly
                    ? "Custom worker agent with read-only shared context access enforced by PermissionEngine."
                    : "Custom worker agent registered in TaskEngine with orchestrator control channels."),
            x: slot.x,
            y: slot.y,
            w: 208,
            h: 88,
            icon: input.icon ?? "code",
            removable: true,
            contextWriteAllowed: !readOnly,
            capabilities: Object.freeze({
                communication: "Mandatory orchestrator link; peer routes deny-by-default",
                taskAuthority: "Worker execution only",
                fileRead: "Shared context scope (workspace)",
                fileWrite: readOnly ? "Explicitly denied by PermissionEngine" : "Shared context create/update (own entries)",
                toolExecution: "Denied by default",
                policyModification: "Denied",
            }),
        });
        try {
            this.#registerDescriptor(descriptor);
        }
        catch (err) {
            return {
                ok: false,
                reason: err instanceof Error ? err.message : "Failed to register agent.",
            };
        }
        this.#directedRoutes.add(routeKey("orchestrator", descriptor.id));
        this.#directedRoutes.add(routeKey(descriptor.id, "orchestrator"));
        this.#commPermissions = buildCommPermissionEngine(this.#directedRoutes, this.#clock);
        this.#policyRevision += 1;
        this.#pushEvent({
            type: "agent.registered",
            category: "lifecycle",
            from: "orchestrator",
            to: descriptor.id,
            text: `Agent registered: ${descriptor.name} (${descriptor.role})`,
            detail: `id=${descriptor.id} · provider=${PROVIDER_ID}`,
        });
        this.#notify();
        return { ok: true, agent: descriptor };
    }
    removeAgent(agentId) {
        const existing = this.#activeAgents.get(agentId);
        if (!existing) {
            return { ok: false, reason: `Agent "${agentId}" is not active in the workspace.` };
        }
        if (!existing.removable || agentId === "orchestrator") {
            return { ok: false, denied: true, reason: "Orchestrator cannot be removed from the workspace." };
        }
        const tasks = this.#engine.taskRegistry.list(OPERATOR_SUBJECT);
        const hasRunning = tasks.some((t) => t.assignedAgentId === agentId && t.status === "running");
        if (hasRunning) {
            return {
                ok: false,
                reason: `Cannot remove "${existing.name}" while it has a running task. Cancel the task first.`,
            };
        }
        const cancelledTaskIds = [];
        for (const task of tasks) {
            if (task.assignedAgentId === agentId && (task.status === "pending" || task.status === "queued")) {
                this.#engine.cancelTask(OPERATOR_SUBJECT, task.id);
                cancelledTaskIds.push(task.id);
            }
        }
        this.#activeAgents.delete(agentId);
        for (const key of Array.from(this.#directedRoutes)) {
            const [from, to] = key.split("->");
            if (from === agentId || to === agentId) {
                this.#directedRoutes.delete(key);
            }
        }
        this.#commPermissions = buildCommPermissionEngine(this.#directedRoutes, this.#clock);
        this.#policyRevision += 1;
        this.#pushEvent({
            type: "agent.removed",
            category: "lifecycle",
            from: "orchestrator",
            to: null,
            text: `Agent removed from workspace: ${existing.name}`,
            detail: cancelledTaskIds.length > 0
                ? `Cancelled ${cancelledTaskIds.length} queued task(s); historical records preserved.`
                : "Historical task records and telemetry preserved.",
        });
        this.#notify();
        return { ok: true, cancelledTaskIds };
    }
    async createTask(input) {
        const description = input.description.trim();
        if (!description) {
            return { ok: false, reason: "Task description cannot be empty." };
        }
        if (description.length > 500) {
            return { ok: false, reason: "Task description must be 500 characters or fewer." };
        }
        const agent = this.#activeAgents.get(input.agentId);
        if (!agent) {
            return { ok: false, reason: `Select an active agent (unknown "${input.agentId}").` };
        }
        const priority = input.priority ?? "normal";
        const workEffect = input.workEffect ?? "pure_query";
        const contextRefs = input.contextRefs ?? [];
        if (!WORK_EFFECTS.has(workEffect)) {
            return { ok: false, reason: "Invalid work effect." };
        }
        if (!this.#engine.canClassifyTaskEffect(OPERATOR_SUBJECT)) {
            return {
                ok: false,
                reason: `Efficiency record limit reached (${MAX_EFFICIENCY_RECORDS}). Reset the workspace to create more tasks.`,
            };
        }
        const contextLabels = [];
        const seenContextRefs = new Set();
        for (const ref of contextRefs) {
            const rec = this.#engine.contextStore.getVersion(OPERATOR_SUBJECT, ref.scopeId, ref.contextId, ref.version);
            if (!rec) {
                return {
                    ok: false,
                    reason: `Context reference ${ref.scopeId}/${ref.contextId} v${ref.version} not found.`,
                };
            }
            if (rec.status === "invalidated") {
                return {
                    ok: false,
                    reason: `Context ${ref.scopeId}/${ref.contextId} is invalidated and cannot be referenced.`,
                };
            }
            const refKey = `${ref.scopeId}:${ref.contextId}:v${ref.version}`;
            if (!seenContextRefs.has(refKey)) {
                seenContextRefs.add(refKey);
                contextLabels.push(`${rec.title} (${rec.id} v${rec.version})`);
            }
        }
        if (seenContextRefs.size > MAX_TASK_CONTEXT_REFERENCES) {
            return {
                ok: false,
                reason: `A task can reference at most ${MAX_TASK_CONTEXT_REFERENCES} context versions.`,
            };
        }
        const normalizedTask = description.toLowerCase().replace(/\s+/g, " ");
        const metadata = {
            equivalence: {
                taskType: workEffect === "pure_query" ? "workspace-analysis" : "workspace-mutation",
                scopeId: DEFAULT_SCOPE,
                parameters: {
                    agentId: input.agentId,
                    normalizedTask,
                },
            },
            ...(contextLabels.length > 0 ? { contextSummary: contextLabels.join(", ") } : {}),
        };
        try {
            const created = this.#engine.createTask(OPERATOR_SUBJECT, {
                description,
                priority,
                metadata,
            });
            for (const ref of contextRefs) {
                this.#engine.referenceTaskContext(OPERATOR_SUBJECT, created.id, {
                    scopeId: ref.scopeId,
                    contextId: ref.contextId,
                    version: ref.version,
                });
            }
            this.#engine.classifyTaskEffect(OPERATOR_SUBJECT, created.id, workEffect);
            const queued = this.#engine.queueTask(OPERATOR_SUBJECT, created.id, input.agentId);
            const decision = this.#engine.evaluateEfficiency(OPERATOR_SUBJECT, queued.id) ?? null;
            if (decision) {
                this.#decisionsByTask.set(queued.id, decision);
            }
            if (decision && (decision.kind === "reusable_result" || decision.kind === "potential_duplicate")) {
                this.#pushEvent({
                    type: "efficiency.recommendation",
                    category: "reuse",
                    from: "orchestrator",
                    to: input.agentId,
                    taskId: queued.id,
                    text: decision.kind === "reusable_result"
                        ? `Advisory reuse recommended for "${description.slice(0, 52)}" (matches ${decision.candidateTaskId})`
                        : `Potential duplicate detected for "${description.slice(0, 52)}" (${decision.reason})`,
                    detail: "Advisory only (applied=false, savings=unknown). Cancel before run or execute anyway.",
                });
            }
            this.#notify();
            if (input.autoStart) {
                const started = await this.startTask(queued.id);
                if (!started.ok) {
                    return started;
                }
                return {
                    ok: true,
                    task: this.#engine.getTask(OPERATOR_SUBJECT, queued.id) ?? queued,
                    decision,
                    result: started.result,
                };
            }
            return { ok: true, task: queued, decision };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Failed to create task.";
            return { ok: false, reason: message };
        }
    }
    async startTask(taskId) {
        if (this.#startingTaskIds.has(taskId)) {
            return { ok: false, reason: "Task start is already in progress." };
        }
        const task = this.#engine.getTask(OPERATOR_SUBJECT, taskId);
        if (!task) {
            return { ok: false, reason: `Task "${taskId}" not found.` };
        }
        if (task.status !== "queued") {
            return {
                ok: false,
                reason: `Task "${taskId}" cannot be started from status "${task.status}".`,
            };
        }
        const execState = this.#engine.getExecutionState(OPERATOR_SUBJECT);
        if (execState.busy) {
            return {
                ok: false,
                reason: `Engine is busy executing ${execState.taskId ?? "another task"}. Wait or cancel it first.`,
            };
        }
        this.#startingTaskIds.add(taskId);
        const runVersion = this.#sessionVersion;
        try {
            const result = await this.#engine.startTask(OPERATOR_SUBJECT, taskId);
            if (runVersion !== this.#sessionVersion) {
                return { ok: false, reason: "Workspace was reset during execution." };
            }
            this.#reevaluateQueuedTasks();
            this.#notify();
            return { ok: true, result };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Failed to start task.";
            this.#notify();
            return { ok: false, reason: message };
        }
        finally {
            this.#startingTaskIds.delete(taskId);
        }
    }
    cancelTask(taskId) {
        try {
            const task = this.#engine.cancelTask(OPERATOR_SUBJECT, taskId);
            this.#reevaluateQueuedTasks();
            this.#notify();
            return { ok: true, task };
        }
        catch (err) {
            return {
                ok: false,
                reason: err instanceof Error ? err.message : "Failed to cancel task.",
            };
        }
    }
    evaluateTaskEfficiency(taskId) {
        try {
            const decision = this.#engine.evaluateEfficiency(OPERATOR_SUBJECT, taskId) ?? null;
            if (decision) {
                this.#decisionsByTask.set(taskId, decision);
            }
            this.#notify();
            return { ok: true, decision };
        }
        catch (err) {
            return {
                ok: false,
                reason: err instanceof Error ? err.message : "Failed to evaluate efficiency.",
            };
        }
    }
    #reevaluateQueuedTasks() {
        const tasks = this.#engine.taskRegistry.list(OPERATOR_SUBJECT);
        for (const task of tasks) {
            if (task.status === "queued" || task.status === "pending") {
                try {
                    const decision = this.#engine.evaluateEfficiency(OPERATOR_SUBJECT, task.id);
                    if (decision) {
                        this.#decisionsByTask.set(task.id, decision);
                    }
                }
                catch {
                    // Ignore tasks that cannot be evaluated.
                }
            }
        }
    }
    #contextActor(id) {
        if (id === undefined)
            return OPERATOR_SUBJECT;
        return this.#activeAgents.has(id) ? agentSubject(id) : undefined;
    }
    publishContext(input) {
        const scopeId = input.scopeId ?? DEFAULT_SCOPE;
        const title = input.title.trim();
        const text = input.text.trim();
        if (!title) {
            return { ok: false, reason: "Context title cannot be empty." };
        }
        if (!text) {
            return { ok: false, reason: "Context content cannot be empty." };
        }
        const actor = this.#contextActor(input.actorAgentId);
        if (!actor)
            return { ok: false, denied: true, reason: "Context actor is not an active agent." };
        try {
            const record = this.#engine.publishContext(actor, {
                ...(input.id ? { id: input.id } : {}),
                scopeId,
                kind: input.kind ?? "technical_decision",
                title,
                content: { kind: "text", text },
                ...(input.sourceTaskId ? { sourceTaskId: input.sourceTaskId } : {}),
                ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
            });
            this.#notify();
            return { ok: true, record };
        }
        catch (err) {
            if (err instanceof PermissionDeniedError) {
                this.#counts.denied += 1;
                this.#pushEvent({
                    type: "context.denied",
                    category: "denied",
                    from: input.actorAgentId ?? null,
                    to: "orchestrator",
                    text: `Context publish denied for ${actor.id} (${err.decision.reasonCode})`,
                    detail: err.decision.reason,
                    allowed: false,
                    reasonCode: err.decision.reasonCode,
                });
                this.#notify();
                return {
                    ok: false,
                    denied: true,
                    reason: `Permission denied for ${actor.id}: ${err.decision.reason} (${err.decision.reasonCode}).`,
                    reasonCode: err.decision.reasonCode,
                };
            }
            return {
                ok: false,
                reason: err instanceof Error ? err.message : "Failed to publish context.",
            };
        }
    }
    updateContext(input) {
        const scopeId = input.scopeId ?? DEFAULT_SCOPE;
        const text = input.text.trim();
        if (!text) {
            return { ok: false, reason: "Updated context content cannot be empty." };
        }
        const actor = this.#contextActor(input.actorAgentId);
        if (!actor)
            return { ok: false, denied: true, reason: "Context actor is not an active agent." };
        try {
            const record = this.#engine.updateContext(actor, scopeId, input.contextId, {
                expectedVersion: input.expectedVersion,
                ...(input.title ? { title: input.title.trim() } : {}),
                content: { kind: "text", text },
                ...(input.sourceTaskId ? { sourceTaskId: input.sourceTaskId } : {}),
            });
            this.#notify();
            return { ok: true, record };
        }
        catch (err) {
            if (err instanceof PermissionDeniedError) {
                this.#counts.denied += 1;
                this.#pushEvent({
                    type: "context.denied",
                    category: "denied",
                    from: input.actorAgentId ?? null,
                    to: "orchestrator",
                    text: `Context update denied for ${actor.id} (${err.decision.reasonCode})`,
                    detail: err.decision.reason,
                    allowed: false,
                    reasonCode: err.decision.reasonCode,
                });
                this.#notify();
                return {
                    ok: false,
                    denied: true,
                    reason: `Permission denied for ${actor.id}: ${err.decision.reason} (${err.decision.reasonCode}).`,
                    reasonCode: err.decision.reasonCode,
                };
            }
            return {
                ok: false,
                reason: err instanceof Error ? err.message : "Failed to update context.",
            };
        }
    }
    invalidateContext(input) {
        const scopeId = input.scopeId ?? DEFAULT_SCOPE;
        const actor = this.#contextActor(input.actorAgentId);
        if (!actor)
            return { ok: false, denied: true, reason: "Context actor is not an active agent." };
        try {
            const record = this.#engine.invalidateContext(actor, scopeId, input.contextId, {
                ...(input.expectedVersion !== undefined ? { expectedVersion: input.expectedVersion } : {}),
                ...(input.reason ? { reason: input.reason } : {}),
            });
            this.#notify();
            return { ok: true, record };
        }
        catch (err) {
            if (err instanceof PermissionDeniedError) {
                this.#counts.denied += 1;
                this.#pushEvent({
                    type: "context.denied",
                    category: "denied",
                    from: input.actorAgentId ?? null,
                    to: "orchestrator",
                    text: `Context invalidation denied for ${actor.id} (${err.decision.reasonCode})`,
                    detail: err.decision.reason,
                    allowed: false,
                    reasonCode: err.decision.reasonCode,
                });
                this.#notify();
                return {
                    ok: false,
                    denied: true,
                    reason: `Permission denied for ${actor.id}: ${err.decision.reason} (${err.decision.reasonCode}).`,
                    reasonCode: err.decision.reasonCode,
                };
            }
            return {
                ok: false,
                reason: err instanceof Error ? err.message : "Failed to invalidate context.",
            };
        }
    }
    /**
     * Executes an authentic end-to-end example workflow through TaskEngine, PermissionEngine,
     * SharedContextStore, and EfficiencyEngine. Preserves custom communication routes when
     * already in the example preset so visitors can modify policies and observe different outcomes.
     */
    async runExampleWorkflow() {
        if (this.#exampleRunning) {
            return { ok: false, reason: "Example workflow is already running." };
        }
        const preserveRoutes = this.#preset === "example" &&
            EXAMPLE_AGENTS.every((a) => this.#activeAgents.has(a.id));
        this.reset("example", { preserveRoutes });
        const runVersion = this.#sessionVersion;
        this.#exampleRunning = true;
        this.#notify();
        try {
            // 1. Designer publishes shared UI specification (v1).
            const uiSpec = this.publishContext({
                id: "ui-spec",
                kind: "component_contract",
                title: "Settings panel layout spec",
                text: "Two-column settings layout with explicit validation error banners and keyboard focus states.",
                actorAgentId: "design",
                tags: ["ui", "settings"],
            });
            if (!uiSpec.ok || runVersion !== this.#sessionVersion) {
                return { ok: false, reason: "Example workflow interrupted during context publish." };
            }
            // 2. Backend executes Task 1 referencing ui-spec v1.
            const task1 = await this.createTask({
                description: "Define settings API contract",
                agentId: "backend",
                priority: "high",
                workEffect: "pure_query",
                contextRefs: [{ scopeId: DEFAULT_SCOPE, contextId: "ui-spec", version: uiSpec.record.version }],
                autoStart: true,
            });
            if (!task1.ok || runVersion !== this.#sessionVersion) {
                return { ok: false, reason: "Example workflow interrupted during Task 1." };
            }
            // 3. Backend publishes API contract and Designer updates ui-spec to v2 (making Task 1's v1 ref stale).
            const apiContract = this.publishContext({
                id: "api-contract",
                kind: "component_contract",
                title: "Settings API contract",
                text: "PATCH /api/settings accepts { theme, notifications } and returns field-level validation errors.",
                actorAgentId: "backend",
                sourceTaskId: task1.task.id,
                tags: ["api", "settings"],
            });
            if (!apiContract.ok || runVersion !== this.#sessionVersion) {
                return { ok: false, reason: "Example workflow interrupted during API contract publish." };
            }
            const uiSpecV2 = this.updateContext({
                contextId: "ui-spec",
                expectedVersion: uiSpec.record.version,
                title: "Settings panel layout spec (v2)",
                text: "Updated layout spec aligned with PATCH /api/settings field-level error payload.",
                actorAgentId: "design",
            });
            if (!uiSpecV2.ok || runVersion !== this.#sessionVersion) {
                return { ok: false, reason: "Example workflow interrupted during context update." };
            }
            // 4. Permission decisions:
            //    (a) Frontend -> Designer route check (denied by default; delivered if visitor enabled route!).
            this.sendAgentMessage({
                from: "frontend",
                to: "design",
                text: "Request direct layout tweak from Designer.",
            });
            //    (b) Bug reviewer attempts context write -> denied by TaskEngine PermissionEngine.
            this.publishContext({
                id: "qa-override",
                kind: "technical_decision",
                title: "Unauthorized QA spec overwrite",
                text: "Attempted write from read-only Bug reviewer subject.",
                actorAgentId: "review",
            });
            // 5. Frontend executes Task 2 reusing ui-spec v2 + api-contract v1.
            const task2 = await this.createTask({
                description: "Implement settings form validation",
                agentId: "frontend",
                priority: "normal",
                workEffect: "pure_query",
                contextRefs: [
                    { scopeId: DEFAULT_SCOPE, contextId: "ui-spec", version: uiSpecV2.record.version },
                    { scopeId: DEFAULT_SCOPE, contextId: "api-contract", version: apiContract.record.version },
                ],
                autoStart: true,
            });
            if (!task2.ok || runVersion !== this.#sessionVersion) {
                return { ok: false, reason: "Example workflow interrupted during Task 2." };
            }
            // Authorized handoff from Frontend to Bug reviewer (respects live policy!).
            this.sendAgentMessage({
                from: "frontend",
                to: "review",
                text: "Settings form completed; ready for QA inspection.",
                category: "finding",
            });
            // 6. Redundancy detection: queue an equivalent duplicate of Task 2 (active context) while Task 1 stays stale.
            await this.createTask({
                description: "Implement settings form validation",
                agentId: "frontend",
                priority: "normal",
                workEffect: "pure_query",
                contextRefs: [
                    { scopeId: DEFAULT_SCOPE, contextId: "ui-spec", version: uiSpecV2.record.version },
                    { scopeId: DEFAULT_SCOPE, contextId: "api-contract", version: apiContract.record.version },
                ],
                autoStart: false,
            });
            return { ok: true, snapshot: this.getSnapshot() };
        }
        finally {
            if (runVersion === this.#sessionVersion) {
                this.#exampleRunning = false;
                this.#notify();
            }
        }
    }
    getSnapshot() {
        const executionState = this.#engine.getExecutionState(OPERATOR_SUBJECT);
        const coreTasks = this.#engine.taskRegistry.list(OPERATOR_SUBJECT);
        const agents = Array.from(this.#activeAgents.values());
        // Derive authentic agent status from TaskEngine tasks.
        const agentStatuses = {};
        for (const ag of agents) {
            agentStatuses[ag.id] = "Ready";
        }
        const taskViews = [];
        const taskIds = [];
        for (const task of coreTasks) {
            taskIds.push(task.id);
            const result = this.#engine.getResult(OPERATOR_SUBJECT, task.id) ?? null;
            const telemetry = this.#engine.getTaskTelemetry(OPERATOR_SUBJECT, task.id);
            const contextRefs = this.#engine.getTaskContextReferences(OPERATOR_SUBJECT, task.id);
            const recorded = this.#decisionsByTask.get(task.id) ?? null;
            // Use the same caller and validity checks as the aggregate, without recording a new decision.
            const expired = (recorded?.kind === "reusable_result" || recorded?.kind === "potential_duplicate") &&
                this.#engine.getEfficiencySummary(OPERATOR_SUBJECT, [task.id]).redundancyDetected === 0;
            taskViews.push(Object.freeze({
                task,
                result,
                telemetry,
                efficiencyDecision: expired ? null : recorded,
                expiredRecommendation: expired ? recorded : null,
                contextRefs,
            }));
            if (task.assignedAgentId && agentStatuses[task.assignedAgentId] !== undefined) {
                const nextStatus = mapTaskStatusToAgentStatus(task.status);
                if (nextStatus === "Working") {
                    agentStatuses[task.assignedAgentId] = "Working";
                    agentStatuses["orchestrator"] = "Working";
                }
                else if (agentStatuses[task.assignedAgentId] !== "Working") {
                    agentStatuses[task.assignedAgentId] = nextStatus;
                }
            }
        }
        if (!executionState.busy && taskViews.some((t) => t.task.status === "succeeded")) {
            if (agentStatuses["orchestrator"] === "Ready") {
                agentStatuses["orchestrator"] = "Completed";
            }
        }
        const currentContexts = this.#engine.contextStore.list(OPERATOR_SUBJECT, DEFAULT_SCOPE);
        const contexts = currentContexts.map((current) => Object.freeze({
            current,
            history: this.#engine.contextStore.getHistory(OPERATOR_SUBJECT, current.scopeId, current.id) ?? Object.freeze([]),
        }));
        const scopeTelemetry = this.#engine.getScopeTelemetry(OPERATOR_SUBJECT, DEFAULT_SCOPE);
        const efficiencySummary = this.#engine.getEfficiencySummary(OPERATOR_SUBJECT, taskIds);
        const executionMetrics = this.#engine.getExecutionMetrics(OPERATOR_SUBJECT, taskIds);
        const auditSnapshot = this.#engine.auditLog.snapshot(OPERATOR_SUBJECT);
        const statsObj = {};
        for (const [id, st] of this.#agentStats.entries()) {
            statsObj[id] = Object.freeze({
                sent: st.sent,
                received: st.received,
                pending: st.pending,
                findings: Object.freeze([...st.findings]),
            });
        }
        return Object.freeze({
            mode: "browser_core",
            preset: this.#preset,
            workspaceLabel: this.#preset === "example" ? "browser / example-team" : "browser / custom-workspace",
            simulated: true,
            policyRevision: this.#policyRevision,
            directedRoutes: Object.freeze(Array.from(this.#directedRoutes)),
            agents: Object.freeze(agents),
            agentStatuses: Object.freeze(agentStatuses),
            agentStats: Object.freeze(statsObj),
            executionState,
            tasks: Object.freeze(taskViews),
            contexts: Object.freeze(contexts),
            scopeTelemetry,
            efficiencySummary,
            executionMetrics,
            auditSnapshot,
            events: Object.freeze([...this.#events]),
            exampleRunning: this.#exampleRunning,
            counts: Object.freeze({ ...this.#counts }),
        });
    }
}
__exp.EXAMPLE_DIRECTED_ROUTES = EXAMPLE_DIRECTED_ROUTES;
__exp.BrowserWorkspaceEngine = BrowserWorkspaceEngine;

  };
  __factories["browser/index.js"] = function (__req, __exp) {
{ const __re = __req("./browser-provider.js"); __exp.BrowserSimulatedProvider = __re.BrowserSimulatedProvider; }
{ const __re = __req("./browser-workspace.js"); __exp.BrowserWorkspaceEngine = __re.BrowserWorkspaceEngine; __exp.EXAMPLE_DIRECTED_ROUTES = __re.EXAMPLE_DIRECTED_ROUTES; }


  };
  return __load("browser/index.js");
})();

export const BrowserSimulatedProvider = __UAO_CORE_BUNDLE.BrowserSimulatedProvider;
export const BrowserWorkspaceEngine = __UAO_CORE_BUNDLE.BrowserWorkspaceEngine;
export const EXAMPLE_DIRECTED_ROUTES = __UAO_CORE_BUNDLE.EXAMPLE_DIRECTED_ROUTES;
