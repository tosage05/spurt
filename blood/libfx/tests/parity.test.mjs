// Export-name parity for every libfx package subpath against upstream FX's
// sdk/package.json, sdk/types declarations and runtime modules.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync, chmodSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const upstreamSdk = resolve(pkgDir, "../../sdk");
const upstreamTypes = join(upstreamSdk, "types");

const wasmInternals = ["checkPromptInput", "coreAnswered", "engineInternals", "journalMarksWanted", "normalizeAgentOptions", "normalizeInstructions", "normalizeModelChoice", "persistenceImages", "resumeOutputShown"];
const nodeNames = ["FxFencedError", "FxJournalVersionError", "createFxAgent", "createFxEngine", "createFxTerminal", "createMemoryPersistence", "encodeXtermKeyEvent", "fxSdkApiVersion", "getBackendInfo", "libfxApiVersion", "listModels", "memory", "supportsJspi", "wakeHandler", "xtermAdapter"];
const browserNames = nodeNames.filter((n) => n !== "getBackendInfo" && n !== "wakeHandler");
const wasmPublic = ["FxFencedError", "FxJournalVersionError", "createFxEngine", "createFxTerminal", "createMemoryPersistence", "encodeXtermKeyEvent", "fxSdkApiVersion", "listModels", "supportsJspi", "xtermAdapter"];

function declaredValueNames(file) {
  const src = readFileSync(file, "utf8");
  const names = new Set();
  for (const m of src.matchAll(/export\s+declare\s+(?:function|class|const|let|var)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*from/g)) {
    for (let part of m[1].split(",")) {
      part = part.trim();
      if (!part || part.startsWith("type ")) continue;
      if (part.includes(" as ")) part = part.split(" as ").pop().trim();
      names.add(part);
    }
  }
  return names;
}

const subpaths = [".", "./node", "./browser", "./wasm", "./durable-local", "./durable-vercel", "./durable-world", "./chatgpt", "./grok", "./mcp", "./skills", "./skills/node"];
const expected = {
  ".": nodeNames,
  "./node": nodeNames,
  "./browser": browserNames,
  "./wasm": [...wasmPublic, ...wasmInternals],
  "./durable-local": ["local"],
  "./durable-vercel": ["vercel"],
  "./durable-world": ["world"],
  "./chatgpt": ["completeDeviceSignIn", "finishSignIn", "pollDeviceSignIn", "refreshCredentials", "startDeviceSignIn", "startSignIn"],
  "./grok": ["completeDeviceSignIn", "finishSignIn", "pollDeviceSignIn", "refreshCredentials", "startDeviceSignIn", "startSignIn"],
  "./mcp": ["createMcpAdapter"],
  "./skills": ["createSkillsAdapter"],
  "./skills/node": ["createSkillsAdapter", "loadSkillFile"],
};

test("package.json exports map covers every upstream libfx subpath", () => {
  assert.deepEqual(Object.keys(pkg.exports).sort(), [...subpaths].sort());
  if (existsSync(join(upstreamSdk, "package.json"))) {
    const upstream = JSON.parse(readFileSync(join(upstreamSdk, "package.json"), "utf8"));
    assert.deepEqual(Object.keys(pkg.exports).sort(), Object.keys(upstream.exports).sort());
  }
});

test("every subpath exports exactly the upstream runtime/declaration names", async () => {
  const typeFiles = {
    "./durable-local": "durable-local.d.ts",
    "./durable-vercel": "durable-vercel.d.ts",
    "./durable-world": "durable-world.d.ts",
    "./chatgpt": "chatgpt.d.ts",
    "./grok": "grok.d.ts",
    "./mcp": "mcp.d.ts",
    "./skills": "skills.d.ts",
    "./skills/node": "skills-node.d.ts",
    "./browser": "browser.d.ts",
    "./node": "node.d.cts",
  };
  for (const subpath of subpaths) {
    const mod = await import(subpath === "." ? "libfx-blood" : `libfx-blood${subpath.slice(1)}`);
    const names = Object.keys(mod).sort();
    assert.deepEqual(names, [...expected[subpath]].sort(), `${subpath} export names`);
    const typeFile = typeFiles[subpath];
    if (typeFile && existsSync(join(upstreamTypes, typeFile))) {
      const declared = [...declaredValueNames(join(upstreamTypes, typeFile))].sort();
      if (subpath === "./wasm") {
        assert.deepEqual(names.filter((n) => !wasmInternals.includes(n)), declared, "wasm public names match wasm.d.ts");
      } else {
        assert.deepEqual(names, declared, `${subpath} names match ${typeFile}`);
      }
    }
  }
});

test("libfxApiVersion and fxSdkApiVersion keep their values on node and root", async () => {
  for (const spec of ["libfx-blood", "libfx-blood/node"]) {
    const mod = await import(spec);
    assert.equal(mod.libfxApiVersion, 3);
    assert.equal(mod.fxSdkApiVersion, 2);
    assert.equal(typeof mod.createFxEngine, "function");
  }
});

test("declaration files same names and exports as upstream sdk types", () => {
  if (!existsSync(upstreamTypes)) return;
  const ours = join(pkgDir, "types");
  const upstreamFiles = readdirSync(upstreamTypes).filter((f) => f.endsWith(".d.ts") || f.endsWith(".d.cts")).sort();
  const ourFiles = readdirSync(ours).filter((f) => f.endsWith(".d.ts") || f.endsWith(".d.cts")).sort();
  assert.deepEqual(ourFiles, upstreamFiles);
  for (const f of upstreamFiles) {
    assert.equal(readFileSync(join(ours, f), "utf8"), readFileSync(join(upstreamTypes, f), "utf8"), `types/${f} matches upstream`);
  }
});

test("package.json export condition shape mirrors upstream package.json", () => {
  if (!existsSync(join(upstreamSdk, "package.json"))) return;
  const upstream = JSON.parse(readFileSync(join(upstreamSdk, "package.json"), "utf8"));
  const shape = (entry) => typeof entry === "string" ? "file" : Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, shape(v)]));
  assert.deepEqual(shape(pkg.exports), shape(upstream.exports));
  assert.equal(readFileSync(join(pkgDir, "node.cjs"), "utf8"), readFileSync(join(upstreamSdk, "node.cjs"), "utf8"));
  assert.equal(pkg.engines?.node, upstream.engines?.node);
});

test("getBackendInfo validates options exactly like upstream", async () => {
  const sdk = await import("libfx-blood");
  await assert.rejects(() => sdk.getBackendInfo({ unknown: 1 }), /getBackendInfo\(\) does not accept unknown/);
  await assert.rejects(() => sdk.getBackendInfo({ nativeAddon: true }), /nativeAddon must be a module, path, URL, false, or undefined/);
  await assert.rejects(() => sdk.getBackendInfo({ wasm: 42 }), /wasm must be a URL, Response, ArrayBuffer, typed array, or WebAssembly.Module/);
  const info = await sdk.getBackendInfo({ wasm: new Uint8Array([0, 97, 115, 109]) });
  assert.equal(info.backend, "blood-acp");
  assert.equal(info.wasmAvailable, true);
});

test("encodeXtermKeyEvent matches upstream sdk/xterm.js on every shortcut", async () => {
  const sdk = await import("libfx-blood");
  const upstream = existsSync(join(upstreamSdk, "xterm.js")) ? await import(join(upstreamSdk, "xterm.js")) : null;
  const events = [];
  for (const type of ["keydown", "keyup"]) {
    for (const key of ["Enter", "Backspace", "ArrowUp", "ArrowDown", "ArrowRight", "ArrowLeft", "a", "c", "x", "z", "b", "Escape"]) {
      for (const shiftKey of [false, true]) {
        for (const metaKey of [false, true]) {
          for (const altKey of [false, true]) {
            for (const ctrlKey of [false, true]) {
              events.push({ type, key, shiftKey, metaKey, altKey, ctrlKey });
            }
          }
        }
      }
    }
  }
  let nonNull = 0;
  for (const event of events) {
    const ours = sdk.encodeXtermKeyEvent(event);
    if (upstream) assert.equal(ours, upstream.encodeXtermKeyEvent(event), `event ${JSON.stringify(event)}`);
    if (ours !== null) nonNull += 1;
  }
  assert.equal(nonNull, 19, `expected 19 recognized shortcuts, got ${nonNull}`);
  assert.equal(sdk.encodeXtermKeyEvent({ type: "keydown", key: "Enter", shiftKey: true, metaKey: false, altKey: false, ctrlKey: false }), "\x1b[13;2u");
});

test("xtermAdapter streams UTF-8, decodes key shortcuts and exposes cols/rows", async () => {
  const sdk = await import("libfx-blood");
  const written = [];
  const dataCallbacks = [];
  const resizeCallbacks = [];
  const keyHandlers = [];
  const listeners = new Map();
  let hasSelection = false;
  const term = {
    cols: 80,
    rows: 24,
    write(s) { written.push(s); },
    onData(fn) { dataCallbacks.push(fn); return { dispose() { dataCallbacks.length = 0; } }; },
    onResize(fn) { resizeCallbacks.push(fn); return { dispose() { resizeCallbacks.length = 0; } }; },
    attachCustomKeyEventHandler(fn) { keyHandlers.push(fn); },
    hasSelection() { return hasSelection; },
    element: {
      addEventListener(type, fn, capture) {
        const list = listeners.get(type) || [];
        list.push({ fn, capture });
        listeners.set(type, list);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(type) || [];
        const i = list.findIndex((e) => e.fn === fn);
        if (i >= 0) list.splice(i, 1);
      },
    },
  };
  const adapter = sdk.xtermAdapter(term);
  assert.equal(adapter.cols, 80);
  assert.equal(adapter.rows, 24);
  const bytes = new TextEncoder().encode("héllo");
  adapter.write(bytes.subarray(0, 2));
  adapter.write(bytes.subarray(2));
  assert.equal(written.join(""), "héllo");
  const onData = () => {};
  const unsubData = adapter.onData(onData);
  assert.equal(dataCallbacks.length, 1);
  unsubData();
  assert.equal(dataCallbacks.length, 0);
  const keys = [];
  const unsubKey = adapter.onKeyData((data) => keys.push(data));
  const custom = { type: "keydown", key: "c", shiftKey: false, metaKey: true, altKey: false, ctrlKey: false };
  assert.equal(keyHandlers[0](custom), false);
  assert.deepEqual(keys, ["\x1b[99;9u"]);
  hasSelection = true;
  assert.equal(keyHandlers[0](custom), true);
  assert.equal(listeners.get("keydown").length, 1);
  unsubKey();
  assert.equal(listeners.get("keydown").length, 0);
  assert.equal(listeners.get("pointerdown").length, 0);
});

test("wakeHandler routes queue deliveries to a live in-process agent", async () => {
  const sdk = await import("libfx-blood");
  const dir = mkdtempSync(join(tmpdir(), "libfx-wake-"));
  const bin = join(dir, "fx-mock.mjs");
  writeFileSync(bin, `#!/usr/bin/env node
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
rl.on("line", (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "initialize") { send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, capabilities: {}, agentInfo: { name: "mock", version: "0.0.21" } } }); return; }
  if (msg.method === "session/new") { send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "sess_wake_1" } }); return; }
  if (msg.method === "session/prompt") {
    send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: msg.params.sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "wake:" + JSON.stringify(msg.params.prompt) } } } });
    send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "end_turn" } });
    return;
  }
  if (msg.id !== undefined && !msg.method) return;
  if (msg.method) send({ jsonrpc: "2.0", id: msg.id, result: {} });
});
`, "utf8");
  chmodSync(bin, 0o755);
  try {
    const agent = sdk.createFxAgent({ fxBin: bin, name: "wake-test-agent" });
    try {
      const wake = sdk.wakeHandler();
      const bad = await wake(new Request("http://localhost/wake", { method: "POST", body: "not-json" }));
      assert.equal(bad.status, 400);
      const missing = await wake(new Request("http://localhost/wake", { method: "POST", body: JSON.stringify({ agent: "nobody" }) }));
      assert.equal(missing.status, 503);
      const delivered = await wake(new Request("http://localhost/wake", {
        method: "POST",
        body: JSON.stringify({ agent: "wake-test-agent", input: { prompt: "deliver this" } }),
      }));
      assert.equal(delivered.status, 200);
      const result = await delivered.json();
      assert.equal(result.ok, true);
      assert.equal(result.agent, "wake-test-agent");
      assert.match(result.text, /deliver this/);
      const viaAgent = await agent.wakeHandler()(new Request("http://localhost/wake", {
        method: "POST",
        body: JSON.stringify({ input: { prompt: "second delivery" } }),
      }));
      assert.equal(viaAgent.status, 200);
      assert.match((await viaAgent.json()).text, /second delivery/);
    } finally {
      await agent.close();
    }
    const afterClose = await sdk.wakeHandler()(new Request("http://localhost/wake", {
      method: "POST",
      body: JSON.stringify({ agent: "wake-test-agent", input: { prompt: "too late" } }),
    }));
    assert.equal(afterClose.status, 503);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
