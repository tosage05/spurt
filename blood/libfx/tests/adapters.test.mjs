// Adapter and helper parity tests ported from upstream sdk/tests:
// skills, MCP, durable world, sign-in helpers and engine option helpers.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { createSkillsAdapter } = await import("libfx-blood/skills");
const { loadSkillFile } = await import("libfx-blood/skills/node");
const { createMcpAdapter } = await import("libfx-blood/mcp");
const { world } = await import("libfx-blood/durable-world");
const { local } = await import("libfx-blood/durable-local");
const { vercel } = await import("libfx-blood/durable-vercel");
const chatgpt = await import("libfx-blood/chatgpt");
const grok = await import("libfx-blood/grok");
const wasm = await import("libfx-blood/wasm");
const node = await import("libfx-blood");

function jwt(claims) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64(claims)}.sig`;
}

test("skills adapter builds instructions and rejects invalid records", () => {
  const adapter = createSkillsAdapter([
    { name: "rev", description: "Review briefly", instructions: "Do <rev> & \"check\"", resources: [{ uri: "memory://a", text: "R" }] },
  ]);
  assert.ok(adapter.instructions.includes("<skill name=\"rev\">"));
  assert.ok(adapter.instructions.includes("<description>Review briefly</description>"));
  assert.ok(adapter.instructions.includes("<resource uri=\"memory://a\">\nR\n</resource>"));
  assert.deepEqual(adapter.tools, []);
  assert.throws(() => createSkillsAdapter([{ name: "a", instructions: "x" }, { name: "a", instructions: "y" }]), /duplicate skill name/);
  assert.throws(() => createSkillsAdapter("nope"), /at most 64 records/);
  assert.throws(() => createSkillsAdapter([{ name: "a", instructions: "x".repeat(64 * 1024 + 1) }]), /exceed the 65536 byte libfx limit/);
});

test("skills/node loadSkillFile parses SKILL.md frontmatter from disk", async () => {
  const dir = mkdtempSync(join(tmpdir(), "libfx-skill-"));
  try {
    const path = join(dir, "SKILL.md");
    writeFileSync(path, "---\nname: concise-review\ndescription: Review briefly\n---\nAlways include SKILL_SENTINEL.\n");
    const rec = await loadSkillFile(path, { resources: [{ uri: "memory://s", text: "RES" }], tools: [{ name: "t" }] });
    assert.equal(rec.name, "concise-review");
    assert.equal(rec.description, "Review briefly");
    assert.equal(rec.instructions, "Always include SKILL_SENTINEL.");
    assert.equal(rec.resources[0].uri, "memory://s");
    assert.equal(rec.tools[0].name, "t");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("MCP adapter paginates, renames tools, executes and builds instructions", async () => {
  await assert.rejects(() => createMcpAdapter({}), /listTools\(\) and callTool\(\)/);
  const client = {
    listTools: async (opts) => opts?.cursor === "p2"
      ? { tools: [{ name: "beta", description: "B", inputSchema: { type: "object" } }] }
      : { tools: [{ name: "alpha", description: "A" }], nextCursor: "p2" },
    callTool: async (req) => req.name === "alpha" ? { content: [{ type: "text", text: "ok" }] } : { content: [{ type: "text", text: "bad" }], isError: true },
    readResource: async ({ uri }) => ({ contents: [{ text: `res ${uri}` }] }),
    getPrompt: async ({ name }) => ({ messages: [{ content: { type: "text", text: `prompt ${name}` } }] }),
    getServerVersion: () => ({ name: "srv" }),
    close: async () => { client.closed = true; },
  };
  const adapter = await createMcpAdapter(client, { prefix: "p_", resources: ["file://x"], prompts: ["sum"] });
  assert.deepEqual(adapter.tools.map((t) => t.name), ["p_alpha", "p_beta"]);
  assert.equal(adapter.tools[0].idempotent, false);
  assert.equal(await adapter.tools[0].execute({}, {}), "ok");
  await assert.rejects(() => adapter.tools[1].execute({}, {}), /bad/);
  assert.ok(adapter.instructions.includes("<mcp_resource>\nres file://x\n</mcp_resource>"));
  assert.ok(adapter.instructions.includes("<mcp_prompt>\nprompt sum\n</mcp_prompt>"));
  await adapter.close();
  assert.equal(client.closed, true);
});

test("durable world/local/vercel argument checks and options", () => {
  assert.throws(() => world(42), /takes a World or a function/);
  assert.throws(() => world({}, { pollMs: 0 }), /pollMs must be a positive integer/);
  assert.throws(() => world({}, { leaseMs: 500 }), /leaseMs must be an integer of at least 1000/);
  assert.throws(() => world({}, { livenessKnown: true }), /livenessKnown needs alive/);
  assert.throws(() => world({}, { runInRequest: true }), /runInRequest needs queueLeases/);
  const w = world({}, { name: "app", queueLeases: true });
  assert.equal(w.name, "app");
  assert.equal(w.store, "app");
  assert.equal(w.owned, false);
  assert.equal(w[Symbol.for("libfx.durability")], true);
  assert.throws(() => local({ dir: "" }), /local\(\) dir must be a path/);
  const l = local({ dir: "/tmp/x" });
  assert.equal(l.name, "local");
  assert.equal(l.livenessKnown, true);
  assert.equal(l.queueDurable, false);
  assert.equal(l.alive({ host: "elsewhere", pid: 1 }), null);
  const v = vercel({ leaseMs: 5000 });
  assert.equal(v.name, "vercel");
  assert.equal(v.queueLeases, false);
  assert.equal(vercel().queueLeases, true);
});

test("noneOfChatGPTSignIn: device flow, state mismatch and pasted-address errors", async () => {
  const signIn = await chatgpt.startSignIn();
  assert.ok(signIn.url.startsWith("https://auth.openai.com/oauth/authorize?"));
  assert.ok(signIn.url.includes("code_challenge_method=S256"));
  await assert.rejects(() => chatgpt.finishSignIn(signIn, "http://localhost:1455/auth/callback?code=c&state=wrong"), /different sign-in/);
  const device = await chatgpt.startDeviceSignIn({ fetch: async () => new Response(JSON.stringify({ user_code: "ABCD", device_auth_id: "dev1", interval: 2 }), { status: 200 }) });
  assert.equal(device.userCode, "ABCD");
  assert.equal(device.intervalMs, 2000);
  const pending = await chatgpt.pollDeviceSignIn(device, { fetch: async () => new Response("{}", { status: 403 }) });
  assert.equal(pending, null);
  const token = jwt({ "https://api.openai.com/auth": { chatgpt_account_id: "acct_1" } });
  const calls = [];
  const creds = await chatgpt.pollDeviceSignIn(device, {
    fetch: async (url) => {
      calls.push(String(url));
      if (String(url).endsWith("/api/accounts/deviceauth/token")) return new Response(JSON.stringify({ authorization_code: "code1", code_verifier: "ver1" }), { status: 200 });
      return new Response(JSON.stringify({ access_token: token, refresh_token: "rt", expires_in: 3600 }), { status: 200 });
    },
  });
  assert.equal(creds.accessToken, token);
  assert.equal(creds.accountId, "acct_1");
  assert.ok(calls[1].endsWith("/oauth/token"));
});

test("grok sign-in helpers build PKCE URL and device flow", async () => {
  const signIn = await grok.startSignIn();
  assert.ok(signIn.url.startsWith("https://auth.x.ai/oauth2/authorize?") || signIn.url.startsWith("https://accounts.x.ai/oauth2/authorize?"));
  assert.match(signIn.redirectUri, /^http:\/\/127\.0\.0\.1:\d+\/callback$/);
  const device = await grok.startDeviceSignIn({ fetch: async () => new Response(JSON.stringify({ user_code: "UC", device_code: "DC", verification_uri: "https://x.ai/device", expires_in: 600, interval: 3 }), { status: 200 }) });
  assert.equal(device.userCode, "UC");
  const pending = await grok.pollDeviceSignIn(device, { fetch: async () => new Response(JSON.stringify({ error: "authorization_pending" }), { status: 400 }) });
  assert.equal(pending, null);
});

test("wasm/engine helpers validate model choice, instructions and prompt input", () => {
  assert.equal(typeof wasm.engineInternals, "symbol");
  assert.deepEqual(wasm.normalizeModelChoice({ model: { id: "m", effort: "high", fast: true, ultrafast: false } }), { model: "m", effort: "high", fast: true, ultrafast: false });
  assert.throws(() => wasm.normalizeModelChoice({ model: { id: "m" }, effort: "high" }), /cannot be mixed/);
  assert.throws(() => wasm.normalizeModelChoice({ model: { id: "m", bogus: 1 } }), /unsupported model option: bogus/);
  assert.throws(() => wasm.normalizeModelChoice({ model: { id: "" } }), /model\.id is required/);
  assert.throws(() => wasm.normalizeModelChoice({ model: "m", effort: "a b" }), /effort must use only/);
  assert.throws(() => wasm.normalizeModelChoice({ model: "m", fast: "yes" }), /fast must be a boolean/);
  assert.equal(wasm.normalizeInstructions(undefined), "");
  assert.equal(wasm.normalizeInstructions(["a", "", "b"]), "a\n\nb");
  assert.throws(() => wasm.normalizeInstructions(42), /must be a string or an array of strings/);
  assert.throws(() => wasm.normalizeInstructions("x".repeat(64 * 1024 + 1)), /exceed the 65536 byte libfx limit/);
  assert.throws(() => wasm.normalizeAgentOptions({ provider: "bogus" }), /provider must be/);
  assert.throws(() => wasm.normalizeAgentOptions({ apiKey: "k", env: {} }), /does not accept env/);
  assert.throws(() => wasm.normalizeAgentOptions({ provider: "codex", apiKey: "k" }), /needs a credentials\(\) function/);
  assert.throws(() => wasm.normalizeAgentOptions({ provider: "gateway" }), /apiKey is required/);
  assert.throws(() => wasm.normalizeAgentOptions({ apiKey: "k", observe: { onEvent() {} }, hooks: { onEvent() {} } }), /pass observe or hooks, not both/);
  const normalized = wasm.normalizeAgentOptions({ apiKey: "k", model: "gpt", observe: { onEvent() {} } });
  assert.equal(normalized.providerName, undefined);
  assert.equal(typeof normalized.hooks.onEvent, "function");
  assert.throws(() => wasm.checkPromptInput(""), /prompt is empty/);
  assert.deepEqual(wasm.checkPromptInput("hi"), [{ type: "text", text: "hi" }]);
  assert.deepEqual(wasm.checkPromptInput([{ type: "text", text: "a" }]), [{ type: "text", text: "a" }]);
  assert.throws(() => wasm.checkPromptInput([{ type: "image", mimeType: "image/bmp", data: "x" }]), /mimeType must be/);
});
