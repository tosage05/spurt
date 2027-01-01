// H4 deterministic differential end-to-end harness: upstream pi 1.12.0 vs Spurt bin/pi.
// Starts an identical loopback mock provider server (Anthropic Messages, OpenAI Chat
// Completions, OpenAI Responses, Google Generative AI SSE) and a mock MCP stdio server;
// drives both CLIs with identical PI_CODING_AGENT_DIR and captures stdout/stderr,
// session JSONL, RPC output and HTTP request bytes, then measures exact + normalized diffs.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const UPSTREAM_CLI = process.env.UPSTREAM_PI || '~/.pi/agent/install/releases/1.12.0/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js';
const SPURT_BIN = process.env.SPURT_PI || path.join(REPO, 'bin/pi');
const WORK = process.env.H4_WORK || '/tmp/pi-h4/diff';
const REPORT_PATH = process.env.H4_REPORT || path.join(WORK, 'report.json');
const MODELS = {
  mockchat: { model: 'chat-test', api: 'openai-completions', suffix: '/v1' },
  mockresp: { model: 'resp-test', api: 'openai-responses', suffix: '/v1' },
  mockanth: { model: 'anth-test', api: 'anthropic-messages', suffix: '' },
  mockgoog: { model: 'goog-test', api: 'google-generative-ai', suffix: '/v1beta' },
};
const PROVIDER_KEY = { chat: 'mockchat', responses: 'mockresp', anthropic: 'mockanth', google: 'mockgoog' };

const AGENT_DIR = path.join(WORK, 'agent');
const WD = path.join(WORK, 'wd');
const SESSIONS = path.join(WORK, 'sessions');
const HOME_DIR = path.join(WORK, 'home');
const MCP_SERVER = path.join(HERE, 'mock_mcp.mjs');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function modelsConfig(port, scenario) {
  const providers = {};
  for (const [id, meta] of Object.entries(MODELS)) {
    const baseUrl = `http://127.0.0.1:${port}/scenario/${scenario}${meta.suffix}`;
    providers[id] = {
      name: `Mock ${id}`,
      baseUrl,
      api: meta.api,
      apiKey: 'test-key',
      models: [{
        id: meta.model,
        name: `Mock ${meta.model}`,
        reasoning: true,
        contextWindow: 128000,
        maxTokens: 4096,
        cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
      }],
    };
  }
  return JSON.stringify({ providers }, null, 2);
}

function mcpConfig() {
  return JSON.stringify({
    mcpServers: {
      mock: {
        command: process.execPath,
        args: [MCP_SERVER],
        enabled: true,
        exposure: 'direct',
        description: 'H4 mock server',
      },
    },
  }, null, 2);
}

const SCENARIOS = [
  { name: 'chat-text', provider: 'chat', scenario: 'text', mode: 'json' },
  { name: 'chat-thinking', provider: 'chat', scenario: 'thinking', mode: 'json' },
  { name: 'chat-tool', provider: 'chat', scenario: 'tool-round', mode: 'json', tools: ['bash'] },
  { name: 'chat-cost', provider: 'chat', scenario: 'cost', mode: 'json' },
  { name: 'chat-length', provider: 'chat', scenario: 'length', mode: 'json' },
  { name: 'chat-empty', provider: 'chat', scenario: 'empty', mode: 'json' },
  { name: 'chat-midstream-error', provider: 'chat', scenario: 'midstream-error', mode: 'json' },
  { name: 'chat-retry500', provider: 'chat', scenario: 'retry500', mode: 'json' },
  { name: 'chat-retry429', provider: 'chat', scenario: 'retry429', mode: 'json' },
  { name: 'chat-error401', provider: 'chat', scenario: 'error401', mode: 'json' },
  { name: 'resp-text', provider: 'responses', scenario: 'text', mode: 'json' },
  { name: 'resp-thinking', provider: 'responses', scenario: 'thinking', mode: 'json' },
  { name: 'resp-tool', provider: 'responses', scenario: 'tool-round', mode: 'json', tools: ['bash'] },
  { name: 'resp-cost', provider: 'responses', scenario: 'cost', mode: 'json' },
  { name: 'anth-text', provider: 'anthropic', scenario: 'text', mode: 'json' },
  { name: 'anth-thinking', provider: 'anthropic', scenario: 'thinking', mode: 'json' },
  { name: 'anth-tool', provider: 'anthropic', scenario: 'tool-round', mode: 'json', tools: ['bash'] },
  { name: 'anth-cost', provider: 'anthropic', scenario: 'cost', mode: 'json' },
  { name: 'goog-text', provider: 'google', scenario: 'text', mode: 'json' },
  { name: 'goog-thinking', provider: 'google', scenario: 'thinking', mode: 'json' },
  { name: 'goog-tool', provider: 'google', scenario: 'tool-round', mode: 'json', tools: ['bash'] },
  { name: 'goog-cost', provider: 'google', scenario: 'cost', mode: 'json' },
  { name: 'session-chat', provider: 'chat', scenario: 'text', mode: 'json', session: true },
  { name: 'session-anth', provider: 'anthropic', scenario: 'text', mode: 'json', session: true },
  { name: 'rpc-state', kind: 'rpc', provider: 'chat', scenario: 'text', stdin: ['{"id":"1","type":"get_state"}', '{"id":"2","type":"get_commands"}', '{"id":"3","type":"get_available_models"}'] },
  { name: 'rpc-errors', kind: 'rpc', provider: 'chat', scenario: 'text', stdin: ['not json', '{"id":"1","type":"definitely_unknown_command"}', '{"id":"2","type":"get_state"}'] },
  { name: 'mcp-list-json', kind: 'mcp', args: ['mcp', 'list', '--json'], scenario: 'text', mcp: true },
  { name: 'mcp-list-text', kind: 'mcp', args: ['mcp', 'list'], scenario: 'text', mcp: true },
  { name: 'mcp-prompt', provider: 'chat', scenario: 'text', mode: 'json', mcp: true },
];

function buildArgs(sc) {
  if (sc.kind === 'rpc') {
    return ['--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files', '--mode', 'rpc', '--no-session'];
  }
  if (sc.kind === 'mcp') return sc.args;
  const provider = PROVIDER_KEY[sc.provider];
  const model = MODELS[provider].model;
  const args = ['--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files', '--mode', 'json'];
  if (sc.tools) args.push('--tools', sc.tools.join(','));
  else args.push('--no-tools', '--no-mcp');
  if (!sc.session) args.push('--no-session');
  args.push('-p', '--provider', provider, '--model', model, '--api-key', 'test-key');
  if (!sc.mcp) args.push('--no-mcp');
  args.push('hi');
  return args;
}

function resetDirs(sc, port) {
  fs.rmSync(AGENT_DIR, { recursive: true, force: true });
  fs.rmSync(WD, { recursive: true, force: true });
  fs.rmSync(SESSIONS, { recursive: true, force: true });
  fs.rmSync(HOME_DIR, { recursive: true, force: true });
  fs.mkdirSync(AGENT_DIR, { recursive: true });
  fs.mkdirSync(WD, { recursive: true });
  fs.mkdirSync(SESSIONS, { recursive: true });
  fs.mkdirSync(HOME_DIR, { recursive: true });
  fs.writeFileSync(path.join(AGENT_DIR, 'models.json'), modelsConfig(port, sc.scenario));
  fs.writeFileSync(path.join(AGENT_DIR, 'settings.json'), '{}\n');
  if (sc.mcp) fs.writeFileSync(path.join(AGENT_DIR, 'mcp.json'), mcpConfig());
  if (sc.session) fs.writeFileSync(path.join(AGENT_DIR, 'settings.json'), JSON.stringify({ defaultProvider: PROVIDER_KEY[sc.provider], defaultModel: MODELS[PROVIDER_KEY[sc.provider]].model }) + '\n');
}

function collectFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...collectFiles(p, base));
    else if (ent.isFile()) out.push({ rel: path.relative(base, p), content: fs.readFileSync(p, 'utf8') });
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function normalizeText(s) {
  return s
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<UUID>')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<ISO>')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z_<UUID>/g, '<SESSIONFILE>')
    .replace(/ephemeral-\d+/g, 'ephemeral-<TS>')
    .replace(/\d{13}/g, '<EPOCHMS>')
    .replace(/"timestamp":\d+/g, '"timestamp":<EPOCHMS>')
    .replace(/"durationMs":\d+/g, '"durationMs":<MS>')
    .replace(/"(id|parentId|targetId)":"[0-9a-f]{8}"/g, '"$1":"<ENTRYID>"')
    .replace(/"leafId":"[0-9a-f]{8}"/g, '"leafId":"<ENTRYID>"');
}

function normalizeUrlPath(s) {
  // normalize scenario prefix? same server/scenario across both runs, so leave exact.
  return s;
}

function compareBuffers(aBuf, bBuf) {
  const equal = aBuf.equals(bBuf);
  let firstDiff = -1;
  const n = Math.min(aBuf.length, bBuf.length);
  for (let i = 0; i < n; i++) if (aBuf[i] !== bBuf[i]) { firstDiff = i; break; }
  if (firstDiff < 0 && aBuf.length !== bBuf.length) firstDiff = n;
  return { equal, aBytes: aBuf.length, bBytes: bBuf.length, firstDiff };
}

function firstDiffLines(a, b, maxLines = 12) {
  if (a === b) return [];
  const al = a.split('\n');
  const bl = b.split('\n');
  const out = [];
  const n = Math.max(al.length, bl.length);
  for (let i = 0; i < n && out.length < maxLines; i++) {
    if (al[i] !== bl[i]) {
      out.push({ line: i + 1, upstream: (al[i] ?? '').slice(0, 400), spurt: (bl[i] ?? '').slice(0, 400) });
    }
  }
  return out;
}

async function runOne(label, sc, port, args) {
  resetDirs(sc, port);
  await fetch(`http://127.0.0.1:${port}/__reset`, { method: 'POST', body: JSON.stringify({ label }) });
  const resultDir = path.join(WORK, 'results', sc.name, label);
  await fsp.mkdir(resultDir, { recursive: true });
  const env = {
    ...process.env,
    HOME: HOME_DIR,
    PI_CODING_AGENT_DIR: AGENT_DIR,
    PI_CODING_AGENT_SESSION_DIR: SESSIONS,
    PI_OFFLINE: '1',
  };
  delete env.PI_CODING_AGENT_DIR_ORIG;
  delete env.PI_API_KEY;
  let cmd, cmdArgs;
  if (label === 'upstream') { cmd = process.execPath; cmdArgs = [UPSTREAM_CLI, ...args]; }
  else { cmd = SPURT_BIN; cmdArgs = args; }
  const started = Date.now();
  const child = spawn(cmd, cmdArgs, { cwd: WD, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const stdoutChunks = [];
  const stderrChunks = [];
  child.stdout.on('data', (c) => stdoutChunks.push(c));
  child.stderr.on('data', (c) => stderrChunks.push(c));
  if (sc.kind === 'rpc') {
    child.stdin.write(sc.stdin.join('\n') + '\n');
  }
  child.stdin.end();
  const timeoutMs = sc.timeoutMs || 25000;
  const timedOut = await new Promise((resolve) => {
    const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve(true); }, timeoutMs);
    child.on('close', () => { clearTimeout(t); resolve(false); });
  });
  const exitCode = child.exitCode ?? -1;
  const stdout = Buffer.concat(stdoutChunks);
  const stderr = Buffer.concat(stderrChunks);
  const durationMs = Date.now() - started;
  const requests = await (await fetch(`http://127.0.0.1:${port}/__requests`)).json();
  const sessFiles = collectFiles(SESSIONS);
  const agentFiles = collectFiles(AGENT_DIR).filter((f) => !['models.json', 'settings.json', 'mcp.json'].includes(f.rel));
  fs.writeFileSync(path.join(resultDir, 'stdout.bin'), stdout);
  fs.writeFileSync(path.join(resultDir, 'stderr.bin'), stderr);
  fs.writeFileSync(path.join(resultDir, 'requests.json'), JSON.stringify(requests, null, 2));
  for (const f of sessFiles) {
    const p = path.join(resultDir, 'sessions', f.rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, f.content);
  }
  fs.writeFileSync(path.join(resultDir, 'agentfiles.json'), JSON.stringify(agentFiles, null, 2));
  return { label, exitCode, timedOut, durationMs, stdout, stderr, requests, sessFiles, agentFiles };
}

function summarizePair(up, sp) {
  const stdoutCmp = compareBuffers(up.stdout, sp.stdout);
  const stderrCmp = compareBuffers(up.stderr, sp.stderr);
  const upText = up.stdout.toString('utf8');
  const spText = sp.stdout.toString('utf8');
  const normOutEqual = normalizeText(upText) === normalizeText(spText);
  const normErrEqual = normalizeText(up.stderr.toString('utf8')) === normalizeText(sp.stderr.toString('utf8'));
  // Requests comparison: compare method/url/body and selected deterministic headers.
  const reqNorm = (r) => r.map((x) => ({
    method: x.method,
    url: normalizeUrlPath(x.url),
    rest: x.rest,
    contentType: x.headers['content-type'],
    accept: x.headers.accept,
    authorization: x.headers.authorization,
    userAgent: x.headers['user-agent'],
    body: normalizeText(x.body),
  }));
  const upReq = reqNorm(up.requests);
  const spReq = reqNorm(sp.requests);
  const reqEqual = JSON.stringify(upReq) === JSON.stringify(spReq);
  const reqCountEqual = up.requests.length === sp.requests.length;
  const sessNamesUp = up.sessFiles.map((f) => f.rel);
  const sessNamesSp = sp.sessFiles.map((f) => f.rel);
  const sessUpNorm = up.sessFiles.map((f) => ({ rel: normalizeText(f.rel), content: normalizeText(f.content) }));
  const sessSpNorm = sp.sessFiles.map((f) => ({ rel: normalizeText(f.rel), content: normalizeText(f.content) }));
  const sessNormEqual = JSON.stringify(sessUpNorm) === JSON.stringify(sessSpNorm);
  const sessRawEqual = up.sessFiles.length === sp.sessFiles.length && up.sessFiles.every((f, i) => sp.sessFiles[i] && f.rel === sp.sessFiles[i].rel && f.content === sp.sessFiles[i].content);
  return {
    exit: { upstream: up.exitCode, spurt: sp.exitCode, timedOut: { upstream: up.timedOut, spurt: sp.timedOut }, equal: up.exitCode === sp.exitCode && up.timedOut === sp.timedOut },
    stdout: { ...stdoutCmp, normalizedEqual: normOutEqual, diffLines: firstDiffLines(upText, spText) },
    stderr: { ...stderrCmp, normalizedEqual: normErrEqual, diffLines: firstDiffLines(up.stderr.toString('utf8'), sp.stderr.toString('utf8')) },
    requests: { upstream: up.requests.length, spurt: sp.requests.length, countEqual: reqCountEqual, canonicalEqual: reqEqual, upstreamCanonical: upReq, spurtCanonical: spReq },
    sessions: { upstream: sessNamesUp, spurt: sessNamesSp, rawEqual: sessRawEqual, normalizedEqual: sessNormEqual },
    agentFiles: { upstream: up.agentFiles.map((f) => f.rel), spurt: sp.agentFiles.map((f) => f.rel) },
    durationMs: { upstream: up.durationMs, spurt: sp.durationMs },
  };
}

async function main() {
  const reportOnly = process.argv.includes('--report-only');
  fs.rmSync(WORK, { recursive: true, force: true });
  await fsp.mkdir(WORK, { recursive: true });
  const portFile = path.join(WORK, 'mock.port');
  const server = spawn(process.execPath, [path.join(HERE, 'mock_provider.mjs')], {
    env: { ...process.env, MOCK_PORT: '0', MOCK_PORT_FILE: portFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErr = '';
  server.stderr.on('data', (c) => { serverErr += c.toString(); });
  const deadline = Date.now() + 5000;
  while (!fs.existsSync(portFile) && Date.now() < deadline) await sleep(25);
  if (!fs.existsSync(portFile)) throw new Error('mock server did not start: ' + serverErr);
  const port = Number(fs.readFileSync(portFile, 'utf8').trim());
  const report = {
    harness: 'pi_cli/h4_harness/differential.mjs',
    upstream: UPSTREAM_CLI,
    spurt: SPURT_BIN,
    port,
    startedAt: new Date().toISOString(),
    scenarios: [],
  };
  let exactScenarios = 0;
  let exitEqual = 0;
  const only = process.env.H4_ONLY ? new Set(process.env.H4_ONLY.split(',').filter(Boolean)) : null;
  const runScenarios = only ? SCENARIOS.filter((sc) => only.has(sc.name)) : SCENARIOS;
  for (const sc of runScenarios) {
    const args = buildArgs(sc);
    const up = await runOne('upstream', sc, port, args);
    const sp = await runOne('spurt', sc, port, args);
    const summary = summarizePair(up, sp);
    const entry = { name: sc.name, kind: sc.kind || 'print', provider: sc.provider || null, scenario: sc.scenario, args, summary };
    report.scenarios.push(entry);
    const exact = summary.exit.equal && summary.stdout.equal && summary.stderr.equal && summary.sessions.rawEqual && summary.requests.canonicalEqual;
    if (exact) exactScenarios++;
    if (summary.exit.equal) exitEqual++;
    const flag = exact ? 'EXACT' : summary.stdout.normalizedEqual && summary.exit.equal ? 'NORMALIZED_EQ' : 'DIFF';
    console.log(`${sc.name.padEnd(20)} ${flag.padEnd(13)} exit up=${summary.exit.upstream} sp=${summary.exit.spurt} out ${summary.stdout.aBytes}/${summary.stdout.bBytes} ${summary.stdout.equal ? '=' : '≠'} norm=${summary.stdout.normalizedEqual} req ${summary.requests.upstream}/${summary.requests.spurt} eq=${summary.requests.canonicalEqual} sess=${summary.sessions.rawEqual ? '=' : summary.sessions.normalizedEqual ? 'norm' : '≠'}`);
  }
  report.summary = {
    scenarios: SCENARIOS.length,
    exactScenarios,
    exitEqual,
    stdoutExact: report.scenarios.filter((s) => s.summary.stdout.equal).length,
    stdoutNormalizedEqual: report.scenarios.filter((s) => s.summary.stdout.normalizedEqual).length,
    stderrExact: report.scenarios.filter((s) => s.summary.stderr.equal).length,
    requestCanonicalEqual: report.scenarios.filter((s) => s.summary.requests.canonicalEqual).length,
    sessionRawEqual: report.scenarios.filter((s) => s.summary.sessions.rawEqual).length,
    sessionNormalizedEqual: report.scenarios.filter((s) => s.summary.sessions.normalizedEqual).length,
  };
  await fsp.mkdir(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log('SUMMARY ' + JSON.stringify(report.summary));
  console.log('REPORT ' + REPORT_PATH);
  server.kill('SIGTERM');
  process.exit(0);
}

main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
