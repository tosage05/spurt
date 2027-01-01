// Minimal deterministic MCP stdio server for H4 differential harness.
// Newline-delimited JSON-RPC 2.0 per MCP stdio transport.
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\n');

const tools = [
  {
    name: 'echo',
    description: 'Echo text back',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
];

rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.id === undefined) return; // notification
  const reply = (result) => send({ jsonrpc: '2.0', id: msg.id, result });
  const error = (code, message) => send({ jsonrpc: '2.0', id: msg.id, error: { code, message } });
  switch (msg.method) {
    case 'initialize':
      reply({
        protocolVersion: msg.params?.protocolVersion || '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'h4-mock-mcp', version: '1.0.0' },
      });
      break;
    case 'notifications/initialized':
      break;
    case 'ping':
      reply({});
      break;
    case 'tools/list':
      reply({ tools });
      break;
    case 'tools/call': {
      const name = msg.params?.name;
      const args = msg.params?.arguments || {};
      if (name !== 'echo') return error(-32602, `Unknown tool: ${name}`);
      reply({ content: [{ type: 'text', text: `mock-echo:${args.text ?? ''}` }], isError: false });
      break;
    }
    case 'resources/list':
      reply({ resources: [] });
      break;
    case 'prompts/list':
      reply({ prompts: [] });
      break;
    default:
      error(-32601, `Method not found: ${msg.method}`);
  }
});
