// Deterministic loopback mock provider server for Spurt differential e2e harness.
// Implements exact Anthropic Messages, OpenAI Chat Completions, OpenAI Responses,
// and Google Generative AI SSE streams with text, thinking, tool-call rounds,
// usage/cost, errors and retries. Every request is recorded in memory.
import http from 'node:http';
import fs from 'node:fs';

const requests = [];
const counters = new Map();
const MODELS = { default: 'mock-model' };

function sendSse(res, events) {
  const body = events.join('');
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache',
    'content-length': Buffer.byteLength(body),
    connection: 'keep-alive',
  });
  res.end(body);
}
const sseData = (obj) => `data: ${JSON.stringify(obj)}\n\n`;
const sseEvent = (name, obj) => `event: ${name}\ndata: ${JSON.stringify(obj)}\n\n`;

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function parsePath(url) {
  const m = url.match(/^\/scenario\/([^/]+)(\/.*)?$/);
  if (m) return { scenario: m[1], rest: m[2] || '/' };
  return { scenario: 'text', rest: url };
}

function extractMessages(bodyObj, providerKind) {
  if (!bodyObj) return [];
  if (providerKind === 'chat') return bodyObj.messages || [];
  if (providerKind === 'responses') return bodyObj.input || [];
  if (providerKind === 'anthropic') return bodyObj.messages || [];
  if (providerKind === 'google') return bodyObj.contents || [];
  return [];
}

function hasToolResult(bodyObj, kind) {
  if (!bodyObj) return false;
  if (kind === 'chat') {
    for (const m of bodyObj.messages || []) {
      if (m.role === 'tool' || m.role === 'function') return true;
    }
  } else if (kind === 'responses') {
    for (const it of bodyObj.input || []) {
      if (it.type === 'function_call_output' || it.type === 'custom_tool_call_output') return true;
    }
  } else if (kind === 'anthropic') {
    for (const m of bodyObj.messages || []) {
      if (m.role === 'user' && Array.isArray(m.content)) {
        if (m.content.some((c) => c.type === 'tool_result')) return true;
      }
    }
  } else if (kind === 'google') {
    for (const c of bodyObj.contents || []) {
      if (Array.isArray(c.parts) && c.parts.some((p) => p.functionResponse)) return true;
    }
  }
  return false;
}

function modelOf(bodyObj, req) {
  if (bodyObj?.model) return bodyObj.model;
  const m = (req.url || '').match(/models\/([^:?]+)/);
  return m ? decodeURIComponent(m[1]) : MODELS.default;
}

function errorStatus(scenario, key) {
  if (scenario === 'error401') {
    return { status: 401, body: { error: { message: 'mock invalid api key', type: 'authentication_error' } } };
  }
  if (scenario === 'error500') {
    return { status: 500, body: { error: { message: 'mock server exploded', type: 'server_error' } } };
  }
  if (scenario === 'retry500' || scenario === 'retry429') {
    const n = counters.get(key) || 0;
    counters.set(key, n + 1);
    if (n === 0) {
      if (scenario === 'retry429') return { status: 429, headers: { 'retry-after': '0' }, body: { error: { message: 'mock rate limited', type: 'rate_limit_error' } } };
      return { status: 500, body: { error: { message: 'mock transient failure', type: 'server_error' } } };
    }
  }
  return null;
}

function handleChat(req, res, scenario, bodyObj) {
  const model = modelOf(bodyObj, req);
  const err = errorStatus(scenario, 'chat');
  if (err) {
    res.writeHead(err.status, { 'content-type': 'application/json', ...(err.headers || {}) });
    res.end(JSON.stringify(err.body));
    return;
  }
  const id = 'chatcmpl-h4';
  const base = { id, object: 'chat.completion.chunk', created: 1700000000, model };
  const stream = bodyObj?.stream === true;
  const think = scenario === 'thinking' || scenario === 'cost';
  const wantTool = scenario === 'tool-round' && !hasToolResult(bodyObj, 'chat');
  const text = scenario === 'empty' ? '' : 'hello from mock';
  const events = [];
  const chunk = (delta, finish = null, usage = null) => {
    const o = { ...base, choices: [{ index: 0, delta, finish_reason: finish }] };
    if (usage) o.usage = usage;
    events.push(sseData(o));
  };
  chunk({ role: 'assistant', content: '' });
  if (think && scenario !== 'cost') {
    chunk({ reasoning_content: 'thinking ' });
    chunk({ reasoning_content: 'hard' });
  }
  if (wantTool) {
    chunk({ tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'bash', arguments: '' } }] });
    chunk({ tool_calls: [{ index: 0, function: { arguments: '{"command":"echo hi"}' } }] });
    chunk({}, 'tool_calls', { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 });
  } else if (scenario === 'midstream-error') {
    chunk({ content: 'partial' });
    events.push('data: {"error":{"message":"stream exploded","type":"server_error"}}\n\n');
  } else {
    if (text.length > 0) chunk({ content: text });
    const reason = scenario === 'length' ? 'length' : 'stop';
    chunk({}, reason, { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 });
  }
  if (stream) {
    events.push('data: [DONE]\n\n');
    sendSse(res, events);
  } else {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id, object: 'chat.completion', created: 1700000000, model,
      choices: [{ index: 0, message: { role: 'assistant', content: wantTool ? null : text, ...(wantTool ? { tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'bash', arguments: '{"command":"echo hi"}' } }] } : {}) }, finish_reason: wantTool ? 'tool_calls' : 'stop' }],
      usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
    }));
  }
}

function handleResponses(req, res, scenario, bodyObj) {
  const model = modelOf(bodyObj, req);
  const err = errorStatus(scenario, 'responses');
  if (err) {
    res.writeHead(err.status, { 'content-type': 'application/json', ...(err.headers || {}) });
    res.end(JSON.stringify(err.body));
    return;
  }
  const respObj = (status, output, usage) => ({
    id: 'resp_h4', object: 'response', created_at: 1700000000, status, model,
    output, ...(usage ? { usage } : {}),
  });
  const events = [];
  const ev = (type, obj) => events.push(sseEvent(type, { type, ...obj }));
  ev('response.created', { response: respObj('in_progress', []) });
  ev('response.in_progress', { response: respObj('in_progress', []) });
  const think = scenario === 'thinking' || scenario === 'cost';
  const wantTool = scenario === 'tool-round' && !hasToolResult(bodyObj, 'responses');
  let outIndex = 0;
  const finalOutput = [];
  if (think && scenario !== 'cost') {
    const rid = 'rs_h4';
    const item = { id: rid, type: 'reasoning', summary: [{ type: 'summary_text', text: 'thinking hard' }] };
    ev('response.output_item.added', { output_index: outIndex, item: { id: rid, type: 'reasoning', summary: [] } });
    ev('response.reasoning_summary_part.added', { item_id: rid, output_index: outIndex, summary_index: 0, part: { type: 'summary_text', text: '' } });
    ev('response.reasoning_summary_text.delta', { item_id: rid, output_index: outIndex, summary_index: 0, delta: 'thinking ' });
    ev('response.reasoning_summary_text.delta', { item_id: rid, output_index: outIndex, summary_index: 0, delta: 'hard' });
    ev('response.reasoning_summary_text.done', { item_id: rid, output_index: outIndex, summary_index: 0, text: 'thinking hard' });
    ev('response.output_item.done', { output_index: outIndex, item });
    finalOutput.push(item);
    outIndex++;
  }
  if (wantTool) {
    const fid = 'fc_h4';
    const args = '{"command":"echo hi"}';
    const item = { id: fid, type: 'function_call', status: 'completed', call_id: 'call_1', name: 'bash', arguments: args };
    ev('response.output_item.added', { output_index: outIndex, item: { id: fid, type: 'function_call', call_id: 'call_1', name: 'bash', arguments: '' } });
    ev('response.function_call_arguments.delta', { item_id: fid, output_index: outIndex, delta: args });
    ev('response.function_call_arguments.done', { item_id: fid, output_index: outIndex, arguments: args });
    ev('response.output_item.done', { output_index: outIndex, item });
    finalOutput.push(item);
  } else {
    const itemId = 'msg_h4';
    const text = scenario === 'empty' ? '' : 'hello from mock';
    const part = { type: 'output_text', text, annotations: [] };
    const item = { id: itemId, type: 'message', status: 'completed', role: 'assistant', content: [part] };
    ev('response.output_item.added', { output_index: outIndex, item: { id: itemId, type: 'message', status: 'in_progress', role: 'assistant', content: [] } });
    ev('response.content_part.added', { item_id: itemId, output_index: outIndex, content_index: 0, part: { type: 'output_text', text: '', annotations: [] } });
    if (text.length > 0) ev('response.output_text.delta', { item_id: itemId, output_index: outIndex, content_index: 0, delta: text });
    ev('response.output_text.done', { item_id: itemId, output_index: outIndex, content_index: 0, text });
    ev('response.content_part.done', { item_id: itemId, output_index: outIndex, content_index: 0, part });
    ev('response.output_item.done', { output_index: outIndex, item });
    finalOutput.push(item);
  }
  const usage = { input_tokens: 3, output_tokens: 2, total_tokens: 5, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } };
  ev('response.completed', { response: respObj('completed', finalOutput, usage) });
  sendSse(res, events);
}

function handleAnthropic(req, res, scenario, bodyObj) {
  const model = modelOf(bodyObj, req);
  const err = errorStatus(scenario, 'anthropic');
  if (err) {
    res.writeHead(err.status, { 'content-type': 'application/json', ...(err.headers || {}) });
    res.end(JSON.stringify({ type: 'error', error: { type: err.body.error?.type || 'api_error', message: err.body.error?.message || 'error' } }));
    return;
  }
  const think = scenario === 'thinking' || scenario === 'cost';
  const wantTool = scenario === 'tool-round' && !hasToolResult(bodyObj, 'anthropic');
  const text = scenario === 'empty' ? '' : 'hello from mock';
  const events = [];
  const ev = (name, obj) => events.push(sseEvent(name, { type: name, ...obj }));
  ev('message_start', { message: { id: 'msg_h4', type: 'message', role: 'assistant', content: [], model, stop_reason: null, stop_sequence: null, usage: { input_tokens: 3, output_tokens: 1 } } });
  let idx = 0;
  if (think && scenario !== 'cost') {
    ev('content_block_start', { index: idx, content_block: { type: 'thinking', thinking: '' } });
    ev('content_block_delta', { index: idx, delta: { type: 'thinking_delta', thinking: 'thinking ' } });
    ev('content_block_delta', { index: idx, delta: { type: 'thinking_delta', thinking: 'hard' } });
    ev('content_block_delta', { index: idx, delta: { type: 'signature_delta', signature: 'sig-h4' } });
    ev('content_block_stop', { index: idx });
    idx++;
  }
  if (wantTool) {
    ev('content_block_start', { index: idx, content_block: { type: 'tool_use', id: 'toolu_1', name: 'bash', input: {} } });
    ev('content_block_delta', { index: idx, delta: { type: 'input_json_delta', partial_json: '{"command":"echo hi"}' } });
    ev('content_block_stop', { index: idx });
    ev('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 5 } });
  } else if (scenario === 'midstream-error') {
    ev('content_block_start', { index: idx, content_block: { type: 'text', text: '' } });
    ev('content_block_delta', { index: idx, delta: { type: 'text_delta', text: 'partial' } });
    events.push(sseEvent('error', { type: 'error', error: { type: 'api_error', message: 'stream exploded' } }));
  } else {
    if (text.length > 0) {
      ev('content_block_start', { index: idx, content_block: { type: 'text', text: '' } });
      ev('content_block_delta', { index: idx, delta: { type: 'text_delta', text } });
      ev('content_block_stop', { index: idx });
      idx++;
    }
    ev('message_delta', { delta: { stop_reason: scenario === 'length' ? 'max_tokens' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 2 } });
  }
  ev('message_stop', {});
  sendSse(res, events);
}

function handleGoogle(req, res, scenario, bodyObj) {
  const model = modelOf(bodyObj, req);
  const err = errorStatus(scenario, 'google');
  if (err) {
    res.writeHead(err.status, { 'content-type': 'application/json', ...(err.headers || {}) });
    res.end(JSON.stringify({ error: { code: err.status, message: err.body.error?.message || 'error', status: 'ERROR' } }));
    return;
  }
  const think = scenario === 'thinking' || scenario === 'cost';
  const wantTool = scenario === 'tool-round' && !hasToolResult(bodyObj, 'google');
  const text = scenario === 'empty' ? '' : 'hello from mock';
  const events = [];
  if (wantTool) {
    events.push(sseData({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'bash', args: { command: 'echo hi' } } }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 }, modelVersion: model }));
  } else if (scenario === 'midstream-error') {
    events.push(sseData({ candidates: [{ content: { role: 'model', parts: [{ text: 'partial' }] } }], modelVersion: model }));
    events.push(sseData({ error: { code: 500, message: 'stream exploded', status: 'INTERNAL' } }));
  } else if (think && scenario !== 'cost') {
    events.push(sseData({ candidates: [{ content: { role: 'model', parts: [{ text: 'thinking hard', thought: true }] } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 }, modelVersion: model }));
    events.push(sseData({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: scenario === 'length' ? 'MAX_TOKENS' : 'STOP' }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2, totalTokenCount: 5 }, modelVersion: model }));
  } else {
    const parts = text.length > 0 ? [{ text }] : [];
    events.push(sseData({ candidates: [{ content: { role: 'model', parts }, finishReason: scenario === 'length' ? 'MAX_TOKENS' : 'STOP' }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2, totalTokenCount: 5 }, modelVersion: model }));
  }
  sendSse(res, events);
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/__reset') {
    const raw = await readBody(req);
    let label = '';
    try { label = JSON.parse(raw || '{}').label || ''; } catch {}
    requests.length = 0;
    counters.clear();
    requests.push({ control: 'reset', label });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"ok":true}');
    return;
  }
  if (req.url === '/__requests') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(requests.filter((r) => r.control !== 'reset')));
    return;
  }
  const rawBody = await readBody(req);
  let bodyObj = null;
  try { bodyObj = JSON.parse(rawBody); } catch {}
  const { scenario, rest } = parsePath(req.url);
  requests.push({ method: req.method, url: req.url, scenario, rest, headers: req.headers, body: rawBody, bodyObj });
  try {
    if (rest.includes('/chat/completions')) return handleChat(req, res, scenario, bodyObj);
    if (rest.includes('/responses')) return handleResponses(req, res, scenario, bodyObj);
    if (rest.includes('/messages')) return handleAnthropic(req, res, scenario, bodyObj);
    if (rest.includes(':streamGenerateContent') || rest.includes(':generateContent')) return handleGoogle(req, res, scenario, bodyObj);
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'not found ' + rest } }));
  } catch (e) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { message: String(e && e.stack || e) } }));
  }
});

server.listen(Number(process.env.MOCK_PORT || 0), '127.0.0.1', () => {
  const p = server.address().port;
  if (process.env.MOCK_PORT_FILE) fs.writeFileSync(process.env.MOCK_PORT_FILE, String(p));
  console.log('MOCK_PORT=' + p);
});
