// Generated from dashboard/src/ by dashboard/scripts/build-demo.mjs.
// Do not edit directly; update dashboard/src/ and re-run the generator.
(function () {
  "use strict";

  // --- uao-browser-core.js ---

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

const BrowserSimulatedProvider = __UAO_CORE_BUNDLE.BrowserSimulatedProvider;
const BrowserWorkspaceEngine = __UAO_CORE_BUNDLE.BrowserWorkspaceEngine;
const EXAMPLE_DIRECTED_ROUTES = __UAO_CORE_BUNDLE.EXAMPLE_DIRECTED_ROUTES;

  // --- dom-utils.js ---

/**
 * Shared safe DOM and SVG creation utilities (textContent-only, no innerHTML).
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function createEl(doc, tag, cls, text) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function createSvgEl(doc, tag, attrs = {}, text) {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    el.textContent = String(text);
  }
  return el;
}

function bindActivate(el, handler) {
  el.addEventListener("click", (ev) => {
    ev.stopPropagation();
    handler(ev);
  });
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      handler(ev);
    }
  });
}

  // --- model.js ---

/**
 * Frontend domain definitions, initial topology, and validated local persistence.
 * Keeps UI state decoupled from hardcoded rendering logic and Node-only core internals.
 */

const STORAGE_KEY = "uao.dashboard.demo.v1";

const VIEWBOX = Object.freeze({
  width: 1000,
  height: 550,
});

const EXECUTION_MODES = Object.freeze({
  local_simulation: {
    id: "local_simulation",
    label: "Local simulation",
    tone: "warn",
    simulated: true,
  },
  connected: {
    id: "connected",
    label: "Connected",
    tone: "good",
    simulated: false,
  },
  disconnected: {
    id: "disconnected",
    label: "Disconnected",
    tone: "bad",
    simulated: false,
  },
  read_only: {
    id: "read_only",
    label: "Read-only",
    tone: "muted",
    simulated: false,
  },
});

const AGENT_STATUSES = Object.freeze([
  "Waiting",
  "Ready",
  "Working",
  "Reporting",
  "Pausing",
  "Paused",
  "Stopping",
  "Stopped",
  "Completed",
  "Failed",
  "Blocked",
]);

const PLAYBACK_SPEEDS = Object.freeze([0.5, 1, 2, 4]);
const DEFAULT_PLAYBACK_SPEED = 1;

/**
 * Initial five agents matching the approved UAO network prototype.
 * Capabilities explicitly separate communication routes from task, file, tool, and policy rights.
 */
const INITIAL_AGENTS = Object.freeze([
  Object.freeze({
    id: "orchestrator",
    name: "Orchestrator",
    role: "Main agent · routing & policy",
    coreRole: "orchestrator",
    model: "Mock / coordinator",
    task: "Coordinate the settings panel",
    desc: "Assigns tasks and collects results. Every subagent can send information to and receive instructions from the orchestrator.",
    x: 390,
    y: 32,
    w: 220,
    h: 88,
    icon: "hub",
    capabilities: Object.freeze({
      communication: "Required bidirectional channels with all subagents",
      taskAuthority: "Distributes tasks within authorized policies",
      fileRead: "Scoped read only (not granted by routes)",
      fileWrite: "Denied by default",
      toolExecution: "Policy-gated only",
      policyModification: "Simulated UI editor only (backend-owned in live mode)",
    }),
  }),
  Object.freeze({
    id: "design",
    name: "Designer",
    role: "UI specification",
    coreRole: "worker",
    model: "Mock / design",
    task: "Define layout and components",
    desc: "Sends design specifications to the frontend. Does not accept direct requests from frontend or backend; the reviewer can exchange findings with it.",
    x: 72,
    y: 230,
    w: 208,
    h: 88,
    icon: "design",
    capabilities: Object.freeze({
      communication: "Routes governed by directed policy",
      taskAuthority: "None",
      fileRead: "UI specification scope",
      fileWrite: "Denied by default",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "frontend",
    name: "Frontend",
    role: "Interface implementation",
    coreRole: "worker",
    model: "Mock / frontend",
    task: "Implement the settings form",
    desc: "Receives the design and API contract. Cannot directly instruct the designer or backend. Reports work to the orchestrator.",
    x: 396,
    y: 230,
    w: 208,
    h: 88,
    icon: "code",
    capabilities: Object.freeze({
      communication: "Routes governed by directed policy",
      taskAuthority: "None",
      fileRead: "Frontend source scope",
      fileWrite: "Frontend files only (separate from routes)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "backend",
    name: "Backend",
    role: "API implementation",
    coreRole: "worker",
    model: "Mock / backend",
    task: "Define settings API",
    desc: "Sends the API contract to the frontend. Receives instructions from the orchestrator and exchanges findings with the reviewer.",
    x: 720,
    y: 230,
    w: 208,
    h: 88,
    icon: "database",
    capabilities: Object.freeze({
      communication: "Routes governed by directed policy",
      taskAuthority: "None",
      fileRead: "API contract & service scope",
      fileWrite: "Service files only (separate from routes)",
      toolExecution: "Denied by default",
      policyModification: "Denied",
    }),
  }),
  Object.freeze({
    id: "review",
    name: "Bug reviewer",
    role: "QA · findings broadcast",
    coreRole: "worker",
    model: "Mock / QA",
    task: "Find and report defects",
    desc: "Can exchange information with every agent. Findings are delivered only along authorized channels; this does not grant write or command permissions.",
    x: 396,
    y: 430,
    w: 208,
    h: 88,
    icon: "check",
    capabilities: Object.freeze({
      communication: "Bidirectional findings channels (policy-checked per target)",
      taskAuthority: "None — cannot issue commands",
      fileRead: "Read-only inspection scope",
      fileWrite: "Denied",
      toolExecution: "Denied",
      policyModification: "Denied",
    }),
  }),
]);

const AGENT_ICONS = Object.freeze({
  hub: "M3 3h7v7H3z M14 14h7v7h-7z M6.5 10v7.5H14 M10 6.5h7.5V14",
  design: "M3 4h18v16H3z M3 9h18 M9 9v11",
  code: "M9 5 3 12l6 7 M15 5l6 7-6 7 M13 4l-2 16",
  database:
    "M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6 M4 12c0 4 16 4 16 0",
  check: "M4 3h16v18H4z M8 12l3 3 6-7",
});

/**
 * Canonical unordered pair definitions so every pair of agents has a stable ID,
 * canonical endpoint order (agentA, agentB), and optional default label.
 */
const PAIR_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: "od",
    agentA: "orchestrator",
    agentB: "design",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "of",
    agentA: "orchestrator",
    agentB: "frontend",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "ob",
    agentA: "orchestrator",
    agentB: "backend",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "or",
    agentA: "orchestrator",
    agentB: "review",
    peer: false,
    required: true,
    label: "",
  }),
  Object.freeze({
    id: "df",
    agentA: "design",
    agentB: "frontend",
    peer: true,
    required: false,
    label: "UI spec",
  }),
  Object.freeze({
    id: "bf",
    agentA: "backend",
    agentB: "frontend",
    peer: true,
    required: false,
    label: "API contract",
  }),
  Object.freeze({
    id: "rd",
    agentA: "review",
    agentB: "design",
    peer: true,
    required: false,
    label: "",
  }),
  Object.freeze({
    id: "rf",
    agentA: "review",
    agentB: "frontend",
    peer: true,
    required: false,
    label: "",
  }),
  Object.freeze({
    id: "rb",
    agentA: "review",
    agentB: "backend",
    peer: true,
    required: false,
    label: "",
  }),
  Object.freeze({
    id: "db",
    agentA: "design",
    agentB: "backend",
    peer: true,
    required: false,
    label: "Direct peer",
  }),
]);

/**
 * Initial 16 directed permissions:
 * 4 orchestrator bidirectional pairs (8) + 2 unidirectional peer routes (2) + 3 bidirectional peer pairs (6).
 */
const INITIAL_DIRECTED_ROUTES = Object.freeze([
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

function routeKey(from, to) {
  return `${from}->${to}`;
}

function getPairDefinition(agentId1, agentId2) {
  return (
    PAIR_DEFINITIONS.find(
      (p) =>
        (p.agentA === agentId1 && p.agentB === agentId2) ||
        (p.agentA === agentId2 && p.agentB === agentId1)
    ) || null
  );
}

function getPairById(connectionId) {
  return PAIR_DEFINITIONS.find((p) => p.id === connectionId) || null;
}

function getDefaultNodePositions() {
  const positions = {};
  for (const agent of INITIAL_AGENTS) {
    positions[agent.id] = { x: agent.x, y: agent.y };
  }
  return positions;
}

/**
 * Reads and strictly validates non-sensitive local demo preferences.
 * Never stores credentials, secrets, or backend authorization proofs.
 */
function loadLocalState(storage) {
  if (!storage || typeof storage.getItem !== "function") return null;
  let raw = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "string" || raw.length > 16384) return null;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const validAgentIds = new Set(INITIAL_AGENTS.map((a) => a.id));
  const result = {};

  if (Array.isArray(parsed.routes)) {
    const cleanRoutes = [];
    for (const item of parsed.routes) {
      if (typeof item !== "string") continue;
      const parts = item.split("->");
      if (parts.length !== 2) continue;
      const [from, to] = parts;
      if (
        !validAgentIds.has(from) ||
        !validAgentIds.has(to) ||
        from === to
      ) {
        continue;
      }
      cleanRoutes.push(item);
    }
    result.routes = cleanRoutes;
  }

  if (
    typeof parsed.zoom === "number" &&
    Number.isFinite(parsed.zoom) &&
    parsed.zoom >= 0.1 &&
    parsed.zoom <= 2.5
  ) {
    result.zoom = Math.round(parsed.zoom * 100) / 100;
  }

  if (
    parsed.filterMode === "all" ||
    parsed.filterMode === "active" ||
    parsed.filterMode === "recent"
  ) {
    result.filterMode = parsed.filterMode;
  }

  if (
    typeof parsed.playbackSpeed === "number" &&
    PLAYBACK_SPEEDS.includes(parsed.playbackSpeed)
  ) {
    result.playbackSpeed = parsed.playbackSpeed;
  }

  if (
    parsed.nodePositions &&
    typeof parsed.nodePositions === "object" &&
    !Array.isArray(parsed.nodePositions)
  ) {
    const cleanPositions = {};
    for (const agent of INITIAL_AGENTS) {
      const pos = parsed.nodePositions[agent.id];
      if (
        pos &&
        typeof pos === "object" &&
        typeof pos.x === "number" &&
        typeof pos.y === "number" &&
        Number.isFinite(pos.x) &&
        Number.isFinite(pos.y) &&
        pos.x >= -50000 &&
        pos.x <= 50000 &&
        pos.y >= -50000 &&
        pos.y <= 50000
      ) {
        cleanPositions[agent.id] = { x: Math.round(pos.x), y: Math.round(pos.y) };
      }
    }
    if (Object.keys(cleanPositions).length === INITIAL_AGENTS.length) {
      result.nodePositions = cleanPositions;
    }
  }

  return result;
}

function saveLocalState(storage, state) {
  if (!storage || typeof storage.setItem !== "function") return;
  try {
    const payload = {
      routes: Array.isArray(state.routes) ? state.routes : undefined,
      zoom: typeof state.zoom === "number" ? state.zoom : undefined,
      filterMode: state.filterMode,
      playbackSpeed: PLAYBACK_SPEEDS.includes(state.playbackSpeed)
        ? state.playbackSpeed
        : undefined,
      nodePositions: state.nodePositions,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

function clearLocalState(storage) {
  if (!storage || typeof storage.removeItem !== "function") return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}

  // --- graph-layout.js ---

/**
 * Pure camera mathematics and hierarchical graph layout algorithms.
 *
 * Strictly separates visual layout metadata from runtime delegation authority
 * and communication permissions. Never mutates policies, grants capabilities,
 * or fabricates runtime delegation.
 */

const WORLD_MIN = -50000;
const WORLD_MAX = 50000;
const CAMERA_PAN_MIN = -60000;
const CAMERA_PAN_MAX = 60000;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.5;
const DEFAULT_ORIENTATION = "lr";
const VALID_ORIENTATIONS = Object.freeze(["lr", "tb"]);

const DEFAULT_NODE_W = 208;
const DEFAULT_NODE_H = 88;

/**
 * Presentation-only visual hierarchy hints for the built-in example team.
 * Level 0: Orchestrator
 * Level 1: Designer, Frontend, Bug reviewer
 * Level 2: Backend
 *
 * This metadata is strictly for visual layout arrangement and does not imply
 * or modify runtime delegation provenance or communication permissions.
 */
const EXAMPLE_VISUAL_HIERARCHY = Object.freeze({
  orchestrator: Object.freeze({ visualParent: null, order: 0 }),
  design: Object.freeze({ visualParent: "orchestrator", order: 0 }),
  frontend: Object.freeze({ visualParent: "orchestrator", order: 1 }),
  review: Object.freeze({ visualParent: "orchestrator", order: 2 }),
  backend: Object.freeze({ visualParent: "frontend", order: 0 }),
});

function clampFinite(value, min, max, fallback = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function clampWorldCoord(value, fallback = 0) {
  return Math.round(clampFinite(value, WORLD_MIN, WORLD_MAX, fallback));
}

function clampZoom(zoom, fallback = 1) {
  const safe = clampFinite(zoom, MIN_ZOOM, MAX_ZOOM, fallback);
  return Math.round(safe * 100) / 100;
}

function normalizeCamera(camera, fallback = { x: 0, y: 0, zoom: 1 }) {
  const base = fallback || { x: 0, y: 0, zoom: 1 };
  const x = clampFinite(camera?.x, CAMERA_PAN_MIN, CAMERA_PAN_MAX, base.x);
  const y = clampFinite(camera?.y, CAMERA_PAN_MIN, CAMERA_PAN_MAX, base.y);
  const zoom = clampZoom(camera?.zoom, base.zoom);
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    zoom,
  };
}

/**
 * Converts a world coordinate into viewport-local CSS pixels.
 */
function worldToScreen(worldX, worldY, camera) {
  const cam = normalizeCamera(camera);
  return {
    x: (worldX - cam.x) * cam.zoom,
    y: (worldY - cam.y) * cam.zoom,
  };
}

/**
 * Converts viewport-local CSS pixels into world coordinates.
 */
function screenToWorld(screenX, screenY, camera) {
  const cam = normalizeCamera(camera);
  return {
    x: cam.x + screenX / cam.zoom,
    y: cam.y + screenY / cam.zoom,
  };
}

/**
 * Returns the SVG viewBox corresponding to `camera` and viewport CSS pixel size.
 * Keeps 1 world unit = `camera.zoom` CSS pixels so native browser zoom scales
 * graph content proportionally rather than shrinking it.
 */
function computeCameraViewBox(camera, viewportWidth, viewportHeight) {
  const cam = normalizeCamera(camera);
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1000;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 550;
  return {
    x: cam.x,
    y: cam.y,
    width: vw / cam.zoom,
    height: vh / cam.zoom,
  };
}

/**
 * Computes a new camera zoomed to `nextZoom` while keeping the world point
 * under `(anchorScreenX, anchorScreenY)` stationary on screen.
 */
function zoomCameraAtPoint(camera, nextZoom, anchorScreenX, anchorScreenY) {
  const current = normalizeCamera(camera);
  const clamped = clampZoom(nextZoom, current.zoom);
  const sx = Number.isFinite(anchorScreenX) ? anchorScreenX : 0;
  const sy = Number.isFinite(anchorScreenY) ? anchorScreenY : 0;
  const worldAnchor = screenToWorld(sx, sy, current);
  return normalizeCamera({
    x: worldAnchor.x - sx / clamped,
    y: worldAnchor.y - sy / clamped,
    zoom: clamped,
  });
}

/**
 * Pans camera by a pointer drag delta measured in viewport CSS pixels.
 */
function panCameraByScreenDelta(camera, dxScreen, dyScreen) {
  const current = normalizeCamera(camera);
  const dx = Number.isFinite(dxScreen) ? dxScreen : 0;
  const dy = Number.isFinite(dyScreen) ? dyScreen : 0;
  return normalizeCamera({
    x: current.x - dx / current.zoom,
    y: current.y - dy / current.zoom,
    zoom: current.zoom,
  });
}

/**
 * Computes the union world bounding box for a set of nodes.
 */
function computeNodesBounds(agents, positions) {
  if (!Array.isArray(agents) || agents.length === 0) {
    return null;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const agent of agents) {
    const pos = positions?.[agent.id] || { x: agent.x || 0, y: agent.y || 0 };
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
    const w = Number.isFinite(agent.w) && agent.w > 0 ? agent.w : DEFAULT_NODE_W;
    const h = Number.isFinite(agent.h) && agent.h > 0 ? agent.h : DEFAULT_NODE_H;
    if (pos.x < minX) minX = pos.x;
    if (pos.y < minY) minY = pos.y;
    if (pos.x + w > maxX) maxX = pos.x + w;
    if (pos.y + h > maxY) maxY = pos.y + h;
  }
  if (!Number.isFinite(minX)) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Computes a camera framing all visible nodes with world-space padding.
 * Caps automatic zoom at `maxFitZoom` (default 1.0) so small teams never blow up.
 */
function computeFitCamera(
  agents,
  positions,
  viewportWidth,
  viewportHeight,
  options = {}
) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1000;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 550;
  const requestedPad = Number.isFinite(options.padding) ? Math.max(0, options.padding) : 48;
  const padding = Math.min(requestedPad, Math.max(16, Math.round(Math.min(vw, vh) * 0.12)));
  const maxFitZoom = Number.isFinite(options.maxFitZoom) ? options.maxFitZoom : 1;

  const bounds = computeNodesBounds(agents, positions);
  if (!bounds) {
    return normalizeCamera({ x: 0, y: 0, zoom: 1 });
  }

  const paddedW = Math.max(1, bounds.width + padding * 2);
  const paddedH = Math.max(1, bounds.height + padding * 2);
  const rawZoom = Math.min(vw / paddedW, vh / paddedH, maxFitZoom);
  // Floor to 2 decimals when zooming out so rounding never clips outer node edges.
  const zoom = clampZoom(Math.floor(rawZoom * 100) / 100, 1);

  const visibleWorldW = vw / zoom;
  const visibleWorldH = vh / zoom;
  return normalizeCamera({
    x: bounds.centerX - visibleWorldW / 2,
    y: bounds.centerY - visibleWorldH / 2,
    zoom,
  });
}

/**
 * Resets zoom to 100% anchored at the current viewport center.
 */
function computeResetZoomCamera(camera, viewportWidth, viewportHeight) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1000;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 550;
  return zoomCameraAtPoint(camera, 1, vw / 2, vh / 2);
}

/**
 * Resolves presentation parents for hierarchical layout.
 *
 * Priority:
 * 1. Real authoritative delegation metadata (`delegationParents` map or `agent.delegationParentId(s)`).
 * 2. Explicit presentation-only layout hints (`visualHierarchy`, defaulting to `EXAMPLE_VISUAL_HIERARCHY`
 *    when enabled and applicable).
 * 3. Deterministic visual fallback: if an orchestrator exists, workers without explicit parents sit at
 *    level 1 below the orchestrator; otherwise nodes remain independent roots.
 *
 * Never inspects communication permissions or directed routes.
 */
function resolveLayoutParents(agents, options = {}) {
  const ids = new Set(agents.map((a) => a.id));
  const orchestrator = agents.find((a) => a.coreRole === "orchestrator" || a.id === "orchestrator");
  const delegationParents = options.delegationParents || null;
  const useExampleHints = options.useExampleVisualHints !== false;
  const visualHints = options.visualHierarchy ?? (useExampleHints ? EXAMPLE_VISUAL_HIERARCHY : null);
  const allowOrchestratorFallback = options.fallbackToOrchestrator !== false;

  const parentMap = new Map();
  const orderMap = new Map();

  agents.forEach((agent, index) => {
    orderMap.set(agent.id, index);

    // 1. Authoritative delegation metadata when explicitly provided.
    let rawParents = null;
    if (delegationParents && Object.hasOwn(delegationParents, agent.id)) {
      rawParents = delegationParents[agent.id];
    } else if (agent.delegationParentIds !== undefined) {
      rawParents = agent.delegationParentIds;
    } else if (agent.delegationParentId !== undefined) {
      rawParents = agent.delegationParentId;
    }

    if (rawParents !== null && rawParents !== undefined) {
      const list = (Array.isArray(rawParents) ? rawParents : [rawParents]).filter(
        (pid) => typeof pid === "string" && pid !== agent.id && ids.has(pid)
      );
      parentMap.set(agent.id, Array.from(new Set(list)));
      return;
    }

    // 2. Explicit presentation-only layout hints.
    if (visualHints && Object.hasOwn(visualHints, agent.id)) {
      const hint = visualHints[agent.id];
      if (typeof hint?.order === "number" && Number.isFinite(hint.order)) {
        orderMap.set(agent.id, hint.order);
      }
      const rawHintParents = hint?.visualParents ?? hint?.visualParent;
      const list = (Array.isArray(rawHintParents) ? rawHintParents : rawHintParents ? [rawHintParents] : []).filter(
        (pid) => typeof pid === "string" && pid !== agent.id && ids.has(pid)
      );
      if (list.length > 0) {
        parentMap.set(agent.id, Array.from(new Set(list)));
        return;
      }
      if (rawHintParents === null) {
        parentMap.set(agent.id, []);
        return;
      }
      // Missing hinted parent (e.g., removed node) falls through to fallback below.
    }

    // 3. Deterministic visual fallback (not claiming runtime delegation).
    if (allowOrchestratorFallback && orchestrator && agent.id !== orchestrator.id) {
      parentMap.set(agent.id, [orchestrator.id]);
    } else {
      parentMap.set(agent.id, []);
    }
  });

  return { parentMap, orderMap, orchestratorId: orchestrator?.id || null };
}

/**
 * Computes deterministic, non-overlapping hierarchical coordinates for all agents.
 *
 * Supports:
 * - `"lr"` (left-to-right, default) and `"tb"` (top-to-bottom)
 * - Arbitrary delegation depth
 * - Cycles (broken deterministically without hanging)
 * - Multiple potential parents (topological max-parent-level layering)
 * - Disconnected components / missing hierarchy info
 * - Variable node dimensions
 * - Large graphs
 */
function computeHierarchicalLayout(agents, options = {}) {
  if (!Array.isArray(agents) || agents.length === 0) {
    return {};
  }

  const orientation = options.orientation === "tb" ? "tb" : "lr";
  const originX = Number.isFinite(options.originX) ? options.originX : 40;
  const originY = Number.isFinite(options.originY) ? options.originY : 40;
  const levelGapX = Number.isFinite(options.levelGapX) ? options.levelGapX : 108;
  const siblingGapY = Number.isFinite(options.siblingGapY) ? options.siblingGapY : 48;
  const levelGapY = Number.isFinite(options.levelGapY) ? options.levelGapY : 92;
  const siblingGapX = Number.isFinite(options.siblingGapX) ? options.siblingGapX : 64;
  const componentGap = Number.isFinite(options.componentGap) ? options.componentGap : 84;

  const agentById = new Map(agents.map((a) => [a.id, a]));
  const { parentMap, orderMap, orchestratorId } = resolveLayoutParents(agents, options);

  // Break cycles deterministically on the parent->child directed graph using DFS.
  const childrenMap = new Map(agents.map((a) => [a.id, []]));
  const effectiveParents = new Map(agents.map((a) => [a.id, []]));
  for (const agent of agents) {
    for (const pid of parentMap.get(agent.id) || []) {
      childrenMap.get(pid)?.push(agent.id);
    }
  }

  const visitOrder = [...agents]
    .sort((a, b) => {
      if (a.id === orchestratorId) return -1;
      if (b.id === orchestratorId) return 1;
      const aRoots = (parentMap.get(a.id)?.length || 0) === 0 ? 0 : 1;
      const bRoots = (parentMap.get(b.id)?.length || 0) === 0 ? 0 : 1;
      if (aRoots !== bRoots) return aRoots - bRoots;
      return (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0);
    })
    .map((a) => a.id);

  // Iterative cycle-breaking DFS to support large graphs safely without recursion limits.
  const state = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = done
  for (const startId of visitOrder) {
    if (state.get(startId) === 2) continue;
    const stack = [{ id: startId, childIdx: 0 }];
    state.set(startId, 1);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const kids = childrenMap.get(frame.id) || [];
      if (frame.childIdx < kids.length) {
        const nextId = kids[frame.childIdx++];
        const st = state.get(nextId);
        if (st === 1) {
          // Back-edge creates a cycle; omit it from effectiveParents.
          continue;
        }
        effectiveParents.get(nextId).push(frame.id);
        if (!st) {
          state.set(nextId, 1);
          stack.push({ id: nextId, childIdx: 0 });
        }
      } else {
        state.set(frame.id, 2);
        stack.pop();
      }
    }
  }

  // Compute acyclic topological levels (longest path from roots) via Kahn's algorithm.
  const inDegree = new Map();
  const dagChildren = new Map(agents.map((a) => [a.id, []]));
  for (const agent of agents) {
    const parents = effectiveParents.get(agent.id) || [];
    inDegree.set(agent.id, parents.length);
    for (const pid of parents) {
      dagChildren.get(pid).push(agent.id);
    }
  }

  const levelOf = new Map();
  const queue = [];
  for (const id of visitOrder) {
    if ((inDegree.get(id) || 0) === 0) {
      levelOf.set(id, 0);
      queue.push(id);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currLevel = levelOf.get(curr) || 0;
    for (const childId of dagChildren.get(curr) || []) {
      const prevLevel = levelOf.get(childId) ?? 0;
      if (currLevel + 1 > prevLevel) {
        levelOf.set(childId, currLevel + 1);
      }
      const nextDeg = (inDegree.get(childId) || 1) - 1;
      inDegree.set(childId, nextDeg);
      if (nextDeg === 0) {
        queue.push(childId);
      }
    }
  }

  // Safety fallback in case any node was left without a level.
  for (const agent of agents) {
    if (!levelOf.has(agent.id)) levelOf.set(agent.id, 0);
  }

  // Group into weakly connected components so disconnected agents stay cleanly separated.
  const undirected = new Map(agents.map((a) => [a.id, new Set()]));
  for (const agent of agents) {
    for (const pid of effectiveParents.get(agent.id) || []) {
      undirected.get(agent.id).add(pid);
      undirected.get(pid).add(agent.id);
    }
  }

  const compVisited = new Set();
  const components = [];
  for (const id of visitOrder) {
    if (compVisited.has(id)) continue;
    const comp = [];
    const bfs = [id];
    compVisited.add(id);
    for (let i = 0; i < bfs.length; i++) {
      const curr = bfs[i];
      comp.push(curr);
      for (const nb of undirected.get(curr)) {
        if (!compVisited.has(nb)) {
          compVisited.add(nb);
          bfs.push(nb);
        }
      }
    }
    components.push(comp);
  }

  // Layout each connected component independently and stack components cleanly.
  const positions = {};
  let nextComponentOffset = orientation === "lr" ? originY : originX;

  for (const comp of components) {
    const maxLevel = Math.max(...comp.map((id) => levelOf.get(id) || 0));
    const levels = Array.from({ length: maxLevel + 1 }, () => []);
    for (const id of comp) {
      levels[levelOf.get(id) || 0].push(id);
    }

    // Order each level using parent barycenter + deterministic order tie-breaker.
    const slotIndexById = new Map();
    for (let lvl = 0; lvl <= maxLevel; lvl++) {
      levels[lvl].sort((a, b) => {
        if (lvl > 0) {
          const avgParent = (id) => {
            const ps = effectiveParents.get(id) || [];
            if (ps.length === 0) return Infinity;
            const sum = ps.reduce((acc, pid) => acc + (slotIndexById.get(pid) ?? 0), 0);
            return sum / ps.length;
          };
          const diff = avgParent(a) - avgParent(b);
          if (Math.abs(diff) > 0.001) return diff;
        }
        return (orderMap.get(a) ?? 0) - (orderMap.get(b) ?? 0);
      });
      levels[lvl].forEach((id, idx) => slotIndexById.set(id, idx));
    }

    const getDim = (id) => {
      const ag = agentById.get(id);
      return {
        w: Number.isFinite(ag?.w) && ag.w > 0 ? ag.w : DEFAULT_NODE_W,
        h: Number.isFinite(ag?.h) && ag.h > 0 ? ag.h : DEFAULT_NODE_H,
      };
    };

    if (orientation === "lr") {
      // Compute primary X offset for each level column.
      const colWidths = levels.map((ids) =>
        Math.max(DEFAULT_NODE_W, ...ids.map((id) => getDim(id).w))
      );
      const colX = [];
      let cursorX = originX;
      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        colX.push(cursorX);
        cursorX += colWidths[lvl] + levelGapX;
      }

      // Compute total height of each column so shorter columns center vertically.
      const colHeights = levels.map((ids) => {
        const sumH = ids.reduce((acc, id) => acc + getDim(id).h, 0);
        return sumH + Math.max(0, ids.length - 1) * siblingGapY;
      });
      const maxColHeight = Math.max(...colHeights, DEFAULT_NODE_H);

      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        const ids = levels[lvl];
        let cursorY = nextComponentOffset + Math.round((maxColHeight - colHeights[lvl]) / 2);
        // Align single child column directly with its parent's Y when it fits cleanly.
        if (ids.length === 1 && lvl > 0) {
          const ps = effectiveParents.get(ids[0]) || [];
          const parentYs = ps
            .map((pid) => positions[pid]?.y)
            .filter((val) => typeof val === "number");
          if (parentYs.length > 0) {
            const avgY = Math.round(parentYs.reduce((a, b) => a + b, 0) / parentYs.length);
            if (avgY >= nextComponentOffset && avgY + getDim(ids[0]).h <= nextComponentOffset + maxColHeight) {
              cursorY = avgY;
            }
          }
        }
        for (const id of ids) {
          const dim = getDim(id);
          positions[id] = {
            x: clampWorldCoord(colX[lvl]),
            y: clampWorldCoord(cursorY),
          };
          cursorY += dim.h + siblingGapY;
        }
      }

      nextComponentOffset += maxColHeight + componentGap;
    } else {
      // Top-to-bottom ("tb"): level advances along +Y, siblings spread along +X.
      const rowHeights = levels.map((ids) =>
        Math.max(DEFAULT_NODE_H, ...ids.map((id) => getDim(id).h))
      );
      const rowY = [];
      let cursorY = originY;
      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        rowY.push(cursorY);
        cursorY += rowHeights[lvl] + levelGapY;
      }

      const rowWidths = levels.map((ids) => {
        const sumW = ids.reduce((acc, id) => acc + getDim(id).w, 0);
        return sumW + Math.max(0, ids.length - 1) * siblingGapX;
      });
      const maxRowWidth = Math.max(...rowWidths, DEFAULT_NODE_W);

      for (let lvl = 0; lvl <= maxLevel; lvl++) {
        const ids = levels[lvl];
        let cursorX = nextComponentOffset + Math.round((maxRowWidth - rowWidths[lvl]) / 2);
        if (ids.length === 1 && lvl > 0) {
          const ps = effectiveParents.get(ids[0]) || [];
          const parentCenters = ps
            .map((pid) => {
              const p = positions[pid];
              if (!p) return null;
              return p.x + getDim(pid).w / 2;
            })
            .filter((val) => typeof val === "number");
          if (parentCenters.length > 0) {
            const dim = getDim(ids[0]);
            const targetX = Math.round(
              parentCenters.reduce((a, b) => a + b, 0) / parentCenters.length - dim.w / 2
            );
            if (targetX >= nextComponentOffset && targetX + dim.w <= nextComponentOffset + maxRowWidth) {
              cursorX = targetX;
            }
          }
        }
        for (const id of ids) {
          const dim = getDim(id);
          positions[id] = {
            x: clampWorldCoord(cursorX),
            y: clampWorldCoord(rowY[lvl]),
          };
          cursorX += dim.w + siblingGapX;
        }
      }

      nextComponentOffset += maxRowWidth + componentGap;
    }
  }

  return positions;
}

/**
 * Checks whether `positions` matches the auto-arranged hierarchical layout for `agents`.
 */
function matchesLayoutPositions(positions, expectedPositions, agents) {
  if (!positions || !expectedPositions) return false;
  for (const agent of agents) {
    const a = positions[agent.id];
    const b = expectedPositions[agent.id];
    if (!a || !b) return false;
    if (Math.round(a.x) !== Math.round(b.x) || Math.round(a.y) !== Math.round(b.y)) {
      return false;
    }
  }
  return true;
}

  // --- policy-store.js ---

/**
 * Single source of truth for directed communication permissions,
 * orchestrator-required links, staged edits (Apply / Cancel), and policy revisions.
 */

const REQUIRED_ROUTES = new Set(
  PAIR_DEFINITIONS.filter((p) => p.required).flatMap((p) => [
    routeKey(p.agentA, p.agentB),
    routeKey(p.agentB, p.agentA),
  ])
);

const VALID_AGENT_IDS = new Set(INITIAL_AGENTS.map((a) => a.id));

class PolicyStore {
  /**
   * @param {{ initialRoutes?: readonly string[], agentIds?: readonly string[], simulated?: boolean, clock?: () => string }} [options]
   */
  constructor(options = {}) {
    this._simulated = options.simulated !== false;
    this._clock =
      typeof options.clock === "function"
        ? options.clock
        : () => new Date().toISOString();
    this._agentIds = new Set(
      Array.isArray(options.agentIds) && options.agentIds.length > 0
        ? options.agentIds
        : Array.from(VALID_AGENT_IDS)
    );
    this._allowed = new Set();
    this._staged = new Map();
    this._revision = 1;
    this._revisions = [];
    this._listeners = new Set();

    const seed = Array.isArray(options.initialRoutes)
      ? options.initialRoutes
      : INITIAL_DIRECTED_ROUTES;
    this._loadRoutes(seed);
  }

  _buildPairs() {
    const ids = Array.from(this._agentIds);
    const pairs = [];
    const seen = new Set();

    for (const pair of PAIR_DEFINITIONS) {
      if (this._agentIds.has(pair.agentA) && this._agentIds.has(pair.agentB)) {
        pairs.push(pair);
        seen.add([pair.agentA, pair.agentB].sort().join("|"));
      }
    }

    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i];
        const b = ids[j];
        const sig = [a, b].sort().join("|");
        if (seen.has(sig)) continue;
        seen.add(sig);
        const isOrch = a === "orchestrator" || b === "orchestrator";
        const agentA = a === "orchestrator" ? a : b === "orchestrator" ? b : a;
        const agentB = agentA === a ? b : a;
        pairs.push(
          Object.freeze({
            id: `pair_${agentA}_${agentB}`,
            agentA,
            agentB,
            peer: !isOrch,
            required: isOrch,
            label: "",
          })
        );
      }
    }
    return pairs;
  }

  _findPair(agentId1, agentId2) {
    if (!this._agentIds.has(agentId1) || !this._agentIds.has(agentId2) || agentId1 === agentId2) {
      return null;
    }
    const canonical = getPairDefinition(agentId1, agentId2);
    if (canonical) return canonical;
    return (
      this._buildPairs().find(
        (p) =>
          (p.agentA === agentId1 && p.agentB === agentId2) ||
          (p.agentA === agentId2 && p.agentB === agentId1)
      ) || null
    );
  }

  _findPairById(connectionId) {
    const canonical = getPairById(connectionId);
    if (canonical && this._agentIds.has(canonical.agentA) && this._agentIds.has(canonical.agentB)) {
      return canonical;
    }
    return this._buildPairs().find((p) => p.id === connectionId) || null;
  }

  syncAgents(agentIds, routes = null) {
    this._agentIds = new Set(agentIds);
    this._staged.clear();
    const source = Array.isArray(routes) ? routes : Array.from(this._allowed);
    this._loadRoutes(source);
    this._emit(null);
  }

  _loadRoutes(routes) {
    this._allowed.clear();
    for (const r of routes) {
      if (typeof r !== "string") continue;
      const parts = r.split("->");
      if (parts.length !== 2) continue;
      const [from, to] = parts;
      if (!this._agentIds.has(from) || !this._agentIds.has(to) || from === to) {
        continue;
      }
      this._allowed.add(routeKey(from, to));
    }
    // Always enforce mandatory orchestrator bidirectional routes for active workers.
    if (this._agentIds.has("orchestrator")) {
      for (const id of this._agentIds) {
        if (id !== "orchestrator") {
          this._allowed.add(routeKey("orchestrator", id));
          this._allowed.add(routeKey(id, "orchestrator"));
        }
      }
    }
  }

  get revision() {
    return this._revision;
  }

  get simulated() {
    return this._simulated;
  }

  getRevisions() {
    return this._revisions.slice();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _emit(revisionRecord) {
    for (const listener of this._listeners) {
      try {
        listener(revisionRecord);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  isRequiredRoute(from, to) {
    if (from === to) return false;
    if (!this._agentIds.has(from) || !this._agentIds.has(to)) return false;
    return from === "orchestrator" || to === "orchestrator" || REQUIRED_ROUTES.has(routeKey(from, to));
  }

  isRequiredPair(agentA, agentB) {
    const pair = this._findPair(agentA, agentB);
    return pair ? pair.required : false;
  }

  canSend(from, to) {
    if (from === to) return false;
    return this._allowed.has(routeKey(from, to));
  }

  /**
   * Returns effective staged value (or committed value if unstaged).
   */
  getStagedCanSend(from, to) {
    if (from === to) return false;
    const key = routeKey(from, to);
    if (this._staged.has(key)) {
      return this._staged.get(key);
    }
    return this._allowed.has(key);
  }

  hasPendingChanges() {
    for (const [key, desired] of this._staged.entries()) {
      if (this._allowed.has(key) !== desired) return true;
    }
    return false;
  }

  hasPendingChangesForPair(agentA, agentB) {
    const k1 = routeKey(agentA, agentB);
    const k2 = routeKey(agentB, agentA);
    return (
      (this._staged.has(k1) && this._staged.get(k1) !== this._allowed.has(k1)) ||
      (this._staged.has(k2) && this._staged.get(k2) !== this._allowed.has(k2))
    );
  }

  isRouteStaged(from, to) {
    const key = routeKey(from, to);
    return this._staged.has(key) && this._staged.get(key) !== this._allowed.has(key);
  }

  getPendingChanges() {
    const list = [];
    for (const [key, nextAllowed] of this._staged.entries()) {
      const previousAllowed = this._allowed.has(key);
      if (previousAllowed === nextAllowed) continue;
      const [from, to] = key.split("->");
      list.push({ from, to, previousAllowed, nextAllowed });
    }
    return list;
  }

  /**
   * Stages a directed permission change without committing it yet.
   * Rejects self-routes and disabling required orchestrator routes.
   */
  stageRoute(from, to, allowed) {
    if (from === to || !this._agentIds.has(from) || !this._agentIds.has(to)) {
      return { ok: false, reason: "Invalid agent route." };
    }
    const desired = Boolean(allowed);
    if (!desired && this.isRequiredRoute(from, to)) {
      return {
        ok: false,
        reason: "Orchestrator bidirectional control channels are required in this topology.",
      };
    }
    const key = routeKey(from, to);
    const current = this._allowed.has(key);
    if (desired === current) {
      this._staged.delete(key);
    } else {
      this._staged.set(key, desired);
    }
    this._emit(null);
    return { ok: true };
  }

  /**
   * Stages both directions for a pair at once.
   */
  stagePair(agentA, agentB, aToB, bToA) {
    const r1 = this.stageRoute(agentA, agentB, aToB);
    if (!r1.ok) return r1;
    const r2 = this.stageRoute(agentB, agentA, bToA);
    if (!r2.ok) return r2;
    return { ok: true };
  }

  cancelPending() {
    if (this._staged.size === 0) return false;
    this._staged.clear();
    this._emit(null);
    return true;
  }

  /**
   * Commits all staged changes atomically as a new policy revision.
   */
  applyPending(agentNamesById = {}) {
    const changes = this.getPendingChanges();
    if (changes.length === 0) return null;

    for (const ch of changes) {
      const key = routeKey(ch.from, ch.to);
      if (ch.nextAllowed) {
        this._allowed.add(key);
      } else if (!this.isRequiredRoute(ch.from, ch.to)) {
        this._allowed.delete(key);
      }
    }
    this._staged.clear();
    this._revision += 1;

    const describe = (ch) => {
      const fromLabel = agentNamesById[ch.from] || ch.from;
      const toLabel = agentNamesById[ch.to] || ch.to;
      return `${fromLabel} → ${toLabel} ${ch.nextAllowed ? "allowed" : "denied"}`;
    };
    const summary =
      changes.length === 1
        ? `Policy v${this._revision}: ${describe(changes[0])}.`
        : `Policy v${this._revision}: ${changes.length} directed routes updated (${changes.map(describe).join("; ")}).`;

    const record = Object.freeze({
      revision: this._revision,
      timestamp: this._clock(),
      simulated: this._simulated,
      summary,
      changes: Object.freeze(changes.map((c) => Object.freeze({ ...c }))),
    });
    this._revisions.push(record);
    this._emit(record);
    return record;
  }

  /**
   * Restores the initial 16 directed permissions explicitly (separate from Run Reset).
   */
  resetToDefaults() {
    this._staged.clear();
    const prevRoutes = new Set(this._allowed);
    this._loadRoutes(INITIAL_DIRECTED_ROUTES);

    const changes = [];
    for (const pair of this._buildPairs()) {
      for (const [from, to] of [
        [pair.agentA, pair.agentB],
        [pair.agentB, pair.agentA],
      ]) {
        const key = routeKey(from, to);
        const before = prevRoutes.has(key);
        const after = this._allowed.has(key);
        if (before !== after) {
          changes.push(
            Object.freeze({
              from,
              to,
              previousAllowed: before,
              nextAllowed: after,
            })
          );
        }
      }
    }
    if (changes.length === 0) {
      this._emit(null);
      return null;
    }

    this._revision += 1;
    const record = Object.freeze({
      revision: this._revision,
      timestamp: this._clock(),
      simulated: this._simulated,
      summary: `Policy v${this._revision}: permissions restored to default topology (16 directed routes).`,
      changes: Object.freeze(changes),
    });
    this._revisions.push(record);
    this._emit(record);
    return record;
  }

  exportRoutes() {
    return Array.from(this._allowed).sort();
  }

  getDirectedPermissionCount() {
    return this._allowed.size;
  }

  /**
   * Returns all visible connections (pairs where at least one direction is allowed).
   */
  getVisibleConnections() {
    const connections = [];
    for (const pair of this._buildPairs()) {
      const conn = this.getConnectionForPair(pair.agentA, pair.agentB);
      if (conn && (conn.aToB || conn.bToA)) {
        connections.push(conn);
      }
    }
    return connections;
  }

  /**
   * Returns connection descriptor for a pair, even if currently disconnected (aToB=false, bToA=false).
   */
  getConnectionForPair(agentId1, agentId2) {
    const pair = this._findPair(agentId1, agentId2);
    if (!pair) return null;
    const aToB = this.canSend(pair.agentA, pair.agentB);
    const bToA = this.canSend(pair.agentB, pair.agentA);
    return Object.freeze({
      id: pair.id,
      agentA: pair.agentA,
      agentB: pair.agentB,
      aToB,
      bToA,
      bidirectional: aToB && bToA,
      exists: aToB || bToA,
      peer: pair.peer,
      channelKind: pair.peer ? "peer" : "orchestrator",
      required: pair.required,
      label: pair.label || "",
    });
  }

  getConnectionById(connectionId) {
    const pair = this._findPairById(connectionId);
    if (!pair) return null;
    return this.getConnectionForPair(pair.agentA, pair.agentB);
  }

  /**
   * Returns the connection carrying a directed route if allowed, otherwise null.
   */
  resolveAuthorizedConnection(from, to) {
    if (!this.canSend(from, to)) return null;
    return this.getConnectionForPair(from, to);
  }

  getUnconnectedPairs() {
    const result = [];
    for (const pair of this._buildPairs()) {
      const conn = this.getConnectionForPair(pair.agentA, pair.agentB);
      if (conn && !conn.exists) {
        result.push(conn);
      }
    }
    return result;
  }

  getSendTargets(agentId) {
    return Array.from(this._agentIds).filter(
      (id) => id !== agentId && this.canSend(agentId, id)
    );
  }

  getReceiveSources(agentId) {
    return Array.from(this._agentIds).filter(
      (id) => id !== agentId && this.canSend(id, agentId)
    );
  }
}

  // --- geometry.js ---

/**
 * SVG graph geometry, canonical & unbounded obstacle-aware edge routing,
 * port distribution, label placement, polyline sampling, tangent orientation,
 * and bidirectional lane separation.
 */


const DEFAULT_POS_BY_ID = Object.fromEntries(
  INITIAL_AGENTS.map((a) => [a.id, { x: a.x, y: a.y, w: a.w, h: a.h }])
);

/**
 * Approved legacy routes for the classic DashboardController default layout
 * (only active when all 5 INITIAL_AGENTS are at their exact legacy coordinates).
 */
const CANONICAL_ROUTES = Object.freeze({
  od: Object.freeze({
    points: [
      { x: 430, y: 120 },
      { x: 430, y: 163 },
      { x: 176, y: 163 },
      { x: 176, y: 230 },
    ],
  }),
  of: Object.freeze({
    points: [
      { x: 500, y: 120 },
      { x: 500, y: 230 },
    ],
  }),
  ob: Object.freeze({
    points: [
      { x: 570, y: 120 },
      { x: 570, y: 163 },
      { x: 824, y: 163 },
      { x: 824, y: 230 },
    ],
  }),
  or: Object.freeze({
    points: [
      { x: 610, y: 76 },
      { x: 966, y: 76 },
      { x: 966, y: 474 },
      { x: 604, y: 474 },
    ],
  }),
  df: Object.freeze({
    points: [
      { x: 280, y: 274 },
      { x: 396, y: 274 },
    ],
    labelPos: { x: 338, y: 262 },
  }),
  bf: Object.freeze({
    points: [
      { x: 720, y: 274 },
      { x: 604, y: 274 },
    ],
    labelPos: { x: 662, y: 262 },
  }),
  rd: Object.freeze({
    points: [
      { x: 430, y: 430 },
      { x: 430, y: 374 },
      { x: 176, y: 374 },
      { x: 176, y: 318 },
    ],
  }),
  rf: Object.freeze({
    points: [
      { x: 500, y: 430 },
      { x: 500, y: 318 },
    ],
  }),
  rb: Object.freeze({
    points: [
      { x: 570, y: 430 },
      { x: 570, y: 374 },
      { x: 824, y: 374 },
      { x: 824, y: 318 },
    ],
  }),
  db: Object.freeze({
    points: [
      { x: 226, y: 230 },
      { x: 226, y: 196 },
      { x: 774, y: 196 },
      { x: 774, y: 230 },
    ],
    labelPos: { x: 500, y: 186 },
  }),
});

function isDefaultLayout(nodePositions, agents = INITIAL_AGENTS) {
  if (!nodePositions) return true;
  if (agents.length !== INITIAL_AGENTS.length) return false;
  for (const agent of INITIAL_AGENTS) {
    const pos = nodePositions[agent.id];
    if (!pos) return false;
    if (Math.round(pos.x) !== agent.x || Math.round(pos.y) !== agent.y) {
      return false;
    }
  }
  return true;
}

function positionFree(agent, { x, y }, positions, agents) {
  const w = agent.w || 208;
  const h = agent.h || 88;
  return agents.every((a) => {
    const p = positions[a.id];
    const aw = a.w || 208;
    const ah = a.h || 88;
    return (
      a.id === agent.id ||
      !p ||
      x + w <= p.x ||
      p.x + aw <= x ||
      y + h <= p.y ||
      p.y + ah <= y
    );
  });
}

/**
 * Finds a free non-overlapping world coordinate for a newly added agent without
 * clamping to the legacy 1000x550 viewport. Existing workspace coordinates always
 * take priority.
 */
function availablePosition(agent, positions, agents, orientation = "lr") {
  const others = agents.filter((a) => a.id !== agent.id && positions[a.id]);
  const free = (x, y) => positionFree(agent, { x, y }, positions, others);
  const w = agent.w || 208;
  const h = agent.h || 88;

  if (others.length === 0) {
    return { x: clampWorldCoord(agent.x ?? 40), y: clampWorldCoord(agent.y ?? 40) };
  }

  // Prefer placing new workers cleanly in the level-1 band of the active orientation.
  const orch = others.find((a) => a.coreRole === "orchestrator" || a.id === "orchestrator");
  const candidates = [];

  if (orch) {
    const op = positions[orch.id];
    const ow = orch.w || 220;
    const oh = orch.h || 88;
    const peers = others.filter((a) => a.id !== orch.id);
    if (orientation === "tb") {
      const bandY = op.y + oh + 92;
      const bandPeers = peers.filter((a) => Math.abs(positions[a.id].y - bandY) < 60);
      if (bandPeers.length > 0) {
        const rightMost = Math.max(...bandPeers.map((a) => positions[a.id].x + (a.w || 208)));
        candidates.push({ x: rightMost + 64, y: bandY });
      }
      candidates.push({ x: op.x, y: bandY });
    } else {
      const bandX = op.x + ow + 104;
      const bandPeers = peers.filter((a) => Math.abs(positions[a.id].x - bandX) < 60);
      if (bandPeers.length > 0) {
        const bottomMost = Math.max(...bandPeers.map((a) => positions[a.id].y + (a.h || 88)));
        candidates.push({ x: bandX, y: bottomMost + 40 });
      }
      candidates.push({ x: bandX, y: op.y });
    }
  }

  if (Number.isFinite(agent.x) && Number.isFinite(agent.y)) {
    candidates.push({ x: agent.x, y: agent.y });
  }

  const maxY = Math.max(...others.map((a) => positions[a.id].y + (a.h || 88)));
  const minX = Math.min(...others.map((a) => positions[a.id].x));
  const maxX = Math.max(...others.map((a) => positions[a.id].x + (a.w || 208)));
  const minY = Math.min(...others.map((a) => positions[a.id].y));

  for (const cand of candidates) {
    const cx = clampWorldCoord(cand.x);
    const cy = clampWorldCoord(cand.y);
    if (free(cx, cy)) return { x: cx, y: cy };
  }

  // Deterministic unbounded grid fallback around existing nodes.
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) {
      const cx = clampWorldCoord(
        orientation === "tb" ? minX + col * (w + 48) : maxX + 80 + col * (w + 48)
      );
      const cy = clampWorldCoord(
        orientation === "tb" ? maxY + 64 + row * (h + 40) : minY + row * (h + 40)
      );
      if (free(cx, cy)) return { x: cx, y: cy };
    }
  }

  return { x: clampWorldCoord(maxX + 80), y: clampWorldCoord(maxY + 64) };
}

function getNodeBox(agentId, nodePositions, agentsById = null) {
  const def =
    (agentsById && agentsById[agentId]) ||
    DEFAULT_POS_BY_ID[agentId] || { x: 396, y: 230, w: 208, h: 88 };
  const pos = (nodePositions && nodePositions[agentId]) || def;
  const w = def.w || 208;
  const h = def.h || 88;
  return {
    id: agentId,
    x: pos.x,
    y: pos.y,
    w,
    h,
    cx: pos.x + w / 2,
    cy: pos.y + h / 2,
  };
}

function segmentIntersectsRect(p1, p2, rect, pad = 10) {
  const rx1 = rect.x - pad;
  const ry1 = rect.y - pad;
  const rx2 = rect.x + rect.w + pad;
  const ry2 = rect.y + rect.h + pad;

  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  if (maxX < rx1 || minX > rx2 || maxY < ry1 || minY > ry2) return false;

  if (Math.abs(p1.x - p2.x) < 0.01) {
    return p1.x >= rx1 && p1.x <= rx2 && maxY >= ry1 && minY <= ry2;
  }
  if (Math.abs(p1.y - p2.y) < 0.01) {
    return p1.y >= ry1 && p1.y <= ry2 && maxX >= rx1 && minX <= rx2;
  }
  return true;
}

function pathHitsAnyNode(points, excludeIds, allBoxes, pad = 8) {
  for (const box of allBoxes) {
    if (excludeIds.has(box.id)) continue;
    for (let i = 0; i < points.length - 1; i++) {
      if (segmentIntersectsRect(points[i], points[i + 1], box, pad)) {
        return true;
      }
    }
  }
  return false;
}

function chooseAttachmentSides(a, b) {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const horizGap = dx >= 0 ? b.x - (a.x + a.w) : a.x - (b.x + b.w);
  const vertGap = dy >= 0 ? b.y - (a.y + a.h) : a.y - (b.y + b.h);

  // Prefer side facing a clear horizontal gap when nodes are side-by-side, or vertical gap when stacked.
  if (horizGap > 18 && (vertGap <= 18 || Math.abs(dx) >= Math.abs(dy) * 0.7)) {
    return dx >= 0
      ? { sideA: "right", sideB: "left", axis: "h" }
      : { sideA: "left", sideB: "right", axis: "h" };
  }
  if (vertGap > 18 && (horizGap <= 18 || Math.abs(dy) >= Math.abs(dx) * 0.7)) {
    return dy >= 0
      ? { sideA: "bottom", sideB: "top", axis: "v" }
      : { sideA: "top", sideB: "bottom", axis: "v" };
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sideA: "right", sideB: "left", axis: "h" }
      : { sideA: "left", sideB: "right", axis: "h" };
  }
  return dy >= 0
    ? { sideA: "bottom", sideB: "top", axis: "v" }
    : { sideA: "top", sideB: "bottom", axis: "v" };
}

function portPoint(box, side, fraction, standoff = 2) {
  const insetX = Math.min(20, box.w * 0.2);
  const insetY = Math.min(18, box.h * 0.24);
  if (side === "left") {
    return { x: box.x - standoff, y: box.y + insetY + (box.h - insetY * 2) * fraction };
  }
  if (side === "right") {
    return { x: box.x + box.w + standoff, y: box.y + insetY + (box.h - insetY * 2) * fraction };
  }
  if (side === "top") {
    return { x: box.x + insetX + (box.w - insetX * 2) * fraction, y: box.y - standoff };
  }
  return { x: box.x + insetX + (box.w - insetX * 2) * fraction, y: box.y + box.h + standoff };
}

function dedupePoints(points) {
  const clean = [];
  for (const pt of points) {
    const rounded = {
      x: Math.round(pt.x * 10) / 10,
      y: Math.round(pt.y * 10) / 10,
    };
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(rounded.x - prev.x, rounded.y - prev.y) > 0.5) {
      clean.push(rounded);
    }
  }
  // Remove redundant collinear middle points.
  const simplified = [];
  for (let i = 0; i < clean.length; i++) {
    const prev = simplified[simplified.length - 1];
    const curr = clean[i];
    const next = clean[i + 1];
    if (
      prev &&
      next &&
      ((Math.abs(prev.x - curr.x) < 0.2 && Math.abs(curr.x - next.x) < 0.2) ||
        (Math.abs(prev.y - curr.y) < 0.2 && Math.abs(curr.y - next.y) < 0.2))
    ) {
      continue;
    }
    simplified.push(curr);
  }
  return simplified;
}

function computeLabelPosition(points, placedLabels, allBoxes) {
  if (!points || points.length < 2) return { x: 0, y: 0 };
  // Pick longest clear segment for label readability.
  let bestIdx = 0;
  let bestLen = -1;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    if (len > bestLen) {
      bestLen = len;
      bestIdx = i;
    }
  }
  const p0 = points[bestIdx];
  const p1 = points[bestIdx + 1];
  const horiz = Math.abs(p1.y - p0.y) <= Math.abs(p1.x - p0.x);
  const baseX = (p0.x + p1.x) / 2;
  const baseY = (p0.y + p1.y) / 2;

  const offsets = horiz
    ? [
        { dx: 0, dy: -10 },
        { dx: 0, dy: 16 },
        { dx: 0, dy: -22 },
        { dx: 0, dy: 28 },
      ]
    : [
        { dx: 38, dy: 4 },
        { dx: -38, dy: 4 },
        { dx: 48, dy: 4 },
        { dx: -48, dy: 4 },
      ];

  const collides = (x, y) => {
    const box = { x: x - 34, y: y - 10, w: 68, h: 16 };
    for (const prev of placedLabels) {
      if (
        !(
          box.x + box.w < prev.x ||
          prev.x + prev.w < box.x ||
          box.y + box.h < prev.y ||
          prev.y + prev.h < box.y
        )
      ) {
        return true;
      }
    }
    for (const node of allBoxes) {
      if (
        !(
          box.x + box.w < node.x - 6 ||
          node.x + node.w + 6 < box.x ||
          box.y + box.h < node.y - 6 ||
          node.y + node.h + 6 < box.y
        )
      ) {
        return true;
      }
    }
    return false;
  };

  let chosen = { x: baseX + offsets[0].dx, y: baseY + offsets[0].dy };
  for (const off of offsets) {
    const cx = Math.round((baseX + off.dx) * 10) / 10;
    const cy = Math.round((baseY + off.dy) * 10) / 10;
    if (!collides(cx, cy)) {
      chosen = { x: cx, y: cy };
      break;
    }
  }
  placedLabels.push({ x: chosen.x - 34, y: chosen.y - 9, w: 68, h: 16 });
  return chosen;
}

/**
 * Computes geometry for all visible connections simultaneously so ports fan out
 * cleanly along shared node sides, parallel orthogonal corridors separate,
 * obstacle bypasses stay in unbounded world space, and labels avoid overlaps.
 */
function computeAllConnectionGeometries(
  connections,
  nodePositions,
  agents = INITIAL_AGENTS
) {
  const result = new Map();
  if (!Array.isArray(connections) || connections.length === 0) {
    return result;
  }

  const useCanonical = isDefaultLayout(nodePositions, agents);
  if (useCanonical) {
    let allCanonical = true;
    for (const conn of connections) {
      const canonical = CANONICAL_ROUTES[conn.id];
      if (!canonical) {
        allCanonical = false;
        break;
      }
      const pts = canonical.points.map((p) => ({ x: p.x, y: p.y }));
      result.set(conn.id, {
        points: pts,
        d: polylineToSvgPath(pts),
        labelPos: canonical.labelPos
          ? { ...canonical.labelPos }
          : getPolylineMidpoint(pts),
      });
    }
    if (allCanonical) return result;
    result.clear();
  }

  const agentsById = Object.fromEntries(agents.map((ag) => [ag.id, ag]));
  const allBoxes = agents.map((ag) => getNodeBox(ag.id, nodePositions, agentsById));
  const boxById = Object.fromEntries(allBoxes.map((b) => [b.id, b]));

  const minAllX = Math.min(...allBoxes.map((b) => b.x));
  const maxAllX = Math.max(...allBoxes.map((b) => b.x + b.w));
  const minAllY = Math.min(...allBoxes.map((b) => b.y));
  const maxAllY = Math.max(...allBoxes.map((b) => b.y + b.h));

  // Assign attachment sides and group ports per (node, side) to distribute evenly.
  const metaById = new Map();
  const portGroups = new Map();

  for (const conn of connections) {
    const a = boxById[conn.agentA] || getNodeBox(conn.agentA, nodePositions, agentsById);
    const b = boxById[conn.agentB] || getNodeBox(conn.agentB, nodePositions, agentsById);
    const sides = chooseAttachmentSides(a, b);
    metaById.set(conn.id, { conn, a, b, ...sides });

    const keyA = `${a.id}:${sides.sideA}`;
    const keyB = `${b.id}:${sides.sideB}`;
    if (!portGroups.has(keyA)) portGroups.set(keyA, []);
    if (!portGroups.has(keyB)) portGroups.set(keyB, []);
    portGroups.get(keyA).push({
      connId: conn.id,
      sortKey: sides.sideA === "left" || sides.sideA === "right" ? b.cy : b.cx,
    });
    portGroups.get(keyB).push({
      connId: conn.id,
      sortKey: sides.sideB === "left" || sides.sideB === "right" ? a.cy : a.cx,
    });
  }

  const portFraction = new Map();
  for (const [key, list] of portGroups.entries()) {
    list.sort((u, v) => u.sortKey - v.sortKey || u.connId.localeCompare(v.connId));
    const count = list.length;
    list.forEach((item, idx) => {
      const frac = count === 1 ? 0.5 : (idx + 0.5) / count;
      portFraction.set(`${key}:${item.connId}`, { frac, idx, count });
    });
  }

  const placedLabels = [];
  let bypassLane = 0;

  for (const conn of connections) {
    const meta = metaById.get(conn.id);
    const { a, b, sideA, sideB, axis } = meta;
    const exclude = new Set([a.id, b.id]);

    const infoA = portFraction.get(`${a.id}:${sideA}:${conn.id}`) || { frac: 0.5, idx: 0, count: 1 };
    const infoB = portFraction.get(`${b.id}:${sideB}:${conn.id}`) || { frac: 0.5, idx: 0, count: 1 };

    const start = portPoint(a, sideA, infoA.frac);
    const end = portPoint(b, sideB, infoB.frac);

    const candidates = [];
    const laneOffset = ((infoA.idx - (infoA.count - 1) / 2) || 0) * 12;

    if (axis === "h") {
      const span = end.x - start.x;
      const baseMidX = (start.x + end.x) / 2;
      const clampedOffset = Math.max(-Math.abs(span) * 0.25, Math.min(Math.abs(span) * 0.25, laneOffset));
      const midX = baseMidX + clampedOffset;
      candidates.push([
        start,
        { x: midX, y: start.y },
        { x: midX, y: end.y },
        end,
      ]);
    } else {
      const span = end.y - start.y;
      const baseMidY = (start.y + end.y) / 2;
      const clampedOffset = Math.max(-Math.abs(span) * 0.25, Math.min(Math.abs(span) * 0.25, laneOffset));
      const midY = baseMidY + clampedOffset;
      candidates.push([
        start,
        { x: start.x, y: midY },
        { x: end.x, y: midY },
        end,
      ]);
    }

    // Unbounded obstacle-aware corridor bypasses (local first, then outer perimeter).
    const stagger = (bypassLane % 4) * 14;
    const localTopY = Math.min(a.y, b.y) - 34 - stagger;
    const localBotY = Math.max(a.y + a.h, b.y + b.h) + 34 + stagger;
    const localRightX = Math.max(a.x + a.w, b.x + b.w) + 38 + stagger;
    const localLeftX = Math.min(a.x, b.x) - 38 - stagger;

    const topA = portPoint(a, "top", infoA.frac);
    const topB = portPoint(b, "top", infoB.frac);
    const botA = portPoint(a, "bottom", infoA.frac);
    const botB = portPoint(b, "bottom", infoB.frac);
    const rightA = portPoint(a, "right", infoA.frac);
    const rightB = portPoint(b, "right", infoB.frac);
    const leftA = portPoint(a, "left", infoA.frac);
    const leftB = portPoint(b, "left", infoB.frac);

    candidates.push(
      [topA, { x: topA.x, y: localTopY }, { x: topB.x, y: localTopY }, topB],
      [botA, { x: botA.x, y: localBotY }, { x: botB.x, y: localBotY }, botB],
      [rightA, { x: localRightX, y: rightA.y }, { x: localRightX, y: rightB.y }, rightB],
      [leftA, { x: localLeftX, y: leftA.y }, { x: localLeftX, y: leftB.y }, leftB],
      [topA, { x: topA.x, y: minAllY - 40 - stagger }, { x: topB.x, y: minAllY - 40 - stagger }, topB],
      [botA, { x: botA.x, y: maxAllY + 40 + stagger }, { x: botB.x, y: maxAllY + 40 + stagger }, botB],
      [rightA, { x: maxAllX + 44 + stagger, y: rightA.y }, { x: maxAllX + 44 + stagger, y: rightB.y }, rightB],
      [leftA, { x: minAllX - 44 - stagger, y: leftA.y }, { x: minAllX - 44 - stagger, y: leftB.y }, leftB]
    );

    let chosen = candidates[0];
    let usedBypass = false;
    for (let i = 0; i < candidates.length; i++) {
      if (!pathHitsAnyNode(candidates[i], exclude, allBoxes, 8)) {
        chosen = candidates[i];
        usedBypass = i > 0;
        break;
      }
    }
    if (usedBypass) bypassLane += 1;

    const clean = dedupePoints(chosen);
    const labelPos = conn.label
      ? computeLabelPosition(clean, placedLabels, allBoxes)
      : getPolylineMidpoint(clean);

    result.set(conn.id, {
      points: clean,
      d: polylineToSvgPath(clean),
      labelPos,
    });
  }

  return result;
}

/**
 * Computes clean orthogonal waypoints for a single connection.
 * Preserves canonical legacy routes for DashboardController's default layout
 * and dynamically routes around obstacles in unbounded world coordinates otherwise.
 */
function computeConnectionGeometry(
  connection,
  nodePositions,
  agents = INITIAL_AGENTS
) {
  const map = computeAllConnectionGeometries([connection], nodePositions, agents);
  return map.get(connection.id);
}

function polylineToSvgPath(points) {
  if (!points || points.length === 0) return "";
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L${points[i].x} ${points[i].y}`;
  }
  return d;
}

function reversePolyline(points) {
  const out = [];
  for (let i = points.length - 1; i >= 0; i--) {
    out.push({ x: points[i].x, y: points[i].y });
  }
  return out;
}

/**
 * Offsets a directed polyline to its right-hand side by `offsetPx`.
 * Opposite-direction messages on a bidirectional link occupy cleanly separated visual lanes.
 */
function offsetPolyline(points, offsetPx) {
  if (!offsetPx || Math.abs(offsetPx) < 0.01 || points.length < 2) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const segNormals = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy) || 1;
    segNormals.push({ nx: -dy / len, ny: dx / len });
  }

  const result = [];
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (i === 0) {
      const n = segNormals[0];
      result.push({ x: pt.x + n.nx * offsetPx, y: pt.y + n.ny * offsetPx });
    } else if (i === points.length - 1) {
      const n = segNormals[segNormals.length - 1];
      result.push({ x: pt.x + n.nx * offsetPx, y: pt.y + n.ny * offsetPx });
    } else {
      const n1 = segNormals[i - 1];
      const n2 = segNormals[i];
      const bx = n1.nx + n2.nx;
      const by = n1.ny + n2.ny;
      const blen = Math.hypot(bx, by);
      if (blen < 0.001) {
        result.push({ x: pt.x + n1.nx * offsetPx, y: pt.y + n1.ny * offsetPx });
      } else {
        const ux = bx / blen;
        const uy = by / blen;
        const dot = Math.max(0.45, ux * n1.nx + uy * n1.ny);
        const scale =
          Math.min(Math.abs(offsetPx) * 1.6, Math.abs(offsetPx) / dot) *
          Math.sign(offsetPx);
        result.push({ x: pt.x + ux * scale, y: pt.y + uy * scale });
      }
    }
  }
  return result;
}

function measurePolyline(points) {
  const cumulative = [0];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const segLen = Math.hypot(
      points[i + 1].x - points[i].x,
      points[i + 1].y - points[i].y
    );
    total += segLen;
    cumulative.push(total);
  }
  return { total, cumulative };
}

/**
 * Samples position, unit tangent, and rotation angle (degrees) at `distance` along `points`.
 */
function samplePolyline(points, distance) {
  if (points.length === 0) {
    return { x: 0, y: 0, tx: 1, ty: 0, angleDeg: 0 };
  }
  if (points.length === 1) {
    return { x: points[0].x, y: points[0].y, tx: 1, ty: 0, angleDeg: 0 };
  }

  const { total, cumulative } = measurePolyline(points);
  const clamped = Math.max(0, Math.min(total, distance));

  let segIdx = 0;
  for (let i = 0; i < points.length - 1; i++) {
    if (clamped <= cumulative[i + 1] || i === points.length - 2) {
      segIdx = i;
      break;
    }
  }

  const p0 = points[segIdx];
  const p1 = points[segIdx + 1];
  const segLen = cumulative[segIdx + 1] - cumulative[segIdx];
  const localT = segLen > 0.0001 ? (clamped - cumulative[segIdx]) / segLen : 0;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;

  return {
    x: p0.x + dx * localT,
    y: p0.y + dy * localT,
    tx,
    ty,
    angleDeg: (Math.atan2(ty, tx) * 180) / Math.PI,
  };
}

/**
 * Extracts a sub-polyline trailing behind `endDist` of length `tailLength`.
 */
function slicePolylineTail(points, endDist, tailLength) {
  if (points.length < 2) return [];
  const { total, cumulative } = measurePolyline(points);
  const toDist = Math.max(0, Math.min(total, endDist));
  const fromDist = Math.max(0, toDist - Math.max(0, tailLength));
  if (toDist - fromDist < 0.5) return [];

  const startSample = samplePolyline(points, fromDist);
  const endSample = samplePolyline(points, toDist);
  const slice = [{ x: startSample.x, y: startSample.y }];

  for (let i = 1; i < points.length - 1; i++) {
    if (cumulative[i] > fromDist + 0.25 && cumulative[i] < toDist - 0.25) {
      slice.push({ x: points[i].x, y: points[i].y });
    }
  }

  slice.push({ x: endSample.x, y: endSample.y });
  return slice;
}

function getPolylineMidpoint(points) {
  if (!points || points.length === 0) return { x: 0, y: 0 };
  const { total } = measurePolyline(points);
  const mid = samplePolyline(points, total / 2);
  return { x: Math.round(mid.x * 10) / 10, y: Math.round(mid.y * 10) / 10 };
}

/**
 * Computes a readable visual animation duration (2200-3900 ms at 1x) scaled gently
 * by connection length. Represents visual communication clarity only.
 */
function computeAnimationDurationMs(lengthPx) {
  const safeLen = Number.isFinite(lengthPx) && lengthPx > 0 ? lengthPx : 250;
  const raw = Math.round(1950 + safeLen * 1.8);
  return Math.max(2200, Math.min(3900, raw));
}

  // --- animator.js ---

/**
 * Concurrent SVG message animator.
 *
 * Renders an independent token (dot + trailing line + tangent-oriented arrowhead)
 * for every active in-transit message, with separated opposing lanes on bidirectional
 * connections, high-volume batch counters, pause/resume preservation, immediate
 * cancellation on policy revocation or reset, and prefers-reduced-motion fallback.
 */

const BIDIRECTIONAL_LANE_OFFSET_PX = 5.5;
const SAME_LANE_SPREAD_PX = 3.2;
const TAIL_LENGTH_PX = 34;
const HEAD_LEAD_PX = 5.5;
const MAX_TOKENS_PER_LANE = 4;
const MAX_TOTAL_TOKENS = 20;

class MessageAnimator {
  /**
   * @param {{
   *   layerEl: SVGElement,
   *   documentObj?: Document,
   *   getRouteGeometry: (connectionId: string) => { points: Array<{x:number,y:number}>, bidirectional: boolean, agentA: string, agentB: string } | null,
   *   onMessageComplete: (messageId: string) => void,
   *   requestFrame?: (cb: (ts: number) => void) => number,
   *   cancelFrame?: (id: number) => void,
   *   reducedMotion?: () => boolean,
   * }} options
   */
  constructor(options) {
    this._layerEl = options.layerEl;
    this._doc = options.documentObj || options.layerEl.ownerDocument || document;
    this._getRouteGeometry = options.getRouteGeometry;
    this._onMessageComplete = options.onMessageComplete;
    this._requestFrame =
      options.requestFrame || ((cb) => requestAnimationFrame(cb));
    this._cancelFrame =
      options.cancelFrame || ((id) => cancelAnimationFrame(id));
    this._reducedMotion = options.reducedMotion || (() => false);

    this._tokens = new Map(); // msgId -> token state
    this._badges = new Map(); // connectionId -> SVGElement
    this._paused = false;
    this._speed = 1;
    this._rafId = null;
    this._lastTs = null;
    this._disposed = false;
  }

  get activeCount() {
    return this._tokens.size;
  }

  get paused() {
    return this._paused;
  }

  getSpeed() {
    return this._speed;
  }

  /**
   * Updates playback speed multiplier without resetting any in-transit token progress.
   */
  setSpeed(speed) {
    if (typeof speed === "number" && Number.isFinite(speed) && speed > 0) {
      this._speed = speed;
    }
  }

  /**
   * Synchronizes the animator with the current snapshot's `inTransitMessages`.
   * Never resets existing in-transit animations when selection or unrelated state changes.
   */
  syncMessages(messages, isPaused) {
    if (this._disposed) return;

    this._paused = Boolean(isPaused);
    const incomingIds = new Set(messages.map((m) => m.id));

    // Remove cancelled or already-completed tokens immediately.
    for (const [id, entry] of Array.from(this._tokens.entries())) {
      if (!incomingIds.has(id)) {
        this._removeTokenDom(entry);
        this._tokens.delete(id);
      }
    }

    // Count existing tokens per directed lane so we can assign stable sub-lane slots and batch overflow.
    const laneCounts = new Map();
    for (const entry of this._tokens.values()) {
      const lk = `${entry.connectionId}:${entry.from}->${entry.to}`;
      laneCounts.set(lk, (laneCounts.get(lk) || 0) + 1);
    }

    let visibleCount = Array.from(this._tokens.values()).filter(
      (t) => !t.batched
    ).length;

    for (const msg of messages) {
      if (this._tokens.has(msg.id)) continue;

      const laneKey = `${msg.connectionId}:${msg.from}->${msg.to}`;
      const slotIndex = laneCounts.get(laneKey) || 0;
      laneCounts.set(laneKey, slotIndex + 1);

      const batched =
        this._reducedMotion() ||
        slotIndex >= MAX_TOKENS_PER_LANE ||
        visibleCount >= MAX_TOTAL_TOKENS;

      const geom = this._getRouteGeometry(msg.connectionId);
      let computedDuration = msg.durationMs || 2600;
      if (this._reducedMotion()) {
        computedDuration = Math.min(computedDuration, 360);
      } else if (!msg.customDuration && geom && geom.points && geom.points.length >= 2) {
        const { total } = measurePolyline(geom.points);
        computedDuration = computeAnimationDurationMs(total);
      }

      const entry = {
        id: msg.id,
        connectionId: msg.connectionId,
        from: msg.from,
        to: msg.to,
        kind: msg.kind || "standard",
        findingId: msg.findingId,
        reuse: msg.reuse,
        durationMs: Math.max(120, computedDuration),
        elapsedMs: 0,
        slotIndex,
        batched,
        groupEl: null,
        tailEl: null,
        dotEl: null,
        headEl: null,
      };

      if (!batched) {
        visibleCount += 1;
        this._createTokenDom(entry);
      }

      this._tokens.set(msg.id, entry);
      this._updateTokenGeometry(entry);
    }

    this._renderBadges();

    if (this._hasRunnableTokens()) {
      this._ensureLoop();
    } else {
      this._stopLoop();
    }
  }

  _isTokenRunnable(entry) {
    if (!this._paused) return true;
    return entry.kind === "continuity" || entry.kind === "lifecycle";
  }

  _hasRunnableTokens() {
    for (const entry of this._tokens.values()) {
      if (this._isTokenRunnable(entry)) return true;
    }
    return false;
  }

  /**
   * Re-projects all active tokens after nodes are dragged or paths recalculated.
   */
  refreshGeometry() {
    for (const entry of this._tokens.values()) {
      this._updateTokenGeometry(entry);
    }
    this._renderBadges();
  }

  /**
   * Cancels all active tokens and stops the animation loop cleanly.
   */
  clear() {
    this._stopLoop();
    for (const entry of this._tokens.values()) {
      this._removeTokenDom(entry);
    }
    this._tokens.clear();
    for (const badge of this._badges.values()) {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }
    this._badges.clear();
  }

  dispose() {
    this._disposed = true;
    this.clear();
  }

  /**
   * Advances simulation animation by `dtMs` synchronously (used by rAF and deterministic tests).
   * Scales elapsed progression by the active playback speed while preserving token progress.
   */
  tick(dtMs) {
    if (this._disposed || this._tokens.size === 0) return;

    const baseStepMs = Math.max(0, Math.min(dtMs, 64));
    const scaledStepMs = baseStepMs * this._speed;
    const completedIds = [];

    for (const entry of this._tokens.values()) {
      if (!this._isTokenRunnable(entry)) continue;
      entry.elapsedMs += scaledStepMs;
      if (entry.elapsedMs >= entry.durationMs) {
        completedIds.push(entry.id);
      } else {
        this._updateTokenGeometry(entry);
      }
    }

    for (const id of completedIds) {
      const entry = this._tokens.get(id);
      if (entry) {
        this._removeTokenDom(entry);
        this._tokens.delete(id);
      }
      this._onMessageComplete(id);
    }

    if (completedIds.length > 0) {
      this._renderBadges();
    }

    if (!this._hasRunnableTokens()) {
      this._stopLoop();
    }
  }

  _ensureLoop() {
    if (this._rafId !== null || this._disposed) return;
    this._lastTs = null;
    const step = (ts) => {
      if (this._disposed || !this._hasRunnableTokens()) {
        this._rafId = null;
        this._lastTs = null;
        return;
      }
      const dt = this._lastTs === null ? 16 : Math.max(0, ts - this._lastTs);
      this._lastTs = ts;
      this.tick(dt);
      if (!this._disposed && this._hasRunnableTokens()) {
        this._rafId = this._requestFrame(step);
      } else {
        this._rafId = null;
        this._lastTs = null;
      }
    };
    this._rafId = this._requestFrame(step);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      this._cancelFrame(this._rafId);
      this._rafId = null;
    }
    this._lastTs = null;
  }

  _createTokenDom(entry) {
    const toneClass = entry.findingId
      ? " is-finding"
      : entry.kind === "continuity" || entry.kind === "lifecycle"
        ? " is-continuity"
        : entry.reuse
          ? " is-reuse"
          : "";
    const g = createSvgEl(this._doc, "g", {
      class: `msg-token${toneClass}`,
      "data-msg-id": entry.id,
      "data-connection-id": entry.connectionId,
      "data-from": entry.from,
      "data-to": entry.to,
      "pointer-events": "none",
    });

    const tail = createSvgEl(this._doc, "path", {
      class: "msg-tail",
      d: "",
    });
    const dot = createSvgEl(this._doc, "circle", {
      class: "msg-dot",
      r: "3.8",
      cx: "0",
      cy: "0",
    });
    const head = createSvgEl(this._doc, "path", {
      class: "msg-head",
      d: "M-3.5 -3.4 L4.5 0 L-3.5 3.4",
    });

    g.append(tail, dot, head);
    this._layerEl.appendChild(g);

    entry.groupEl = g;
    entry.tailEl = tail;
    entry.dotEl = dot;
    entry.headEl = head;
  }

  _removeTokenDom(entry) {
    if (entry.groupEl && entry.groupEl.parentNode) {
      entry.groupEl.parentNode.removeChild(entry.groupEl);
    }
    entry.groupEl = null;
    entry.tailEl = null;
    entry.dotEl = null;
    entry.headEl = null;
  }

  /**
   * Computes shifted directed polyline for a token and updates dot, trailing tail, and arrowhead.
   */
  _updateTokenGeometry(entry) {
    if (entry.batched || !entry.groupEl) return;
    const geom = this._getRouteGeometry(entry.connectionId);
    if (!geom || !geom.points || geom.points.length < 2) return;

    const isForward = entry.from === geom.agentA;
    const directedPoints = isForward
      ? geom.points
      : reversePolyline(geom.points);

    // Separate opposing directions on bidirectional connections using right-hand lane offset.
    // Also add subtle micro-offset when multiple tokens share the exact same direction.
    const baseLane = geom.bidirectional ? BIDIRECTIONAL_LANE_OFFSET_PX : 0;
    const slotMicro =
      entry.slotIndex === 0
        ? 0
        : (entry.slotIndex % 2 === 1 ? 1 : -1) *
          Math.ceil(entry.slotIndex / 2) *
          SAME_LANE_SPREAD_PX;
    const laneOffset = baseLane + slotMicro;

    const shifted = offsetPolyline(directedPoints, laneOffset);
    const { total } = measurePolyline(shifted);
    const progress = Math.max(0, Math.min(1, entry.elapsedMs / entry.durationMs));
    const currentDist = total * progress;

    const sample = samplePolyline(shifted, currentDist);
    const tailPoints = slicePolylineTail(shifted, currentDist, TAIL_LENGTH_PX);

    entry.tailEl.setAttribute("d", polylineToSvgPath(tailPoints));
    entry.dotEl.setAttribute("cx", sample.x.toFixed(2));
    entry.dotEl.setAttribute("cy", sample.y.toFixed(2));

    const headDist = Math.min(total, currentDist + HEAD_LEAD_PX);
    const headSample = samplePolyline(shifted, headDist);
    entry.headEl.setAttribute(
      "transform",
      `translate(${headSample.x.toFixed(2)} ${headSample.y.toFixed(2)}) rotate(${headSample.angleDeg.toFixed(1)})`
    );

    // Store computed snapshot on the token for deterministic testing/inspection.
    entry.lastPose = {
      x: sample.x,
      y: sample.y,
      angleDeg: sample.angleDeg,
      laneOffset,
      progress,
      tailPointsCount: tailPoints.length,
    };
  }

  /**
   * Renders compact midpoint badges for reduced-motion mode or high-volume overflow batching.
   */
  _renderBadges() {
    // Clear existing badges first (usually 0–5 elements).
    for (const badge of this._badges.values()) {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }
    this._badges.clear();

    const perConnection = new Map();
    const reduced = this._reducedMotion();

    for (const entry of this._tokens.values()) {
      if (!reduced && !entry.batched) continue;
      if (!perConnection.has(entry.connectionId)) {
        perConnection.set(entry.connectionId, {
          forward: 0,
          reverse: 0,
          totalBatched: 0,
        });
      }
      const bucket = perConnection.get(entry.connectionId);
      const geom = this._getRouteGeometry(entry.connectionId);
      const isForward = !geom || entry.from === geom.agentA;
      if (isForward) bucket.forward += 1;
      else bucket.reverse += 1;
      bucket.totalBatched += 1;
    }

    for (const [connId, info] of perConnection.entries()) {
      const geom = this._getRouteGeometry(connId);
      if (!geom || !geom.points) continue;
      const mid = getPolylineMidpoint(geom.points);

      let label = "";
      if (reduced) {
        if (info.forward > 0 && info.reverse > 0) {
          label = `↔ ${info.forward + info.reverse}`;
        } else if (info.forward > 0) {
          label = `→ ${info.forward}`;
        } else {
          label = `← ${info.reverse}`;
        }
      } else {
        label = `+${info.totalBatched}`;
      }

      const g = createSvgEl(this._doc, "g", {
        class: "msg-batch-badge",
        "data-connection-id": connId,
        transform: `translate(${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`,
        "pointer-events": "none",
      });
      const width = Math.max(30, label.length * 7 + 12);
      g.append(
        createSvgEl(this._doc, "rect", {
          x: (-width / 2).toFixed(1),
          y: "-10",
          width: width.toFixed(1),
          height: "20",
          rx: "5",
        }),
        createSvgEl(
          this._doc,
          "text",
          {
            x: "0",
            y: "4",
            "text-anchor": "middle",
          },
          label
        )
      );
      this._layerEl.appendChild(g);
      this._badges.set(connId, g);
    }
  }

  /**
   * Returns a read-only diagnostic snapshot of active animated tokens (for tests).
   */
  getActiveTokens() {
    return Array.from(this._tokens.values()).map((t) => ({
      id: t.id,
      connectionId: t.connectionId,
      from: t.from,
      to: t.to,
      elapsedMs: t.elapsedMs,
      durationMs: t.durationMs,
      batched: t.batched,
      pose: t.lastPose || null,
    }));
  }
}

  // --- data-source.js ---

/**
 * Interchangeable data source layer for the UAO dashboard.
 *
 * `SimulatedDataSource` implements the `DashboardDataSource` contract using
 * deterministic local events evaluated live against `PolicyStore`, playback speed
 * scaling, and simulated individual agent lifecycle transitions.
 * A future live backend adapter will implement the same contract over authorized
 * `TaskEngine` / `PermissionEngine` streams without changing UI components.
 */

/**
 * The 16 original "Build a settings panel" events organized into 8 waves so
 * simultaneous dispatches, opposite-direction traffic, and the 4-way QA-01
 * broadcast are demonstrated clearly at readable 1x pacing while respecting
 * live permissions and agent lifecycle states.
 */
const SIMULATION_WAVES = Object.freeze([
  // Wave 1: Parallel initial task assignments from Orchestrator (events 1–3)
  Object.freeze({
    id: "wave-1",
    label: "Parallel task dispatch",
    nextWaveDelayMs: 3600,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 1,
        from: "orchestrator",
        to: "design",
        text: "Prepare layout and component specification.",
        delayInWaveMs: 0,
        durationMs: 2600,
        onSendStates: Object.freeze({ orchestrator: "Working" }),
        onDeliverStates: Object.freeze({ design: "Working" }),
      }),
      Object.freeze({
        scenarioIndex: 2,
        from: "orchestrator",
        to: "backend",
        text: "Define the settings endpoint.",
        delayInWaveMs: 220,
        durationMs: 2600,
        onDeliverStates: Object.freeze({ backend: "Working" }),
      }),
      Object.freeze({
        scenarioIndex: 3,
        from: "orchestrator",
        to: "frontend",
        text: "Implement the settings form after receiving specs.",
        delayInWaveMs: 440,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ frontend: "Working" }),
      }),
    ]),
  }),

  // Wave 2: Parallel contract deliveries to Frontend (events 4–5)
  Object.freeze({
    id: "wave-2",
    label: "Parallel spec & API delivery",
    nextWaveDelayMs: 3200,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 4,
        from: "design",
        to: "frontend",
        text: "Layout and component specification delivered.",
        delayInWaveMs: 0,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ design: "Completed" }),
        completesTaskFor: "design",
      }),
      Object.freeze({
        scenarioIndex: 5,
        from: "backend",
        to: "frontend",
        text: "API contract v1 delivered.",
        delayInWaveMs: 260,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ backend: "Completed" }),
        completesTaskFor: "backend",
      }),
    ]),
  }),

  // Wave 3: Direct reverse request checked live against PolicyStore (event 6)
  Object.freeze({
    id: "wave-3",
    label: "Policy check on reverse route",
    nextWaveDelayMs: 2800,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 6,
        from: "frontend",
        to: "design",
        text: "Direct clarification sent to Designer via authorized reverse route.",
        deniedText: "Direct request rejected: reverse route is not permitted.",
        delayInWaveMs: 0,
        durationMs: 2200,
      }),
    ]),
  }),

  // Wave 4: Simultaneous opposite-direction exchange on Orchestrator <-> Frontend (events 7–8)
  Object.freeze({
    id: "wave-4",
    label: "Context reuse & bidirectional exchange",
    nextWaveDelayMs: 3300,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 7,
        from: "orchestrator",
        to: "frontend",
        text: "Reuse the existing API contract; skip duplicate discovery.",
        reuse: true,
        delayInWaveMs: 0,
        durationMs: 2200,
      }),
      Object.freeze({
        scenarioIndex: 8,
        from: "frontend",
        to: "orchestrator",
        text: "Form implemented; ready for review.",
        delayInWaveMs: 260,
        durationMs: 2200,
        onSendStates: Object.freeze({ frontend: "Reporting" }),
      }),
    ]),
  }),

  // Wave 5: Review request (event 9)
  Object.freeze({
    id: "wave-5",
    label: "QA review dispatch",
    nextWaveDelayMs: 4600,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 9,
        from: "orchestrator",
        to: "review",
        text: "Inspect the settings form and API contract.",
        delayInWaveMs: 0,
        durationMs: 3900,
        onDeliverStates: Object.freeze({ review: "Working" }),
      }),
    ]),
  }),

  // Wave 6: 4-way simultaneous broadcast of shared finding QA-01 (events 10–13)
  Object.freeze({
    id: "wave-6",
    label: "Finding QA-01 broadcast",
    nextWaveDelayMs: 4900,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 10,
        from: "review",
        to: "orchestrator",
        findingId: "QA-01",
        text: "Finding QA-01: missing invalid-input handling.",
        delayInWaveMs: 0,
        durationMs: 3900,
        onSendStates: Object.freeze({ review: "Reporting" }),
      }),
      Object.freeze({
        scenarioIndex: 11,
        from: "review",
        to: "design",
        findingId: "QA-01",
        text: "QA-01: specify the validation error state.",
        deniedText: "QA-01 delivery to Designer blocked by current policy.",
        delayInWaveMs: 180,
        durationMs: 2600,
      }),
      Object.freeze({
        scenarioIndex: 12,
        from: "review",
        to: "frontend",
        findingId: "QA-01",
        text: "QA-01: implement invalid-input feedback.",
        deniedText: "QA-01 delivery to Frontend blocked by current policy.",
        delayInWaveMs: 360,
        durationMs: 2200,
        onDeliverStates: Object.freeze({ frontend: "Working" }),
      }),
      Object.freeze({
        scenarioIndex: 13,
        from: "review",
        to: "backend",
        findingId: "QA-01",
        text: "QA-01: confirm validation response.",
        deniedText: "QA-01 delivery to Backend blocked by current policy.",
        delayInWaveMs: 540,
        durationMs: 2600,
      }),
    ]),
  }),

  // Wave 7: Frontend fix report to Bug reviewer (event 14)
  Object.freeze({
    id: "wave-7",
    label: "Fix verification",
    nextWaveDelayMs: 3100,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 14,
        from: "frontend",
        to: "review",
        findingId: "QA-01",
        text: "Validation feedback updated. Please verify.",
        deniedText: "QA-01 fix report to Bug reviewer blocked by current policy.",
        delayInWaveMs: 0,
        durationMs: 2200,
        onSendStates: Object.freeze({ frontend: "Reporting" }),
      }),
    ]),
  }),

  // Wave 8: Resolution & task completion (events 15–16)
  Object.freeze({
    id: "wave-8",
    label: "QA-01 resolved & run complete",
    nextWaveDelayMs: 0,
    events: Object.freeze([
      Object.freeze({
        scenarioIndex: 15,
        from: "review",
        to: "orchestrator",
        findingId: "QA-01",
        text: "QA-01 resolved in the simulated review.",
        delayInWaveMs: 0,
        durationMs: 3900,
        onDeliverStates: Object.freeze({
          review: "Completed",
          frontend: "Completed",
        }),
        completesTaskFor: "review",
      }),
      Object.freeze({
        scenarioIndex: 16,
        from: "orchestrator",
        to: "frontend",
        text: "Review accepted. Task complete.",
        delayInWaveMs: 360,
        durationMs: 2200,
        onDeliverStates: Object.freeze({
          orchestrator: "Completed",
          frontend: "Completed",
        }),
        completesTaskFor: "orchestrator",
        alsoCompletesTaskFor: "frontend",
      }),
    ]),
  }),
]);

const TOTAL_SCENARIO_EVENTS = SIMULATION_WAVES.reduce(
  (sum, wave) => sum + wave.events.length,
  0
);

const MAX_LOG_EVENTS = 250;
const MAX_DEFERRED_PER_AGENT = 16;
const LIFECYCLE_TRANSITION_MS = 280;

const AGENT_TASK_IDS = Object.freeze({
  orchestrator: "task-coord",
  design: "task-ui-spec",
  frontend: "task-settings-form",
  backend: "task-settings-api",
  review: "task-qa-review",
});

const PROTECTED_LIFECYCLE_STATES = new Set([
  "Pausing",
  "Paused",
  "Stopping",
  "Stopped",
  "Blocked",
]);

function pushUnique(list, value) {
  if (value && !list.includes(value)) {
    list.push(value);
  }
}

class SimulatedDataSource {
  /**
   * @param {import('./policy-store.js').PolicyStore} policyStore
   * @param {{
   *   setTimeoutFn?: typeof setTimeout,
   *   clearTimeoutFn?: typeof clearTimeout,
   *   nowFn?: () => number,
   *   reducedMotion?: () => boolean,
   *   playbackSpeed?: 0.5 | 1 | 2 | 4,
   *   workspace?: string,
   *   runId?: string,
   *   objective?: string,
   * }} [options]
   */
  constructor(policyStore, options = {}) {
    this.mode = "local_simulation";
    this.simulated = true;
    this._policyStore = policyStore;
    this._setTimeout = options.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
    this._clearTimeout = options.clearTimeoutFn || ((id) => clearTimeout(id));
    this._now = options.nowFn || (() => Date.now());
    this._reducedMotion = options.reducedMotion || (() => false);
    this._playbackSpeed = PLAYBACK_SPEEDS.includes(options.playbackSpeed)
      ? options.playbackSpeed
      : DEFAULT_PLAYBACK_SPEED;
    this._workspace = options.workspace || "workspace / example";
    this._runId = options.runId || "Run 001";
    this._objective = options.objective || "Build a settings panel";
    this._agents = INITIAL_AGENTS;
    this._agentById = Object.fromEntries(this._agents.map((a) => [a.id, a]));
    this._listeners = new Set();
    this._scheduledTimers = new Map();
    this._nextTimerId = 1;
    this._runEpoch = 0;

    this._initRunState();
  }

  _initRunState() {
    this._status = "Ready";
    this._animationsFrozen = false;
    this._waveCursor = 0;
    this._dispatchedScenarioEvents = 0;
    this._completedScenarioEvents = 0;
    this._eventSequence = 0;
    this._messageSequence = 0;
    this._summarySequence = 0;
    this._agentStatuses = Object.fromEntries(
      this._agents.map((a) => [a.id, "Waiting"])
    );
    this._agentStatuses.orchestrator = "Ready";
    this._completedTasks = new Set();
    this._agentStats = Object.fromEntries(
      this._agents.map((a) => [
        a.id,
        { sent: 0, received: 0, pending: 0, findings: [] },
      ])
    );
    this._agentWork = Object.fromEntries(
      this._agents.map((a) => [
        a.id,
        {
          taskId: AGENT_TASK_IDS[a.id] || `task-${a.id}`,
          lastKnownProgress:
            a.id === "orchestrator"
              ? "Ready to coordinate run"
              : "Unknown (no task assigned yet)",
          completedWork: [],
          pendingWork: a.id === "orchestrator" ? ["Dispatch initial tasks"] : [],
          artifactRefs: [],
          validationStatus: "Unknown",
          contextVersionId: "ctx-v1",
          previousStatus: a.id === "orchestrator" ? "Ready" : "Waiting",
          blockedBy: null,
          lastSummary: null,
        },
      ])
    );
    this._deferredInbound = new Map(this._agents.map((a) => [a.id, []]));
    this._deferredOutbound = new Map(this._agents.map((a) => [a.id, []]));
    this._connectionStats = {};
    this._metrics = {
      delivered: 0,
      denied: 0,
      failed: 0,
      reused: 0,
    };
    this._inTransit = new Map();
    this._events = [];
    this._pausedRemainingTimers = [];
    this._nextWaveTimerKey = null;
  }

  getAgents() {
    return this._agents;
  }

  getPlaybackSpeed() {
    return this._playbackSpeed;
  }

  /**
   * Adjusts simulation playback speed (0.5x, 1x, 2x, 4x) without restarting
   * active timers, duplicating events, or losing in-transit progress.
   */
  setPlaybackSpeed(speed) {
    if (!PLAYBACK_SPEEDS.includes(speed) || speed === this._playbackSpeed) {
      return;
    }
    const now = this._now();
    const prevSpeed = this._playbackSpeed;
    this._playbackSpeed = speed;

    // Reschedule active timers preserving their exact 1x-equivalent remaining duration.
    for (const entry of Array.from(this._scheduledTimers.values())) {
      const elapsedSim = Math.max(0, (now - entry.startedAt) * prevSpeed);
      const remainingSim = Math.max(0, entry.simRemainingMs - elapsedSim);
      this._clearTimeout(entry.handle);
      entry.simRemainingMs = remainingSim;
      entry.startedAt = now;
      entry.speedAtSchedule = speed;
      const realDelay = Math.max(0, remainingSim / speed);
      const epoch = entry.epoch;
      const key = entry.key;
      const callback = entry.callback;
      entry.handle = this._setTimeout(() => {
        this._scheduledTimers.delete(key);
        if (this._runEpoch !== epoch) return;
        callback();
      }, realDelay);
    }

    this._emit();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const listener of this._listeners) {
      try {
        listener(snap);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  /**
   * Schedules a timer expressed in 1x simulation milliseconds and scaled by `_playbackSpeed`.
   */
  _scheduleTimer(simDelayMs, callback, meta = {}) {
    const epoch = this._runEpoch;
    const key = this._nextTimerId++;
    const safeSimMs = Math.max(0, simDelayMs);
    const now = this._now();
    const realDelay = Math.max(0, safeSimMs / this._playbackSpeed);
    const entry = {
      key,
      epoch,
      startedAt: now,
      simRemainingMs: safeSimMs,
      speedAtSchedule: this._playbackSpeed,
      callback,
      meta,
      handle: null,
    };

    const run = () => {
      this._scheduledTimers.delete(key);
      if (this._runEpoch !== epoch) return;
      callback();
    };

    entry.handle = this._setTimeout(run, realDelay);
    this._scheduledTimers.set(key, entry);
    return key;
  }

  _clearAllTimers() {
    for (const entry of this._scheduledTimers.values()) {
      this._clearTimeout(entry.handle);
    }
    this._scheduledTimers.clear();
    this._pausedRemainingTimers = [];
    this._nextWaveTimerKey = null;
  }

  _formatTimestamp() {
    return new Date(this._now()).toISOString();
  }

  _appendEvent(partial) {
    this._eventSequence += 1;
    const ev = Object.freeze({
      id: `evt-${this._runEpoch}-${this._eventSequence}`,
      sequence: this._eventSequence,
      timestamp: this._formatTimestamp(),
      from: partial.from || null,
      to: partial.to || null,
      connectionId: partial.connectionId || null,
      category: partial.category,
      type: partial.type,
      text: partial.text,
      outcome: partial.outcome,
      findingId: partial.findingId || null,
      summaryId: partial.summaryId || null,
      recipients: partial.recipients ? Object.freeze(partial.recipients.slice()) : undefined,
      reuse: Boolean(partial.reuse),
      policyRevision: this._policyStore.revision,
      messageId: partial.messageId || null,
    });
    this._events.push(ev);
    if (this._events.length > MAX_LOG_EVENTS) {
      this._events.splice(0, this._events.length - MAX_LOG_EVENTS);
    }
    return ev;
  }

  _ensureConnStats(connectionId) {
    if (!this._connectionStats[connectionId]) {
      this._connectionStats[connectionId] = {
        delivered: 0,
        inTransit: 0,
        lastEventText: null,
        lastActiveSeq: 0,
      };
    }
    return this._connectionStats[connectionId];
  }

  _recordFinding(agentId, findingId) {
    if (!findingId) return;
    const stats = this._agentStats[agentId];
    if (!stats) return;
    if (!stats.findings.includes(findingId)) {
      stats.findings.push(findingId);
    }
  }

  _isPausedState(agentId) {
    const st = this._agentStatuses[agentId];
    return st === "Pausing" || st === "Paused";
  }

  _isStoppedState(agentId) {
    const st = this._agentStatuses[agentId];
    return st === "Stopping" || st === "Stopped";
  }

  _applyAgentStatusIfAllowed(agentId, nextStatus) {
    if (!this._agentStatuses[agentId]) return;
    if (PROTECTED_LIFECYCLE_STATES.has(this._agentStatuses[agentId])) {
      return;
    }
    this._agentStatuses[agentId] = nextStatus;
  }

  _updateWorkOnScenarioDelivery(msg) {
    const idx = msg.scenarioIndex;
    if (!idx) return;

    const designW = this._agentWork.design;
    const backendW = this._agentWork.backend;
    const frontendW = this._agentWork.frontend;
    const reviewW = this._agentWork.review;
    const orchW = this._agentWork.orchestrator;

    if (idx === 1 && designW) {
      designW.lastKnownProgress = "Drafting layout and component specification";
      pushUnique(designW.completedWork, "Accepted task assignment");
      designW.pendingWork = ["Deliver UI specification to Frontend"];
      pushUnique(designW.artifactRefs, "ctx://settings-panel/ui-spec#draft");
      designW.validationStatus = "Not validated";
      designW.contextVersionId = "ctx-v2";
    } else if (idx === 2 && backendW) {
      backendW.lastKnownProgress = "Defining settings API endpoint contract";
      pushUnique(backendW.completedWork, "Accepted task assignment");
      backendW.pendingWork = ["Deliver API contract to Frontend"];
      pushUnique(backendW.artifactRefs, "ctx://settings-panel/api-contract#draft");
      backendW.validationStatus = "Not validated";
      backendW.contextVersionId = "ctx-v2";
    } else if (idx === 3 && frontendW) {
      frontendW.lastKnownProgress = "Preparing settings form implementation";
      pushUnique(frontendW.completedWork, "Accepted task assignment");
      frontendW.pendingWork = [
        "Receive UI specification and API contract",
        "Implement settings form",
      ];
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/form#init");
      frontendW.validationStatus = "Not validated";
      frontendW.contextVersionId = "ctx-v2";
    } else if (idx === 4 && designW && frontendW) {
      designW.lastKnownProgress = "UI specification delivered to Frontend";
      pushUnique(designW.completedWork, "Delivered layout and component specification");
      designW.pendingWork = [];
      pushUnique(designW.artifactRefs, "ctx://settings-panel/ui-spec#v1");
      designW.validationStatus = "Delivered (unreviewed)";
      designW.contextVersionId = "ctx-v3";

      pushUnique(frontendW.completedWork, "Received UI specification");
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/ui-spec#v1");
      frontendW.lastKnownProgress = "Integrating UI specification into settings form";
      frontendW.contextVersionId = "ctx-v3";
    } else if (idx === 5 && backendW && frontendW) {
      backendW.lastKnownProgress = "API contract v1 delivered to Frontend";
      pushUnique(backendW.completedWork, "Delivered API contract v1");
      backendW.pendingWork = [];
      pushUnique(backendW.artifactRefs, "ctx://settings-panel/api-contract#v1");
      backendW.validationStatus = "Delivered (unreviewed)";
      backendW.contextVersionId = "ctx-v3";

      pushUnique(frontendW.completedWork, "Received API contract v1");
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/api-contract#v1");
      frontendW.lastKnownProgress = "Implementing settings form against API contract v1";
      frontendW.contextVersionId = "ctx-v3";
    } else if (idx === 8 && frontendW) {
      frontendW.lastKnownProgress = "Settings form implemented; awaiting QA review";
      pushUnique(frontendW.completedWork, "Implemented settings form");
      frontendW.pendingWork = ["Await QA review findings"];
      pushUnique(frontendW.artifactRefs, "ctx://settings-panel/form#v1");
      frontendW.validationStatus = "Awaiting QA review";
      frontendW.contextVersionId = "ctx-v4";
    } else if (idx === 9 && reviewW) {
      reviewW.lastKnownProgress = "Inspecting settings form and API contract";
      pushUnique(reviewW.completedWork, "Accepted QA review assignment");
      reviewW.pendingWork = ["Report validation findings"];
      reviewW.validationStatus = "In review";
      reviewW.contextVersionId = "ctx-v4";
    } else if (idx === 10 && reviewW) {
      reviewW.lastKnownProgress = "Broadcasted finding QA-01 to authorized agents";
      pushUnique(reviewW.completedWork, "Reported finding QA-01");
      reviewW.pendingWork = ["Verify QA-01 fix"];
      pushUnique(reviewW.artifactRefs, "ctx://settings-panel/qa-01");
      reviewW.validationStatus = "Defect reported (QA-01)";
      reviewW.contextVersionId = "ctx-v5";
    } else if (idx === 12 && frontendW) {
      frontendW.lastKnownProgress = "Implementing invalid-input feedback for QA-01";
      frontendW.pendingWork = ["Update validation feedback and request verification"];
      frontendW.validationStatus = "Fixing QA-01";
      frontendW.contextVersionId = "ctx-v5";
    } else if (idx === 14 && frontendW) {
      frontendW.lastKnownProgress = "Submitted QA-01 validation fix to Bug reviewer";
      pushUnique(frontendW.completedWork, "Updated invalid-input validation feedback");
      frontendW.pendingWork = ["Await QA-01 verification"];
      frontendW.validationStatus = "Fix submitted";
      frontendW.contextVersionId = "ctx-v6";
    } else if (idx === 15 && reviewW) {
      reviewW.lastKnownProgress = "Confirmed QA-01 resolution";
      pushUnique(reviewW.completedWork, "Verified QA-01 resolution");
      reviewW.pendingWork = [];
      reviewW.validationStatus = "Validated";
      reviewW.contextVersionId = "ctx-v7";
    } else if (idx === 16 && frontendW && orchW) {
      frontendW.lastKnownProgress = "Task completed and accepted by Orchestrator";
      pushUnique(frontendW.completedWork, "Review accepted");
      frontendW.pendingWork = [];
      frontendW.validationStatus = "Validated";
      frontendW.contextVersionId = "ctx-v7";

      orchW.lastKnownProgress = "Run coordination complete";
      pushUnique(orchW.completedWork, "Accepted final review and completed run");
      orchW.pendingWork = [];
      orchW.validationStatus = "Validated";
      orchW.contextVersionId = "ctx-v7";
    }
  }

  _buildContinuitySummary(agentId, reason, recipients, isStop) {
    this._summarySequence += 1;
    const summaryId = `sum-${this._runEpoch}-${this._summarySequence}`;
    const work = this._agentWork[agentId];
    const currentStatus = this._agentStatuses[agentId];
    const hasProgress = work.completedWork.length > 0;
    const partial = isStop && !this._completedTasks.has(agentId);

    let limitation;
    if (isStop && !hasProgress) {
      limitation = "Stopped before any work was recorded; last known progress is unknown.";
    } else if (partial) {
      limitation = "Stopped before task completion; last known checkpoint preserved.";
    }

    return Object.freeze({
      summaryId,
      agentId,
      taskId: work.taskId,
      taskStatus: currentStatus,
      lastKnownProgress: work.lastKnownProgress || "Unknown",
      completedWork: Object.freeze(work.completedWork.slice()),
      pendingWork: Object.freeze(work.pendingWork.slice()),
      artifactRefs: Object.freeze(work.artifactRefs.slice()),
      reason,
      validationStatus: work.validationStatus || "Unknown",
      contextVersionId: work.contextVersionId || "ctx-v1",
      timestamp: this._formatTimestamp(),
      recipients: Object.freeze(recipients.slice()),
      partial,
      limitation,
    });
  }

  /**
   * Computes authorized recipients for a lifecycle continuity summary:
   * always includes Orchestrator (required channel) plus every subagent where
   * a directed send permission currently exists in PolicyStore.
   */
  _getAuthorizedContinuityRecipients(agentId) {
    const recipients = [];
    if (this._policyStore.canSend(agentId, "orchestrator")) {
      recipients.push("orchestrator");
    }
    for (const other of this._agents) {
      if (other.id === agentId || other.id === "orchestrator") continue;
      if (this._policyStore.canSend(agentId, other.id)) {
        recipients.push(other.id);
      }
    }
    return recipients;
  }

  _enqueueDeferredInbound(targetId, item) {
    const queue = this._deferredInbound.get(targetId);
    if (!queue) return false;
    if (queue.length >= MAX_DEFERRED_PER_AGENT) {
      return false;
    }
    queue.push(item);
    return true;
  }

  _enqueueDeferredOutbound(senderId, entry) {
    const queue = this._deferredOutbound.get(senderId);
    if (!queue) return false;
    if (queue.length >= MAX_DEFERRED_PER_AGENT) {
      return false;
    }
    queue.push(entry);
    return true;
  }

  _blockDependentAgent(targetId, blockerId, reasonText) {
    if (!targetId || targetId === "orchestrator") return;
    const st = this._agentStatuses[targetId];
    if (
      st === "Stopped" ||
      st === "Stopping" ||
      st === "Completed" ||
      st === "Failed" ||
      st === "Paused" ||
      st === "Pausing"
    ) {
      return;
    }
    const work = this._agentWork[targetId];
    if (st !== "Blocked") {
      work.previousStatus = st;
    }
    work.blockedBy = blockerId;
    this._agentStatuses[targetId] = "Blocked";
    this._appendEvent({
      from: targetId,
      to: "orchestrator",
      connectionId: getPairDefinition(targetId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "task.blocked_by_lifecycle",
      text: reasonText,
      outcome: "Task blocked",
    });
  }

  /**
   * Requests a simulated cooperative pause for an individual subagent.
   * Transitions Pausing -> Paused, generates a ContinuitySummary, and broadcasts it
   * simultaneously to Orchestrator and authorized downstream subagents only.
   */
  pauseAgent(agentId, reason = "Paused by operator") {
    const agent = this._agentById[agentId];
    if (!agent || agent.coreRole === "orchestrator") {
      return { ok: false, reason: "Orchestrator is controlled via global run controls." };
    }
    const current = this._agentStatuses[agentId];
    if (
      current === "Pausing" ||
      current === "Paused" ||
      current === "Stopping" ||
      current === "Stopped" ||
      current === "Completed" ||
      current === "Failed"
    ) {
      return { ok: false, reason: `Agent cannot be paused while ${current}.` };
    }

    const work = this._agentWork[agentId];
    work.previousStatus = current;
    this._agentStatuses[agentId] = "Pausing";
    this._appendEvent({
      from: agentId,
      to: "orchestrator",
      connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "agent.pause_requested",
      text: `Pause requested for ${agent.name}. Capturing last known state.`,
      outcome: "Pause requested",
    });
    this._emit();

    this._scheduleTimer(
      LIFECYCLE_TRANSITION_MS,
      () => {
        if (this._agentStatuses[agentId] !== "Pausing") return;
        this._agentStatuses[agentId] = "Paused";

        const recipients = this._getAuthorizedContinuityRecipients(agentId);
        const summary = this._buildContinuitySummary(agentId, reason, recipients, false);
        work.lastSummary = summary;

        this._appendEvent({
          from: agentId,
          to: "orchestrator",
          connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
          category: "lifecycle",
          type: "agent.paused",
          text: `${agent.name} paused. Last progress: ${summary.lastKnownProgress}.`,
          outcome: "Paused",
          summaryId: summary.summaryId,
        });

        this._appendEvent({
          from: agentId,
          to: null,
          connectionId: null,
          category: "lifecycle",
          type: "continuity.summary_sent",
          text: `Continuity summary ${summary.summaryId} sent to ${recipients.map((id) => this._name(id)).join(", ")}.`,
          outcome: `Summary (${recipients.length})`,
          summaryId: summary.summaryId,
          recipients,
        });

        this._dispatchContinuityMessages(agentId, summary, recipients);
        this._emit();
      },
      { kind: "lifecycle_transition", agentId, action: "pause" }
    );

    return { ok: true };
  }

  /**
   * Resumes a paused subagent without resetting completed work, re-checks live
   * permissions for any deferred inbound messages, and resumes deferred outbound work.
   */
  resumeAgent(agentId) {
    const agent = this._agentById[agentId];
    if (!agent || agent.coreRole === "orchestrator") {
      return { ok: false, reason: "Orchestrator is controlled via global run controls." };
    }
    const current = this._agentStatuses[agentId];
    if (current === "Stopped" || current === "Stopping") {
      this._appendEvent({
        from: agentId,
        to: "orchestrator",
        connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
        category: "lifecycle",
        type: "agent.resume_rejected",
        text: `Cannot resume ${agent.name}: agent is permanently stopped for this run.`,
        outcome: "Rejected (stopped)",
      });
      this._emit();
      return { ok: false, reason: "Stopped agents cannot be resumed during this run." };
    }
    if (current !== "Paused") {
      return { ok: false, reason: `Agent is ${current}, not Paused.` };
    }

    const work = this._agentWork[agentId];
    const restored =
      work.previousStatus &&
      !PROTECTED_LIFECYCLE_STATES.has(work.previousStatus) &&
      work.previousStatus !== "Completed"
        ? work.previousStatus
        : work.pendingWork.length > 0
          ? "Working"
          : "Ready";

    this._agentStatuses[agentId] = restored;
    work.blockedBy = null;

    this._appendEvent({
      from: agentId,
      to: "orchestrator",
      connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "agent.resumed",
      text: `${agent.name} resumed from ${work.contextVersionId}; preserving completed work.`,
      outcome: "Resumed",
    });

    // Notify Orchestrator via animated lifecycle channel.
    this._dispatchRawMessage({
      from: agentId,
      to: "orchestrator",
      text: `${agent.name} resumed from ${work.contextVersionId}.`,
      kind: "lifecycle",
      durationMs: 2400,
      isScenarioEvent: false,
    });

    // Re-evaluate deferred inbound messages against current live PolicyStore.
    const inbound = (this._deferredInbound.get(agentId) || []).slice();
    this._deferredInbound.set(agentId, []);
    for (const queued of inbound) {
      if (!this._policyStore.canSend(queued.from, agentId)) {
        this._metrics.denied += 1;
        if (queued.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        const pair = getPairDefinition(queued.from, agentId);
        this._appendEvent({
          from: queued.from,
          to: agentId,
          connectionId: pair ? pair.id : null,
          category: "denied",
          type: "message.denied",
          text: `Deferred message dropped on resume (route revoked by policy v${this._policyStore.revision}): ${queued.text}`,
          outcome: "Revoked before resume",
          findingId: queued.findingId || null,
        });
      } else if (this._isStoppedState(queued.from)) {
        if (queued.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        this._appendEvent({
          from: queued.from,
          to: agentId,
          connectionId: getPairDefinition(queued.from, agentId)?.id || null,
          category: "lifecycle",
          type: "task.blocked_by_lifecycle",
          text: `Deferred message skipped because sender ${this._name(queued.from)} is stopped.`,
          outcome: "Skipped (stopped)",
        });
      } else {
        this._dispatchScenarioItem(queued.item, queued.waveIndex, queued.isScenarioEvent);
      }
    }

    // Unblock any subagent waiting solely on this paused agent and flush deferred outbound items.
    for (const other of this._agents) {
      if (other.id === agentId) continue;
      if (
        this._agentStatuses[other.id] === "Blocked" &&
        this._agentWork[other.id].blockedBy === agentId
      ) {
        const prev = this._agentWork[other.id].previousStatus;
        this._agentStatuses[other.id] =
          prev && !PROTECTED_LIFECYCLE_STATES.has(prev) ? prev : "Working";
        this._agentWork[other.id].blockedBy = null;
      }
    }

    const outbound = (this._deferredOutbound.get(agentId) || []).slice();
    this._deferredOutbound.set(agentId, []);
    for (const entry of outbound) {
      this._dispatchScenarioItem(entry.item, entry.waveIndex, entry.isScenarioEvent);
    }

    this._checkRunCompletion();
    this._emit();
    return { ok: true };
  }

  /**
   * Permanently stops a subagent for the remainder of the current simulated run.
   * Cancels pending operations, preserves completed work, blocks dependent tasks,
   * and broadcasts a final continuity summary to authorized recipients only.
   */
  stopAgent(agentId, reason = "Stopped by operator") {
    const agent = this._agentById[agentId];
    if (!agent || agent.coreRole === "orchestrator") {
      return { ok: false, reason: "Orchestrator is controlled via global run controls." };
    }
    const current = this._agentStatuses[agentId];
    if (
      current === "Stopping" ||
      current === "Stopped" ||
      current === "Completed" ||
      current === "Failed"
    ) {
      return { ok: false, reason: `Agent cannot be stopped while ${current}.` };
    }

    const work = this._agentWork[agentId];
    this._agentStatuses[agentId] = "Stopping";
    this._appendEvent({
      from: agentId,
      to: "orchestrator",
      connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
      category: "lifecycle",
      type: "agent.stop_requested",
      text: `Stop requested for ${agent.name}. Cancelling pending simulated operations.`,
      outcome: "Stop requested",
    });

    // Cancel any in-transit messages involving this agent without marking its task completed.
    for (const [id, msg] of Array.from(this._inTransit.entries())) {
      if (msg.from === agentId || msg.to === agentId) {
        this._inTransit.delete(id);
        this._agentStats[msg.to].pending = Math.max(
          0,
          this._agentStats[msg.to].pending - 1
        );
        const connStats = this._ensureConnStats(msg.connectionId);
        connStats.inTransit = Math.max(0, connStats.inTransit - 1);
        if (msg.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        if (msg.from === agentId && msg.to !== "orchestrator") {
          this._blockDependentAgent(
            msg.to,
            agentId,
            `${this._name(msg.to)} blocked: in-transit output from ${agent.name} was cancelled on stop.`
          );
        }
      }
    }

    // Clear deferred queues for this agent (preserving already-delivered artifacts).
    const droppedInbound = (this._deferredInbound.get(agentId) || []).slice();
    this._deferredInbound.set(agentId, []);
    for (const queued of droppedInbound) {
      if (queued.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
    }

    const droppedOutbound = (this._deferredOutbound.get(agentId) || []).slice();
    this._deferredOutbound.set(agentId, []);
    for (const entry of droppedOutbound) {
      if (entry.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      if (entry.item.to && entry.item.to !== "orchestrator") {
        this._blockDependentAgent(
          entry.item.to,
          agentId,
          `${this._name(entry.item.to)} blocked: dependency ${agent.name} was stopped.`
        );
      }
    }

    this._emit();

    this._scheduleTimer(
      LIFECYCLE_TRANSITION_MS,
      () => {
        if (this._agentStatuses[agentId] !== "Stopping") return;
        this._agentStatuses[agentId] = "Stopped";

        const recipients = this._getAuthorizedContinuityRecipients(agentId);
        const summary = this._buildContinuitySummary(agentId, reason, recipients, true);
        work.lastSummary = summary;

        this._appendEvent({
          from: agentId,
          to: "orchestrator",
          connectionId: getPairDefinition(agentId, "orchestrator")?.id || null,
          category: "lifecycle",
          type: "agent.stopped",
          text: `${agent.name} stopped for this run. ${summary.limitation || "Available results preserved."}`,
          outcome: "Stopped",
          summaryId: summary.summaryId,
        });

        this._appendEvent({
          from: agentId,
          to: null,
          connectionId: null,
          category: "lifecycle",
          type: "continuity.summary_sent",
          text: `Final continuity summary ${summary.summaryId} sent to ${recipients.map((id) => this._name(id)).join(", ")}.`,
          outcome: `Final summary (${recipients.length})`,
          summaryId: summary.summaryId,
          recipients,
        });

        this._dispatchContinuityMessages(agentId, summary, recipients);
        this._checkRunCompletion();
        this._emit();
      },
      { kind: "lifecycle_transition", agentId, action: "stop" }
    );

    return { ok: true };
  }

  _dispatchContinuityMessages(agentId, summary, recipients) {
    const label = summary.partial
      ? `Final status (${summary.summaryId}): ${summary.lastKnownProgress}`
      : `Paused (${summary.summaryId}): ${summary.lastKnownProgress}`;

    for (const targetId of recipients) {
      const authorizedConn = this._policyStore.resolveAuthorizedConnection(
        agentId,
        targetId
      );
      if (!authorizedConn) continue;

      if (this._isStoppedState(targetId)) {
        this._appendEvent({
          from: agentId,
          to: targetId,
          connectionId: authorizedConn.id,
          category: "lifecycle",
          type: "message.rejected_stopped",
          text: `Continuity summary ${summary.summaryId} not delivered: ${this._name(targetId)} is stopped.`,
          outcome: "Skipped (stopped)",
          summaryId: summary.summaryId,
        });
        continue;
      }

      if (this._isPausedState(targetId)) {
        this._enqueueDeferredInbound(targetId, {
          from: agentId,
          text: label,
          isScenarioEvent: false,
          findingId: null,
          waveIndex: this._waveCursor,
          item: {
            from: agentId,
            to: targetId,
            text: label,
            kind: "continuity",
            summaryId: summary.summaryId,
            durationMs: 2400,
          },
        });
        this._appendEvent({
          from: agentId,
          to: targetId,
          connectionId: authorizedConn.id,
          category: "lifecycle",
          type: "message.deferred",
          text: `Continuity summary ${summary.summaryId} deferred while ${this._name(targetId)} is paused.`,
          outcome: "Deferred",
          summaryId: summary.summaryId,
        });
        continue;
      }

      this._dispatchRawMessage({
        from: agentId,
        to: targetId,
        text: label,
        kind: "continuity",
        summaryId: summary.summaryId,
        durationMs: 2400,
        isScenarioEvent: false,
      });
    }
  }

  _dispatchRawMessage(item) {
    const authorizedConn = this._policyStore.resolveAuthorizedConnection(
      item.from,
      item.to
    );
    if (!authorizedConn) return null;

    this._messageSequence += 1;
    const messageId = `msg-${this._runEpoch}-${this._messageSequence}`;
    const durationMs = this._reducedMotion()
      ? Math.min(item.durationMs || 360, 360)
      : item.durationMs || 2600;

    const msg = {
      id: messageId,
      sequence: this._messageSequence,
      waveIndex: item.waveIndex !== undefined ? item.waveIndex : this._waveCursor,
      scenarioIndex: item.scenarioIndex || null,
      from: item.from,
      to: item.to,
      connectionId: authorizedConn.id,
      text: item.text,
      status: "in_transit",
      kind: item.kind || "standard",
      reuse: Boolean(item.reuse),
      findingId: item.findingId || null,
      summaryId: item.summaryId || null,
      policyRevision: this._policyStore.revision,
      timestamp: this._formatTimestamp(),
      durationMs,
      customDuration: Boolean(item.customDuration),
      isScenarioEvent: Boolean(item.isScenarioEvent),
      onDeliverStates: item.onDeliverStates || null,
      completesTaskFor: item.completesTaskFor || null,
      alsoCompletesTaskFor: item.alsoCompletesTaskFor || null,
    };

    this._inTransit.set(messageId, msg);
    this._agentStats[item.from].sent += 1;
    this._agentStats[item.to].pending += 1;
    if (item.findingId) {
      this._recordFinding(item.from, item.findingId);
    }

    const connStats = this._ensureConnStats(authorizedConn.id);
    connStats.inTransit += 1;
    connStats.lastActiveSeq = this._eventSequence + 1;

    return msg;
  }

  /**
   * Evaluates and dispatches a single message event against both agent lifecycle
   * state and the active PolicyStore.
   */
  _dispatchScenarioItem(item, waveIndex, isScenarioEvent = true) {
    if (isScenarioEvent) {
      this._dispatchedScenarioEvents += 1;
    }

    // Sender paused: defer outgoing work and block dependent subagent if applicable.
    if (this._isPausedState(item.from) && item.kind !== "continuity") {
      this._enqueueDeferredOutbound(item.from, { item, waveIndex, isScenarioEvent });
      if (item.to && item.to !== "orchestrator") {
        this._blockDependentAgent(
          item.to,
          item.from,
          `${this._name(item.to)} blocked: waiting for paused agent ${this._name(item.from)}.`
        );
      }
      this._emit();
      return null;
    }

    // Sender stopped: never fabricate output; block dependent subagent.
    if (this._isStoppedState(item.from) && item.kind !== "continuity") {
      if (isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      if (item.to && item.to !== "orchestrator") {
        this._blockDependentAgent(
          item.to,
          item.from,
          `${this._name(item.to)} blocked: dependency ${this._name(item.from)} is stopped.`
        );
      }
      this._checkRunCompletion();
      this._emit();
      return null;
    }

    const authorizedConn = this._policyStore.resolveAuthorizedConnection(
      item.from,
      item.to
    );

    if (item.onSendStates && authorizedConn) {
      for (const [agId, nextSt] of Object.entries(item.onSendStates)) {
        this._applyAgentStatusIfAllowed(agId, nextSt);
      }
    }

    if (!authorizedConn) {
      this._metrics.denied += 1;
      if (isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      const pair = getPairDefinition(item.from, item.to);
      this._appendEvent({
        from: item.from,
        to: item.to,
        connectionId: pair ? pair.id : null,
        category: "denied",
        type: "message.denied",
        text: item.deniedText || item.text,
        outcome: "Denied by policy",
        findingId: item.findingId || null,
        reuse: false,
      });
      this._checkRunCompletion();
      this._emit();
      return null;
    }

    // Receiver paused: queue inbound message in bounded deferred queue (policy stays intact).
    if (this._isPausedState(item.to)) {
      const queuedOk = this._enqueueDeferredInbound(item.to, {
        from: item.from,
        text: item.text,
        findingId: item.findingId || null,
        isScenarioEvent,
        waveIndex,
        item,
      });
      this._appendEvent({
        from: item.from,
        to: item.to,
        connectionId: authorizedConn.id,
        category: "lifecycle",
        type: "message.deferred",
        text: queuedOk
          ? `Message deferred while ${this._name(item.to)} is paused: ${item.text}`
          : `Deferred queue full for ${this._name(item.to)}; message dropped: ${item.text}`,
        outcome: queuedOk ? "Deferred" : "Queue full",
        findingId: item.findingId || null,
      });
      if (!queuedOk && isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._emit();
      return null;
    }

    // Receiver stopped: reject new assignments cleanly.
    if (this._isStoppedState(item.to)) {
      if (isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._appendEvent({
        from: item.from,
        to: item.to,
        connectionId: authorizedConn.id,
        category: "lifecycle",
        type: "message.rejected_stopped",
        text: `Cannot deliver to stopped agent ${this._name(item.to)}: ${item.text}`,
        outcome: "Rejected (stopped)",
        findingId: item.findingId || null,
      });
      this._checkRunCompletion();
      this._emit();
      return null;
    }

    const msg = this._dispatchRawMessage({
      ...item,
      waveIndex,
      isScenarioEvent,
    });
    this._emit();
    return msg;
  }

  /**
   * Dispatches a custom simulated message (useful for concurrent same-direction tests).
   */
  dispatchCustomMessage({
    from,
    to,
    text,
    durationMs = 2400,
    findingId = null,
    reuse = false,
  }) {
    return this._dispatchScenarioItem(
      {
        from,
        to,
        text,
        durationMs,
        customDuration: true,
        findingId,
        reuse,
      },
      this._waveCursor,
      false
    );
  }

  /**
   * Called by the animator when a message completes transit.
   */
  completeMessage(messageId) {
    const msg = this._inTransit.get(messageId);
    if (!msg) return;

    const stillAllowed = this._policyStore.canSend(msg.from, msg.to);
    this._inTransit.delete(messageId);
    this._agentStats[msg.to].pending = Math.max(
      0,
      this._agentStats[msg.to].pending - 1
    );
    const connStats = this._ensureConnStats(msg.connectionId);
    connStats.inTransit = Math.max(0, connStats.inTransit - 1);

    if (!stillAllowed) {
      this._metrics.denied += 1;
      if (msg.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "denied",
        type: "message.revoked",
        text: `Cancelled in transit after policy v${this._policyStore.revision}: ${msg.text}`,
        outcome: "Revoked in transit",
        findingId: msg.findingId,
        messageId: msg.id,
      });
      this._checkRunCompletion();
      this._emit();
      return;
    }

    // If receiver paused while a message was in transit, defer it instead of delivering.
    if (this._isPausedState(msg.to)) {
      this._enqueueDeferredInbound(msg.to, {
        from: msg.from,
        text: msg.text,
        findingId: msg.findingId,
        isScenarioEvent: msg.isScenarioEvent,
        waveIndex: msg.waveIndex,
        item: {
          from: msg.from,
          to: msg.to,
          text: msg.text,
          durationMs: msg.durationMs,
          kind: msg.kind,
          reuse: msg.reuse,
          findingId: msg.findingId,
          summaryId: msg.summaryId,
          scenarioIndex: msg.scenarioIndex,
          onDeliverStates: msg.onDeliverStates,
          completesTaskFor: msg.completesTaskFor,
          alsoCompletesTaskFor: msg.alsoCompletesTaskFor,
        },
      });
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "message.deferred",
        text: `In-transit message deferred because ${this._name(msg.to)} paused: ${msg.text}`,
        outcome: "Deferred",
        findingId: msg.findingId,
        summaryId: msg.summaryId,
        messageId: msg.id,
      });
      this._emit();
      return;
    }

    if (this._isStoppedState(msg.to)) {
      if (msg.isScenarioEvent) {
        this._completedScenarioEvents += 1;
      }
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "message.rejected_stopped",
        text: `Delivery aborted because ${this._name(msg.to)} is stopped: ${msg.text}`,
        outcome: "Rejected (stopped)",
        findingId: msg.findingId,
        messageId: msg.id,
      });
      this._checkRunCompletion();
      this._emit();
      return;
    }

    this._metrics.delivered += 1;
    if (msg.reuse) {
      this._metrics.reused += 1;
    }
    this._agentStats[msg.to].received += 1;
    if (msg.findingId) {
      this._recordFinding(msg.to, msg.findingId);
    }

    connStats.delivered += 1;
    connStats.lastEventText = msg.text;
    connStats.lastActiveSeq = this._eventSequence + 1;

    if (msg.onDeliverStates) {
      for (const [agId, nextSt] of Object.entries(msg.onDeliverStates)) {
        this._applyAgentStatusIfAllowed(agId, nextSt);
      }
    }
    if (msg.completesTaskFor && !this._isStoppedState(msg.completesTaskFor)) {
      this._completedTasks.add(msg.completesTaskFor);
    }
    if (msg.alsoCompletesTaskFor && !this._isStoppedState(msg.alsoCompletesTaskFor)) {
      this._completedTasks.add(msg.alsoCompletesTaskFor);
    }
    if (msg.isScenarioEvent) {
      this._completedScenarioEvents += 1;
    }

    this._updateWorkOnScenarioDelivery(msg);

    if (msg.kind === "continuity") {
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "continuity.summary_delivered",
        text: msg.text,
        outcome: "Summary delivered",
        summaryId: msg.summaryId,
        messageId: msg.id,
      });
    } else if (msg.kind === "lifecycle") {
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category: "lifecycle",
        type: "agent.lifecycle_notice",
        text: msg.text,
        outcome: "Delivered",
        messageId: msg.id,
      });
    } else {
      const category = msg.reuse
        ? "reuse"
        : msg.findingId
          ? "finding"
          : "delivered";
      this._appendEvent({
        from: msg.from,
        to: msg.to,
        connectionId: msg.connectionId,
        category,
        type: msg.findingId
          ? "finding.delivered"
          : msg.reuse
            ? "context.reused"
            : "message.delivered",
        text: msg.text,
        outcome: msg.reuse
          ? "Context reused"
          : msg.findingId
            ? `Delivered (${msg.findingId})`
            : "Delivered",
        findingId: msg.findingId,
        reuse: msg.reuse,
        messageId: msg.id,
      });
    }

    this._checkRunCompletion();
    this._emit();
  }

  /**
   * Called when PolicyStore commits a new revision.
   * Conservatively cancels any in-transit messages whose route was revoked and logs both events.
   */
  notifyPolicyRevision(revisionRecord) {
    if (!revisionRecord) return [];

    this._appendEvent({
      from: null,
      to: null,
      connectionId: null,
      category: "policy",
      type: "policy.updated",
      text: revisionRecord.summary,
      outcome: `Policy v${revisionRecord.revision}`,
    });

    const cancelled = [];
    for (const [id, msg] of Array.from(this._inTransit.entries())) {
      if (!this._policyStore.canSend(msg.from, msg.to)) {
        this._inTransit.delete(id);
        this._agentStats[msg.to].pending = Math.max(
          0,
          this._agentStats[msg.to].pending - 1
        );
        const connStats = this._ensureConnStats(msg.connectionId);
        connStats.inTransit = Math.max(0, connStats.inTransit - 1);
        this._metrics.denied += 1;
        if (msg.isScenarioEvent) {
          this._completedScenarioEvents += 1;
        }
        cancelled.push({ ...msg, status: "denied" });
        this._appendEvent({
          from: msg.from,
          to: msg.to,
          connectionId: msg.connectionId,
          category: "denied",
          type: "message.revoked",
          text: `In-transit message cancelled by policy v${revisionRecord.revision}: ${msg.text}`,
          outcome: "Cancelled (revoked)",
          findingId: msg.findingId,
          messageId: msg.id,
        });
      }
    }

    this._checkRunCompletion();
    this._emit();
    return cancelled;
  }

  _hasPendingDeferredWork() {
    for (const q of this._deferredInbound.values()) {
      if (q.length > 0) return true;
    }
    for (const q of this._deferredOutbound.values()) {
      if (q.length > 0) return true;
    }
    return false;
  }

  _checkRunCompletion() {
    if (
      this._waveCursor >= SIMULATION_WAVES.length &&
      this._inTransit.size === 0 &&
      this._scheduledTimers.size === 0 &&
      this._pausedRemainingTimers.length === 0 &&
      !this._hasPendingDeferredWork()
    ) {
      if (this._status !== "Complete") {
        this._status = "Complete";
        this._appendEvent({
          from: "orchestrator",
          to: null,
          connectionId: null,
          category: "state",
          type: "run.completed",
          text: "Simulated run finished.",
          outcome: "Complete",
        });
      }
    }
  }

  _dispatchWave(waveIndex, autoChain) {
    if (waveIndex >= SIMULATION_WAVES.length) {
      this._checkRunCompletion();
      this._emit();
      return;
    }

    const wave = SIMULATION_WAVES[waveIndex];
    this._waveCursor = waveIndex + 1;

    for (const item of wave.events) {
      if (item.delayInWaveMs > 0) {
        this._scheduleTimer(
          item.delayInWaveMs,
          () => {
            this._dispatchScenarioItem(item, waveIndex, true);
          },
          { kind: "wave_item", waveIndex }
        );
      } else {
        this._dispatchScenarioItem(item, waveIndex, true);
      }
    }

    if (autoChain && this._waveCursor < SIMULATION_WAVES.length) {
      this._nextWaveTimerKey = this._scheduleTimer(
        wave.nextWaveDelayMs,
        () => {
          this._nextWaveTimerKey = null;
          if (this._status === "Running") {
            this._dispatchWave(this._waveCursor, true);
          }
        },
        { kind: "next_wave" }
      );
    }
  }

  start() {
    if (this._status === "Running") return;
    if (this._status === "Complete") {
      this.reset();
    }
    this._status = "Running";
    this._animationsFrozen = false;
    this._emit();
    if (this._pausedRemainingTimers.length > 0) {
      this._resumeSavedTimers(true);
    } else if (this._waveCursor < SIMULATION_WAVES.length) {
      this._dispatchWave(this._waveCursor, true);
    }
  }

  pause() {
    if (this._status !== "Running") return;
    this._status = "Paused";
    this._animationsFrozen = true;
    const now = this._now();
    this._pausedRemainingTimers = [];
    for (const [key, entry] of Array.from(this._scheduledTimers.entries())) {
      // Keep individual agent lifecycle transitions running so Pausing/Stopping still settle cleanly.
      if (entry.meta && entry.meta.kind === "lifecycle_transition") {
        continue;
      }
      this._clearTimeout(entry.handle);
      this._scheduledTimers.delete(key);
      const elapsedSim = Math.max(
        0,
        (now - entry.startedAt) * entry.speedAtSchedule
      );
      const simRemainingMs = Math.max(0, entry.simRemainingMs - elapsedSim);
      this._pausedRemainingTimers.push({
        simRemainingMs,
        callback: entry.callback,
        meta: entry.meta,
      });
    }
    this._nextWaveTimerKey = null;
    this._emit();
  }

  resume() {
    if (this._status !== "Paused") return;
    this._status = "Running";
    this._animationsFrozen = false;
    this._emit();
    this._resumeSavedTimers(true);
  }

  _resumeSavedTimers(ensureWaveChain) {
    const saved = this._pausedRemainingTimers.slice();
    this._pausedRemainingTimers = [];
    let hasNextWave = false;
    for (const item of saved) {
      if (item.meta && item.meta.kind === "next_wave") {
        hasNextWave = true;
      }
      this._scheduleTimer(item.simRemainingMs, item.callback, item.meta);
    }
    if (
      ensureWaveChain &&
      !hasNextWave &&
      this._waveCursor < SIMULATION_WAVES.length
    ) {
      const delay = this._inTransit.size > 0 ? 1200 : 250;
      this._nextWaveTimerKey = this._scheduleTimer(
        delay,
        () => {
          this._nextWaveTimerKey = null;
          if (this._status === "Running") {
            this._dispatchWave(this._waveCursor, true);
          }
        },
        { kind: "next_wave" }
      );
    }
  }

  /**
   * Deterministically advances one complete wave (preserving concurrent dispatches).
   * Never auto-chains into subsequent waves.
   */
  step() {
    if (this._status === "Running") return;
    if (this._status === "Complete") return;

    this._animationsFrozen = false;

    if (this._pausedRemainingTimers.length > 0) {
      const saved = this._pausedRemainingTimers.slice();
      this._pausedRemainingTimers = [];
      let flushedItem = false;
      for (const item of saved) {
        if (item.meta && item.meta.kind === "wave_item") {
          flushedItem = true;
          item.callback();
        }
      }
      if (flushedItem) {
        this._status =
          this._waveCursor >= SIMULATION_WAVES.length &&
          this._inTransit.size === 0 &&
          !this._hasPendingDeferredWork()
            ? "Complete"
            : "Paused";
        this._emit();
        return;
      }
    }

    if (this._waveCursor >= SIMULATION_WAVES.length) {
      this._checkRunCompletion();
      this._emit();
      return;
    }

    this._status = "Paused";
    this._dispatchWave(this._waveCursor, false);
    this._emit();
  }

  /**
   * Resets run state, timers, and in-transit messages without erasing user-edited permissions.
   */
  reset() {
    this._runEpoch += 1;
    this._clearAllTimers();
    this._initRunState();
    this._emit();
  }

  replay() {
    this.reset();
    this.start();
  }

  dispose() {
    this._runEpoch += 1;
    this._clearAllTimers();
    this._listeners.clear();
  }

  getSnapshot() {
    const statuses = Object.values(this._agentStatuses);
    const activeAgents = statuses.filter(
      (s) => s === "Working" || s === "Reporting"
    ).length;
    const pausedAgents = statuses.filter(
      (s) => s === "Paused" || s === "Pausing"
    ).length;
    const stoppedAgents = statuses.filter(
      (s) => s === "Stopped" || s === "Stopping"
    ).length;
    const blockedTasks = statuses.filter((s) => s === "Blocked").length;

    let pendingMessages = 0;
    for (const q of this._deferredInbound.values()) {
      pendingMessages += q.length;
    }

    const agentStatsCopy = {};
    for (const [id, st] of Object.entries(this._agentStats)) {
      agentStatsCopy[id] = Object.freeze({
        sent: st.sent,
        received: st.received,
        pending: st.pending + (this._deferredInbound.get(id)?.length || 0),
        findings: Object.freeze(st.findings.slice()),
      });
    }

    const agentLifecycleCopy = {};
    for (const agent of this._agents) {
      const w = this._agentWork[agent.id];
      agentLifecycleCopy[agent.id] = Object.freeze({
        status: this._agentStatuses[agent.id],
        taskId: w.taskId,
        lastKnownProgress: w.lastKnownProgress,
        completedWork: Object.freeze(w.completedWork.slice()),
        pendingWork: Object.freeze(w.pendingWork.slice()),
        artifactRefs: Object.freeze(w.artifactRefs.slice()),
        validationStatus: w.validationStatus,
        contextVersionId: w.contextVersionId,
        deferredCount: this._deferredInbound.get(agent.id)?.length || 0,
        blockedBy: w.blockedBy,
        lastSummary: w.lastSummary,
      });
    }

    const connStatsCopy = {};
    for (const [id, st] of Object.entries(this._connectionStats)) {
      connStatsCopy[id] = Object.freeze({ ...st });
    }

    return Object.freeze({
      id: this._runId,
      workspace: this._workspace,
      objective: this._objective,
      mode: this.mode,
      simulated: this.simulated,
      status: this._status,
      playbackSpeed: this._playbackSpeed,
      animationsFrozen: this._animationsFrozen,
      totalScenarioEvents: TOTAL_SCENARIO_EVENTS,
      dispatchedScenarioEvents: this._dispatchedScenarioEvents,
      completedScenarioEvents: this._completedScenarioEvents,
      totalWaves: SIMULATION_WAVES.length,
      currentWave: this._waveCursor,
      policyRevision: this._policyStore.revision,
      agentStatuses: Object.freeze({ ...this._agentStatuses }),
      agentLifecycle: Object.freeze(agentLifecycleCopy),
      agentStats: Object.freeze(agentStatsCopy),
      connectionStats: Object.freeze(connStatsCopy),
      metrics: Object.freeze({
        simulated: true,
        delivered: this._metrics.delivered,
        inTransit: this._inTransit.size,
        pendingMessages,
        denied: this._metrics.denied,
        failed: this._metrics.failed,
        reused: this._metrics.reused,
        tasksCompleted: this._completedTasks.size,
        tasksTotal: this._agents.length,
        blockedTasks,
        activeAgents,
        pausedAgents,
        stoppedAgents,
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        durationMs: null,
      }),
      inTransitMessages: Object.freeze(
        Array.from(this._inTransit.values()).map((m) => Object.freeze({ ...m }))
      ),
      events: Object.freeze(this._events.slice()),
    });
  }
}

  // --- graph-view.js ---

/**
 * SVG Communication Map renderer with independent world-coordinate camera.
 *
 * Performs incremental partial DOM updates so active message animations are never
 * reset when selecting nodes, changing filters, panning, zooming, or updating counters.
 */




const EDGE_PAN_MARGIN_PX = 36;
const EDGE_PAN_MAX_STEP_PX = 12;

class GraphView {
  /**
   * @param {{
   *   svgEl: SVGSVGElement,
   *   edgesLayerEl: SVGGElement,
   *   nodesLayerEl: SVGGElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   nodePositions: Record<string, {x:number,y:number}>,
   *   onSelectAgent: (agentId: string) => void,
   *   onSelectConnection: (connectionId: string) => void,
   *   onNodeMove: (agentId: string, pos: {x:number,y:number}) => void,
   *   onNodeMoveEnd?: () => void,
   *   onCameraChange?: (camera: {x:number,y:number,zoom:number}) => void,
   *   onCameraChangeEnd?: (camera: {x:number,y:number,zoom:number}) => void,
   *   onBackgroundClick?: () => void,
   *   camera?: {x:number,y:number,zoom:number} | null,
   *   webCanvas?: boolean,
   * }} options
   */
  constructor(options) {
    this._svg = options.svgEl;
    this._doc = options.svgEl.ownerDocument || document;
    this._canvasEl = options.svgEl.parentElement || null;
    this._edgesLayer = options.edgesLayerEl;
    this._nodesLayer = options.nodesLayerEl;
    this._agents = options.agents;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._nodePositions = options.nodePositions;
    this._onSelectAgent = options.onSelectAgent;
    this._onSelectConnection = options.onSelectConnection;
    this._onNodeMove = options.onNodeMove;
    this._onNodeMoveEnd = options.onNodeMoveEnd;
    this._onCameraChange = options.onCameraChange;
    this._onCameraChangeEnd = options.onCameraChangeEnd;
    this._onBackgroundClick = options.onBackgroundClick;

    this._edgeElements = new Map();
    this._edgeGeometries = new Map();
    this._nodeElements = new Map();
    this._hoveredAgentId = null;
    this._focusedAgentId = null;
    this._lastRenderState = null;
    this._legendRelEl = this._doc.getElementById ? this._doc.getElementById("legendRelKey") : null;
    this._webCanvas = Boolean(options.webCanvas);
    this._zoom = 1;
    this._camera = normalizeCamera(options.camera || { x: 0, y: 0, zoom: 1 });
    this._viewport = { width: VIEWBOX.width, height: VIEWBOX.height };
    this._dragState = null;
    this._panState = null;
    this._activePointers = new Map();
    this._pinchState = null;
    this._autoPanRaf = null;
    this._guides = [];
    this._abort = typeof AbortController === "function" ? new AbortController() : null;

    this._buildNodes();

    if (this._webCanvas) {
      this._svg.setAttribute("preserveAspectRatio", "xMinYMin meet");
      this._measureViewport();
      this._applyCamera(false);
      this._attachCanvasInteractions();

      const observed = this._canvasEl || this._svg;
      if (typeof ResizeObserver === "function" && observed) {
        this._resizeObserver = new ResizeObserver(([entry]) => {
          const w = entry?.contentRect?.width;
          const h = entry?.contentRect?.height;
          if (!w || !h) return;
          if (Math.abs(w - this._viewport.width) < 0.5 && Math.abs(h - this._viewport.height) < 0.5) {
            return;
          }
          // Preserve camera pan and zoom across panel toggles and browser resizes.
          this._viewport = { width: w, height: h };
          this._applyCamera(false);
        });
        this._resizeObserver.observe(observed);
      }
    }
  }

  dispose() {
    this._resizeObserver?.disconnect();
    this._abort?.abort();
    this._stopAutoPan();
    this._clearGuides();
    this._setInteracting(false);
  }

  _setInteracting(active, mode = "") {
    const body = this._doc?.body;
    if (body?.classList) {
      body.classList.toggle("graph-interacting", Boolean(active));
    }
    if (this._canvasEl?.classList) {
      this._canvasEl.classList.toggle("is-dragging", Boolean(active && mode === "drag"));
      this._canvasEl.classList.toggle("is-panning", Boolean(active && mode === "pan"));
    }
  }

  _measureViewport() {
    const target = this._canvasEl || this._svg;
    if (target && typeof target.getBoundingClientRect === "function") {
      const rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this._viewport = { width: rect.width, height: rect.height };
        return this._viewport;
      }
    }
    return this._viewport;
  }

  _getSvgRect() {
    if (typeof this._svg.getBoundingClientRect === "function") {
      const rect = this._svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this._viewport = { width: rect.width, height: rect.height };
        return rect;
      }
    }
    return null;
  }

  clientToWorld(clientX, clientY) {
    if (this._webCanvas) {
      const rect = this._getSvgRect();
      if (rect) {
        return screenToWorld(clientX - rect.left, clientY - rect.top, this._camera);
      }
      return screenToWorld(clientX, clientY, this._camera);
    }
    // Legacy DashboardController mode
    if (typeof this._svg.getBoundingClientRect !== "function" || !this._svg.viewBox) {
      return { x: clientX, y: clientY };
    }
    const matrix = this._svg.getScreenCTM?.();
    if (matrix) return new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    const rect = this._svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: clientX, y: clientY };
    const vb = this._svg.viewBox.baseVal || {
      x: 0,
      y: 0,
      width: VIEWBOX.width,
      height: VIEWBOX.height,
    };
    return {
      x: vb.x + ((clientX - rect.left) / rect.width) * vb.width,
      y: vb.y + ((clientY - rect.top) / rect.height) * vb.height,
    };
  }

  worldToClient(worldX, worldY) {
    const pt = worldToScreen(worldX, worldY, this._camera);
    const rect = this._getSvgRect();
    if (!rect) return pt;
    return { x: rect.left + pt.x, y: rect.top + pt.y };
  }

  _applyCamera(notify = true) {
    if (!this._webCanvas) return;
    const vb = computeCameraViewBox(this._camera, this._viewport.width, this._viewport.height);
    this._svg.setAttribute(
      "viewBox",
      `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.width.toFixed(2)} ${vb.height.toFixed(2)}`
    );
    this._zoom = this._camera.zoom;

    // Sync lightweight CSS dot grid to camera without adding SVG elements.
    if (this._canvasEl?.style) {
      const step = Math.max(10, Math.round(24 * this._camera.zoom * 100) / 100);
      const ox = (((-this._camera.x * this._camera.zoom) % step) + step) % step;
      const oy = (((-this._camera.y * this._camera.zoom) % step) + step) % step;
      this._canvasEl.style.backgroundSize = `${step}px ${step}px`;
      this._canvasEl.style.backgroundPosition = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
    }
    if (this._svg.dataset) {
      this._svg.dataset.zoomTier = this._camera.zoom < 0.55 ? "far" : "normal";
    }
    if (notify) {
      this._onCameraChange?.(this.getCamera());
    }
  }

  getCamera() {
    return { ...this._camera };
  }

  setCamera(camera, { notify = true, persist = false } = {}) {
    this._camera = normalizeCamera(camera, this._camera);
    this._zoom = this._camera.zoom;
    if (this._webCanvas) {
      this._measureViewport();
      this._applyCamera(notify);
      if (persist) this._onCameraChangeEnd?.(this.getCamera());
    }
    return this.getCamera();
  }

  setZoom(zoom, anchorScreenPoint = null) {
    if (this._webCanvas) {
      this._measureViewport();
      const sx = anchorScreenPoint?.x ?? this._viewport.width / 2;
      const sy = anchorScreenPoint?.y ?? this._viewport.height / 2;
      this._camera = zoomCameraAtPoint(this._camera, zoom, sx, sy);
      this._applyCamera(true);
      return this._camera.zoom;
    }
    // Legacy DashboardController behavior
    const clamped = Math.max(0.6, Math.min(1.8, Math.round(zoom * 100) / 100));
    this._zoom = clamped;
    const vbW = VIEWBOX.width / clamped;
    const vbH = VIEWBOX.height / clamped;
    const vbX = (VIEWBOX.width - vbW) / 2;
    const vbY = (VIEWBOX.height - vbH) / 2;
    this._svg.setAttribute(
      "viewBox",
      `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`
    );
    return clamped;
  }

  zoomAtClientPoint(nextZoom, clientX, clientY) {
    if (!this._webCanvas) return this.setZoom(nextZoom);
    const rect = this._getSvgRect();
    const sx = rect ? clientX - rect.left : clientX;
    const sy = rect ? clientY - rect.top : clientY;
    this._camera = zoomCameraAtPoint(this._camera, nextZoom, sx, sy);
    this._applyCamera(true);
    return this._camera.zoom;
  }

  panByScreenDelta(dxScreen, dyScreen) {
    if (!this._webCanvas) return this.getCamera();
    this._camera = panCameraByScreenDelta(this._camera, dxScreen, dyScreen);
    this._applyCamera(true);
    return this.getCamera();
  }

  panByWorldDelta(dxWorld, dyWorld) {
    if (!this._webCanvas) return this.getCamera();
    this._camera = normalizeCamera({
      x: this._camera.x + dxWorld,
      y: this._camera.y + dyWorld,
      zoom: this._camera.zoom,
    });
    this._applyCamera(true);
    return this.getCamera();
  }

  getZoom() {
    return this._webCanvas ? this._camera.zoom : this._zoom;
  }

  fitToView(options = {}) {
    if (this._webCanvas) {
      this._measureViewport();
      this._camera = computeFitCamera(
        this._agents,
        this._nodePositions,
        this._viewport.width,
        this._viewport.height,
        options
      );
      this._applyCamera(true);
      this._onCameraChangeEnd?.(this.getCamera());
      return this._camera.zoom;
    }
    return this.setZoom(1);
  }

  resetZoom() {
    if (this._webCanvas) {
      this._measureViewport();
      this._camera = computeResetZoomCamera(
        this._camera,
        this._viewport.width,
        this._viewport.height
      );
      this._applyCamera(true);
      this._onCameraChangeEnd?.(this.getCamera());
      return this._camera.zoom;
    }
    return this.setZoom(1);
  }

  _fitSvgText(textEl, fullText, maxWidthPx, avgCharPx) {
    const value = String(fullText || "");
    textEl.setAttribute("data-full-text", value);
    textEl.textContent = value;
    if (!value) return;

    if (typeof textEl.getComputedTextLength === "function") {
      try {
        const measured = textEl.getComputedTextLength();
        if (measured > 0) {
          if (measured <= maxWidthPx) return;
          let lo = 1;
          let hi = value.length - 1;
          let best = "…";
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const candidate = `${value.slice(0, mid).trimEnd()}…`;
            textEl.textContent = candidate;
            if (textEl.getComputedTextLength() <= maxWidthPx) {
              best = candidate;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          textEl.textContent = best;
          return;
        }
      } catch {
        // Fall through to deterministic character-budget truncation.
      }
    }

    const maxChars = Math.max(4, Math.floor(maxWidthPx / avgCharPx));
    if (value.length > maxChars) {
      textEl.textContent = `${value.slice(0, maxChars - 1).trimEnd()}…`;
    }
  }

  refitLabels() {
    for (const entry of this._nodeElements.values()) {
      const { agent, nameText, roleText, statusText } = entry;
      this._fitSvgText(nameText, agent.name, agent.w - 54, 9.2);
      this._fitSvgText(roleText, agent.role, agent.w - 26, 6.6);
      const fullStatus = statusText.getAttribute("data-full-text") || statusText.textContent;
      this._fitSvgText(statusText, fullStatus, agent.w - 39, 6.6);
    }
  }

  _clearGuides() {
    for (const line of this._guides.splice(0)) {
      line.parentNode?.removeChild(line);
    }
  }

  _stopAutoPan() {
    if (this._autoPanRaf !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._autoPanRaf);
    }
    this._autoPanRaf = null;
  }

  _buildNodes() {
    this._nodesLayer.replaceChildren();
    this._nodeElements.clear();

    for (const agent of this._agents) {
      const pos = this._nodePositions[agent.id] || { x: agent.x, y: agent.y };
      const clipId = `clip-node-${agent.id}`;
      const g = createSvgEl(this._doc, "g", {
        class: `node${agent.id === "orchestrator" ? " hub" : ""}`,
        id: `node-${agent.id}`,
        "data-agent-id": agent.id,
        "data-status": "Waiting",
        transform: `translate(${pos.x} ${pos.y})`,
        tabindex: "0",
        role: "button",
        "aria-label": `${agent.name} — ${agent.role}, status Waiting`,
      });

      const titleEl = createSvgEl(
        this._doc,
        "title",
        {},
        `${agent.name}\n${agent.role}\nStatus: Waiting`
      );
      const clipPath = createSvgEl(this._doc, "clipPath", { id: clipId });
      clipPath.appendChild(
        createSvgEl(this._doc, "rect", {
          x: "2",
          y: "2",
          width: String(Math.max(0, agent.w - 4)),
          height: String(Math.max(0, agent.h - 4)),
          rx: "6",
        })
      );
      const bg = createSvgEl(this._doc, "rect", {
        class: "node-bg",
        width: agent.w,
        height: agent.h,
        rx: "7",
      });
      const contentGroup = createSvgEl(this._doc, "g", {
        class: "node-content",
        "clip-path": `url(#${clipId})`,
      });
      const icon = createSvgEl(this._doc, "path", {
        class: "icon",
        d: AGENT_ICONS[agent.icon] || AGENT_ICONS.code,
        transform: "translate(13 14) scale(0.8)",
      });
      const nameText = createSvgEl(
        this._doc,
        "text",
        { class: "name", x: "42", y: "27" },
        agent.name
      );
      const roleText = createSvgEl(
        this._doc,
        "text",
        { class: "role", x: "14", y: "48" },
        agent.role
      );
      const statusDot = createSvgEl(this._doc, "circle", {
        class: "status-dot",
        cx: "17",
        cy: "68",
        r: "3.5",
      });
      const statusText = createSvgEl(
        this._doc,
        "text",
        { class: "status", id: `status-${agent.id}`, x: "27", y: "72" },
        "Waiting"
      );

      contentGroup.append(icon, nameText, roleText, statusDot, statusText);
      g.append(titleEl, clipPath, bg, contentGroup);
      bindActivate(g, (event) => {
        if (event.detail && this._movedNode === g) return;
        this._onSelectAgent(agent.id);
      });
      this._attachNodeHighlight(g, agent);
      this._attachNodeDrag(g, agent);

      this._nodesLayer.appendChild(g);
      this._nodeElements.set(agent.id, {
        g,
        titleEl,
        nameText,
        roleText,
        statusText,
        agent,
      });
    }
    this.refitLabels();
  }

  _attachNodeHighlight(nodeEl, agent) {
    if (typeof nodeEl.addEventListener !== "function") return;
    // pointerenter/pointerleave do not bubble from child elements, preventing hover flicker.
    nodeEl.addEventListener("pointerenter", () => {
      if (this._hoveredAgentId === agent.id) return;
      this._hoveredAgentId = agent.id;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("pointerleave", () => {
      if (this._hoveredAgentId !== agent.id) return;
      this._hoveredAgentId = null;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("focusin", () => {
      if (this._focusedAgentId === agent.id) return;
      this._focusedAgentId = agent.id;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("focusout", (ev) => {
      if (ev?.relatedTarget && typeof nodeEl.contains === "function" && nodeEl.contains(ev.relatedTarget)) {
        return;
      }
      if (this._focusedAgentId !== agent.id) return;
      this._focusedAgentId = null;
      this._applyHighlightState();
    });
    // Support direct focus/blur events in lightweight DOM harnesses where focusin/focusout may not fire.
    nodeEl.addEventListener("focus", () => {
      if (this._focusedAgentId === agent.id) return;
      this._focusedAgentId = agent.id;
      this._applyHighlightState();
    });
    nodeEl.addEventListener("blur", () => {
      if (this._focusedAgentId !== agent.id) return;
      this._focusedAgentId = null;
      this._applyHighlightState();
    });
  }

  _resolveHighlightAgentId(selection) {
    if (this._hoveredAgentId && this._agentById[this._hoveredAgentId]) {
      return this._hoveredAgentId;
    }
    if (this._focusedAgentId && this._agentById[this._focusedAgentId]) {
      return this._focusedAgentId;
    }
    if (selection?.type === "agent" && this._agentById[selection.id]) {
      return selection.id;
    }
    return null;
  }

  getActiveHighlightAgentId() {
    return this._resolveHighlightAgentId(this._lastRenderState?.selection);
  }

  /**
   * Applies interaction-based connection and node highlighting incrementally using
   * only existing graph connection permissions and DOM class updates.
   * Never recomputes layout, mutates workspace state, or triggers persistence/audit calls.
   */
  _applyHighlightState() {
    const state = this._lastRenderState;
    if (!state) return;
    const {
      connections,
      selection,
      activeConnectionIds,
      recentConnectionIds,
      filterMode,
      pendingPairIds,
    } = state;

    const focusAgentId = this._resolveHighlightAgentId(selection);
    const relatedAgentIds = new Set();
    const highlightedEdgeRefs = [];

    for (const conn of connections) {
      const refs = this._edgeElements.get(conn.id);
      if (!refs) continue;

      const isActive = activeConnectionIds.has(conn.id);
      const isRecent = recentConnectionIds.has(conn.id);
      const isSelected =
        selection &&
        selection.type === "connection" &&
        selection.id === conn.id;
      const isPending = pendingPairIds && pendingPairIds.has(conn.id);
      const isHidden =
        (filterMode === "active" && !isActive) ||
        (filterMode === "recent" && !isActive && !isRecent);

      let relation = null;
      let isDimmed = false;

      if (focusAgentId && !isHidden) {
        const isA = conn.agentA === focusAgentId;
        const isB = conn.agentB === focusAgentId;
        if (isA || isB) {
          // Derive direction strictly from actual directed communication permissions.
          const canSend = isA ? Boolean(conn.aToB) : Boolean(conn.bToA);
          const canReceive = isA ? Boolean(conn.bToA) : Boolean(conn.aToB);
          if (canSend && canReceive) {
            relation = "bidirectional";
          } else if (canSend) {
            relation = "outgoing";
          } else if (canReceive) {
            relation = "incoming";
          }
          if (relation) {
            relatedAgentIds.add(isA ? conn.agentB : conn.agentA);
            highlightedEdgeRefs.push(refs);
          }
        } else if (!isActive && !isSelected) {
          isDimmed = true;
        }
      }

      const cls = ["edge"];
      if (conn.peer) cls.push("peer");
      if (conn.aToB) cls.push("dir-ab");
      if (conn.bToA) cls.push("dir-ba");
      if (conn.bidirectional) cls.push("bi");
      if (relation) cls.push(`rel-${relation}`);
      if (isSelected) cls.push("selected");
      if (isActive) cls.push("active");
      if (isPending) cls.push("pending-edit");
      if (isDimmed) {
        cls.push("inactive");
        cls.push("dimmed");
      }
      if (isHidden) cls.push("hidden");
      refs.line.setAttribute("class", cls.join(" "));

      if (relation) {
        refs.line.setAttribute("data-relation", relation);
      } else {
        refs.line.removeAttribute?.("data-relation");
        if (!refs.line.removeAttribute) refs.line.setAttribute("data-relation", "");
      }

      refs.hit.classList.toggle("hidden", isHidden);
      refs.hit.setAttribute("tabindex", isHidden ? "-1" : "0");
      if (refs.label) {
        refs.label.classList.toggle("hidden", isHidden);
        refs.label.classList.toggle("dimmed", Boolean(isDimmed));
        refs.label.classList.toggle("rel-highlight", Boolean(relation));
      }
    }

    // Raise highlighted edges above dimmed edges in SVG paint order without rebuilding DOM.
    if (highlightedEdgeRefs.length > 0) {
      for (const refs of highlightedEdgeRefs) {
        this._edgesLayer.appendChild(refs.line);
        this._edgesLayer.appendChild(refs.hit);
        if (refs.label) this._edgesLayer.appendChild(refs.label);
      }
    }

    for (const agent of this._agents) {
      const refs = this._nodeElements.get(agent.id);
      if (!refs) continue;
      const isFocusSubject = focusAgentId === agent.id;
      const isRelated = Boolean(focusAgentId && relatedAgentIds.has(agent.id));
      const isUnrelated = Boolean(focusAgentId && !isFocusSubject && !isRelated);
      refs.g.classList.toggle("focus-subject", isFocusSubject);
      refs.g.classList.toggle("related", isRelated);
      refs.g.classList.toggle("dimmed", isUnrelated);
    }

    if (this._svg.dataset) {
      if (focusAgentId) this._svg.dataset.highlightAgent = focusAgentId;
      else delete this._svg.dataset.highlightAgent;
    }
    if (this._legendRelEl) {
      this._legendRelEl.classList.toggle("hidden", !focusAgentId);
    }
  }

  _attachCanvasInteractions() {
    const target = this._canvasEl || this._svg;
    if (!target || typeof target.addEventListener !== "function") return;
    const opt = this._abort ? { signal: this._abort.signal } : undefined;

    // Make canvas keyboard-focusable for accessible pan/zoom shortcuts.
    if (this._canvasEl) {
      this._canvasEl.setAttribute("tabindex", "0");
      this._canvasEl.setAttribute("role", "region");
      this._canvasEl.setAttribute(
        "aria-label",
        "Interactive agent workspace. Drag background to pan, scroll to zoom, use arrow keys to pan, + or - to zoom, 0 to reset zoom, F to fit view."
      );
    }

    const isInteractiveChild = (el) => {
      if (!el || typeof el.closest !== "function") return false;
      return Boolean(el.closest(".node, .edge-hit"));
    };

    const endPan = (ev, cancelled = false) => {
      if (ev?.pointerId !== undefined) {
        this._activePointers.delete(ev.pointerId);
      }
      if (this._pinchState && this._activePointers.size < 2) {
        this._pinchState = null;
        this._setInteracting(false);
        this._onCameraChangeEnd?.(this.getCamera());
      }
      if (!this._panState) return;
      if (ev?.pointerId !== undefined && ev.pointerId !== this._panState.pointerId) return;
      const { moved } = this._panState;
      this._panState = null;
      this._setInteracting(false);
      if (moved) {
        this._suppressBackgroundClick = true;
        this._onCameraChangeEnd?.(this.getCamera());
      } else if (!cancelled && this._activePointers.size === 0) {
        this._onBackgroundClick?.();
      }
    };

    target.addEventListener(
      "pointerdown",
      (ev) => {
        if (ev.button !== undefined && ev.button !== 0 && ev.button !== 1) return;
        if (this._dragState) return;
        if (
          this._doc?.body?.classList?.contains("dock-dragging") ||
          this._doc?.body?.classList?.contains("dock-resizing")
        ) {
          return;
        }
        if (isInteractiveChild(ev.target)) return;
        this._suppressBackgroundClick = false;

        const pid = ev.pointerId ?? 0;
        this._activePointers.set(pid, { clientX: ev.clientX, clientY: ev.clientY });

        // Two-pointer touch pinch zoom anchored at midpoint.
        if (this._activePointers.size === 2) {
          this._panState = null;
          const pts = Array.from(this._activePointers.values());
          const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY) || 1;
          this._pinchState = {
            startDist: dist,
            startZoom: this._camera.zoom,
          };
          this._setInteracting(true, "pan");
          return;
        }

        this._panState = {
          pointerId: pid,
          startClientX: ev.clientX,
          startClientY: ev.clientY,
          startCamX: this._camera.x,
          startCamY: this._camera.y,
          moved: false,
        };
        if (typeof target.setPointerCapture === "function") {
          try {
            target.setPointerCapture(pid);
          } catch {
            // Ignore pointer capture failures in headless/mock environments.
          }
        }
      },
      opt
    );

    target.addEventListener(
      "pointermove",
      (ev) => {
        const pid = ev.pointerId ?? 0;
        if (this._activePointers.has(pid)) {
          this._activePointers.set(pid, { clientX: ev.clientX, clientY: ev.clientY });
        }

        if (this._pinchState && this._activePointers.size >= 2) {
          const pts = Array.from(this._activePointers.values());
          const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY);
          const midX = (pts[0].clientX + pts[1].clientX) / 2;
          const midY = (pts[0].clientY + pts[1].clientY) / 2;
          const nextZoom = clampZoom(
            this._pinchState.startZoom * (dist / this._pinchState.startDist),
            this._camera.zoom
          );
          this.zoomAtClientPoint(nextZoom, midX, midY);
          return;
        }

        if (!this._panState || pid !== this._panState.pointerId) return;
        const dx = ev.clientX - this._panState.startClientX;
        const dy = ev.clientY - this._panState.startClientY;
        if (!this._panState.moved && Math.hypot(dx, dy) < 4) return;
        if (!this._panState.moved) {
          this._panState.moved = true;
          this._setInteracting(true, "pan");
        }
        this._camera = normalizeCamera({
          x: this._panState.startCamX - dx / this._camera.zoom,
          y: this._panState.startCamY - dy / this._camera.zoom,
          zoom: this._camera.zoom,
        });
        this._applyCamera(true);
      },
      opt
    );

    target.addEventListener("pointerup", (ev) => endPan(ev, false), opt);
    target.addEventListener("pointercancel", (ev) => endPan(ev, true), opt);
    target.addEventListener("lostpointercapture", (ev) => endPan(ev, true), opt);
    target.addEventListener(
      "pointerleave",
      () => {
        if (this._hoveredAgentId) {
          this._hoveredAgentId = null;
          this._applyHighlightState();
        }
      },
      opt
    );

    // Pointer-anchored wheel zoom. Never intercept Ctrl/Meta+wheel so native browser zoom works.
    target.addEventListener(
      "wheel",
      (ev) => {
        if (ev.ctrlKey || ev.metaKey) return;
        if (typeof ev.preventDefault === "function") ev.preventDefault();
        const delta = Number.isFinite(ev.deltaY) ? ev.deltaY : 0;
        if (delta === 0) return;
        const factor = Math.exp(-delta * 0.0014);
        const nextZoom = clampZoom(this._camera.zoom * factor, this._camera.zoom);
        if (Math.abs(nextZoom - this._camera.zoom) < 0.005) return;
        this.zoomAtClientPoint(nextZoom, ev.clientX, ev.clientY);
        this._onCameraChangeEnd?.(this.getCamera());
      },
      this._abort ? { passive: false, signal: this._abort.signal } : { passive: false }
    );

    // Accessible keyboard camera controls (preserve browser Ctrl/Meta/Alt shortcuts).
    target.addEventListener(
      "keydown",
      (ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (ev.target !== target && ev.target !== this._svg) return;
        const step = (ev.shiftKey ? 160 : 80) / this._camera.zoom;
        let handled = true;
        switch (ev.key) {
          case "ArrowLeft":
            this.panByWorldDelta(-step, 0);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "ArrowRight":
            this.panByWorldDelta(step, 0);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "ArrowUp":
            this.panByWorldDelta(0, -step);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "ArrowDown":
            this.panByWorldDelta(0, step);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "+":
          case "=":
            this.setZoom(this._camera.zoom + 0.15);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "-":
          case "_":
            this.setZoom(this._camera.zoom - 0.15);
            this._onCameraChangeEnd?.(this.getCamera());
            break;
          case "0":
            this.resetZoom();
            break;
          case "f":
          case "F":
            this.fitToView();
            break;
          default:
            handled = false;
        }
        if (handled && typeof ev.preventDefault === "function") {
          ev.preventDefault();
        }
      },
      opt
    );
  }

  _updateDraggedNodePosition(nodeEl, agent, clientX, clientY, shiftKey) {
    if (!this._dragState || this._dragState.agentId !== agent.id) return;
    const pt = this.clientToWorld(clientX, clientY);
    const rawX = pt.x - this._dragState.grabOffsetX;
    const rawY = pt.y - this._dragState.grabOffsetY;

    this._clearGuides();
    const vb = this._webCanvas
      ? computeCameraViewBox(this._camera, this._viewport.width, this._viewport.height)
      : { x: 0, y: 0, width: VIEWBOX.width, height: VIEWBOX.height };
    const snapThreshold = this._webCanvas ? 9 / Math.max(0.5, this._camera.zoom) : 9;

    const snap = (axis, value) => {
      if (!shiftKey) return value;
      let distance = snapThreshold;
      let aligned = value;
      for (const [id, pos] of Object.entries(this._nodePositions)) {
        if (id === agent.id || !pos) continue;
        const delta = Math.abs(pos[axis] - value);
        if (delta < distance) {
          if (!this._webCanvas && (pos[axis] < 16 || pos[axis] > (axis === "x" ? VIEWBOX.width - agent.w - 16 : VIEWBOX.height - agent.h - 16))) {
            continue;
          }
          aligned = pos[axis];
          distance = delta;
        }
      }
      if (distance < snapThreshold) {
        const line = createSvgEl(this._doc, "line", {
          class: "alignment-guide",
          x1: axis === "x" ? aligned : vb.x - 1000,
          x2: axis === "x" ? aligned : vb.x + vb.width + 1000,
          y1: axis === "y" ? aligned : vb.y - 1000,
          y2: axis === "y" ? aligned : vb.y + vb.height + 1000,
        });
        this._guides.push(line);
        this._nodesLayer.appendChild(line);
      }
      return aligned;
    };

    let nextX;
    let nextY;
    if (this._webCanvas) {
      nextX = clampWorldCoord(snap("x", Math.round(rawX)));
      nextY = clampWorldCoord(snap("y", Math.round(rawY)));
    } else {
      nextX = snap(
        "x",
        Math.round(Math.max(16, Math.min(VIEWBOX.width - agent.w - 16, rawX)))
      );
      nextY = snap(
        "y",
        Math.round(Math.max(16, Math.min(VIEWBOX.height - agent.h - 16, rawY)))
      );
    }

    this._nodePositions[agent.id] = { x: nextX, y: nextY };
    nodeEl.setAttribute("transform", `translate(${nextX} ${nextY})`);
    this._onNodeMove(agent.id, { x: nextX, y: nextY });
  }

  _scheduleEdgeAutoPan(nodeEl, agent) {
    if (!this._webCanvas || !this._dragState?.moved || typeof requestAnimationFrame !== "function") {
      return;
    }
    const rect = this._getSvgRect();
    if (!rect) return;

    const computeEdgeVelocity = () => {
      if (!this._dragState?.moved) return { vx: 0, vy: 0 };
      const { lastClientX: cx, lastClientY: cy } = this._dragState;
      let vx = 0;
      let vy = 0;
      if (cx < rect.left + EDGE_PAN_MARGIN_PX) {
        vx = -Math.min(1, (rect.left + EDGE_PAN_MARGIN_PX - cx) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      } else if (cx > rect.right - EDGE_PAN_MARGIN_PX) {
        vx = Math.min(1, (cx - (rect.right - EDGE_PAN_MARGIN_PX)) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      }
      if (cy < rect.top + EDGE_PAN_MARGIN_PX) {
        vy = -Math.min(1, (rect.top + EDGE_PAN_MARGIN_PX - cy) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      } else if (cy > rect.bottom - EDGE_PAN_MARGIN_PX) {
        vy = Math.min(1, (cy - (rect.bottom - EDGE_PAN_MARGIN_PX)) / EDGE_PAN_MARGIN_PX) * EDGE_PAN_MAX_STEP_PX;
      }
      return { vx, vy };
    };

    const { vx, vy } = computeEdgeVelocity();
    if (vx === 0 && vy === 0) {
      this._stopAutoPan();
      return;
    }
    if (this._autoPanRaf !== null) return;

    const tick = () => {
      this._autoPanRaf = null;
      if (!this._dragState || !this._dragState.moved) return;
      const vel = computeEdgeVelocity();
      if (vel.vx === 0 && vel.vy === 0) return;
      this.panByWorldDelta(vel.vx / this._camera.zoom, vel.vy / this._camera.zoom);
      this._updateDraggedNodePosition(
        nodeEl,
        agent,
        this._dragState.lastClientX,
        this._dragState.lastClientY,
        this._dragState.shiftKey
      );
      this._autoPanRaf = requestAnimationFrame(tick);
    };
    this._autoPanRaf = requestAnimationFrame(tick);
  }

  _attachNodeDrag(nodeEl, agent) {
    if (typeof nodeEl.addEventListener !== "function") return;

    nodeEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      if (this._dragState) return;
      if (
        this._doc?.body?.classList?.contains("dock-dragging") ||
        this._doc?.body?.classList?.contains("dock-resizing")
      ) {
        return;
      }
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      this._movedNode = null;
      const startWorld = this.clientToWorld(ev.clientX, ev.clientY);
      const current = this._nodePositions[agent.id] || {
        x: agent.x,
        y: agent.y,
      };
      this._dragState = {
        agentId: agent.id,
        pointerId: ev.pointerId,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        lastClientX: ev.clientX,
        lastClientY: ev.clientY,
        shiftKey: Boolean(ev.shiftKey),
        grabOffsetX: startWorld.x - current.x,
        grabOffsetY: startWorld.y - current.y,
        originX: current.x,
        originY: current.y,
        moved: false,
      };
      if (typeof nodeEl.setPointerCapture === "function") {
        try {
          nodeEl.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore pointer capture errors in headless environments.
        }
      }
    });

    nodeEl.addEventListener("pointermove", (ev) => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      if (ev.pointerId !== this._dragState.pointerId) return;
      this._dragState.lastClientX = ev.clientX;
      this._dragState.lastClientY = ev.clientY;
      this._dragState.shiftKey = Boolean(ev.shiftKey);

      const screenDist = Math.hypot(
        ev.clientX - this._dragState.startClientX,
        ev.clientY - this._dragState.startClientY
      );
      if (!this._dragState.moved && screenDist < 6) return;
      if (!this._dragState.moved) {
        this._dragState.moved = true;
        this._setInteracting(true, "drag");
      }

      this._updateDraggedNodePosition(nodeEl, agent, ev.clientX, ev.clientY, Boolean(ev.shiftKey));
      this._scheduleEdgeAutoPan(nodeEl, agent);
    });

    const endDrag = (ev) => {
      if (!this._dragState || this._dragState.agentId !== agent.id) return;
      if (ev.pointerId !== this._dragState.pointerId) return;
      this._stopAutoPan();
      this._clearGuides();
      this._setInteracting(false);
      const { moved, originX, originY } = this._dragState;
      this._dragState = null;
      if (moved) {
        const interrupted = ev.type === "pointercancel" || ev.type === "lostpointercapture";
        if (
          this._webCanvas &&
          (interrupted ||
            !positionFree(agent, this._nodePositions[agent.id], this._nodePositions, this._agents))
        ) {
          this._nodePositions[agent.id] = { x: originX, y: originY };
          nodeEl.setAttribute("transform", `translate(${originX} ${originY})`);
          this._onNodeMove(agent.id, this._nodePositions[agent.id]);
        }
        this._movedNode = nodeEl;
        this._onNodeMoveEnd?.();
      }
    };

    nodeEl.addEventListener("pointerup", endDrag);
    nodeEl.addEventListener("pointercancel", endDrag);
    nodeEl.addEventListener("lostpointercapture", endDrag);
  }

  setAgents(agents, nodePositions) {
    this._stopAutoPan();
    this._clearGuides();
    this._setInteracting(false);
    this._dragState = null;
    this._movedNode = null;
    this._agents = agents;
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
    if (this._hoveredAgentId && !this._agentById[this._hoveredAgentId]) {
      this._hoveredAgentId = null;
    }
    if (this._focusedAgentId && !this._agentById[this._focusedAgentId]) {
      this._focusedAgentId = null;
    }
    if (nodePositions) {
      this._nodePositions = nodePositions;
    }
    this._buildNodes();
  }

  setNodePositions(nodePositions) {
    this._nodePositions = nodePositions;
    for (const agent of this._agents) {
      const entry = this._nodeElements.get(agent.id);
      const pos = nodePositions[agent.id] || { x: agent.x, y: agent.y };
      if (entry) {
        entry.g.setAttribute("transform", `translate(${pos.x} ${pos.y})`);
      }
    }
  }

  getRouteGeometry(connectionId) {
    return this._edgeGeometries.get(connectionId) || null;
  }

  /**
   * Synchronizes edges, active highlights, filter visibility, selection, and agent statuses
   * using incremental DOM updates.
   */
  render({
    connections,
    selection,
    agentStatuses,
    activeConnectionIds,
    recentConnectionIds,
    filterMode,
    pendingPairIds,
  }) {
    const visibleIds = new Set(connections.map((c) => c.id));

    for (const [id, refs] of Array.from(this._edgeElements.entries())) {
      if (!visibleIds.has(id)) {
        if (refs.line.parentNode) refs.line.parentNode.removeChild(refs.line);
        if (refs.hit.parentNode) refs.hit.parentNode.removeChild(refs.hit);
        if (refs.label && refs.label.parentNode) {
          refs.label.parentNode.removeChild(refs.label);
        }
        this._edgeElements.delete(id);
        this._edgeGeometries.delete(id);
      }
    }

    const computedGeometries = computeAllConnectionGeometries(
      connections,
      this._nodePositions,
      this._agents
    );

    for (const conn of connections) {
      const geom = computedGeometries.get(conn.id);
      this._edgeGeometries.set(conn.id, {
        ...geom,
        bidirectional: conn.bidirectional,
        agentA: conn.agentA,
        agentB: conn.agentB,
      });

      let refs = this._edgeElements.get(conn.id);
      if (!refs) {
        const line = createSvgEl(this._doc, "path", {
          id: `line-${conn.id}`,
          class: "edge",
        });
        const hit = createSvgEl(this._doc, "path", {
          id: `hit-${conn.id}`,
          class: "edge-hit",
          tabindex: "0",
          role: "button",
        });
        bindActivate(hit, () => this._onSelectConnection(conn.id));
        this._edgesLayer.append(line, hit);

        let label = null;
        if (conn.label) {
          label = createSvgEl(
            this._doc,
            "text",
            {
              id: `label-${conn.id}`,
              "text-anchor": "middle",
              class: "edge-label",
            },
            conn.label
          );
          this._edgesLayer.appendChild(label);
        }

        refs = { line, hit, label };
        this._edgeElements.set(conn.id, refs);
      }

      const nameA = this._agentById[conn.agentA]?.name || conn.agentA;
      const nameB = this._agentById[conn.agentB]?.name || conn.agentB;
      const ariaLabel = conn.bidirectional
        ? `${nameA} exchanges messages with ${nameB}`
        : conn.aToB
          ? `${nameA} sends to ${nameB}`
          : `${nameB} sends to ${nameA}`;

      refs.line.setAttribute("d", geom.d);
      refs.hit.setAttribute("d", geom.d);
      refs.hit.setAttribute("aria-label", ariaLabel);

      if (refs.label) {
        refs.label.setAttribute("x", String(geom.labelPos.x));
        refs.label.setAttribute("y", String(geom.labelPos.y));
      }
    }

    for (const agent of this._agents) {
      const refs = this._nodeElements.get(agent.id);
      if (!refs) continue;
      const st = agentStatuses[agent.id] || "Waiting";
      const isSelected =
        selection && selection.type === "agent" && selection.id === agent.id;
      refs.g.classList.toggle("selected", Boolean(isSelected));
      refs.g.setAttribute("data-status", st);
      refs.g.setAttribute(
        "aria-label",
        `${agent.name} — ${agent.role}, status ${st}`
      );
      if (refs.titleEl) {
        refs.titleEl.textContent = `${agent.name}\n${agent.role}\nStatus: ${st}`;
      }
      if (refs.statusText.getAttribute("data-full-text") !== st) {
        this._fitSvgText(refs.statusText, st, agent.w - 39, 6.6);
      }
    }

    this._lastRenderState = {
      connections,
      selection,
      activeConnectionIds,
      recentConnectionIds,
      filterMode,
      pendingPairIds,
    };
    this._applyHighlightState();
  }
}

  // --- inspector-view.js ---

/**
 * Lateral Inspector view supporting Agent, Connection (+ editor), Add connection,
 * and Event detail inspection. Uses safe DOM construction (textContent only).
 */


function createActionIcon(doc, pathD) {
  const svg = createSvgEl(doc, "svg", {
    viewBox: "0 0 16 16",
    "aria-hidden": "true",
  });
  svg.appendChild(createSvgEl(doc, "path", { d: pathD }));
  return svg;
}

function addFact(doc, dl, label, value, valueClass = "") {
  const row = createEl(doc, "div", "fact");
  const dt = createEl(doc, "dt", "", label);
  const dd = createEl(doc, "dd", valueClass, value);
  row.append(dt, dd);
  dl.appendChild(row);
}

function directionSummary(aToB, bToA, nameA, nameB) {
  if (aToB && bToA) return `${nameA} ↔ ${nameB} (Both directions)`;
  if (aToB) return `${nameA} → ${nameB} (${nameA} can send)`;
  if (bToA) return `${nameB} → ${nameA} (${nameB} can send)`;
  return "No connection";
}

class InspectorView {
  /**
   * @param {{
   *   bodyEl: HTMLElement,
   *   typeLabelEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onSelectAgent: (agentId: string) => void,
   *   onSelectConnection: (connectionId: string) => void,
   *   onOpenAddConnection: (agentId?: string) => void,
   *   onStageRoute: (from: string, to: string, allowed: boolean) => void,
   *   onApplyPending: (pauseFirst: boolean) => void,
   *   onCancelPending: () => void,
   *   onResetPermissions: () => void,
   * }} options
   */
  constructor(options) {
    this._body = options.bodyEl;
    this._typeLabel = options.typeLabelEl;
    this._doc = options.bodyEl.ownerDocument || document;
    this._agents = options.agents;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._onSelectAgent = options.onSelectAgent;
    this._onSelectConnection = options.onSelectConnection;
    this._onOpenAddConnection = options.onOpenAddConnection;
    this._onStageRoute = options.onStageRoute;
    this._onApplyPending = options.onApplyPending;
    this._onCancelPending = options.onCancelPending;
    this._onResetPermissions = options.onResetPermissions;
    this._onPauseAgent = options.onPauseAgent || (() => {});
    this._onResumeAgent = options.onResumeAgent || (() => {});
    this._onStopAgent = options.onStopAgent || (() => {});
    this._onRemoveAgent = options.onRemoveAgent || null;
    this._onTestRoute = options.onTestRoute || null;
    this._hideSimulatedLifecycle = Boolean(options.hideSimulatedLifecycle);
    this._permissionNoteText =
      options.permissionNoteText ||
      "Communication permission is separate from task authority, file access, and tool execution. All roles and policies here are simulated.";

    // Draft pair selection when in Add connection panel
    this._addPairA = "design";
    this._addPairB = "backend";
    // Inline stop confirmation state (avoids native window.confirm)
    this._confirmStopAgentId = null;
  }

  setAgents(agents) {
    this._agents = agents;
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
    if (!this._agentById[this._addPairA]) {
      this._addPairA = agents[0]?.id || "orchestrator";
    }
    if (!this._agentById[this._addPairB] || this._addPairB === this._addPairA) {
      const other = agents.find((a) => a.id !== this._addPairA);
      this._addPairB = other ? other.id : this._addPairA;
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  render({ selection, snapshot, policyStore }) {
    this._body.replaceChildren();
    if (selection?.type !== "add_connection") this._lastSeed = null;
    const sel = selection || { type: "agent", id: "orchestrator" };

    if (sel.type === "agent") {
      this._typeLabel.textContent = "agent";
      this._renderAgent(sel.id, snapshot, policyStore);
    } else if (sel.type === "connection") {
      this._typeLabel.textContent = "connection";
      this._renderConnection(sel.id, snapshot, policyStore);
    } else if (sel.type === "add_connection") {
      this._typeLabel.textContent = "new route";
      this._renderAddConnection(sel.seedAgentId || null, snapshot, policyStore);
    } else if (sel.type === "event") {
      this._typeLabel.textContent = "event";
      this._renderEvent(sel.id, snapshot);
    } else {
      this._typeLabel.textContent = "agent";
      this._renderAgent("orchestrator", snapshot, policyStore);
    }

    this._body.appendChild(
      createEl(this._doc, "p", "permission-note", this._permissionNoteText)
    );
  }

  _renderAgent(agentId, snapshot, policyStore) {
    const agent = this._agentById[agentId] || this._agents[0];
    const stats = snapshot.agentStats[agent.id] || {
      sent: 0,
      received: 0,
      pending: 0,
      findings: [],
    };
    const status = snapshot.agentStatuses[agent.id] || "Waiting";
    const lifecycle =
      snapshot.agentLifecycle && snapshot.agentLifecycle[agent.id]
        ? snapshot.agentLifecycle[agent.id]
        : null;
    const sendTargets = policyStore.getSendTargets(agent.id);
    const recvSources = policyStore.getReceiveSources(agent.id);

    if (this._confirmStopAgentId && this._confirmStopAgentId !== agent.id) {
      this._confirmStopAgentId = null;
    }

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(createEl(this._doc, "h3", "", agent.name));
    this._body.appendChild(header);
    this._body.appendChild(createEl(this._doc, "p", "muted small mono", agent.model));
    this._body.appendChild(createEl(this._doc, "p", "muted small", agent.role));
    this._body.appendChild(createEl(this._doc, "p", "detail-desc", agent.desc));

    // Individual subagent lifecycle controls (never shown for main orchestrator)
    if (!this._hideSimulatedLifecycle) {
      this._renderLifecycleControls(agent, status, snapshot, policyStore);
    } else if (this._onRemoveAgent && agent.removable) {
      const removeRow = createEl(this._doc, "div", "lifecycle-actions");
      const removeBtn = createEl(this._doc, "button", "btn-danger", "Remove agent");
      removeBtn.type = "button";
      removeBtn.id = "removeAgentBtn";
      removeBtn.disabled = status === "Working";
      removeBtn.addEventListener("click", () => this._onRemoveAgent(agent.id));
      removeRow.appendChild(removeBtn);
      this._body.appendChild(removeRow);
    }

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Status", status, `status-text-${status.toLowerCase()}`);
    addFact(this._doc, dl, "Task", agent.task);
    if (lifecycle) {
      addFact(this._doc, dl, "Last progress", lifecycle.lastKnownProgress);
      if (lifecycle.blockedBy) {
        addFact(
          this._doc,
          dl,
          "Blocked by",
          this._name(lifecycle.blockedBy),
          "text-bad"
        );
      }
      if (lifecycle.deferredCount > 0) {
        addFact(
          this._doc,
          dl,
          "Deferred messages",
          String(lifecycle.deferredCount),
          "mono"
        );
      }
    }
    addFact(this._doc, dl, "Can send to", String(sendTargets.length), "mono");
    addFact(this._doc, dl, "Can receive from", String(recvSources.length), "mono");
    addFact(
      this._doc,
      dl,
      "Messages (sent / recv / pending)",
      `${stats.sent} / ${stats.received} / ${stats.pending}`,
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Findings",
      stats.findings.length > 0 ? stats.findings.join(", ") : "None",
      "mono"
    );
    addFact(this._doc, dl, "Tokens / cost", "Unknown", "mono muted");
    this._body.appendChild(dl);

    // Continuity summary card when available
    if (lifecycle && lifecycle.lastSummary) {
      this._renderContinuitySummary(lifecycle.lastSummary);
    }

    // Connections header + Add connection shortcut
    const connHead = createEl(this._doc, "div", "section-head");
    connHead.appendChild(createEl(this._doc, "div", "section-label", "Connections"));
    const addBtn = createEl(this._doc, "button", "btn-inline", "+ Add connection");
    addBtn.type = "button";
    addBtn.id = "addConnectionBtn";
    addBtn.addEventListener("click", () => this._onOpenAddConnection(agent.id));
    connHead.appendChild(addBtn);
    this._body.appendChild(connHead);

    const list = createEl(this._doc, "div", "connection-list");
    for (const peer of this._agents) {
      if (peer.id === agent.id) continue;
      const conn = policyStore.getConnectionForPair(agent.id, peer.id);
      if (!conn || !conn.exists) continue;
      const out = policyStore.canSend(agent.id, peer.id);
      const inc = policyStore.canSend(peer.id, agent.id);
      const symbol = out && inc ? "↔" : out ? "→" : "←";
      const label =
        out && inc ? "Both directions" : out ? "Can send" : "Can receive";
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.title = `${label}: ${agent.name} ${out && inc ? "and" : out ? "→" : "←"} ${peer.name}. Click to edit.`;
      btn.append(
        createEl(this._doc, "span", "", peer.name),
        createEl(this._doc, "span", "dir", `${symbol} ${label}`)
      );
      btn.addEventListener("click", () => this._onSelectConnection(conn.id));
      list.appendChild(btn);
    }
    this._body.appendChild(list);

    // Separate capability boundaries (read-only explanation)
    const capDetails = createEl(this._doc, "details", "capability-box");
    const capSummary = createEl(this._doc, "summary", "", "Privilege boundaries");
    capDetails.appendChild(capSummary);
    const capDl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, capDl, "Task authority", agent.capabilities.taskAuthority);
    addFact(this._doc, capDl, "File read", agent.capabilities.fileRead);
    addFact(this._doc, capDl, "File write", agent.capabilities.fileWrite);
    addFact(this._doc, capDl, "Tool execution", agent.capabilities.toolExecution);
    addFact(this._doc, capDl, "Policy changes", agent.capabilities.policyModification);
    capDetails.appendChild(capDl);
    this._body.appendChild(capDetails);

    // Latest event involving this agent
    const latest = [...snapshot.events]
      .reverse()
      .find((ev) => ev.from === agent.id || ev.to === agent.id);
    this._body.appendChild(createEl(this._doc, "div", "section-label", "Latest event"));
    const latestText = latest
      ? `${latest.from ? this._name(latest.from) : "System"}${latest.to ? ` → ${this._name(latest.to)}` : ""}: ${latest.text}`
      : "No messages yet.";
    this._body.appendChild(createEl(this._doc, "div", "latest", latestText));
  }

  _renderLifecycleControls(agent, status, snapshot, policyStore) {
    if (agent.coreRole === "orchestrator") {
      this._body.appendChild(
        createEl(
          this._doc,
          "div",
          "lifecycle-note",
          "Main orchestrator uses the global run controls above."
        )
      );
      return;
    }

    if (status === "Stopped") {
      this._confirmStopAgentId = null;
      this._body.appendChild(
        createEl(
          this._doc,
          "div",
          "lifecycle-note",
          "Stopped for this run. Available work is preserved; cannot be resumed."
        )
      );
      return;
    }

    if (status === "Completed" || status === "Failed") {
      this._confirmStopAgentId = null;
      return;
    }

    const row = createEl(this._doc, "div", "lifecycle-controls");

    if (status === "Paused") {
      const resumeBtn = createEl(this._doc, "button", "lifecycle-btn");
      resumeBtn.type = "button";
      resumeBtn.id = "resumeAgentBtn";
      resumeBtn.append(
        createActionIcon(this._doc, "m5 3 8 5-8 5z"),
        createEl(this._doc, "span", "", "Resume agent")
      );
      resumeBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this._onResumeAgent(agent.id);
      });
      row.appendChild(resumeBtn);
    } else if (status === "Pausing") {
      const pausingBtn = createEl(this._doc, "button", "lifecycle-btn");
      pausingBtn.type = "button";
      pausingBtn.id = "pauseAgentBtn";
      pausingBtn.disabled = true;
      pausingBtn.append(
        createActionIcon(this._doc, "M5.5 3.5v9M10.5 3.5v9"),
        createEl(this._doc, "span", "", "Pausing…")
      );
      row.appendChild(pausingBtn);
    } else if (status !== "Stopping") {
      const pauseBtn = createEl(this._doc, "button", "lifecycle-btn");
      pauseBtn.type = "button";
      pauseBtn.id = "pauseAgentBtn";
      pauseBtn.append(
        createActionIcon(this._doc, "M5.5 3.5v9M10.5 3.5v9"),
        createEl(this._doc, "span", "", "Pause agent")
      );
      pauseBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this._onPauseAgent(agent.id);
      });
      row.appendChild(pauseBtn);
    }

    const stopBtn = createEl(this._doc, "button", "lifecycle-btn danger");
    stopBtn.type = "button";
    stopBtn.id = "stopAgentBtn";
    stopBtn.disabled = status === "Stopping";
    stopBtn.append(
      createActionIcon(this._doc, "M4 4h8v8H4z"),
      createEl(
        this._doc,
        "span",
        "",
        status === "Stopping" ? "Stopping…" : "Stop agent"
      )
    );
    stopBtn.addEventListener("click", () => {
      this._confirmStopAgentId =
        this._confirmStopAgentId === agent.id ? null : agent.id;
      this.render({
        selection: { type: "agent", id: agent.id },
        snapshot,
        policyStore,
      });
    });
    row.appendChild(stopBtn);
    this._body.appendChild(row);

    if (this._confirmStopAgentId === agent.id) {
      const box = createEl(this._doc, "div", "stop-confirm-box");
      box.id = "stopConfirmBox";
      box.appendChild(
        createEl(this._doc, "p", "", `Stop ${agent.name} for this run?`)
      );
      const ul = createEl(this._doc, "ul");
      for (const itemText of [
        "Will stop receiving new tasks.",
        "Current simulated execution will be cancelled.",
        "Available work and results will be preserved.",
        "Cannot be resumed via Resume during this run.",
      ]) {
        ul.appendChild(createEl(this._doc, "li", "", itemText));
      }
      box.appendChild(ul);

      const actions = createEl(this._doc, "div", "editor-actions");
      const confirmBtn = createEl(
        this._doc,
        "button",
        "lifecycle-btn danger",
        "Confirm stop"
      );
      confirmBtn.type = "button";
      confirmBtn.id = "confirmStopAgentBtn";
      confirmBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this._onStopAgent(agent.id);
      });

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "cancelStopAgentBtn";
      cancelBtn.addEventListener("click", () => {
        this._confirmStopAgentId = null;
        this.render({
          selection: { type: "agent", id: agent.id },
          snapshot,
          policyStore,
        });
      });

      actions.append(confirmBtn, cancelBtn);
      box.appendChild(actions);
      this._body.appendChild(box);
    }
  }

  _renderContinuitySummary(summary) {
    this._body.appendChild(
      createEl(this._doc, "div", "section-label", "Continuity summary")
    );
    const card = createEl(this._doc, "div", "continuity-card");
    const dl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, dl, "Summary ID", summary.summaryId, "mono");
    addFact(this._doc, dl, "Reason", summary.reason);
    addFact(this._doc, dl, "Context version", summary.contextVersionId, "mono");
    addFact(this._doc, dl, "Validation", summary.validationStatus);
    addFact(
      this._doc,
      dl,
      "Completed work",
      summary.completedWork.length > 0
        ? summary.completedWork.join("; ")
        : "None recorded"
    );
    addFact(
      this._doc,
      dl,
      "Pending work",
      summary.pendingWork.length > 0 ? summary.pendingWork.join("; ") : "None"
    );
    addFact(
      this._doc,
      dl,
      "Artifacts",
      summary.artifactRefs.length > 0 ? summary.artifactRefs.join(", ") : "None",
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Notified",
      summary.recipients.length > 0
        ? summary.recipients.map((id) => this._name(id)).join(", ")
        : "None"
    );
    card.appendChild(dl);
    if (summary.limitation) {
      card.appendChild(
        createEl(this._doc, "div", "continuity-limit", summary.limitation)
      );
    }
    this._body.appendChild(card);
  }

  _renderConnection(connectionId, snapshot, policyStore) {
    const conn = policyStore.getConnectionById(connectionId);
    if (!conn) {
      this._body.appendChild(
        createEl(this._doc, "p", "detail-desc", "Selected connection does not exist.")
      );
      return;
    }

    const nameA = this._name(conn.agentA);
    const nameB = this._name(conn.agentB);
    const stagedAB = policyStore.getStagedCanSend(conn.agentA, conn.agentB);
    const stagedBA = policyStore.getStagedCanSend(conn.agentB, conn.agentA);
    const hasPending = policyStore.hasPendingChangesForPair(
      conn.agentA,
      conn.agentB
    );
    const connStats = snapshot.connectionStats[conn.id] || {
      delivered: 0,
      inTransit: 0,
      lastEventText: null,
    };

    const titleSymbol = conn.bidirectional
      ? "↔"
      : conn.aToB
        ? "→"
        : conn.bToA
          ? "←"
          : "×";

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(
      createEl(this._doc, "h3", "", `${nameA} ${titleSymbol} ${nameB}`)
    );
    if (conn.required) {
      header.appendChild(createEl(this._doc, "span", "tag-required", "Required"));
    }
    this._body.appendChild(header);

    const descText = !conn.exists
      ? "No direct communication route is currently authorized between these agents. Enable one or both directions below to create a route."
      : conn.required
        ? "Mandatory bidirectional orchestrator channel. Cannot be removed in this topology."
        : conn.bidirectional
          ? "Both agents may send and receive messages on this channel."
          : conn.aToB
            ? `Information flows from ${nameA} to ${nameB}. The reverse route is denied.`
            : `Information flows from ${nameB} to ${nameA}. The reverse route is denied.`;
    this._body.appendChild(createEl(this._doc, "p", "detail-desc", descText));

    const dl = createEl(this._doc, "dl", "facts");
    addFact(
      this._doc,
      dl,
      "Channel",
      conn.peer ? "Peer information" : "Orchestrator control"
    );
    addFact(
      this._doc,
      dl,
      `${nameA} → ${nameB}`,
      conn.aToB ? "Allowed" : "Denied",
      conn.aToB ? "text-good" : "text-muted"
    );
    addFact(
      this._doc,
      dl,
      `${nameB} → ${nameA}`,
      conn.bToA ? "Allowed" : "Denied",
      conn.bToA ? "text-good" : "text-muted"
    );
    addFact(
      this._doc,
      dl,
      "Delivered messages",
      String(connStats.delivered),
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Messages in transit",
      String(connStats.inTransit),
      "mono"
    );
    addFact(
      this._doc,
      dl,
      "Policy revision",
      `v${snapshot.policyRevision} (simulated)`,
      "mono"
    );
    this._body.appendChild(dl);

    // Directed permission editor (two independent send toggles)
    this._body.appendChild(
      createEl(this._doc, "div", "section-label", "Direction (applies when you press Apply)")
    );
    const editor = createEl(this._doc, "div", "route-editor");

    const buildToggle = (fromId, toId, checked, idAttr) => {
      const label = createEl(this._doc, "label", "route-toggle");
      const input = this._doc.createElement("input");
      input.type = "checkbox";
      input.id = idAttr;
      input.checked = checked;
      input.disabled = conn.required;
      input.addEventListener("change", () => {
        this._onStageRoute(fromId, toId, input.checked);
      });
      const textSpan = createEl(
        this._doc,
        "span",
        "",
        `${this._name(fromId)} can send to ${this._name(toId)}`
      );
      label.append(input, textSpan);
      if (policyStore.isRouteStaged(fromId, toId)) {
        label.classList.add("is-changed");
      }
      return label;
    };

    // One-click direction presets; the checkboxes below remain for fine control.
    const presets = createEl(this._doc, "div", "dir-presets");
    presets.setAttribute("role", "group");
    presets.setAttribute("aria-label", "Connection direction");
    for (const [label, ab, ba] of [
      [`${nameA} can send`, true, false],
      [`${nameA} can receive`, false, true],
      ["Both directions", true, true],
      ["No connection", false, false],
    ]) {
      const btn = createEl(this._doc, "button", "", label);
      btn.type = "button";
      btn.id = "direction-" + Number(ab) + Number(ba);
      btn.disabled = conn.required;
      btn.setAttribute("aria-pressed", String(stagedAB === ab && stagedBA === ba));
      btn.addEventListener("click", () => {
        if (stagedAB !== ab) this._onStageRoute(conn.agentA, conn.agentB, ab);
        if (stagedBA !== ba) this._onStageRoute(conn.agentB, conn.agentA, ba);
      });
      presets.appendChild(btn);
    }
    editor.appendChild(presets);

    editor.appendChild(
      buildToggle(conn.agentA, conn.agentB, stagedAB, "toggleRouteAB")
    );
    editor.appendChild(
      buildToggle(conn.agentB, conn.agentA, stagedBA, "toggleRouteBA")
    );

    const preview = createEl(
      this._doc,
      "div",
      "route-preview small",
      `Result: ${directionSummary(stagedAB, stagedBA, nameA, nameB)}`
    );
    editor.appendChild(preview);

    if (conn.required) {
      editor.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "Orchestrator control channels remain bidirectional in this topology."
        )
      );
    }

    if (hasPending) {
      const diffText = `Pending change: ${directionSummary(conn.aToB, conn.bToA, nameA, nameB)} → ${directionSummary(stagedAB, stagedBA, nameA, nameB)}`;
      editor.appendChild(createEl(this._doc, "div", "pending-diff", diffText));

      const actions = createEl(this._doc, "div", "editor-actions");
      const isRunning = !this._hideSimulatedLifecycle && snapshot.status === "Running";
      const applyBtn = createEl(
        this._doc,
        "button",
        "primary",
        isRunning ? "Pause & Apply" : "Apply"
      );
      applyBtn.type = "button";
      applyBtn.id = "applyPolicyBtn";
      applyBtn.addEventListener("click", () => this._onApplyPending(isRunning));

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "cancelPolicyBtn";
      cancelBtn.addEventListener("click", () => this._onCancelPending());

      actions.append(applyBtn, cancelBtn);
      editor.appendChild(actions);

      if (isRunning) {
        editor.appendChild(
          createEl(
            this._doc,
            "p",
            "small muted",
            "Applying pauses the run and cancels any revoked in-transit messages."
          )
        );
      }
    }

    this._body.appendChild(editor);

    if (this._onTestRoute) {
      this._body.appendChild(
        createEl(this._doc, "div", "section-label", "Try it: send a test message")
      );
      const testRow = createEl(this._doc, "div", "editor-actions");
      const testAB = createEl(this._doc, "button", "", `Test ${nameA} → ${nameB}`);
      testAB.type = "button";
      testAB.id = "testRouteABBtn";
      testAB.addEventListener("click", () => this._onTestRoute(conn.agentA, conn.agentB));

      const testBA = createEl(this._doc, "button", "", `Test ${nameB} → ${nameA}`);
      testBA.type = "button";
      testBA.id = "testRouteBABtn";
      testBA.addEventListener("click", () => this._onTestRoute(conn.agentB, conn.agentA));

      testRow.append(testAB, testBA);
      this._body.appendChild(testRow);
    }

    // Latest event on this channel
    this._body.appendChild(createEl(this._doc, "div", "section-label", "Latest event"));
    const latestBoxText = !conn.exists
      ? "Channel is not currently active."
      : connStats.lastEventText || "No messages delivered yet.";
    this._body.appendChild(createEl(this._doc, "div", "latest", latestBoxText));

    // Jump to endpoints
    this._body.appendChild(createEl(this._doc, "div", "section-label", "Endpoints"));
    const navList = createEl(this._doc, "div", "connection-list");
    for (const id of [conn.agentA, conn.agentB]) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", this._name(id)),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectAgent(id));
      navList.appendChild(btn);
    }
    this._body.appendChild(navList);
  }

  _renderAddConnection(seedAgentId, snapshot, policyStore) {
    const unconnected = policyStore.getUnconnectedPairs();

    if (seedAgentId && seedAgentId !== this._lastSeed) {
      const match = unconnected.find(
        (p) => p.agentA === seedAgentId || p.agentB === seedAgentId
      );
      if (match) {
        this._addPairA = match.agentA;
        this._addPairB = match.agentB;
      } else {
        this._addPairA = seedAgentId;
        const other = this._agents.find((a) => a.id !== seedAgentId);
        if (other) this._addPairB = other.id;
      }
    }

    this._lastSeed = seedAgentId;
    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(createEl(this._doc, "h3", "", "Add or edit connection"));
    this._body.appendChild(header);
    this._body.appendChild(
      createEl(
        this._doc,
        "p",
        "detail-desc",
        "Pick two agents to choose who can send messages to whom. Applying changes enforces them immediately."
      )
    );

    // Two-agent selector form
    this._body.appendChild(
      createEl(this._doc, "div", "section-label", "Select pair")
    );
    const picker = createEl(this._doc, "div", "pair-picker");

    const selectA = this._doc.createElement("select");
    selectA.id = "addConnAgentA";
    selectA.setAttribute("aria-label", "First agent");
    const selectB = this._doc.createElement("select");
    selectB.id = "addConnAgentB";
    selectB.setAttribute("aria-label", "Second agent");

    for (const ag of this._agents) {
      const optA = createEl(this._doc, "option", "", ag.name);
      optA.value = ag.id;
      if (ag.id === this._addPairA) optA.selected = true;
      selectA.appendChild(optA);

      const optB = createEl(this._doc, "option", "", ag.name);
      optB.value = ag.id;
      if (ag.id === this._addPairB) optB.selected = true;
      selectB.appendChild(optB);
    }

    const openPairBtn = createEl(this._doc, "button", "primary", "Configure pair");
    openPairBtn.type = "button";
    openPairBtn.id = "openPairEditorBtn";

    const warning = createEl(this._doc, "p", "small text-bad hidden", "");

    const validate = () => {
      const same = selectA.value === selectB.value;
      openPairBtn.disabled = same;
      warning.classList.toggle("hidden", !same);
      warning.textContent = same ? "Select two different agents." : "";
    };

    selectA.addEventListener("change", () => {
      this._addPairA = selectA.value;
      validate();
    });
    selectB.addEventListener("change", () => {
      this._addPairB = selectB.value;
      validate();
    });
    openPairBtn.addEventListener("click", () => {
      const pair = policyStore.getConnectionForPair(selectA.value, selectB.value);
      if (pair) {
        this._onSelectConnection(pair.id);
      }
    });
    validate();

    picker.append(selectA, selectB, warning, openPairBtn);
    this._body.appendChild(picker);

    if (unconnected.length > 0) {
      this._body.appendChild(
        createEl(this._doc, "div", "section-label", "Currently unconnected pairs")
      );
      const quickList = createEl(this._doc, "div", "connection-list");
      for (const pair of unconnected) {
        const btn = createEl(this._doc, "button", "connection");
        btn.type = "button";
        btn.setAttribute("data-pair-id", pair.id);
        btn.append(
          createEl(
            this._doc,
            "span",
            "",
            `${this._name(pair.agentA)} — ${this._name(pair.agentB)}`
          ),
          createEl(this._doc, "span", "dir muted", "+")
        );
        btn.addEventListener("click", () => this._onSelectConnection(pair.id));
        quickList.appendChild(btn);
      }
      this._body.appendChild(quickList);
    } else {
      this._body.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "All agent pairs currently have at least one direct route."
        )
      );
    }

    // Explicit Reset Permissions action (kept separate from Run Reset)
    const resetWrap = createEl(this._doc, "div", "reset-policy-wrap");
    const resetPolicyBtn = createEl(
      this._doc,
      "button",
      "btn-subtle",
      "Restore default permissions"
    );
    resetPolicyBtn.type = "button";
    resetPolicyBtn.id = "restorePermissionsBtn";
    resetPolicyBtn.addEventListener("click", () => this._onResetPermissions());
    resetWrap.appendChild(resetPolicyBtn);
    this._body.appendChild(resetWrap);
  }

  _renderEvent(eventId, snapshot) {
    const ev = snapshot.events.find((e) => e.id === eventId);
    if (!ev) {
      this._body.appendChild(
        createEl(this._doc, "p", "detail-desc", "Event is no longer in the current run log.")
      );
      return;
    }

    const header = createEl(this._doc, "div", "detail-name");
    header.appendChild(
      createEl(this._doc, "h3", "", `Event #${String(ev.sequence).padStart(2, "0")}`)
    );
    this._body.appendChild(header);
    this._body.appendChild(createEl(this._doc, "p", "muted small mono", ev.type));
    this._body.appendChild(createEl(this._doc, "p", "detail-desc", ev.text));

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Outcome", ev.outcome);
    addFact(this._doc, dl, "Timestamp", ev.timestamp, "mono small");
    addFact(this._doc, dl, "Sender", ev.from ? this._name(ev.from) : "System");
    addFact(this._doc, dl, "Receiver", ev.to ? this._name(ev.to) : "—");
    addFact(this._doc, dl, "Policy revision", `v${ev.policyRevision}`, "mono");
    if (ev.findingId) {
      addFact(this._doc, dl, "Finding ID", ev.findingId, "mono");
    }
    if (ev.summaryId) {
      addFact(this._doc, dl, "Summary ID", ev.summaryId, "mono");
    }
    if (ev.recipients && ev.recipients.length > 0) {
      addFact(
        this._doc,
        dl,
        "Recipients",
        ev.recipients.map((id) => this._name(id)).join(", ")
      );
    }
    if (ev.reuse) {
      addFact(this._doc, dl, "Context reuse", "Duplicate work avoided", "text-good");
    }
    this._body.appendChild(dl);

    const navList = createEl(this._doc, "div", "connection-list");
    if (ev.connectionId) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", "Inspect connection"),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectConnection(ev.connectionId));
      navList.appendChild(btn);
    }
    if (ev.from) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", `Inspect ${this._name(ev.from)}`),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectAgent(ev.from));
      navList.appendChild(btn);
    }
    if (ev.to) {
      const btn = createEl(this._doc, "button", "connection");
      btn.type = "button";
      btn.append(
        createEl(this._doc, "span", "", `Inspect ${this._name(ev.to)}`),
        createEl(this._doc, "span", "dir", "→")
      );
      btn.addEventListener("click", () => this._onSelectAgent(ev.to));
      navList.appendChild(btn);
    }
    if (navList.childNodes.length > 0) {
      this._body.appendChild(createEl(this._doc, "div", "section-label", "Related"));
      this._body.appendChild(navList);
    }
  }
}

  // --- matrix-view.js ---

/**
 * Interactive directed Permissions Matrix view.
 *
 * Rows = senders, columns = receivers. Each non-diagonal cell controls exactly
 * one directed permission (changing A -> B never alters B -> A). Supports editing
 * initially denied routes to create new connections, with staged Apply / Cancel
 * and required orchestrator protection.
 */


class MatrixView {
  /**
   * @param {{
   *   containerEl: HTMLElement,
   *   toolbarEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onToggleCell: (from: string, to: string, nextAllowed: boolean) => void,
   *   onInspectPair: (connectionId: string) => void,
   *   onApplyPending: (pauseFirst: boolean) => void,
   *   onCancelPending: () => void,
   *   onResetPermissions: () => void,
   * }} options
   */
  constructor(options) {
    this._container = options.containerEl;
    this._toolbar = options.toolbarEl;
    this._doc = options.containerEl.ownerDocument || document;
    this._agents = options.agents;
    this._onToggleCell = options.onToggleCell;
    this._onInspectPair = options.onInspectPair;
    this._onApplyPending = options.onApplyPending;
    this._onCancelPending = options.onCancelPending;
    this._onResetPermissions = options.onResetPermissions;
  }

  setAgents(agents) {
    this._agents = agents;
  }

  render({ policyStore, snapshot }) {
    this._renderToolbar(policyStore, snapshot);
    this._container.replaceChildren();

    const table = createEl(this._doc, "table");
    const thead = createEl(this._doc, "thead");
    const headRow = createEl(this._doc, "tr");
    headRow.appendChild(createEl(this._doc, "th", "", "Sender ↓ / Receiver →"));
    for (const colAgent of this._agents) {
      headRow.appendChild(createEl(this._doc, "th", "", colAgent.name));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = createEl(this._doc, "tbody");
    for (const rowAgent of this._agents) {
      const tr = createEl(this._doc, "tr");
      tr.appendChild(createEl(this._doc, "th", "", rowAgent.name));

      for (const colAgent of this._agents) {
        const td = createEl(this._doc, "td");
        if (rowAgent.id === colAgent.id) {
          const diag = createEl(this._doc, "span", "diagonal", "—");
          diag.setAttribute("aria-label", `${rowAgent.name} cannot send to itself`);
          td.appendChild(diag);
        } else {
          const allowed = policyStore.getStagedCanSend(rowAgent.id, colAgent.id);
          const staged = policyStore.isRouteStaged(rowAgent.id, colAgent.id);
          const required = policyStore.isRequiredRoute(rowAgent.id, colAgent.id);
          const pair = policyStore.getConnectionForPair(rowAgent.id, colAgent.id);

          const btnCls = [
            "matrix-cell-btn",
            allowed ? "allowed" : "blocked",
            staged ? "is-pending" : "",
            required ? "is-required" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const btn = createEl(this._doc, "button", btnCls, allowed ? "→" : "×");
          btn.type = "button";
          btn.id = "matrix-" + rowAgent.id + "-to-" + colAgent.id;
          btn.setAttribute("data-from", rowAgent.id);
          btn.setAttribute("data-to", colAgent.id);
          btn.setAttribute("aria-pressed", String(allowed));

          const statusDesc = allowed ? "allowed" : "denied";
          const suffix = required
            ? " (required orchestrator route)"
            : staged
              ? " (pending confirmation)"
              : " — click to toggle";
          const aria = `${rowAgent.name} to ${colAgent.name}: ${statusDesc}${suffix}`;
          btn.title = aria;
          btn.setAttribute("aria-label", aria);

          if (required) {
            btn.setAttribute("aria-disabled", "true");
            btn.addEventListener("click", () => {
              if (pair) this._onInspectPair(pair.id);
            });
          } else {
            btn.addEventListener("click", () => {
              this._onToggleCell(rowAgent.id, colAgent.id, !allowed);
              if (pair) this._onInspectPair(pair.id);
            });
          }

          td.appendChild(btn);
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    this._container.appendChild(table);
  }

  _renderToolbar(policyStore, snapshot) {
    this._toolbar.replaceChildren();
    const pending = policyStore.getPendingChanges();
    const isRunning = snapshot.status === "Running";

    const left = createEl(
      this._doc,
      "span",
      "small muted",
      pending.length > 0
        ? `${pending.length} pending route change${pending.length === 1 ? "" : "s"} (policy v${policyStore.revision} simulated)`
        : `${policyStore.getDirectedPermissionCount()} directed routes allowed · Policy v${policyStore.revision} (simulated)`
    );

    const actions = createEl(this._doc, "div", "matrix-actions");
    if (pending.length > 0) {
      const applyBtn = createEl(
        this._doc,
        "button",
        "primary",
        isRunning ? "Pause & Apply" : "Apply changes"
      );
      applyBtn.type = "button";
      applyBtn.id = "matrixApplyBtn";
      applyBtn.addEventListener("click", () => this._onApplyPending(isRunning));

      const cancelBtn = createEl(this._doc, "button", "", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "matrixCancelBtn";
      cancelBtn.addEventListener("click", () => this._onCancelPending());

      actions.append(applyBtn, cancelBtn);
    }

    const resetBtn = createEl(this._doc, "button", "btn-subtle", "Reset defaults");
    resetBtn.type = "button";
    resetBtn.id = "matrixResetBtn";
    resetBtn.title = "Restore the default routes for this workspace";
    resetBtn.addEventListener("click", () => this._onResetPermissions());
    actions.appendChild(resetBtn);

    this._toolbar.append(left, actions);
  }
}

  // --- activity-view.js ---

/**
 * Activity log panel view.
 *
 * Strictly uses textContent / safe DOM node creation (never innerHTML) to prevent
 * injection when real provider data is later connected. Supports category filters
 * and keyboard/mouse selection to inspect any event in the lateral Inspector.
 */

function formatUtcClock(iso) {
  if (typeof iso !== "string" || iso.length < 19) return "--:--:--";
  return iso.slice(11, 19);
}

const MAX_RENDERED_ROWS = 80;

class ActivityView {
  /**
   * @param {{
   *   listEl: HTMLElement,
   *   countEl: HTMLElement,
   *   filtersEl: HTMLElement,
   *   agents: readonly import('./model.js').INITIAL_AGENTS[number][],
   *   onSelectEvent: (eventId: string) => void,
   *   onFilterChange: (filter: string) => void,
   * }} options
   */
  constructor(options) {
    this._listEl = options.listEl;
    this._countEl = options.countEl;
    this._filtersEl = options.filtersEl;
    this._doc = options.listEl.ownerDocument || document;
    this._agentById = Object.fromEntries(options.agents.map((a) => [a.id, a]));
    this._onSelectEvent = options.onSelectEvent;
    this._onFilterChange = options.onFilterChange;
    this._filter = "all";

    this._bindFilterButtons();
  }

  setAgents(agents) {
    this._agentById = Object.fromEntries(agents.map((a) => [a.id, a]));
  }

  _bindFilterButtons() {
    if (!this._filtersEl) return;
    const buttons = this._filtersEl.querySelectorAll("button[data-filter]");
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-filter") || "all";
        this._filter = next;
        this._onFilterChange(next);
      });
    }
  }

  _name(agentId) {
    return this._agentById[agentId]?.name || agentId;
  }

  render({ events, filter, selectedEventId }) {
    if (filter) this._filter = filter;

    if (this._filtersEl) {
      const buttons = this._filtersEl.querySelectorAll("button[data-filter]");
      for (const btn of buttons) {
        const active = btn.getAttribute("data-filter") === this._filter;
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    const filtered =
      this._filter === "all"
        ? events
        : events.filter((ev) => ev.category === this._filter);

    const totalCount = events.length;
    this._countEl.textContent =
      this._filter === "all"
        ? `${totalCount} event${totalCount === 1 ? "" : "s"}`
        : `${filtered.length} / ${totalCount} events`;

    this._listEl.replaceChildren();

    if (filtered.length === 0) {
      const msg =
        totalCount === 0
          ? "No activity yet. Run a task to see events here."
          : "No events match the selected filter.";
      this._listEl.appendChild(createEl(this._doc, "div", "empty", msg));
      return;
    }

    const visible = filtered.slice(-MAX_RENDERED_ROWS).reverse();

    for (const ev of visible) {
      const row = createEl(this._doc, "button", "event-row");
      row.type = "button";
      row.id = "event-" + ev.id;
      row.setAttribute("data-event-id", ev.id);
      row.setAttribute("data-category", ev.category);
      if (selectedEventId === ev.id) {
        row.classList.add("selected");
      }

      const seq = createEl(
        this._doc,
        "span",
        "time",
        `${String(ev.sequence).padStart(2, "0")} · ${formatUtcClock(ev.timestamp)}`
      );

      const routeText =
        ev.from && ev.to
          ? `${this._name(ev.from)} → ${this._name(ev.to)}`
          : ev.from
            ? this._name(ev.from)
            : ev.category === "policy"
              ? "Policy update"
              : "System";
      const route = createEl(this._doc, "span", "route", routeText);

      const bodyWrap = createEl(this._doc, "span", "event-body");
      const msgCls = [
        "message",
        ev.category === "denied" || ev.category === "failed" ? "denied" : "",
        ev.category === "reuse" ? "reuse" : "",
        ev.category === "finding" ? "finding" : "",
        ev.category === "policy" ? "policy" : "",
        ev.category === "lifecycle" ? "lifecycle" : "",
      ]
        .filter(Boolean)
        .join(" ");
      bodyWrap.appendChild(createEl(this._doc, "span", msgCls, ev.text));

      const outcome = createEl(
        this._doc,
        "span",
        `outcome-tag outcome-${ev.category}`,
        ev.outcome
      );

      row.append(seq, route, bodyWrap, outcome);
      row.addEventListener("click", () => this._onSelectEvent(ev.id));
      this._listEl.appendChild(row);
    }
  }
}

  // --- summary-view.js ---

/**
 * Run Summary panel renderer.
 * Explicitly distinguishes simulated counts from unknown real token/cost telemetry.
 */

class SummaryView {
  /**
   * @param {{
   *   modeBadgeEl: HTMLElement,
   *   deliveredEl: HTMLElement,
   *   inTransitEl: HTMLElement,
   *   deniedEl: HTMLElement,
   *   reusedEl: HTMLElement,
   *   tasksCompletedEl: HTMLElement,
   *   activeAgentsEl: HTMLElement,
   *   tokensCostEl: HTMLElement,
   *   progressBarEl: HTMLElement,
   *   progressTextEl: HTMLElement,
   * }} refs
   */
  constructor(refs) {
    this._refs = refs;
  }

  render(snapshot) {
    const m = snapshot.metrics;
    this._refs.modeBadgeEl.textContent = m.simulated ? "Simulated" : "Live";
    this._refs.deliveredEl.textContent = String(m.delivered);
    this._refs.inTransitEl.textContent = String(m.inTransit);
    if (this._refs.pendingMessagesEl) {
      this._refs.pendingMessagesEl.textContent = String(m.pendingMessages || 0);
    }
    this._refs.deniedEl.textContent = String(m.denied);
    this._refs.reusedEl.textContent = String(m.reused);
    this._refs.tasksCompletedEl.textContent = `${m.tasksCompleted} / ${m.tasksTotal}`;
    if (this._refs.blockedTasksEl) {
      this._refs.blockedTasksEl.textContent = String(m.blockedTasks || 0);
    }
    this._refs.activeAgentsEl.textContent = String(m.activeAgents);
    if (this._refs.pausedStoppedAgentsEl) {
      this._refs.pausedStoppedAgentsEl.textContent = `${m.pausedAgents || 0} / ${m.stoppedAgents || 0}`;
    }

    if (m.inputTokens !== null && m.outputTokens !== null) {
      const totalTokens = m.inputTokens + m.outputTokens;
      const costPart =
        m.costUsd !== null ? ` / $${m.costUsd.toFixed(4)}` : " / Unknown";
      this._refs.tokensCostEl.textContent = `${totalTokens} tok${costPart}`;
    } else {
      this._refs.tokensCostEl.textContent = "Unknown";
    }

    const total = Math.max(1, snapshot.totalScenarioEvents);
    const completed = Math.min(total, snapshot.completedScenarioEvents);
    const pct = Math.round((completed / total) * 100);
    this._refs.progressBarEl.style.width = `${pct}%`;
    this._refs.progressTextEl.textContent = `${completed} / ${snapshot.totalScenarioEvents} events · Wave ${snapshot.currentWave} / ${snapshot.totalWaves}`;
  }
}

  // --- controller.js ---

/**
 * Central DashboardController coordinating DataSource, PolicyStore,
 * MessageAnimator, GraphView, InspectorView, MatrixView, ActivityView,
 * SummaryView, and validated local persistence.
 */










class DashboardController {
  /**
   * @param {{
   *   root: Document | HTMLElement,
   *   policyStore?: PolicyStore,
   *   dataSource?: import('./data-source.js').SimulatedDataSource,
   *   storage?: Storage | null,
   *   requestFrame?: (cb: (ts: number) => void) => number,
   *   cancelFrame?: (id: number) => void,
   *   reducedMotion?: () => boolean,
   *   setTimeoutFn?: typeof setTimeout,
   *   clearTimeoutFn?: typeof clearTimeout,
   *   nowFn?: () => number,
   * }} options
   */
  constructor(options) {
    this._root = options.root;
    this._doc = options.root.ownerDocument || options.root;
    this._storage =
      options.storage !== undefined
        ? options.storage
        : typeof window !== "undefined" && window.localStorage
          ? window.localStorage
          : null;

    this._reducedMotion =
      options.reducedMotion ||
      (() =>
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    const persisted = loadLocalState(this._storage);

    this.policyStore =
      options.policyStore ||
      new PolicyStore({
        initialRoutes: persisted?.routes,
        simulated: true,
      });

    this.dataSource =
      options.dataSource ||
      new SimulatedDataSource(this.policyStore, {
        setTimeoutFn: options.setTimeoutFn,
        clearTimeoutFn: options.clearTimeoutFn,
        nowFn: options.nowFn,
        reducedMotion: this._reducedMotion,
        playbackSpeed: persisted?.playbackSpeed || DEFAULT_PLAYBACK_SPEED,
      });

    this._agents = this.dataSource.getAgents();
    this._agentNamesById = Object.fromEntries(
      this._agents.map((a) => [a.id, a.name])
    );

    this._nodePositions =
      persisted?.nodePositions || getDefaultNodePositions();
    this._zoom = persisted?.zoom || 1;
    this._filterMode = persisted?.filterMode || "all";
    this._activityFilter = "all";
    this._activeTab = "graph";
    this._selection = { type: "agent", id: "orchestrator" };

    this._refs = this._queryRefs();
    this._initViews(options);
    this._bindControls();

    this._unsubData = this.dataSource.subscribe((snap) => this._onSnapshot(snap));
    this._unsubPolicy = this.policyStore.subscribe((rev) =>
      this._onPolicyChanged(rev)
    );

    // Apply restored zoom & initial render
    this._zoom = this.graphView.setZoom(this._zoom);
    this._syncZoomLabel();
    this._renderAll(this.dataSource.getSnapshot());
  }

  _byId(id) {
    return this._root.getElementById
      ? this._root.getElementById(id)
      : this._root.querySelector(`#${id}`);
  }

  _queryRefs() {
    return {
      brandHomeBtn: this._byId("brandHomeBtn"),
      workspaceLabel: this._byId("workspaceLabel"),
      modeIndicator: this._byId("modeIndicator"),
      modeDot: this._byId("modeDot"),
      modeLabel: this._byId("modeLabel"),
      runObjective: this._byId("runObjective"),
      runLabel: this._byId("runLabel"),
      resetBtn: this._byId("reset"),
      stepBtn: this._byId("step"),
      playBtn: this._byId("play"),
      speedControlsEl: this._byId("speedControls"),
      editConnectionsBtn: this._byId("editConnections"),
      activeOnlyInput: this._byId("activeOnly"),
      recentOnlyInput: this._byId("recentOnly"),
      graphFiltersWrap: this._byId("graphFiltersWrap"),
      zoomControlsWrap: this._byId("zoomControlsWrap"),
      zoomOutBtn: this._byId("zoomOut"),
      zoomInBtn: this._byId("zoomIn"),
      zoomResetBtn: this._byId("zoomReset"),
      resetLayoutBtn: this._byId("resetLayout"),
      graphTab: this._byId("graphTab"),
      matrixTab: this._byId("matrixTab"),
      graphViewEl: this._byId("graphView"),
      matrixViewEl: this._byId("matrixView"),
      matrixToolbarEl: this._byId("matrixToolbar"),
      matrixTableEl: this._byId("matrixTable"),
      svgEl: this._byId("network"),
      edgesLayerEl: this._byId("edges"),
      messagesLayerEl: this._byId("messages"),
      nodesLayerEl: this._byId("nodes"),
      inspectTypeEl: this._byId("inspectType"),
      inspectorBodyEl: this._byId("inspector"),
      eventListEl: this._byId("eventList"),
      eventCountEl: this._byId("eventCount"),
      activityFiltersEl: this._byId("activityFilters"),
      summaryModeEl: this._byId("summaryMode"),
      deliveredEl: this._byId("delivered"),
      inTransitEl: this._byId("inTransit"),
      pendingMessagesEl: this._byId("pendingMessages"),
      deniedEl: this._byId("denied"),
      reusedEl: this._byId("reused"),
      tasksCompletedEl: this._byId("tasksCompleted"),
      blockedTasksEl: this._byId("blockedTasks"),
      activeAgentsEl: this._byId("activeAgents"),
      pausedStoppedAgentsEl: this._byId("pausedStoppedAgents"),
      tokensCostEl: this._byId("tokensCost"),
      progressBarEl: this._byId("progress"),
      progressTextEl: this._byId("progressText"),
      footerStatusEl: this._byId("footerStatus"),
      footerPolicyEl: this._byId("footerPolicy"),
    };
  }

  _initViews(options) {
    this.graphView = new GraphView({
      svgEl: this._refs.svgEl,
      edgesLayerEl: this._refs.edgesLayerEl,
      nodesLayerEl: this._refs.nodesLayerEl,
      agents: this._agents,
      nodePositions: this._nodePositions,
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onNodeMove: (agentId, pos) => {
        this._nodePositions[agentId] = pos;
        this._persistState();
        this._renderGraphOnly(this.dataSource.getSnapshot());
        this.animator.refreshGeometry();
        this._syncLayoutResetButton();
      },
    });

    this.animator = new MessageAnimator({
      layerEl: this._refs.messagesLayerEl,
      documentObj: this._doc,
      getRouteGeometry: (connId) => this.graphView.getRouteGeometry(connId),
      onMessageComplete: (msgId) => this.dataSource.completeMessage(msgId),
      requestFrame: options.requestFrame,
      cancelFrame: options.cancelFrame,
      reducedMotion: this._reducedMotion,
    });

    this.inspectorView = new InspectorView({
      bodyEl: this._refs.inspectorBodyEl,
      typeLabelEl: this._refs.inspectTypeEl,
      agents: this._agents,
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onOpenAddConnection: (seedAgentId) =>
        this.openAddConnection(seedAgentId),
      onStageRoute: (from, to, allowed) =>
        this.policyStore.stageRoute(from, to, allowed),
      onApplyPending: (pauseFirst) => this.applyPolicyChanges(pauseFirst),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
      onPauseAgent: (agentId) => this.dataSource.pauseAgent(agentId),
      onResumeAgent: (agentId) => this.dataSource.resumeAgent(agentId),
      onStopAgent: (agentId) => this.dataSource.stopAgent(agentId),
    });

    this.matrixView = new MatrixView({
      containerEl: this._refs.matrixTableEl,
      toolbarEl: this._refs.matrixToolbarEl,
      agents: this._agents,
      onToggleCell: (from, to, nextAllowed) =>
        this.policyStore.stageRoute(from, to, nextAllowed),
      onInspectPair: (connId) => this.select("connection", connId),
      onApplyPending: (pauseFirst) => this.applyPolicyChanges(pauseFirst),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
      onPauseAgent: (agentId) => this.dataSource.pauseAgent(agentId),
      onResumeAgent: (agentId) => this.dataSource.resumeAgent(agentId),
      onStopAgent: (agentId) => this.dataSource.stopAgent(agentId),
    });

    this.activityView = new ActivityView({
      listEl: this._refs.eventListEl,
      countEl: this._refs.eventCountEl,
      filtersEl: this._refs.activityFiltersEl,
      agents: this._agents,
      onSelectEvent: (eventId) => this.select("event", eventId),
      onFilterChange: (filter) => {
        this._activityFilter = filter;
        this._renderActivity(this.dataSource.getSnapshot());
      },
    });

    this.summaryView = new SummaryView({
      modeBadgeEl: this._refs.summaryModeEl,
      deliveredEl: this._refs.deliveredEl,
      inTransitEl: this._refs.inTransitEl,
      pendingMessagesEl: this._refs.pendingMessagesEl,
      deniedEl: this._refs.deniedEl,
      reusedEl: this._refs.reusedEl,
      tasksCompletedEl: this._refs.tasksCompletedEl,
      blockedTasksEl: this._refs.blockedTasksEl,
      activeAgentsEl: this._refs.activeAgentsEl,
      pausedStoppedAgentsEl: this._refs.pausedStoppedAgentsEl,
      tokensCostEl: this._refs.tokensCostEl,
      progressBarEl: this._refs.progressBarEl,
      progressTextEl: this._refs.progressTextEl,
    });
  }

  _bindControls() {
    this._refs.brandHomeBtn?.addEventListener("click", () => {
      this.setTab("graph");
    });

    this._refs.playBtn.addEventListener("click", () => {
      const snap = this.dataSource.getSnapshot();
      if (snap.status === "Running") {
        this.dataSource.pause();
      } else if (snap.status === "Paused") {
        this.dataSource.resume();
      } else if (snap.status === "Complete") {
        this.dataSource.replay();
      } else {
        this.dataSource.start();
      }
    });

    this._refs.stepBtn.addEventListener("click", () => {
      this.dataSource.step();
    });

    this._refs.resetBtn.addEventListener("click", () => {
      this.animator.clear();
      this.dataSource.reset();
    });

    if (this._refs.speedControlsEl) {
      const speedBtns = this._refs.speedControlsEl.querySelectorAll(
        "button[data-speed]"
      );
      for (const btn of speedBtns) {
        btn.addEventListener("click", () => {
          const val = Number(btn.getAttribute("data-speed"));
          if (PLAYBACK_SPEEDS.includes(val)) {
            this.setPlaybackSpeed(val);
          }
        });
      }
    }

    this._refs.editConnectionsBtn.addEventListener("click", () => {
      if (this._selection.type === "add_connection") {
        this.select("agent", "orchestrator");
      } else {
        this.openAddConnection();
      }
    });

    this._refs.activeOnlyInput.addEventListener("change", () => {
      if (this._refs.activeOnlyInput.checked) {
        this._filterMode = "active";
        this._refs.recentOnlyInput.checked = false;
      } else {
        this._filterMode = this._refs.recentOnlyInput.checked ? "recent" : "all";
      }
      this._persistState();
      this._renderGraphOnly(this.dataSource.getSnapshot());
    });

    this._refs.recentOnlyInput.addEventListener("change", () => {
      if (this._refs.recentOnlyInput.checked) {
        this._filterMode = "recent";
        this._refs.activeOnlyInput.checked = false;
      } else {
        this._filterMode = this._refs.activeOnlyInput.checked ? "active" : "all";
      }
      this._persistState();
      this._renderGraphOnly(this.dataSource.getSnapshot());
    });

    this._refs.graphTab.addEventListener("click", () => this.setTab("graph"));
    this._refs.matrixTab.addEventListener("click", () => this.setTab("matrix"));

    this._refs.zoomInBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom + 0.15);
      this._syncZoomLabel();
      this._persistState();
    });

    this._refs.zoomOutBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom - 0.15);
      this._syncZoomLabel();
      this._persistState();
    });

    this._refs.zoomResetBtn.addEventListener("click", () => {
      this._zoom = this.graphView.fitToView();
      this._syncZoomLabel();
      this._persistState();
    });

    this._refs.resetLayoutBtn.addEventListener("click", () => {
      this._nodePositions = getDefaultNodePositions();
      this.graphView.setNodePositions(this._nodePositions);
      this._zoom = this.graphView.fitToView();
      this._syncZoomLabel();
      this._syncLayoutResetButton();
      this._persistState();
      this._renderGraphOnly(this.dataSource.getSnapshot());
      this.animator.refreshGeometry();
    });
  }

  setPlaybackSpeed(speed) {
    if (!PLAYBACK_SPEEDS.includes(speed)) return;
    this.dataSource.setPlaybackSpeed(speed);
    this.animator.setSpeed(speed);
    this._persistState();
  }

  _persistState() {
    saveLocalState(this._storage, {
      routes: this.policyStore.exportRoutes(),
      zoom: this._zoom,
      filterMode: this._filterMode,
      playbackSpeed: this.dataSource.getPlaybackSpeed(),
      nodePositions: this._nodePositions,
    });
  }

  _syncZoomLabel() {
    this._refs.zoomResetBtn.textContent = `${Math.round(this._zoom * 100)}%`;
    this._refs.zoomResetBtn.title = "Fit graph to view (100%)";
  }

  _syncLayoutResetButton() {
    const moved = !isDefaultLayout(this._nodePositions);
    this._refs.resetLayoutBtn.classList.toggle("hidden", !moved);
  }

  select(type, id) {
    this._selection = { type, id };
    const snap = this.dataSource.getSnapshot();
    this._renderGraphOnly(snap);
    this.inspectorView.render({
      selection: this._selection,
      snapshot: snap,
      policyStore: this.policyStore,
    });
    this._renderActivity(snap);
    this._syncEditButton();
  }

  openAddConnection(seedAgentId = null) {
    this._selection = { type: "add_connection", seedAgentId };
    const snap = this.dataSource.getSnapshot();
    this._renderGraphOnly(snap);
    this.inspectorView.render({
      selection: this._selection,
      snapshot: snap,
      policyStore: this.policyStore,
    });
    this._syncEditButton();
  }

  setTab(tab) {
    const isMatrix = tab === "matrix";
    this._activeTab = isMatrix ? "matrix" : "graph";
    this._refs.graphViewEl.classList.toggle("hidden", isMatrix);
    this._refs.matrixViewEl.classList.toggle("hidden", !isMatrix);
    this._refs.graphFiltersWrap.classList.toggle("hidden", isMatrix);
    this._refs.zoomControlsWrap.classList.toggle("hidden", isMatrix);
    this._refs.graphTab.setAttribute("aria-pressed", String(!isMatrix));
    this._refs.matrixTab.setAttribute("aria-pressed", String(isMatrix));
  }

  applyPolicyChanges(pauseFirst = false) {
    if (pauseFirst && this.dataSource.getSnapshot().status === "Running") {
      this.dataSource.pause();
    }
    const revisionRecord = this.policyStore.applyPending(this._agentNamesById);
    if (revisionRecord) {
      this._persistState();
      this.dataSource.notifyPolicyRevision(revisionRecord);
    }
  }

  cancelPolicyChanges() {
    this.policyStore.cancelPending();
  }

  resetPermissionsToDefaults() {
    if (this.dataSource.getSnapshot().status === "Running") {
      this.dataSource.pause();
    }
    const revisionRecord = this.policyStore.resetToDefaults();
    clearLocalState(this._storage);
    this._persistState();
    if (revisionRecord) {
      this.dataSource.notifyPolicyRevision(revisionRecord);
    } else {
      this._renderAll(this.dataSource.getSnapshot());
    }
  }

  _onPolicyChanged(_revisionRecord) {
    const snap = this.dataSource.getSnapshot();
    this._renderGraphOnly(snap);
    this.matrixView.render({ policyStore: this.policyStore, snapshot: snap });
    this.inspectorView.render({
      selection: this._selection,
      snapshot: snap,
      policyStore: this.policyStore,
    });
    this._refs.footerPolicyEl.textContent = `Policy v${this.policyStore.revision} · ${this.policyStore.getDirectedPermissionCount()} directed routes`;
  }

  _onSnapshot(snapshot) {
    this._renderAll(snapshot);
  }

  _getPendingPairIds() {
    const ids = new Set();
    for (const ch of this.policyStore.getPendingChanges()) {
      const conn = this.policyStore.getConnectionForPair(ch.from, ch.to);
      if (conn) ids.add(conn.id);
    }
    return ids;
  }

  _renderGraphOnly(snapshot) {
    const connections = this.policyStore.getVisibleConnections();
    const activeConnectionIds = new Set(
      snapshot.inTransitMessages
        .map((m) => m.connectionId)
        .filter(Boolean)
    );

    const latestSeq = snapshot.events.length > 0 ? snapshot.events.at(-1).sequence : 0;
    const recentConnectionIds = new Set();
    for (const [connId, st] of Object.entries(snapshot.connectionStats)) {
      if (st.inTransit > 0 || (st.lastActiveSeq > 0 && latestSeq - st.lastActiveSeq <= 6)) {
        recentConnectionIds.add(connId);
      }
    }

    this._refs.activeOnlyInput.checked = this._filterMode === "active";
    this._refs.recentOnlyInput.checked = this._filterMode === "recent";

    this.graphView.render({
      connections,
      selection: this._selection,
      agentStatuses: snapshot.agentStatuses,
      activeConnectionIds,
      recentConnectionIds,
      filterMode: this._filterMode,
      pendingPairIds: this._getPendingPairIds(),
    });
  }

  _renderActivity(snapshot) {
    const selectedEventId =
      this._selection.type === "event" ? this._selection.id : null;
    this.activityView.render({
      events: snapshot.events,
      filter: this._activityFilter,
      selectedEventId,
    });
  }

  _syncEditButton() {
    const active = this._selection.type === "add_connection";
    this._refs.editConnectionsBtn.setAttribute("aria-pressed", String(active));
  }

  _renderAll(snapshot) {
    // Topbar & heading
    const modeInfo =
      EXECUTION_MODES[snapshot.mode] || EXECUTION_MODES.local_simulation;
    this._refs.workspaceLabel.textContent = snapshot.workspace;
    this._refs.modeLabel.textContent = modeInfo.label;
    this._refs.modeIndicator.setAttribute("data-mode", modeInfo.id);
    this._refs.modeDot.setAttribute("data-tone", modeInfo.tone);

    this._refs.runObjective.textContent = snapshot.objective;
    this._refs.runLabel.textContent = `${snapshot.id} · ${snapshot.status}`;

    // Primary playback control
    const isRunning = snapshot.status === "Running";
    const isComplete = snapshot.status === "Complete";
    const isPaused = snapshot.status === "Paused";
    const playLabel = isRunning
      ? "Pause"
      : isComplete
        ? "Replay"
        : isPaused
          ? "Continue"
          : "Start demo";
    const playSpan = this._refs.playBtn.querySelector("span");
    const playIconPath = this._refs.playBtn.querySelector("path");
    if (playSpan) playSpan.textContent = playLabel;
    if (playIconPath) {
      playIconPath.setAttribute(
        "d",
        isRunning ? "M5 3v10M11 3v10" : "m5 3 8 5-8 5z"
      );
    }
    this._refs.stepBtn.disabled = isRunning || isComplete;

    // Graph must render BEFORE animator syncs so newly added edges have geometry ready.
    this._renderGraphOnly(snapshot);
    this.animator.setSpeed(snapshot.playbackSpeed || DEFAULT_PLAYBACK_SPEED);
    this.animator.syncMessages(
      snapshot.inTransitMessages,
      Boolean(snapshot.animationsFrozen)
    );

    if (this._refs.speedControlsEl) {
      const currentSpeed = snapshot.playbackSpeed || DEFAULT_PLAYBACK_SPEED;
      const speedBtns = this._refs.speedControlsEl.querySelectorAll(
        "button[data-speed]"
      );
      for (const btn of speedBtns) {
        const active = Number(btn.getAttribute("data-speed")) === currentSpeed;
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    // Synchronize inspector, matrix, activity, summary, and footer.
    this.inspectorView.render({
      selection: this._selection,
      snapshot,
      policyStore: this.policyStore,
    });
    this.matrixView.render({
      policyStore: this.policyStore,
      snapshot,
    });
    this._renderActivity(snapshot);
    this.summaryView.render(snapshot);
    this._syncLayoutResetButton();
    this._syncEditButton();

    this._refs.footerStatusEl.textContent = snapshot.simulated
      ? "Local simulation · No real providers, credentials or repository access"
      : "Live mode · Authorized core observation";
    this._refs.footerPolicyEl.textContent = `Policy v${snapshot.policyRevision} · ${this.policyStore.getDirectedPermissionCount()} directed routes`;
  }

  dispose() {
    if (this._unsubData) this._unsubData();
    if (this._unsubPolicy) this._unsubPolicy();
    this.animator.dispose();
    this.dataSource.dispose();
  }
}

  // --- workspace-file.js ---

const WORKSPACE_LIMIT = 1024 * 1024;

function checkWorkspace(valid, message = "Invalid workspace fields.") {
  if (!valid) throw new Error(message);
}

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function fields(value, requiredKeys, optionalKeys = []) {
  checkWorkspace(isPlainObject(value));
  const allowed = new Set([...requiredKeys, ...optionalKeys]);
  const actual = Object.keys(value);
  checkWorkspace(
    requiredKeys.every((key) => Object.hasOwn(value, key)) &&
      actual.every((key) => allowed.has(key))
  );
}

function workspaceText(value, limit) {
  checkWorkspace(
    typeof value === "string" &&
      value.length &&
      value.length <= limit &&
      value.trim() === value
  );
}

function checkSize(raw) {
  checkWorkspace(
    typeof raw === "string" &&
      raw.length <= WORKSPACE_LIMIT &&
      new TextEncoder().encode(raw).length <= WORKSPACE_LIMIT,
    "Workspace exceeds 1 MiB."
  );
}

function checkWorldPoint(point, message = "Invalid graph position.") {
  fields(point, ["x", "y"]);
  checkWorkspace(
    Number.isInteger(point.x) &&
      point.x >= WORLD_MIN &&
      point.x <= WORLD_MAX &&
      Number.isInteger(point.y) &&
      point.y >= WORLD_MIN &&
      point.y <= WORLD_MAX,
    message
  );
}

function portableContexts(snap) {
  return snap.contexts.map(({ current, history }) => ({
    id: current.id,
    kind: current.kind,
    invalidated: current.status === "invalidated",
    versions: history.map(({ title, content }) => ({ title, text: content.text })),
  }));
}

function checkContextBudget(contexts) {
  // Leave room for the full team and all directed routes, even after a large import.
  checkWorkspace(
    contexts.reduce((sum, entry) => sum + entry.versions.length, 0) <= 1000 &&
      new TextEncoder().encode(JSON.stringify(contexts)).length <= 1000 * 1024,
    "Context limit reached (1,000 versions or 1,000 KiB). Export before resetting."
  );
}

function checkContextAddition(snap, version, contextId) {
  const contexts = portableContexts(snap);
  if (contextId) {
    const entry = contexts.find((c) => c.id === contextId);
    checkWorkspace(entry, "Context no longer available.");
    entry.versions.push(version);
  } else {
    // Reserve the maximum ID length before the engine generates it.
    contexts.push({
      id: "x".repeat(60),
      kind: version.kind,
      invalidated: false,
      versions: [{ title: version.title, text: version.text }],
    });
  }
  checkContextBudget(contexts);
}

function encodeWorkspace(snap, positions, guideHidden, zoom, viewPrefs = null) {
  const contexts = portableContexts(snap);
  checkContextBudget(contexts);
  const payload = {
    format: "uao-workspace",
    version: 1,
    preset: snap.preset,
    guideHidden,
    zoom: Math.round(zoom * 100) / 100,
    agents: snap.agents.map(({ id, name, role, icon, contextWriteAllowed }) => ({
      id,
      name,
      role,
      icon,
      contextWriteAllowed,
      x: Math.round(positions[id].x),
      y: Math.round(positions[id].y),
    })),
    routes: snap.directedRoutes,
    contexts,
  };

  if (viewPrefs && typeof viewPrefs === "object") {
    const view = {};
    if (VALID_ORIENTATIONS.includes(viewPrefs.orientation)) {
      view.orientation = viewPrefs.orientation;
    }
    if (
      viewPrefs.camera &&
      Number.isFinite(viewPrefs.camera.x) &&
      Number.isFinite(viewPrefs.camera.y)
    ) {
      view.camera = {
        x: Math.round(viewPrefs.camera.x * 100) / 100,
        y: Math.round(viewPrefs.camera.y * 100) / 100,
      };
    }
    if (viewPrefs.layouts && typeof viewPrefs.layouts === "object") {
      const cleanLayouts = {};
      const validIds = new Set(snap.agents.map((a) => a.id));
      for (const orient of VALID_ORIENTATIONS) {
        const map = viewPrefs.layouts[orient];
        if (!map || typeof map !== "object") continue;
        const out = {};
        let count = 0;
        for (const id of validIds) {
          const p = map[id];
          if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            out[id] = { x: Math.round(p.x), y: Math.round(p.y) };
            count += 1;
          }
        }
        if (count > 0) cleanLayouts[orient] = out;
      }
      if (Object.keys(cleanLayouts).length > 0) {
        view.layouts = cleanLayouts;
      }
    }
    if (Object.keys(view).length > 0) {
      payload.view = view;
    }
  }

  const raw = JSON.stringify(payload);
  checkSize(raw);
  return raw;
}

function decodeWorkspace(raw, options = {}) {
  checkSize(raw);
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Cannot read workspace JSON.");
  }
  checkWorkspace(
    data?.format === "uao-workspace" && data.version === 1,
    "Unsupported workspace format or version."
  );
  fields(
    data,
    ["format", "version", "preset", "guideHidden", "zoom", "agents", "routes", "contexts"],
    ["view"]
  );
  const { preset, guideHidden, zoom, agents, routes, contexts, view } = data;
  checkWorkspace(
    ["example", "empty"].includes(preset) &&
      typeof guideHidden === "boolean" &&
      Number.isFinite(zoom) &&
      zoom >= MIN_ZOOM &&
      zoom <= MAX_ZOOM &&
      Math.round(zoom * 100) / 100 === zoom
  );
  checkWorkspace(
    Array.isArray(agents) &&
      agents.length <= 8 &&
      agents[0]?.id === "orchestrator" &&
      Array.isArray(routes) &&
      routes.length <= 56 &&
      Array.isArray(contexts) &&
      contexts.length <= 1000
  );

  const engine = new BrowserWorkspaceEngine({ ...options, preset });
  const seed = engine.getSnapshot().agents;
  const ids = new Set(agents.map((a) => a?.id));
  checkWorkspace(ids.size === agents.length, "Duplicate agent identity.");
  for (const agent of seed) {
    if (!ids.has(agent.id)) checkWorkspace(engine.removeAgent(agent.id).ok);
  }
  const positions = {};
  for (const agent of agents) {
    fields(agent, ["id", "name", "role", "icon", "contextWriteAllowed", "x", "y"]);
    const { id, name, role, icon, contextWriteAllowed, x, y } = agent;
    workspaceText(id, 40);
    workspaceText(name, 40);
    workspaceText(role, 80);
    checkWorkspace(typeof contextWriteAllowed === "boolean");
    let descriptor = seed.find((a) => a.id === id);
    if (!descriptor) {
      checkWorkspace(["code", "design", "database", "check"].includes(icon));
      const suffix = " · read-only context";
      checkWorkspace(contextWriteAllowed || role.endsWith(suffix));
      const specialty = contextWriteAllowed ? role : role.slice(0, -suffix.length);
      const result = engine.addAgent({ name, specialty, icon, contextWriteAllowed }, id);
      checkWorkspace(result.ok, "Invalid worker identity or role.");
      descriptor = result.agent;
    }
    checkWorkspace(
      descriptor.name === name &&
        descriptor.role === role &&
        descriptor.icon === icon &&
        descriptor.contextWriteAllowed === contextWriteAllowed,
      "Agent conflicts with its identity or permissions."
    );
    checkWorldPoint({ x, y });
    positions[id] = { x, y };
  }
  checkWorkspace(
    engine.getSnapshot().agents.every((a, index) => a.id === agents[index].id),
    "Unexpected order for the preset team."
  );

  // Decode optional presentation-only view preferences (backward compatible with legacy v1).
  let orientation = DEFAULT_ORIENTATION;
  let camera = null;
  const layouts = {};

  if (view !== undefined) {
    fields(view, [], ["orientation", "camera", "layouts"]);
    if (view.orientation !== undefined) {
      checkWorkspace(
        VALID_ORIENTATIONS.includes(view.orientation),
        "Invalid layout orientation."
      );
      orientation = view.orientation;
    }
    if (view.camera !== undefined && view.camera !== null) {
      fields(view.camera, ["x", "y"]);
      checkWorkspace(
        typeof view.camera.x === "number" &&
          Number.isFinite(view.camera.x) &&
          view.camera.x >= CAMERA_PAN_MIN &&
          view.camera.x <= CAMERA_PAN_MAX &&
          typeof view.camera.y === "number" &&
          Number.isFinite(view.camera.y) &&
          view.camera.y >= CAMERA_PAN_MIN &&
          view.camera.y <= CAMERA_PAN_MAX,
        "Invalid camera coordinates."
      );
      camera = {
        x: Math.round(view.camera.x * 100) / 100,
        y: Math.round(view.camera.y * 100) / 100,
        zoom,
      };
    }
    if (view.layouts !== undefined) {
      fields(view.layouts, [], VALID_ORIENTATIONS);
      for (const orient of VALID_ORIENTATIONS) {
        const savedMap = view.layouts[orient];
        if (savedMap === undefined) continue;
        checkWorkspace(isPlainObject(savedMap), "Invalid saved orientation layout.");
        const cleanMap = {};
        for (const key of Object.keys(savedMap)) {
          checkWorkspace(ids.has(key), "Saved layout references unknown agent.");
          checkWorldPoint(savedMap[key], "Invalid saved layout position.");
          cleanMap[key] = { x: savedMap[key].x, y: savedMap[key].y };
        }
        if (Object.keys(cleanMap).length > 0) {
          layouts[orient] = cleanMap;
        }
      }
    }
  }

  // Always preserve top-level agent positions in the active orientation without clamping.
  layouts[orientation] = { ...(layouts[orientation] || {}), ...positions };

  const allowed = new Set(routes);
  checkWorkspace(
    allowed.size === routes.length &&
      routes.every((route) => {
        if (typeof route !== "string") return false;
        const parts = route.split("->");
        return parts.length === 2 && parts[0] !== parts[1] && parts.every((id) => ids.has(id));
      }) &&
      agents
        .slice(1)
        .every(
          ({ id }) => allowed.has("orchestrator->" + id) && allowed.has(id + "->orchestrator")
        ),
    "Invalid or missing connection."
  );
  engine.setDirectedRoutes(routes);

  for (const entry of contexts) {
    fields(entry, ["id", "kind", "invalidated", "versions"]);
    checkWorkspace(
      Array.isArray(entry.versions) && entry.versions.length > 0 && entry.versions.length <= 50
    );
    for (const version of entry.versions) {
      fields(version, ["title", "text"]);
      workspaceText(version.title, 200);
      workspaceText(version.text, 32768);
    }
    workspaceText(entry.id, 60);
    workspaceText(entry.kind, 32);
    checkWorkspace(typeof entry.invalidated === "boolean");
  }
  checkContextBudget(contexts);

  // Replay content under the local operator. Files cannot assert historical authorship.
  for (const { id, kind, invalidated, versions } of contexts) {
    versions.forEach(({ title, text }, index) => {
      const result =
        index === 0
          ? engine.publishContext({ id, kind, title, text })
          : engine.updateContext({ contextId: id, expectedVersion: index, title, text });
      checkWorkspace(
        result.ok && result.record.version === index + 1,
        "Invalid context or version."
      );
    });
    if (invalidated) {
      checkWorkspace(
        engine.invalidateContext({ contextId: id, expectedVersion: versions.length }).ok
      );
    }
  }
  return { engine, positions, guideHidden, zoom, orientation, camera, layouts };
}

  // --- workspace-storage.js ---

const WORKSPACE_KEY = "uao.public.workspace";

class WorkspaceStorage {
  constructor(browser, report) {
    this.browser = browser;
    this.report = report;
    this.check = event => {
      if (event.key != null && event.key !== WORKSPACE_KEY) return;
      try {
        if (this.storage.getItem(WORKSPACE_KEY) !== this.base) this.conflict();
      } catch {
        this.report("Save failed", "Storage unavailable. Export before leaving.");
      }
    };
  }

  load(options) {
    try {
      this.storage = this.browser.localStorage;
      this.base = this.storage.getItem(WORKSPACE_KEY);
      this.browser.addEventListener?.("storage", this.check);
      this.browser.addEventListener?.("pageshow", this.check);
      this.locks = this.browser.navigator?.locks;
    } catch {
      this.report("Unsaved", "Storage unavailable. Export before leaving.");
      return;
    }
    try {
      let candidate;
      if (this.base !== null) {
        const separator = this.base.indexOf("\n");
        const revision = this.base.slice(0, separator);
        if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(revision)) {
          throw new Error("Invalid local record.");
        }
        this.saved = this.base.slice(separator + 1);
        candidate = decodeWorkspace(this.saved, options);
        this.latest = this.saved;
      }
      if (!this.locks) this.report("Unsaved", "Safe saving requires Web Locks. Use HTTPS or loopback and export before leaving.");
      else if (candidate) this.report("Saved", "Restored from this browser.");
      else this.report("", "Changes save automatically in this browser.");
      return candidate;
    } catch (error) {
      this.blocked = true;
      this.report("Restore failed", error.message + " Saved data untouched. Import or reset to replace it.");
    }
  }

  conflict() {
    this.stale = true;
    this.report("Conflict", "Another tab changed this workspace. Export your changes, then reload.");
  }

  async save(raw, replace = false) {
    if (!this.locks || this.stale) return;
    if (replace) this.blocked = false;
    if (this.blocked) return;
    if (raw === this.latest) return;
    this.latest = raw;
    const ticket = {};
    this.ticket = ticket;
    this.report("Unsaved", "Saving in this browser…");
    try {
      await this.locks.request(WORKSPACE_KEY, () => {
        if (ticket !== this.ticket || this.stale) return;
        if (this.storage.getItem(WORKSPACE_KEY) !== this.base) return this.conflict();
        if (raw !== this.saved) {
          const record = this.browser.crypto.randomUUID() + "\n" + raw;
          this.storage.setItem(WORKSPACE_KEY, record);
          this.base = record;
          this.saved = raw;
        }
        this.report("Saved", "Saved in this browser.");
      });
    } catch {
      if (ticket === this.ticket) {
        this.latest = undefined;
        this.report("Save failed", "Check storage permissions or free space. Export before leaving. The next edit retries.");
      }
    }
  }

  unsaved(reason) {
    this.ticket = null;
    this.latest = undefined;
    this.report("Unsaved", reason);
  }

  dispose() {
    this.browser?.removeEventListener?.("storage", this.check);
    this.browser?.removeEventListener?.("pageshow", this.check);
  }
}

  // --- workspace-menu.js ---

function workspaceMenu(doc, trigger, actions) {
  const dialog = createEl(doc, "dialog", "workspace-dialog");
  dialog.setAttribute("aria-label", "Workspace");
  const heading = createEl(doc, "h2", "", "Workspace");
  const status = createEl(doc, "p", "small");
  status.setAttribute("role", "status");
  const note = createEl(doc, "p", "small muted",
    "Local to this browser. Clearing site data removes your save. Exports include agents, graph layout, applied permissions, preferences and all context versions. Content may be sensitive. Keep files private. Tasks and drafts last only this session. Resetting panel layout restores default panels without modifying workspace data.");
  const message = createEl(doc, "p", "small");
  message.setAttribute("role", "alert");
  const controls = createEl(doc, "div", "workspace-actions");
  const file = createEl(doc, "input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.hidden = true;
  dialog.append(heading, status, note, message, controls, file);
  doc.body.appendChild(dialog);
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-live", "polite");

  function button(label, click) {
    const b = createEl(doc, "button", "", label);
    b.addEventListener("click", click);
    return b;
  }

  function preview(label, summary, replace) {
    message.textContent = summary + " Replace this workspace and discard session tasks and drafts?";
    const cancel = button("Cancel", () => dialog.close());
    controls.replaceChildren(cancel, button(label, () => {
      if (!actions.replace(replace)) {
        message.textContent = "Wait for the current run to finish, then try again.";
        return;
      }
      dialog.close();
    }));
    cancel.focus?.();
  }

  let attempt = 0;
  dialog.addEventListener("close", () => { attempt++; });
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = "";
    const current = ++attempt;
    try {
      if (selected.size > WORKSPACE_LIMIT) throw new Error("Workspace exceeds 1 MiB.");
      const raw = await selected.text();
      if (current !== attempt) return;
      const candidate = actions.decode(raw);
      const snap = candidate.engine.getSnapshot();
      preview("Replace workspace",
        `${snap.agents.length} agents, ${snap.directedRoutes.length} directed routes, ${snap.contexts.length} context entries. Context will be republished by you.`, candidate);
    } catch (error) {
      if (current !== attempt) return;
      message.textContent = "Import failed. " + error.message + " Current workspace unchanged.";
    }
  });

  trigger.addEventListener("click", () => {
    message.textContent = "";
    const items = [
      button("Export workspace", () => {
        try {
          const link = createEl(doc, "a");
          link.href = URL.createObjectURL(new Blob([actions.encode()], { type: "application/json" }));
          link.download = "uao-workspace.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        } catch (error) { message.textContent = "Export failed. " + error.message; }
      }),
      button("Import workspace", () => file.click()),
    ];
    if (typeof actions.resetLayout === "function") {
      items.push(
        button("Reset panel layout", () => {
          actions.resetLayout();
          dialog.close();
        })
      );
    }
    items.push(
      button("Reset workspace", () => {
        attempt++;
        preview("Confirm reset", "Restore the original example team and welcome guide.", null);
      }),
      button("Close", () => dialog.close())
    );
    controls.replaceChildren(...items);
    dialog.showModal();
  });
  return (label, detail) => {
    trigger.textContent = label ? "Workspace · " + label : "Workspace";
    trigger.title = detail;
    status.textContent = detail;
  };
}

  // --- dock-layout-model.js ---

/**
 * Pure dockable workspace layout state model, responsive constraint solver,
 * and validated local preference persistence.
 *
 * Strictly stores structural UI layout preferences only (zone membership,
 * tab groups, split ratios, zone sizes, rail collapse state, and remembered
 * panel locations). Never stores task data, context data, selections,
 * credentials, or transient drag state.
 */

const DOCK_LAYOUT_STORAGE_KEY = "uao.public.workspace.layout.v1";
const DOCK_LAYOUT_FORMAT = "uao-layout";
const DOCK_LAYOUT_VERSION = 1;
const DOCK_LAYOUT_MAX_BYTES = 16 * 1024;

const DOCK_ZONES = Object.freeze(["left", "right", "bottom"]);
const DOCK_MAX_GROUPS_PER_ZONE = 3;
const DOCK_MIN_GROUP_RATIO = 0.18;
const DOCK_MIN_GRAPH_WIDTH = 320;
const DOCK_MIN_GRAPH_HEIGHT = 200;
const DOCK_SPLITTER_THICKNESS = 6;

const DOCK_ZONE_DEFAULTS = Object.freeze({
  left: 344,
  right: 344,
  bottom: 224,
});

const DOCK_ZONE_LIMITS = Object.freeze({
  left: Object.freeze({ min: 232, max: 620 }),
  right: Object.freeze({ min: 232, max: 620 }),
  bottom: Object.freeze({ min: 140, max: 480 }),
});

const DOCK_PANELS = Object.freeze({
  tasks: Object.freeze({
    id: "tasks",
    title: "Tasks",
    shortTitle: "Tasks",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 0,
    iconKey: "tasks",
    workbenchTab: true,
  }),
  agents: Object.freeze({
    id: "agents",
    title: "Agents",
    shortTitle: "Agents",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 1,
    iconKey: "agents",
    workbenchTab: true,
  }),
  context: Object.freeze({
    id: "context",
    title: "Shared context",
    shortTitle: "Context",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 2,
    iconKey: "context",
    workbenchTab: true,
  }),
  permissions: Object.freeze({
    id: "permissions",
    title: "Permissions",
    shortTitle: "Policy",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 3,
    iconKey: "matrixTab",
    workbenchTab: false,
  }),
  efficiency: Object.freeze({
    id: "efficiency",
    title: "Efficiency",
    shortTitle: "Reuse",
    defaultZone: "left",
    defaultGroupIndex: 0,
    defaultTabIndex: 4,
    iconKey: "efficiency",
    workbenchTab: true,
  }),
  inspector: Object.freeze({
    id: "inspector",
    title: "Inspector",
    shortTitle: "Inspector",
    defaultZone: "right",
    defaultGroupIndex: 0,
    defaultTabIndex: 0,
    iconKey: "inspector",
    workbenchTab: false,
  }),
  activity: Object.freeze({
    id: "activity",
    title: "Activity",
    shortTitle: "Activity",
    defaultZone: "bottom",
    defaultGroupIndex: 0,
    defaultTabIndex: 0,
    iconKey: "activity",
    workbenchTab: false,
  }),
  summary: Object.freeze({
    id: "summary",
    title: "Run summary",
    shortTitle: "Summary",
    defaultZone: "bottom",
    defaultGroupIndex: 0,
    defaultTabIndex: 1,
    iconKey: "summary",
    workbenchTab: false,
  }),
});

const DOCK_PANEL_IDS = Object.freeze(Object.keys(DOCK_PANELS));
const DOCK_PANEL_SET = new Set(DOCK_PANEL_IDS);
const DOCK_ZONE_SET = new Set(DOCK_ZONES);

function isDockPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isDockPanelId(value) {
  return typeof value === "string" && DOCK_PANEL_SET.has(value);
}

function isDockZoneId(value) {
  return typeof value === "string" && DOCK_ZONE_SET.has(value);
}

function clampDockZoneSize(zone, value) {
  const limits = DOCK_ZONE_LIMITS[zone] || DOCK_ZONE_LIMITS.left;
  const fallback = DOCK_ZONE_DEFAULTS[zone] ?? 320;
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.round(Math.max(limits.min, Math.min(limits.max, value)));
}

function createDefaultPanelPrefs() {
  const prefs = {};
  for (const id of DOCK_PANEL_IDS) {
    const def = DOCK_PANELS[id];
    prefs[id] = {
      zone: def.defaultZone,
      groupIndex: def.defaultGroupIndex,
      tabIndex: def.defaultTabIndex,
    };
  }
  return prefs;
}

function normalizeGroupRatios(groups) {
  if (groups.length === 0) return [];
  if (groups.length === 1) {
    return [{ ...groups[0], ratio: 1 }];
  }
  const minRatio = Math.min(DOCK_MIN_GROUP_RATIO, 1 / groups.length);
  const raw = groups.map((g) =>
    typeof g.ratio === "number" && Number.isFinite(g.ratio) && g.ratio > 0 ? g.ratio : 1
  );
  const sum = raw.reduce((acc, v) => acc + v, 0) || groups.length;
  const clamped = raw.map((v) => Math.max(minRatio, v / sum));
  const clampedSum = clamped.reduce((acc, v) => acc + v, 0);
  const normalized = clamped.map((v) => Math.round((v / clampedSum) * 10000) / 10000);
  // Adjust last ratio so the sum equals 1 within rounding precision.
  const partialSum = normalized.slice(0, -1).reduce((acc, v) => acc + v, 0);
  normalized[normalized.length - 1] = Math.max(
    minRatio,
    Math.round((1 - partialSum) * 10000) / 10000
  );
  return groups.map((g, idx) => ({ ...g, ratio: normalized[idx] }));
}

function cloneLayoutMutable(state) {
  const zones = {};
  for (const z of DOCK_ZONES) {
    const zState = state.zones[z];
    zones[z] = {
      size: zState.size,
      groups: zState.groups.map((g) => ({
        id: g.id,
        tabs: [...g.tabs],
        activeTab: g.activeTab,
        ratio: g.ratio,
      })),
    };
  }
  const panelPrefs = {};
  for (const id of DOCK_PANEL_IDS) {
    const pref = state.panelPrefs[id];
    panelPrefs[id] = {
      zone: pref.zone,
      groupIndex: pref.groupIndex,
      tabIndex: pref.tabIndex,
    };
  }
  return {
    railCompact: Boolean(state.railCompact),
    zones,
    panelPrefs,
  };
}

/**
 * Enforces every structural invariant on a candidate layout state:
 * - Unique panel membership across all zones and groups.
 * - Unknown panels removed.
 * - Empty groups removed; bounded max groups per zone.
 * - Valid deterministic activeTab fallback.
 * - Valid clamped zone sizes and normalized split ratios.
 * - Synchronized remembered panelPrefs for all open panels.
 */
function normalizeDockLayout(candidate) {
  const seen = new Set();
  const rawZones = isDockPlainObject(candidate?.zones) ? candidate.zones : {};
  const rawPrefs = isDockPlainObject(candidate?.panelPrefs) ? candidate.panelPrefs : {};
  const defaults = createDefaultPanelPrefs();

  const panelPrefs = {};
  for (const id of DOCK_PANEL_IDS) {
    const pref = rawPrefs[id];
    const zone = isDockZoneId(pref?.zone) ? pref.zone : defaults[id].zone;
    const groupIndex =
      typeof pref?.groupIndex === "number" && Number.isInteger(pref.groupIndex) && pref.groupIndex >= 0
        ? Math.min(pref.groupIndex, DOCK_MAX_GROUPS_PER_ZONE - 1)
        : defaults[id].groupIndex;
    const tabIndex =
      typeof pref?.tabIndex === "number" && Number.isInteger(pref.tabIndex) && pref.tabIndex >= 0
        ? Math.min(pref.tabIndex, DOCK_PANEL_IDS.length)
        : defaults[id].tabIndex;
    panelPrefs[id] = { zone, groupIndex, tabIndex };
  }

  const zones = {};
  for (const z of DOCK_ZONES) {
    const rawZone = isDockPlainObject(rawZones[z]) ? rawZones[z] : {};
    const size = clampDockZoneSize(z, rawZone.size);
    const rawGroups = Array.isArray(rawZone.groups) ? rawZone.groups : [];
    const groups = [];

    for (const rawGroup of rawGroups) {
      if (!isDockPlainObject(rawGroup) || !Array.isArray(rawGroup.tabs)) continue;
      const cleanTabs = [];
      for (const tabId of rawGroup.tabs) {
        if (!isDockPanelId(tabId) || seen.has(tabId)) continue;
        seen.add(tabId);
        cleanTabs.push(tabId);
      }
      if (cleanTabs.length === 0) continue;

      if (groups.length < DOCK_MAX_GROUPS_PER_ZONE) {
        const activeTab = cleanTabs.includes(rawGroup.activeTab)
          ? rawGroup.activeTab
          : cleanTabs[0];
        const ratio =
          typeof rawGroup.ratio === "number" && Number.isFinite(rawGroup.ratio) && rawGroup.ratio > 0
            ? rawGroup.ratio
            : 1;
        groups.push({
          id: `${z}-${groups.length}`,
          tabs: cleanTabs,
          activeTab,
          ratio,
        });
      } else {
        // Merge excess groups cleanly into the last allowed group.
        const target = groups[groups.length - 1];
        target.tabs.push(...cleanTabs);
      }
    }

    const normalizedGroups = normalizeGroupRatios(groups).map((g, gi) => ({
      id: `${z}-${gi}`,
      tabs: g.tabs,
      activeTab: g.tabs.includes(g.activeTab) ? g.activeTab : g.tabs[0],
      ratio: g.ratio,
    }));

    normalizedGroups.forEach((g, gi) => {
      g.tabs.forEach((tabId, ti) => {
        panelPrefs[tabId] = { zone: z, groupIndex: gi, tabIndex: ti };
      });
    });

    zones[z] = {
      size,
      groups: normalizedGroups,
    };
  }

  return {
    railCompact: Boolean(candidate?.railCompact),
    zones,
    panelPrefs,
  };
}

/**
 * Creates the compact, graph-centered default 0.9.2 layout preserving the
 * 0.9.1 startup experience (Tasks open on the left; right and bottom closed).
 */
function createDefaultDockLayout() {
  return normalizeDockLayout({
    railCompact: false,
    zones: {
      left: {
        size: DOCK_ZONE_DEFAULTS.left,
        groups: [{ id: "left-0", tabs: ["tasks"], activeTab: "tasks", ratio: 1 }],
      },
      right: {
        size: DOCK_ZONE_DEFAULTS.right,
        groups: [],
      },
      bottom: {
        size: DOCK_ZONE_DEFAULTS.bottom,
        groups: [],
      },
    },
    panelPrefs: createDefaultPanelPrefs(),
  });
}

function findDockPanelLocation(state, panelId) {
  if (!isDockPanelId(panelId) || !state?.zones) return null;
  for (const zone of DOCK_ZONES) {
    const groups = state.zones[zone]?.groups || [];
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const group = groups[groupIndex];
      const tabIndex = group.tabs.indexOf(panelId);
      if (tabIndex !== -1) {
        return { zone, groupIndex, tabIndex, group };
      }
    }
  }
  return null;
}

function isDockPanelOpen(state, panelId) {
  return findDockPanelLocation(state, panelId) !== null;
}

function isDockPanelActive(state, panelId) {
  const loc = findDockPanelLocation(state, panelId);
  return Boolean(loc && loc.group.activeTab === panelId);
}

/**
 * Reveals a panel without duplicating or forcibly relocating it.
 * If closed, opens it in its remembered zone/group (respecting prior moves).
 */
function openDockPanel(state, panelId, options = {}) {
  if (!isDockPanelId(panelId)) return state;
  const next = cloneLayoutMutable(state);
  const existing = findDockPanelLocation(next, panelId);
  if (existing) {
    next.zones[existing.zone].groups[existing.groupIndex].activeTab = panelId;
    return normalizeDockLayout(next);
  }

  const pref = next.panelPrefs[panelId] || createDefaultPanelPrefs()[panelId];
  const zone = isDockZoneId(options.zone) ? options.zone : pref.zone;
  const zoneGroups = next.zones[zone].groups;

  if (zoneGroups.length === 0) {
    zoneGroups.push({
      id: `${zone}-0`,
      tabs: [panelId],
      activeTab: panelId,
      ratio: 1,
    });
  } else {
    const gi = Math.max(0, Math.min(pref.groupIndex ?? 0, zoneGroups.length - 1));
    const group = zoneGroups[gi];
    const insertAt = Math.max(0, Math.min(pref.tabIndex ?? group.tabs.length, group.tabs.length));
    group.tabs.splice(insertAt, 0, panelId);
    group.activeTab = panelId;
  }

  return normalizeDockLayout(next);
}

/**
 * Closes a single panel while preserving its remembered docking location.
 */
function closeDockPanel(state, panelId) {
  if (!isDockPanelId(panelId)) return state;
  const next = cloneLayoutMutable(state);
  const loc = findDockPanelLocation(next, panelId);
  if (!loc) return state;

  const group = next.zones[loc.zone].groups[loc.groupIndex];
  next.panelPrefs[panelId] = {
    zone: loc.zone,
    groupIndex: loc.groupIndex,
    tabIndex: loc.tabIndex,
  };
  group.tabs.splice(loc.tabIndex, 1);

  if (group.tabs.length === 0) {
    next.zones[loc.zone].groups.splice(loc.groupIndex, 1);
  } else if (group.activeTab === panelId) {
    const fallbackIdx = Math.min(loc.tabIndex, group.tabs.length - 1);
    group.activeTab = group.tabs[fallbackIdx];
  }

  return normalizeDockLayout(next);
}

function closeDockGroup(state, zone, groupIndex) {
  if (!isDockZoneId(zone)) return state;
  const next = cloneLayoutMutable(state);
  const groups = next.zones[zone].groups;
  if (groupIndex < 0 || groupIndex >= groups.length) return state;
  const [removed] = groups.splice(groupIndex, 1);
  removed.tabs.forEach((tabId, ti) => {
    next.panelPrefs[tabId] = { zone, groupIndex, tabIndex: ti };
  });
  return normalizeDockLayout(next);
}

function closeDockZone(state, zone) {
  if (!isDockZoneId(zone)) return state;
  const next = cloneLayoutMutable(state);
  const groups = next.zones[zone].groups;
  if (groups.length === 0) return state;
  groups.forEach((group, gi) => {
    group.tabs.forEach((tabId, ti) => {
      next.panelPrefs[tabId] = { zone, groupIndex: gi, tabIndex: ti };
    });
  });
  next.zones[zone].groups = [];
  return normalizeDockLayout(next);
}

function setDockActiveTab(state, zone, groupIndex, panelId) {
  if (!isDockZoneId(zone) || !isDockPanelId(panelId)) return state;
  const next = cloneLayoutMutable(state);
  const group = next.zones[zone].groups[groupIndex];
  if (!group || !group.tabs.includes(panelId)) return state;
  group.activeTab = panelId;
  return normalizeDockLayout(next);
}

/**
 * Moves a panel to a target zone, tab group, tab index, or new split group.
 *
 * `target`:
 * - `{ kind: "zone", zone }`
 * - `{ kind: "tab", zone, groupIndex, insertIndex? }`
 * - `{ kind: "split", zone, groupIndex?, position: "before" | "after" }`
 */
function moveDockPanel(state, panelId, target) {
  if (!isDockPanelId(panelId) || !target || !isDockZoneId(target.zone)) {
    return state;
  }
  const next = cloneLayoutMutable(state);
  const src = findDockPanelLocation(next, panelId);

  // Guard no-op split of a solo panel onto itself.
  if (
    src &&
    target.kind === "split" &&
    src.zone === target.zone &&
    src.groupIndex === (target.groupIndex ?? 0) &&
    next.zones[src.zone].groups[src.groupIndex].tabs.length === 1
  ) {
    return state;
  }

  let targetZone = target.zone;
  let targetGroupIndex =
    typeof target.groupIndex === "number" && Number.isInteger(target.groupIndex)
      ? target.groupIndex
      : 0;
  let targetInsertIndex =
    typeof target.insertIndex === "number" && Number.isInteger(target.insertIndex)
      ? target.insertIndex
      : null;

  // Remove from current group first (adjusting target indices if same zone/group).
  if (src) {
    const srcGroup = next.zones[src.zone].groups[src.groupIndex];
    const sameGroup =
      target.kind === "tab" &&
      src.zone === targetZone &&
      src.groupIndex === targetGroupIndex;

    srcGroup.tabs.splice(src.tabIndex, 1);
    if (sameGroup && targetInsertIndex !== null && src.tabIndex < targetInsertIndex) {
      targetInsertIndex -= 1;
    }

    if (srcGroup.tabs.length === 0) {
      next.zones[src.zone].groups.splice(src.groupIndex, 1);
      if (src.zone === targetZone && src.groupIndex < targetGroupIndex) {
        targetGroupIndex -= 1;
      }
    } else if (srcGroup.activeTab === panelId) {
      srcGroup.activeTab = srcGroup.tabs[Math.min(src.tabIndex, srcGroup.tabs.length - 1)];
    }
  }

  const destGroups = next.zones[targetZone].groups;

  if (target.kind === "split") {
    if (destGroups.length === 0) {
      destGroups.push({
        id: `${targetZone}-0`,
        tabs: [panelId],
        activeTab: panelId,
        ratio: 1,
      });
    } else if (destGroups.length >= DOCK_MAX_GROUPS_PER_ZONE) {
      // Bounded fallback: append as tab into the nearest valid group.
      const clampedIdx = Math.max(0, Math.min(targetGroupIndex, destGroups.length - 1));
      destGroups[clampedIdx].tabs.push(panelId);
      destGroups[clampedIdx].activeTab = panelId;
    } else {
      const clampedIdx = Math.max(0, Math.min(targetGroupIndex, destGroups.length - 1));
      const baseGroup = destGroups[clampedIdx];
      const splitRatio = Math.max(DOCK_MIN_GROUP_RATIO, (baseGroup.ratio || 1) / 2);
      baseGroup.ratio = splitRatio;
      const newGroup = {
        id: `${targetZone}-new`,
        tabs: [panelId],
        activeTab: panelId,
        ratio: splitRatio,
      };
      const insertAt = target.position === "before" ? clampedIdx : clampedIdx + 1;
      destGroups.splice(insertAt, 0, newGroup);
    }
  } else if (target.kind === "tab" && destGroups.length > 0) {
    const clampedIdx = Math.max(0, Math.min(targetGroupIndex, destGroups.length - 1));
    const group = destGroups[clampedIdx];
    const insertAt =
      targetInsertIndex !== null
        ? Math.max(0, Math.min(targetInsertIndex, group.tabs.length))
        : group.tabs.length;
    group.tabs.splice(insertAt, 0, panelId);
    group.activeTab = panelId;
  } else {
    // target.kind === "zone" or target group empty.
    if (destGroups.length === 0) {
      destGroups.push({
        id: `${targetZone}-0`,
        tabs: [panelId],
        activeTab: panelId,
        ratio: 1,
      });
    } else {
      destGroups[0].tabs.push(panelId);
      destGroups[0].activeTab = panelId;
    }
  }

  return normalizeDockLayout(next);
}

function resizeDockZone(state, zone, nextSize) {
  if (!isDockZoneId(zone)) return state;
  const clamped = clampDockZoneSize(zone, nextSize);
  if (state.zones[zone].size === clamped) return state;
  const next = cloneLayoutMutable(state);
  next.zones[zone].size = clamped;
  return normalizeDockLayout(next);
}

function resetDockZoneSize(state, zone) {
  if (!isDockZoneId(zone)) return state;
  return resizeDockZone(state, zone, DOCK_ZONE_DEFAULTS[zone]);
}

function resizeDockSplit(state, zone, boundaryIndex, nextFirstRatio) {
  if (!isDockZoneId(zone)) return state;
  const groups = state.zones[zone]?.groups || [];
  if (boundaryIndex < 0 || boundaryIndex >= groups.length - 1) return state;
  if (typeof nextFirstRatio !== "number" || !Number.isFinite(nextFirstRatio)) return state;

  const next = cloneLayoutMutable(state);
  const first = next.zones[zone].groups[boundaryIndex];
  const second = next.zones[zone].groups[boundaryIndex + 1];
  const pairTotal = (first.ratio || 0.5) + (second.ratio || 0.5);
  const minR = Math.min(DOCK_MIN_GROUP_RATIO, pairTotal / 2);
  const clampedFirst = Math.max(minR, Math.min(pairTotal - minR, nextFirstRatio));
  first.ratio = clampedFirst;
  second.ratio = pairTotal - clampedFirst;
  return normalizeDockLayout(next);
}

function resetDockSplit(state, zone, boundaryIndex) {
  if (!isDockZoneId(zone)) return state;
  const groups = state.zones[zone]?.groups || [];
  if (boundaryIndex < 0 || boundaryIndex >= groups.length - 1) return state;
  const pairTotal = (groups[boundaryIndex].ratio || 0.5) + (groups[boundaryIndex + 1].ratio || 0.5);
  return resizeDockSplit(state, zone, boundaryIndex, pairTotal / 2);
}

function setDockRailCompact(state, compact) {
  const nextVal = Boolean(compact);
  if (state.railCompact === nextVal) return state;
  const next = cloneLayoutMutable(state);
  next.railCompact = nextVal;
  return normalizeDockLayout(next);
}

/**
 * Pure responsive layout solver: derives effective displayed dimensions and
 * zone visibility from the user's preferred layout and actual container size
 * without ever mutating or destroying preferred desktop dimensions.
 */
function computeEffectiveZoneLayout(state, metrics) {
  const vw =
    typeof metrics?.viewportWidth === "number" && Number.isFinite(metrics.viewportWidth) && metrics.viewportWidth > 0
      ? metrics.viewportWidth
      : 1440;
  const mainH =
    typeof metrics?.mainHeight === "number" && Number.isFinite(metrics.mainHeight) && metrics.mainHeight > 0
      ? metrics.mainHeight
      : 720;
  const railW =
    typeof metrics?.railWidth === "number" && Number.isFinite(metrics.railWidth) && metrics.railWidth >= 0
      ? metrics.railWidth
      : vw <= 1239
        ? 76
        : state.railCompact
          ? 60
          : 156;
  const lastSide = metrics?.lastActiveSideZone === "right" ? "right" : "left";

  const hasLeft = state.zones.left.groups.length > 0;
  const hasRight = state.zones.right.groups.length > 0;
  const hasBottom = state.zones.bottom.groups.length > 0;

  if (vw <= 800) {
    const maxBottomH = Math.max(140, Math.min(DOCK_ZONE_LIMITS.bottom.max, Math.round(mainH * 0.42)));
    return {
      mode: "mobile",
      showLeft: hasLeft,
      showRight: hasRight,
      showBottom: hasBottom,
      leftWidth: vw,
      rightWidth: vw,
      bottomHeight: hasBottom ? Math.min(state.zones.bottom.size, maxBottomH) : 0,
      minGraphWidth: 0,
    };
  }

  const availW = Math.max(0, vw - railW);
  const leftMin = DOCK_ZONE_LIMITS.left.min;
  const rightMin = DOCK_ZONE_LIMITS.right.min;
  const minGraphW = DOCK_MIN_GRAPH_WIDTH;

  let mode = "desktop";
  let showLeft = hasLeft;
  let showRight = hasRight;
  let leftWidth = 0;
  let rightWidth = 0;

  if (hasLeft && hasRight) {
    const bothMinNeeded = leftMin + rightMin + DOCK_SPLITTER_THICKNESS * 2 + minGraphW;
    if (availW < bothMinNeeded) {
      mode = "compact-desktop";
      showLeft = lastSide === "left";
      showRight = lastSide === "right";
    }
  }

  if (showLeft && showRight) {
    const budget = Math.max(leftMin + rightMin, availW - minGraphW - DOCK_SPLITTER_THICKNESS * 2);
    const prefL = clampDockZoneSize("left", state.zones.left.size);
    const prefR = clampDockZoneSize("right", state.zones.right.size);
    if (prefL + prefR <= budget) {
      leftWidth = prefL;
      rightWidth = prefR;
    } else {
      // Scale proportionally above minimums so both zones remain usable and graph stays >= minGraphW.
      const excessBudget = Math.max(0, budget - leftMin - rightMin);
      const prefExcessL = Math.max(0, prefL - leftMin);
      const prefExcessR = Math.max(0, prefR - rightMin);
      const totalPrefExcess = prefExcessL + prefExcessR;
      if (totalPrefExcess > 0) {
        leftWidth = Math.round(leftMin + (excessBudget * prefExcessL) / totalPrefExcess);
        rightWidth = Math.max(rightMin, budget - leftWidth);
      } else {
        leftWidth = leftMin;
        rightWidth = rightMin;
      }
    }
  } else if (showLeft) {
    const maxAllowed = Math.max(leftMin, Math.min(DOCK_ZONE_LIMITS.left.max, availW - minGraphW - DOCK_SPLITTER_THICKNESS));
    leftWidth = Math.max(leftMin, Math.min(clampDockZoneSize("left", state.zones.left.size), maxAllowed));
  } else if (showRight) {
    const maxAllowed = Math.max(rightMin, Math.min(DOCK_ZONE_LIMITS.right.max, availW - minGraphW - DOCK_SPLITTER_THICKNESS));
    rightWidth = Math.max(rightMin, Math.min(clampDockZoneSize("right", state.zones.right.size), maxAllowed));
  }

  let bottomHeight = 0;
  if (hasBottom) {
    const minGraphH = mainH >= 520 ? DOCK_MIN_GRAPH_HEIGHT : 140;
    const maxAllowedH = Math.max(
      DOCK_ZONE_LIMITS.bottom.min,
      Math.min(DOCK_ZONE_LIMITS.bottom.max, mainH - minGraphH - DOCK_SPLITTER_THICKNESS)
    );
    bottomHeight = Math.max(
      DOCK_ZONE_LIMITS.bottom.min,
      Math.min(clampDockZoneSize("bottom", state.zones.bottom.size), maxAllowedH)
    );
  }

  return {
    mode,
    showLeft,
    showRight,
    showBottom: hasBottom,
    leftWidth,
    rightWidth,
    bottomHeight,
    minGraphWidth: minGraphW,
  };
}

function encodeDockLayout(state) {
  const norm = normalizeDockLayout(state);
  const payload = {
    format: DOCK_LAYOUT_FORMAT,
    version: DOCK_LAYOUT_VERSION,
    railCompact: norm.railCompact,
    zones: {
      left: {
        size: norm.zones.left.size,
        groups: norm.zones.left.groups.map((g) => ({
          tabs: g.tabs,
          activeTab: g.activeTab,
          ratio: g.ratio,
        })),
      },
      right: {
        size: norm.zones.right.size,
        groups: norm.zones.right.groups.map((g) => ({
          tabs: g.tabs,
          activeTab: g.activeTab,
          ratio: g.ratio,
        })),
      },
      bottom: {
        size: norm.zones.bottom.size,
        groups: norm.zones.bottom.groups.map((g) => ({
          tabs: g.tabs,
          activeTab: g.activeTab,
          ratio: g.ratio,
        })),
      },
    },
    panelPrefs: norm.panelPrefs,
  };
  return JSON.stringify(payload);
}

/**
 * Validates and decodes persisted layout JSON.
 * Any malformed, unknown-version, oversized, or contradictory input falls back
 * cleanly to the default layout without throwing.
 */
function decodeDockLayout(raw) {
  const fallback = createDefaultDockLayout();
  if (typeof raw !== "string" || raw.length === 0 || raw.length > DOCK_LAYOUT_MAX_BYTES) {
    return { ok: false, reason: "Missing or oversized layout record.", layout: fallback };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "Invalid layout JSON.", layout: fallback };
  }
  if (!isDockPlainObject(parsed)) {
    return { ok: false, reason: "Layout record must be a plain object.", layout: fallback };
  }
  if (parsed.format !== DOCK_LAYOUT_FORMAT || parsed.version !== DOCK_LAYOUT_VERSION) {
    return { ok: false, reason: "Unsupported layout format or version.", layout: fallback };
  }
  if (!isDockPlainObject(parsed.zones)) {
    return { ok: false, reason: "Missing zones map.", layout: fallback };
  }
  const allowedTop = new Set(["format", "version", "railCompact", "zones", "panelPrefs"]);
  for (const key of Object.keys(parsed)) {
    if (!allowedTop.has(key)) {
      return { ok: false, reason: `Unexpected layout field "${key}".`, layout: fallback };
    }
  }
  for (const key of Object.keys(parsed.zones)) {
    if (!DOCK_ZONE_SET.has(key)) {
      return { ok: false, reason: `Unexpected zone "${key}".`, layout: fallback };
    }
  }
  for (const z of DOCK_ZONES) {
    if (parsed.zones[z] !== undefined && !isDockPlainObject(parsed.zones[z])) {
      return { ok: false, reason: `Invalid zone "${z}".`, layout: fallback };
    }
  }
  if (parsed.panelPrefs !== undefined) {
    if (!isDockPlainObject(parsed.panelPrefs)) {
      return { ok: false, reason: "Invalid panel preferences map.", layout: fallback };
    }
    for (const key of Object.keys(parsed.panelPrefs)) {
      if (!DOCK_PANEL_SET.has(key)) {
        return { ok: false, reason: `Unexpected panel preference "${key}".`, layout: fallback };
      }
    }
  }
  return {
    ok: true,
    reason: null,
    layout: normalizeDockLayout(parsed),
  };
}

function loadDockLayout(storage) {
  const fallback = createDefaultDockLayout();
  if (!storage || typeof storage.getItem !== "function") {
    return { ok: false, restored: false, layout: fallback };
  }
  let raw;
  try {
    raw = storage.getItem(DOCK_LAYOUT_STORAGE_KEY);
  } catch {
    return { ok: false, restored: false, layout: fallback };
  }
  if (raw === null || raw === undefined) {
    return { ok: true, restored: false, layout: fallback };
  }
  const decoded = decodeDockLayout(raw);
  return {
    ok: decoded.ok,
    restored: decoded.ok,
    reason: decoded.reason,
    layout: decoded.layout,
  };
}

function saveDockLayout(storage, state) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    const encoded = encodeDockLayout(state);
    if (encoded.length > DOCK_LAYOUT_MAX_BYTES) return false;
    storage.setItem(DOCK_LAYOUT_STORAGE_KEY, encoded);
    return true;
  } catch {
    return false;
  }
}

function clearDockLayout(storage) {
  if (!storage || typeof storage.removeItem !== "function") return false;
  try {
    storage.removeItem(DOCK_LAYOUT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

  // --- dock-interactions.js ---

/**
 * Pointer and keyboard interaction controllers for dockable panel drag-and-drop
 * and resizable zone/group splitters.
 *
 * Uses frame-scheduled updates, pointer capture, strict cancellation on Escape /
 * blur / pointercancel / resize, and never triggers graph gestures or synchronous
 * storage writes during pointer movement.
 */


const DOCK_DRAG_THRESHOLD_PX = 6;
const DOCK_EDGE_STRIP_W = 76;
const DOCK_EDGE_STRIP_H = 64;

function pointInRect(x, y, rect) {
  return (
    rect &&
    rect.width > 0 &&
    rect.height > 0 &&
    x >= rect.left &&
    x <= rect.right &&
    y >= rect.top &&
    y <= rect.bottom
  );
}

/**
 * Computes the eligible docking target under `(clientX, clientY)` given live
 * DOM containers and current layout state. Returns `null` when over an invalid
 * drop region (such as the central graph body or outside the workspace).
 */
function resolveDockDropTarget({
  clientX,
  clientY,
  panelId,
  state,
  workspaceRect,
  canvasRect,
  zoneEls,
}) {
  if (!workspaceRect || workspaceRect.width <= 0 || workspaceRect.height <= 0) {
    return null;
  }

  const src = findDockPanelLocation(state, panelId);

  // 1. Check existing visible dock groups first (tab bar insertion or body split/tab).
  for (const zone of ["left", "right", "bottom"]) {
    const zoneEl = zoneEls[zone];
    if (!zoneEl || zoneEl.hidden) continue;
    const groups = zoneEl.querySelectorAll(".dock-group");
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const groupEl = groups[groupIndex];
      const gRect = groupEl.getBoundingClientRect();
      if (!pointInRect(clientX, clientY, gRect)) continue;

      const groupState = state.zones[zone]?.groups[groupIndex];
      if (!groupState) continue;

      const isSameGroup = Boolean(src && src.zone === zone && src.groupIndex === groupIndex);
      const isSoloSelf = isSameGroup && groupState.tabs.length === 1;

      const headEl = groupEl.querySelector(".dock-group-head");
      const headRect = headEl?.getBoundingClientRect();

      // 1a. Tab bar: insert or reorder tabs cleanly.
      if (pointInRect(clientX, clientY, headRect)) {
        const tabItems = Array.from(groupEl.querySelectorAll(".dock-tab-item"));
        let insertIndex = tabItems.length;
        let lineX = headRect.left + 8;
        if (tabItems.length > 0) {
          lineX = tabItems[tabItems.length - 1].getBoundingClientRect().right;
          for (let i = 0; i < tabItems.length; i++) {
            const tr = tabItems[i].getBoundingClientRect();
            const midX = tr.left + tr.width / 2;
            if (clientX < midX) {
              insertIndex = i;
              lineX = tr.left;
              break;
            }
          }
        }
        // Dropping a solo tab onto its own tab bar is a clean no-op.
        if (isSoloSelf) return null;
        return {
          kind: "tab",
          zone,
          groupIndex,
          insertIndex,
          label: isSameGroup ? "Reorder tab" : `Add tab in ${zone}`,
          previewRect: {
            left: headRect.left,
            top: headRect.top,
            width: headRect.width,
            height: headRect.height,
          },
          insertLineRect: {
            left: Math.max(headRect.left + 2, Math.min(lineX - 1, headRect.right - 4)),
            top: headRect.top + 4,
            width: 3,
            height: Math.max(16, headRect.height - 8),
          },
        };
      }

      // 1b. Group body: edge bands split; center groups as a tab.
      const bodyEl = groupEl.querySelector(".dock-group-body");
      const bRect = bodyEl?.getBoundingClientRect() || gRect;
      const canSplitZone =
        !isSoloSelf &&
        (state.zones[zone].groups.length < DOCK_MAX_GROUPS_PER_ZONE ||
          (src && src.zone === zone && state.zones[src.zone].groups[src.groupIndex].tabs.length === 1));

      if (zone === "bottom") {
        const relX = (clientX - bRect.left) / Math.max(1, bRect.width);
        if (canSplitZone && relX < 0.28) {
          return {
            kind: "split",
            zone: "bottom",
            groupIndex,
            position: "before",
            label: "Split left",
            previewRect: {
              left: gRect.left,
              top: gRect.top,
              width: Math.round(gRect.width * 0.5),
              height: gRect.height,
            },
          };
        }
        if (canSplitZone && relX > 0.72) {
          return {
            kind: "split",
            zone: "bottom",
            groupIndex,
            position: "after",
            label: "Split right",
            previewRect: {
              left: Math.round(gRect.left + gRect.width * 0.5),
              top: gRect.top,
              width: Math.round(gRect.width * 0.5),
              height: gRect.height,
            },
          };
        }
      } else {
        const relY = (clientY - bRect.top) / Math.max(1, bRect.height);
        if (canSplitZone && relY < 0.28) {
          return {
            kind: "split",
            zone,
            groupIndex,
            position: "before",
            label: "Split above",
            previewRect: {
              left: gRect.left,
              top: gRect.top,
              width: gRect.width,
              height: Math.round(gRect.height * 0.5),
            },
          };
        }
        if (canSplitZone && relY > 0.72) {
          return {
            kind: "split",
            zone,
            groupIndex,
            position: "after",
            label: "Split below",
            previewRect: {
              left: gRect.left,
              top: Math.round(gRect.top + gRect.height * 0.5),
              width: gRect.width,
              height: Math.round(gRect.height * 0.5),
            },
          };
        }
      }

      if (isSameGroup) return null;
      return {
        kind: "tab",
        zone,
        groupIndex,
        insertIndex: groupState.tabs.length,
        label: `Group as tab (${zone})`,
        previewRect: {
          left: gRect.left,
          top: gRect.top,
          width: gRect.width,
          height: gRect.height,
        },
      };
    }
  }

  // 2. Check edge docking strips along the central canvas for empty zones.
  const refRect = canvasRect && canvasRect.width > 0 ? canvasRect : workspaceRect;
  if (pointInRect(clientX, clientY, refRect)) {
    const distLeft = clientX - refRect.left;
    const distRight = refRect.right - clientX;
    const distBottom = refRect.bottom - clientY;

    const leftEmpty = state.zones.left.groups.length === 0;
    const rightEmpty = state.zones.right.groups.length === 0;
    const bottomEmpty = state.zones.bottom.groups.length === 0;

    const candidates = [];
    if (leftEmpty && distLeft <= DOCK_EDGE_STRIP_W) {
      const previewW = Math.min(Math.round(refRect.width * 0.34), Math.max(200, state.zones.left.size));
      candidates.push({
        dist: distLeft,
        target: {
          kind: "zone",
          zone: "left",
          label: "Dock left",
          previewRect: {
            left: refRect.left,
            top: refRect.top,
            width: previewW,
            height: refRect.height,
          },
        },
      });
    }
    if (rightEmpty && distRight <= DOCK_EDGE_STRIP_W) {
      const previewW = Math.min(Math.round(refRect.width * 0.34), Math.max(200, state.zones.right.size));
      candidates.push({
        dist: distRight,
        target: {
          kind: "zone",
          zone: "right",
          label: "Dock right",
          previewRect: {
            left: refRect.right - previewW,
            top: refRect.top,
            width: previewW,
            height: refRect.height,
          },
        },
      });
    }
    if (bottomEmpty && distBottom <= DOCK_EDGE_STRIP_H) {
      const previewH = Math.min(Math.round(refRect.height * 0.38), Math.max(140, state.zones.bottom.size));
      candidates.push({
        dist: distBottom,
        target: {
          kind: "zone",
          zone: "bottom",
          label: "Dock bottom",
          previewRect: {
            left: workspaceRect.left,
            top: refRect.bottom - previewH,
            width: workspaceRect.width,
            height: previewH,
          },
        },
      });
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      return candidates[0].target;
    }
  }

  return null;
}

/**
 * Manages drag-and-drop docking for panel tabs and headers.
 */
function createDockDragController({
  doc,
  win,
  workspaceEl,
  canvasEl,
  zoneEls,
  getState,
  getMode,
  onDrop,
  signal,
}) {
  const ghost = createEl(doc, "div", "dock-drag-ghost");
  ghost.hidden = true;
  ghost.setAttribute("aria-hidden", "true");
  const ghostTitle = createEl(doc, "span", "dock-drag-ghost-title");
  const ghostHint = createEl(doc, "span", "dock-drag-ghost-hint small muted");
  ghost.append(ghostTitle, ghostHint);

  const preview = createEl(doc, "div", "dock-drop-preview");
  preview.hidden = true;
  preview.setAttribute("aria-hidden", "true");
  const previewLabel = createEl(doc, "span", "dock-drop-preview-label");
  preview.appendChild(previewLabel);

  const insertLine = createEl(doc, "div", "dock-tab-insert-line");
  insertLine.hidden = true;
  insertLine.setAttribute("aria-hidden", "true");

  // Subtle edge target hints shown while dragging when a zone is empty.
  const edgeOverlay = createEl(doc, "div", "dock-edge-hints");
  edgeOverlay.hidden = true;
  edgeOverlay.setAttribute("aria-hidden", "true");
  const edgeHintEls = {
    left: createEl(doc, "div", "dock-edge-hint dock-edge-hint-left", "Left"),
    right: createEl(doc, "div", "dock-edge-hint dock-edge-hint-right", "Right"),
    bottom: createEl(doc, "div", "dock-edge-hint dock-edge-hint-bottom", "Bottom"),
  };
  edgeOverlay.append(edgeHintEls.left, edgeHintEls.right, edgeHintEls.bottom);

  doc.body.append(edgeOverlay, preview, insertLine, ghost);

  let session = null;
  let rafId = null;
  let suppressClickUntil = 0;
  let suppressClickEl = null;

  const cancelFrame = () => {
    if (rafId !== null && typeof win?.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
  };

  const hideOverlays = () => {
    ghost.hidden = true;
    preview.hidden = true;
    insertLine.hidden = true;
    edgeOverlay.hidden = true;
    doc.body.classList.remove("dock-dragging");
  };

  const positionEdgeHints = () => {
    const state = getState();
    const refRect = canvasEl?.getBoundingClientRect();
    const wsRect = workspaceEl?.getBoundingClientRect();
    if (!refRect || !wsRect || refRect.width <= 0 || refRect.height <= 0) {
      edgeOverlay.hidden = true;
      return;
    }
    const leftEmpty = state.zones.left.groups.length === 0;
    const rightEmpty = state.zones.right.groups.length === 0;
    const bottomEmpty = state.zones.bottom.groups.length === 0;
    if (!leftEmpty && !rightEmpty && !bottomEmpty) {
      edgeOverlay.hidden = true;
      return;
    }
    edgeOverlay.hidden = false;

    edgeHintEls.left.hidden = !leftEmpty;
    if (leftEmpty) {
      edgeHintEls.left.style.left = `${Math.round(refRect.left + 6)}px`;
      edgeHintEls.left.style.top = `${Math.round(refRect.top + 8)}px`;
      edgeHintEls.left.style.height = `${Math.max(40, Math.round(refRect.height - 16))}px`;
    }

    edgeHintEls.right.hidden = !rightEmpty;
    if (rightEmpty) {
      edgeHintEls.right.style.left = `${Math.round(refRect.right - 46)}px`;
      edgeHintEls.right.style.top = `${Math.round(refRect.top + 8)}px`;
      edgeHintEls.right.style.height = `${Math.max(40, Math.round(refRect.height - 16))}px`;
    }

    edgeHintEls.bottom.hidden = !bottomEmpty;
    if (bottomEmpty) {
      edgeHintEls.bottom.style.left = `${Math.round(refRect.left + 48)}px`;
      edgeHintEls.bottom.style.top = `${Math.round(refRect.bottom - 42)}px`;
      edgeHintEls.bottom.style.width = `${Math.max(80, Math.round(refRect.width - 96))}px`;
    }
  };

  const renderFrame = () => {
    rafId = null;
    if (!session || !session.active) return;

    const { clientX, clientY, panelId } = session;
    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 1440;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 900;
    const ghostW = ghost.offsetWidth || 168;
    const ghostH = ghost.offsetHeight || 46;
    const x = Math.round(Math.max(8, Math.min(clientX + 14, vw - ghostW - 8)));
    const y = Math.round(Math.max(8, Math.min(clientY + 14, vh - ghostH - 8)));
    ghost.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    const target = resolveDockDropTarget({
      clientX,
      clientY,
      panelId,
      state: getState(),
      workspaceRect: workspaceEl?.getBoundingClientRect(),
      canvasRect: canvasEl?.getBoundingClientRect(),
      zoneEls,
    });
    session.target = target;

    if (target) {
      ghostHint.textContent = target.label;
      preview.hidden = false;
      preview.dataset.dropKind = target.kind;
      preview.style.left = `${Math.round(target.previewRect.left)}px`;
      preview.style.top = `${Math.round(target.previewRect.top)}px`;
      preview.style.width = `${Math.max(4, Math.round(target.previewRect.width))}px`;
      preview.style.height = `${Math.max(4, Math.round(target.previewRect.height))}px`;
      previewLabel.textContent = target.label;

      if (target.insertLineRect) {
        insertLine.hidden = false;
        insertLine.style.left = `${Math.round(target.insertLineRect.left)}px`;
        insertLine.style.top = `${Math.round(target.insertLineRect.top)}px`;
        insertLine.style.width = `${Math.round(target.insertLineRect.width)}px`;
        insertLine.style.height = `${Math.round(target.insertLineRect.height)}px`;
      } else {
        insertLine.hidden = true;
      }

      for (const z of ["left", "right", "bottom"]) {
        edgeHintEls[z].classList.toggle("is-hot", target.kind === "zone" && target.zone === z);
      }
    } else {
      ghostHint.textContent = "Drop on a dock zone or tab bar";
      preview.hidden = true;
      insertLine.hidden = true;
      for (const z of ["left", "right", "bottom"]) {
        edgeHintEls[z].classList.remove("is-hot");
      }
    }
  };

  const scheduleRender = () => {
    if (rafId !== null) return;
    if (typeof win?.requestAnimationFrame === "function") {
      rafId = win.requestAnimationFrame(renderFrame);
    } else {
      renderFrame();
    }
  };

  const cleanup = () => {
    cancelFrame();
    if (session?.captureEl && typeof session.captureEl.releasePointerCapture === "function") {
      try {
        session.captureEl.releasePointerCapture(session.pointerId);
      } catch {
        // Ignore if capture was already released.
      }
    }
    session = null;
    hideOverlays();
  };

  const cancel = () => {
    if (!session) return;
    if (session.active) {
      suppressClickEl = session.captureEl;
      suppressClickUntil = Date.now() + 250;
    }
    cleanup();
  };

  const onPointerDown = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (getMode() === "mobile") return;
    if (session) cancel();

    const targetEl = ev.target;
    if (!targetEl || typeof targetEl.closest !== "function") return;
    if (
      targetEl.closest(
        ".dock-tab-close, .dock-menu-btn, .context-help, #closePanel, #closeInspector, .dock-group-close, input, select, textarea"
      )
    ) {
      return;
    }

    const tabBtn = targetEl.closest(".dock-tab-btn[data-panel-id]");
    const head = !tabBtn ? targetEl.closest(".dock-group-head[data-active-panel]") : null;
    const handle = tabBtn || head;
    if (!handle) return;

    const panelId = tabBtn ? tabBtn.dataset.panelId : head.dataset.activePanel;
    if (!panelId || !DOCK_PANELS[panelId]) return;

    session = {
      panelId,
      pointerId: ev.pointerId ?? 0,
      startX: ev.clientX,
      startY: ev.clientY,
      clientX: ev.clientX,
      clientY: ev.clientY,
      active: false,
      target: null,
      captureEl: handle,
    };
  };

  const onPointerMove = (ev) => {
    if (!session) return;
    if (ev.pointerId !== undefined && ev.pointerId !== session.pointerId) return;

    session.clientX = ev.clientX;
    session.clientY = ev.clientY;

    if (!session.active) {
      const dist = Math.hypot(ev.clientX - session.startX, ev.clientY - session.startY);
      if (dist < DOCK_DRAG_THRESHOLD_PX) return;

      session.active = true;
      doc.body.classList.add("dock-dragging");
      ghostTitle.textContent = DOCK_PANELS[session.panelId].title;
      ghostHint.textContent = "Drop on a dock zone or tab bar";
      ghost.hidden = false;
      positionEdgeHints();
      if (typeof session.captureEl?.setPointerCapture === "function") {
        try {
          session.captureEl.setPointerCapture(session.pointerId);
        } catch {
          // Ignore pointer capture errors in synthetic event tests.
        }
      }
      // Run immediately so synchronous test drags observe the drop preview without waiting a frame.
      renderFrame();
      return;
    }

    if (typeof ev.preventDefault === "function") ev.preventDefault();
    scheduleRender();
  };

  const onPointerUp = (ev) => {
    if (!session) return;
    if (ev.pointerId !== undefined && ev.pointerId !== session.pointerId) return;

    if (!session.active) {
      cleanup();
      return;
    }

    // Re-evaluate final drop target at release coordinates for accuracy.
    session.clientX = ev.clientX;
    session.clientY = ev.clientY;
    const finalTarget = resolveDockDropTarget({
      clientX: ev.clientX,
      clientY: ev.clientY,
      panelId: session.panelId,
      state: getState(),
      workspaceRect: workspaceEl?.getBoundingClientRect(),
      canvasRect: canvasEl?.getBoundingClientRect(),
      zoneEls,
    });
    const panelId = session.panelId;
    suppressClickEl = session.captureEl;
    suppressClickUntil = Date.now() + 250;
    cleanup();

    if (finalTarget) {
      onDrop(panelId, finalTarget);
    }
  };

  const onKeyDown = (ev) => {
    if (ev.key === "Escape" && session?.active) {
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    }
  };

  const onClickCapture = (ev) => {
    if (
      suppressClickEl &&
      Date.now() < suppressClickUntil &&
      (ev.target === suppressClickEl || suppressClickEl.contains?.(ev.target))
    ) {
      suppressClickEl = null;
      ev.preventDefault();
      ev.stopPropagation();
    }
  };

  doc.addEventListener("pointerdown", onPointerDown, { signal });
  doc.addEventListener("pointermove", onPointerMove, { signal });
  doc.addEventListener("pointerup", onPointerUp, { signal });
  doc.addEventListener("pointercancel", cancel, { signal });
  doc.addEventListener("lostpointercapture", cancel, { signal });
  doc.addEventListener("keydown", onKeyDown, { capture: true, signal });
  doc.addEventListener("click", onClickCapture, { capture: true, signal });
  win?.addEventListener("blur", cancel, { signal });
  win?.addEventListener("resize", cancel, { signal });

  return {
    get active() {
      return Boolean(session?.active);
    },
    cancel,
    dispose() {
      cancel();
      edgeOverlay.remove();
      preview.remove();
      insertLine.remove();
      ghost.remove();
    },
  };
}

/**
 * Attaches pointer, double-click, and keyboard resizing to a `role="separator"` element.
 */
function bindDockSplitter(splitterEl, config) {
  const {
    doc,
    win,
    kind,
    zone,
    boundaryIndex = 0,
    orientation,
    getStartValue,
    getBounds,
    onPreview,
    onCommit,
    onReset,
    signal,
  } = config;

  let activeResize = null;
  let rafId = null;

  const cancelFrame = () => {
    if (rafId !== null && typeof win?.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
  };

  const stop = (revert) => {
    if (!activeResize) return;
    cancelFrame();
    const { startValue, lastValue, pointerId } = activeResize;
    activeResize = null;
    doc.body.classList.remove("dock-resizing");
    splitterEl.classList.remove("is-active");
    if (typeof splitterEl.releasePointerCapture === "function") {
      try {
        splitterEl.releasePointerCapture(pointerId);
      } catch {
        // Ignore already released capture.
      }
    }
    if (revert) {
      onPreview(startValue);
    } else {
      onCommit(lastValue);
    }
  };

  const computeNext = (ev) => {
    if (!activeResize) return 0;
    const { startX, startY, startValue, bounds } = activeResize;
    if (kind === "zone") {
      let delta = 0;
      if (zone === "left") delta = ev.clientX - startX;
      else if (zone === "right") delta = startX - ev.clientX;
      else if (zone === "bottom") delta = startY - ev.clientY;
      const limits = DOCK_ZONE_LIMITS[zone];
      const max = bounds?.max ?? limits.max;
      const min = bounds?.min ?? limits.min;
      return Math.round(Math.max(min, Math.min(max, startValue + delta)));
    }
    // Internal split ratio adjustment
    const span = Math.max(1, bounds?.spanPx ?? 300);
    const deltaPx = orientation === "vertical" ? ev.clientX - startX : ev.clientY - startY;
    const deltaRatio = deltaPx / span;
    const pairTotal = bounds?.pairTotal ?? 1;
    const minR = Math.min(DOCK_MIN_GROUP_RATIO, pairTotal / 2);
    return Math.max(minR, Math.min(pairTotal - minR, startValue + deltaRatio));
  };

  const onPointerDown = (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();

    const startValue = getStartValue();
    const bounds = getBounds();
    const pid = ev.pointerId ?? 0;

    activeResize = {
      pointerId: pid,
      startX: ev.clientX,
      startY: ev.clientY,
      startValue,
      lastValue: startValue,
      bounds,
    };

    doc.body.classList.add("dock-resizing");
    splitterEl.classList.add("is-active");
    if (typeof splitterEl.setPointerCapture === "function") {
      try {
        splitterEl.setPointerCapture(pid);
      } catch {
        // Ignore in headless/synthetic harnesses.
      }
    }
  };

  const onPointerMove = (ev) => {
    if (!activeResize) return;
    if (ev.pointerId !== undefined && ev.pointerId !== activeResize.pointerId) return;
    ev.preventDefault();
    activeResize.lastValue = computeNext(ev);

    if (rafId === null) {
      if (typeof win?.requestAnimationFrame === "function") {
        rafId = win.requestAnimationFrame(() => {
          rafId = null;
          if (activeResize) onPreview(activeResize.lastValue);
        });
      } else {
        onPreview(activeResize.lastValue);
      }
    }
  };

  const onPointerUp = (ev) => {
    if (!activeResize) return;
    if (ev.pointerId !== undefined && ev.pointerId !== activeResize.pointerId) return;
    activeResize.lastValue = computeNext(ev);
    stop(false);
  };

  const onCancel = () => stop(true);

  const onKeyDown = (ev) => {
    if (ev.key === "Escape" && activeResize) {
      ev.preventDefault();
      ev.stopPropagation();
      stop(true);
      return;
    }
    if (ev.target !== splitterEl) return;

    const cur = getStartValue();
    const bounds = getBounds();

    if (ev.key === "Enter" || ev.key === "0") {
      ev.preventDefault();
      onReset();
      return;
    }

    if (kind === "zone") {
      const step = ev.shiftKey ? 48 : 16;
      const limits = DOCK_ZONE_LIMITS[zone];
      const min = bounds?.min ?? limits.min;
      const max = bounds?.max ?? limits.max;
      let next = null;

      if (zone === "left") {
        if (ev.key === "ArrowRight") next = cur + step;
        else if (ev.key === "ArrowLeft") next = cur - step;
      } else if (zone === "right") {
        if (ev.key === "ArrowLeft") next = cur + step;
        else if (ev.key === "ArrowRight") next = cur - step;
      } else if (zone === "bottom") {
        if (ev.key === "ArrowUp") next = cur + step;
        else if (ev.key === "ArrowDown") next = cur - step;
      }

      if (ev.key === "Home") next = min;
      else if (ev.key === "End") next = max;

      if (next !== null) {
        ev.preventDefault();
        onCommit(clampDockZoneSize(zone, Math.max(min, Math.min(max, next))));
      }
      return;
    }

    // Internal split keyboard resizing
    const step = ev.shiftKey ? 0.12 : 0.05;
    const pairTotal = bounds?.pairTotal ?? 1;
    const minR = Math.min(DOCK_MIN_GROUP_RATIO, pairTotal / 2);
    let next = null;
    if (orientation === "vertical") {
      if (ev.key === "ArrowRight") next = cur + step;
      else if (ev.key === "ArrowLeft") next = cur - step;
    } else {
      if (ev.key === "ArrowDown") next = cur + step;
      else if (ev.key === "ArrowUp") next = cur - step;
    }
    if (ev.key === "Home") next = minR;
    else if (ev.key === "End") next = pairTotal - minR;

    if (next !== null) {
      ev.preventDefault();
      onCommit(Math.max(minR, Math.min(pairTotal - minR, next)));
    }
  };

  splitterEl.addEventListener("pointerdown", onPointerDown, { signal });
  splitterEl.addEventListener("dblclick", (ev) => {
    ev.preventDefault();
    onReset();
  }, { signal });
  splitterEl.addEventListener("keydown", onKeyDown, { signal });
  doc.addEventListener("pointermove", onPointerMove, { signal });
  doc.addEventListener("pointerup", onPointerUp, { signal });
  doc.addEventListener("pointercancel", onCancel, { signal });
  doc.addEventListener("lostpointercapture", onCancel, { signal });
  doc.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && activeResize) {
      ev.preventDefault();
      ev.stopPropagation();
      stop(true);
    }
  }, { capture: true, signal });
  win?.addEventListener("blur", onCancel, { signal });
}

  // --- workspace-layout.js ---

/**
 * Dockable and resizable workspace layout host for the UAO Public Web Edition.
 *
 * Manages Left, Right, and Bottom docking zones around the fixed central Graph
 * workspace, tabbed and split panel groups, drag-and-drop docking, resizable
 * splitters, accessible non-drag panel menus, local layout preference persistence,
 * and responsive desktop/compact/mobile projections without destroying panel DOM.
 */



const DOCK_NAV_PATHS = {
  graphTab: "M4 5h5v5H4zM15 14h5v5h-5zM9 8h9v6M6 10v7h9",
  tasks: "M9 6h11M9 12h11M9 18h11M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2",
  agents: "M4 6h16v13H4zM12 3v3M9 11v2m6-2v2M9 16h6M2 11v3m20-3v3",
  context: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h6",
  matrixTab: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5",
  efficiency: "M3 20h18M6 16v-5m6 5V4m6 12V8",
  inspector: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2",
  rail: "M3 4h18v16H3zM9 4v16",
  activity: "M4 12h3l2.5-6 3.5 12 2.5-6H20",
  summary: "M4 5h16M4 10h10M4 15h13M4 20h7",
  menu: "M5 12h.01M12 12h.01M19 12h.01",
  reset: "M4 12a8 8 0 1 0 2.3-5.6L4 8.5M4 4v4.5h4.5",
};

const WORKBENCH_HELP_TEXT = {
  tasks:
    "Output is simulated locally without a model. Running tasks execute now. Queued tasks wait for Run. Duplicate queues a copy with the same context version.",
  agents:
    "Can send allows outgoing messages. Can receive allows incoming messages. Apply commits the change. Orchestrator links stay open both ways.",
  context:
    "Use in task selects the latest version for a new task. Editing creates a version and leaves earlier attachments unchanged.",
  efficiency:
    "Check matching tasks before running a copy. Recommendations never execute, cancel or merge tasks.",
};

function dockIcon(doc, key, size = 18) {
  const svg = createSvgEl(doc, "svg", {
    viewBox: "0 0 24 24",
    width: String(size),
    height: String(size),
    "aria-hidden": "true",
  });
  svg.appendChild(createSvgEl(doc, "path", { d: DOCK_NAV_PATHS[key] || DOCK_NAV_PATHS.tasks }));
  return svg;
}

function createDockSplitterEl(doc, { id, orientation, label, min, max, now }) {
  const el = createEl(doc, "div", `dock-splitter dock-splitter-${orientation}`);
  if (id) el.id = id;
  el.setAttribute("role", "separator");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-orientation", orientation);
  el.setAttribute("aria-label", label);
  el.setAttribute("aria-valuemin", String(Math.round(min)));
  el.setAttribute("aria-valuemax", String(Math.round(max)));
  el.setAttribute("aria-valuenow", String(Math.round(now)));
  el.title = `${label} (drag, arrow keys, or double-click to reset)`;
  return el;
}

// Reuse the shared dashboard controls without changing the local runtime's layout.
function mountWorkspaceLayout(doc, refs, tabs, guideToggle, dismiss, options = {}) {
  const win = options.win ?? doc.defaultView;
  const storage = options.storage !== undefined ? options.storage : win?.localStorage ?? null;
  const { mainEl: main, workspaceEl: workspace, graphTab, matrixTab } = refs;
  const origInspector = workspace.querySelector(".inspector");
  const origDeck = doc.getElementById("webWorkbenchPanel");
  const canvas = workspace.querySelector(".network-panel");
  const footer = main.querySelector("footer");
  const bottom = main.querySelector(".bottom");
  const feedback = doc.getElementById("wbFeedback");
  const controller = new AbortController();
  const { signal } = controller;

  doc.body.classList.add("web");

  const mkButton = (parent, id, label, action) => {
    const b = createEl(doc, "button", "", label);
    b.type = "button";
    if (id) b.id = id;
    b.addEventListener("click", action, { signal });
    if (parent) parent.append(b);
    return b;
  };

  // Topbar and feedback placement
  doc.querySelector(".topright").append(guideToggle, refs.resetBtn);
  main.insertBefore(feedback, workspace);

  // Extract persistent panel content nodes once so moving/switching never destroys state.
  const helpButton = origDeck.querySelector(".context-help");
  const tasksPaneContent = doc.getElementById("wbPane-tasks");
  const agentsPaneContent = doc.getElementById("wbPane-agents");
  const contextPaneContent = doc.getElementById("wbPane-context");
  const efficiencyPaneContent = doc.getElementById("wbPane-efficiency");
  const matrixContent = refs.matrixViewEl;
  const inspectorBody = refs.inspectorBodyEl;
  const inspectTypeEl = refs.inspectTypeEl;
  const origActivitySection = bottom.querySelector(".events");
  const origSummarySection = bottom.querySelector(".summary");
  const activityFilters = origActivitySection.querySelector(".activity-head-right");
  const eventList = refs.eventListEl;
  const summaryMode = refs.summaryModeEl;
  const summaryBody = refs.summaryBodyEl;

  // Preserve original deck tab buttons in the left rail before removing old chrome.
  const nav = createEl(doc, "nav", "rail");
  nav.setAttribute("aria-label", "Workspace views");
  const collapse = mkButton(nav, "railToggle", "", () => {
    setState(setDockRailCompact(layoutState, !layoutState.railCompact), { persist: true });
  });
  collapse.setAttribute("aria-label", "Toggle navigation labels");
  collapse.setAttribute("aria-expanded", "true");
  collapse.dataset.help = "Toggle navigation labels";
  collapse.append(dockIcon(doc, "rail"), createEl(doc, "span", "", "Views"));

  const views = [graphTab, tabs.tasks, tabs.agents, tabs.context, matrixTab, tabs.efficiency];
  const navButtonByPanel = {
    tasks: tabs.tasks,
    agents: tabs.agents,
    context: tabs.context,
    permissions: matrixTab,
    efficiency: tabs.efficiency,
  };

  for (const view of views) {
    const key = view.dataset.wbTab || view.id;
    const label = view.textContent;
    view.setAttribute("aria-label", label);
    view.dataset.help = label;
    view.dataset.short = ({ context: "Context", matrixTab: "Policy", efficiency: "Reuse" })[key] || label;
    view.replaceChildren(dockIcon(doc, key), createEl(doc, "span", "", label));
    nav.append(view);
  }
  nav.addEventListener(
    "keydown",
    (event) => {
      const index = views.indexOf(event.target);
      if (index < 0) return;
      const next = {
        ArrowRight: index + 1,
        ArrowDown: index + 1,
        ArrowLeft: index - 1,
        ArrowUp: index - 1,
        Home: 0,
        End: -1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      views.at(next % views.length).focus();
    },
    { signal }
  );

  // Clean up canvas header/legend/heading exactly like 0.9.1.
  const canvasTitle = canvas.querySelector("h2");
  canvasTitle.textContent = "Agent network";
  const controls = canvas.querySelector(".graph-tools");
  controls.querySelector(".tabs")?.remove();
  controls.append(refs.editConnectionsBtn);
  const legend = canvas.querySelector(".legend");
  legend.querySelector(".finding-legend")?.remove();
  legend.lastElementChild?.remove();
  const note = canvas.querySelector(".graph-note");
  note.textContent = "Drag nodes freely · Drag background to pan · Scroll to zoom · Shift to align";
  legend.append(note);
  const headingBar = main.querySelector(".heading");
  main.prepend(headingBar.querySelector("h1"));
  main.querySelector("h1").className = "sr-only";
  headingBar.hidden = true;

  // Build persistent pane wrappers for all 8 dockable panels (never recreated).
  const parking = createEl(doc, "div", "dock-parking");
  parking.hidden = true;
  parking.setAttribute("aria-hidden", "true");
  doc.body.appendChild(parking);

  const paneEls = {};
  const scrollByPanel = new Map();

  const wrapWorkbenchPane = (id, contentEl) => {
    const pane = createEl(doc, "div", "dock-panel-pane workbench-body");
    pane.id = `dockPane-${id}`;
    pane.setAttribute("role", "tabpanel");
    pane.dataset.panelId = id;
    contentEl.classList.remove("hidden");
    pane.appendChild(contentEl);
    parking.appendChild(pane);
    paneEls[id] = pane;
  };
  wrapWorkbenchPane("tasks", tasksPaneContent);
  wrapWorkbenchPane("agents", agentsPaneContent);
  wrapWorkbenchPane("context", contextPaneContent);
  wrapWorkbenchPane("efficiency", efficiencyPaneContent);

  // Permissions matrix pane
  const permPane = createEl(doc, "div", "dock-panel-pane dock-pane-permissions");
  permPane.id = "dockPane-permissions";
  permPane.setAttribute("role", "tabpanel");
  permPane.dataset.panelId = "permissions";
  matrixContent.classList.remove("hidden");
  permPane.appendChild(matrixContent);
  parking.appendChild(permPane);
  paneEls.permissions = permPane;

  // Inspector pane (preserves `.inspector` selector for Apply button & styling)
  const inspPane = createEl(doc, "div", "dock-panel-pane inspector dock-pane-inspector");
  inspPane.id = "dockPane-inspector";
  inspPane.setAttribute("role", "tabpanel");
  inspPane.dataset.panelId = "inspector";
  const inspMeta = createEl(doc, "div", "dock-pane-subbar");
  inspMeta.append(createEl(doc, "span", "small muted", "Inspecting"), inspectTypeEl);
  inspPane.append(inspMeta, inspectorBody);
  parking.appendChild(inspPane);
  paneEls.inspector = inspPane;

  // Activity pane
  const actPane = createEl(doc, "div", "dock-panel-pane events dock-pane-activity");
  actPane.id = "dockPane-activity";
  actPane.setAttribute("role", "tabpanel");
  actPane.dataset.panelId = "activity";
  const actBar = createEl(doc, "div", "dock-pane-subbar dock-activity-subbar");
  actBar.appendChild(activityFilters);
  actPane.append(actBar, eventList);
  parking.appendChild(actPane);
  paneEls.activity = actPane;

  // Run summary pane
  const sumPane = createEl(doc, "div", "dock-panel-pane summary dock-pane-summary");
  sumPane.id = "dockPane-summary";
  sumPane.setAttribute("role", "tabpanel");
  sumPane.dataset.panelId = "summary";
  const sumBar = createEl(doc, "div", "dock-pane-subbar");
  sumBar.append(createEl(doc, "span", "small muted", "Execution mode"), summaryMode);
  sumPane.append(sumBar, summaryBody);
  parking.appendChild(sumPane);
  paneEls.summary = sumPane;

  // Remove old static panel shells now that their live content is safely wrapped.
  origDeck.remove();
  origInspector.remove();
  bottom.replaceChildren();

  // Build docking zone containers and zone edge splitters.
  const leftZoneEl = createEl(doc, "div", "dock-zone dock-zone-left");
  leftZoneEl.id = "webWorkbenchPanel";
  leftZoneEl.dataset.zone = "left";
  leftZoneEl.setAttribute("aria-label", "Left docked panels");

  const leftSplitterEl = createDockSplitterEl(doc, {
    id: "dockSplitterLeft",
    orientation: "vertical",
    label: "Resize left dock zone",
    min: DOCK_ZONE_LIMITS.left.min,
    max: DOCK_ZONE_LIMITS.left.max,
    now: 344,
  });

  const rightSplitterEl = createDockSplitterEl(doc, {
    id: "dockSplitterRight",
    orientation: "vertical",
    label: "Resize right dock zone",
    min: DOCK_ZONE_LIMITS.right.min,
    max: DOCK_ZONE_LIMITS.right.max,
    now: 344,
  });

  const rightZoneEl = createEl(doc, "aside", "dock-zone dock-zone-right");
  rightZoneEl.id = "selectionPanel";
  rightZoneEl.dataset.zone = "right";
  rightZoneEl.setAttribute("aria-label", "Right docked panels");

  const bottomSplitterEl = createDockSplitterEl(doc, {
    id: "dockSplitterBottom",
    orientation: "horizontal",
    label: "Resize bottom dock zone",
    min: DOCK_ZONE_LIMITS.bottom.min,
    max: DOCK_ZONE_LIMITS.bottom.max,
    now: 224,
  });

  bottom.id = "operations";
  bottom.className = "bottom dock-zone dock-zone-bottom";
  bottom.dataset.zone = "bottom";
  bottom.setAttribute("aria-label", "Bottom docked panels");

  // Assemble workspace row: Rail | LeftZone | LeftSplitter | Central Graph | RightSplitter | RightZone
  workspace.replaceChildren(nav, leftZoneEl, leftSplitterEl, canvas, rightSplitterEl, rightZoneEl);
  main.insertBefore(bottomSplitterEl, bottom);

  // Footer controls: Activity, Run summary, Reset layout (desktop), run label, policy/audit
  footer.prepend(refs.runLabel);
  const dock = createEl(doc, "div", "dock");
  dock.setAttribute("role", "group");
  dock.setAttribute("aria-label", "Workspace panel toggles");
  footer.prepend(dock);

  const toggleBottomStylePanel = (panelId) => {
    const loc = findDockPanelLocation(layoutState, panelId);
    const active = Boolean(loc && loc.group.activeTab === panelId);
    const zoneVisible = loc && isZoneCurrentlyShown(loc.zone, panelId);
    if (active && zoneVisible) {
      closePanelById(panelId, { focusFallback: panelId === "activity" ? activityToggle : summaryToggle });
    } else {
      openPanelById(panelId);
    }
  };

  const activityToggle = mkButton(dock, "activityToggle", "", () => toggleBottomStylePanel("activity"));
  activityToggle.classList.add("dock-tab");
  activityToggle.append(dockIcon(doc, "activity", 14), createEl(doc, "span", "", "Activity"));
  activityToggle.title = "Toggle Activity panel";

  const summaryToggle = mkButton(dock, "summaryToggle", "", () => toggleBottomStylePanel("summary"));
  summaryToggle.classList.add("dock-tab");
  summaryToggle.append(dockIcon(doc, "summary", 14), createEl(doc, "span", "", "Run summary"));
  summaryToggle.title = "Toggle Run summary panel";

  const resetLayoutBtn = mkButton(dock, "resetDockLayoutBtn", "", () => resetLayout());
  resetLayoutBtn.classList.add("dock-tab", "dock-reset-btn");
  resetLayoutBtn.append(dockIcon(doc, "reset", 14), createEl(doc, "span", "", "Reset layout"));
  resetLayoutBtn.title = "Reset panel layout to default (keeps agents, tasks, permissions, context, and graph positions)";
  resetLayoutBtn.setAttribute("aria-label", "Reset workspace panel layout to default");

  const zoneEls = {
    left: leftZoneEl,
    right: rightZoneEl,
    bottom: bottom,
  };

  // --- State & responsive tracking ---
  const loaded = loadDockLayout(storage);
  let layoutState = loaded.layout;
  let lastActiveSideZone =
    layoutState.zones.left.groups.length > 0
      ? "left"
      : layoutState.zones.right.groups.length > 0
        ? "right"
        : "left";
  let mobileActivePanel =
    layoutState.zones.left.groups[0]?.activeTab ||
    layoutState.zones.right.groups[0]?.activeTab ||
    null;
  let mobileActiveBottomPanel = layoutState.zones.bottom.groups[0]?.activeTab || null;
  let effectiveLayout = {
    mode: "desktop",
    showLeft: true,
    showRight: false,
    showBottom: false,
    leftWidth: layoutState.zones.left.size,
    rightWidth: layoutState.zones.right.size,
    bottomHeight: layoutState.zones.bottom.size,
    minGraphWidth: 320,
  };
  let inspectorOrigin = null;
  let zoneSplitControllers = { left: null, right: null, bottom: null };
  let lastMeasuredKey = "";
  let sizeRafId = null;

  // --- Non-drag accessible panel actions menu ---
  const menuEl = createEl(doc, "div", "dock-menu");
  menuEl.id = "dockPanelMenu";
  menuEl.setAttribute("role", "menu");
  menuEl.hidden = true;
  doc.body.appendChild(menuEl);
  let menuOwnerBtn = null;

  const closeMenu = (restoreFocus = false) => {
    if (menuEl.hidden) return;
    menuEl.hidden = true;
    menuEl.replaceChildren();
    const owner = menuOwnerBtn;
    menuOwnerBtn = null;
    if (owner) {
      owner.setAttribute("aria-expanded", "false");
      if (restoreFocus && owner.isConnected) {
        owner.focus();
      }
    }
  };

  const openPanelMenu = (triggerBtn, panelId, zone, groupIndex) => {
    if (menuOwnerBtn === triggerBtn && !menuEl.hidden) {
      closeMenu(true);
      return;
    }
    closeMenu(false);
    menuOwnerBtn = triggerBtn;
    triggerBtn.setAttribute("aria-expanded", "true");
    menuEl.replaceChildren();

    const def = DOCK_PANELS[panelId];
    const group = layoutState.zones[zone]?.groups[groupIndex];
    const canSplitHere =
      group &&
      group.tabs.length > 1 &&
      layoutState.zones[zone].groups.length < DOCK_MAX_GROUPS_PER_ZONE;

    const addItem = (label, onSelect, opts = {}) => {
      const btn = createEl(doc, "button", opts.danger ? "dock-menu-item is-danger" : "dock-menu-item", label);
      btn.type = "button";
      btn.setAttribute("role", "menuitem");
      if (opts.id) btn.id = opts.id;
      if (opts.disabled) btn.disabled = true;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu(false);
        onSelect();
      });
      menuEl.appendChild(btn);
      return btn;
    };

    const addSep = () => {
      const sep = createEl(doc, "div", "dock-menu-sep");
      sep.setAttribute("role", "separator");
      menuEl.appendChild(sep);
    };

    const zoneLabels = { left: "Left", right: "Right", bottom: "Bottom" };
    for (const targetZone of DOCK_ZONES) {
      const alreadySoloHere =
        zone === targetZone && layoutState.zones[zone].groups.length === 1 && group?.tabs.length === 1;
      if (alreadySoloHere) continue;
      if (zone === targetZone) continue;
      addItem(`Move to ${zoneLabels[targetZone]}`, () => {
        commitMove(panelId, { kind: "zone", zone: targetZone });
      });
    }

    // Group into another existing open group as a tab
    const otherGroups = [];
    for (const z of DOCK_ZONES) {
      layoutState.zones[z].groups.forEach((g, gi) => {
        if (z === zone && gi === groupIndex) return;
        const activeTitle = DOCK_PANELS[g.activeTab]?.title || g.activeTab;
        otherGroups.push({ zone: z, groupIndex: gi, label: `Tab with ${activeTitle} (${zoneLabels[z]})` });
      });
    }
    if (otherGroups.length > 0) {
      addSep();
      for (const og of otherGroups) {
        addItem(og.label, () => {
          commitMove(panelId, { kind: "tab", zone: og.zone, groupIndex: og.groupIndex });
        });
      }
    }

    // Split within current zone or into another zone with existing panels
    if (canSplitHere) {
      addSep();
      addItem(zone === "bottom" ? "Split right (side by side)" : "Split below (stacked)", () => {
        commitMove(panelId, { kind: "split", zone, groupIndex, position: "after" });
      });
    } else if (group && group.tabs.length === 1) {
      // Allow splitting directly into another non-empty zone
      for (const z of DOCK_ZONES) {
        if (z === zone) continue;
        const zGroups = layoutState.zones[z].groups;
        if (zGroups.length > 0 && zGroups.length < DOCK_MAX_GROUPS_PER_ZONE) {
          addItem(
            z === "bottom" ? `Split side-by-side in ${zoneLabels[z]}` : `Split stacked in ${zoneLabels[z]}`,
            () => {
              commitMove(panelId, { kind: "split", zone: z, groupIndex: zGroups.length - 1, position: "after" });
            }
          );
        }
      }
    }

    addSep();
    addItem(`Close ${def.title}`, () => {
      if (panelId === "inspector") {
        dismiss(true);
      } else {
        closePanelById(panelId, { focusFallback: navButtonByPanel[panelId] || graphTab });
      }
    });
    addItem("Reset layout", () => resetLayout());

    menuEl.hidden = false;
    const rect = triggerBtn.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth || win?.innerWidth || 1200;
    const vh = doc.documentElement.clientHeight || win?.innerHeight || 800;
    const menuW = menuEl.offsetWidth || 200;
    const menuH = menuEl.offsetHeight || 220;
    const left = Math.max(8, Math.min(rect.right - menuW, vw - menuW - 8));
    const top =
      rect.bottom + menuH + 8 <= vh ? rect.bottom + 4 : Math.max(8, rect.top - menuH - 4);
    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.style.top = `${Math.round(top)}px`;

    const firstItem = menuEl.querySelector("[role='menuitem']:not(:disabled)");
    firstItem?.focus();
  };

  menuEl.addEventListener(
    "keydown",
    (ev) => {
      if (menuEl.hidden) return;
      const items = Array.from(menuEl.querySelectorAll("[role='menuitem']:not(:disabled)"));
      const idx = items.indexOf(doc.activeElement);
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu(true);
      } else if (ev.key === "ArrowDown") {
        ev.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (ev.key === "Home") {
        ev.preventDefault();
        items[0]?.focus();
      } else if (ev.key === "End") {
        ev.preventDefault();
        items.at(-1)?.focus();
      } else if (ev.key === "Tab") {
        closeMenu(false);
      }
    },
    { signal }
  );

  doc.addEventListener(
    "pointerdown",
    (ev) => {
      if (!menuEl.hidden && !menuEl.contains(ev.target) && ev.target !== menuOwnerBtn) {
        closeMenu(false);
      }
    },
    { signal }
  );

  // --- Helpers ---
  function isZoneCurrentlyShown(zone, panelId = null) {
    if (effectiveLayout.mode === "mobile") {
      if (zone === "bottom") {
        if (!effectiveLayout.showBottom) return false;
        if (!panelId) return true;
        return mobileActiveBottomPanel === panelId;
      }
      if (!panelId) return mobileActivePanel !== null;
      return mobileActivePanel === panelId;
    }
    if (zone === "left") return effectiveLayout.showLeft;
    if (zone === "right") return effectiveLayout.showRight;
    if (zone === "bottom") return effectiveLayout.showBottom;
    return false;
  }

  function saveScrollPositions() {
    for (const id of DOCK_PANEL_IDS) {
      const pane = paneEls[id];
      if (pane && !pane.hidden && pane.parentNode !== parking) {
        scrollByPanel.set(id, pane.scrollTop);
      }
    }
  }

  function restoreScrollPositions() {
    for (const id of DOCK_PANEL_IDS) {
      const pane = paneEls[id];
      if (pane && !pane.hidden && pane.parentNode !== parking && scrollByPanel.has(id)) {
        pane.scrollTop = scrollByPanel.get(id);
      }
    }
  }

  function measureMetrics() {
    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 1440;
    const vh = doc.documentElement?.clientHeight || win?.innerHeight || 900;
    const mainRect = main.getBoundingClientRect?.();
    const railRect = nav.getBoundingClientRect?.();
    const mainHeight = mainRect && mainRect.height > 0 ? mainRect.height : Math.max(360, vh - 88);
    const railWidth =
      vw <= 800
        ? 0
        : railRect && railRect.width > 0
          ? railRect.width
          : vw <= 1239
            ? 76
            : layoutState.railCompact
              ? 60
              : 156;
    return {
      viewportWidth: vw,
      mainHeight,
      railWidth,
      lastActiveSideZone,
    };
  }

  function applyEffectiveDimensions(previewOverrides = null) {
    const stateForCalc = previewOverrides
      ? {
          ...layoutState,
          zones: {
            left: {
              ...layoutState.zones.left,
              size: previewOverrides.left ?? layoutState.zones.left.size,
            },
            right: {
              ...layoutState.zones.right,
              size: previewOverrides.right ?? layoutState.zones.right.size,
            },
            bottom: {
              ...layoutState.zones.bottom,
              size: previewOverrides.bottom ?? layoutState.zones.bottom.size,
            },
          },
        }
      : layoutState;

    const prevMode = effectiveLayout.mode;
    const prevShowLeft = effectiveLayout.showLeft;
    const prevShowRight = effectiveLayout.showRight;
    effectiveLayout = computeEffectiveZoneLayout(stateForCalc, measureMetrics());

    const isMobile = effectiveLayout.mode === "mobile";
    doc.body.classList.toggle("dock-mode-mobile", isMobile);
    doc.body.classList.toggle("dock-mode-compact", effectiveLayout.mode === "compact-desktop");

    // In mobile mode, keep active single side panel coherent with open panels.
    if (isMobile) {
      if (mobileActivePanel && !isDockPanelOpen(layoutState, mobileActivePanel)) {
        const fallbackLeft = layoutState.zones.left.groups[0]?.activeTab;
        const fallbackRight = layoutState.zones.right.groups[0]?.activeTab;
        mobileActivePanel = fallbackLeft || fallbackRight || null;
      }
      const mobileLoc = mobileActivePanel ? findDockPanelLocation(layoutState, mobileActivePanel) : null;
      const showMobileSide = Boolean(mobileLoc && (mobileLoc.zone === "left" || mobileLoc.zone === "right"));
      doc.body.classList.toggle("dock-mobile-panel-open", showMobileSide);

      leftZoneEl.hidden = !(showMobileSide && mobileLoc.zone === "left");
      rightZoneEl.hidden = !(showMobileSide && mobileLoc.zone === "right");
      leftSplitterEl.hidden = true;
      rightSplitterEl.hidden = true;
      bottom.hidden = !effectiveLayout.showBottom;
      bottomSplitterEl.hidden = true;
      bottom.style.height = effectiveLayout.showBottom ? `${effectiveLayout.bottomHeight}px` : "";
      leftZoneEl.style.width = "";
      rightZoneEl.style.width = "";
    } else {
      doc.body.classList.remove("dock-mobile-panel-open");
      leftZoneEl.hidden = !effectiveLayout.showLeft;
      leftSplitterEl.hidden = !effectiveLayout.showLeft;
      rightZoneEl.hidden = !effectiveLayout.showRight;
      rightSplitterEl.hidden = !effectiveLayout.showRight;
      bottom.hidden = !effectiveLayout.showBottom;
      bottomSplitterEl.hidden = !effectiveLayout.showBottom;

      if (effectiveLayout.showLeft) {
        leftZoneEl.style.width = `${effectiveLayout.leftWidth}px`;
        leftSplitterEl.setAttribute("aria-valuenow", String(effectiveLayout.leftWidth));
      } else {
        leftZoneEl.style.width = "";
      }

      if (effectiveLayout.showRight) {
        rightZoneEl.style.width = `${effectiveLayout.rightWidth}px`;
        rightSplitterEl.setAttribute("aria-valuenow", String(effectiveLayout.rightWidth));
      } else {
        rightZoneEl.style.width = "";
      }

      if (effectiveLayout.showBottom) {
        bottom.style.height = `${effectiveLayout.bottomHeight}px`;
        bottomSplitterEl.setAttribute("aria-valuenow", String(effectiveLayout.bottomHeight));
      } else {
        bottom.style.height = "";
      }
    }

    if (
      prevMode !== effectiveLayout.mode ||
      prevShowLeft !== effectiveLayout.showLeft ||
      prevShowRight !== effectiveLayout.showRight
    ) {
      syncMobileGroupVisibility();
      syncChromeState();
    }
  }

  function syncMobileGroupVisibility() {
    const isMobile = effectiveLayout.mode === "mobile";
    for (const zone of ["left", "right"]) {
      const groups = zoneEls[zone].querySelectorAll(".dock-group");
      const splitters = zoneEls[zone].querySelectorAll(".dock-group-splitter");
      groups.forEach((gEl, gi) => {
        if (!isMobile) {
          gEl.hidden = false;
        } else {
          const gState = layoutState.zones[zone].groups[gi];
          gEl.hidden = !(gState && gState.tabs.includes(mobileActivePanel));
        }
      });
      splitters.forEach((sEl) => {
        sEl.hidden = isMobile;
      });
    }
    // In mobile mode, keep bottom zone single-group full-width without mutating desktop splits.
    const bottomGroups = zoneEls.bottom.querySelectorAll(".dock-group");
    const bottomSplitters = zoneEls.bottom.querySelectorAll(".dock-group-splitter");
    if (isMobile) {
      const bottomLoc = mobileActiveBottomPanel
        ? findDockPanelLocation(layoutState, mobileActiveBottomPanel)
        : null;
      if (!bottomLoc || bottomLoc.zone !== "bottom") {
        mobileActiveBottomPanel = layoutState.zones.bottom.groups[0]?.activeTab || null;
      }
    }
    bottomGroups.forEach((gEl, gi) => {
      if (!isMobile) {
        gEl.hidden = false;
      } else {
        const gState = layoutState.zones.bottom.groups[gi];
        gEl.hidden = !(gState && gState.tabs.includes(mobileActiveBottomPanel));
      }
    });
    bottomSplitters.forEach((sEl) => {
      sEl.hidden = isMobile;
    });
  }

  function applyGroupRatios(zone, previewGroupIndex = null, previewFirstRatio = null) {
    const groups = layoutState.zones[zone].groups;
    const groupEls = zoneEls[zone].querySelectorAll(".dock-group");
    const splitEls = zoneEls[zone].querySelectorAll(".dock-group-splitter");
    const ratios = groups.map((g) => g.ratio || 1 / Math.max(1, groups.length));
    if (
      previewGroupIndex !== null &&
      previewFirstRatio !== null &&
      previewGroupIndex >= 0 &&
      previewGroupIndex < ratios.length - 1
    ) {
      const pairTotal = ratios[previewGroupIndex] + ratios[previewGroupIndex + 1];
      ratios[previewGroupIndex] = previewFirstRatio;
      ratios[previewGroupIndex + 1] = Math.max(0.05, pairTotal - previewFirstRatio);
    }
    groupEls.forEach((gEl, gi) => {
      const r = ratios[gi] ?? 1;
      gEl.style.flexGrow = String(Math.round(r * 10000) / 10000);
      gEl.style.flexBasis = "0px";
    });
    splitEls.forEach((sEl, bi) => {
      const pct = Math.round((ratios[bi] ?? 0.5) * 100);
      sEl.setAttribute("aria-valuenow", String(pct));
    });
  }

  function renderZoneStructure() {
    closeMenu(false);
    saveScrollPositions();

    // Move all panes temporarily to parking so rebuilding group wrappers preserves every live child.
    for (const id of DOCK_PANEL_IDS) {
      const pane = paneEls[id];
      pane.hidden = true;
      parking.appendChild(pane);
    }
    if (helpButton && helpButton.parentNode !== parking) {
      parking.appendChild(helpButton);
    }

    // Decide which group receives `#closePanel` and `.workbench-head` (unique in document).
    let primaryWorkbenchGroupKey = null;
    for (const zone of ["left", "right", "bottom"]) {
      const groups = layoutState.zones[zone].groups;
      for (let gi = 0; gi < groups.length; gi++) {
        const active = groups[gi].activeTab;
        if (DOCK_PANELS[active]?.workbenchTab) {
          primaryWorkbenchGroupKey = `${zone}:${gi}`;
          break;
        }
      }
      if (primaryWorkbenchGroupKey) break;
    }
    if (!primaryWorkbenchGroupKey && layoutState.zones.left.groups.length > 0) {
      const firstLeftActive = layoutState.zones.left.groups[0].activeTab;
      if (firstLeftActive !== "inspector") {
        primaryWorkbenchGroupKey = "left:0";
      }
    }

    for (const zone of DOCK_ZONES) {
      zoneSplitControllers[zone]?.abort();
      zoneSplitControllers[zone] = new AbortController();
      const zoneSignal = zoneSplitControllers[zone].signal;

      const zoneEl = zoneEls[zone];
      zoneEl.replaceChildren();
      const groups = layoutState.zones[zone].groups;

      groups.forEach((group, groupIndex) => {
        if (groupIndex > 0) {
          const orientation = zone === "bottom" ? "vertical" : "horizontal";
          const boundaryIndex = groupIndex - 1;
          const splitEl = createDockSplitterEl(doc, {
            orientation,
            label:
              zone === "bottom"
                ? `Resize bottom panels split ${boundaryIndex + 1}`
                : `Resize ${zone} panels split ${boundaryIndex + 1}`,
            min: 18,
            max: 82,
            now: Math.round((groups[boundaryIndex].ratio || 0.5) * 100),
          });
          splitEl.classList.add("dock-group-splitter");
          splitEl.dataset.zone = zone;
          splitEl.dataset.boundaryIndex = String(boundaryIndex);
          zoneEl.appendChild(splitEl);

          bindDockSplitter(splitEl, {
            doc,
            win,
            kind: "split",
            zone,
            boundaryIndex,
            orientation,
            getStartValue: () => layoutState.zones[zone].groups[boundaryIndex]?.ratio ?? 0.5,
            getBounds: () => {
              const rect = zoneEl.getBoundingClientRect();
              const gA = layoutState.zones[zone].groups[boundaryIndex];
              const gB = layoutState.zones[zone].groups[boundaryIndex + 1];
              const pairTotal = (gA?.ratio ?? 0.5) + (gB?.ratio ?? 0.5);
              return {
                spanPx: orientation === "vertical" ? rect.width : rect.height,
                pairTotal,
              };
            },
            onPreview: (nextFirstRatio) => {
              applyGroupRatios(zone, boundaryIndex, nextFirstRatio);
            },
            onCommit: (nextFirstRatio) => {
              setState(resizeDockSplit(layoutState, zone, boundaryIndex, nextFirstRatio), {
                persist: true,
                skipStructure: true,
              });
              applyGroupRatios(zone);
            },
            onReset: () => {
              setState(resetDockSplit(layoutState, zone, boundaryIndex), {
                persist: true,
                skipStructure: true,
              });
              applyGroupRatios(zone);
            },
            signal: zoneSignal,
          });
        }

        const groupKey = `${zone}:${groupIndex}`;
        const isPrimaryWb = groupKey === primaryWorkbenchGroupKey;
        const activeId = group.activeTab;
        const activeDef = DOCK_PANELS[activeId];

        const groupEl = createEl(doc, "section", "dock-group panel");
        groupEl.dataset.zone = zone;
        groupEl.dataset.groupIndex = String(groupIndex);
        groupEl.dataset.activePanel = activeId;
        groupEl.setAttribute("aria-label", `${activeDef.title} panel group`);

        const head = createEl(
          doc,
          "div",
          isPrimaryWb ? "panel-head dock-group-head workbench-head" : "panel-head dock-group-head"
        );
        head.dataset.zone = zone;
        head.dataset.groupIndex = String(groupIndex);
        head.dataset.activePanel = activeId;

        const tablist = createEl(doc, "div", "dock-tablist");
        tablist.setAttribute("role", "tablist");
        tablist.setAttribute("aria-label", `${zone} panel tabs`);

        const tabButtons = [];
        group.tabs.forEach((tabId) => {
          const def = DOCK_PANELS[tabId];
          const isActive = tabId === activeId;
          const item = createEl(doc, "div", isActive ? "dock-tab-item is-active" : "dock-tab-item");
          item.dataset.panelId = tabId;

          const tabBtn = createEl(doc, "button", "dock-tab-btn");
          tabBtn.type = "button";
          tabBtn.id = `dockTab-${tabId}`;
          tabBtn.setAttribute("role", "tab");
          tabBtn.setAttribute("aria-selected", String(isActive));
          tabBtn.setAttribute("aria-controls", `dockPane-${tabId}`);
          tabBtn.tabIndex = isActive ? 0 : -1;
          tabBtn.dataset.panelId = tabId;
          tabBtn.title = `${def.title} — Drag tab to move or split`;
          tabBtn.append(
            createEl(doc, "span", "dock-grip", ""),
            dockIcon(doc, def.iconKey, 14),
            createEl(doc, "span", "dock-tab-label", def.title)
          );
          tabBtn.addEventListener("click", () => {
            activatePanelTab(zone, groupIndex, tabId);
          });
          tabButtons.push(tabBtn);

          const tabCloseBtn = createEl(doc, "button", "dock-tab-close", "×");
          tabCloseBtn.type = "button";
          tabCloseBtn.setAttribute("aria-label", `Close ${def.title}`);
          tabCloseBtn.title = `Close ${def.title}`;
          tabCloseBtn.dataset.closePanel = tabId;
          tabCloseBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (tabId === "inspector") {
              dismiss(true);
            } else {
              closePanelById(tabId, { focusFallback: navButtonByPanel[tabId] || graphTab });
            }
          });

          item.append(tabBtn, tabCloseBtn);
          tablist.appendChild(item);
        });

        tablist.addEventListener("keydown", (ev) => {
          const idx = tabButtons.indexOf(ev.target);
          if (idx < 0) return;
          const map = {
            ArrowRight: (idx + 1) % tabButtons.length,
            ArrowLeft: (idx - 1 + tabButtons.length) % tabButtons.length,
            Home: 0,
            End: tabButtons.length - 1,
          };
          if (map[ev.key] === undefined) return;
          ev.preventDefault();
          const targetBtn = tabButtons[map[ev.key]];
          targetBtn.focus();
          targetBtn.click();
        });

        const actions = createEl(doc, "div", "dock-group-actions");

        // Place contextual help `?` button in the primary active workbench group header.
        if (isPrimaryWb && activeDef.workbenchTab && helpButton) {
          const helpText = WORKBENCH_HELP_TEXT[activeId] || "";
          helpButton.setAttribute("aria-label", `Help for ${activeDef.title}`);
          helpButton.setAttribute("data-help", helpText);
          helpButton.setAttribute("aria-description", helpText);
          actions.appendChild(helpButton);
        }

        // Non-drag panel layout menu button (`⋯`)
        const menuBtn = createEl(doc, "button", "dock-menu-btn", "⋯");
        menuBtn.type = "button";
        menuBtn.id = `dockMenu-${zone}-${groupIndex}`;
        menuBtn.setAttribute("aria-haspopup", "menu");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.setAttribute("aria-label", `Layout actions for ${activeDef.title}`);
        menuBtn.title = `Move, split, or reset ${activeDef.title}`;
        menuBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openPanelMenu(menuBtn, activeId, zone, groupIndex);
        });
        actions.appendChild(menuBtn);

        // Close button (preserves #closeInspector and #closePanel IDs cleanly)
        const closeBtn = createEl(doc, "button", "dock-group-close", "Close");
        closeBtn.type = "button";
        if (activeId === "inspector") {
          closeBtn.id = "closeInspector";
          closeBtn.setAttribute("aria-label", "Close inspector");
          closeBtn.addEventListener("click", () => dismiss(true));
        } else {
          if (isPrimaryWb) {
            closeBtn.id = "closePanel";
            closeBtn.setAttribute("aria-label", "Close work panel");
          } else {
            closeBtn.setAttribute("aria-label", `Close ${activeDef.title} panel group`);
          }
          closeBtn.addEventListener("click", () => {
            const fallback =
              zone === "bottom"
                ? activeId === "summary"
                  ? summaryToggle
                  : activityToggle
                : navButtonByPanel[activeId] || graphTab;
            closeGroupByIndex(zone, groupIndex, fallback);
          });
        }
        actions.appendChild(closeBtn);

        head.append(tablist, actions);

        const body = createEl(doc, "div", "dock-group-body");
        group.tabs.forEach((tabId) => {
          const pane = paneEls[tabId];
          pane.hidden = tabId !== activeId;
          pane.setAttribute("aria-labelledby", `dockTab-${tabId}`);
          body.appendChild(pane);
        });

        groupEl.append(head, body);
        zoneEl.appendChild(groupEl);
      });

      applyGroupRatios(zone);
    }

    // Update rail compact visual state
    nav.classList.toggle("compact", Boolean(layoutState.railCompact));
    collapse.setAttribute("aria-expanded", String(!layoutState.railCompact));

    applyEffectiveDimensions();
    syncMobileGroupVisibility();
    syncChromeState();
    restoreScrollPositions();
  }

  function syncChromeState() {
    // Sync nav rail aria-pressed states to reflect open & active panels regardless of zone.
    let anyNavPanelActive = false;
    for (const [panelId, btn] of Object.entries(navButtonByPanel)) {
      const loc = findDockPanelLocation(layoutState, panelId);
      const isVisible = Boolean(
        loc &&
          loc.group.activeTab === panelId &&
          isZoneCurrentlyShown(loc.zone, panelId)
      );
      if (isVisible) anyNavPanelActive = true;
      btn.setAttribute("aria-pressed", String(isVisible));
    }
    graphTab.setAttribute("aria-pressed", String(!anyNavPanelActive));

    // Sync footer toggles (reflects visibility even if Activity/Summary moved to left/right!)
    for (const [panelId, toggleBtn] of [
      ["activity", activityToggle],
      ["summary", summaryToggle],
    ]) {
      const loc = findDockPanelLocation(layoutState, panelId);
      const expanded = Boolean(
        loc &&
          loc.group.activeTab === panelId &&
          isZoneCurrentlyShown(loc.zone, panelId)
      );
      toggleBtn.setAttribute("aria-expanded", String(expanded));
      toggleBtn.setAttribute("aria-controls", `dockPane-${panelId}`);
    }

    // Keep editConnections aria-pressed accurate
    const inspOpen = isInspectorVisible();
    refs.editConnectionsBtn.setAttribute(
      "aria-pressed",
      String(inspOpen && Boolean(doc.getElementById("addConnAgentA")))
    );

    // Notify workbench if Permissions panel is currently visible so matrix renders live.
    if (isPanelVisible("permissions")) {
      options.onPermissionsVisible?.();
    }
  }

  function setState(nextState, { persist = false, skipStructure = false } = {}) {
    layoutState = nextState;
    if (persist) {
      saveDockLayout(storage, layoutState);
    }
    if (!skipStructure) {
      renderZoneStructure();
    } else {
      applyEffectiveDimensions();
      syncChromeState();
    }
  }

  function activatePanelTab(zone, groupIndex, panelId) {
    if (zone === "left" || zone === "right") {
      lastActiveSideZone = zone;
      mobileActivePanel = panelId;
    } else if (zone === "bottom") {
      mobileActiveBottomPanel = panelId;
    }
    setState(setDockActiveTab(layoutState, zone, groupIndex, panelId), { persist: true });
    if (DOCK_PANELS[panelId]?.workbenchTab) {
      options.onWorkbenchPanelActivated?.(panelId);
    } else if (panelId === "permissions") {
      options.onPermissionsVisible?.();
    }
  }

  function openPanelById(panelId, opts = {}) {
    if (!DOCK_PANELS[panelId]) return;
    const next = openDockPanel(layoutState, panelId);
    const loc = findDockPanelLocation(next, panelId);
    if (loc && (loc.zone === "left" || loc.zone === "right")) {
      lastActiveSideZone = loc.zone;
      mobileActivePanel = panelId;
    } else if (loc && loc.zone === "bottom") {
      mobileActiveBottomPanel = panelId;
    }
    const persist = opts.persist !== false;
    setState(next, { persist });
    if (DOCK_PANELS[panelId]?.workbenchTab) {
      options.onWorkbenchPanelActivated?.(panelId);
    } else if (panelId === "permissions") {
      options.onPermissionsVisible?.();
    }
  }

  function closePanelById(panelId, { focusFallback = null, persist = true } = {}) {
    if (!isDockPanelOpen(layoutState, panelId)) return;
    const next = closeDockPanel(layoutState, panelId);
    if (mobileActivePanel === panelId) {
      mobileActivePanel =
        next.zones.left.groups[0]?.activeTab ||
        next.zones.right.groups[0]?.activeTab ||
        null;
    }
    setState(next, { persist });
    if (focusFallback && focusFallback.isConnected) {
      focusFallback.focus();
    }
  }

  function closeGroupByIndex(zone, groupIndex, focusFallback = null) {
    const group = layoutState.zones[zone]?.groups[groupIndex];
    if (!group) return;
    const hadInspector = group.tabs.includes("inspector");
    const next = closeDockGroup(layoutState, zone, groupIndex);
    if (mobileActivePanel && group.tabs.includes(mobileActivePanel)) {
      mobileActivePanel =
        next.zones.left.groups[0]?.activeTab ||
        next.zones.right.groups[0]?.activeTab ||
        null;
    }
    setState(next, { persist: true });
    if (hadInspector) {
      dismiss(false);
    }
    if (focusFallback && focusFallback.isConnected) {
      focusFallback.focus();
    }
  }

  function commitMove(panelId, target) {
    const next = moveDockPanel(layoutState, panelId, target);
    const loc = findDockPanelLocation(next, panelId);
    if (loc && (loc.zone === "left" || loc.zone === "right")) {
      lastActiveSideZone = loc.zone;
      mobileActivePanel = panelId;
    } else if (loc && loc.zone === "bottom") {
      mobileActiveBottomPanel = panelId;
    }
    setState(next, { persist: true });
    if (DOCK_PANELS[panelId]?.workbenchTab) {
      options.onWorkbenchPanelActivated?.(panelId);
    } else if (panelId === "permissions") {
      options.onPermissionsVisible?.();
    }
    const tabBtn = doc.getElementById(`dockTab-${panelId}`);
    tabBtn?.focus?.({ preventScroll: true });
  }

  function resetLayout() {
    closeMenu(false);
    const defaults = createDefaultDockLayout();
    lastActiveSideZone = "left";
    mobileActivePanel = "tasks";
    setState(defaults, { persist: true });
    options.onWorkbenchPanelActivated?.("tasks");
    options.onLayoutReset?.();
  }

  function isInspectorVisible() {
    const loc = findDockPanelLocation(layoutState, "inspector");
    return Boolean(loc && loc.group.activeTab === "inspector" && isZoneCurrentlyShown(loc.zone, "inspector"));
  }

  function isPanelVisible(panelId) {
    const loc = findDockPanelLocation(layoutState, panelId);
    return Boolean(loc && loc.group.activeTab === panelId && isZoneCurrentlyShown(loc.zone, panelId));
  }

  // --- Bind Zone Edge Splitters ---
  bindDockSplitter(leftSplitterEl, {
    doc,
    win,
    kind: "zone",
    zone: "left",
    orientation: "vertical",
    getStartValue: () => effectiveLayout.leftWidth || layoutState.zones.left.size,
    getBounds: () => {
      const m = measureMetrics();
      const rightTaken = effectiveLayout.showRight ? effectiveLayout.rightWidth + 6 : 0;
      const max = Math.min(
        DOCK_ZONE_LIMITS.left.max,
        Math.max(DOCK_ZONE_LIMITS.left.min, m.viewportWidth - m.railWidth - rightTaken - effectiveLayout.minGraphWidth - 6)
      );
      return { min: DOCK_ZONE_LIMITS.left.min, max };
    },
    onPreview: (nextW) => applyEffectiveDimensions({ left: nextW }),
    onCommit: (nextW) => {
      setState(resizeDockZone(layoutState, "left", nextW), { persist: true, skipStructure: true });
    },
    onReset: () => {
      setState(resetDockZoneSize(layoutState, "left"), { persist: true, skipStructure: true });
    },
    signal,
  });

  bindDockSplitter(rightSplitterEl, {
    doc,
    win,
    kind: "zone",
    zone: "right",
    orientation: "vertical",
    getStartValue: () => effectiveLayout.rightWidth || layoutState.zones.right.size,
    getBounds: () => {
      const m = measureMetrics();
      const leftTaken = effectiveLayout.showLeft ? effectiveLayout.leftWidth + 6 : 0;
      const max = Math.min(
        DOCK_ZONE_LIMITS.right.max,
        Math.max(DOCK_ZONE_LIMITS.right.min, m.viewportWidth - m.railWidth - leftTaken - effectiveLayout.minGraphWidth - 6)
      );
      return { min: DOCK_ZONE_LIMITS.right.min, max };
    },
    onPreview: (nextW) => applyEffectiveDimensions({ right: nextW }),
    onCommit: (nextW) => {
      setState(resizeDockZone(layoutState, "right", nextW), { persist: true, skipStructure: true });
    },
    onReset: () => {
      setState(resetDockZoneSize(layoutState, "right"), { persist: true, skipStructure: true });
    },
    signal,
  });

  bindDockSplitter(bottomSplitterEl, {
    doc,
    win,
    kind: "zone",
    zone: "bottom",
    orientation: "horizontal",
    getStartValue: () => effectiveLayout.bottomHeight || layoutState.zones.bottom.size,
    getBounds: () => {
      const m = measureMetrics();
      const max = Math.min(
        DOCK_ZONE_LIMITS.bottom.max,
        Math.max(DOCK_ZONE_LIMITS.bottom.min, m.mainHeight - 200 - 6)
      );
      return { min: DOCK_ZONE_LIMITS.bottom.min, max };
    },
    onPreview: (nextH) => applyEffectiveDimensions({ bottom: nextH }),
    onCommit: (nextH) => {
      setState(resizeDockZone(layoutState, "bottom", nextH), { persist: true, skipStructure: true });
    },
    onReset: () => {
      setState(resetDockZoneSize(layoutState, "bottom"), { persist: true, skipStructure: true });
    },
    signal,
  });

  // --- Bind Drag-and-Drop Docking Controller ---
  const dragController = createDockDragController({
    doc,
    win,
    workspaceEl: workspace,
    canvasEl: canvas,
    zoneEls,
    getState: () => layoutState,
    getMode: () => effectiveLayout.mode,
    onDrop: (panelId, target) => commitMove(panelId, target),
    signal,
  });

  // --- Responsive ResizeObserver (coalesced via rAF, loop-safe) ---
  const scheduleMeasure = () => {
    if (sizeRafId !== null) return;
    const run = () => {
      sizeRafId = null;
      const m = measureMetrics();
      const key = `${Math.round(m.viewportWidth)}x${Math.round(m.mainHeight)}x${Math.round(m.railWidth)}`;
      if (key === lastMeasuredKey) return;
      lastMeasuredKey = key;
      applyEffectiveDimensions();
    };
    if (typeof win?.requestAnimationFrame === "function") {
      sizeRafId = win.requestAnimationFrame(run);
    } else {
      run();
    }
  };

  let resizeObserver = null;
  if (typeof win?.ResizeObserver === "function") {
    resizeObserver = new win.ResizeObserver(() => scheduleMeasure());
    resizeObserver.observe(main);
  }
  win?.addEventListener("resize", scheduleMeasure, { signal });

  // --- Keyboard Escape handling ---
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || doc.querySelector("dialog[open]")) return;
      if (dragController.active) return;
      if (!menuEl.hidden) {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      const bottomOpen = layoutState.zones.bottom.groups.length > 0;
      if (bottomOpen && (bottom.contains(event.target) || dock.contains(event.target))) {
        const activeBottomId = layoutState.zones.bottom.groups[0]?.activeTab;
        const fallback = activeBottomId === "summary" ? summaryToggle : activityToggle;
        setState(closeDockZone(layoutState, "bottom"), { persist: true });
        fallback.focus();
      } else if (isInspectorVisible()) {
        dismiss(true);
      } else if (layoutState.zones.left.groups.length > 0 && effectiveLayout.showLeft) {
        const activeLeftId = layoutState.zones.left.groups[0]?.activeTab;
        closeGroupByIndex("left", 0, navButtonByPanel[activeLeftId] || graphTab);
      } else if (bottomOpen) {
        setState(closeDockZone(layoutState, "bottom"), { persist: true });
      }
    },
    { signal }
  );

  // Initial render
  renderZoneStructure();

  function remember() {
    const el = doc.activeElement;
    if (!paneEls.inspector.contains(el)) {
      inspectorOrigin = el === doc.body ? null : el;
    }
  }

  function hideInspector(restore = false) {
    if (isDockPanelOpen(layoutState, "inspector")) {
      closePanelById("inspector", { persist: true });
    }
    refs.editConnectionsBtn.setAttribute("aria-pressed", "false");
    if (restore) {
      const target = (inspectorOrigin?.id && doc.getElementById(inspectorOrigin.id)) || inspectorOrigin;
      const activeNav = views.find((b) => b.getAttribute("aria-pressed") === "true");
      (target?.getClientRects?.().length ? target : activeNav || graphTab).focus();
    }
  }

  return {
    sync: syncChromeState,
    remember,
    hideInspector,
    resetLayout,
    getState: () => layoutState,
    getEffectiveLayout: () => ({ ...effectiveLayout }),
    get inspecting() {
      return isInspectorVisible();
    },
    isPanelVisible,
    isPanelOpen: (id) => isDockPanelOpen(layoutState, id),
    findPanel: (id) => findDockPanelLocation(layoutState, id),
    movePanel: (panelId, target) => commitMove(panelId, target),
    openPanel: (panelId, opts) => openPanelById(panelId, opts),
    closePanel: (panelId, opts) => closePanelById(panelId, opts),
    showInspector() {
      openPanelById("inspector", { persist: true });
      refs.editConnectionsBtn.setAttribute("aria-pressed", String(Boolean(doc.getElementById("addConnAgentA"))));
    },
    showPanel(tab) {
      if (!tab) {
        // Focus Graph: on mobile, return cleanly to full graph canvas without altering desktop prefs.
        if (effectiveLayout.mode === "mobile") {
          mobileActivePanel = null;
          applyEffectiveDimensions();
          syncMobileGroupVisibility();
          syncChromeState();
        }
        return;
      }
      openPanelById(tab, { persist: true });
    },
    focusGraph() {
      if (effectiveLayout.mode === "mobile") {
        mobileActivePanel = null;
        applyEffectiveDimensions();
        syncMobileGroupVisibility();
        syncChromeState();
      }
      refs.graphViewEl?.focus?.({ preventScroll: true });
    },
    dispose() {
      if (sizeRafId !== null && typeof win?.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(sizeRafId);
      }
      resizeObserver?.disconnect();
      for (const z of DOCK_ZONES) {
        zoneSplitControllers[z]?.abort();
      }
      dragController.dispose();
      menuEl.remove();
      parking.remove();
      controller.abort();
    },
  };
}

/**
 * Shared safe clipboard utility. Only writes explicitly supplied output strings
 * and gracefully reports unavailability or denial without throwing.
 */
async function copyTextToClipboard(doc, output) {
  if (typeof output !== "string") return false;
  const clipboard = doc?.defaultView?.navigator?.clipboard;
  if (!clipboard || typeof clipboard.writeText !== "function") {
    return false;
  }
  try {
    await clipboard.writeText(output);
    return true;
  } catch {
    return false;
  }
}

function appendResultCopy(doc, body, output, options = {}) {
  if (typeof output !== "string") return null;
  const copy = createEl(doc, "button", "", options.label || "Copy result");
  copy.type = "button";
  copy.id = options.id || "copyResult";
  const message = createEl(doc, "span", "small");
  message.setAttribute("role", "status");
  const row = createEl(doc, "div", "inspector-actions");
  row.append(copy, message);
  body.append(row);

  const showManualFallback = () => {
    message.textContent = "Clipboard unavailable. Select and copy the result manually.";
    let field = row.querySelector("textarea");
    if (!field) {
      field = createEl(doc, "textarea");
      field.readOnly = true;
      field.setAttribute("aria-label", "Result for manual copying");
      field.value = output;
      row.append(field);
    }
    field.focus?.();
    field.select?.();
  };

  copy.addEventListener("click", async () => {
    const ok = await copyTextToClipboard(doc, output);
    if (!row.isConnected && row.parentNode == null) return;
    if (ok) {
      message.textContent = "Result copied.";
    } else {
      showManualFallback();
    }
  });

  return { row, button: copy, message, showManualFallback };
}

  // --- value-demo.js ---

/**
 * Interactive 5-stage Product Value & Efficiency Demonstration controller.
 *
 * Executes authentic operations through BrowserWorkspaceEngine (TaskEngine,
 * PermissionEngine, SharedContextStore, EfficiencyEngine, TelemetryLog, and
 * PermissionAuditLog) while distinguishing real engine behavior, simulated
 * deterministic provider output, and honestly unmeasured values.
 */

const VALUE_DEMO_STEPS = Object.freeze([
  Object.freeze({
    id: "context-task",
    label: "Shared context & task",
    actionLabel: "Run step 1",
    mechanism: "Real: SharedContextStore + TaskEngine · Output: Simulated",
    objective:
      "Publish versioned context (v1) and run a read-only task pinned to it so you can inspect and copy the simulated result.",
    target: ["tasks", "wbTaskList"],
  }),
  Object.freeze({
    id: "versioning",
    label: "Version & staleness",
    actionLabel: "Run step 2",
    mechanism: "Real: SharedContextStore versioning & stale flags",
    objective:
      "Update the UI spec to v2 and run a downstream task on v2; the earlier v1 task is flagged Outdated context without mutating history.",
    target: ["context", "wbContextList"],
  }),
  Object.freeze({
    id: "permissions",
    label: "Allow vs. deny",
    actionLabel: "Run step 3",
    mechanism: "Real: PermissionEngine (deny-by-default) + HMAC audit",
    objective:
      "Run an allowed handoff alongside two denied actions (unpermitted route and read-only context write) enforced synchronously without an LLM.",
    target: ["efficiency", "wbAuditSummary"],
  }),
  Object.freeze({
    id: "redundancy",
    label: "Reuse recommendation",
    actionLabel: "Run step 4",
    mechanism: "Real: EfficiencyEngine (advisory only · 0 auto-skipped)",
    objective:
      "Queue an equivalent read-only duplicate of Task 2 (active ui-spec v2 + api-contract v1) to see Reuse recommended while Task 1 remains flagged Outdated context. Nothing is skipped or run automatically; you decide to cancel or run.",
    target: ["efficiency", "wbEfficiencyRecs"],
  }),
  Object.freeze({
    id: "honesty",
    label: "Honest metrics",
    actionLabel: "Inspect metrics & audit",
    mechanism: "Real: browser clock & counts · Tokens/savings: Unknown",
    objective:
      "Review real browser durations, audit entries, and why simulated provider output and unmeasured token savings remain explicitly Unknown.",
    target: ["efficiency", "wbEfficiencyMetrics"],
  }),
]);

function createValueDemoState() {
  return {
    completed: {
      "context-task": false,
      versioning: false,
      permissions: false,
      redundancy: false,
      honesty: false,
    },
    runningStepId: null,
    ids: {
      uiSpecId: null,
      uiSpecV1: null,
      uiSpecV2: null,
      apiContractId: null,
      apiContractV1: null,
      task1Id: null,
      task2Id: null,
      duplicateTaskId: null,
    },
    outcomes: {
      allowedRoute: null,
      deniedRoute: null,
      deniedContextWrite: null,
    },
  };
}

function isValueDemoComplete(state) {
  return VALUE_DEMO_STEPS.every((s) => Boolean(state?.completed?.[s.id]));
}

function nextPendingValueDemoStepId(state) {
  const next = VALUE_DEMO_STEPS.find((s) => !state?.completed?.[s.id]);
  return next ? next.id : null;
}

/**
 * Computes concise, truthful evidence directly from the current engine snapshot.
 */
function summarizeDemoStepEvidence(stepId, snap, state) {
  if (!state?.completed?.[stepId]) return "";

  if (stepId === "context-task") {
    const task1 = snap.tasks.find((t) => t.task.id === state.ids.task1Id);
    const uiSpec = snap.contexts.find((c) => c.current.id === state.ids.uiSpecId);
    const status = task1 ? task1.task.status : "recorded";
    const ver = uiSpec ? `v${uiSpec.history[0]?.version ?? 1}` : "v1";
    return `Published ui-spec (${ver}) and completed Task 1 (${status}) via TaskEngine with simulated provider output. Use View result or Copy result.`;
  }

  if (stepId === "versioning") {
    const uiSpec = snap.contexts.find((c) => c.current.id === state.ids.uiSpecId);
    const task1 = snap.tasks.find((t) => t.task.id === state.ids.task1Id);
    const staleCount = task1
      ? task1.contextRefs.filter((r) => r.stale).length
      : 0;
    const versions = uiSpec ? uiSpec.history.length : 2;
    return `ui-spec now has ${versions} versions (v1 preserved, v2 active); Task 1 shows ${staleCount} outdated reference while Task 2 uses active ui-spec v2 and api-contract v1.`;
  }

  if (stepId === "permissions") {
    const o = state.outcomes;
    const allowedCount =
      Number(o.allowedRoute?.ok === true) +
      Number(o.deniedRoute?.ok === true);
    const deniedCount =
      Number(o.allowedRoute?.ok === false) +
      Number(o.deniedRoute?.ok === false) +
      Number(o.deniedContextWrite?.ok === false);
    const auditTotal = snap.auditSnapshot?.totalRecorded ?? 0;
    return `Checked 3 operations: ${allowedCount} allowed, ${deniedCount} denied by PermissionEngine (${auditTotal} total audit decisions recorded with opaque HMAC refs).`;
  }

  if (stepId === "redundancy") {
    const dup = snap.tasks.find((t) => t.task.id === state.ids.duplicateTaskId);
    const eff = snap.efficiencySummary;
    if (dup?.task.status === "cancelled") {
      return `You cancelled the queued duplicate before invocation (cancelled without invocation: ${eff.cancelledWithoutInvocation}). Savings stay Unknown.`;
    }
    if (dup?.task.status === "succeeded") {
      return `You chose to run the duplicate anyway (executed: ${eff.executed}). UAO never blocks or skips automatically.`;
    }
    const kind = dup?.efficiencyDecision?.kind;
    if (kind === "reusable_result") {
      return `Reuse recommended on queued duplicate of Task 2 using active context (ui-spec v2, api-contract v1) — ${eff.reuseRecommended} advisory, ${eff.applied} auto-applied; still queued (not executed). Task 1 remains flagged Outdated context.`;
    }
    return `Duplicate evaluated (${eff.evaluated} evaluated, ${eff.applied} auto-applied).`;
  }

  if (stepId === "honesty") {
    const m = snap.executionMetrics;
    const eff = snap.efficiencySummary;
    return `Verified: ${eff.executed} executed, ${eff.pending} queued (not executed), ${eff.cancelledWithoutInvocation} cancelled before run, provider=${m.includesSimulations ? "Simulated" : "None"}, tokens/cost/quota/savings=Unknown.`;
  }

  return "";
}

/**
 * Runs a single demonstration step (and any uncompleted prerequisites in order)
 * directly against BrowserWorkspaceEngine.
 */
async function runValueDemoStep(stepId, workspace, state) {
  const targetIndex = VALUE_DEMO_STEPS.findIndex((s) => s.id === stepId);
  if (targetIndex < 0) {
    return { ok: false, reason: "Unknown demonstration step." };
  }

  let lastFocus = null;
  for (let i = 0; i <= targetIndex; i += 1) {
    const currentStep = VALUE_DEMO_STEPS[i];
    if (state.completed[currentStep.id] && i < targetIndex) {
      continue;
    }
    const res = await executeSingleStep(currentStep.id, workspace, state);
    if (!res.ok) return res;
    lastFocus = res.focus || lastFocus;
  }

  return { ok: true, stepId, focus: lastFocus };
}

async function executeSingleStep(stepId, workspace, state) {
  if (stepId === "context-task") {
    if (state.completed["context-task"]) {
      return {
        ok: true,
        focus: { type: "task", id: state.ids.task1Id, panel: "tasks" },
      };
    }

    const uiSpec = workspace.publishContext({
      id: "ui-spec",
      kind: "component_contract",
      title: "Settings panel layout spec",
      text: "Two-column settings layout with explicit validation error banners and keyboard focus states.",
      actorAgentId: "design",
      tags: ["ui", "settings"],
    });
    if (!uiSpec.ok) {
      return { ok: false, reason: uiSpec.reason };
    }

    const task1 = await workspace.createTask({
      description: "Define settings API contract",
      agentId: "backend",
      priority: "high",
      workEffect: "pure_query",
      contextRefs: [
        {
          scopeId: uiSpec.record.scopeId,
          contextId: uiSpec.record.id,
          version: uiSpec.record.version,
        },
      ],
      autoStart: true,
    });
    if (!task1.ok) {
      return { ok: false, reason: task1.reason };
    }

    state.ids.uiSpecId = uiSpec.record.id;
    state.ids.uiSpecV1 = uiSpec.record.version;
    state.ids.task1Id = task1.task.id;
    state.completed["context-task"] = true;
    return {
      ok: true,
      focus: { type: "task", id: task1.task.id, panel: "tasks" },
    };
  }

  if (stepId === "versioning") {
    if (state.completed.versioning) {
      return {
        ok: true,
        focus: { type: "context", id: state.ids.uiSpecId, panel: "context" },
      };
    }

    const apiContract = workspace.publishContext({
      id: "api-contract",
      kind: "component_contract",
      title: "Settings API contract",
      text: "PATCH /api/settings accepts { theme, notifications } and returns field-level validation errors.",
      actorAgentId: "backend",
      sourceTaskId: state.ids.task1Id || undefined,
      tags: ["api", "settings"],
    });
    if (!apiContract.ok) {
      return { ok: false, reason: apiContract.reason };
    }

    const uiSpecV2 = workspace.updateContext({
      contextId: state.ids.uiSpecId || "ui-spec",
      expectedVersion: state.ids.uiSpecV1 ?? 1,
      title: "Settings panel layout spec (v2)",
      text: "Updated layout spec aligned with PATCH /api/settings field-level error payload.",
      actorAgentId: "design",
    });
    if (!uiSpecV2.ok) {
      return { ok: false, reason: uiSpecV2.reason };
    }

    const task2 = await workspace.createTask({
      description: "Implement settings form validation",
      agentId: "frontend",
      priority: "normal",
      workEffect: "pure_query",
      contextRefs: [
        {
          scopeId: uiSpecV2.record.scopeId,
          contextId: uiSpecV2.record.id,
          version: uiSpecV2.record.version,
        },
        {
          scopeId: apiContract.record.scopeId,
          contextId: apiContract.record.id,
          version: apiContract.record.version,
        },
      ],
      autoStart: true,
    });
    if (!task2.ok) {
      return { ok: false, reason: task2.reason };
    }

    state.ids.apiContractId = apiContract.record.id;
    state.ids.apiContractV1 = apiContract.record.version;
    state.ids.uiSpecV2 = uiSpecV2.record.version;
    state.ids.task2Id = task2.task.id;
    state.completed.versioning = true;
    return {
      ok: true,
      focus: { type: "context", id: uiSpecV2.record.id, panel: "context" },
    };
  }

  if (stepId === "permissions") {
    if (state.completed.permissions) {
      return {
        ok: true,
        focus: { type: "activity", panel: "activity" },
      };
    }

    const allowedRoute = workspace.sendAgentMessage({
      from: "frontend",
      to: "review",
      text: "Settings form completed; ready for QA inspection.",
      category: "finding",
    });
    const deniedRoute = workspace.sendAgentMessage({
      from: "frontend",
      to: "design",
      text: "Request direct layout tweak from Designer.",
    });
    const deniedContextWrite = workspace.publishContext({
      id: "qa-override",
      kind: "technical_decision",
      title: "Unauthorized QA spec overwrite",
      text: "Attempted write from read-only Bug reviewer subject.",
      actorAgentId: "review",
    });

    state.outcomes = {
      allowedRoute,
      deniedRoute,
      deniedContextWrite,
    };
    state.completed.permissions = true;
    return {
      ok: true,
      focus: { type: "activity", panel: "activity" },
    };
  }

  if (stepId === "redundancy") {
    if (state.completed.redundancy) {
      return {
        ok: true,
        focus: {
          type: "task",
          id: state.ids.duplicateTaskId,
          panel: "efficiency",
        },
      };
    }

    const dup = await workspace.createTask({
      description: "Implement settings form validation",
      agentId: "frontend",
      priority: "normal",
      workEffect: "pure_query",
      contextRefs: [
        {
          scopeId: "workspace",
          contextId: state.ids.uiSpecId || "ui-spec",
          version: state.ids.uiSpecV2 ?? 2,
        },
        {
          scopeId: "workspace",
          contextId: state.ids.apiContractId || "api-contract",
          version: state.ids.apiContractV1 ?? 1,
        },
      ],
      autoStart: false,
    });
    if (!dup.ok) {
      return { ok: false, reason: dup.reason };
    }

    state.ids.duplicateTaskId = dup.task.id;
    state.completed.redundancy = true;
    return {
      ok: true,
      focus: { type: "task", id: dup.task.id, panel: "efficiency" },
    };
  }

  if (stepId === "honesty") {
    state.completed.honesty = true;
    return {
      ok: true,
      focus: { type: "metrics", panel: "efficiency" },
    };
  }

  return { ok: false, reason: "Unknown demonstration step." };
}

  // --- web-workbench.js ---

/**
 * Functional Public Web Edition workbench wired to the authentic browser-compatible
 * UAO core (`BrowserWorkspaceEngine` -> TaskEngine, PermissionEngine, SharedContextStore,
 * TelemetryLog, EfficiencyEngine, and PermissionAuditLog with HMAC-SHA256 opaque refs).
 */















function formatDurationMs(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Unknown";
  if (value < 1) return "<1 ms";
  if (value < 1000) return `${Math.round(value)} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

function addFact(doc, dl, label, value, valueClass = "") {
  const row = createEl(doc, "div", "fact");
  row.append(
    createEl(doc, "dt", "", label),
    createEl(doc, "dd", valueClass, value)
  );
  dl.appendChild(row);
}

function buildDefaultPositions(agents, orientation = DEFAULT_ORIENTATION) {
  return computeHierarchicalLayout(agents, { orientation });
}

const STATUS_LABEL = {
  pending: "Pending",
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
};

const STATUS_HELP = {
  pending: "Created but not started yet",
  queued: "Waiting for you to press Run",
  running: "The agent is working on it",
  succeeded: "Finished with a result",
  failed: "Finished with an error",
  cancelled: "Stopped before it finished",
};

function statusLabel(status) {
  return STATUS_LABEL[status] || status;
}

function shortText(text, max) {
  const value = String(text || "");
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function isHistoricalContextReuse(decision, contextRefs = []) {
  if (!decision || decision.kind !== "reusable_result") return false;
  if (
    Array.isArray(decision.limitations) &&
    decision.limitations.includes("superseded_context_version")
  ) {
    return true;
  }
  return Array.isArray(contextRefs) && contextRefs.some((r) => r.status === "superseded");
}

// Plain-English wording for advisory efficiency decisions (never claims anything was applied).
function explainDecision(decision, descById, ownDescription = "", contextRefs = []) {
  const candidateDesc = decision.candidateTaskId
    ? descById[decision.candidateTaskId]
    : undefined;
  const match =
    decision.candidateTaskId && candidateDesc && candidateDesc !== ownDescription
      ? ` ("${shortText(candidateDesc, 40)}")`
      : "";
  if (decision.kind === "reusable_result") {
    if (isHistoricalContextReuse(decision, contextRefs)) {
      return {
        title: "Reuse recommended (historical context)",
        body: `An identical read-only task already succeeded on the same superseded historical context version${match}. This advisory match applies only to that pinned historical version—not to current context. Nothing was skipped automatically; cancel, run, or start a new task with the current context version.`,
      };
    }
    return {
      title: "Reuse recommended",
      body: `An identical read-only task already succeeded with matching current context${match}. Reusing its result would avoid repeating the work. Nothing was skipped automatically; you decide whether to run or cancel this one.`,
    };
  }
  if (decision.kind === "in_flight_equivalent") {
    return {
      title: "Already in progress",
      body: `An equivalent task is already running or queued${match}. Waiting for it would avoid duplicate work. Nothing was changed automatically.`,
    };
  }
  if (decision.kind === "potential_duplicate") {
    return {
      title: "Possible duplicate",
      body: `This looks like work that already exists${match}. Check whether it is still needed. Nothing was merged or skipped automatically.`,
    };
  }
  return {
    title: "No recommendation",
    body: "UAO found no safe reason to reuse earlier work for this task.",
  };
}

class BrowserWorkbenchApp {
  /**
   * @param {{
   *   root: Document | HTMLElement,
   *   preset?: "example" | "empty",
   *   providerDelayMs?: number,
   *   requestFrame?: (cb: (ts: number) => void) => number,
   *   cancelFrame?: (id: number) => void,
   *   reducedMotion?: () => boolean,
   * }} options
   */
  constructor(options) {
    this._root = options.root;
    this._doc = options.root.ownerDocument || options.root;
    this._reducedMotion =
      options.reducedMotion ||
      (() =>
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    this._activeWorkbenchTab = "tasks";
    this._activeNetworkTab = "graph";
    this._filterMode = "all";
    this._activityFilter = "all";
    this._selection = { type: "none" };
    this._zoom = 1;
    this._feedback = { tone: "", text: "" };
    this._busyForm = false;
    this._creating = false;
    this._duplicating = false;
    this._inspectorOriginTaskId = null;
    this._preferredAgent = null;
    this._editingContextId = null;
    this._ctxEditDraft = "";
    this._effOpen = { metrics: false, audit: false };
    this._tour = { kind: "welcome", hidden: false, flags: {} };
    this._demoState = null;
    this._pendingDemoConfirm = false;
    this._inTransitById = new Map();
    this._recentConnections = new Map();
    this._connectionStats = new Map();

    this._engineOptions = {
      preset: options.preset || "example",
      providerDelayMs:
        typeof options.providerDelayMs === "number"
          ? options.providerDelayMs
          : 900,
      onTransit: (transit) => this._enqueueTransit(transit),
    };
    this._refs = this._queryRefs();
    const reportStorage = workspaceMenu(this._doc, this._refs.resetBtn, {
      encode: () => this._encode(),
      decode: raw => decodeWorkspace(raw, this._engineOptions),
      replace: candidate => this._replaceWorkspace(candidate),
      resetLayout: () => this.resetPanelLayout(),
    });
    this._storage = new WorkspaceStorage(options.browser ?? this._doc.defaultView, reportStorage);
    const restored = this._storage.load(this._engineOptions);
    this.workspace = restored?.engine ?? new BrowserWorkspaceEngine(this._engineOptions);
    this._tour.hidden = restored?.guideHidden ?? false;
    this._zoom = restored?.zoom ?? 1;
    this._orientation = restored?.orientation ?? DEFAULT_ORIENTATION;
    this._restoredCamera = restored?.camera ?? null;
    this._initialized = false;

    const initialSnap = this.workspace.getSnapshot();
    this._snapshot = initialSnap;
    this._layoutsByOrientation = this._initOrientationLayouts(
      initialSnap.agents,
      restored?.layouts,
      restored?.positions,
      this._orientation
    );
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._bindWorkspace(initialSnap);
    this._configureHeaderAndChrome();
    this._buildWorkbenchDeck();
    if (this._doc.defaultView) {
      this._layout = mountWorkspaceLayout(
        this._doc,
        this._refs,
        this._wbTabBtns,
        this._guideToggleBtn,
        restore => {
          this._dismissInspector(restore);
        },
        {
          storage: (options.browser ?? this._doc.defaultView)?.localStorage,
          onWorkbenchPanelActivated: (panelId) => {
            this._activeWorkbenchTab = panelId;
            const snap = this._snap();
            if (panelId === "efficiency") {
              this._maybeMarkEfficiencyReviewed(snap);
            }
            this._renderWorkbench(snap);
            this._renderGuide(snap);
          },
          onPermissionsVisible: () => {
            if (this.matrixView) {
              this.matrixView.render({
                policyStore: this.policyStore,
                snapshot: this._toViewSnapshot(this._snap()),
              });
            }
          },
          onLayoutReset: () => {
            this._setFeedback(
              "Panel layout reset to default. Agents, tasks, permissions, shared context, and graph positions were kept.",
              "info"
            );
          },
        }
      );
    }
    this._initViews(options, initialSnap);
    this._bindControls();

    this._applyInitialCamera(initialSnap, Boolean(restored));
    this._syncOrientationControls();
    this._syncZoomLabel();
    this._renderAll(initialSnap);
    this._initialized = true;
  }

  _initOrientationLayouts(agents, restoredLayouts, restoredPositions, activeOrientation) {
    const map = {};
    if (restoredLayouts && typeof restoredLayouts === "object") {
      for (const orient of VALID_ORIENTATIONS) {
        if (restoredLayouts[orient]) {
          map[orient] = Object.fromEntries(
            Object.entries(restoredLayouts[orient]).map(([id, p]) => [id, { x: p.x, y: p.y }])
          );
        }
      }
    }
    if (restoredPositions) {
      map[activeOrientation] = {
        ...(map[activeOrientation] || {}),
        ...Object.fromEntries(
          Object.entries(restoredPositions).map(([id, p]) => [id, { x: p.x, y: p.y }])
        ),
      };
    }
    if (!map[activeOrientation]) {
      map[activeOrientation] = buildDefaultPositions(agents, activeOrientation);
    } else {
      for (const ag of agents) {
        if (!map[activeOrientation][ag.id]) {
          map[activeOrientation][ag.id] = availablePosition(
            ag,
            map[activeOrientation],
            agents,
            activeOrientation
          );
        }
      }
    }
    return map;
  }

  _applyInitialCamera(snap, hasRestoredRecord) {
    if (this._restoredCamera) {
      this.graphView.setCamera(this._restoredCamera, { notify: false });
      this._zoom = this.graphView.getZoom();
      this._restoredCamera = null;
      return;
    }
    const vp = this.graphView._measureViewport();
    const fit = computeFitCamera(snap.agents, this._nodePositions, vp.width, vp.height, {
      maxFitZoom: 1,
    });
    if (hasRestoredRecord && this._zoom !== 1) {
      const visibleW = vp.width / this._zoom;
      const visibleH = vp.height / this._zoom;
      const centerX = fit.x + (vp.width / fit.zoom) / 2;
      const centerY = fit.y + (vp.height / fit.zoom) / 2;
      this.graphView.setCamera(
        { x: centerX - visibleW / 2, y: centerY - visibleH / 2, zoom: this._zoom },
        { notify: false }
      );
      this._zoom = this.graphView.getZoom();
      return;
    }
    this.graphView.setCamera(fit, { notify: false });
    this._zoom = this.graphView.getZoom();
  }

  _dismissInspector(restore = false) {
    this._selection = { type: "none" };
    const snap = this._snap();
    this._renderGraph(snap);
    this._renderWorkbench(snap);
    this._layout?.hideInspector(restore);
    this._renderGuide(snap);
  }

  // Reuse the latest engine-pushed snapshot so pure UI renders do not trigger
  // redundant read-authorization checks and inflate the permission audit log.
  _snap() {
    return this._snapshot ?? (this._snapshot = this.workspace.getSnapshot());
  }

  _bindWorkspace(snap) {
    this._unsubWorkspace?.();
    this._unsubPolicy?.();
    this.policyStore = new PolicyStore({
      agentIds: snap.agents.map(a => a.id),
      initialRoutes: snap.directedRoutes,
      simulated: false,
    });
    this._unsubWorkspace = this.workspace.subscribe(next => this._onWorkspaceSnapshot(next));
    this._unsubPolicy = this.policyStore.subscribe(() => this._renderAll(this._snap()));
  }

  _byId(id) {
    return this._root.getElementById
      ? this._root.getElementById(id)
      : this._root.querySelector(`#${id}`);
  }

  _queryRefs() {
    return {
      mainEl: this._root.querySelector("main"),
      workspaceEl: this._root.querySelector(".workspace"),
      brandHomeBtn: this._byId("brandHomeBtn"),
      workspaceLabel: this._byId("workspaceLabel"),
      modeIndicator: this._byId("modeIndicator"),
      modeDot: this._byId("modeDot"),
      modeLabel: this._byId("modeLabel"),
      runObjective: this._byId("runObjective"),
      runLabel: this._byId("runLabel"),
      speedControlsEl: this._byId("speedControls"),
      editConnectionsBtn: this._byId("editConnections"),
      resetBtn: this._byId("reset"),
      stepBtn: this._byId("step"),
      playBtn: this._byId("play"),
      activeOnlyInput: this._byId("activeOnly"),
      recentOnlyInput: this._byId("recentOnly"),
      orientationControlsEl: this._byId("orientationControls"),
      layoutLRBtn: this._byId("layoutLR"),
      layoutTBBtn: this._byId("layoutTB"),
      zoomOutBtn: this._byId("zoomOut"),
      zoomInBtn: this._byId("zoomIn"),
      zoomResetBtn: this._byId("zoomReset"),
      fitViewBtn: this._byId("fitView"),
      resetLayoutBtn: this._byId("resetLayout"),
      graphTab: this._byId("graphTab"),
      matrixTab: this._byId("matrixTab"),
      graphViewEl: this._byId("graphView"),
      matrixViewEl: this._byId("matrixView"),
      matrixToolbarEl: this._byId("matrixToolbar"),
      matrixTableEl: this._byId("matrixTable"),
      svgEl: this._byId("network"),
      edgesLayerEl: this._byId("edges"),
      messagesLayerEl: this._byId("messages"),
      nodesLayerEl: this._byId("nodes"),
      inspectTypeEl: this._byId("inspectType"),
      inspectorBodyEl: this._byId("inspector"),
      eventListEl: this._byId("eventList"),
      eventCountEl: this._byId("eventCount"),
      activityFiltersEl: this._byId("activityFilters"),
      summaryModeEl: this._byId("summaryMode"),
      summaryBodyEl: this._root.querySelector(".summary-body"),
      footerStatusEl: this._byId("footerStatus"),
      footerPolicyEl: this._byId("footerPolicy"),
    };
  }

  _configureHeaderAndChrome() {
    // Hide playback speed controls (tasks execute on real browser timing, not playback loops).
    if (this._refs.speedControlsEl) {
      this._refs.speedControlsEl.classList.add("hidden");
    }

    // The two starting choices live in the guide; the header keeps everyday actions only.
    this._refs.playBtn.classList.add("hidden");
    this._refs.stepBtn.classList.add("hidden");
    this._refs.playBtn.title =
      "Load the example team and start the guided tour";
    this._refs.stepBtn.title =
      "Clear the team to the Orchestrator only and build your own agents and tasks";

    this._refs.editConnectionsBtn.title = "";
    this._refs.orientationControlsEl?.classList.remove("hidden");
    this._refs.fitViewBtn?.classList.remove("hidden");
    this._refs.resetLayoutBtn.classList.remove("hidden");
    this._refs.resetLayoutBtn.textContent = "Auto-arrange";
    this._refs.resetLayoutBtn.title = "Auto-arrange agents in the current layout orientation";
    this._refs.resetLayoutBtn.setAttribute("aria-label", "Auto-arrange agents in current orientation");
    this._guideToggleBtn = createEl(this._doc, "button", "toggle-btn", "Guide");
    this._guideToggleBtn.type = "button";
    this._guideToggleBtn.id = "guideToggle";
    this._guideToggleBtn.title = "Show or hide the getting-started guide";
    this._guideToggleBtn.setAttribute("aria-pressed", "true");
    this._guideToggleBtn.addEventListener("click", () => {
      this._tour.hidden = !this._tour.hidden;
      this._save();
      this._renderGuide(this._snap());
    });
    this._refs.editConnectionsBtn.parentNode.insertBefore(this._guideToggleBtn, this._refs.editConnectionsBtn);
  }

  _buildWorkbenchDeck() {
    const panel = createEl(this._doc, "section", "panel workbench-panel");
    panel.id = "webWorkbenchPanel";
    panel.setAttribute("aria-label", "Interactive browser orchestration workbench");

    const head = createEl(this._doc, "div", "panel-head workbench-head");
    const tabsWrap = createEl(this._doc, "div", "tabs");
    this._wbTabBtns = {};
    const tabDefs = [
      { id: "tasks", label: "Tasks" },
      { id: "agents", label: "Agents" },
      { id: "context", label: "Shared context" },
      { id: "efficiency", label: "Efficiency" },
    ];
    for (const def of tabDefs) {
      const btn = createEl(this._doc, "button", "", def.label);
      btn.type = "button";
      btn.id = `wbTab-${def.id}`;
      btn.setAttribute("aria-controls", "wbPane-" + def.id);
      btn.setAttribute("data-wb-tab", def.id);
      btn.setAttribute("aria-pressed", String(def.id === this._activeWorkbenchTab));
      btn.addEventListener("click", () => {
        this._activeWorkbenchTab = def.id;
        this._layout?.showPanel(def.id);
        const snap = this._snap();
        if (def.id === "efficiency") {
          this._maybeMarkEfficiencyReviewed(snap);
        }
        this._renderWorkbench(snap);
        this._renderGuide(snap);
      });
      this._wbTabBtns[def.id] = btn;
      tabsWrap.appendChild(btn);
    }

    this._helpButton = createEl(this._doc, "button", "context-help", "?");
    this._helpButton.type = "button";
    head.append(tabsWrap, this._helpButton);
    this._bindHelp();
    panel.appendChild(head);

    this._feedbackEl = createEl(this._doc, "div", "workbench-feedback hidden");
    this._feedbackEl.id = "wbFeedback";
    this._feedbackEl.setAttribute("role", "status");
    this._feedbackEl.setAttribute("aria-live", "polite");
    panel.appendChild(this._feedbackEl);

    const body = createEl(this._doc, "div", "workbench-body");

    // --- Tab 1: Tasks ---
    this._tasksPane = createEl(this._doc, "div", "workbench-pane");
    this._tasksPane.id = "wbPane-tasks";

    const taskForm = createEl(this._doc, "form", "wb-form");
    taskForm.id = "wbTaskForm";

    const descField = createEl(this._doc, "label", "local-field");
    descField.appendChild(createEl(this._doc, "span", "small muted", "Task description"));
    this._taskDescInput = createEl(this._doc, "textarea");
    this._taskDescInput.rows = 2;
    this._taskDescInput.id = "wbTaskDescription";
    this._taskDescInput.maxLength = 500;
    this._taskDescInput.placeholder = "e.g. Summarize the form requirements";
    descField.appendChild(this._taskDescInput);

    const agentField = createEl(this._doc, "label", "local-field");
    agentField.appendChild(createEl(this._doc, "span", "small muted", "Assign to agent"));
    this._taskAgentSelect = createEl(this._doc, "select");
    this._taskAgentSelect.id = "wbTaskAgent";
    agentField.appendChild(this._taskAgentSelect);

    this._taskCtxField = createEl(this._doc, "label", "local-field hidden");
    this._taskCtxField.appendChild(
      createEl(this._doc, "span", "small muted", "Shared context (optional)")
    );
    this._taskCtxRefSelect = createEl(this._doc, "select");
    this._taskCtxRefSelect.id = "wbTaskContextRef";
    this._taskCtxRefSelect.addEventListener("change", () => this._renderGuide(this._snap()));
    this._taskCtxField.appendChild(this._taskCtxRefSelect);

    const taskActions = createEl(this._doc, "div", "local-form-actions");
    this._runTaskBtn = createEl(this._doc, "button", "primary", "Run task");
    this._runTaskBtn.type = "submit";
    this._runTaskBtn.id = "wbCreateAndRunBtn";
    this._queueTaskBtn = createEl(this._doc, "button", "", "Queue for later");
    this._queueTaskBtn.type = "button";
    this._queueTaskBtn.id = "wbQueueTaskBtn";
    this._queueTaskBtn.setAttribute("data-help", "Queued tasks wait for Run. Only one task can run at a time.");
    this._taskCtxRefSelect.setAttribute("data-help", "Each task keeps the chosen version, even after an edit.");
    this._queueTaskBtn.addEventListener("click", () => {
      void this._handleCreateTask(false);
    });
    taskActions.append(this._runTaskBtn, this._queueTaskBtn);

    const taskOptions = createEl(this._doc, "details", "wb-options");
    taskOptions.appendChild(createEl(this._doc, "summary", "", "More options"));
    const optionsRow = createEl(this._doc, "div", "wb-options-row");

    const priorityField = createEl(this._doc, "label", "local-field");
    priorityField.appendChild(createEl(this._doc, "span", "small muted", "Priority"));
    this._taskPrioritySelect = createEl(this._doc, "select");
    this._taskPrioritySelect.id = "wbTaskPriority";
    for (const [val, label] of [
      ["normal", "Normal"],
      ["high", "High"],
      ["low", "Low"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._taskPrioritySelect.appendChild(opt);
    }
    priorityField.appendChild(this._taskPrioritySelect);

    const effectField = createEl(this._doc, "label", "local-field");
    effectField.appendChild(createEl(this._doc, "span", "small muted", "Task type"));
    this._taskEffectSelect = createEl(this._doc, "select");
    this._taskEffectSelect.id = "wbTaskEffect";
    this._taskEffectSelect.addEventListener("change", () =>
      this._renderGuide(this._snap())
    );
    for (const [val, label] of [
      ["pure_query", "Read-only query (result can be reused)"],
      ["mutates_state", "Changes state (never reused)"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._taskEffectSelect.appendChild(opt);
    }
    effectField.appendChild(this._taskEffectSelect);
    optionsRow.append(priorityField, effectField);
    taskOptions.appendChild(optionsRow);

    taskForm.append(
      createEl(this._doc, "h3", "wb-section", "New task"),
      descField,
      agentField,
      this._taskCtxField,
      taskActions,
      taskOptions
    );
    taskForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      void this._handleCreateTask(true);
    });

    this._taskHintEl = createEl(this._doc, "p", "small muted workbench-hint");

    this._taskListEl = createEl(this._doc, "div", "local-task-list");
    this._taskListEl.id = "wbTaskList";

    this._taskListHeadEl = createEl(this._doc, "h3", "wb-section", "Tasks");
    this._tasksPane.append(taskForm, this._taskHintEl, this._taskListHeadEl, this._taskListEl);

    // --- Tab 2: Agents ---
    this._agentsPane = createEl(this._doc, "div", "workbench-pane hidden");
    this._agentsPane.id = "wbPane-agents";

    const agentForm = createEl(this._doc, "form", "wb-form wb-form-agent");
    agentForm.id = "wbAgentForm";

    const nameField = createEl(this._doc, "label", "local-field");
    nameField.appendChild(createEl(this._doc, "span", "small muted", "Agent name"));
    this._agentNameInput = createEl(this._doc, "input");
    this._agentNameInput.type = "text";
    this._agentNameInput.id = "wbAgentName";
    this._agentNameInput.maxLength = 40;
    this._agentNameInput.placeholder = "e.g. Security Auditor";
    nameField.appendChild(this._agentNameInput);

    const roleField = createEl(this._doc, "label", "local-field");
    roleField.appendChild(createEl(this._doc, "span", "small muted", "Role (optional)"));
    this._agentRoleInput = createEl(this._doc, "input");
    this._agentRoleInput.type = "text";
    this._agentRoleInput.id = "wbAgentRole";
    this._agentRoleInput.maxLength = 48;
    this._agentRoleInput.placeholder = "e.g. Static security review";
    roleField.appendChild(this._agentRoleInput);

    const addAgentActions = createEl(this._doc, "div", "local-form-actions");
    this._addAgentBtn = createEl(this._doc, "button", "primary", "Add agent");
    this._addAgentBtn.type = "submit";
    this._addAgentBtn.id = "wbAddAgentBtn";
    addAgentActions.appendChild(this._addAgentBtn);

    const agentOptions = createEl(this._doc, "details", "wb-options");
    agentOptions.appendChild(createEl(this._doc, "summary", "", "Advanced settings"));
    const agentOptionsRow = createEl(this._doc, "div", "wb-options-row");

    const iconField = createEl(this._doc, "label", "local-field");
    iconField.appendChild(createEl(this._doc, "span", "small muted", "Icon"));
    this._agentIconSelect = createEl(this._doc, "select");
    this._agentIconSelect.id = "wbAgentIcon";
    for (const [val, label] of [
      ["code", "Code"],
      ["design", "Design"],
      ["database", "Data / API"],
      ["check", "QA / Audit"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._agentIconSelect.appendChild(opt);
    }
    iconField.appendChild(this._agentIconSelect);

    const ctxPolicyField = createEl(this._doc, "label", "local-field");
    ctxPolicyField.appendChild(
      createEl(this._doc, "span", "small muted", "Shared context access")
    );
    this._agentPolicySelect = createEl(this._doc, "select");
    this._agentPolicySelect.id = "wbAgentContextPolicy";
    for (const [val, label] of [
      ["readwrite", "Read and publish its own"],
      ["readonly", "Read only (publishing is denied)"],
    ]) {
      const opt = createEl(this._doc, "option", "", label);
      opt.value = val;
      this._agentPolicySelect.appendChild(opt);
    }
    ctxPolicyField.appendChild(this._agentPolicySelect);
    agentOptionsRow.append(iconField, ctxPolicyField);
    agentOptions.appendChild(agentOptionsRow);

    agentForm.append(nameField, roleField, addAgentActions, agentOptions);
    agentForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      this._handleAddAgent();
    });

    this._agentListEl = createEl(this._doc, "div", "workbench-grid-list");
    this._agentListEl.id = "wbAgentList";

    this._agentsPane.append(agentForm, this._agentListEl);

    // --- Tab 3: Shared Context ---
    this._contextPane = createEl(this._doc, "div", "workbench-pane hidden");
    this._contextPane.id = "wbPane-context";

    const ctxForm = createEl(this._doc, "form", "wb-form wb-form-context");
    ctxForm.id = "wbContextForm";

    const titleField = createEl(this._doc, "label", "local-field");
    titleField.appendChild(createEl(this._doc, "span", "small muted", "Title"));
    this._ctxTitleInput = createEl(this._doc, "input");
    this._ctxTitleInput.type = "text";
    this._ctxTitleInput.id = "wbContextTitle";
    this._ctxTitleInput.maxLength = 120;
    this._ctxTitleInput.placeholder = "e.g. API contract";
    titleField.appendChild(this._ctxTitleInput);

    const textField = createEl(this._doc, "label", "local-field");
    textField.appendChild(createEl(this._doc, "span", "small muted", "Content"));
    this._ctxTextInput = createEl(this._doc, "textarea");
    this._ctxTextInput.rows = 3;
    this._ctxTextInput.id = "wbContextText";
    this._ctxTextInput.maxLength = 1000;
    this._ctxTextInput.placeholder = "A fact, decision or requirement agents should share";
    textField.appendChild(this._ctxTextInput);

    const ctxActions = createEl(this._doc, "div", "local-form-actions");
    this._publishCtxBtn = createEl(this._doc, "button", "primary", "Add context");
    this._publishCtxBtn.type = "submit";
    this._publishCtxBtn.id = "wbPublishContextBtn";
    ctxActions.appendChild(this._publishCtxBtn);

    const ctxOptions = createEl(this._doc, "details", "wb-options");
    ctxOptions.appendChild(createEl(this._doc, "summary", "", "Advanced settings"));
    const ctxOptionsRow = createEl(this._doc, "div", "wb-options-row");

    const actorField = createEl(this._doc, "label", "local-field");
    actorField.appendChild(createEl(this._doc, "span", "small muted", "Add as"));
    this._ctxActorSelect = createEl(this._doc, "select");
    this._ctxActorSelect.id = "wbContextActor";
    actorField.appendChild(this._ctxActorSelect);

    const kindField = createEl(this._doc, "label", "local-field");
    kindField.appendChild(createEl(this._doc, "span", "small muted", "Kind"));
    this._ctxKindSelect = createEl(this._doc, "select");
    this._ctxKindSelect.id = "wbContextKind";
    for (const kind of [
      "technical_decision",
      "requirement",
      "component_contract",
      "finding",
      "constraint",
    ]) {
      const opt = createEl(this._doc, "option", "", kind.replace(/_/g, " "));
      opt.value = kind;
      this._ctxKindSelect.appendChild(opt);
    }
    kindField.appendChild(this._ctxKindSelect);
    ctxOptionsRow.append(actorField, kindField);
    ctxOptions.appendChild(ctxOptionsRow);

    ctxForm.append(titleField, textField, ctxActions, ctxOptions);
    ctxForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      this._handlePublishContext();
    });

    const ctxHint = createEl(
      this._doc,
      "p",
      "small muted workbench-hint",
      "Shared context is versioned notes that agents can read. Attach one to a task so the task records which version it used."
    );

    this._contextListEl = createEl(this._doc, "div", "workbench-grid-list");
    this._contextListEl.id = "wbContextList";

    this._contextPane.append(ctxForm, ctxHint, this._contextListEl);

    // --- Tab 4: Efficiency & Audit ---
    this._efficiencyPane = createEl(this._doc, "div", "workbench-pane hidden");
    this._efficiencyPane.id = "wbPane-efficiency";

    body.append(
      this._tasksPane,
      this._agentsPane,
      this._contextPane,
      this._efficiencyPane
    );
    panel.appendChild(body);

    const graph = this._refs.workspaceEl.querySelector(".network-panel");
    this._refs.workspaceEl.insertBefore(panel, graph);
    this._buildGuide();
  }

  _initViews(options, initialSnap) {
    this.graphView = new GraphView({
      svgEl: this._refs.svgEl,
      webCanvas: true,
      edgesLayerEl: this._refs.edgesLayerEl,
      nodesLayerEl: this._refs.nodesLayerEl,
      agents: initialSnap.agents,
      nodePositions: this._nodePositions,
      camera: this._restoredCamera || { x: 0, y: 0, zoom: this._zoom },
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onBackgroundClick: () => {
        if (this._layout?.inspecting) this._dismissInspector(false);
      },
      onCameraChange: (cam) => {
        this._zoom = cam.zoom;
        this._syncZoomLabel();
      },
      onCameraChangeEnd: () => {
        if (this._initialized) this._save();
      },
      onNodeMoveEnd: () => this._save(),
      onNodeMove: (agentId, pos) => {
        this._nodePositions[agentId] = pos;
        this._layoutsByOrientation[this._orientation] = this._nodePositions;
        this._renderGraph(this._snap());
        this.animator.refreshGeometry();
      },
    });

    this.animator = new MessageAnimator({
      layerEl: this._refs.messagesLayerEl,
      documentObj: this._doc,
      getRouteGeometry: (connId) => this.graphView.getRouteGeometry(connId),
      onMessageComplete: (msgId) => {
        const entry = this._inTransitById.get(msgId);
        this._inTransitById.delete(msgId);
        if (entry) {
          const stillAllowed = this.policyStore.canSend(entry.from, entry.to);
          const stats = this._connectionStats.get(entry.connectionId) || {
            delivered: 0,
            inTransit: 0,
            lastEventText: null,
          };
          if (stillAllowed) {
            stats.delivered += 1;
            stats.lastEventText = entry.text;
          }
          stats.inTransit = Math.max(0, stats.inTransit - 1);
          this._connectionStats.set(entry.connectionId, stats);
          this._recentConnections.set(entry.connectionId, Date.now());
          this._renderGraph(this._snap());
        }
      },
      requestFrame: options.requestFrame,
      cancelFrame: options.cancelFrame,
      reducedMotion: this._reducedMotion,
    });

    this.inspectorView = new InspectorView({
      bodyEl: this._refs.inspectorBodyEl,
      typeLabelEl: this._refs.inspectTypeEl,
      agents: initialSnap.agents,
      hideSimulatedLifecycle: true,
      permissionNoteText:
        "In-browser policy enforcement via PermissionEngine (client-side session model, not a host security boundary). Provider output is simulated.",
      onSelectAgent: (id) => this.select("agent", id),
      onSelectConnection: (id) => this.select("connection", id),
      onOpenAddConnection: (seedAgentId) =>
        this.openAddConnection(seedAgentId),
      onStageRoute: (from, to, allowed) =>
        this.policyStore.stageRoute(from, to, allowed),
      onApplyPending: () => this.applyPolicyChanges(),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
      onRemoveAgent: (agentId) => this._handleRemoveAgent(agentId),
      onTestRoute: (from, to) => this._handleTestRoute(from, to),
    });

    this.matrixView = new MatrixView({
      containerEl: this._refs.matrixTableEl,
      toolbarEl: this._refs.matrixToolbarEl,
      agents: initialSnap.agents,
      onToggleCell: (from, to, nextAllowed) =>
        this.policyStore.stageRoute(from, to, nextAllowed),
      onInspectPair: (connId) => this.select("connection", connId),
      onApplyPending: () => this.applyPolicyChanges(),
      onCancelPending: () => this.cancelPolicyChanges(),
      onResetPermissions: () => this.resetPermissionsToDefaults(),
    });

    this.activityView = new ActivityView({
      listEl: this._refs.eventListEl,
      countEl: this._refs.eventCountEl,
      filtersEl: this._refs.activityFiltersEl,
      agents: initialSnap.agents,
      onSelectEvent: (eventId) => this.select("event", eventId),
      onFilterChange: (filter) => {
        this._activityFilter = filter;
        this._renderActivity(this._snap());
      },
    });
  }

  _bindControls() {
    this._refs.playBtn.addEventListener("click", () => {
      void this.runExampleWorkflow();
    });

    this._refs.stepBtn.addEventListener("click", () => {
      this.startEmptyWorkspace();
    });

    this._refs.editConnectionsBtn.addEventListener("click", () => {
      if (this._selection.type === "add_connection" && this._layout?.inspecting) {
        this._byId("closeInspector").click();
      } else {
        const seed = this._selection.type === "agent" ? this._selection.id : null;
        this._openConnections(seed);
      }
    });

    this._refs.brandHomeBtn?.addEventListener("click", () => {
      this.returnToGraphWorkspace();
    });

    this._refs.graphTab.addEventListener("click", () => this.setNetworkTab("graph"));
    this._refs.matrixTab.addEventListener("click", () => this.setNetworkTab("matrix"));

    this._refs.layoutLRBtn?.addEventListener("click", () => this.setLayoutOrientation("lr"));
    this._refs.layoutTBBtn?.addEventListener("click", () => this.setLayoutOrientation("tb"));

    this._refs.activeOnlyInput.addEventListener("change", () => {
      this._filterMode = this._refs.activeOnlyInput.checked ? "active" : "all";
      if (this._filterMode === "active") this._refs.recentOnlyInput.checked = false;
      this._renderGraph(this._snap());
    });

    this._refs.recentOnlyInput.addEventListener("change", () => {
      this._filterMode = this._refs.recentOnlyInput.checked ? "recent" : "all";
      if (this._filterMode === "recent") this._refs.activeOnlyInput.checked = false;
      this._renderGraph(this._snap());
    });

    this._refs.zoomOutBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom - 0.15);
      this._syncZoomLabel();
      this._save();
    });

    this._refs.zoomInBtn.addEventListener("click", () => {
      this._zoom = this.graphView.setZoom(this._zoom + 0.15);
      this._syncZoomLabel();
      this._save();
    });

    this._refs.zoomResetBtn.addEventListener("click", () => {
      this._zoom = this.graphView.resetZoom();
      this._syncZoomLabel();
      this._save();
    });

    this._refs.fitViewBtn?.addEventListener("click", () => {
      this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
      this._syncZoomLabel();
      this._save();
    });

    this._refs.resetLayoutBtn.addEventListener("click", () => {
      this.autoArrangeLayout();
    });
  }

  _bindHelp() {
    const tip = createEl(this._doc, "div", "wb-tooltip");
    tip.id = "workbenchTip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    this._doc.body.appendChild(tip);
    const root = this._doc.body;
    const controller = this._doc.defaultView ? new AbortController() : null;
    const listen = (event, handler) => root.addEventListener(event, handler, { signal: controller?.signal });
    let timer, owner, last = -Infinity;
    const hide = () => {
      clearTimeout(timer);
      if (!tip.hidden) last = Date.now();
      tip.hidden = true;
      if (owner?.getAttribute("aria-describedby") === tip.id) owner.removeAttribute("aria-describedby");
      owner = null;
    };
    const show = (button, immediate = false) => {
      hide();
      owner = button;
      const display = () => {
        if (!button.isConnected || !button.getClientRects().length) return;
        tip.textContent = button.dataset.help;
        if (!button.hasAttribute("aria-description")) button.setAttribute("aria-describedby", tip.id);
        tip.hidden = false;
        const rect = button.getBoundingClientRect();
        const width = this._doc.documentElement.clientWidth;
        tip.style.left = Math.max(8, Math.min(rect.left, width - tip.offsetWidth - 8)) + "px";
        tip.style.top = (rect.bottom + tip.offsetHeight + 12 < innerHeight
          ? rect.bottom + 6 : Math.max(6, rect.top - tip.offsetHeight - 6)) + "px";
      };
      if (immediate) display();
      else timer = setTimeout(display, Date.now() - last < 400 ? 90 : 600);
    };
    for (const event of ["pointerover", "focusin"]) {
      listen(event, e => {
        const button = e.target.closest("[data-help]");
        if (button && owner !== button && e.pointerType !== "touch") show(button);
      });
    }
    for (const event of ["pointerout", "focusout"]) {
      listen(event, e => {
        if (owner?.contains(e.target) && !owner.contains(e.relatedTarget)) hide();
      });
    }
    listen("click", e => {
      if (e.target.classList.contains("context-help")) show(e.target, true);
      else hide();
    });
    listen("keydown", e => {
      if (e.key === "Escape" && !tip.hidden) {
        e.preventDefault();
        hide();
      }
    });
    this._doc.defaultView?.addEventListener("resize", hide, { signal: controller?.signal });
    this._doc.addEventListener?.("scroll", () => {
      if (!tip.hidden || owner !== this._doc.activeElement) hide();
    }, { capture: true, signal: controller?.signal });
    this._disposeHelp = () => {
      controller?.abort();
      hide();
      tip.parentNode?.removeChild(tip);
    };
  }

  _failure(res, operation) {
    const reason = res.reason || "";
    let message = "Check the current selection and try again.";
    if (/^Context (title|content) cannot/.test(reason)) message = "Fill in both Title and Content, then press Add context.";
    else if (/^Context /.test(reason)) message = "Check Shared context and attach an active version to a new task.";
    else if (/^Workspace supports/.test(reason)) message = "The eight-agent limit includes the Orchestrator. Use an existing worker or remove an unused one.";
    else if (/^Select an active agent/.test(reason)) message = "The original agent is unavailable. Create a new task with an active agent.";
    else if (/busy|in progress|running task/.test(reason)) message = "Wait for the running task to finish or cancel it first.";
    else if (/^Task |^Workspace was reset/.test(reason)) message = "Check Tasks. Only a queued task can be started. Create a new task if needed.";
    this._setFeedback(operation + " failed. " + message, "bad", null,
      "Browser workspace / " + operation + (res.denied ? " / permission denied" : " / request rejected"));
  }

  // Optional `action` ({ label, run, id? } or array of actions) renders buttons next to the message.
  _setFeedback(text, tone = "info", action = null, diagnostic = "") {
    this._feedback = { text: text || "", tone };
    if (!this._feedbackEl) return;
    this._feedbackEl.replaceChildren();
    this._feedbackEl.scrollTop = 0;
    if (!text) {
      this._feedbackEl.classList.add("hidden");
      this._feedbackEl.setAttribute("data-tone", "");
      return;
    }
    this._feedbackEl.classList.remove("hidden");
    this._feedbackEl.setAttribute("data-tone", tone);
    this._feedbackEl.appendChild(createEl(this._doc, "span", "wb-feedback-text", text));
    if (diagnostic) {
      const details = createEl(this._doc, "details");
      details.append(createEl(this._doc, "summary", "", "Technical details"),
        createEl(this._doc, "code", "", diagnostic));
      this._feedbackEl.appendChild(details);
    }
    const actions = Array.isArray(action) ? action : action ? [action] : [];
    actions.forEach((item, index) => {
      if (!item) return;
      const btn = createEl(this._doc, "button", "wb-feedback-action", item.label);
      btn.id = item.id || (index === 0 ? "feedbackAction" : `feedbackAction${index}`);
      btn.type = "button";
      btn.addEventListener("click", item.run);
      this._feedbackEl.appendChild(btn);
    });
    const close = createEl(this._doc, "button", "btn-quiet wb-feedback-close", "Dismiss");
    close.type = "button";
    close.addEventListener("click", () => this._setFeedback(""));
    this._feedbackEl.appendChild(close);
    if (tone === "bad") this._feedbackEl.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }

  async _copyTaskOutput(taskId, output) {
    const ok = await copyTextToClipboard(this._doc, output);
    if (ok) {
      this._setFeedback("Result copied to clipboard.", "good", {
        label: "View result",
        run: () => this._openTaskResult(taskId),
      });
      return true;
    }
    this._setFeedback(
      "Clipboard unavailable. Result opened in the Inspector for manual copying.",
      "warn",
      { label: "View result", run: () => this._openTaskResult(taskId) }
    );
    this._openTaskResult(taskId, { keepTab: true });
    this._taskResultCopyControl?.showManualFallback();
    return false;
  }

  _enqueueTransit(transit) {
    const conn = this.policyStore.resolveAuthorizedConnection(
      transit.from,
      transit.to
    );
    if (!conn) return;
    const stats = this._connectionStats.get(conn.id) || {
      delivered: 0,
      inTransit: 0,
      lastEventText: null,
    };
    stats.inTransit += 1;
    this._connectionStats.set(conn.id, stats);
    this._recentConnections.set(conn.id, Date.now());
    this._inTransitById.set(transit.id, {
      id: transit.id,
      connectionId: conn.id,
      from: transit.from,
      to: transit.to,
      category: transit.category,
      text: transit.text,
    });
    this.animator.syncMessages(Array.from(this._inTransitById.values()));
    this._renderGraph(this._snap());
  }

  _syncAgentsToViews(snap) {
    const activeIds = snap.agents.map((a) => a.id);
    // Preserve moved positions for surviving agents across orientations; seed free world slots for new ones.
    for (const orient of VALID_ORIENTATIONS) {
      const prev = this._layoutsByOrientation[orient];
      if (!prev && orient !== this._orientation) continue;
      const next = {};
      for (const id of activeIds) {
        if (prev?.[id]) next[id] = prev[id];
      }
      for (const ag of snap.agents) {
        next[ag.id] ??= availablePosition(ag, next, snap.agents, orient);
      }
      this._layoutsByOrientation[orient] = next;
    }
    this._nodePositions = this._layoutsByOrientation[this._orientation];

    this.policyStore.syncAgents(activeIds, snap.directedRoutes);
    this.graphView.setAgents(snap.agents, this._nodePositions);
    this.inspectorView.setAgents(snap.agents);
    this.matrixView.setAgents(snap.agents);
    this.activityView.setAgents(snap.agents);

    if (
      this._selection.type === "agent" &&
      !activeIds.includes(this._selection.id)
    ) {
      this._selection = { type: "none" };
      this._layout?.hideInspector();
    }
  }

  returnToGraphWorkspace() {
    this.setNetworkTab("graph");
  }

  resetPanelLayout() {
    this._layout?.resetLayout();
  }

  openAuditLog() {
    this._activeWorkbenchTab = "efficiency";
    this._effOpen.audit = true;
    this._layout?.showPanel("efficiency");
    const snap = this._snap();
    this._maybeMarkEfficiencyReviewed(snap);
    this._renderWorkbench(snap);
    this._renderGuide(snap);
    const details = this._byId("wbAuditDetails");
    if (details) details.open = true;
    const summary = this._byId("wbAuditSummary");
    summary?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    summary?.focus?.({ preventScroll: true });
  }

  setLayoutOrientation(orientation) {
    if (!VALID_ORIENTATIONS.includes(orientation) || orientation === this._orientation) return;
    const snap = this._snap();
    this._layoutsByOrientation[this._orientation] = this._nodePositions;
    this._orientation = orientation;
    if (!this._layoutsByOrientation[orientation]) {
      this._layoutsByOrientation[orientation] = buildDefaultPositions(snap.agents, orientation);
    } else {
      const existing = this._layoutsByOrientation[orientation];
      for (const ag of snap.agents) {
        if (!existing[ag.id]) {
          existing[ag.id] = availablePosition(ag, existing, snap.agents, orientation);
        }
      }
    }
    this._nodePositions = this._layoutsByOrientation[orientation];
    this.graphView.setNodePositions(this._nodePositions);
    this._renderGraph(snap);
    this.animator.refreshGeometry();
    this._syncOrientationControls();
    this._save(snap);
  }

  autoArrangeLayout() {
    const snap = this._snap();
    const arranged = buildDefaultPositions(snap.agents, this._orientation);
    this._layoutsByOrientation[this._orientation] = arranged;
    this._nodePositions = arranged;
    this.graphView.setNodePositions(this._nodePositions);
    this._renderGraph(snap);
    this.animator.refreshGeometry();
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._save(snap);
  }

  _onWorkspaceSnapshot(snap) {
    this._snapshot = snap;
    const currentGraphIds = Array.from(this.graphView._nodeElements.keys());
    const nextIds = snap.agents.map((a) => a.id);
    if (
      currentGraphIds.length !== nextIds.length ||
      nextIds.some((id, i) => currentGraphIds[i] !== id)
    ) {
      this._syncAgentsToViews(snap);
    }
    this._renderAll(snap);
    this._save(snap);
  }

  select(type, id, opts = {}) {
    this._layout?.remember();
    if (!opts.preserveOrigin) {
      this._inspectorOriginTaskId = null;
    }
    this._selection = { type, id };
    if (type === "agent" && id !== "orchestrator") {
      this._preferredAgent = id;
      if (this._tour.kind === "example" && !this._tour.flags.agentSelected) {
        this._tourMark("agentSelected");
        if (!this._taskDescInput.value) {
          this._taskDescInput.value = "Summarize the settings form requirements";
        }
      }
    }
    const snap = this._snap();
    if (type === "task") {
      const item = snap.tasks.find((t) => t.task.id === id);
      if (item?.task.status === "succeeded") this._tourMark("resultViewed");
    }
    this._renderWorkbench(snap);
    this._renderGuide(snap);
    this._renderGraph(snap);
    this._renderInspector(snap);
    this._renderActivity(snap);
    this._showInspector();
  }

  _showInspector() {
    this._layout?.showInspector();
    const body = this._refs.inspectorBodyEl;
    body.scrollTop = 0;
    const title = body.querySelector("h3") || body;
    title.tabIndex = -1;
    title.focus?.({ preventScroll: true });
  }

  openAddConnection(seedAgentId = null) {
    this._layout?.remember();
    this._inspectorOriginTaskId = null;
    this._selection = { type: "add_connection", seedAgentId };
    this._renderAll(this._snap());
    this._showInspector();
  }

  setNetworkTab(tab) {
    this._activeNetworkTab = tab === "matrix" ? "matrix" : "graph";
    const isGraph = this._activeNetworkTab === "graph";
    if (this._layout) {
      if (isGraph) {
        this._layout.focusGraph();
        this.graphView.refitLabels();
      } else {
        this._layout.showPanel("permissions");
        this.matrixView.render({
          policyStore: this.policyStore,
          snapshot: this._toViewSnapshot(this._snap()),
        });
      }
      this._layout.sync();
      return;
    }
    this._refs.graphViewEl.classList.toggle("hidden", !isGraph);
    this._refs.matrixViewEl.classList.toggle("hidden", isGraph);
    if (isGraph) this.graphView.refitLabels();
    else this._renderGraph(this._snap());
  }

  applyPolicyChanges() {
    const snap = this._snap();
    const names = Object.fromEntries(snap.agents.map((a) => [a.id, a.name]));
    const record = this.policyStore.applyPending(names);
    if (record) {
      for (const [msgId, entry] of this._inTransitById.entries()) {
        if (!this.policyStore.canSend(entry.from, entry.to)) {
          this._inTransitById.delete(msgId);
          const stats = this._connectionStats.get(entry.connectionId);
          if (stats) {
            stats.inTransit = Math.max(0, stats.inTransit - 1);
          }
        }
      }
      this.animator.syncMessages(Array.from(this._inTransitById.values()));
      this._tourMark("routeApplied");
      this.workspace.setDirectedRoutes(this.policyStore.exportRoutes());
      this._setFeedback(
        `Connection updated: ${record.summary} Press a Test button below to see the permission outcome.`,
        "good"
      );
    }
  }

  cancelPolicyChanges() {
    this.policyStore.cancelPending();
    this._renderAll(this._snap());
  }

  resetPermissionsToDefaults() {
    if (this._doc.defaultView && !this._doc.defaultView.confirm("Replace applied and pending routes with the workspace defaults?")) return;
    const snap = this._snap();
    const routes = snap.preset === "example" ? EXAMPLE_DIRECTED_ROUTES : [];
    this.policyStore.syncAgents(
      snap.agents.map((a) => a.id),
      routes
    );
    this.workspace.setDirectedRoutes(this.policyStore.exportRoutes());
    this._setFeedback("Communication routes restored to workspace defaults.", "info");
  }

  _hasUserWorkspaceData(snap = this._snap()) {
    const defaultIds = ["orchestrator", "design", "frontend", "backend", "review"];
    const sameDefaultAgents =
      snap.preset === "example" &&
      snap.agents.length === defaultIds.length &&
      defaultIds.every((id, idx) => snap.agents[idx]?.id === id);
    const expected = buildDefaultPositions(snap.agents, this._orientation);
    const layoutMoved = snap.agents.some(({ id }) => {
      const a = this._nodePositions[id];
      const b = expected[id];
      return a && b && (Math.round(a.x) !== Math.round(b.x) || Math.round(a.y) !== Math.round(b.y));
    });
    const hasDraft = Boolean(
      this._taskDescInput?.value?.trim() ||
      this._ctxTitleInput?.value?.trim() ||
      this._ctxTextInput?.value?.trim() ||
      this._agentNameInput?.value?.trim()
    );
    return Boolean(
      snap.tasks.length ||
      snap.contexts.length ||
      !sameDefaultAgents ||
      snap.policyRevision > 1 ||
      layoutMoved ||
      hasDraft
    );
  }

  _confirmStart() {
    const snap = this._snap();
    if (this._busyForm || snap.executionState.busy) return false;
    const changed = this._hasUserWorkspaceData(snap);
    return !changed || !this._doc.defaultView ||
      this._doc.defaultView.confirm("Replace your current workspace with this starting point? Export first to keep a copy.");
  }

  exportWorkspaceFile() {
    try {
      const raw = this._encode();
      const link = createEl(this._doc, "a");
      if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function" && typeof Blob !== "undefined") {
        link.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
        link.download = "uao-workspace.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      this._setFeedback("Workspace exported as uao-workspace.json.", "good");
      return true;
    } catch (error) {
      this._setFeedback("Export failed. " + error.message, "bad");
      return false;
    }
  }

  startInteractiveDemo({ force = false } = {}) {
    const currentSnap = this._snap();
    if (this._busyForm || currentSnap.executionState.busy) {
      this._setFeedback(
        "Wait for the running task to finish or cancel it before starting the interactive demo.",
        "warn"
      );
      return false;
    }
    if (!force && this._tour.kind !== "demo" && this._hasUserWorkspaceData(currentSnap)) {
      this._pendingDemoConfirm = true;
      this._tour.hidden = false;
      this._renderGuide(currentSnap);
      this._byId("demoConfirmCancelBtn")?.focus?.({ preventScroll: true });
      return false;
    }
    this._pendingDemoConfirm = false;
    this._resetTransientState();
    const snap = this.workspace.reset("example");
    for (const form of ["wbTaskForm", "wbAgentForm", "wbContextForm"]) {
      this._byId(form)?.reset?.();
    }
    this._ctxActorSelect.value = "operator";
    this._taskCtxRefSelect.value = "";
    this._layoutsByOrientation = {
      [this._orientation]: buildDefaultPositions(snap.agents, this._orientation),
    };
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._syncAgentsToViews(snap);
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._selection = { type: "none" };
    this._demoState = createValueDemoState();
    this._tour = { kind: "demo", hidden: false, flags: {}, expanded: 0 };
    this._setFeedback(
      "Interactive value demo ready. Run each step to see real permissions, versioned context, and advisory reuse on UAO's browser core (provider output is simulated).",
      "info"
    );
    this._renderAll(snap);
    this._byId("demoRunStepBtn")?.focus?.({ preventScroll: true });
    this._save(snap);
    return true;
  }

  async runInteractiveDemoStep(stepId) {
    const snapBefore = this._snap();
    if (
      this._busyForm ||
      snapBefore.executionState.busy ||
      this._tour.kind !== "demo" ||
      !this._demoState
    ) {
      return { ok: false, reason: "Demo is busy or not active." };
    }
    this._busyForm = true;
    this._demoState.runningStepId = stepId;
    this._renderGuide(snapBefore);
    let res;
    try {
      res = await runValueDemoStep(stepId, this.workspace, this._demoState);
    } finally {
      this._busyForm = false;
      if (this._demoState) this._demoState.runningStepId = null;
    }

    const snap = this._snap();
    if (!res.ok) {
      this._failure(res, "Interactive demo");
      this._renderAll(snap);
      return res;
    }

    const nextPending = nextPendingValueDemoStepId(this._demoState);
    if (!nextPending) {
      this._tour.expanded = -1;
    } else {
      this._tour.expanded = VALUE_DEMO_STEPS.findIndex((s) => s.id === nextPending);
    }

    const focus = res.focus;
    if (focus?.panel === "tasks") {
      this._activeWorkbenchTab = "tasks";
      this._layout?.showPanel("tasks");
    } else if (focus?.panel === "context") {
      this._activeWorkbenchTab = "context";
      this._layout?.showPanel("context");
    } else if (focus?.panel === "efficiency") {
      this._activeWorkbenchTab = "efficiency";
      this._layout?.showPanel("efficiency");
    } else if (focus?.panel === "activity") {
      this._layout?.showPanel("activity");
    }

    if (focus?.type === "task" && focus.id) {
      this._openTaskResult(focus.id, { keepTab: true });
    } else if (focus?.type === "context" && focus.id) {
      this.select("context", focus.id);
    } else if (focus?.type === "metrics") {
      this._effOpen.metrics = true;
      this._effOpen.audit = true;
      this._activeWorkbenchTab = "efficiency";
      this._layout?.showPanel("efficiency");
    }

    const evidence = summarizeDemoStepEvidence(stepId, snap, this._demoState);
    const task1 = this._demoState.ids.task1Id
      ? snap.tasks.find((t) => t.task.id === this._demoState.ids.task1Id)
      : null;
    let action = null;
    if (stepId === "context-task" && task1 && typeof task1.result?.output === "string") {
      const outputText = task1.result.output;
      action = [
        { label: "View result", run: () => this._openTaskResult(task1.task.id) },
        {
          id: "feedbackCopyResult",
          label: "Copy result",
          run: () => void this._copyTaskOutput(task1.task.id, outputText),
        },
      ];
    } else if (stepId === "permissions") {
      action = { label: "Inspect audit log", run: () => this.openAuditLog() };
    } else if (stepId === "redundancy" && this._demoState.ids.duplicateTaskId) {
      const dupId = this._demoState.ids.duplicateTaskId;
      action = { label: "View duplicate", run: () => this._openTaskResult(dupId, { keepTab: true }) };
    }
    this._setFeedback(evidence || "Demo step completed.", "good", action);
    this._renderAll(snap);
    return res;
  }

  async runAllInteractiveDemoSteps() {
    return this.runInteractiveDemoStep("honesty");
  }

  async runExampleWorkflow() {
    if (!this._confirmStart()) return;
    this._busyForm = true;
    this._tour.flags = {};
    delete this._tour.expanded;
    this._inTransitById.clear();
    this._connectionStats.clear();
    this.animator.clear();
    this._setFeedback(
      "Auto-playing the demo: tasks, shared context and a duplicate run through the real core. Watch the map and Activity.",
      "info"
    );
    try {
      const res = await this.workspace.runExampleWorkflow();
      if (!res.ok) {
        this._failure(res, "Demo");
      } else {
        this._setFeedback(
          "Demo finished. A duplicate task is queued with a reuse recommendation. You can cancel it or run it anyway.",
          "good"
        );
      }
    } finally {
      this._busyForm = false;
      this._renderAll(this._snap());
    }
  }

  startEmptyWorkspace() {
    if (!this._confirmStart()) return;
    this._resetTransientState();
    const snap = this.workspace.reset("empty");
    this._layoutsByOrientation = {
      [this._orientation]: buildDefaultPositions(snap.agents, this._orientation),
    };
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._syncAgentsToViews(snap);
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._selection = { type: "none" };
    this._activeWorkbenchTab = "agents";
    this._layout?.hideInspector();
    this.setNetworkTab("graph");
    this._layout?.showPanel("agents");
    this._tour = { kind: "scratch", hidden: false, flags: {} };
    this._setFeedback("");
    this._renderAll(snap);
    this._agentNameInput.focus?.();
    this._save(snap);
  }

  _encode(snap = this._snap()) {
    const cam = this.graphView ? this.graphView.getCamera() : { x: 0, y: 0, zoom: this._zoom };
    return encodeWorkspace(snap, this._nodePositions, this._tour.hidden, this._zoom, {
      orientation: this._orientation,
      camera: { x: cam.x, y: cam.y },
      layouts: this._layoutsByOrientation,
    });
  }

  _save(snap, replace = false) {
    try {
      return this._storage.save(this._encode(snap), replace);
    } catch (error) {
      this._storage.unsaved(error.message);
    }
  }

  resetWorkspace() {
    return this._replaceWorkspace(null);
  }

  _replaceWorkspace(candidate) {
    if (this._busyForm || this._snap().executionState.busy) return false;
    const engine = candidate?.engine ?? new BrowserWorkspaceEngine(this._engineOptions);
    const snap = engine.getSnapshot();
    this._snapshot = snap;
    this._resetTransientState();
    this.workspace = engine;
    this._bindWorkspace(snap);
    this._demoState = null;
    this._pendingDemoConfirm = false;
    this._tour = { kind: "welcome", hidden: candidate?.guideHidden ?? false, flags: {} };
    this._orientation = candidate?.orientation ?? DEFAULT_ORIENTATION;
    this._layoutsByOrientation = this._initOrientationLayouts(
      snap.agents,
      candidate?.layouts,
      candidate?.positions,
      this._orientation
    );
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._restoredCamera = candidate?.camera ?? null;
    this._zoom = candidate?.zoom ?? 1;
    this._selection = { type: "none" };
    this._activeWorkbenchTab = "tasks";
    this._layout?.hideInspector();
    this.setNetworkTab("graph");
    this._layout?.showPanel("tasks");
    this._preferredAgent = null;
    this._ctxEditDraft = "";
    for (const form of ["wbTaskForm", "wbAgentForm", "wbContextForm"]) this._byId(form).reset?.();
    this._ctxActorSelect.value = "operator";
    this._taskCtxRefSelect.value = "";
    this._filterMode = "all";
    this._refs.activeOnlyInput.checked = this._refs.recentOnlyInput.checked = false;
    this._syncAgentsToViews(snap);
    this._applyInitialCamera(snap, Boolean(candidate));
    this._syncOrientationControls();
    this._syncZoomLabel();
    this._setFeedback(candidate ? "Workspace imported." : "Workspace reset.", "info");
    this._renderAll(snap);
    this._save(snap, true);
    return true;
  }

  async _handleCreateTask(autoStart) {
    const snap = this._snap();
    if (this._creating || this._busyForm || snap.exampleRunning) return;
    const agentId = this._taskAgentSelect.value;
    const description = this._taskDescInput.value.trim();
    const priority = this._taskPrioritySelect.value || "normal";
    const workEffect = this._taskEffectSelect.value || "pure_query";
    const ctxRefRaw = this._taskCtxRefSelect.value;

    if (!agentId) {
      this._setFeedback("Add an agent first (Agents tab), then create a task for it.", "bad");
      return;
    }
    if (!description) {
      this._setFeedback("Describe the task first, for example \"Summarize the requirements\".", "bad");
      if (typeof this._taskDescInput.focus === "function") this._taskDescInput.focus();
      return;
    }
    if (autoStart && snap.executionState.busy) {
      this._setFeedback(
        "Another task is already running. Press Queue for later to add this task to the queue, or wait for the active task to finish.",
        "warn"
      );
      return;
    }

    const contextRefs = [];
    if (ctxRefRaw) {
      const [scopeId, contextId, versionStr] = ctxRefRaw.split("|");
      const version = Number(versionStr);
      if (scopeId && contextId && Number.isInteger(version)) {
        contextRefs.push({ scopeId, contextId, version });
      }
    }

    this._creating = true;
    this._runTaskBtn.disabled = this._queueTaskBtn.disabled = true;
    let created;
    try {
      created = await this.workspace.createTask({
        description, agentId, priority, workEffect, contextRefs, autoStart: false,
      });
    } finally {
      this._creating = false;
    }
    if (!created.ok) {
      this._failure(created, "Task creation");
      this._renderAll(this._snap());
      return;
    }

    this._taskDescInput.value = "";
    if (!autoStart) {
      this._afterTaskCreated(created, false);
      this._renderAll(this._snap());
      return;
    }

    const agentName =
      this._snap().agents.find((a) => a.id === created.task.assignedAgentId)?.name ||
      "the agent";
    this._setFeedback(
      `Running "${shortText(created.task.description, 40)}" on ${agentName}. You can queue another task meanwhile.`,
      "info"
    );
    await this._handleStartTask(created.task.id, { createdRes: created });
  }

  _isRecommendation(decision) {
    return (
      !!decision &&
      (decision.kind === "reusable_result" ||
        decision.kind === "potential_duplicate" ||
        decision.kind === "in_flight_equivalent")
    );
  }

  // True while a tour step still expects the visitor to open the result themselves.
  _awaitingResultClick() {
    return (
      !this._tour.hidden && this._tour.kind !== "welcome" && !this._tour.flags.resultViewed
    );
  }

  // Shared feedback and selection after a task is created, run or duplicated.
  _afterTaskCreated(res, autoStart, duplicate = false) {
    const snap = this._snap();
    const agentName =
      snap.agents.find((a) => a.id === res.task.assignedAgentId)?.name || "the agent";
    const label = `"${shortText(res.task.description, 40)}"`;
    const taskId = res.task.id;
    const finalStatus = res.result?.status || res.task.status;
    const decision = snap.tasks.find(t => t.task.id === taskId)?.efficiencyDecision;
    const advisory = this._isRecommendation(decision);
    const engineBusy = snap.executionState.busy;

    if (!this._layout?.inspecting && (advisory || !this._awaitingResultClick())) {
      this._selection = { type: "task", id: taskId };
    }

    let text;
    let tone;
    let action;
    if (autoStart && res.result) {
      if (finalStatus === "cancelled") {
        text = `${label} was cancelled before it finished. Its history is kept.`;
        tone = "warn";
        action = { label: "View task", run: () => this._openTaskResult(taskId) };
      } else {
        text = `${label} ${finalStatus} on ${agentName}.`;
        tone = finalStatus === "succeeded" ? "good" : "bad";
        const viewAction = {
          label: finalStatus === "failed" ? "View error" : "View result",
          run: () => this._openTaskResult(taskId),
        };
        if (finalStatus === "succeeded" && typeof res.result.output === "string") {
          const outputText = res.result.output;
          action = [
            viewAction,
            {
              id: "feedbackCopyResult",
              label: "Copy result",
              run: () => void this._copyTaskOutput(taskId, outputText),
            },
          ];
        } else {
          action = viewAction;
        }
      }
    } else if (engineBusy) {
      text = duplicate
        ? `Duplicate of ${label} queued for ${agentName}. Press Run once the active task finishes.`
        : `Queued ${label} for ${agentName}. Another task is running; press Run on this task once it finishes.`;
      tone = "good";
      action = { label: "View task", run: () => this._openTaskResult(taskId) };
    } else {
      text = duplicate
        ? `Duplicate of ${label} queued for ${agentName}.`
        : `Queued ${label} for ${agentName}. Press Run on the task when you are ready.`;
      tone = "good";
      action = { label: "Run now", run: () => void this._handleStartTask(taskId) };
    }
    if (advisory) {
      const descById = Object.fromEntries(snap.tasks.map((t) => [t.task.id, t.task.description]));
      const exp = explainDecision(decision, descById, res.task.description);
      text = `${exp.title} · ${label} is queued. Nothing was skipped automatically.`;
      tone = "warn";
      action = { label: "See recommendation", run: () => this._openTaskResult(taskId) };
    }
    if (finalStatus === "failed") return this._failedTask(taskId, res.result);
    this._setFeedback(text, tone, action);
    if (advisory) this._feedback.recommendation = decision;
  }

  _failedTask(taskId, result) {
    const simulated = result?.error?.code === "simulated_task_failure";
    this._setFeedback(simulated
      ? "The failure simulation ran. Remove [simulate:fail] from the description and run a new task."
      : "Task failed. Check the agent and attached context before creating a new task.",
      "bad", { label: "View error", run: () => this._openTaskResult(taskId) },
      simulated ? "simulated_task_failure" : "Browser task / failed");
  }

  async _handleStartTask(taskId, opts = {}) {
    const snap = this._snap();
    if (this._busyForm || snap.exampleRunning) return;
    if (snap.executionState.busy) {
      this._setFeedback(
        "Another task is running. Wait for it to finish or cancel it before running this task.",
        "warn"
      );
      return;
    }
    this._renderWorkbench(snap);
    try {
      const res = await this.workspace.startTask(taskId);
      if (!res.ok) {
        this._failure(res, "Task start");
      } else {
        const status = res.result.status;
        if (opts.createdRes) {
          const updatedTask =
            this._snap().tasks.find((t) => t.task.id === taskId)?.task ||
            opts.createdRes.task;
          this._afterTaskCreated(
            { ...opts.createdRes, task: updatedTask, result: res.result },
            true
          );
          return;
        }
        if (status === "failed") return this._failedTask(taskId, res.result);
        if (status === "cancelled") {
          this._setFeedback(
            "Task cancelled before it finished. Its history is kept.",
            "warn",
            { label: "View task", run: () => this._openTaskResult(taskId) }
          );
          return;
        }
        const startActions = [
          {
            label: "View result",
            run: () => this._openTaskResult(taskId),
          },
        ];
        if (status === "succeeded" && typeof res.result.output === "string") {
          const outputText = res.result.output;
          startActions.push({
            id: "feedbackCopyResult",
            label: "Copy result",
            run: () => void this._copyTaskOutput(taskId, outputText),
          });
        }
        this._setFeedback(`Task ${status}.`, status === "succeeded" ? "good" : "warn", startActions);
        if (!this._layout?.inspecting && !this._awaitingResultClick()) {
          this._selection = { type: "task", id: taskId };
        }
      }
    } finally {
      this._renderAll(this._snap());
    }
  }

  _handleCancelTask(taskId) {
    const before = this._snap().tasks.find((t) => t.task.id === taskId);
    const wasRunning = before?.task.status === "running";
    const res = this.workspace.cancelTask(taskId);
    if (!res.ok) {
      this._failure(res, "Cancellation");
      return;
    }
    this._setFeedback(
      wasRunning
        ? "Running task cancelled. Its history is kept; you can run another task now."
        : "Queued task cancelled. It will not run, and its history is kept.",
      "warn"
    );
  }

  async _handleDuplicateTask(taskView) {
    const snap = this._snap();
    if (this._busyForm || snap.exampleRunning || this._duplicating) return;
    if (taskView.contextRefs.some(ref => ref.status === "invalidated")) {
      this._setFeedback("Cannot duplicate a task with invalidated context. In Shared context, press Use in task on an active entry and run a new task.", "bad", null, "Context reference / invalidated");
      return;
    }
    const task = taskView.task;
    const guidedSource = this._stepFiveProgress(snap).sourceId;
    const eq = task.metadata && task.metadata.equivalence;
    const contextRefs = (taskView.contextRefs || []).map((r) => ({
      scopeId: r.scopeId,
      contextId: r.contextId,
      version: r.version,
    }));
    this._duplicating = true;
    try {
      const res = await this.workspace.createTask({
        description: task.description,
        agentId: task.assignedAgentId,
        priority: task.priority || "normal",
        workEffect: eq && eq.taskType === "workspace-mutation" ? "mutates_state" : "pure_query",
        contextRefs,
        autoStart: false,
      });
      if (!res.ok) {
        this._failure(res, "Duplication");
        return;
      }
      this._activeWorkbenchTab = "tasks";
      const copy = this._snap().tasks.find(t => t.task.id === res.task.id);
      if (guidedSource === task.id && task.status === "succeeded" && eq?.taskType === "workspace-analysis" &&
          copy?.contextRefs.length && copy.contextRefs.every(ref => ref.status !== "invalidated") &&
          copy.efficiencyDecision?.kind === "reusable_result" &&
          copy.efficiencyDecision.candidateTaskId === task.id) {
        this._tourMark("contextDuplicate");
        this._tour.copyId = res.task.id;
      }
      this._afterTaskCreated(res, false, true);
      this._selection = { type: "task", id: res.task.id };
      if (this._layout?.inspecting) this._layout.showPanel("tasks");
      if (!this._isRecommendation(res.decision)) {
        const busy = this._snap().executionState.busy;
        this._setFeedback(
          "Duplicate queued. UAO made no reuse recommendation for it (for example, tasks that change state are never reused).",
          "info",
          busy
            ? { label: "View task", run: () => this._openTaskResult(res.task.id) }
            : { label: "Run now", run: () => void this._handleStartTask(res.task.id) }
        );
      }
    } finally {
      this._duplicating = false;
      this._renderAll(this._snap());
      this._feedbackEl.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    }
  }

  _handleAddAgent() {
    const name = this._agentNameInput.value.trim();
    const specialty = this._agentRoleInput.value.trim() || "Custom agent";
    const icon = this._agentIconSelect.value || "code";
    const contextWriteAllowed = this._agentPolicySelect.value !== "readonly";

    if (!name) {
      this._setFeedback("Give the agent a name, for example \"Security Auditor\".", "bad");
      if (typeof this._agentNameInput.focus === "function") this._agentNameInput.focus();
      return;
    }
    const res = this.workspace.addAgent({ name, specialty, icon, contextWriteAllowed });
    if (!res.ok) {
      this._failure(res, "Adding agent");
      return;
    }
    this._agentNameInput.value = "";
    this._agentRoleInput.value = "";
    this._layout?.hideInspector();
    this._selection = { type: "agent", id: res.agent.id };
    this._tourMark("agentAdded");
    this._renderAll(this._snap());
    this._setFeedback(
      `Added "${res.agent.name}". It can already exchange messages with the Orchestrator.`,
      "good",
      { label: "Create a task for it", run: () => this._openNewTask(res.agent.id) }
    );
  }

  _handleRemoveAgent(agentId) {
    const snap = this._snap();
    const name = snap.agents.find((a) => a.id === agentId)?.name || agentId;
    if (this._doc.defaultView && !this._doc.defaultView.confirm(
      `Remove ${name} and cancel its queued tasks?`
    )) return;
    const res = this.workspace.removeAgent(agentId);
    if (!res.ok) {
      this._failure(res, "Removing agent");
      return;
    }
    this._layout?.showPanel("agents");
    this._activeWorkbenchTab = "agents";
    this._renderWorkbench(this._snap());
    this._agentNameInput.focus?.();
    this._setFeedback(
      res.cancelledTaskIds.length > 0
        ? `Removed "${name}" and cancelled ${res.cancelledTaskIds.length} queued task(s).`
        : `Removed "${name}".`,
      "warn"
    );
  }

  _handleTestRoute(from, to) {
    const snap = this._snap();
    const nameOf = (id) => snap.agents.find((a) => a.id === id)?.name || id;
    const res = this.workspace.sendAgentMessage({
      from,
      to,
      text: `Policy-checked test handoff (${from} → ${to}).`,
    });
    if (!res.ok) {
      if (res.denied || /denied/i.test(res.reason)) {
        const conn = this.policyStore.getConnectionForPair(from, to);
        const preset = conn?.agentA === to ? nameOf(to) + " can receive" : nameOf(from) + " can send";
        this._setFeedback(
          `Denied: ${nameOf(from)} is not allowed to send to ${nameOf(to)}. Choose "${preset}" or "Both directions" on the connection, then Apply.`,
          "bad",
          {
            label: "Edit connection",
            run: () => {
              if (conn) this.select("connection", conn.id);
              else this.openAddConnection(from);
            },
          },
          "PermissionEngine / message denied"
        );
      } else {
        this._failure(res, "Message delivery");
      }
    } else {
      this._setFeedback(
        `Allowed: ${nameOf(from)} → ${nameOf(to)} was delivered (${res.decision.reasonCode}).`,
        "good"
      );
    }
  }

  _contextFits(version, contextId) {
    try {
      checkContextAddition(this._snap(), version, contextId);
      return true;
    } catch (error) {
      this._setFeedback(error.message, "bad");
      return false;
    }
  }

  _handlePublishContext() {
    const actorRaw = this._ctxActorSelect.value;
    const actorAgentId = actorRaw === "operator" ? undefined : actorRaw;
    const kind = this._ctxKindSelect.value || "technical_decision";
    const title = this._ctxTitleInput.value.trim();
    const text = this._ctxTextInput.value.trim();

    if (!this._contextFits({ kind, title, text })) return;
    const res = this.workspace.publishContext({ actorAgentId, kind, title, text });
    if (!res.ok) {
      if (res.denied) {
        this._setFeedback(
          "Publishing denied for " + actorAgentId + ". Under Advanced settings → Add as, choose You (operator) or an agent with publish access.",
          "bad", { label: "Review publisher", run: () => this._showGuideTarget(["context", "wbContextActor"]) },
          "PermissionEngine / context publication denied"
        );
      } else {
        this._failure(res, "Publishing context");
      }
      return;
    }
    this._ctxTitleInput.value = "";
    this._ctxTextInput.value = "";
    this._setFeedback(
      `Added context "${res.record.title}" (v${res.record.version}). Press Use in task to attach this version to a new task.`,
      "good",
      {
        label: "Use in task",
        run: () =>
          this._openNewTask(null, `${res.record.scopeId}|${res.record.id}|${res.record.version}`),
      }
    );
  }

  _handleUpdateContext(ctxView, text) {
    const nextText = (text || "").trim();
    if (!nextText) {
      this._setFeedback("Context content cannot be empty.", "bad");
      return;
    }
    if (!this._contextFits({ title: ctxView.current.title, text: nextText }, ctxView.current.id)) return;
    const editing = this._editingContextId;
    this._editingContextId = null;
    const res = this.workspace.updateContext({
      scopeId: ctxView.current.scopeId,
      contextId: ctxView.current.id,
      expectedVersion: ctxView.current.version,
      title: ctxView.current.title,
      text: nextText,
    });
    if (!res.ok) {
      this._editingContextId = editing;
      this._failure(res, "Context update");
      return;
    }
    this._byId("context-" + ctxView.current.id)?.focus?.();
    this._setFeedback(
      `Saved "${res.record.title}" as v${res.record.version}. Tasks attached to an older version are now marked outdated.`,
      "good"
    );
  }

  _handleInvalidateContext(ctxView) {
    const res = this.workspace.invalidateContext({
      scopeId: ctxView.current.scopeId,
      contextId: ctxView.current.id,
      expectedVersion: ctxView.current.version,
      reason: "Invalidated from browser workbench",
    });
    if (!res.ok) {
      this._failure(res, "Context invalidation");
      return;
    }
    this._setFeedback(
      `Invalidated "${ctxView.current.title}". It can no longer be attached or edited, and tasks using it are flagged.`,
      "warn"
    );
  }

  // --- Navigation helpers ---

  _openTaskResult(taskId, opts = {}) {
    if (!opts.keepTab) {
      this._activeWorkbenchTab = "tasks";
    }
    if (opts.originTaskId) {
      this._inspectorOriginTaskId = opts.originTaskId;
      this.select("task", taskId, { preserveOrigin: true });
    } else {
      this.select("task", taskId);
    }
  }

  _openNewTask(agentId, ctxValue = null) {
    this._activeWorkbenchTab = "tasks";
    this._layout?.showPanel("tasks");
    if (agentId) {
      this._preferredAgent = agentId;
      this._selection = { type: "agent", id: agentId };
    }
    this._renderAll(this._snap());
    if (ctxValue) {
      this._taskCtxRefSelect.value = ctxValue;
      this._renderGuide(this._snap());
    }
    if (typeof this._taskDescInput.focus === "function") this._taskDescInput.focus();
  }

  _openConnections(agentId) {
    this.openAddConnection(agentId);
  }

  // --- Guided tour ---

  _maybeMarkEfficiencyReviewed(snap) {
    if (!this._tour.flags.contextDuplicate) return;
    const hasActiveReuse = snap.tasks.some(
      (t) => t.task.id === this._tour.copyId && t.efficiencyDecision?.kind === "reusable_result"
    );
    if (hasActiveReuse) {
      this._tourMark("efficiencyReviewed");
    }
  }

  _stepFiveProgress(snap) {
    const f = this._tour.flags;
    const activeContexts = snap.contexts.filter((c) => c.current.status === "active");
    const latestActiveCtx = activeContexts.at(-1) || null;
    const selectedRef = this._taskCtxRefSelect.value;
    const hasSelectedActiveRef = Boolean(
      selectedRef &&
        activeContexts.some((c) =>
          c.history.some((v) => `${v.scopeId}|${v.id}|${v.version}` === selectedRef)
        )
    );
    const selectedEffect = this._taskEffectSelect.value || "pure_query";
    const isReadOnlySelected = selectedEffect === "pure_query";
    const hasValidContext = (refs) =>
      refs.length > 0 && refs.every((r) => r.status !== "invalidated");
    const matchesSelectedRef = (refs) =>
      !hasSelectedActiveRef ||
      refs.some((r) => `${r.scopeId}|${r.contextId}|${r.version}` === selectedRef);

    const eligibleSource = snap.tasks.findLast(
      ({ task, contextRefs }) =>
        task.status === "succeeded" &&
        task.metadata?.equivalence?.taskType === "workspace-analysis" &&
        snap.agents.some((a) => a.id === task.assignedAgentId) &&
        hasValidContext(contextRefs) &&
        matchesSelectedRef(contextRefs)
    );
    const runningValidReadOnly = snap.tasks.findLast(
      ({ task, contextRefs }) =>
        task.status === "running" &&
        task.metadata?.equivalence?.taskType === "workspace-analysis" &&
        hasValidContext(contextRefs) &&
        matchesSelectedRef(contextRefs)
    );
    const queuedValidReadOnly = snap.tasks.findLast(
      ({ task, contextRefs }) =>
        task.status === "queued" &&
        task.metadata?.equivalence?.taskType === "workspace-analysis" &&
        hasValidContext(contextRefs) &&
        matchesSelectedRef(contextRefs)
    );
    const activeReuseTask = snap.tasks.findLast(
      (t) => t.task.id === this._tour.copyId && t.efficiencyDecision?.kind === "reusable_result"
    );

    const m1Done = activeContexts.length > 0 || !!f.contextDuplicate;
    const m2Done =
      m1Done &&
      (!!eligibleSource ||
        hasSelectedActiveRef ||
        !!runningValidReadOnly ||
        !!queuedValidReadOnly ||
        !!f.contextDuplicate);
    const m3Done =
      m2Done &&
      (!!eligibleSource ||
        !!runningValidReadOnly ||
        !!queuedValidReadOnly ||
        isReadOnlySelected ||
        !!f.contextDuplicate);
    const m4Done = m3Done && (!!eligibleSource || !!f.contextDuplicate);
    const m5Done = !!f.contextDuplicate;
    const m6Done = !!f.contextDuplicate && !!f.efficiencyReviewed && !!activeReuseTask;

    const milestones = [
      { id: "publish", label: "Publish shared context", done: m1Done },
      { id: "attach", label: "Attach context to a task", done: m2Done },
      { id: "readonly", label: "Select read-only task type", done: m3Done },
      { id: "run", label: "Run task to success", done: m4Done },
      { id: "duplicate", label: "Duplicate the successful task", done: m5Done },
      { id: "efficiency", label: "Check reuse in Efficiency", done: m6Done },
    ];

    let currentIndex = milestones.findIndex((m) => !m.done);
    const requiredComplete = m5Done;
    if (currentIndex === -1) currentIndex = 5;

    let actionTitle = milestones[currentIndex].label;
    let actionText = "";
    let recoveryNote = "";
    let target = ["context", "wbContextTitle"];

    const useContextBtn =
      latestActiveCtx && this._editingContextId !== latestActiveCtx.current.id;
    const latestWithContext = snap.tasks.findLast((t) => hasValidContext(t.contextRefs));
    const latestInvalidatedTask = snap.tasks.findLast((t) =>
      t.contextRefs.some((r) => r.status === "invalidated")
    );

    if (!m1Done) {
      actionText =
        "In Shared context, enter a Title (e.g. Session policy) and Content, then press Add context.";
      if (snap.contexts.length > 0) {
        recoveryNote =
          "Your previous context was invalidated. Publish a new active entry to continue.";
      }
      target = ["context", "wbContextTitle"];
    } else if (!m2Done) {
      actionText =
        "Press Use in task on an active entry in Shared context, or choose it under Shared context (optional) in Tasks.";
      if (latestInvalidatedTask) {
        recoveryNote =
          "Tasks using invalidated context cannot be reused. Attach an active context entry to a new task.";
      } else if (snap.tasks.some((t) => t.task.status === "succeeded")) {
        recoveryNote =
          "Earlier tasks without active shared context do not qualify here. Attach an active context entry first.";
      }
      target = useContextBtn
        ? ["context", "use-" + latestActiveCtx.current.id]
        : ["tasks", "wbTaskContextRef"];
    } else if (!m3Done) {
      actionText =
        "Under More options → Task type in Tasks, choose Read-only query (result can be reused).";
      recoveryNote =
        "State-changing tasks are never reused, so duplicating them will not produce a reuse recommendation.";
      target = ["tasks", "wbTaskEffect"];
    } else if (!m4Done) {
      if (runningValidReadOnly) {
        actionText = "Wait for the running read-only task to finish.";
        target = ["tasks", "wbTaskList"];
      } else if (queuedValidReadOnly) {
        actionText =
          "Press Run on the queued read-only task and wait for it to succeed.";
        target = ["tasks", "run-" + queuedValidReadOnly.task.id];
      } else {
        actionText =
          "In Tasks, enter a Task description (e.g. Check session timeout) and press Run task, then wait for success.";
        if (latestWithContext?.task.status === "failed") {
          recoveryNote =
            "The last task with context failed. Remove [simulate:fail] if present and run a new read-only task.";
        } else if (
          latestWithContext?.task.metadata?.equivalence?.taskType === "workspace-mutation"
        ) {
          recoveryNote =
            "The last task with context changes state and cannot be reused. Run a read-only task instead.";
        }
        target = ["tasks", "wbTaskDescription"];
      }
    } else if (!m5Done) {
      actionText = `Press Duplicate once on "${shortText(eligibleSource.task.description, 42)}". The copy stays queued; UAO will not run it automatically.`;
      target = ["tasks", "duplicate-" + eligibleSource.task.id];
    } else if (!m6Done) {
      actionTitle = activeReuseTask
        ? "Reuse recommendation ready in Efficiency"
        : "Step completed";
      if (activeReuseTask) {
        actionText =
          "Your duplicated task stays queued with a reuse recommendation. Open Efficiency → Redundancy recommendations to inspect it, or run/cancel the queued copy in Tasks. Nothing runs automatically.";
      } else {
        actionText =
          "This step is complete. Your earlier reuse recommendation is no longer active (for example, context was invalidated or the copy was run/cancelled).";
        recoveryNote =
          "Publish or attach active context, run a read-only task, and duplicate it again to see a new active reuse recommendation in Efficiency.";
      }
      target = ["efficiency", "wbEfficiencyRecs"];
    } else {
      actionTitle = "Reuse recommendation reviewed";
      actionText =
        "You verified Reuse recommended in Efficiency. UAO never skips or runs copies automatically; choose Run or Cancel in Tasks.";
      target = ["efficiency", "wbEfficiencyRecs"];
    }

    const fullInstructions = [
      "In Shared context, enter Title and Content and press Add context. If denied, choose You (operator) under Advanced settings → Add as.",
      "Press Use in task on the active entry (or pick it under Shared context (optional) in Tasks).",
      "Under More options → Task type, choose Read-only query (result can be reused), enter a description and press Run task.",
      "Wait for success, then press Duplicate once on that same row. The copy stays queued until you run or cancel it.",
      "Open Efficiency → Redundancy recommendations to review Reuse recommended. Invalidating context expires the recommendation.",
    ];

    return {
      sourceId: eligibleSource?.task.id,
      milestones,
      currentIndex,
      requiredComplete,
      efficiencyReviewed: m6Done,
      actionTitle,
      actionText,
      recoveryNote,
      target,
      fullInstructions,
    };
  }

  _tourSteps(snap) {
    const f = this._tour.flags;
    const workers = snap.agents.filter(a => a.id !== "orchestrator");
    const result = snap.tasks.findLast(t => t.task.status === "succeeded");
    const stepFive = this._stepFiveProgress(snap);
    const add = ["agents", "wbAgentName"];
    const run = ["tasks", "wbTaskDescription"];
    const missing = "In Agents, enter an Agent name and press Add agent.";
    const scratch = this._tour.kind === "scratch";
    return [
      {
        label: scratch ? "Add an agent" : "Select an agent",
        done: workers.length > 0 && !!(scratch ? f.agentAdded : f.agentSelected),
        instructions: [scratch
          ? "Give the Orchestrator a teammate. No setup needed. " + missing
          : "Choose who will run your task. In Agents, click a worker’s name, for example Frontend. If only the Orchestrator remains, add an agent first."],
        target: scratch || !workers.length ? add : ["agents", "workerName"],
      },
      {
        label: "Run a task", done: !!result,
        instructions: [
          "Try a simulated request. In Tasks, check Assign to agent (the Orchestrator can work alone), enter a Task description such as Review the form and press Run task.",
          "Wait for success. For a queued task press Run. If it failed, remove [simulate:fail] and submit a new task.",
        ],
        target: run,
      },
      {
        label: "Open the result", done: !!f.resultViewed,
        instructions: ["Inspect the simulated output. In Tasks, press View result on a successful row to open the Inspector. No successful row yet? Complete Run a task first."],
        target: result ? ["tasks", "result-" + result.task.id] : run,
      },
      {
        label: "Change a connection", done: !!f.routeApplied,
        instructions: [
          "Control who may send messages. You need two agents besides the Orchestrator. " + (workers.length < 2 ? missing + " Repeat until you have two." : "Orchestrator links are fixed."),
          "Open Edit connections. Under Select pair choose two different workers, then Configure pair. Choose a different direction and press Apply. If Apply is missing, change the selected preset.",
        ],
        target: workers.length < 2 ? add : [null, this._selection.type === "add_connection" && this._layout?.inspecting ? "addConnAgentA" : "editConnections"],
      },
      {
        label: "Share context, then duplicate",
        done: !!f.contextDuplicate,
        progressive: stepFive,
        instructions: stepFive.fullInstructions,
        target: stepFive.target,
      },
    ];
  }

  _showGuideTarget([tab, id]) {
    if (id === "editConnections") this.setNetworkTab("graph");
    if (tab) {
      this._layout?.showPanel(tab);
      this._activeWorkbenchTab = tab;
      const snap = this._snap();
      if (tab === "efficiency") this._maybeMarkEfficiencyReviewed(snap);
      this._renderWorkbench(snap);
      this._renderGuide(snap);
    }
    const target = this._byId(id);
    if (!target) return;
    let ancestor = target.parentNode;
    while (ancestor) {
      if (ancestor.tagName && ancestor.tagName.toLowerCase() === "details") {
        ancestor.open = true;
      }
      ancestor = ancestor.parentNode;
    }
    clearTimeout(this._highlightTimer);
    this._highlight?.classList.remove("guide-target");
    this._highlight = target;
    if (target.tagName === "DIV") target.tabIndex = -1;
    target.focus?.({ preventScroll: true });
    target.scrollIntoView?.({ block: target.offsetHeight > target.parentElement?.clientHeight ? "start" : "center", inline: "nearest", behavior: "instant" });
    target.classList.add("guide-target");
    this._highlightTimer = setTimeout(() => target.classList.remove("guide-target"), 2400);
  }

  _tourMark(flag) {
    if (this._tour.kind === "welcome") return;
    this._tour.flags[flag] = true;
  }

  _buildGuide() {
    this._guideEl = createEl(this._doc, "section", "guide");
    this._guideEl.id = "uaoGuide";
    this._guideEl.setAttribute("aria-label", "Getting started guide");
    const anchor = this._refs.workspaceEl ?? this._root.querySelector("#webWorkbenchPanel");
    if (this._refs.mainEl && anchor?.parentNode === this._refs.mainEl) {
      this._refs.mainEl.insertBefore(this._guideEl, anchor);
    }
  }

  _renderGuide(snap) {
    const el = this._guideEl;
    if (!el) return;
    const expanded = el.querySelector(".guide-more")?.open;
    const focusId = el.contains?.(this._doc.activeElement) && this._doc.activeElement?.id;
    el.replaceChildren();
    el.classList.toggle("hidden", this._tour.hidden);
    if (this._guideToggleBtn) {
      this._guideToggleBtn.setAttribute("aria-pressed", String(!this._tour.hidden));
    }
    if (this._tour.hidden) return;

    const mkBtn = (label, cls, id, handler, title) => {
      const b = createEl(this._doc, "button", cls, label);
      b.type = "button";
      if (id) b.id = id;
      if (title) b.title = title;
      b.addEventListener("click", handler);
      return b;
    };
    const hideBtn = mkBtn(
      "Hide guide",
      "btn-quiet",
      "guideCloseBtn",
      () => {
        this._tour.hidden = true;
        this._save();
        this._guideToggleBtn.focus?.();
        this._renderGuide(this._snap());
      },
      "Hide this guide. Reopen it with the Guide button."
    );

    const renderSafeConfirm = () => {
      const box = createEl(this._doc, "div", "demo-confirm");
      box.id = "demoSafeConfirm";
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-label", "Confirm loading interactive demonstration");
      box.append(
        createEl(this._doc, "strong", "", "Keep your current workspace?"),
        createEl(
          this._doc,
          "p",
          "small muted",
          "Your workspace has existing data. Starting the interactive demo loads the example team and clears session tasks, while preserving your custom panel layout."
        )
      );
      const btns = createEl(this._doc, "div", "guide-actions");
      btns.append(
        mkBtn(
          "Export workspace first",
          "",
          "demoConfirmExportBtn",
          () => this.exportWorkspaceFile(),
          "Download a JSON copy of your current workspace before loading the demo"
        ),
        mkBtn(
          "Start demo (replace workspace)",
          "primary",
          "demoConfirmProceedBtn",
          () => this.startInteractiveDemo({ force: true }),
          "Replace workspace data with the interactive demo while keeping your panel layout"
        ),
        mkBtn(
          "Keep my workspace",
          "btn-quiet",
          "demoConfirmCancelBtn",
          () => {
            this._pendingDemoConfirm = false;
            this._renderGuide(this._snap());
          },
          "Cancel and keep all current workspace data unchanged"
        )
      );
      box.appendChild(btns);
      return box;
    };

    if (this._tour.kind === "welcome") {
      const text = createEl(this._doc, "div", "guide-text");
      text.append(
        createEl(this._doc, "strong", "", "New to UAO? Pick a starting point."),
        createEl(
          this._doc,
          "span",
          "muted",
          "See deterministic permissions, versioned shared context, and advisory reuse running on UAO's browser core (provider output is simulated)."
        )
      );
      const actions = createEl(this._doc, "div", "guide-actions");
      actions.append(
        mkBtn(
          "Interactive value demo",
          "primary",
          "guideDemoBtn",
          () => this.startInteractiveDemo(),
          "Walk through 5 real interactive steps proving permissions, versioned context, and advisory reuse"
        ),
        mkBtn(
          "Try example workflow",
          "",
          "guideExampleBtn",
          () => this.startExampleTour(),
          "Load a ready-made team and follow the hands-on 5-step tour"
        ),
        mkBtn(
          "Start from scratch",
          "",
          "guideScratchBtn",
          () => this.startEmptyWorkspace(),
          "Begin with only the Orchestrator and add your own agents"
        ),
        hideBtn
      );
      el.append(text, actions);
      if (this._pendingDemoConfirm) {
        el.appendChild(renderSafeConfirm());
      }
      return;
    }

    if (this._tour.kind === "demo" && this._demoState) {
      const demoSteps = VALUE_DEMO_STEPS;
      const doneCount = demoSteps.filter((s) => this._demoState.completed[s.id]).length;
      const allDone = isValueDemoComplete(this._demoState);
      const nextPendingId = nextPendingValueDemoStepId(this._demoState);
      const currentIdx = nextPendingId
        ? demoSteps.findIndex((s) => s.id === nextPendingId)
        : -1;
      const selected =
        typeof this._tour.expanded === "number"
          ? this._tour.expanded
          : currentIdx;
      const step = selected >= 0 ? demoSteps[selected] : undefined;

      el.classList.toggle("guide-complete", allDone);

      const head = createEl(this._doc, "div", "guide-head");
      head.append(
        createEl(
          this._doc,
          "strong",
          "",
          allDone ? "Demo complete" : "Interactive value demo"
        ),
        createEl(
          this._doc,
          "span",
          allDone ? "small mono text-good" : "small mono muted",
          allDone
            ? `${doneCount} of ${demoSteps.length} done · Complete`
            : `${doneCount} of ${demoSteps.length} done`
        )
      );
      const headActions = createEl(this._doc, "div", "guide-actions");
      if (!allDone) {
        const runAllBtn = mkBtn(
          this._demoState.runningStepId ? "Running…" : "Run all steps",
          "",
          "demoRunAllBtn",
          () => void this.runAllInteractiveDemoSteps(),
          "Execute all remaining demonstration steps through UAO's real browser core"
        );
        runAllBtn.disabled = this._busyForm || snap.executionState.busy;
        headActions.appendChild(runAllBtn);
      } else {
        headActions.appendChild(
          mkBtn(
            "Open Efficiency",
            "",
            "guideEfficiencyBtn",
            () => this._showGuideTarget(["efficiency", "wbEfficiencyRecs"]),
            "Open Efficiency to inspect advisory reuse recommendations and metrics"
          )
        );
      }
      const replayBtn = mkBtn(
        "Replay demo",
        "",
        "demoReplayBtn",
        () => this.startInteractiveDemo({ force: true }),
        "Reset the demo session cleanly while keeping your custom panel layout"
      );
      replayBtn.disabled = this._busyForm || snap.executionState.busy;
      headActions.append(
        replayBtn,
        mkBtn(
          "Change start",
          "btn-quiet",
          "guideRestartBtn",
          () => {
            this._pendingDemoConfirm = false;
            this._tour = { kind: "welcome", hidden: false, flags: {} };
            this._renderGuide(this._snap());
            this._byId("guideDemoBtn")?.focus?.();
          },
          "Go back to the starting choices"
        ),
        hideBtn
      );
      head.appendChild(headActions);

      const list = createEl(this._doc, "ol", "guide-steps");
      demoSteps.forEach((s, i) => {
        const isDone = Boolean(this._demoState.completed[s.id]);
        const isCurrent = i === currentIdx;
        const li = createEl(this._doc, "li", isDone ? "done" : isCurrent ? "current" : "");
        if (isCurrent) li.setAttribute("aria-current", "step");
        const button = mkBtn(s.label, "guide-step", "guideStep" + (i + 1), () => {
          this._tour.expanded = i === selected ? -1 : i;
          this._renderGuide(this._snap());
        });
        button.setAttribute(
          "aria-label",
          `Step ${i + 1}: ${s.label}${isDone ? ", completed" : ""}`
        );
        button.setAttribute("aria-expanded", String(i === selected));
        button.setAttribute("aria-controls", "guideDetail");
        li.appendChild(button);
        list.appendChild(li);
      });

      const detail = createEl(this._doc, "div", "guide-detail");
      detail.id = "guideDetail";
      detail.hidden = !step;
      if (step) {
        const isDone = Boolean(this._demoState.completed[step.id]);
        const isRunning = this._demoState.runningStepId === step.id;
        const info = createEl(this._doc, "div", "guide-current-action");
        info.append(
          createEl(this._doc, "strong", "", `${selected + 1}. ${step.label}`),
          createEl(this._doc, "span", "demo-mechanism mono", step.mechanism),
          createEl(this._doc, "p", "small", step.objective)
        );
        const evidence = summarizeDemoStepEvidence(step.id, snap, this._demoState);
        if (evidence) {
          info.appendChild(createEl(this._doc, "p", "small demo-evidence", evidence));
        }

        const controlsRow = createEl(this._doc, "div", "guide-detail-actions");
        if (!isDone) {
          const runBtn = mkBtn(
            isRunning ? "Running…" : step.actionLabel,
            "primary",
            "demoRunStepBtn",
            () => void this.runInteractiveDemoStep(step.id),
            `Execute step ${selected + 1} on the real in-browser UAO core`
          );
          runBtn.disabled = this._busyForm || snap.executionState.busy;
          controlsRow.appendChild(runBtn);
        } else if (nextPendingId) {
          const nextIdx = demoSteps.findIndex((s) => s.id === nextPendingId);
          controlsRow.appendChild(
            mkBtn(
              `Next: ${demoSteps[nextIdx].label}`,
              "primary",
              "demoNextStepBtn",
              () => {
                this._tour.expanded = nextIdx;
                this._renderGuide(this._snap());
                this._byId("demoRunStepBtn")?.focus?.({ preventScroll: true });
              }
            )
          );
        }

        if (step.id === "context-task" && isDone && this._demoState.ids.task1Id) {
          const t1 = snap.tasks.find((t) => t.task.id === this._demoState.ids.task1Id);
          if (t1) {
            controlsRow.appendChild(
              mkBtn("View result", "", "demoInspectResultBtn", () =>
                this._openTaskResult(t1.task.id)
              )
            );
            if (typeof t1.result?.output === "string") {
              const out = t1.result.output;
              controlsRow.appendChild(
                mkBtn("Copy result", "", "demoCopyResultBtn", () =>
                  void this._copyTaskOutput(t1.task.id, out)
                )
              );
            }
          }
        } else if (step.id === "permissions" && isDone) {
          controlsRow.appendChild(
            mkBtn("Inspect audit log", "", "demoInspectAuditBtn", () => this.openAuditLog())
          );
        } else if (step.id === "redundancy" && isDone && this._demoState.ids.duplicateTaskId) {
          const dupId = this._demoState.ids.duplicateTaskId;
          controlsRow.appendChild(
            mkBtn("Inspect duplicate", "", "demoInspectDupBtn", () =>
              this._openTaskResult(dupId, { keepTab: true })
            )
          );
        } else if (step.id === "honesty" && isDone) {
          controlsRow.appendChild(
            mkBtn("Inspect audit log", "", "demoInspectAuditBtn", () => this.openAuditLog())
          );
        }

        controlsRow.appendChild(
          mkBtn("Show me where", "", "guideLocate", () => this._showGuideTarget(step.target))
        );
        detail.append(info, controlsRow);
      }

      const eff = snap.efficiencySummary;
      const hint = createEl(
        this._doc,
        "p",
        "guide-hint small",
        allDone
          ? `All 5 value pillars verified on UAO's real browser core (${eff.executed} executed, ${eff.pending} queued not executed, ${eff.cancelledWithoutInvocation} cancelled before run; provider output is simulated; tokens, cost, quota, and savings remain Unknown). Click any step to review, replay, or hide this guide.`
          : "Click any step to review, or run steps in order. Your panel docking layout is preserved."
      );
      el.append(head, list, detail);
      if (!step || allDone) el.appendChild(hint);
      if (focusId) this._byId(focusId)?.focus?.({ preventScroll: true });
      return;
    }

    const steps = this._tourSteps(snap);
    const doneCount = steps.filter((s) => s.done).length;
    const allDone = doneCount === steps.length;
    const currentIndex = steps.findIndex((s) => !s.done);
    const current = currentIndex >= 0 ? steps[currentIndex] : undefined;

    // Advance expanded step when the step the user was working on genuinely completes,
    // and transition into a compact completion state when all 5 steps finish.
    const wasAllDone =
      Array.isArray(this._tour.prevDone) &&
      this._tour.prevDone.length === steps.length &&
      this._tour.prevDone.every(Boolean);

    if (allDone && !wasAllDone) {
      this._tour.expanded = -1;
    } else if (
      Array.isArray(this._tour.prevDone) &&
      typeof this._tour.expanded === "number" &&
      this._tour.expanded >= 0
    ) {
      const idx = this._tour.expanded;
      if (!this._tour.prevDone[idx] && steps[idx]?.done) {
        const nextAfter = steps.findIndex((s, i) => i > idx && !s.done);
        if (nextAfter >= 0) {
          this._tour.expanded = nextAfter;
        } else if (idx !== 4 && currentIndex >= 0) {
          this._tour.expanded = currentIndex;
        }
      }
    }
    this._tour.prevDone = steps.map((s) => s.done);

    el.classList.toggle("guide-complete", allDone);

    const head = createEl(this._doc, "div", "guide-head");
    head.append(
      createEl(
        this._doc,
        "strong",
        "",
        allDone
          ? "Guide complete"
          : this._tour.kind === "example"
            ? "Example tour"
            : "Getting started"
      ),
      createEl(
        this._doc,
        "span",
        allDone ? "small mono text-good" : "small mono muted",
        allDone ? `${doneCount} of ${steps.length} done · Complete` : `${doneCount} of ${steps.length} done`
      )
    );
    const headActions = createEl(this._doc, "div", "guide-actions");
    if (allDone) {
      headActions.appendChild(
        mkBtn(
          "Open Efficiency",
          "",
          "guideEfficiencyBtn",
          () => this._showGuideTarget(["efficiency", "wbEfficiencyRecs"]),
          "Open Efficiency to inspect advisory reuse recommendations"
        )
      );
    } else if (this._tour.kind === "example") {
      const auto = mkBtn(
        "Auto-play demo",
        "",
        "guideAutoplayBtn",
        () => void this.runExampleWorkflow(),
        "Run a scripted sequence of tasks and context changes through the real core"
      );
      auto.disabled = this._busyForm || snap.exampleRunning;
      headActions.appendChild(auto);
    }
    headActions.append(
      mkBtn(
        "Change start",
        "btn-quiet",
        "guideRestartBtn",
        () => {
          this._tour = { kind: "welcome", hidden: false, flags: {} };
          this._renderGuide(this._snap());
          this._byId("guideExampleBtn")?.focus?.();
        },
        "Go back to the starting choices"
      ),
      hideBtn
    );
    head.appendChild(headActions);

    const list = createEl(this._doc, "ol", "guide-steps");
    const selected = this._tour.expanded ?? (current ? steps.indexOf(current) : -1);
    const step = selected >= 0 ? steps[selected] : undefined;
    steps.forEach((s, i) => {
      const li = createEl(this._doc, "li", s.done ? "done" : s === current ? "current" : "");
      if (s === current) li.setAttribute("aria-current", "step");
      const button = mkBtn(s.label, "guide-step", "guideStep" + (i + 1), () => {
        this._tour.expanded = i === selected ? -1 : i;
        this._renderGuide(this._snap());
      });
      button.setAttribute("aria-label", `Step ${i + 1}: ${s.label}${s.done ? ", completed" : ""}`);
      button.setAttribute("aria-expanded", String(i === selected));
      button.setAttribute("aria-controls", "guideDetail");
      li.appendChild(button);
      list.appendChild(li);
    });
    const hint = createEl(
      this._doc,
      "p",
      "guide-hint small",
      allDone
        ? "All 5 steps are complete. Queued duplicate tasks stay paused until you run or cancel them. Click any step to review, open Efficiency, or hide this guide."
        : "Select any step for help, including completed steps."
    );
    const detail = createEl(this._doc, "div", "guide-detail");
    detail.id = "guideDetail";
    detail.hidden = !step;
    if (step) {
      if (step.progressive) {
        const prog = step.progressive;
        const actionBox = createEl(this._doc, "div", "guide-current-action");
        actionBox.id = "guideStep5Action";
        const headingText = prog.requiredComplete
          ? `Completed · ${prog.actionTitle}`
          : `Next (${prog.currentIndex + 1}/5): ${prog.actionTitle}`;
        actionBox.append(
          createEl(this._doc, "strong", "", headingText),
          createEl(this._doc, "p", "small", prog.actionText)
        );
        if (prog.recoveryNote) {
          actionBox.appendChild(
            createEl(this._doc, "p", "small text-warn guide-recovery", prog.recoveryNote)
          );
        }
        const milestonesEl = createEl(this._doc, "ol", "guide-milestones");
        milestonesEl.id = "guideStep5Milestones";
        prog.milestones.forEach((m, idx) => {
          const itemCls = m.done
            ? "done"
            : !prog.requiredComplete && idx === prog.currentIndex
              ? "current"
              : "";
          const li = createEl(this._doc, "li", itemCls, m.label);
          li.setAttribute("data-milestone", m.id);
          if (!prog.requiredComplete && idx === prog.currentIndex && !m.done) {
            li.setAttribute("aria-current", "step");
          }
          milestonesEl.appendChild(li);
        });
        const controlsRow = createEl(this._doc, "div", "guide-detail-actions");
        controlsRow.appendChild(
          mkBtn(
            prog.requiredComplete ? "Open Efficiency" : "Show me where",
            "",
            "guideLocate",
            () => this._showGuideTarget(step.target)
          )
        );
        const more = createEl(this._doc, "details", "guide-more");
        more.appendChild(createEl(this._doc, "summary", "", "Full instructions"));
        const fullList = createEl(this._doc, "ol");
        for (const line of prog.fullInstructions) {
          fullList.appendChild(createEl(this._doc, "li", "", line));
        }
        more.open = !!expanded;
        more.append(milestonesEl, fullList);
        detail.append(actionBox, controlsRow, more);
      } else {
        const instructions = createEl(this._doc, "ol");
        for (const line of step.instructions) instructions.appendChild(createEl(this._doc, "li", "", line));
        detail.append(createEl(this._doc, "strong", "", step.label), instructions,
          mkBtn("Show me where", "", "guideLocate", () => this._showGuideTarget(step.target)));
        if (step.next) detail.appendChild(createEl(this._doc, "span", "small", step.next));
      }
    }
    el.append(head, list, detail);
    if (!step || allDone) el.appendChild(hint);
    if (focusId) this._byId(focusId)?.focus?.({ preventScroll: true });
  }

  startExampleTour() {
    if (!this._confirmStart()) return;
    this._resetTransientState();
    const snap = this.workspace.reset("example");
    this._layoutsByOrientation = {
      [this._orientation]: buildDefaultPositions(snap.agents, this._orientation),
    };
    this._nodePositions = this._layoutsByOrientation[this._orientation];
    this._syncAgentsToViews(snap);
    this._zoom = this.graphView.fitToView({ maxFitZoom: 1 });
    this._syncZoomLabel();
    this._selection = { type: "none" };
    this._activeWorkbenchTab = "agents";
    this._layout?.hideInspector();
    this.setNetworkTab("graph");
    this._layout?.showPanel("agents");
    this._tour = { kind: "example", hidden: false, flags: {} };
    this._taskDescInput.value = "";
    this._setFeedback("");
    this._renderAll(snap);
    this._byId("guideStep1")?.focus?.();
    this._save(snap);
  }

  _resetTransientState() {
    this._inTransitById.clear();
    this._connectionStats.clear();
    this._recentConnections.clear();
    this.animator.clear();
    this._editingContextId = null;
    this._inspectorOriginTaskId = null;
  }

  _syncZoomLabel() {
    this._refs.zoomOutBtn.disabled = this._zoom <= MIN_ZOOM;
    this._refs.zoomInBtn.disabled = this._zoom >= MAX_ZOOM;
    this._refs.zoomResetBtn.setAttribute(
      "aria-label",
      `${Math.round(this._zoom * 100)}% · Reset zoom to 100%`
    );
    this._refs.zoomResetBtn.textContent = `${Math.round(this._zoom * 100)}%`;
  }

  _syncOrientationControls() {
    this._refs.layoutLRBtn?.setAttribute("aria-pressed", String(this._orientation === "lr"));
    this._refs.layoutTBBtn?.setAttribute("aria-pressed", String(this._orientation === "tb"));
  }

  _syncLayoutResetButton() {
    this._refs.resetLayoutBtn.classList.remove("hidden");
  }

  _toViewSnapshot(snap) {
    const connStats = {};
    for (const [id, st] of this._connectionStats.entries()) {
      connStats[id] = st;
    }
    return {
      status: snap.executionState.busy ? "Running" : "Ready",
      policyRevision: snap.policyRevision,
      agentStatuses: snap.agentStatuses,
      agentStats: snap.agentStats,
      connectionStats: connStats,
      events: snap.events,
    };
  }

  _renderAll(snap) {
    const previous = this._feedback.recommendation;
    if (previous && !snap.tasks.some(item => item.efficiencyDecision === previous)) {
      this._setFeedback("");
    }
    const focused = this._doc.activeElement;
    const focusId = focused?.id;
    this._renderHeader(snap);
    this._renderWorkbench(snap);
    this._renderGuide(snap);
    this._renderGraph(snap);
    const technical = this._refs.inspectorBodyEl.querySelector(".wb-options")?.open;
    this._renderInspector(snap);
    const details = this._refs.inspectorBodyEl.querySelector(".wb-options");
    if (details && technical) details.open = true;
    this._renderActivity(snap);
    this._renderSummary(snap);
    this._renderFooter(snap);
    if (focusId && this._doc.activeElement === this._doc.body) {
      const restored = this._byId(focusId);
      restored?.focus?.({ preventScroll: true });
      if (focusId === "contextEdit") restored?.setSelectionRange(focused.selectionStart, focused.selectionEnd);
    }
  }

  _renderHeader(snap) {
    this._refs.workspaceLabel.textContent = snap.workspaceLabel;
    this._refs.modeIndicator.setAttribute("data-mode", "browser_core");
    this._refs.modeDot.setAttribute("data-tone", "warn");
    this._refs.modeLabel.textContent = snap.executionState.busy ? "Simulated · Running" : "Simulated";
    this._refs.modeIndicator.title =
      "UAO's orchestration core runs in your browser. Model responses are simulated, not real AI inference.";

    this._refs.runLabel.textContent = `${snap.executionState.busy ? "Running" : "Idle"} · ${snap.tasks.length} task${snap.tasks.length === 1 ? "" : "s"} · ${snap.agents.length} agent${snap.agents.length === 1 ? "" : "s"}`;

    this._refs.playBtn.disabled = this._busyForm || snap.exampleRunning;
  }

  _renderWorkbench(snap) {
    for (const [tabId, btn] of Object.entries(this._wbTabBtns)) {
      btn.setAttribute("aria-pressed", String(tabId === this._activeWorkbenchTab));
      const pane = this._byId("wbPane-" + tabId);
      pane.setAttribute("role", "region");
      pane.setAttribute("aria-labelledby", btn.id);
    }
    this._byId("webWorkbenchPanel").setAttribute("data-tab", this._activeWorkbenchTab);
    this._layout?.sync();
    if (!this._layout) {
      this._tasksPane.classList.toggle("hidden", this._activeWorkbenchTab !== "tasks");
      this._agentsPane.classList.toggle("hidden", this._activeWorkbenchTab !== "agents");
      this._contextPane.classList.toggle("hidden", this._activeWorkbenchTab !== "context");
      this._efficiencyPane.classList.toggle(
        "hidden",
        this._activeWorkbenchTab !== "efficiency"
      );
    }

    const help = {
      tasks: "Output is simulated locally without a model. Running tasks execute now. Queued tasks wait for Run. Duplicate queues a copy with the same context version.",
      agents: "Can send allows outgoing messages. Can receive allows incoming messages. Apply commits the change. Orchestrator links stay open both ways.",
      context: "Use in task selects the latest version for a new task. Editing creates a version and leaves earlier attachments unchanged.",
      efficiency: "Check matching tasks before running a copy. Recommendations never execute, cancel or merge tasks.",
    };
    if (!this._layout) {
      this._helpButton.setAttribute("aria-label", "Help for " + this._wbTabBtns[this._activeWorkbenchTab].textContent);
      this._helpButton.setAttribute("data-help", help[this._activeWorkbenchTab]);
      this._helpButton.setAttribute("aria-description", help[this._activeWorkbenchTab]);
    }

    this._refs.editConnectionsBtn.setAttribute("data-help", help.agents);

    this._renderTasksTab(snap);
    this._renderAgentsTab(snap);
    this._renderContextTab(snap);
    this._renderEfficiencyTab(snap);
  }

  _renderTasksTab(snap) {
    // Sync agent selector while preserving the current choice (or the agent the visitor just picked).
    const prevAgent = this._preferredAgent || this._taskAgentSelect.value;
    this._preferredAgent = null;
    this._taskAgentSelect.replaceChildren();
    const workers = snap.agents.filter((a) => a.id !== "orchestrator");
    const selectable = workers.length > 0 ? workers : snap.agents;
    for (const ag of selectable) {
      const opt = createEl(this._doc, "option", "", `${ag.name} — ${ag.role}`);
      opt.value = ag.id;
      this._taskAgentSelect.appendChild(opt);
    }
    if (prevAgent && selectable.some((a) => a.id === prevAgent)) {
      this._taskAgentSelect.value = prevAgent;
    } else if (selectable.length > 0) {
      this._taskAgentSelect.value = selectable[0].id;
    }

    // Sync context attachment selector; older versions stay selectable but are labelled.
    const prevCtx = this._taskCtxRefSelect.value;
    this._taskCtxRefSelect.replaceChildren();
    const noneOpt = createEl(this._doc, "option", "", "None");
    noneOpt.value = "";
    this._taskCtxRefSelect.appendChild(noneOpt);
    const activeCtxValues = new Set([""]);
    for (const ctx of snap.contexts) {
      if (ctx.current.status !== "active") continue;
      for (const ver of ctx.history) {
        const val = `${ver.scopeId}|${ver.id}|${ver.version}`;
        activeCtxValues.add(val);
        const outdated = ver.version !== ctx.current.version;
        const opt = createEl(
          this._doc,
          "option",
          "",
          `${ver.title} (v${ver.version}${outdated ? ", outdated" : ""})`
        );
        opt.value = val;
        this._taskCtxRefSelect.appendChild(opt);
      }
    }
    this._taskCtxRefSelect.value = activeCtxValues.has(prevCtx) ? prevCtx : "";
    this._taskCtxField.classList.toggle("hidden", activeCtxValues.size <= 1);

    const disableQueue = this._creating || this._busyForm || snap.exampleRunning;
    const engineBusy = snap.executionState.busy;
    this._queueTaskBtn.disabled = disableQueue;
    this._queueTaskBtn.title = engineBusy
      ? "Queue this task while the active task finishes"
      : "Queue this task to run later";
    this._runTaskBtn.disabled = disableQueue || engineBusy;
    this._runTaskBtn.title = engineBusy
      ? "Another task is running. Wait for it to finish, cancel it, or press Queue for later."
      : "Create the task and run it now";

    let hint =
      "Inference is simulated (no real model). Add [simulate:fail] to a description to see a failed task.";
    if (engineBusy) {
      hint = "A task is running. Run task and Run are disabled until it finishes or is cancelled; Queue for later stays available.";
    } else if (workers.length === 0) {
      hint =
        "No agents yet, so tasks go to the Orchestrator. Open the Agents tab to add one.";
    }
    this._taskHintEl.textContent = hint;

    this._taskListEl.replaceChildren();
    this._taskListHeadEl.textContent = snap.tasks.length ? `Tasks (${snap.tasks.length})` : "Tasks";
    if (snap.tasks.length === 0) {
      this._taskListEl.appendChild(
        createEl(
          this._doc,
          "div",
          "empty",
          "No tasks yet. Describe a task above and press Run task."
        )
      );
      return;
    }

    const agentNames = Object.fromEntries(snap.agents.map((a) => [a.id, a.name]));
    const ordered = snap.tasks.slice().reverse();

    for (const item of ordered) {
      const { task, telemetry, efficiencyDecision, contextRefs } = item;
      const row = createEl(this._doc, "div", "local-task-row");
      row.setAttribute("data-task-id", task.id);
      row.setAttribute("data-status", task.status);
      if (this._selection.type === "task" && this._selection.id === task.id) {
        row.classList.add("selected");
      }

      const selectBtn = createEl(this._doc, "button", "local-task-select");
      selectBtn.type = "button";
      selectBtn.id = "task-" + task.id;
      selectBtn.title = "Show details in the Inspector";
      selectBtn.addEventListener("click", () => this.select("task", task.id));

      const titleWrap = createEl(this._doc, "div", "local-task-title");
      const badge = createEl(
        this._doc,
        "span",
        `task-status-badge mono status-${task.status}`,
        statusLabel(task.status)
      );
      badge.title = STATUS_HELP[task.status] || "";
      const desc = createEl(this._doc, "span", "local-task-desc", task.description);
      titleWrap.append(badge, desc);

      if (
        efficiencyDecision &&
        (efficiencyDecision.kind === "reusable_result" ||
          efficiencyDecision.kind === "potential_duplicate")
      ) {
        const historicalReuse = isHistoricalContextReuse(efficiencyDecision, contextRefs);
        const tag = createEl(
          this._doc,
          "span",
          "wb-badge-reuse mono",
          efficiencyDecision.kind === "reusable_result"
            ? historicalReuse
              ? "Historical reuse"
              : "Reuse recommended"
            : "Possible duplicate"
        );
        tag.title = historicalReuse
          ? "Advisory match for a superseded historical context version only (not current context). Nothing was skipped automatically."
          : "Advisory only. Nothing was skipped automatically.";
        titleWrap.appendChild(tag);
      }

      if (item.expiredRecommendation) {
        titleWrap.appendChild(createEl(this._doc, "span", "wb-badge-stale mono", "Recommendation expired"));
      }
      if (contextRefs.some((r) => r.status === "invalidated")) {
        titleWrap.appendChild(createEl(this._doc, "span", "wb-badge-stale mono", "Invalidated context"));
      } else if (contextRefs.some((r) => r.stale)) {
        const tag = createEl(this._doc, "span", "wb-badge-stale mono", "Outdated context");
        tag.title = "The context attached to this task has a newer version.";
        titleWrap.appendChild(tag);
      }

      const metaParts = [
        agentNames[task.assignedAgentId] || task.assignedAgentId || "Unassigned",
      ];
      if (task.priority && task.priority !== "normal") metaParts.push(`${task.priority} priority`);
      if (telemetry) metaParts.push(formatDurationMs(telemetry.executionMs));
      const metaWrap = createEl(
        this._doc,
        "div",
        "local-task-meta small mono muted",
        metaParts.join(" · ")
      );

      selectBtn.append(titleWrap, metaWrap);

      const actions = createEl(this._doc, "div", "local-task-actions");
      const addAction = (label, cls, handler, opts = {}) => {
        const btn = createEl(this._doc, "button", cls, label);
        btn.type = "button";
        if (label === "Run") btn.id = "run-" + task.id;
        if (label === "View result") btn.id = "result-" + task.id;
        if (label === "Duplicate") {
          btn.id = "duplicate-" + task.id;
          btn.setAttribute("data-help", "Queues a copy with the same agent and context version. Review Efficiency before running it.");
        } else if (opts.title) btn.title = opts.title;
        if (opts.disabled) btn.disabled = true;
        btn.addEventListener("click", handler);
        actions.appendChild(btn);
      };

      if (task.status === "queued") {
        addAction("Run", "primary", () => void this._handleStartTask(task.id), {
          disabled: this._busyForm || snap.exampleRunning || snap.executionState.busy,
          title: snap.executionState.busy
            ? "Another task is running. Wait for it to finish or cancel it."
            : "Run this queued task",
        });
      }
      if (task.status === "queued" || task.status === "running" || task.status === "pending") {
        addAction("Cancel", "btn-danger", () => this._handleCancelTask(task.id), {
          title: task.status === "running"
            ? "Cancel this running task"
            : "Cancel this queued task before it runs",
        });
      }
      if (task.status === "succeeded" || task.status === "failed") {
        addAction(
          "View result",
          task.status === "succeeded" ? "" : "btn-danger",
          () => this._openTaskResult(task.id)
        );
      }
      if (task.status === "succeeded" && typeof item.result?.output === "string") {
        const copyBtn = createEl(this._doc, "button", "", "Copy result");
        copyBtn.type = "button";
        copyBtn.id = "copy-" + task.id;
        copyBtn.title = "Copy this task's simulated result";
        copyBtn.addEventListener("click", () => void this._copyTaskOutput(task.id, item.result.output));
        actions.appendChild(copyBtn);
      }
      if (task.status === "succeeded") {
        addAction("Duplicate", "", () => void this._handleDuplicateTask(item), {
          disabled: this._busyForm || snap.exampleRunning || this._duplicating,
        });
      }

      row.append(selectBtn, actions);
      this._taskListEl.appendChild(row);
    }
  }

  _renderAgentsTab(snap) {
    this._agentListEl.replaceChildren();
    const firstWorker = snap.agents.find(a => a.id !== "orchestrator");
    for (const ag of snap.agents) {
      const card = createEl(this._doc, "div", "workbench-card");
      card.setAttribute("data-agent-card", ag.id);
      if (this._selection.type === "agent" && this._selection.id === ag.id) {
        card.classList.add("selected");
      }

      const st = snap.agentStatuses[ag.id] || "Ready";
      const top = createEl(this._doc, "div", "workbench-card-head");
      const title = createEl(this._doc, "button", "wb-card-title-btn", ag.name);
      title.type = "button";
      title.id = ag === firstWorker ? "workerName" : "agent-" + ag.id;
      title.title = "Select this agent";
      title.addEventListener("click", () => this.select("agent", ag.id));
      top.append(
        title,
        createEl(this._doc, "span", `small mono status-text-${st.toLowerCase()}`, st)
      );

      const sub = createEl(this._doc, "p", "small muted", ag.role);
      const policyLine = createEl(
        this._doc,
        "p",
        "small muted",
        ag.contextWriteAllowed
          ? "Shared context: can read and publish its own"
          : "Shared context: read only"
      );

      const rowActions = createEl(this._doc, "div", "local-task-actions");
      const taskBtn = createEl(this._doc, "button", "primary", "New task");
      taskBtn.type = "button";
      taskBtn.title = `Create a task for ${ag.name}`;
      taskBtn.addEventListener("click", () => this._openNewTask(ag.id));
      const connBtn = createEl(this._doc, "button", "", "Connections");
      connBtn.type = "button";
      connBtn.title = `Edit who ${ag.name} can send to and receive from`;
      connBtn.addEventListener("click", () => this._openConnections(ag.id));
      rowActions.append(taskBtn, connBtn);

      if (ag.removable) {
        const removeBtn = createEl(this._doc, "button", "btn-danger", "Remove");
        removeBtn.type = "button";
        removeBtn.disabled = st === "Working";
        removeBtn.title =
          st === "Working"
            ? "Cancel the running task before removing this agent"
            : `Remove ${ag.name}`;
        removeBtn.addEventListener("click", () => this._handleRemoveAgent(ag.id));
        rowActions.appendChild(removeBtn);
      } else {
        rowActions.appendChild(createEl(this._doc, "span", "tag-required", "Required"));
      }

      card.append(top, sub, policyLine, rowActions);
      this._agentListEl.appendChild(card);
    }
  }

  _renderContextTab(snap) {
    const prevActor = this._ctxActorSelect.value;
    this._ctxActorSelect.replaceChildren();
    const opOpt = createEl(this._doc, "option", "", "You (operator)");
    opOpt.value = "operator";
    this._ctxActorSelect.appendChild(opOpt);
    const validActors = new Set(["operator"]);
    for (const ag of snap.agents) {
      validActors.add(ag.id);
      const opt = createEl(
        this._doc,
        "option",
        "",
        ag.contextWriteAllowed ? ag.name : `${ag.name} (read only, will be denied)`
      );
      opt.value = ag.id;
      this._ctxActorSelect.appendChild(opt);
    }
    this._ctxActorSelect.value = validActors.has(prevActor) ? prevActor : "operator";

    this._contextListEl.replaceChildren();
    if (snap.contexts.length === 0) {
      this._contextListEl.appendChild(
        createEl(
          this._doc,
          "div",
          "empty",
          "No shared context yet. Add a title and content above, then attach it to a task."
        )
      );
      return;
    }

    for (const ctxView of snap.contexts) {
      const rec = ctxView.current;
      const card = createEl(this._doc, "div", "workbench-card");
      card.setAttribute("data-context-id", rec.id);

      const top = createEl(this._doc, "div", "workbench-card-head");
      const title = createEl(this._doc, "button", "wb-card-title-btn", rec.title);
      title.title = "Inspect context versions";
      title.id = "context-" + rec.id;
      title.addEventListener("click", () => this.select("context", rec.id));
      top.append(
        title,
        createEl(
          this._doc,
          "span",
          `task-status-badge mono ${rec.status === "active" ? "status-succeeded" : "status-cancelled"}`,
          rec.status === "active" ? `v${rec.version}` : `v${rec.version} · invalidated`
        )
      );

      const users = snap.tasks.filter((t) =>
        t.contextRefs.some((r) => r.contextId === rec.id)
      );
      const outdated = users.filter((t) =>
        t.contextRefs.some((r) => r.contextId === rec.id && r.stale)
      ).length;
      const usage =
        users.length === 0
          ? "Not attached to any task yet."
          : `Used by ${users.length} task${users.length === 1 ? "" : "s"}${outdated > 0 ? ` (${outdated} on an outdated version)` : ""}.`;
      const meta = createEl(this._doc, "p", "small muted", usage);

      const editing = this._editingContextId === rec.id && rec.status === "active";
      let contentEl;
      if (editing) {
        contentEl = createEl(this._doc, "textarea", "wb-edit-text");
        contentEl.id = "contextEdit";
        contentEl.rows = 3;
        contentEl.maxLength = 1000;
        contentEl.setAttribute("aria-label", "New context content");
        contentEl.value = this._ctxEditDraft;
        contentEl.addEventListener("input", () => {
          this._ctxEditDraft = contentEl.value;
        });
      } else {
        const bodyText =
          rec.content.kind === "text" ? rec.content.text : JSON.stringify(rec.content);
        contentEl = createEl(this._doc, "p", "small", bodyText);
      }

      const actions = createEl(this._doc, "div", "local-task-actions");
      const addBtn = (label, cls, title, handler) => {
        const b = createEl(this._doc, "button", cls, label);
        b.type = "button";
        if (label === "Use in task") b.id = "use-" + rec.id;
        if (title) b.title = title;
        b.addEventListener("click", handler);
        actions.appendChild(b);
      };
      if (editing) {
        addBtn("Save as new version", "primary", "", () =>
          this._handleUpdateContext(ctxView, this._ctxEditDraft)
        );
        addBtn("Cancel", "", "", () => {
          this._editingContextId = null;
          this._renderWorkbench(this._snap());
        });
      } else if (rec.status === "active") {
        addBtn("Use in task", "primary", "Attach this context to a new task", () =>
          this._openNewTask(null, `${rec.scopeId}|${rec.id}|${rec.version}`)
        );
        addBtn(
          "Edit",
          "",
          "Publish a new version. Tasks that used the old version become outdated.",
          () => {
            this._editingContextId = rec.id;
            this._ctxEditDraft = rec.content.kind === "text" ? rec.content.text : "";
            this._renderWorkbench(this._snap());
            this._byId("contextEdit")?.focus?.();
          }
        );
        addBtn("Invalidate", "btn-danger", "Mark as no longer valid; it cannot be attached again", () =>
          this._handleInvalidateContext(ctxView)
        );
      }

      const detail = createEl(
        this._doc,
        "p",
        "small mono muted",
        `${rec.kind.replace(/_/g, " ")} · ${ctxView.history.length} version${ctxView.history.length === 1 ? "" : "s"} · owner ${rec.ownerSubjectId}`
      );

      card.append(top, contentEl, meta, actions, detail);
      this._contextListEl.appendChild(card);
    }
  }

  _renderEfficiencyTab(snap) {
    this._efficiencyPane.replaceChildren();
    const eff = snap.efficiencySummary;

    // Plain-English recommendations first; raw metrics and audit stay one click away.
    const recCard = createEl(this._doc, "div", "workbench-card");
    recCard.id = "wbEfficiencyRecs";
    recCard.setAttribute("tabindex", "-1");
    recCard.appendChild(
      createEl(this._doc, "h3", "workbench-card-title", "Redundancy recommendations")
    );
    const explanation = createEl(this._doc, "details", "wb-options");
    explanation.id = "wbEfficiencyHowItWorks";
    explanation.appendChild(createEl(this._doc, "summary", "", "How recommendations & measurement work"));
    explanation.append(
      createEl(
        this._doc,
        "p",
        "small muted",
        "Possible duplicate: similar work exists. Reuse recommended: an identical read-only task already succeeded. Tasks that change state are never reused. These are suggestions; nothing has been executed or skipped."
      ),
      createEl(
        this._doc,
        "p",
        "small muted",
        "Real in browser: TaskEngine, PermissionEngine allow/deny + HMAC-SHA256 audit, SharedContextStore versions/staleness, EfficiencyEngine, and browser-clock durations. Simulated: deterministic provider output. Explicitly Unknown: actual tokens, API cost, quota, effective human activity, and measured token savings."
      )
    );
    const descById = Object.fromEntries(snap.tasks.map((t) => [t.task.id, t.task.description]));
    const flagged = snap.tasks
      .slice()
      .reverse()
      .filter(
        (t) =>
          t.efficiencyDecision &&
          ["reusable_result", "potential_duplicate", "in_flight_equivalent"].includes(
            t.efficiencyDecision.kind
          )
      );
    if (flagged.length === 0) {
      recCard.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "No current recommendations. Run a read-only task, then press Duplicate on it to see how UAO spots repeated work."
        )
      );
    }
    for (const item of flagged) {
      const exp = explainDecision(
        item.efficiencyDecision,
        descById,
        item.task.description,
        item.contextRefs
      );
      const row = createEl(this._doc, "div", "wb-rec");
      row.appendChild(createEl(this._doc, "strong", "", exp.title));
      row.appendChild(
        createEl(this._doc, "p", "small", `"${shortText(item.task.description, 60)}": ${exp.body}`)
      );
      const open = createEl(this._doc, "button", "", "View task");
      open.type = "button";
      open.id = "review-" + item.task.id;
      open.addEventListener("click", () => this._openTaskResult(item.task.id, { keepTab: true }));
      row.appendChild(open);
      recCard.appendChild(row);
    }
    recCard.appendChild(
      createEl(
        this._doc,
        "p",
        "small muted",
        "Recommendations are advisory. UAO never skips, merges or reuses work automatically, and savings are not estimated."
      )
    );
    recCard.appendChild(explanation);
    this._efficiencyPane.appendChild(recCard);

    const makeDetails = (key, label) => {
      const det = createEl(this._doc, "details", "wb-options wb-details-block");
      det.open = this._effOpen[key];
      det.addEventListener("toggle", () => {
        this._effOpen[key] = det.open;
      });
      det.appendChild(createEl(this._doc, "summary", "", label));
      return det;
    };

    // Metrics (real EfficiencySummary and telemetry)
    const metrics = makeDetails("metrics", "Metrics");
    metrics.id = "wbEfficiencyMetrics";
    const grid = createEl(this._doc, "div", "workbench-eff-grid");
    const effCard = createEl(this._doc, "div", "workbench-card");
    effCard.appendChild(createEl(this._doc, "h3", "workbench-card-title", "Efficiency summary"));
    const effDl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, effDl, "Executed tasks", String(eff.executed), "mono");
    addFact(this._doc, effDl, "Pending / queued tasks", String(eff.pending), "mono");
    addFact(
      this._doc,
      effDl,
      "Cancelled before invocation",
      String(eff.cancelledWithoutInvocation),
      "mono"
    );
    addFact(this._doc, effDl, "Evaluated tasks", String(eff.evaluated), "mono");
    addFact(
      this._doc,
      effDl,
      "Detected redundancy",
      String(eff.redundancyDetected),
      eff.redundancyDetected > 0 ? "mono text-warn" : "mono"
    );
    addFact(
      this._doc,
      effDl,
      "Recommended reuse (advisory)",
      String(eff.reuseRecommended),
      eff.reuseRecommended > 0 ? "mono text-good" : "mono"
    );
    addFact(this._doc, effDl, "Stale recommendations", String(eff.staleRecommendations), "mono");
    addFact(this._doc, effDl, "Automatically applied", `${eff.applied} (advisory only)`, "mono");
    addFact(this._doc, effDl, "Measured savings", "Unknown (no automatic skip)", "mono muted");
    effCard.appendChild(effDl);

    const telCard = createEl(this._doc, "div", "workbench-card");
    telCard.appendChild(
      createEl(this._doc, "h3", "workbench-card-title", "Telemetry (browser clock)")
    );
    const telDl = createEl(this._doc, "dl", "facts compact");
    const m = snap.executionMetrics;
    const sc = snap.scopeTelemetry;
    addFact(
      this._doc,
      telDl,
      "Provider provenance",
      m.includesSimulations ? "Simulated" : "None yet",
      "mono text-warn"
    );
    addFact(this._doc, telDl, "Summed execution", formatDurationMs(m.summedExecutionMs), "mono");
    addFact(this._doc, telDl, "Elapsed execution", formatDurationMs(m.elapsedExecutionMs), "mono");
    addFact(this._doc, telDl, "Occupied engine slot", formatDurationMs(m.occupiedMs), "mono");
    addFact(this._doc, telDl, "Effective human activity", "Unknown", "mono muted");
    addFact(this._doc, telDl, "Tokens / Cost / Quota", "Unknown", "mono muted");
    addFact(this._doc, telDl, "Telemetry coverage", m.coverage, "mono");
    addFact(
      this._doc,
      telDl,
      "Context published / updated / invalidated",
      `${sc.published} / ${sc.updated} / ${sc.invalidated}`,
      "mono"
    );
    telCard.appendChild(telDl);
    grid.append(effCard, telCard);
    metrics.appendChild(grid);
    this._efficiencyPane.appendChild(metrics);

    // Permission audit (real PermissionAuditLog with opaque HMAC references)
    const auditSnap = snap.auditSnapshot;
    const auditLabel =
      auditSnap.droppedEntries > 0
        ? `Permission audit log (${auditSnap.totalRecorded} recorded · ${auditSnap.entries.length}/${auditSnap.maxEntries} retained · ${auditSnap.droppedEntries} evicted)`
        : `Permission audit log (${auditSnap.totalRecorded} recorded · ${auditSnap.entries.length}/${auditSnap.maxEntries} retained)`;
    const audit = makeDetails("audit", auditLabel);
    audit.id = "wbAuditDetails";
    const auditSummaryEl = audit.querySelector("summary");
    if (auditSummaryEl) auditSummaryEl.id = "wbAuditSummary";
    audit.appendChild(
      createEl(
        this._doc,
        "p",
        "small muted",
        "Every permission decision is recorded in a bounded in-memory session log (not persisted across reload). Subject and entity IDs appear as opaque per-session HMAC-SHA256 references. Showing the latest 8 retained decisions."
      )
    );
    const auditList = createEl(this._doc, "div", "local-obs-list");
    const recentEntries = auditSnap.entries.slice(-8).reverse();
    if (recentEntries.length === 0) {
      auditList.appendChild(createEl(this._doc, "div", "small muted", "No audit decisions yet."));
    } else {
      for (const entry of recentEntries) {
        const cls = entry.allowed ? "small mono local-obs-row" : "small mono text-bad";
        auditList.appendChild(
          createEl(
            this._doc,
            "div",
            cls,
            `#${entry.sequence} ${entry.effect.toUpperCase()} ${entry.action} (${entry.reasonCode}) · ${entry.subjectId}`
          )
        );
      }
    }
    audit.appendChild(auditList);
    this._efficiencyPane.appendChild(audit);
  }

  _renderGraph(snap) {
    const connections = this.policyStore.getVisibleConnections();
    const activeConnectionIds = new Set(
      Array.from(this._inTransitById.values()).map((m) => m.connectionId)
    );
    const recentConnectionIds = new Set(this._recentConnections.keys());
    const pendingPairIds = new Set();
    for (const ch of this.policyStore.getPendingChanges()) {
      const conn = this.policyStore.getConnectionForPair(ch.from, ch.to);
      if (conn) pendingPairIds.add(conn.id);
    }

    // A selected task highlights the agent it is assigned to.
    let graphSelection = this._selection;
    if (graphSelection.type === "task") {
      const item = snap.tasks.find((t) => t.task.id === graphSelection.id);
      graphSelection = item
        ? { type: "agent", id: item.task.assignedAgentId }
        : { type: "agent", id: "orchestrator" };
    }
    this.graphView.render({
      connections,
      selection: graphSelection,
      agentStatuses: snap.agentStatuses,
      activeConnectionIds,
      recentConnectionIds,
      filterMode: this._filterMode,
      pendingPairIds,
    });

    if (this._activeNetworkTab === "matrix" || this._layout?.isPanelVisible("permissions")) {
      this.matrixView.render({
        policyStore: this.policyStore,
        snapshot: this._toViewSnapshot(snap),
      });
    }
    this._syncLayoutResetButton(snap);
  }

  _renderInspector(snap) {
    if (this._selection.type === "none") {
      const body = this._refs.inspectorBodyEl;
      this._refs.inspectTypeEl.textContent = "none";
      body.replaceChildren();
      const empty = createEl(
        this._doc,
        "p",
        "detail-desc",
        "No item selected. Select an agent, connection, task, shared context entry, or activity event to inspect it here."
      );
      const editBtn = createEl(this._doc, "button", "", "Edit connections");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => this.openAddConnection(null));
      const actions = createEl(this._doc, "div", "inspector-actions");
      actions.appendChild(editBtn);
      const note = createEl(
        this._doc,
        "p",
        "permission-note",
        "In-browser policy enforcement via PermissionEngine (client-side session model, not a host security boundary). Provider output is simulated."
      );
      body.append(empty, actions, note);
      return;
    }
    if (this._selection.type === "context") {
      const body = this._refs.inspectorBodyEl;
      const item = snap.contexts.find(c => c.current.id === this._selection.id);
      if (!item) return;
      this._refs.inspectTypeEl.textContent = "context";
      body.replaceChildren(createEl(this._doc, "h3", "", item.current.title));
      for (const version of [...item.history].reverse()) {
        const label = "Version " + version.version + " · " + version.status;
        body.append(createEl(this._doc, "h4", "section-label", label),
          createEl(this._doc, "pre", "local-result-pre", version.content.text));
      }
      return;
    }
    if (this._selection.type === "task") {
      this._renderTaskInspector(this._selection.id, snap);
      return;
    }
    this.inspectorView.render({
      selection: this._selection,
      snapshot: this._toViewSnapshot(snap),
      policyStore: this.policyStore,
    });
    const presets = this._refs.inspectorBodyEl.querySelector(".dir-presets");
    if (presets) {
      const help = this._refs.editConnectionsBtn.getAttribute("data-help");
      for (const button of presets.querySelectorAll("button")) button.setAttribute("data-help", help);
      const explain = createEl(this._doc, "button", "context-help", "Direction help");
      explain.type = "button";
      explain.setAttribute("aria-label", "Direction and permissions");
      explain.setAttribute("aria-description", help);
      explain.setAttribute("data-help", help);
      presets.parentNode.insertBefore(explain, presets);
    }
    if (this._selection.type === "agent") this._decorateAgentInspector(snap);
  }

  // Contextual actions for the selected agent, placed right under its name.
  _decorateAgentInspector(snap) {
    const agent = snap.agents.find((a) => a.id === this._selection.id);
    if (!agent) return;
    const body = this._refs.inspectorBodyEl;
    const bar = createEl(this._doc, "div", "inspector-actions");
    const add = (label, cls, title, handler) => {
      const btn = createEl(this._doc, "button", cls, label);
      btn.type = "button";
      btn.title = title;
      btn.addEventListener("click", handler);
      bar.appendChild(btn);
    };
    if (agent.id === "orchestrator") {
      add("Add agent", "primary", "Open the Agents tab to add a worker", () => {
        this._showGuideTarget(["agents", "wbAgentName"]);
      });
    } else {
      add("New task", "primary", `Create a task for ${agent.name}`, () =>
        this._openNewTask(agent.id)
      );
    }
    add("Edit connections", "", `Change who ${agent.name} can send to or receive from`, () =>
      this._openConnections(agent.id)
    );
    body.insertBefore(bar, body.childNodes[1] || null);

    // Expose latest succeeded task result for this agent with convenient Copy result access.
    const latestSucceeded = snap.tasks.findLast(
      (t) =>
        t.task.assignedAgentId === agent.id &&
        t.task.status === "succeeded" &&
        typeof t.result?.output === "string"
    );
    if (latestSucceeded) {
      const resultSection = createEl(this._doc, "div", "agent-latest-result");
      resultSection.append(
        createEl(this._doc, "div", "section-label", "Latest task result"),
        createEl(this._doc, "p", "small muted", shortText(latestSucceeded.task.description, 80))
      );
      const viewBtn = createEl(this._doc, "button", "", "View result");
      viewBtn.type = "button";
      viewBtn.id = "agentViewResult";
      viewBtn.addEventListener("click", () => this._openTaskResult(latestSucceeded.task.id));
      const copyCtrl = appendResultCopy(this._doc, resultSection, latestSucceeded.result.output, {
        id: "agentCopyResult",
      });
      if (copyCtrl?.row) {
        copyCtrl.row.insertBefore(viewBtn, copyCtrl.row.firstChild);
      }
      const noteEl = body.querySelector(".permission-note");
      body.insertBefore(resultSection, noteEl || null);
    }
  }

  _renderTaskInspector(taskId, snap) {
    this._refs.inspectTypeEl.textContent = "task";
    const body = this._refs.inspectorBodyEl;
    body.replaceChildren();
    const item = snap.tasks.find((t) => t.task.id === taskId);
    if (!item) {
      body.appendChild(createEl(this._doc, "p", "detail-desc", "Selected task was cleared."));
      return;
    }

    const { task, result, telemetry, efficiencyDecision, contextRefs } = item;
    const agentNames = Object.fromEntries(snap.agents.map((a) => [a.id, a.name]));
    const originTask =
      this._inspectorOriginTaskId && this._inspectorOriginTaskId !== task.id
        ? snap.tasks.find((t) => t.task.id === this._inspectorOriginTaskId)
        : null;
    if (originTask) {
      const backBtn = createEl(
        this._doc,
        "button",
        "btn-inline inspector-back-btn",
        `← Back to "${shortText(originTask.task.description, 32)}"`
      );
      backBtn.type = "button";
      backBtn.id = "inspectorBackTaskBtn";
      backBtn.title = `Return to originating task: ${originTask.task.description}`;
      backBtn.addEventListener("click", () => {
        const backId = originTask.task.id;
        this._inspectorOriginTaskId = null;
        this._openTaskResult(backId, { keepTab: true });
      });
      body.appendChild(backBtn);
    }

    const header = createEl(this._doc, "div", "detail-name");
    const heading = createEl(this._doc, "h3", "", task.description);
    heading.id = "inspectorHeading";
    heading.setAttribute("tabindex", "-1");
    header.appendChild(heading);
    body.appendChild(header);

    const statusLine = createEl(this._doc, "div", "wb-status-line");
    statusLine.append(
      createEl(
        this._doc,
        "span",
        `task-status-badge mono status-${task.status}`,
        statusLabel(task.status)
      ),
      createEl(
        this._doc,
        "span",
        "small muted",
        `${STATUS_HELP[task.status] || ""} · ${agentNames[task.assignedAgentId] || "Unassigned"}`
      )
    );
    body.appendChild(statusLine);

    // Contextual actions for this task
    const actions = createEl(this._doc, "div", "inspector-actions");
    const addAction = (label, cls, handler, title, disabled = false) => {
      const btn = createEl(this._doc, "button", cls, label);
      btn.type = "button";
      if (title) btn.title = title;
      btn.disabled = disabled;
      btn.addEventListener("click", handler);
      actions.appendChild(btn);
    };
    if (task.status === "queued") {
      addAction(
        "Run task",
        "primary",
        () => void this._handleStartTask(task.id),
        snap.executionState.busy ? "Another task is running." : "Run this queued task",
        this._busyForm || snap.executionState.busy
      );
    }
    if (["queued", "running", "pending"].includes(task.status)) {
      addAction("Cancel task", "btn-danger", () => this._handleCancelTask(task.id));
    }
    if (task.status === "succeeded") {
      addAction(
        "Duplicate task",
        "",
        () => void this._handleDuplicateTask(item),
        "Queue an identical task and see UAO's redundancy recommendation",
        this._busyForm || snap.exampleRunning || this._duplicating
      );
    }
    if (actions.childNodes.length > 0) body.appendChild(actions);

    // Result first: this is what the visitor is looking for after running a task.
    body.appendChild(createEl(this._doc, "div", "section-label", "Result"));
    if (result) {
      const text =
        result.output !== null
          ? result.output
          : result.error
            ? result.error.code === "simulated_task_failure"
              ? "Simulated failure. Run a new task without [simulate:fail]."
              : "Task failed. Check the agent and context before retrying."
            : "(no output)";
      body.appendChild(createEl(this._doc, "pre", "local-result-pre mono", text));
      this._taskResultCopyControl =
        typeof result.output === "string"
          ? appendResultCopy(this._doc, body, result.output)
          : null;
      body.appendChild(
        createEl(
          this._doc,
          "p",
          "small muted",
          "Simulated output from the deterministic browser provider, not a real model."
        )
      );
    } else {
      const waiting =
        task.status === "running"
          ? "The agent is working. The result appears here when it finishes."
          : task.status === "cancelled"
            ? "Cancelled before it produced a result."
            : "No result yet. Press Run task to execute it.";
      body.appendChild(createEl(this._doc, "p", "small muted", waiting));
    }

    if (item.expiredRecommendation) {
      const reason = contextRefs.some(ref => ref.status === "invalidated") ? "attached context was invalidated"
        : task.status !== "queued" ? "task is no longer queued" : "the previous match is no longer available";
      body.appendChild(createEl(this._doc, "p", "small", "Recommendation expired: " + reason + "."));
    }
    if (this._isRecommendation(efficiencyDecision)) {
      const descById = Object.fromEntries(snap.tasks.map((t) => [t.task.id, t.task.description]));
      const exp = explainDecision(efficiencyDecision, descById, task.description, contextRefs);
      body.appendChild(createEl(this._doc, "div", "section-label", "Efficiency recommendation"));
      const box = createEl(this._doc, "div", "wb-rec");
      box.append(
        createEl(this._doc, "strong", "", exp.title),
        createEl(this._doc, "p", "small", exp.body)
      );
      if (efficiencyDecision.candidateTaskId) {
        const open = createEl(this._doc, "button", "", "View matching task");
        open.type = "button";
        open.id = "viewMatchingTaskBtn";
        open.addEventListener("click", () =>
          this._openTaskResult(efficiencyDecision.candidateTaskId, {
            keepTab: true,
            originTaskId: task.id,
          })
        );
        box.appendChild(open);
      }
      body.appendChild(box);
    }

    if (contextRefs.length > 0) {
      body.appendChild(createEl(this._doc, "div", "section-label", "Attached context"));
      const rlist = createEl(this._doc, "div", "local-obs-list");
      for (const ref of contextRefs) {
        const title = snap.contexts.find((c) => c.current.id === ref.contextId)?.current.title;
        const label = `${title || ref.contextId} v${ref.version}`;
        const line = ref.stale
          ? ref.status === "invalidated"
            ? `${label}: invalidated. It is no longer valid and cannot be attached to new tasks.`
            : `${label}: outdated. The context is now v${ref.latestVersion}; this task used the older version. Duplicate keeps this version. Use in task on the current entry starts a new draft with the latest version.`
          : `${label}: current.`;
        rlist.appendChild(
          createEl(this._doc, "div", ref.stale ? "small text-warn" : "small local-obs-row", line)
        );
      }
      body.appendChild(rlist);
    }

    // Technical details stay collapsed by default.
    const details = createEl(this._doc, "details", "wb-options");
    details.appendChild(createEl(this._doc, "summary", "", "Technical details"));
    const dl = createEl(this._doc, "dl", "facts compact");
    addFact(this._doc, dl, "Task ID", task.id, "mono");
    addFact(this._doc, dl, "Priority", task.priority, "mono");
    if (telemetry) {
      addFact(this._doc, dl, "Execution (browser clock)", formatDurationMs(telemetry.executionMs), "mono");
      addFact(this._doc, dl, "Queue wait", formatDurationMs(telemetry.queueMs), "mono");
      addFact(this._doc, dl, "Lifetime", formatDurationMs(telemetry.lifetimeMs), "mono");
      addFact(this._doc, dl, "Provider", telemetry.simulated ? "Simulated" : "Real", "mono text-warn");
      addFact(this._doc, dl, "Tokens / Cost / Quota", "Unknown", "mono muted");
      addFact(this._doc, dl, "Human activity", "Unknown", "mono muted");
    }
    if (item.expiredRecommendation) {
      addFact(this._doc, dl, "Historical decision (expired)", item.expiredRecommendation.kind, "mono");
    }
    if (efficiencyDecision) {
      addFact(this._doc, dl, "Decision", efficiencyDecision.kind, "mono");
      addFact(this._doc, dl, "Reason code", efficiencyDecision.reason, "mono");
      if (isHistoricalContextReuse(efficiencyDecision, contextRefs)) {
        addFact(
          this._doc,
          dl,
          "Context currency",
          "Historical version (superseded)",
          "mono text-warn"
        );
      }
      if (Array.isArray(efficiencyDecision.limitations) && efficiencyDecision.limitations.length > 0) {
        addFact(this._doc, dl, "Limitations", efficiencyDecision.limitations.join(", "), "mono");
      }
      addFact(this._doc, dl, "Applied automatically", "No (advisory)", "mono");
      addFact(this._doc, dl, "Measured savings", "Unknown", "mono muted");
    }
    details.appendChild(dl);
    body.appendChild(details);
  }

  _renderActivity(snap) {
    this.activityView.render({
      events: snap.events,
      filter: this._activityFilter,
      selectedEventId:
        this._selection.type === "event" ? this._selection.id : null,
    });
  }

  _renderSummary(snap) {
    if (!this._refs.summaryBodyEl) return;
    if (this._refs.summaryModeEl) {
      this._refs.summaryModeEl.textContent = "Browser engine · Simulated";
    }
    const eff = snap.efficiencySummary;
    const m = snap.executionMetrics;
    const activeAgents = snap.agents.filter(
      (a) => snap.agentStatuses[a.id] === "Working"
    ).length;

    const dl = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl, "Tasks run", String(eff.executed), "mono");
    addFact(this._doc, dl, "Queued", String(eff.pending), "mono");
    addFact(this._doc, dl, "Denied by permissions", String(snap.counts.denied), "mono");
    addFact(this._doc, dl, "Reuse recommended", String(eff.reuseRecommended), "mono");
    const more = createEl(this._doc, "details", "wb-options");
    more.open = this._effOpen.summary === true;
    more.addEventListener("toggle", () => {
      this._effOpen.summary = more.open;
    });
    more.appendChild(createEl(this._doc, "summary", "", "More metrics"));
    const dl2 = createEl(this._doc, "dl", "facts");
    addFact(this._doc, dl2, "Cancelled before run", String(eff.cancelledWithoutInvocation), "mono");
    addFact(this._doc, dl2, "Redundancy detected", String(eff.redundancyDetected), "mono");
    addFact(this._doc, dl2, "Active agents", String(activeAgents), "mono");
    addFact(
      this._doc,
      dl2,
      "Browser execution time",
      formatDurationMs(m.summedExecutionMs),
      "mono"
    );
    addFact(this._doc, dl2, "Effective human activity", "Unknown", "mono muted");
    addFact(this._doc, dl2, "Tokens / cost / quota", "Unknown", "mono muted");
    addFact(this._doc, dl2, "Measured savings", "Unknown (advisory)", "mono muted");
    more.appendChild(dl2);

    const progress = createEl(this._doc, "div", "progress");
    const total = snap.tasks.length;
    const terminal = snap.tasks.filter(
      (t) =>
        t.task.status === "succeeded" ||
        t.task.status === "failed" ||
        t.task.status === "cancelled"
    ).length;
    const pct = total > 0 ? Math.round((terminal / total) * 100) : 0;
    const bar = createEl(this._doc, "div");
    bar.style.width = `${pct}%`;
    progress.appendChild(bar);

    const footerNote = createEl(
      this._doc,
      "p",
      "small muted mono",
      `${terminal} / ${total} terminal tasks · ${eff.evaluated} evaluated · ${snap.contexts.length} shared context`
    );
    footerNote.style.marginTop = "8px";

    this._refs.summaryBodyEl.replaceChildren(dl, more, progress, footerNote);
  }

  _renderFooter(snap) {
    this._refs.footerStatusEl.textContent =
      "Browser engine (TaskEngine + PermissionEngine) · Simulated deterministic provider · No backend, keys, or external calls";
    const routeCount = this.policyStore.getDirectedPermissionCount();
    const auditSnap = snap.auditSnapshot;
    const auditSummary =
      auditSnap.droppedEntries > 0
        ? `${auditSnap.totalRecorded} audit decisions (${auditSnap.entries.length} retained)`
        : `${auditSnap.totalRecorded} audit decisions`;
    const metaSpan = createEl(
      this._doc,
      "span",
      "footer-policy-meta",
      `Policy v${snap.policyRevision} · ${routeCount} directed routes · `
    );
    const auditBtn = createEl(this._doc, "button", "footer-audit-btn mono", auditSummary);
    auditBtn.type = "button";
    auditBtn.id = "footerAuditBtn";
    auditBtn.title = "Open permission audit log in Efficiency";
    auditBtn.setAttribute("aria-label", `${auditSummary}. Open permission audit log`);
    auditBtn.addEventListener("click", () => this.openAuditLog());
    this._refs.footerPolicyEl.replaceChildren(metaSpan, auditBtn);
  }

  dispose() {
    this.graphView.dispose();
    this._layout?.dispose();
    this._storage.dispose();
    clearTimeout(this._highlightTimer);
    this._disposeHelp();
    this.animator.clear();
    if (this._unsubWorkspace) this._unsubWorkspace();
    if (this._unsubPolicy) this._unsubPolicy();
  }
}

  // --- main.js ---

/**
 * Browser bootstrap for the Universal Agent Orchestrator public web edition.
 * Mounts the real in-browser TaskEngine / PermissionEngine workbench (`BrowserWorkbenchApp`).
 */

function mountDashboard(root = document, options = {}) {
  return new BrowserWorkbenchApp({ root, ...options });
}

if (typeof document !== "undefined") {
  const boot = () => {
    if (document.getElementById("network")) {
      window.__UAO_DASHBOARD__ = mountDashboard(document);
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}

})();
