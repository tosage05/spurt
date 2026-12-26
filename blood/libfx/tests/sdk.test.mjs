// Tests for the libfx-blood JavaScript SDK surface (isolated from `blood build`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, chmodSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const sdk = await import("libfx-blood");
const bloodInternals = await import("../libfx-blood.mjs");

const MOCK_ACP = `#!/usr/bin/env node
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
let nextToolId = 100;
const pendingTools = new Map();
function waitForToolResponse(id) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ content: "tool timed out", isError: true }), 2000);
    pendingTools.set(id, (v) => { clearTimeout(timer); resolve(v); });
  });
}
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.method === "initialize") {
    send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, capabilities: {}, agentInfo: { name: "mock-acp", version: "0.0.21" } } });
    return;
  }
  if (msg.method === "session/new" || msg.method === "libfx/new") {
    send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: msg.method === "libfx/new" ? "sess_mock_2" : "sess_mock_1" } });
    return;
  }
  if (msg.id !== undefined && !msg.method) {
    const cb = pendingTools.get(msg.id);
    if (cb) { pendingTools.delete(msg.id); cb(msg.result ?? {}); }
    return;
  }
  if (msg.method === "_fx/session/history") {
    send({ jsonrpc: "2.0", id: msg.id, result: { found: true, items: [] } });
    return;
  }
  if (msg.method === "libfx/journal_open") {
    send({ jsonrpc: "2.0", id: msg.id, result: { cursor: "0", events: [], resumable: false, journal_path: "", turns: [] } });
    return;
  }
  if (msg.method === "libfx/journal_images") {
    send({ jsonrpc: "2.0", id: msg.id, result: { images: [{ type: "image", mimeType: "image/png", data: "REMOTE" }] } });
    return;
  }
  if (msg.method === "session/prompt") {
    const sid = msg.params?.sessionId || "sess_mock_1";
    const text = JSON.stringify(msg.params?.prompt || "");
    void (async () => {
      if (text.includes("use echo")) {
        const tid = nextToolId++;
        send({ jsonrpc: "2.0", id: tid, method: "libfx/tool_call", params: { name: "echo", input: { text: "ping" }, sessionId: sid, toolCallId: "call_1", executionId: "call_1" } });
        const r = await waitForToolResponse(tid);
        send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: sid, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: String(r.content ?? "") } } } });
      } else {
        send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: sid, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hello from mock" } } } });
      }
      send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "end_turn", usage: { inputTokens: 3, outputTokens: 2 } } });
    })();
    return;
  }
  if (msg.method) send({ jsonrpc: "2.0", id: msg.id, result: {} });
});
`;

function mockFxBin(t) {
  const dir = mkdtempSync(join(tmpdir(), "libfx-blood-test-"));
  const bin = join(dir, "fx-mock.mjs");
  writeFileSync(bin, MOCK_ACP, "utf8");
  chmodSync(bin, 0o755);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return bin;
}

  test("package.json subpath exports resolve to the SDK module", async () => {
    const targets = {
      ".": "./node.js",
      "./node": "./node.js",
      "./browser": "./browser.js",
      "./wasm": "./fx-sdk.js",
      "./durable-local": "./durable/local.mjs",
      "./durable-vercel": "./durable/vercel.mjs",
      "./durable-world": "./durable/world.mjs",
      "./chatgpt": "./chatgpt-sign-in.js",
      "./grok": "./grok-sign-in.js",
      "./mcp": "./mcp.js",
      "./skills": "./skills.js",
      "./skills/node": "./skills-node.js",
    };
    const targetsOf = (entry) => {
      if (typeof entry === "string") return [entry];
      if (Array.isArray(entry)) return entry.flatMap(targetsOf);
      if (entry && typeof entry === "object") {
        const out = [];
        if (typeof entry.default === "string") out.push(entry.default);
        for (const [key, value] of Object.entries(entry)) {
          if (key === "types") out.push(value);
          else if (key !== "default") out.push(...targetsOf(value));
        }
        return out;
      }
      return [];
    };
    assert.equal(pkg.name, "libfx-blood");
    assert.deepEqual(Object.keys(pkg.exports).sort(), Object.keys(targets).sort());
    for (const [subpath, target] of Object.entries(targets)) {
      const entry = pkg.exports[subpath];
      const files = targetsOf(entry);
      assert.ok(files.includes(target), `${subpath} default target ${target}`);
      assert.ok(files.some((f) => f.endsWith(".d.ts") || f.endsWith(".d.cts")), `${subpath} types`);
      for (const file of files) assert.ok(existsSync(resolve(pkgDir, file)), `${subpath} file ${file} exists`);
      const mod = await import(subpath === "." ? "libfx-blood" : `libfx-blood${subpath.slice(1)}`);
      assert.ok(Object.keys(mod).length > 0, `${subpath} exports`);
    }
    // CommonJS require() entry matches upstream Node 20.19/22.12 behavior.
    assert.ok(existsSync(resolve(pkgDir, "node.cjs")));
    const required = createRequire(import.meta.url)("libfx-blood");
    assert.equal(typeof required.createFxAgent, "function");
    assert.equal(required.libfxApiVersion, 3);
  });
  
  test("getBackendInfo reports versions, capabilities and native ABI compatibility", async () => {
  const info = await sdk.getBackendInfo({ nativeAddon: false });
  assert.equal(info.backend, "blood-acp");
  assert.equal(info.name, "blood-acp");
  assert.equal(info.surface, "agent");
  assert.equal(info.apiVersion, 3);
  assert.equal(info.libfxApiVersion, 3);
  assert.equal(info.sdkApiVersion, 2);
  assert.equal(info.fxSdkApiVersion, 2);
  assert.equal(info.nativeCoreApiVersion, 4);
  assert.equal(info.nativeAvailable, false);
  assert.equal(info.capabilities.nativeCoreAbi, 0);
  for (const cap of ["hostTools", "observe", "hooks", "onEvent", "journal", "durability", "streaming", "sessions", "checkpoint", "steer", "permissions"]) {
    assert.equal(info.capabilities[cap], true, `capability ${cap}`);
  }
  assert.ok(info.attempts.some((a) => a.backend === "native" && a.available === false));
  assert.ok(info.attempts.some((a) => a.backend === "wasm-jspi"));

  const withV4 = await sdk.getBackendInfo({ surface: "terminal", nativeAddon: { libfxApiVersion: 4, createCore() {} } });
  assert.equal(withV4.surface, "terminal");
  assert.equal(withV4.nativeAvailable, true);
  assert.equal(withV4.capabilities.nativeCoreAbi, 4);
  assert.equal(withV4.attempts.find((a) => a.backend === "native").reason, null);

  const withV3 = await sdk.getBackendInfo({ nativeAddon: { libfxApiVersion: 3, createCore() {} } });
  assert.equal(withV3.nativeAvailable, false);
  assert.match(withV3.attempts.find((a) => a.backend === "native").reason, /ABI 3.*v4/);

  const wasmOnly = await sdk.getBackendInfo({ backend: "wasm", nativeAddon: { libfxApiVersion: 4, createCore() {} } });
  assert.equal(wasmOnly.nativeAvailable, false);
  assert.equal(wasmOnly.attempts.some((a) => a.backend === "native"), false);

  await assert.rejects(() => sdk.getBackendInfo("bad"), TypeError);
  await assert.rejects(() => sdk.getBackendInfo({ surface: "other" }), TypeError);
  await assert.rejects(() => sdk.getBackendInfo({ backend: "other" }), TypeError);
});

test("custom host tools execute in-process with context and diagnostics", async (t) => {
  const fxBin = mockFxBin(t);
  const calls = [];
  const diagnostics = [];
  const engine = await sdk.createFxEngine({
    fxBin,
    tools: [{
      name: "echo",
      description: "Echo the text back",
      inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      execute(input, context) {
        calls.push({ input, executionId: context.executionId, sessionId: context.sessionId });
        return "pong:" + input.text;
      },
    }],
    onEvent: (event) => diagnostics.push(event),
  });
  t.after(() => engine.close());

  const turn = engine.prompt("use echo");
  const result = await turn.result;
  assert.equal(result.stopReason, "end_turn");
  const lines = [];
  for await (const line of turn) lines.push(line);
  assert.ok(lines.some((l) => l.type === "text_delta" && l.delta === "pong:ping"));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].input, { text: "ping" });
  assert.equal(calls[0].executionId, "call_1");
  assert.equal(calls[0].sessionId, "sess_mock_1");
  assert.ok(diagnostics.some((e) => e.type === "runtime.start"));
  assert.ok(diagnostics.some((e) => e.type === "runtime.ready"));
  assert.ok(diagnostics.some((e) => e.type === "acp.send"));
  assert.ok(diagnostics.some((e) => e.type === "acp.receive"));
});

test("custom host tools validate descriptors and support keyed/providerExecuted forms", async (t) => {
  const fxBin = mockFxBin(t);
  assert.throws(() => sdk.createFxAgent({ fxBin, tools: [{ name: "bad name", description: "x", inputSchema: {}, execute() {} }] }), TypeError);
  assert.throws(() => sdk.createFxAgent({ fxBin, tools: [{ name: "dup", description: "x", inputSchema: {}, execute() {} }, { name: "dup", description: "y", inputSchema: {}, execute() {} }] }), TypeError);
  assert.throws(() => sdk.createFxAgent({ fxBin, tools: [{ name: "nope", description: "x" }] }), TypeError);
  assert.throws(() => sdk.createFxAgent({ fxBin, tools: [{ name: "web_search", providerExecuted: true, execute() {} }] }), TypeError);

  const calls = [];
  const agent = sdk.createFxAgent({
    name: "keyed-agent",
    fxBin,
    tools: {
      echo: {
        description: "Echo the text back",
        inputSchema: { type: "object" },
        execute(input) { calls.push(input); return "keyed:" + input.text; },
      },
      web_search: { providerExecuted: true },
    },
  });
  t.after(() => agent.close());
  assert.equal(agent.name, "keyed-agent");
  const turn = agent.prompt("use echo");
  assert.equal((await turn.result).stopReason, "end_turn");
  assert.deepEqual(calls, [{ text: "ping" }]);
});

test("observe hooks emit semantic envelopes and route async errors to onError", async (t) => {
  const fxBin = mockFxBin(t);
  const events = [];
  const errors = [];
  const agent = sdk.createFxAgent({
    fxBin,
    tools: [{
      name: "echo",
      description: "Echo the text back",
      inputSchema: { type: "object" },
      execute(input) { return "pong:" + input.text; },
    }],
    observe: {
      captureContent: true,
      onEvent(event) {
        events.push(event);
        if (event.type === "tool.start") return Promise.reject(new Error("observer failed"));
      },
      onError(error) { errors.push(error); },
    },
  });
  t.after(() => agent.close());
  const turn = agent.prompt("use echo");
  const lines = [];
  for await (const line of turn) lines.push(line);
  assert.ok(lines.some((l) => l.type === "text_delta" && l.delta === "pong:ping"), `lines: ${JSON.stringify(lines)}`);
  await agent.journalOpen();
  await agent.journalAppend([{ type: "probe" }]);
  const types = events.map((e) => e.type);
  for (const required of ["turn.start", "tool.start", "tool.end", "turn.end", "journal.restore", "journal.commit"]) {
    assert.ok(types.includes(required), `missing semantic event ${required}: ${types.join(",")}`);
  }
  for (const event of events) {
    assert.equal(event.version, 1);
    assert.equal(event.contentCaptured, true);
    assert.equal(typeof event.stepIndex, "number");
    assert.equal(typeof event.timestamp, "number");
    assert.ok(typeof event.sessionId === "string");
  }
  assert.ok(errors.some((e) => e.message === "observer failed"));

  assert.throws(() => sdk.createFxAgent({ fxBin, observe: {} }), TypeError);
  const withHooks = [];
  const agent2 = sdk.createFxAgent({ fxBin, hooks: { onEvent: (e) => withHooks.push(e) } });
  t.after(() => agent2.close());
  const r2 = await agent2.prompt("hello").result;
  assert.equal(r2.stopReason, "end_turn");
  assert.ok(withHooks.length > 0);
});

test("journal helpers delegate and FxJournal persists with memory persistence", async (t) => {
  const fxBin = mockFxBin(t);
  const persistence = sdk.createMemoryPersistence();
  await assert.rejects(() => persistence.append({ expected: "stale", idempotencyKey: "k0", data: new Uint8Array([1]), barrier: false }), (err) => err.code === "FX_FENCED");
  const engine = await sdk.createFxEngine({ fxBin, persistence });
  t.after(() => engine.close());

  const opened = await bloodInternals.journalOpen(engine, { persistence });
  assert.equal(opened.ok, true);
  assert.equal(opened.sessionId, "sess_mock_1");
  assert.equal(opened.cursor, "0");
  assert.equal(persistence.checkpoint, null);

  const image = { type: "image", mimeType: "image/png", data: "LOCAL" };
  const appended = await bloodInternals.journalAppend(engine, [{ type: "custom", images: [image] }], {
    barrier: true,
    idempotencyKey: "k1",
    marks: [{ start: "1" }],
  });
  assert.equal(appended.cursor, "1");
  assert.equal(appended.count, 1);
  assert.equal(appended.barrier, true);
  assert.equal(persistence.records.length, 1);
  assert.equal(persistence.records[0].idempotencyKey, "k1");
  assert.equal(persistence.records[0].barrier, true);
  assert.deepEqual(persistence.records[0].marks, [{ start: "1" }]);

  const flushed = await bloodInternals.journalFlush(engine);
  assert.deepEqual(flushed, { ok: true, cursor: "1", events: 1 });

  const images = await bloodInternals.journalImages(engine, { limit: 8 });
  assert.equal(images.sessionId, "sess_mock_1");
  assert.equal(images.cursor, "1");
  assert.equal(images.limit, 8);
  assert.deepEqual(images.images, [{ type: "image", mimeType: "image/png", data: "REMOTE" }, image]);

  await persistence.saveCheckpoint({ through: "1", data: new Uint8Array([9]) });
  assert.equal(persistence.checkpoint.through, "1");
  const loaded = await persistence.load();
  assert.equal(loaded.journal.length, 0);
  assert.deepEqual([...loaded.checkpoint.data], [9]);

  const calls = [];
  const fake = {
    journalOpen: (opts) => { calls.push(["open", opts]); return Promise.resolve({ ok: true }); },
    journalAppend: (events, opts) => { calls.push(["append", events, opts]); return Promise.resolve({ cursor: "2" }); },
    journalFlush: (opts) => { calls.push(["flush", opts]); return Promise.resolve({ ok: true }); },
    journalImages: (opts) => { calls.push(["images", opts]); return Promise.resolve({ images: [] }); },
  };
  assert.deepEqual(await bloodInternals.journalOpen(fake, { persistence }), { ok: true });
  assert.deepEqual(await bloodInternals.journalAppend(fake, [{ a: 1 }], { barrier: true }), { cursor: "2" });
  assert.deepEqual(await bloodInternals.journalFlush(fake, { force: true }), { ok: true });
  assert.deepEqual(await bloodInternals.journalImages(fake, { limit: 2 }), { images: [] });
  assert.deepEqual(calls, [
    ["open", { persistence }],
    ["append", [{ a: 1 }], { barrier: true }],
    ["flush", { force: true }],
    ["images", { limit: 2 }],
  ]);
  await assert.rejects(() => bloodInternals.journalOpen(null), TypeError);

  const agent = sdk.createFxAgent({ fxBin });
  t.after(() => agent.close());
  assert.equal((await agent.journalOpen()).ok, true);
  assert.equal((await agent.journalAppend([{ type: "agent" }])).cursor, "1");
  assert.equal((await agent.journalFlush()).ok, true);
  assert.equal((await agent.journalImages()).images.length, 1);
  const named = agent.session("sess_named");
  assert.equal((await named.journalOpen()).sessionId, "sess_named");
  assert.equal((await agent.journalOpen("sess_named")).sessionId, "sess_named");
});

// Upstream `sdk/engine.js:1912` handles core→host `libfx/tool_call` requests
// emitted by `src/napi_core_main.zig`. Exercise the real bin/libfx_blood.node
// N-API v4 core bridge: host tool registration at initialize, correlated
// core→host tool invocation, and host callback method dispatch.
test("N-API v4 core bridge dispatches correlated libfx/tool_call and host callbacks", async (t) => {
  const addon = createRequire(import.meta.url)(join(pkgDir, "../bin/libfx_blood.node"));
  assert.equal(addon.libfxApiVersion, 4);
  const dir = mkdtempSync(join(tmpdir(), "libfx-blood-napi-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const calls = [];
  const outbound = [];
  const notifications = [];
  const tools = {
    echo: {
      description: "Echo text",
      inputSchema: { type: "object", properties: { text: { type: "string" } } },
      execute(input, ctx) {
        calls.push({ name: "echo", input, ctx });
        return { content: "pong:" + input.text, isError: false };
      },
    },
    add: {
      description: "Add numbers",
      inputSchema: { type: "object", properties: { a: { type: "number" }, b: { type: "number" } } },
      execute(input, ctx) {
        calls.push({ name: "add", input, ctx });
        return { content: String(input.a + input.b), isError: false };
      },
    },
  };
  const descriptors = Object.entries(tools).map(([name, tool]) => ({
    name, description: tool.description, inputSchema: tool.inputSchema,
  }));

  const core = addon.createCore({
    apiKey: "napi-host-tool-test-key",
    home: dir,
    workspaceRoot: pkgDir,
  });
  const fd = addon.takeCoreReadyFd(core);
  const send = (obj) => addon.writeCore(core, Buffer.from(JSON.stringify(obj) + "\n"));
  const waiters = new Map();
  const responses = new Map();
  let buffer = "";
  const pump = setInterval(() => {
    const chunk = addon.drainCore(core);
    if (!chunk || !chunk.length) return;
    buffer += chunk.toString("utf8");
    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      if (!line.trim()) continue;
      const msg = JSON.parse(line);
      if (msg.method) {
        if (msg.id !== undefined) {
          outbound.push(msg);
          let result;
          if (msg.method === "libfx/tool_call") {
            const tool = tools[msg.params?.name];
            result = tool
              ? tool.execute(msg.params.input ?? {}, {
                  toolCallId: msg.params.toolCallId,
                  executionId: msg.params.executionId,
                  sessionId: msg.params.sessionId,
                })
              : { content: "unknown host tool: " + String(msg.params?.name), isError: true };
          } else {
            result = {};
          }
          send({ jsonrpc: "2.0", id: msg.id, result });
        } else {
          notifications.push(msg);
        }
      } else if (msg.id !== undefined) {
        responses.set(msg.id, msg);
        const resolve = waiters.get(msg.id);
        if (resolve) { waiters.delete(msg.id); resolve(msg); }
      }
    }
  }, 5);
  const waitFor = (id) => new Promise((resolve, reject) => {
    if (responses.has(id)) return resolve(responses.get(id));
    const timer = setTimeout(() => {
      waiters.delete(id);
      reject(new Error(`timed out waiting for N-API response id=${id}`));
    }, 5000);
    waiters.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
  });
  t.after(() => {
    clearInterval(pump);
    try { addon.closeCore(core); } catch {}
    addon.destroyCore(core);
    try { closeSync(fd); } catch {}
  });

  send({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: {
      protocolVersion: 1,
      clientInfo: { name: "libfx-blood-sdk-test", version: "1.0" },
      clientCapabilities: { libfx: { tools: descriptors, instructions: "call host tools" } },
    },
  });
  const init = await waitFor(1);
  assert.equal(init.result.protocolVersion, 1);
  assert.equal(init.result.agentInfo.name, "fx-blood-napi");
  assert.equal(init.error, undefined);

  send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: dir, mcpServers: [] } });
  const sess = await waitFor(2);
  const sid = sess.result.sessionId;
  assert.ok(sid);

  // Core→host tool calls driven by a prompt, correlated by unique outbound ids.
  send({
    jsonrpc: "2.0", id: 3, method: "session/prompt",
    params: {
      sessionId: sid,
      prompt: '<fx_host_tool name="echo">{"text":"ping"}</fx_host_tool>' +
              '<fx_host_tool name="add">{"a":7,"b":8}</fx_host_tool>',
    },
  });
  const promptResult = await waitFor(3);
  assert.equal(promptResult.error, undefined);
  assert.equal(promptResult.result.stopReason, "end_turn");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map((c) => c.name), ["echo", "add"]);
  assert.deepEqual(calls[0].input, { text: "ping" });
  assert.deepEqual(calls[1].input, { a: 7, b: 8 });
  assert.equal(calls[0].ctx.sessionId, sid);
  assert.equal(calls[0].ctx.toolCallId, "host_tool_1");
  assert.equal(calls[1].ctx.toolCallId, "host_tool_2");

  const toolRequests = outbound.filter((m) => m.method === "libfx/tool_call");
  assert.equal(toolRequests.length, 2);
  assert.notEqual(toolRequests[0].id, toolRequests[1].id);
  assert.ok(Number(toolRequests[0].id) > 3);
  assert.deepEqual(toolRequests.map((m) => m.params.name), ["echo", "add"]);
  const updates = notifications.filter((m) => m.method === "session/update").map((m) => m.params.update);
  assert.ok(updates.some((u) => u.sessionUpdate === "tool_call" && u.toolCallId === "host_tool_1"));
  assert.ok(updates.some((u) => u.sessionUpdate === "tool_call_update" && u.status === "completed"));
  assert.ok(updates.some((u) => u.sessionUpdate === "agent_message_chunk" && u.content.text === "pong:ping"));
  assert.ok(updates.some((u) => u.sessionUpdate === "agent_message_chunk" && u.content.text === "15"));
  const hooks = notifications.filter((m) => m.method === "libfx/hook").map((m) => m.params.type);
  assert.ok(hooks.includes("tool.start") && hooks.includes("tool.end"));

  // Host→core libfx/tool_call no longer returns -32601: the addon correlates
  // the request with its own core→host callback and returns the host result.
  send({
    jsonrpc: "2.0", id: 4, method: "libfx/tool_call",
    params: { sessionId: sid, name: "echo", toolCallId: "c-direct", input: { text: "direct" } },
  });
  const direct = await waitFor(4);
  assert.equal(direct.error, undefined);
  assert.deepEqual(direct.result, { content: "pong:direct", isError: false });
  assert.equal(outbound.filter((m) => m.method === "libfx/tool_call").length, 3);

  send({
    jsonrpc: "2.0", id: 5, method: "libfx/tool_call",
    params: { sessionId: sid, name: "missing_tool", toolCallId: "c-missing", input: {} },
  });
  const missing = await waitFor(5);
  assert.equal(missing.error, undefined);
  assert.equal(missing.result.isError, true);
  assert.match(missing.result.content, /unknown host tool: missing_tool/);

  // Other upstream libfx host-callback methods dispatch without -32601.
  send({ jsonrpc: "2.0", id: 6, method: "libfx/steer", params: { sessionId: sid, text: "hello" } });
  assert.equal((await waitFor(6)).result, null);
  send({ jsonrpc: "2.0", id: 7, method: "libfx/withdraw", params: { sessionId: sid, id: "i1" } });
  assert.deepEqual((await waitFor(7)).result, { result: "withdrawn" });
  send({ jsonrpc: "2.0", id: 8, method: "libfx/journal_flush", params: { sessionId: sid } });
  assert.deepEqual((await waitFor(8)).result, {});
  assert.ok(outbound.some((m) => m.method === "libfx/journal_flush"));
  send({ jsonrpc: "2.0", id: 9, method: "libfx/snapshot", params: { sessionId: sid } });
  const snap = await waitFor(9);
  assert.ok(Number.isInteger(snap.result.snapshotAttachment) && snap.result.snapshotAttachment > 0);
  assert.ok(outbound.some((m) => m.method === "libfx/snapshot"));

  addon.destroyCore(core);
  assert.throws(() => addon.coreExited(core), (err) => err.code === "LIBFX_NATIVE_CLOSED");
});
