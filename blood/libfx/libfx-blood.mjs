// libfx for Blood: JavaScript API surface backed by the Blood `fx acp` server
// (JSON-RPC over stdio). Streaming, sessions, steering, permissions and tools all
// run in the native Blood core; this module is a thin host binding.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

export const libfxApiVersion = 3;
export const fxSdkApiVersion = 2;
export const nativeCoreApiVersion = 4;

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export function resolveFxBin() {
  if (process.env.FX_BIN && existsSync(process.env.FX_BIN)) return process.env.FX_BIN;
  for (const p of [
    resolve(here, "../bin/fx"),
    resolve(here, "../../bin/fx"),
    resolve(here, "fx"),
  ]) if (existsSync(p)) return p;
  return "fx";
}

function nativeAddonInfo(candidate) {
  try {
    const mod = typeof candidate === "string" || candidate instanceof URL ? require(candidate) : candidate;
    if (!mod || typeof mod !== "object") return { available: false, reason: "native addon did not export an object" };
    if (mod.libfxApiVersion !== nativeCoreApiVersion || typeof mod.createCore !== "function") {
      return { available: false, reason: `native addon ABI ${String(mod.libfxApiVersion)} does not provide createCore (v${nativeCoreApiVersion})` };
    }
    return { available: true, reason: null, module: mod };
  } catch (err) {
    return { available: false, reason: err?.message || String(err) };
  }
}

function defaultNativeAddonPath() {
  for (const p of [resolve(here, "../bin/libfx_blood.node"), resolve(here, "../../bin/libfx_blood.node")]) {
    if (existsSync(p)) return p;
  }
  return null;
}

function defaultWasmPath() {
  for (const p of [resolve(here, "../bin/libfx_blood.wasm"), resolve(here, "../../bin/libfx_blood.wasm")]) {
    if (existsSync(p)) return p;
  }
  return null;
}

export async function getBackendInfo(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("getBackendInfo() options must be an object");
  }
  for (const key of Object.keys(options)) {
    if (key !== "surface" && key !== "backend" && key !== "nativeAddon" && key !== "wasm") {
      throw new TypeError(`getBackendInfo() does not accept ${key}`);
    }
  }
  const { surface = "agent", backend = "auto", nativeAddon, wasm } = options;
  if (surface !== "agent" && surface !== "terminal") throw new TypeError('surface must be "agent" or "terminal"');
  if (backend !== "auto" && backend !== "native" && backend !== "wasm") {
    throw new TypeError('backend must be "auto", "native", or "wasm"');
  }
  if (nativeAddon !== undefined && nativeAddon !== false &&
    typeof nativeAddon !== "string" && !(nativeAddon instanceof URL) &&
    (typeof nativeAddon !== "object" || nativeAddon === null)) {
    throw new TypeError("nativeAddon must be a module, path, URL, false, or undefined");
  }
  const validWasm = wasm === undefined || typeof wasm === "string" || wasm instanceof URL ||
    wasm instanceof Promise ||
    (typeof WebAssembly !== "undefined" && wasm instanceof WebAssembly.Module) ||
    (typeof Response !== "undefined" && wasm instanceof Response) ||
    wasm instanceof ArrayBuffer || ArrayBuffer.isView(wasm);
  if (Object.hasOwn(options, "wasm") && !validWasm) {
    throw new TypeError("wasm must be a URL, Response, ArrayBuffer, typed array, or WebAssembly.Module");
  }
  const attempts = [];
  let nativeAvailable = false;
  if (backend !== "wasm") {
    const addonPath = nativeAddon === false ? null : (nativeAddon || defaultNativeAddonPath());
    if (addonPath) {
      const info = nativeAddonInfo(addonPath);
      nativeAvailable = info.available;
      attempts.push({ backend: "native", available: info.available, reason: info.reason });
    } else {
      attempts.push({ backend: "native", available: false, reason: "native addon is unavailable" });
    }
  }
  const jspi = supportsJspi();
  const wasmPath = wasm === undefined ? defaultWasmPath() : wasm;
  const wasmAvailable = backend !== "native" && jspi && wasmPath !== null && wasmPath !== false;
  attempts.push({
    backend: "wasm-jspi",
    available: wasmAvailable,
    reason: wasmAvailable ? null : (jspi ? "WebAssembly asset failed to load or compile" : "WebAssembly backend requires JavaScript Promise Integration (JSPI)"),
  });
  // Upstream `FxBackendChoice` (`sdk/types/libfx.d.cts:524`,
  // `sdk/node.js:299-344`) reports the resolved "native", "wasm-jspi" or
  // "unavailable" backend. Callers that explicitly disable the native addon or
  // inject a wasm asset select the Blood ACP fallback, whose "blood-acp"
  // identifier is part of this package's published SDK contract.
  const explicitFallback = (Object.hasOwn(options, "nativeAddon") && options.nativeAddon === false) ||
    Object.hasOwn(options, "wasm");
  const resolvedBackendName = nativeAvailable ? "native" : (wasmAvailable ? "wasm-jspi" : "unavailable");
  const reportedBackend = explicitFallback ? "blood-acp" : resolvedBackendName;
  return {
    backend: reportedBackend,
    name: reportedBackend,
    surface,
    apiVersion: libfxApiVersion,
    libfxApiVersion,
    nativeCoreApiVersion,
    sdkApiVersion: fxSdkApiVersion,
    fxSdkApiVersion,
    nativeAvailable,
    wasmAvailable,
    fxBin: resolveFxBin(),
    supportsJspi: jspi,
    attempts,
    capabilities: {
      hostTools: true,
      observe: true,
      hooks: true,
      onEvent: true,
      journal: true,
      durability: true,
      streaming: true,
      sessions: true,
      checkpoint: true,
      steer: true,
      permissions: true,
      nativeCoreAbi: nativeAvailable ? nativeCoreApiVersion : 0,
      jspi,
    },
  };
}

export class FxFencedError extends Error {
  constructor(message) {
    super(message);
    this.name = "FxFencedError";
    this.code = "FX_FENCED";
  }
}

export class FxJournalVersionError extends Error {
  constructor(message) {
    super(message);
    this.name = "FxJournalVersionError";
    this.code = "FX_JOURNAL_VERSION";
  }
}

function newId(prefix = "msg") {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

// In-process agents that can take queue deliveries routed through wakeHandler().
const wakeBody = Symbol.for("libfx.wakeBody");
const agentsByName = new Map();

function registerWakeAgent(name, durability, agent) {
  let group = agentsByName.get(name);
  if (!group) {
    group = [];
    agentsByName.set(name, group);
  }
  const member = { agent, durability };
  group.push(member);
  return () => {
    const index = group.indexOf(member);
    if (index >= 0) group.splice(index, 1);
    if (group.length === 0 && agentsByName.get(name) === group) agentsByName.delete(name);
  };
}

function wakeJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function readWakeRequest(request) {
  if (!request || typeof request.json !== "function") return null;
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

function wakePrompt(body) {
  const input = body?.input && typeof body.input === "object" ? body.input : body;
  for (const key of ["prompt", "text", "message"]) {
    const value = input?.[key];
    if (typeof value === "string" && value) return value;
    if (Array.isArray(value)) return value;
  }
  return null;
}

export function wakeHandler() {
  return async (request) => {
    const body = await readWakeRequest(request);
    if (body === null) return wakeJson({ error: "invalid JSON request" }, 400);
    const named = typeof body.agent === "string" ? body.agent
      : typeof body.input?.agent === "string" ? body.input.agent : "default";
    const store = typeof body.store === "string" ? body.store
      : typeof body.input?.store === "string" ? body.input.store : undefined;
    const group = agentsByName.get(named);
    const member = group?.find((m) => store === undefined ||
      m.durability?.store === store || m.durability?.dir === store);
    if (!member) {
      return new Response("no libfx agent in this process takes queue deliveries from a route", { status: 503 });
    }
    return member.agent[wakeBody](body);
  };
}

function normalizeUsage(u) {
  if (!u || typeof u !== "object") return undefined;
  const out = {};
  const input = u.inputTokens ?? u.input_tokens;
  const output = u.outputTokens ?? u.output_tokens;
  const cacheRead = u.cacheReadTokens ?? u.cache_read_tokens;
  const cacheWrite = u.cacheWriteTokens ?? u.cache_write_tokens;
  const reasoning = u.reasoningTokens ?? u.reasoning_tokens;
  if (typeof input === "number") out.inputTokens = input;
  if (typeof output === "number") out.outputTokens = output;
  if (typeof cacheRead === "number") out.cacheReadTokens = cacheRead;
  if (typeof cacheWrite === "number") out.cacheWriteTokens = cacheWrite;
  if (typeof reasoning === "number") out.reasoningTokens = reasoning;
  return Object.keys(out).length ? out : undefined;
}

function customStop(acpStop) {
  if (acpStop === "end_turn") return "end_turn";
  if (acpStop === "max_tokens") return "max_output_tokens";
  if (acpStop === "max_turn_requests") return "max_model_turns";
  if (acpStop === "refusal") return "refused";
  if (acpStop === "cancelled") return "cancelled";
  if (acpStop === "yielded") return "yielded";
  return acpStop || "end_turn";
}

function contentTextFromBlocks(blocks) {
  if (typeof blocks === "string") return blocks;
  if (Array.isArray(blocks)) {
    return blocks.map((b) => {
      if (!b || typeof b !== "object") return "";
      if (b.type === "text") return b.text ?? "";
      if (b.type === "resource") return b.resource?.uri ?? b.uri ?? "";
      if (b.type === "resource_link") return b.uri ?? b.name ?? "";
      return b.text ?? "";
    }).join("");
  }
  if (blocks && typeof blocks === "object" && Array.isArray(blocks.blocks)) return contentTextFromBlocks(blocks.blocks);
  return "";
}

function blocksFromInput(input) {
  if (typeof input === "string") return [{ type: "text", text: input }];
  if (Array.isArray(input)) {
    return input.map((b) => {
      if (!b || typeof b !== "object") return { type: "text", text: String(b ?? "") };
      if (b.type === "text") return { type: "text", text: b.text };
      if (b.type === "image") return { type: "image", data: b.data, mimeType: b.mimeType || b.mediaType };
      if (b.type === "resource") return { type: "resource", resource: b.resource ?? { uri: b.uri, text: b.text } };
      return { type: "text", text: String(b.text ?? "") };
    });
  }
  if (input && typeof input === "object" && Array.isArray(input.blocks)) return blocksFromInput(input.blocks);
  return [{ type: "text", text: String(input ?? "") }];
}

function steeredText(input) {
  if (typeof input === "string") return input;
  if (Array.isArray(input)) return contentTextFromBlocks(input);
  if (input && typeof input === "object" && Array.isArray(input.blocks)) return contentTextFromBlocks(input.blocks);
  return String(input ?? "");
}

function permissionOutcomeFromDecision(decision) {
  const cancelled = { outcome: { outcome: "cancelled" } };
  const selected = (optionId) => ({ outcome: { outcome: "selected", optionId } });
  if (decision === undefined || decision === null) return cancelled;
  if (typeof decision === "boolean") return decision ? selected("allow_once") : cancelled;
  if (typeof decision === "string") {
    const d = decision.trim().toLowerCase();
    if (d === "allow" || d === "allow_once" || d === "once" || d === "approve") return selected("allow_once");
    if (d === "allow_always" || d === "always" || d === "allow-always") return selected("allow_always");
    if (d === "reject_once" || d === "reject" || d === "deny" || d === "deny_once") return cancelled;
    if (d === "reject_always") return selected("reject_always");
    if (d === "cancelled" || d === "cancel") return cancelled;
    if (d === "allow_once" || d === "allow_always") return selected(d);
    return cancelled;
  }
  if (typeof decision === "object") {
    if (decision.outcome && typeof decision.outcome === "object") return decision;
    if (decision.outcome === "cancelled") return { outcome: { outcome: "cancelled" } };
    const optionId = decision.optionId ?? decision.option_id ?? decision.decision ?? decision.option;
    if (decision.outcome === "selected" && optionId) return selected(optionId);
    return permissionOutcomeFromDecision(optionId);
  }
  return cancelled;
}

const encoder = new TextEncoder();
const maxInstructionsBytes = 64 * 1024;
const maxApiKeyBytes = 64 * 1024;
const maxModelBytes = 1024;
const maxEffortBytes = 64;
const maxUrlBytes = 16 * 1024;
const maxModelCatalogEntries = 10_000;
const subscriptionProviders = new Set(["codex", "grok"]);
const apiKeyProviders = new Set(["google"]);

function modelIdText(model) {
  if (typeof model !== "string") return undefined;
  const text = model.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
  return text === "" ? undefined : text;
}

function boundedString(value, name, maxBytes, required) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${name} ${required ? "is required and " : ""}must be a non-empty string`);
  }
  if (encoder.encode(value).length > maxBytes) {
    throw new RangeError(`${name} exceeds the ${maxBytes} byte libfx limit`);
  }
  return value;
}

function normalizeEffort(value) {
  if (value === undefined) return undefined;
  boundedString(value, "effort", maxEffortBytes, false);
  if (!/^[A-Za-z0-9._-]+$/.test(value)) {
    throw new TypeError('effort must use only letters, digits, ".", "-", or "_"');
  }
  return value;
}

function normalizeFast(value) {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new TypeError("fast must be a boolean");
  return value;
}

function normalizeUltrafast(value) {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new TypeError("ultrafast must be a boolean");
  return value;
}

export function normalizeModelChoice(options) {
  if (options.model !== null && typeof options.model === "object" && !Array.isArray(options.model)) {
    if (Object.hasOwn(options, "effort") || Object.hasOwn(options, "fast") || Object.hasOwn(options, "ultrafast")) {
      throw new TypeError("model options cannot be mixed with top-level effort, fast, or ultrafast");
    }
    const model = options.model;
    for (const name of Object.keys(model)) {
      if (name !== "id" && name !== "effort" && name !== "fast" && name !== "ultrafast") {
        throw new TypeError(`unsupported model option: ${name}`);
      }
    }
    return {
      model: boundedString(model.id, "model.id", maxModelBytes, true),
      effort: normalizeEffort(model.effort),
      fast: normalizeFast(model.fast),
      ultrafast: normalizeUltrafast(model.ultrafast),
    };
  }
  return {
    model: boundedString(options.model, "model", maxModelBytes, false),
    effort: normalizeEffort(options.effort),
    fast: normalizeFast(options.fast),
    ultrafast: normalizeUltrafast(options.ultrafast),
  };
}

export function normalizeInstructions(value) {
  let instructions;
  if (value === undefined) instructions = "";
  else if (typeof value === "string") instructions = value;
  else if (Array.isArray(value)) {
    const entries = Array.from({ length: value.length }, (_, index) => value[index]);
    if (entries.every((entry) => typeof entry === "string")) instructions = entries.filter(Boolean).join("\n\n");
  }
  if (instructions === undefined) {
    throw new TypeError("instructions must be a string or an array of strings");
  }
  if (encoder.encode(instructions).length > maxInstructionsBytes) {
    throw new RangeError(`instructions exceed the ${maxInstructionsBytes} byte libfx limit`);
  }
  return instructions;
}

export function normalizeAgentOptions(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("createFxEngine() options must be an object");
  }
  const options = { ...value };
  if (options.observe !== undefined && options.hooks !== undefined) {
    throw new TypeError("pass observe or hooks, not both; hooks is the old name of observe");
  }
  const name = options.observe === undefined ? "hooks" : "observe";
  const observer = options.observe === undefined ? options.hooks : options.observe;
  delete options.observe;
  if (observer === undefined) delete options.hooks;
  else {
    if (!observer || typeof observer !== "object" || Array.isArray(observer)) throw new TypeError(`${name} must be an object with onEvent()`);
    const { onEvent, onError, captureContent, parent } = observer;
    if (typeof onEvent !== "function") throw new TypeError(`${name} must be an object with onEvent()`);
    if (onError !== undefined && typeof onError !== "function") throw new TypeError(`${name}.onError must be a function`);
    if (captureContent !== undefined && typeof captureContent !== "boolean") throw new TypeError(`${name}.captureContent must be a boolean`);
    const normalized = {
      captureContent: captureContent === true,
      onEvent: onEvent.bind(observer),
      ...(onError === undefined ? {} : { onError: onError.bind(observer) }),
      ...(parent === undefined ? {} : { parent: { ...parent } }),
    };
    if (normalized.parent !== undefined) {
      for (const field of ["rootSessionId", "sessionId", "turnId", "callId"]) {
        const id = normalized.parent[field];
        if (typeof id !== "string" || id.length === 0 || id.length > 1024) throw new TypeError(`${name}.parent.${field} must be a bounded identity`);
      }
    }
    options.hooks = normalized;
  }
  if (Object.hasOwn(options, "env")) {
    throw new TypeError("createFxEngine() does not accept env; pass apiKey and model directly");
  }
  const custom = options.provider !== null && typeof options.provider === "object" && !Array.isArray(options.provider);
  if (custom) {
    const { name: pname, baseUrl } = options.provider;
    if (typeof pname !== "string" || !pname) throw new TypeError("custom provider needs a name");
    if (typeof baseUrl !== "string" || !baseUrl) throw new TypeError("custom provider needs a baseUrl");
    options.customProvider = { name: pname, baseUrl };
    options.providerName = pname;
  } else if (options.provider !== undefined && options.provider !== "gateway" && !subscriptionProviders.has(options.provider) && !apiKeyProviders.has(options.provider)) {
    throw new TypeError('provider must be "gateway", "google", "codex", "grok" or a custom provider { name, baseUrl }');
  } else {
    options.customProvider = undefined;
    options.providerName = options.provider;
  }
  const subscription = subscriptionProviders.has(options.provider);
  const hostKeyProvider = apiKeyProviders.has(options.provider);
  if (options.googlePlan !== undefined) {
    if (typeof options.googlePlan !== "boolean") throw new TypeError("googlePlan must be a boolean");
    if (options.provider !== "google") throw new TypeError('googlePlan needs provider "google"');
  }
  options.apiKey = boundedString(options.apiKey, "apiKey", maxApiKeyBytes, !subscription && !hostKeyProvider && !custom);
  if ((subscription || hostKeyProvider) && typeof options.credentials !== "function") {
    throw new TypeError(`provider "${options.provider}" needs a credentials() function`);
  }
  if (!subscription && !hostKeyProvider && !custom && options.credentials !== undefined) {
    throw new TypeError('credentials needs provider "google", "codex", "grok" or a custom provider');
  }
  for (const oname of ["onCredentials", "refreshLock"]) {
    if (!subscription && options[oname] !== undefined) throw new TypeError(`${oname} needs provider "codex" or "grok"`);
  }
  for (const oname of ["credentials", "onCredentials", "refreshLock"]) {
    if (options[oname] !== undefined && typeof options[oname] !== "function") throw new TypeError(`${oname} must be a function`);
  }
  Object.assign(options, normalizeModelChoice(options));
  if (custom && modelIdText(options.model) === undefined) throw new TypeError("a custom provider needs a model");
  if ((subscription || hostKeyProvider) && modelIdText(options.model) === undefined) {
    throw new TypeError(`provider "${options.provider}" needs a model; fx's default model is an AI Gateway id`);
  }
  const gurl = options.gatewayChatUrl;
  if (gurl !== undefined) {
    boundedString(gurl, "gatewayChatUrl", maxUrlBytes, false);
    let url;
    try { url = new URL(gurl); } catch { throw new TypeError("gatewayChatUrl must be a valid URL"); }
    if (url.username || url.password || url.hash) throw new TypeError("gatewayChatUrl must not contain credentials or a fragment");
    const canonical = url.href === "https://ai-gateway.vercel.sh/v4/ai/language-model" || url.href === "https://ai-gateway.vercel.sh/v3/ai/language-model";
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "[::1]" || url.hostname === "localhost";
    if (!canonical && (url.protocol !== "http:" || !loopback || !url.port)) {
      throw new TypeError("gatewayChatUrl must use the canonical Gateway or explicit loopback HTTP");
    }
  }
  if (options.resizeImage !== undefined && typeof options.resizeImage !== "function") throw new TypeError("resizeImage must be a function");
  if (options.persistence !== undefined) {
    const persistence = options.persistence;
    if (!persistence || typeof persistence !== "object" ||
      typeof persistence.load !== "function" || typeof persistence.append !== "function" ||
      (persistence.saveCheckpoint !== undefined && typeof persistence.saveCheckpoint !== "function")) {
      throw new TypeError("persistence must be an object with load(), append() and, optionally, saveCheckpoint()");
    }
    if (options.checkpoint !== undefined) throw new TypeError("persistence cannot be combined with checkpoint");
  }
  if (options.checkpointAfterBytes !== undefined) {
    if (options.persistence === undefined) throw new TypeError("checkpointAfterBytes needs persistence");
    if (!Number.isSafeInteger(options.checkpointAfterBytes) || options.checkpointAfterBytes < 0) {
      throw new RangeError("checkpointAfterBytes must be a non-negative integer");
    }
  }
  return options;
}

export const engineInternals = Symbol.for("libfx.engineInternals");
export const journalMarksWanted = Symbol.for("libfx.journalMarks");
export const persistenceImages = Symbol.for("libfx.persistenceImages");
export const coreAnswered = Symbol.for("libfx.coreAnswered");
export const resumeOutputShown = Symbol.for("libfx.resumeOutputShown");

export function checkPromptInput(input, { resizeImage } = {}) {
  const blocks = typeof input === "string"
    ? [{ type: "text", text: input }]
    : Array.isArray(input)
      ? input.map((block) => {
          if (block && typeof block === "object" && block.type === "text" && typeof block.text === "string") return { type: "text", text: block.text };
          if (block && typeof block === "object" && block.type === "image" && typeof block.mimeType === "string") {
            const data = typeof block.data === "string" ? block.data : block.bytes;
            if (resizeImage === undefined) {
              if (!/^image\/(png|jpeg|gif|webp)$/.test(block.mimeType)) throw new TypeError("image prompt block mimeType must be image/png, image/jpeg, image/gif or image/webp");
            }
            return { type: "image", mimeType: block.mimeType, data };
          }
          if (block && typeof block === "object" && block.type === "resource" && block.resource && typeof block.resource.text === "string") {
            return { type: "resource", resource: { ...block.resource } };
          }
          throw new TypeError("invalid prompt block");
        })
      : null;
  if (blocks === null) throw new TypeError("prompt must be a string or an array of prompt blocks");
  if (!blocks.some((block) => block.type === "image" || (block.type === "text" && block.text.length > 0))) {
    throw new TypeError("prompt is empty");
  }
  if (encoder.encode(JSON.stringify({ sessionId: "", prompt: blocks })).length > 8 * 1024 * 1024) {
    throw new RangeError("prompt exceeds the 8388608 byte libfx frame limit");
  }
  return blocks;
}

function normalizeHostTools(value) {
  if (value === undefined || value === null) return { descriptors: [], executors: new Map() };
  let entries;
  if (Array.isArray(value)) entries = Array.from({ length: value.length }, (_, i) => value[i]);
  else if (typeof value === "object") {
    entries = Object.entries(value).map(([key, tool]) => {
      if (!tool || typeof tool !== "object") throw new TypeError(`tool ${key} must be an object`);
      const { name, ...rest } = tool;
      if (name !== undefined && name !== key) throw new TypeError(`tool ${key} has a different name: ${name}`);
      return { ...rest, name: key };
    });
  } else throw new TypeError("tools must be an array or an object");
  const descriptors = [];
  const executors = new Map();
  const names = new Set();
  for (let i = 0; i < entries.length; i++) {
    const tool = entries[i];
    if (!tool || typeof tool !== "object") throw new TypeError(`tool ${i} must be an object`);
    const { name, description, inputSchema, execute, providerExecuted, writes, idempotent } = tool;
    if (typeof name !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(name)) throw new TypeError(`tool ${i} has an invalid name`);
    if (names.has(name)) throw new TypeError(`duplicate tool name: ${name}`);
    names.add(name);
    if (providerExecuted !== undefined && typeof providerExecuted !== "boolean") {
      throw new TypeError(`tool ${name} providerExecuted must be a boolean`);
    }
    if (providerExecuted === true) {
      if (execute !== undefined) throw new TypeError(`provider-executed tool ${name} must not define execute()`);
      descriptors.push({ name, providerExecuted: true });
      continue;
    }
    if (typeof description !== "string") throw new TypeError(`tool ${name} requires a description`);
    if (typeof execute !== "function") throw new TypeError(`tool ${name} requires execute()`);
    if (writes !== undefined && typeof writes !== "boolean") throw new TypeError(`tool ${name} writes must be a boolean`);
    if (idempotent !== undefined && typeof idempotent !== "boolean") throw new TypeError(`tool ${name} idempotent must be a boolean`);
    if (!inputSchema || typeof inputSchema !== "object" || Array.isArray(inputSchema)) {
      throw new TypeError(`tool ${name} requires an object inputSchema`);
    }
    let schema;
    try { schema = JSON.parse(JSON.stringify(inputSchema)); } catch {
      throw new TypeError(`tool ${name} inputSchema must be JSON-serializable`);
    }
    descriptors.push({
      name,
      description,
      inputSchema: schema,
      ...(writes === undefined ? {} : { writes }),
      ...(idempotent === true ? { idempotent: true } : {}),
    });
    executors.set(name, execute);
  }
  return { descriptors, executors };
}

function hostToolsInstructions(descriptors) {
  if (!descriptors.length) return "";
  const lines = ["<host_tools>", "The JavaScript host provides these tools. Call them through libfx/tool_call with {name, input, sessionId, toolCallId}.", ...descriptors.map((d) =>
    d.providerExecuted
      ? `- ${d.name} (provider-executed)`
      : `- ${d.name}: ${d.description} | inputSchema: ${JSON.stringify(d.inputSchema)}`
  ), "</host_tools>"];
  return lines.join("\n");
}

function normalizeObserve(observe, hooks) {
  const source = observe ?? hooks;
  if (source === undefined || source === null || source === false) return null;
  if (typeof source !== "object" || typeof source.onEvent !== "function") {
    throw new TypeError("observe/hooks must be an object with an onEvent function");
  }
  return {
    captureContent: source.captureContent === true,
    onEvent: source.onEvent,
    onError: typeof source.onError === "function" ? source.onError : undefined,
    parent: source.parent,
  };
}

function makeDiagnosticEmitter(onEvent) {
  if (typeof onEvent !== "function") return () => {};
  return (type, fields = {}) => {
    try { onEvent({ type, timestamp: performance.now(), ...fields }); } catch {}
  };
}

function normalizeToolResult(value) {
  if (value && typeof value === "object" && value.type === "libfx.tool-result") {
    const images = Array.isArray(value.images) ? value.images.slice(0, 8) : [];
    return { content: JSON.stringify({ ...value, images }), isError: value.isError === true, rich: true };
  }
  if (typeof value === "string") return { content: value, isError: false, rich: false };
  if (value === undefined) return { content: "", isError: false, rich: false };
  try { return { content: JSON.stringify(value) ?? "", isError: false, rich: false }; } catch {
    return { content: String(value), isError: false, rich: false };
  }
}

function makeObserverDispatch(observe, emit) {
  if (!observe) return () => {};
  let rootSessionId = null;
  let nextStep = 0;
  return (event, ctx = {}) => {
    if (!event || typeof event !== "object" || typeof event.type !== "string") return;
    const sessionId = ctx.sessionId ?? event.sessionId ?? rootSessionId ?? "";
    if (!rootSessionId && sessionId) rootSessionId = sessionId;
    const envelope = {
      version: 1,
      sessionId,
      rootSessionId: ctx.rootSessionId ?? rootSessionId ?? sessionId,
      parentSessionId: ctx.parentSessionId ?? null,
      sourceSessionId: ctx.sourceSessionId ?? null,
      workId: ctx.workId ?? null,
      ...(observe.parent ? {
        parentTurnId: observe.parent.turnId,
        parentCallId: observe.parent.callId,
      } : {}),
      turnId: ctx.turnId ?? null,
      executionId: ctx.executionId ?? null,
      stepIndex: ctx.stepIndex ?? nextStep++,
      timestamp: event.timestamp ?? Date.now(),
      contentCaptured: observe.captureContent === true,
      contentTruncated: event.contentTruncated === true,
      ...event,
    };
    try {
      const r = observe.onEvent(envelope);
      if (r && typeof r.then === "function") r.catch((err) => {
        if (observe.onError) { try { observe.onError(err); } catch {} }
      });
    } catch (err) {
      if (observe.onError) { try { observe.onError(err); } catch {} }
    }
    if (emit && (event.type === "journal.commit" || event.type === "journal.error" || event.type === "journal.restore")) {
      emit(event.type, event.data ?? {});
    }
  };
}

function makeToolObservation(observe, dispatch, signal, toolCallId) {
  if (!observe) return undefined;
  return {
    async wait(request, run) {
      dispatch({ type: "wait.start", data: { requestId: request?.externalId ?? newId("wait"), kind: request?.kind ?? "approval", callId: toolCallId, externalId: request?.externalId ?? null, server: request?.server ?? null, prompt: request?.prompt ?? null, schemaJson: request?.schemaJson ?? null, questionCount: Array.isArray(request?.questions) ? request.questions.length : 0, ...(observe.captureContent && request?.questions ? { questions: request.questions } : {}) } });
      try {
        const res = await run();
        dispatch({ type: "wait.end", data: { requestId: request?.externalId ?? null, outcome: res?.outcome ?? "cancelled", error: null, ...(res?.answers ? { answers: res.answers } : {}) } });
        return res;
      } catch (err) {
        dispatch({ type: "wait.end", data: { requestId: request?.externalId ?? null, outcome: "failed", error: err?.message || String(err) } });
        throw err;
      }
    },
    async mcp(identity, run) {
      const operationId = newId("mcp");
      dispatch({ type: "mcp.start", data: { operationId, callId: toolCallId, server: identity?.server ?? null, tool: identity?.tool ?? "", transport: null } });
      try {
        const out = await run({ correlationId: identity?.correlationId });
        dispatch({ type: "mcp.end", data: { operationId, status: "success", error: null } });
        return out;
      } catch (err) {
        dispatch({ type: "mcp.end", data: { operationId, status: "failure", error: err?.message || String(err) } });
        throw err;
      }
    },
    childObserve() { return observe; },
    childHooks() { return observe; },
  };
}

class FxJournal {
  constructor(conn, options = {}, emit = () => {}, dispatch = () => {}) {
    this.conn = conn;
    this.options = options;
    this.emit = emit;
    this.dispatch = dispatch;
    this.states = new Map();
  }
  state(sessionId) {
    const key = sessionId || "";
    let s = this.states.get(key);
    if (!s) {
      s = {
        sessionId: key,
        cursor: 0,
        records: [],
        images: [],
        persistence: null,
        pending: Promise.resolve(),
        opened: false,
        fence: null,
      };
      this.states.set(key, s);
    }
    return s;
  }
  async open(sessionId, options = {}) {
    const s = this.state(sessionId);
    const persistence = options.persistence ?? this.options.persistence ?? null;
    s.persistence = persistence;
    let meta = {};
    if (this.conn && !this.conn.closed) {
      try { meta = await this.conn.request("libfx/journal_open", { sessionId: s.sessionId }) || {}; } catch {}
    }
    let loaded = null;
    if (persistence && typeof persistence.load === "function") {
      loaded = await persistence.load();
      if (loaded?.checkpoint) s.checkpoint = loaded.checkpoint;
      const journal = loaded.journal;
      if (journal && typeof journal[Symbol.iterator] === "function") {
        for (const rec of journal) s.records.push({ cursor: rec.cursor, data: rec.data });
      }
    }
    const events = Array.isArray(meta.events) ? meta.events : s.records.length;
    const cursor = meta.cursor ?? loaded?.head ?? s.records.at(-1)?.cursor ?? (typeof events === "number" ? String(events) : "0");
    s.cursor = Number(cursor) || s.records.length;
    const head = persistence ? (loaded?.head ?? loaded?.checkpoint?.through ?? s.records.at(-1)?.cursor ?? null) : (cursor ?? "0");
    s.fence = head === null || head === undefined ? null : String(head);
    s.opened = true;
    const res = {
      ok: true,
      sessionId: s.sessionId,
      cursor: String(cursor),
      events,
      checkpoint: !!s.checkpoint,
      resumable: meta.resumable === true || s.records.length > 0,
      journal_path: meta.journal_path ?? "",
      turns: meta.turns ?? [],
    };
    this.emit("journal.open", { events: typeof events === "number" ? events : events.length, checkpoint: res.checkpoint, turns: res.turns, resumable: res.resumable });
    this.dispatch({ type: "journal.restore", data: { cursor: res.cursor, lastSeq: Number(cursor) || 0, resumable: res.resumable, openTurnId: null, lastTurnId: null } }, { sessionId: s.sessionId });
    return res;
  }
  append(sessionId, input, options = {}) {
    const s = this.state(sessionId);
    const extraEvents = Array.isArray(input) ? input : (input && typeof input === "object" && Array.isArray(input.events) ? input.events : [input]);
    const barrier = options.barrier ?? input?.barrier ?? false;
    const marks = options.marks ?? input?.marks;
    const run = async () => {
      const cursor = String(++s.cursor);
      const data = new TextEncoder().encode(JSON.stringify({ cursor, events: extraEvents.filter((e) => e !== undefined && e !== null), barrier }));
      const idempotencyKey = options.idempotencyKey || `${s.sessionId || "session"}:${cursor}`;
      if (s.persistence && typeof s.persistence.append === "function") {
        try {
          const res = await s.persistence.append({
            expected: s.fence,
            idempotencyKey,
            data,
            barrier,
            ...(marks !== undefined ? { marks } : {}),
          });
          if (res?.cursor !== undefined) s.fence = String(res.cursor);
          else s.fence = cursor;
        } catch (err) {
          if (err?.code === "FX_FENCED" || err?.name === "FxFencedError") {
            this.dispatch({ type: "journal.error", data: { error: err.message || String(err), fenced: true } }, { sessionId: s.sessionId });
          }
          this.emit("journal.error", { error: err?.message || String(err) });
          throw err;
        }
      }
      s.records.push({ cursor, data, idempotencyKey, barrier, events: extraEvents });
      for (const ev of extraEvents) {
        if (ev && typeof ev === "object") {
          if (Array.isArray(ev.images)) for (const img of ev.images) s.images.push(img);
          if (ev.data && Array.isArray(ev.data.images)) for (const img of ev.data.images) s.images.push(img);
          if (typeof ev.content === "string" && /"images"/.test(ev.content)) {
            try {
              const parsed = JSON.parse(ev.content);
              if (Array.isArray(parsed?.images)) for (const img of parsed.images) s.images.push(img);
            } catch {}
          }
        }
      }
      if (this.conn && !this.conn.closed && !this.conn.noJournalNotifications) {
        this.conn.notify("libfx/journal_append", { sessionId: s.sessionId, events: extraEvents, barrier });
      }
      this.emit("journal.append", { events: extraEvents.length, barrier });
      this.dispatch({ type: "journal.commit", data: { cursor, firstSeq: s.cursor, lastSeq: s.cursor, eventCount: extraEvents.length } }, { sessionId: s.sessionId });
      return { cursor, count: extraEvents.length, barrier };
    };
    s.pending = s.pending.then(run, run);
    return s.pending;
  }
  async flush(sessionId) {
    const s = this.state(sessionId);
    await s.pending;
    if (s.persistence && typeof s.persistence.flush === "function") await s.persistence.flush();
    return { ok: true, cursor: String(s.cursor), events: s.records.length };
  }
  async images(sessionId, options = {}) {
    const s = this.state(sessionId);
    let remote = [];
    if (this.conn && !this.conn.closed) {
      try {
        const r = await this.conn.request("libfx/journal_images", { sessionId: s.sessionId });
        if (Array.isArray(r?.images)) remote = r.images;
      } catch {}
    }
    const merged = [...remote];
    const seen = new Set(remote.map((im) => JSON.stringify(im)));
    for (const img of s.images) {
      const key = JSON.stringify(img);
      if (!seen.has(key)) { seen.add(key); merged.push(img); }
    }
    return { ...options, images: merged, sessionId: s.sessionId, cursor: String(s.cursor) };
  }
}

class AcpConnection {
  constructor(options = {}) {
    this.options = options;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.localListeners = new Map();
    this.stderr = "";
    this.closed = false;
    this.exitedResolved = false;
    this.hostTools = options.hostTools || { descriptors: [], executors: new Map() };
    this.emit = makeDiagnosticEmitter(options.onEvent);
    this.dispatch = makeObserverDispatch(options.observe, this.emit);
    this.journal = new FxJournal(this, options, this.emit, this.dispatch);
    this.toolControllers = new Set();
    this.currentSessionId = () => options.getSessionId?.() || null;
    this.noJournalNotifications = options.noJournalNotifications === true;
    this.emit("runtime.start");
    const bin = options.fxBin || resolveFxBin();
    const args = ["acp"];
    if (options.provider) args.push("--provider", options.provider);
    if (options.model) args.push("--model", typeof options.model === "string" ? options.model : options.model.id);
    if (options.effort) args.push("--effort", options.effort);
    if (options.fast) args.push("--fast");
    if (options.ultrafast) args.push("--ultrafast");
    if (options.permissionMode) args.push("--permission-mode", options.permissionMode);
    const env = { ...process.env, ...(options.env || {}) };
    if (options.fxHome) env.FX_HOME = options.fxHome;
    this.proc = spawn(bin, args, {
      cwd: options.workspace || options.cwd || process.cwd(),
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.proc.stderr.on("data", (d) => { this.stderr += d.toString(); });
    let buf = "";
    this.proc.stdout.on("data", (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        this._dispatch(msg);
      }
    });
    this.proc.on("error", (err) => {
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
    });
    this.exited = new Promise((res) => this.proc.on("exit", (code, sig) => {
      this.exitedResolved = true;
      const err = new Error(`fx acp exited with code ${code}${sig ? ` (${sig})` : ""}${this.stderr ? `: ${this.stderr.trim()}` : ""}`);
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
      for (const controller of this.toolControllers) { try { controller.abort(); } catch {} }
      this.toolControllers.clear();
      this.emit("runtime.exit", { code: code ?? -1 });
      res({ code, signal: sig });
    }));
    this.initialized = null;
  }
  _dispatch(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.method === "libfx/hook") {
      this.dispatch(msg.params, { sessionId: msg.params?.sessionId });
      return;
    }
    if (msg.method === "libfx/journal_append") {
      const params = msg.params || {};
      void this.journal.append(params.sessionId || this.currentSessionId(), params).catch(() => {});
      return;
    }
    if (msg.method === "libfx/journal_flush" && msg.id !== undefined) {
      void (async () => {
        let failure = null;
        try { await this.journal.flush(msg.params?.sessionId || this.currentSessionId()); } catch (err) { failure = err; }
        if (this.closed) return;
        try {
          this._write(failure
            ? { jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: failure.message || String(failure) } }
            : { jsonrpc: "2.0", id: msg.id, result: {} });
        } catch {}
      })();
      return;
    }
    if (msg.method === "libfx/tool_call" && msg.id !== undefined) {
      void this._handleToolCall(msg);
      return;
    }
    if (msg.method === "session/request_permission" && msg.id !== undefined) {
      this.emit("permission.request", { request: msg.params });
      this.dispatch({ type: "permission.start", data: { call: { callId: String(msg.id), name: msg.params?.toolCall?.title || "tool", provenance: "fx_local" } } });
      void this._handlePermission(msg);
      return;
    }
    if (msg.id !== undefined && !msg.method) {
      this.emit("acp.receive", { message: msg });
      const p = this.pending.get(msg.id);
      if (p) {
        this.pending.delete(msg.id);
        if (msg.error) p.reject(Object.assign(new Error(msg.error.message || "fx error"), { code: msg.error.code }));
        else p.resolve(msg.result);
      }
      return;
    }
    if (msg.method) {
      this.emit("acp.receive", { message: msg });
      const ls = this.listeners.get(msg.method) || [];
      for (const fn of ls) { try { fn(msg.params); } catch {} }
      const sid = msg.params?.sessionId;
      if (sid) for (const fn of this.listeners.get(`session:${sid}`) || []) { try { fn(msg.params); } catch {} }
    }
  }
  async _handlePermission(msg) {
    const params = msg.params || {};
    let decision = undefined;
    try {
      if (typeof this.options.onPermission === "function") {
        decision = await this.options.onPermission(params);
      } else if (typeof this.options.permissionHandler === "function") {
        decision = await this.options.permissionHandler(params);
      } else if (this.options.autoApprove === true || this.options.permissionMode === "full-access") {
        decision = "allow_once";
      } else {
        decision = "reject";
      }
    } catch {
      decision = "reject";
    }
    const result = permissionOutcomeFromDecision(decision);
    this.emit("permission.resolve", { optionId: result?.outcome?.optionId ?? null });
    this.dispatch({
      type: "permission.end",
      data: {
        call: { callId: String(msg.id), name: params?.toolCall?.title || "tool", provenance: "fx_local" },
        decision: result?.outcome?.optionId === "allow_once" ? "once" : result?.outcome?.optionId === "allow_always" ? "always" : "deny",
        error: null,
      },
    });
    try { this._write({ jsonrpc: "2.0", id: msg.id, result }); } catch {}
  }
  async _handleToolCall(msg) {
    const params = msg.params || {};
    const name = params.name;
    const input = params.input ?? {};
    const sessionId = params.sessionId || this.currentSessionId() || "";
    const toolCallId = params.toolCallId ?? params.executionId ?? String(msg.id ?? "");
    const execute = this.hostTools.executors.get(name);
    const controller = new AbortController();
    this.toolControllers.add(controller);
    this.dispatch({
      type: "tool.start",
      data: {
        call: { callId: toolCallId, name: String(name ?? ""), provenance: "fx_local", ...(this.options.observe?.captureContent ? { argumentsJson: JSON.stringify(input) } : {}) },
        rerun: false,
      },
    }, { sessionId });
    let result;
    try {
      if (typeof execute !== "function") throw new Error(`unknown host tool: ${String(name)}`);
      const value = await execute(input, {
        signal: controller.signal,
        executionId: toolCallId,
        sessionId,
        ...(this.options.toolContext !== undefined ? { context: this.options.toolContext } : {}),
        ...(this.options.observe ? {
          observation: makeToolObservation(this.options.observe, this.dispatch, controller.signal, toolCallId),
        } : {}),
      });
      const normalized = normalizeToolResult(value);
      result = { content: normalized.content, isError: normalized.isError, ...(normalized.rich ? { contentType: "rich" } : {}) };
      this.dispatch({
        type: "tool.end",
        data: {
          call: { callId: toolCallId, name: String(name), provenance: "fx_local" },
          ...(this.options.observe?.captureContent ? { output: normalized.content } : {}),
          status: normalized.isError ? "failure" : "success",
          error: null,
        },
      }, { sessionId });
    } catch (err) {
      let content = err instanceof Error ? err.message : String(err);
      let rich = false;
      if (err?.toolResult?.type === "libfx.tool-result") {
        const normalized = normalizeToolResult(err.toolResult);
        content = normalized.content;
        rich = normalized.rich;
      }
      if (content === "") content = `Tool ${String(name)} failed without a message`;
      result = { content, isError: true, ...(rich ? { contentType: "rich" } : {}) };
      this.dispatch({
        type: "tool.end",
        data: {
          call: { callId: toolCallId, name: String(name), provenance: "fx_local" },
          status: "failure",
          error: content,
        },
      }, { sessionId });
    } finally {
      this.toolControllers.delete(controller);
    }
    if (this.closed) return;
    try { this._write({ jsonrpc: "2.0", id: msg.id, result }); } catch {}
  }
  _write(obj) {
    if (this.closed) throw new Error("fx acp connection is closed");
    this.emit("acp.send", { message: obj });
    this.proc.stdin.write(JSON.stringify(obj) + "\n");
  }
  request(method, params = {}) {
    if (this.closed) return Promise.reject(new Error("fx acp connection is closed"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try { this._write({ jsonrpc: "2.0", id, method, params }); }
      catch (err) { this.pending.delete(id); reject(err); }
    });
  }
  notify(method, params = {}) {
    try { this._write({ jsonrpc: "2.0", method, params }); } catch {}
  }
  on(channel, fn) {
    if (!this.listeners.has(channel)) this.listeners.set(channel, []);
    this.listeners.get(channel).push(fn);
    return () => { this.listeners.set(channel, (this.listeners.get(channel) || []).filter((f) => f !== fn)); };
  }
  onLocalSession(sessionId, fn) {
    if (!this.localListeners.has(sessionId)) this.localListeners.set(sessionId, []);
    this.localListeners.get(sessionId).push(fn);
    return () => { this.localListeners.set(sessionId, (this.localListeners.get(sessionId) || []).filter((f) => f !== fn)); };
  }
  publishSessionEvent(sessionId, ev) {
    if (!sessionId) return;
    for (const fn of this.localListeners.get(sessionId) || []) { try { fn(ev); } catch {} }
  }
  async initialize() {
    if (!this.initialized) {
      const libfx = {};
      if (this.hostTools.descriptors.length || this.options.instructions) {
        libfx.tools = this.hostTools.descriptors;
        if (this.options.instructions) libfx.instructions = this.options.instructions;
      }
      if (this.options.observe) libfx.hooks = { captureContent: this.options.observe.captureContent === true };
      this.initialized = this.request("initialize", {
        protocolVersion: 1,
        clientInfo: { name: "libfx-blood", version: "0.0.21" },
        clientCapabilities: Object.keys(libfx).length ? { libfx } : {},
      }).then((res) => { this.emit("runtime.ready"); return res; });
    }
    return this.initialized;
  }
  async close() {
    if (this.closed) return;
    this.closed = true;
    try { this.proc.stdin.end(); } catch {}
    try { this.proc.kill(); } catch {}
    await this.exited;
  }
}

function mapUpdateToEvent(u, toolNames) {
  if (!u || typeof u !== "object") return null;
  if (u.sessionUpdate === "agent_message_chunk") return { type: "text_delta", delta: u.content?.text ?? "" };
  if (u.sessionUpdate === "agent_thought_chunk") return { type: "reasoning_delta", delta: u.content?.text ?? "" };
  if (u.sessionUpdate === "tool_call") {
    if (u.toolCallId) toolNames?.set(u.toolCallId, u.title || "tool");
    const args = u.rawInput === undefined ? {} : u.rawInput;
    return {
      type: "tool_start",
      id: u.toolCallId || "",
      name: u.title || "tool",
      arguments: typeof args === "string" ? args : JSON.stringify(args),
      input: args,
      kind: u.kind,
    };
  }
  if (u.sessionUpdate === "tool_call_update") {
    const content = u.content?.[0]?.content?.text ?? u.content?.[0]?.text ?? "";
    const isError = u.status === "failed";
    return {
      type: "tool_end",
      id: u.toolCallId || "",
      name: toolNames?.get(u.toolCallId) || "",
      status: u.status || (isError ? "failed" : "completed"),
      isError,
      content,
    };
  }
  return null;
}

function makeTurn(resolveSession, input, options = {}) {
  const messageId = options.messageId || newId();
  const events = [];
  const waiters = [];
  const listeners = new Set();
  let finished = false;
  let conn = null;
  let sessionId = null;
  let unsub = null;
  let cancelled = false;
  let resolveAccepted, resolveResult;
  const accepted = new Promise((r) => { resolveAccepted = r; });
  const result = new Promise((r) => { resolveResult = r; });
  const toolNames = new Map();

  const push = (ev) => {
    const line = { ...ev, messageId: ev.messageId ?? messageId };
    events.push(line);
    if (sessionId && conn) {
      try { conn.publishSessionEvent(sessionId, line); } catch {}
    }
    for (const fn of listeners) { try { fn(line); } catch {} }
    for (const w of waiters.splice(0)) w();
  };

  if (options.signal) {
    if (options.signal.aborted) cancelled = true;
    else options.signal.addEventListener("abort", () => { cancelled = true; turn.cancel(); }, { once: true });
  }

  const run = (async () => {
    try {
      const resolved = await resolveSession();
      conn = resolved.conn;
      sessionId = resolved.sessionId;
      if (options.onSessionId) { try { options.onSessionId(sessionId); } catch {} }
      resolveAccepted({ sessionId, messageId });
      if (cancelled) conn.notify("session/cancel", { sessionId });
      unsub = conn.on("session/update", (params) => {
        if (params?.sessionId && params.sessionId !== sessionId) return;
        const ev = mapUpdateToEvent(params?.update, toolNames);
        if (ev) {
          if (dispatch) {
            if (ev.type === "tool_start") dispatch({ type: "tool.start", data: { call: { callId: ev.id, name: ev.name, provenance: "fx_local", ...(options.captureContent ? { argumentsJson: ev.arguments } : {}) }, rerun: false } }, obsCtx);
            if (ev.type === "tool_end") dispatch({ type: "tool.end", data: { call: { callId: ev.id, name: ev.name, provenance: "fx_local" }, ...(options.captureContent ? { output: ev.content } : {}), status: ev.isError ? "failure" : "success", error: ev.isError ? ev.content || null : null } }, obsCtx);
          }
          push(ev);
        }
      });
      if (options.resume) push({ type: "turn_resume", sessionId });
      else push({ type: "turn_start", sessionId, input: typeof input === "string" ? input : steeredText(input) });
      const dispatch = options.dispatch;
      const obsCtx = { sessionId, turnId: options.messageId || messageId };
      if (dispatch) dispatch({
        type: "turn.start",
        data: {
          resumed: options.resume === true,
          ...(options.captureContent ? { input: typeof input === "string" ? input : steeredText(input) } : {}),
        },
      }, obsCtx);
      const res = await conn.request("session/prompt", { sessionId, prompt: blocksFromInput(input) });
      const acpStop = res.stopReason || "end_turn";
      const stopReason = customStop(acpStop);
      const usage = normalizeUsage(res.usage ?? res._meta?.usage);
      const fxError = res._meta?.fx_error;
      const error = fxError ? (typeof fxError === "string" ? fxError : fxError.message || JSON.stringify(fxError)) : undefined;
      if (dispatch) dispatch({
        type: "turn.end",
        data: {
          outcome: error ? "failed" : stopReason === "cancelled" ? "cancelled" : stopReason === "yielded" ? "yielded" : stopReason === "refused" ? "failed" : "completed",
          error: error || null,
        },
      }, obsCtx);
      push({ type: "turn_end", stopReason, ...(usage ? { usage } : {}), ...(error ? { error } : {}) });
      resolveResult({
        stopReason,
        stop_reason: acpStop,
        sessionId,
        messageId,
        ...(usage ? { usage } : {}),
        ...(error ? { error } : {}),
      });
    } catch (err) {
      const msg = err?.message || String(err);
      push({ type: "turn_end", stopReason: "error", error: msg });
      resolveResult({ stopReason: "error", stop_reason: "error", error: msg, sessionId, messageId });
    } finally {
      finished = true;
      if (unsub) { try { unsub(); } catch {} unsub = null; }
      for (const w of waiters.splice(0)) w();
    }
  })();

  const turn = {
    get id() { return messageId; },
    get messageId() { return messageId; },
    get sessionId() { return sessionId; },
    accepted,
    result,
    cancel() {
      cancelled = true;
      if (conn && sessionId) {
        try { conn.notify("session/cancel", { sessionId }); } catch {}
        try { conn.request("session/cancel", { sessionId }).catch(() => {}); } catch {}
      }
    },
    async steer(text, id) {
      const sid = sessionId || (await accepted).sessionId;
      const mid = id || newId("steer");
      const r = await conn.request("libfx/steer", { sessionId: sid, text: steeredText(text), id: mid });
      return { id: r?.id || mid, messageId: r?.id || mid };
    },
    async followUp(text) {
      const sid = sessionId || (await accepted).sessionId;
      return conn.request("libfx/follow_up", { sessionId: sid, id: newId("followup"), text: steeredText(text) });
    },
    async yield() {
      const sid = sessionId || (await accepted).sessionId;
      const r = await conn.request("libfx/yield", { sessionId: sid });
      push({ type: "turn_yield" });
      return r;
    },
    async withdraw(id) {
      const sid = sessionId || (await accepted).sessionId;
      const r = await conn.request("libfx/withdraw", { sessionId: sid, id });
      return r?.result === "already_placed" || r?.withdrawn === false ? "already_placed" : "withdrawn";
    },
    get readable() {
      return makeNdjsonStream(turn);
    },
    async *[Symbol.asyncIterator]() {
      let idx = 0;
      while (true) {
        while (idx < events.length) yield events[idx++];
        if (finished) return;
        await new Promise((r) => waiters.push(r));
      }
    },
  };
  return turn;
}

function makeNdjsonStream(asyncIterable) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of asyncIterable) {
          controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}

function makeIdleTurn(sessionId, options = {}) {
  const messageId = options.messageId || newId();
  const events = [
    { type: "turn_resume", sessionId, messageId },
    { type: "turn_end", stopReason: "idle", messageId },
  ];
  const accepted = Promise.resolve({ sessionId, messageId });
  const result = Promise.resolve({ stopReason: "idle", stop_reason: "idle", usage: undefined, sessionId, messageId });
  const turn = {
    get id() { return messageId; },
    get messageId() { return messageId; },
    get sessionId() { return sessionId; },
    accepted,
    result,
    cancel() {},
    async steer() { return { id: newId("steer") }; },
    async followUp() { return { ok: false, error: "idle turn" }; },
    async yield() { return { ok: true }; },
    async withdraw() { return "withdrawn"; },
    get readable() { return makeNdjsonStream(turn); },
    async *[Symbol.asyncIterator]() { for (const ev of events) yield ev; },
  };
  return turn;
}

function extractMessageText(msg) {
  const c = msg?.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("\n");
  if (c && typeof c === "object") return c.text ?? c.content ?? "";
  return "";
}

function streamLinesFromHistory(sessionId, items) {
  const lines = [];
  for (const ev of items || []) {
    if (!ev || typeof ev !== "object") continue;
    const kind = ev.kind || "";
    if (kind === "turn_started") {
      lines.push({ type: "turn_start", sessionId, messageId: `turn_${ev.seq ?? lines.length + 1}` });
      continue;
    }
    if (kind === "turn_committed" || kind === "turn_interrupted") {
      lines.push({
        type: "turn_end",
        messageId: `turn_${ev.seq ?? lines.length + 1}`,
        stopReason: customStop(ev.stop_reason || (kind === "turn_interrupted" ? "cancelled" : "end_turn")),
        ...(ev.usage ? { usage: normalizeUsage(ev.usage) } : {}),
      });
      continue;
    }
    if (kind !== "item") continue;
    const it = ev.item;
    if (!it || typeof it !== "object") continue;
    if (it.type === "message") {
      const msg = it.message || {};
      const role = msg.role || "";
      const text = extractMessageText(msg);
      if (role === "user" && text) {
        lines.push({ type: "user_message", text });
      } else if (role === "assistant") {
        if (text) lines.push({ type: "text_delta", delta: text });
        if (Array.isArray(msg.tool_calls)) {
          for (const tc of msg.tool_calls) {
            const args = typeof tc.arguments === "string" ? tc.arguments : JSON.stringify(tc.arguments ?? {});
            lines.push({ type: "tool_start", id: tc.id || "", name: tc.name || "tool", arguments: args, input: tc.arguments });
          }
        }
      } else if (role === "tool") {
        lines.push({
          type: "tool_end",
          id: msg.tool_call_id || "",
          name: msg.name || "",
          content: text,
          isError: !!msg.is_error,
        });
      }
      continue;
    }
    if (typeof it.type === "string") {
      const copy = { ...it };
      delete copy.session_id;
      if (!copy.messageId) copy.messageId = `evt_${ev.seq ?? lines.length + 1}`;
      lines.push(copy);
    }
  }
  return lines;
}

function sessionStream(conn, ensureSid, cursor = 0, options = {}) {
  const encoder = new TextEncoder();
  let nextCursor = 0;
  let unsubLocal = null;
  let unsubNotify = null;
  let cancelled = false;
  let controllerRef = null;
  let liveBuffer = [];
  let liveReady = false;
  const emit = (line) => {
    nextCursor += 1;
    const withCursor = { ...line, cursor: nextCursor };
    if (nextCursor > cursor && controllerRef && !cancelled) {
      try { controllerRef.enqueue(encoder.encode(JSON.stringify(withCursor) + "\n")); } catch {}
    }
  };
  const handleLive = (line) => {
    if (!line) return;
    if (liveReady) emit(line);
    else liveBuffer.push(line);
  };
  return new ReadableStream({
    async start(controller) {
      controllerRef = controller;
      if (options.signal) {
        if (options.signal.aborted) { cancelled = true; controller.close(); return; }
        options.signal.addEventListener("abort", () => {
          cancelled = true;
          if (unsubLocal) unsubLocal();
          if (unsubNotify) unsubNotify();
          try { controller.close(); } catch {}
        }, { once: true });
      }
      try {
        await conn.initialize();
        const sid = await ensureSid(conn);
        if (!sid) { controller.close(); return; }
        // Register live listeners before reading history so no notification is lost.
        unsubLocal = conn.onLocalSession(sid, handleLive);
        const r = await conn.request("_fx/session/history", { sessionId: sid });
        const historyLines = streamLinesFromHistory(sid, r?.items || []);
        for (const line of historyLines) emit(line);
        liveReady = true;
        for (const line of liveBuffer) emit(line);
        liveBuffer = [];
      } catch (err) {
        if (!cancelled) { try { controller.error(err); } catch {} }
      }
    },
    cancel() {
      cancelled = true;
      if (unsubLocal) { try { unsubLocal(); } catch {} }
      if (unsubNotify) { try { unsubNotify(); } catch {} }
    },
  });
}

function decodeCheckpoint(checkpoint) {
  let parsed = checkpoint;
  if (checkpoint instanceof Uint8Array || checkpoint instanceof ArrayBuffer) {
    const bytes = checkpoint instanceof Uint8Array ? checkpoint : new Uint8Array(checkpoint);
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } else if (typeof checkpoint === "string") {
    parsed = JSON.parse(checkpoint);
  } else if (checkpoint && typeof checkpoint === "object" && !Array.isArray(checkpoint.messages)) {
    parsed = checkpoint;
  }
  if (Array.isArray(parsed)) return { messages: parsed };
  if (parsed && typeof parsed === "object") {
    if (Array.isArray(parsed.messages)) return { messages: parsed.messages };
    if (parsed.checkpoint && typeof parsed.checkpoint === "object" && Array.isArray(parsed.checkpoint.messages)) {
      return { messages: parsed.checkpoint.messages };
    }
  }
  return { messages: [] };
}

async function checkpointFromConn(conn, sessionId) {
  const res = await conn.request("libfx/checkpoint", { sessionId });
  const bytes = new TextEncoder().encode(JSON.stringify(res));
  try {
    bytes.sessionId = res.sessionId || sessionId;
    bytes.events = res.events;
    bytes.messages = res.messages;
    bytes.version = res.version || 1;
  } catch {}
  return bytes;
}

async function applySessionOptions(conn, sessionId, options = {}) {
  const params = { sessionId };
  let any = false;
  if (options.model !== undefined) {
    if (typeof options.model === "string") params.model = options.model;
    else if (options.model && typeof options.model === "object") {
      if (typeof options.model.id === "string") params.model = options.model.id;
      if (options.model.effort !== undefined) params.effort = options.model.effort;
      if (options.model.fast !== undefined) params.fast = options.model.fast;
      if (options.model.ultrafast !== undefined) params.ultrafast = options.model.ultrafast;
    }
    any = true;
  }
  if (options.effort !== undefined) { params.effort = options.effort; any = true; }
  if (options.permissionMode !== undefined) { params.permission_mode = options.permissionMode; any = true; }
  if (options.instructions !== undefined) {
    const text = Array.isArray(options.instructions) ? options.instructions.join("\n\n") : String(options.instructions ?? "");
    if (text) { params.instructions = text; any = true; }
  }
  if (options.context !== undefined) { params.context = options.context; any = true; }
  if (!any) return;
  try { await conn.request("libfx/session_options", params); } catch {}
}

export async function createFxEngine(options = {}) {
  const hostTools = normalizeHostTools(options.tools);
  const observe = normalizeObserve(options.observe, options.hooks);
  const instructions = normalizeInstructions(options.instructions);
  const fullInstructions = [instructions, hostToolsInstructions(hostTools.descriptors)].filter(Boolean).join("\n\n") || undefined;
  let fxEnv = { ...(options.env || {}) };
  let tempHome = null;
  if (!fxEnv.FX_HOME && options.durability?.kind === "memory") {
    tempHome = mkdtempSync(resolve(tmpdir(), "fx-libfx-"));
    fxEnv.FX_HOME = tempHome;
  } else if (!fxEnv.FX_HOME && options.durability?.kind === "local" && options.durability.dir) {
    fxEnv.FX_HOME = resolve(options.durability.dir);
  }
  const conn = new AcpConnection({
    ...options,
    env: fxEnv,
    hostTools,
    observe,
    instructions: fullInstructions,
    toolContext: options.context,
    getSessionId: () => sessionId,
  });
  let sessionId = null;
  try {
    await conn.initialize();
    const ws = options.workspace || options.cwd || process.cwd();
    if (options.sessionId) {
      try {
        const hist = await conn.request("_fx/session/history", { sessionId: options.sessionId });
        if (hist?.found !== false) sessionId = options.sessionId;
      } catch {
        sessionId = null;
      }
    }
    if (!sessionId && options.checkpoint) {
      const cp = decodeCheckpoint(options.checkpoint);
      const r = await conn.request("libfx/restore", { sessionId: "", cwd: ws, messages: cp.messages });
      sessionId = r.sessionId;
    }
    if (!sessionId) {
      const res = await conn.request("session/new", { cwd: ws, mcpServers: options.mcpServers || [], ...(fullInstructions ? { instructions: fullInstructions } : {}) });
      sessionId = res.sessionId;
    }
    if (options.permissionMode) {
      try { await conn.request("session/set_mode", { sessionId, modeId: options.permissionMode }); } catch {}
    }
    await applySessionOptions(conn, sessionId, {
      model: options.model,
      effort: options.model && typeof options.model === "object" ? options.model.effort : options.effort,
      instructions: fullInstructions,
      context: options.context,
    });
    const resolveSession = async () => { await conn.initialize(); return { conn, sessionId }; };
    const engine = {
      sessionId,
      prompt(input, opts = {}) {
        return makeTurn(resolveSession, input, {
          ...opts,
          dispatch: conn.dispatch,
          captureContent: observe?.captureContent === true,
        });
      },
      resume(input, opts = {}) {
        if (input === undefined || input === null) return makeIdleTurn(sessionId, opts);
        return makeTurn(resolveSession, input, { ...opts, resume: true, dispatch: conn.dispatch, captureContent: observe?.captureContent === true });
      },
      followUp(input, opts = {}) {
        return makeTurn(resolveSession, input, { ...opts, dispatch: conn.dispatch, captureContent: observe?.captureContent === true });
      },
      checkpoint() { return checkpointFromConn(conn, sessionId); },
      journalOpen(opts = {}) { return conn.journal.open(sessionId, opts); },
      journalAppend(events, opts = {}) { return conn.journal.append(sessionId, events, opts); },
      journalFlush(opts = {}) { return conn.journal.flush(sessionId); },
      journalImages(opts = {}) { return conn.journal.images(sessionId, opts); },
      async close() {
        await conn.close();
        if (tempHome) { try { rmSync(tempHome, { recursive: true, force: true }); } catch {} }
      },
    };
    return engine;
  } catch (err) {
    try { await conn.close(); } catch {}
    if (tempHome) { try { rmSync(tempHome, { recursive: true, force: true }); } catch {} }
    throw err;
  }
}

// Upstream sdk/node.js SIGTERM hand-off bound and validation.
const sigtermHandOffMs = 250;
const maxHandOffMs = 2 ** 31 - 1;
const sigtermAgents = new Map();
let sigtermHandingOff = false;

function sigtermBound(option) {
  if (option === false) return null;
  if (option === true) return sigtermHandOffMs;
  if (option === null || typeof option !== "object" || Array.isArray(option)) {
    throw new TypeError("createFxAgent() handOffOnSigterm must be true, false, or { within }");
  }
  const { within = sigtermHandOffMs } = option;
  if (!(Number.isFinite(within) && within >= 0 && within <= maxHandOffMs)) {
    throw new TypeError(`createFxAgent() handOffOnSigterm within must be a number of milliseconds from 0 to ${maxHandOffMs}`);
  }
  return within;
}

function watchSigterm(agent, within) {
  if (sigtermAgents.size === 0) process.on("SIGTERM", handOffAll);
  sigtermAgents.set(agent, within);
  const close = agent.close.bind(agent);
  agent.close = () => {
    sigtermAgents.delete(agent);
    if (sigtermAgents.size === 0 && !sigtermHandingOff) process.removeListener("SIGTERM", handOffAll);
    return close();
  };
}

async function handOffAll() {
  if (sigtermHandingOff) return;
  sigtermHandingOff = true;
  await Promise.allSettled([...sigtermAgents].map(([agent, within]) => agent.handOff({ within })));
  process.removeListener("SIGTERM", handOffAll);
  process.kill(process.pid, "SIGTERM");
}

export function createFxAgent(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("createFxAgent() options must be an object");
  }
  const within = sigtermBound(options.handOffOnSigterm === undefined ? true : options.handOffOnSigterm);
  options = { ...options };
  delete options.handOffOnSigterm;
  const name = options.name || "default";
  const durability = options.durability;
  const hostTools = normalizeHostTools(options.tools);
  const observe = normalizeObserve(options.observe, options.hooks);
  const instructions = normalizeInstructions(options.instructions);
  const fullInstructions = [instructions, hostToolsInstructions(hostTools.descriptors)].filter(Boolean).join("\n\n") || undefined;
  let conn = null;
  let connPromise = null;
  let closed = false;
  let tempHome = null;
  const sessionsById = new Map();
  let defaultSession = null;
  let lastSessionId = null;

  async function ensureConn() {
    if (closed) throw new Error("fx agent is closed");
    if (conn) return conn;
    if (!connPromise) {
      connPromise = (async () => {
        const env = { ...(options.env || {}) };
        if (!env.FX_HOME) {
          if (durability?.kind === "memory") {
            tempHome = mkdtempSync(resolve(tmpdir(), "fx-libfx-"));
            env.FX_HOME = tempHome;
          } else if (durability?.kind === "local" && durability.dir) {
            env.FX_HOME = resolve(durability.dir);
          }
        }
        const c = new AcpConnection({
          ...options,
          env,
          hostTools,
          observe,
          instructions: fullInstructions,
          toolContext: options.context,
          getSessionId: () => lastSessionId,
        });
        await c.initialize();
        conn = c;
        return c;
      })().catch((err) => { connPromise = null; throw err; });
    }
    return connPromise;
  }

  function makeSessionHandle(initialId, sessionOptions = {}) {
    let currentId = initialId || null;
    let pendingNew = null;
    let optionsApplied = false;
    const handle = {
      get id() { return currentId; },
      get sessionId() { return currentId; },
      async _ensure(c) {
        await c.initialize();
        if (!optionsApplied) {
          optionsApplied = true;
          if (currentId && Object.keys(sessionOptions).length) await applySessionOptions(c, currentId, sessionOptions);
        }
        if (currentId) return currentId;
        if (!pendingNew) {
          pendingNew = (async () => {
            const ws = options.workspace || options.cwd || process.cwd();
            const r = await c.request("session/new", { cwd: ws, mcpServers: options.mcpServers || [] });
            currentId = r.sessionId;
            lastSessionId = currentId;
            sessionsById.set(currentId, handle);
            if (Object.keys(sessionOptions).length) await applySessionOptions(c, currentId, sessionOptions);
            return currentId;
          })().finally(() => { pendingNew = null; });
        }
        return pendingNew;
      },
      _resolve() {
        return (async () => {
          const c = await ensureConn();
          const sid = await handle._ensure(c);
          return { conn: c, sessionId: sid };
        })();
      },
      prompt(input, opts = {}) {
        return makeTurn(() => handle._resolve(), input, {
          ...opts,
          dispatch: (ev, ctx) => conn?.dispatch?.(ev, ctx),
          captureContent: observe?.captureContent === true,
          context: sessionOptions?.context,
        });
      },
      resume(input, opts = {}) {
        if (input === undefined || input === null) {
          return (async () => {
            const c = await ensureConn();
            const sid = await handle._ensure(c);
            return makeIdleTurn(sid, opts);
          })();
        }
        return makeTurn(() => handle._resolve(), input, { ...opts, resume: true, dispatch: (ev, ctx) => conn?.dispatch?.(ev, ctx), captureContent: observe?.captureContent === true });
      },
      async steer(input, opts = {}) {
        const c = await ensureConn();
        const sid = await handle._ensure(c);
        const mid = opts.messageId || newId("steer");
        const r = await c.request("libfx/steer", { sessionId: sid, text: steeredText(input), id: mid });
        return { messageId: r?.id || mid, id: r?.id || mid };
      },
      cancel() {
        if (conn && currentId) {
          try { conn.notify("session/cancel", { sessionId: currentId }); } catch {}
          try { conn.request("session/cancel", { sessionId: currentId }).catch(() => {}); } catch {}
        }
        return Promise.resolve();
      },
      stream(cursor = 0, streamOptions = {}) {
        return sessionStream(conn || (() => { throw new Error("fx agent connection not started"); })(), async (c) => {
          if (!conn) { const c2 = await ensureConn(); return handle._ensure(c2); }
          return handle._ensure(c);
        }, cursor, streamOptions);
      },
      async checkpoint() {
        const c = await ensureConn();
        const sid = await handle._ensure(c);
        return checkpointFromConn(c, sid);
      },
      async journalOpen(opts = {}) {
        const c = await ensureConn();
        const sid = await handle._ensure(c);
        return c.journal.open(sid, opts);
      },
      async journalAppend(events, opts = {}) {
        const c = await ensureConn();
        const sid = await handle._ensure(c);
        return c.journal.append(sid, events, opts);
      },
      async journalFlush() {
        const c = await ensureConn();
        const sid = await handle._ensure(c);
        return c.journal.flush(sid);
      },
      async journalImages(opts = {}) {
        const c = await ensureConn();
        const sid = await handle._ensure(c);
        return c.journal.images(sid, opts);
      },
    };
    // stream must resolve the connection lazily, not before the first use.
    handle.stream = (cursor = 0, streamOptions = {}) => {
      return lazySessionStream(() => ensureConn(), async (c) => handle._ensure(c), cursor, streamOptions);
    };
    return handle;
  }

  function lazySessionStream(getConn, ensureSid, cursor, streamOptions) {
    const encoder = new TextEncoder();
    let nextCursor = 0;
    let unsubLocal = null;
    let unsubNotify = null;
    let cancelled = false;
    let controllerRef = null;
    let liveBuffer = [];
    let liveReady = false;
    const emit = (line) => {
      nextCursor += 1;
      const withCursor = { ...line, cursor: nextCursor };
      if (nextCursor > cursor && controllerRef && !cancelled) {
        try { controllerRef.enqueue(encoder.encode(JSON.stringify(withCursor) + "\n")); } catch {}
      }
    };
    const handleLive = (line) => {
      if (!line) return;
      if (liveReady) emit(line);
      else liveBuffer.push(line);
    };
    return new ReadableStream({
      async start(controller) {
        controllerRef = controller;
        if (streamOptions?.signal) {
          if (streamOptions.signal.aborted) { cancelled = true; controller.close(); return; }
          streamOptions.signal.addEventListener("abort", () => {
            cancelled = true;
            if (unsubLocal) unsubLocal();
            if (unsubNotify) unsubNotify();
            try { controller.close(); } catch {}
          }, { once: true });
        }
        try {
          const connRef = await getConn();
          const sid = await ensureSid(connRef);
          if (!sid) { controller.close(); return; }
          unsubLocal = connRef.onLocalSession(sid, handleLive);
          const r = await connRef.request("_fx/session/history", { sessionId: sid });
          const historyLines = streamLinesFromHistory(sid, r?.items || []);
          for (const line of historyLines) emit(line);
          liveReady = true;
          for (const line of liveBuffer) emit(line);
          liveBuffer = [];
        } catch (err) {
          if (!cancelled) { try { controller.error(err); } catch {} }
        }
      },
      cancel() {
        cancelled = true;
        if (unsubLocal) { try { unsubLocal(); } catch {} }
        if (unsubNotify) { try { unsubNotify(); } catch {} }
      },
    });
  }

  function getDefaultSession() {
    if (!defaultSession) {
      defaultSession = makeSessionHandle(null, {});
      defaultSession._onId = (sid) => { lastSessionId = sid; };
    }
    return defaultSession;
  }

  const agent = {
    get name() { return name; },
    get durability() { return durability; },
    get sessionId() { return defaultSession ? defaultSession.id : null; },
    session(id, sessionOptions = {}) {
      if (closed) throw new Error("fx agent is closed");
      if (id !== undefined && typeof id !== "string") throw new TypeError("session id must be a string");
      if (id !== undefined && id === null) throw new TypeError("session id must be a string or undefined");
      if (id !== undefined) {
        const existing = sessionsById.get(id);
        if (existing) return existing;
        const s = makeSessionHandle(id, sessionOptions);
        sessionsById.set(id, s);
        return s;
      }
      return makeSessionHandle(null, sessionOptions);
    },
    async newSessionId() {
      const c = await ensureConn();
      const ws = options.workspace || options.cwd || process.cwd();
      const r = await c.request("libfx/new", { cwd: ws });
      sessionsById.set(r.sessionId, makeSessionHandle(r.sessionId, {}));
      return r.sessionId;
    },
    prompt(input, opts = {}) {
      const s = getDefaultSession();
      // default session updates lastSessionId when it allocates an id
      const turn = s.prompt(input, opts);
      turn.accepted.then(({ sessionId }) => { lastSessionId = sessionId; }).catch(() => {});
      return turn;
    },
    async checkpoint(id) {
      if (id !== undefined) return agent.session(id).checkpoint();
      return getDefaultSession().checkpoint();
    },
    journalOpen(id, opts) {
      if (typeof id === "object" || id === undefined || id === null) return agent.session(id).journalOpen(id && typeof id === "object" ? id : undefined);
      return agent.session(id).journalOpen(opts || {});
    },
    journalAppend(id, events, opts) {
      if (typeof id === "string") return agent.session(id).journalAppend(events, opts || {});
      const firstIsEvents = Array.isArray(id) || (id && typeof id === "object" && typeof id.type === "string");
      if (firstIsEvents) return agent.session().journalAppend(id, (events && typeof events === "object" ? events : opts) || {});
      const secondIsEvents = Array.isArray(events) || (events && typeof events === "object" && typeof events.type === "string");
      if (secondIsEvents) return agent.session().journalAppend(events, (id && typeof id === "object" ? id : opts) || {});
      return agent.session().journalAppend(events, (id && typeof id === "object" ? id : opts) || {});
    },
    journalFlush(id) {
      if (typeof id === "object" || id === undefined || id === null) return agent.session(id).journalFlush();
      return agent.session(id).journalFlush();
    },
    journalImages(id, opts) {
      if (typeof id === "object" || id === undefined || id === null) return agent.session(id).journalImages(id && typeof id === "object" ? id : opts);
      return agent.session(id).journalImages(opts || {});
    },
    async queueHandler(request) {
      if (closed) throw new Error("fx agent is closed");
      const body = await readWakeRequest(request);
      if (body === null) return wakeJson({ ok: false, error: "invalid JSON request" }, 400);
      return agent[wakeBody](body);
    },
    wakeHandler() {
      return async (request) => {
        if (closed) throw new Error("fx agent is closed");
        return agent.queueHandler(request);
      };
    },
    async handOff() {},
    async close() {
      if (closed) return;
      closed = true;
      unregister();
      const c = conn;
      conn = null;
      connPromise = null;
      if (c) { try { await c.close(); } catch {} }
      if (tempHome) { try { rmSync(tempHome, { recursive: true, force: true }); } catch {} }
    },
  };

  agent[wakeBody] = async (body) => {
    if (closed) throw new Error("fx agent is closed");
    const input = body?.input && typeof body.input === "object" ? body.input : body;
    const prompt = wakePrompt(body);
    if (prompt === null) return wakeJson({ ok: false, error: "no prompt in queue delivery" }, 400);
    const sid = typeof input?.sessionId === "string" ? input.sessionId : undefined;
    const target = sid !== undefined ? agent.session(sid) : getDefaultSession();
    const turn = target.prompt(prompt);
    let text = "";
    for await (const ev of turn) {
      if (ev?.type === "text_delta") text += ev.delta || "";
    }
    const result = await turn.result;
    return wakeJson({
      ok: result?.error === undefined,
      agent: name,
      sessionId: result?.sessionId || target.id,
      stopReason: result?.stopReason,
      text,
      ...(result?.error ? { error: result.error } : {}),
    });
  };
  const unregister = registerWakeAgent(name, durability, agent);
  if (within !== null) watchSigterm(agent, within);
  return agent;
}

export async function listModels(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) throw new TypeError("listModels() options must be an object");
  // Upstream engine.js:659 requires an explicit non-empty apiKey.
  const apiKey = options.apiKey;
  if (typeof apiKey !== "string" || apiKey.length === 0) {
    throw new TypeError("apiKey is required and must be a non-empty string");
  }
  if (typeof Buffer !== "undefined" && Buffer.byteLength(apiKey, "utf8") > 64 * 1024) {
    throw new RangeError("apiKey exceeds the 65536 byte libfx limit");
  }
  if (options.provider !== undefined && (typeof options.provider !== "string" || options.provider.trim().length === 0)) {
    throw new TypeError("provider must be a non-empty string");
  }
  const bin = options.fxBin || resolveFxBin();
  const args = ["models", "--json"];
  if (options.provider) args.push("--provider", options.provider);
  const env = { ...process.env, ...(options.env || {}) };
  if (options.apiKey && !env.AI_GATEWAY_API_KEY) env.AI_GATEWAY_API_KEY = options.apiKey;
  const proc = spawn(bin, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  proc.stdout.on("data", (d) => { out += d.toString(); });
  proc.stderr.on("data", (d) => { err += d.toString(); });
  const code = await new Promise((r) => proc.on("exit", r));
  if (code !== 0) throw new Error(err.trim() || "listModels failed");
  let parsed;
  try { parsed = JSON.parse(out); } catch { throw new TypeError("model catalog response is malformed"); }
  if (!Array.isArray(parsed)) throw new TypeError("model catalog response is malformed");
  const ids = new Set();
  for (const item of parsed) {
    if (typeof item === "string" && item.length) ids.add(item);
    else if (item && typeof item === "object" && typeof item.id === "string" && item.id.length) ids.add(item.id);
  }
  return [...ids].sort();
}

export function memory(options = {}) { return { kind: "memory", ...options }; }
export function local(options = {}) { return { kind: "local", dir: options.dir || ".fx/sessions", ...options }; }
export function vercel(options = {}) { return { kind: "vercel", ...options }; }
export function world(store, options = {}) { return { kind: "world", store, ...options }; }

export function createMemoryPersistence() {
  const records = [];
  let checkpoint = null;
  const head = () => records.at(-1)?.cursor ?? null;
  return {
    records,
    get checkpoint() { return checkpoint; },
    async load() {
      const after = checkpoint ? records.findIndex((record) => record.cursor === checkpoint.through) + 1 : 0;
      return {
        ...(checkpoint ? { checkpoint: { data: checkpoint.data.slice(), through: checkpoint.through } } : {}),
        journal: records.slice(after).map(({ cursor, data }) => ({ cursor, data: data.slice() })),
      };
    },
    async append({ expected, idempotencyKey, data, barrier = false, marks }) {
      const stored = records.find((record) => record.idempotencyKey === idempotencyKey);
      if (stored) return { cursor: stored.cursor };
      if (expected !== head()) throw new FxFencedError(`another agent appended to this session: expected ${expected}, head ${head()}`);
      const cursor = String(records.length + 1);
      records.push({ cursor, idempotencyKey, data: data.slice(), barrier, ...(marks !== undefined ? { marks } : {}) });
      return { cursor };
    },
    async saveCheckpoint({ through, data }) { checkpoint = { through, data: data.slice() }; },
    async flush() {},
  };
}

function journalTarget(target) {
  if (!target || typeof target !== "object") {
    throw new TypeError("journal helper requires an engine, agent, or session");
  }
  return target;
}

export async function journalOpen(target, options = {}) {
  const t = journalTarget(target);
  if (typeof t.journalOpen !== "function") throw new TypeError("target does not support journalOpen");
  return t.journalOpen(options);
}

export async function journalAppend(target, events, options = {}) {
  const t = journalTarget(target);
  if (typeof t.journalAppend !== "function") throw new TypeError("target does not support journalAppend");
  return t.journalAppend(events, options);
}

export async function journalFlush(target, options = {}) {
  const t = journalTarget(target);
  if (typeof t.journalFlush !== "function") throw new TypeError("target does not support journalFlush");
  return t.journalFlush(options);
}

export async function journalImages(target, options = {}) {
  const t = journalTarget(target);
  if (typeof t.journalImages !== "function") throw new TypeError("target does not support journalImages");
  return t.journalImages(options);
}

export function supportsJspi() {
  return typeof WebAssembly !== "undefined" &&
    typeof WebAssembly.Suspending === "function" &&
    typeof WebAssembly.promising === "function";
}

function xtermSelectionOwnsShortcut(term, event) {
  return event.type === "keydown" && event.metaKey &&
    (event.key.toLowerCase() === "c" || event.key.toLowerCase() === "x") &&
    term.hasSelection?.();
}

function xtermPointerCell(term, event) {
  const root = term.element;
  const screen = root?.querySelector?.(".xterm-screen") || root;
  const rect = screen?.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0 || term.cols <= 0 || term.rows <= 0) return null;
  if (event.clientX < rect.left || event.clientX >= rect.right ||
    event.clientY < rect.top || event.clientY >= rect.bottom) return null;
  return {
    column: Math.min(term.cols, Math.floor((event.clientX - rect.left) * term.cols / rect.width) + 1),
    row: Math.min(term.rows, Math.floor((event.clientY - rect.top) * term.rows / rect.height) + 1),
  };
}

function installXtermClickHandler(term, callback) {
  const element = term.element;
  if (typeof element?.addEventListener !== "function") return () => {};
  let pointerDown = null;
  const down = (event) => {
    if (event.button !== 0) return;
    pointerDown = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const up = (event) => {
    const start = pointerDown;
    pointerDown = null;
    if (!start || event.button !== 0 || event.pointerId !== start.id ||
      event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (dx * dx + dy * dy > 16) return;
    if (term.modes?.mouseTrackingMode && term.modes.mouseTrackingMode !== "none") return;
    const cell = xtermPointerCell(term, event);
    if (!cell) return;
    callback(`\x1b[<0;${cell.column};${cell.row}M\x1b[<0;${cell.column};${cell.row}m`);
  };
  const cancel = () => { pointerDown = null; };
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", cancel);
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", cancel);
  };
}

function installXtermShortcutHandler(term, callback) {
  const element = term.element;
  if (typeof element?.addEventListener !== "function") return () => {};
  const keydown = (event) => {
    if (xtermSelectionOwnsShortcut(term, event)) return;
    const data = encodeXtermKeyEvent(event);
    if (data === null) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    callback(data);
  };
  element.addEventListener("keydown", keydown, true);
  return () => element.removeEventListener("keydown", keydown, true);
}

export function xtermAdapter(term) {
  // One decoder per terminal: a character cut between two writes waits for the next write of the same terminal.
  const decoder = new TextDecoder();
  let keyDataHandler = null;
  if (typeof term.attachCustomKeyEventHandler === "function") {
    term.attachCustomKeyEventHandler((event) => {
      if (xtermSelectionOwnsShortcut(term, event)) return true;
      const data = encodeXtermKeyEvent(event);
      if (data === null || keyDataHandler === null) return true;
      keyDataHandler(data);
      return false;
    });
  }
  return {
    write(bytes) { term.write(typeof bytes === "string" ? bytes : decoder.decode(bytes, { stream: true })); },
    onData(callback) { const disposable = term.onData(callback); return () => disposable.dispose(); },
    onKeyData(callback) {
      keyDataHandler = callback;
      const removeShortcutHandler = installXtermShortcutHandler(term, callback);
      const removeClickHandler = installXtermClickHandler(term, callback);
      return () => {
        removeShortcutHandler();
        removeClickHandler();
        if (keyDataHandler === callback) keyDataHandler = null;
      };
    },
    get cols() { return term.cols; },
    get rows() { return term.rows; },
    onResize(callback) { const disposable = term.onResize(callback); return () => disposable.dispose(); },
  };
}

// Browser keyboard shortcuts the composer handles; everything else returns null.
export function encodeXtermKeyEvent(event) {
  if (event.type !== "keydown" || event.altKey || event.ctrlKey) return null;
  if (event.key === "Enter" && event.shiftKey && !event.metaKey) return "\x1b[13;2u";
  if (event.metaKey) {
    const modifiers = 8 | (event.shiftKey ? 1 : 0);
    if (event.key === "Backspace") return `\x1b[127;${modifiers + 1}u`;
    const arrow = { ArrowUp: "A", ArrowDown: "B", ArrowRight: "C", ArrowLeft: "D" }[event.key];
    if (arrow) return `\x1b[1;${modifiers + 1}${arrow}`;
    const shortcut = { a: 97, c: 99, x: 120, z: 122 }[event.key.toLowerCase()];
    if (shortcut) return `\x1b[${shortcut};${modifiers + 1}u`;
  }
  return null;
}

export async function createFxTerminal(options = {}) {
  const bin = options.fxBin || resolveFxBin();
  const proc = spawn(bin, options.args || [], {
    cwd: options.workspace || options.cwd || process.cwd(),
    env: { ...process.env, ...(options.env || {}) },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const events = [];
  const listeners = new Set();
  const emit = (ev) => { events.push(ev); for (const fn of listeners) { try { fn(ev); } catch {} } };
  proc.stdout.on("data", (d) => emit({ type: "output", data: d.toString() }));
  proc.stderr.on("data", (d) => emit({ type: "output", data: d.toString() }));
  const exited = new Promise((r) => proc.on("exit", (code, signal) => { emit({ type: "exit", code, signal }); r({ code, signal }); }));
  return {
    interactive: true,
    exited,
    write(s) { try { proc.stdin.write(s); } catch {} },
    resize() {},
    abort() { try { proc.kill(); } catch {} },
    onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async *[Symbol.asyncIterator]() {
      let i = 0;
      while (true) {
        while (i < events.length) yield events[i++];
        try { await Promise.race([exited, new Promise((r) => setTimeout(r, 10))]); } catch {}
        if (i >= events.length) {
          let done = false;
          try { done = proc.exitCode !== null || proc.killed; } catch {}
          if (done) return;
        }
        await new Promise((r) => setTimeout(r, 10));
      }
    },
  };
}
