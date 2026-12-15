#!/usr/bin/env node
/**
 * Folio Local MCP Server (Zero-dependency stdio JSON-RPC 2.0)
 * Connects external AI agents (Codex, Claude Desktop, Cursor, Antigravity, Muse, etc.)
 * to Folio's local Agent Bridge HTTP API (127.0.0.1).
 *
 * Environment variables:
 *   FOLIO_BRIDGE_URL   (default: http://127.0.0.1:43120)
 *   FOLIO_BRIDGE_TOKEN (Bearer token shown in Folio -> 외부 에이전트 연동)
 */

const readline = require('readline');

const BASE_URL = (process.env.FOLIO_BRIDGE_URL || 'http://127.0.0.1:43120').replace(/\/+$/, '');
const TOKEN = (process.env.FOLIO_BRIDGE_TOKEN || '').trim();

const TOOLS = [
  {
    name: 'folio_list_pages',
    description: 'List active Markdown pages and folders in the local Folio workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        folder: { type: 'string', description: 'Optional relative folder filter (e.g. "개발 업무/3D 설계")' },
        query: { type: 'string', description: 'Optional keyword to filter page titles or content' },
      },
    },
  },
  {
    name: 'folio_read_page',
    description: 'Read the full Markdown content and YAML metadata of a Folio page by its ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Page ID returned by folio_list_pages or folio_get_schedule' },
      },
      required: ['id'],
    },
  },
  {
    name: 'folio_create_page',
    description: 'Create a new Markdown note in the Folio workspace (optionally inside a nested subfolder).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Page title' },
        content: { type: 'string', description: 'Markdown body content' },
        folder: { type: 'string', description: 'Optional relative folder path (e.g. "업무/회의록")' },
        icon: { type: 'string', description: 'Optional emoji icon' },
      },
      required: ['title'],
    },
  },
  {
    name: 'folio_get_schedule',
    description: 'Get upcoming tasks and scheduled items (with dueDate, status, priority, tags) from Folio databases.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Optional start date YYYY-MM-DD' },
        to: { type: 'string', description: 'Optional end date YYYY-MM-DD' },
        includeDone: { type: 'boolean', description: 'Include completed items (default: false)' },
      },
    },
  },
  {
    name: 'folio_add_schedule',
    description: 'Add a new scheduled task/event with a due date into Folio.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Task or event title' },
        dueDate: { type: 'string', description: 'Due date in YYYY-MM-DD format' },
        priority: { type: 'string', enum: ['높음', '보통', '낮음'], description: 'Priority level' },
        status: { type: 'string', description: 'Status label (default: "할 일")' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags' },
        content: { type: 'string', description: 'Optional Markdown notes for the task' },
      },
      required: ['title', 'dueDate'],
    },
  },
];

async function bridgeFetch(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `Folio Bridge HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return data;
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'folio_list_pages': {
      const qs = new URLSearchParams();
      if (args.folder) qs.set('folder', String(args.folder));
      if (args.query) qs.set('q', String(args.query));
      const q = qs.toString() ? `?${qs.toString()}` : '';
      return bridgeFetch(`/api/pages${q}`);
    }
    case 'folio_read_page': {
      return bridgeFetch(`/api/pages/${encodeURIComponent(String(args.id || ''))}`);
    }
    case 'folio_create_page': {
      return bridgeFetch('/api/pages', {
        method: 'POST',
        body: JSON.stringify({
          title: args.title,
          content: args.content || '',
          folder: args.folder || '',
          icon: args.icon || '📄',
        }),
      });
    }
    case 'folio_get_schedule': {
      const qs = new URLSearchParams();
      if (args.from) qs.set('from', String(args.from));
      if (args.to) qs.set('to', String(args.to));
      if (args.includeDone) qs.set('includeDone', 'true');
      const q = qs.toString() ? `?${qs.toString()}` : '';
      return bridgeFetch(`/api/schedule${q}`);
    }
    case 'folio_add_schedule': {
      return bridgeFetch('/api/schedule', {
        method: 'POST',
        body: JSON.stringify({
          title: args.title,
          dueDate: args.dueDate,
          priority: args.priority || '보통',
          status: args.status || '할 일',
          tags: Array.isArray(args.tags) ? args.tags : [],
          content: args.content || '',
        }),
      });
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const id = req.id;
  const method = req.method;

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'folio-local-mcp', version: '1.2.2' },
        },
      });
      return;
    }

    if (method === 'notifications/initialized') {
      return;
    }

    if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const { name, arguments: toolArgs } = req.params || {};
      const data = await handleToolCall(name, toolArgs);
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        },
      });
      return;
    }

    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Error: ${err?.message || String(err)}` }],
        },
      });
    }
  }
});
