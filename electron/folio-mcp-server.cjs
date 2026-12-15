#!/usr/bin/env node
/**
 * Folio Local MCP Server v1.3.0 (Zero-dependency stdio JSON-RPC 2.0)
 * Exposes 18 tools for external AI agents (Antigravity, Codex, Claude Desktop, Cursor, Muse)
 * to search, read, write, organize, and manage schedules/todos in the local Folio workspace.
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
    description: 'List active Markdown pages in Folio. Supports filtering by folder, tag, category, or keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        folder: { type: 'string', description: 'Optional relative folder filter (e.g. "개발 업무/3D 설계")' },
        tag: { type: 'string', description: 'Optional tag filter without # (e.g. "회의")' },
        category: { type: 'string', description: 'Optional YAML category filter (e.g. "회의록")' },
        query: { type: 'string', description: 'Optional keyword to filter titles or content' },
      },
    },
  },
  {
    name: 'folio_search_notes',
    description: 'Full-text search across all notes in the Folio vault, returning matching snippets and metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keyword or phrase' },
        limit: { type: 'number', description: 'Max results to return (default: 10)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'folio_read_page',
    description: 'Read the full Markdown content, YAML metadata, and properties of a Folio page by its ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Page ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'folio_create_page',
    description: 'Create a new Markdown note in Folio with optional folder, icon, category, tags, and custom YAML metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Page title' },
        content: { type: 'string', description: 'Markdown body content' },
        folder: { type: 'string', description: 'Optional relative folder path (e.g. "업무/회의록")' },
        icon: { type: 'string', description: 'Optional emoji icon' },
        category: { type: 'string', description: 'Optional note category stored in YAML frontmatter' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags (e.g. ["회의", "업무"])' },
        yamlMeta: { type: 'object', description: 'Optional extra YAML frontmatter key-value pairs' },
      },
      required: ['title'],
    },
  },
  {
    name: 'folio_update_page',
    description: 'Update an existing Folio page (title, content, folder, icon, props, or yamlMeta).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Page ID to update' },
        title: { type: 'string', description: 'New title' },
        content: { type: 'string', description: 'New full Markdown content' },
        folder: { type: 'string', description: 'Move to relative folder path' },
        icon: { type: 'string', description: 'New emoji icon' },
        props: { type: 'object', description: 'Partial database item props to merge' },
        yamlMeta: { type: 'object', description: 'Partial YAML metadata key-values to merge' },
      },
      required: ['id'],
    },
  },
  {
    name: 'folio_append_to_page',
    description: 'Append Markdown text to the end of an existing Folio page without overwriting existing content.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Target Page ID' },
        markdown: { type: 'string', description: 'Markdown text to append' },
      },
      required: ['id', 'markdown'],
    },
  },
  {
    name: 'folio_delete_page',
    description: 'Safely move a Folio page to the .trash folder.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Page ID to move to trash' },
      },
      required: ['id'],
    },
  },
  {
    name: 'folio_list_folders',
    description: 'List all nested OS folders inside the Folio vault.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'folio_create_folder',
    description: 'Create a new folder or nested subfolder inside the Folio vault (e.g. "개발 업무/BOM").',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative folder path using / separators' },
      },
      required: ['path'],
    },
  },
  {
    name: 'folio_list_tags',
    description: 'List all #tags and YAML categories used across the vault with their note counts.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'folio_get_daily_note',
    description: 'Get (or automatically create) the Daily Note for today or a specified YYYY-MM-DD date.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Optional date in YYYY-MM-DD format (defaults to today)' },
      },
    },
  },
  {
    name: 'folio_quick_capture',
    description: 'Append a timestamped quick memo line directly into today\'s Daily Note.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Memo text to capture' },
      },
      required: ['text'],
    },
  },
  {
    name: 'folio_get_schedule',
    description: 'Get scheduled items and tasks (with dueDate, status, priority, tags) from Folio.',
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
    description: 'Add a new scheduled task or event with a due date into a Folio database.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Task or event title' },
        dueDate: { type: 'string', description: 'Due date in YYYY-MM-DD format' },
        priority: { type: 'string', enum: ['높음', '보통', '낮음'], description: 'Priority level' },
        status: { type: 'string', description: 'Status label (default: "할 일")' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags' },
        databaseId: { type: 'string', description: 'Optional target database ID' },
        content: { type: 'string', description: 'Optional Markdown notes for the task' },
      },
      required: ['title', 'dueDate'],
    },
  },
  {
    name: 'folio_update_schedule',
    description: 'Update an existing scheduled task (mark done, change status, priority, dueDate, or tags).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task Page ID' },
        status: { type: 'string', description: 'New status (e.g. "진행 중", "완료")' },
        priority: { type: 'string', enum: ['높음', '보통', '낮음'], description: 'New priority' },
        dueDate: { type: 'string', description: 'New due date YYYY-MM-DD' },
        done: { type: 'boolean', description: 'Mark completed (true) or incomplete (false)' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Updated tags array' },
      },
      required: ['id'],
    },
  },
  {
    name: 'folio_list_todos',
    description: 'Scan all active notes and extract Markdown checklist items (- [ ] and - [x]).',
    inputSchema: {
      type: 'object',
      properties: {
        includeDone: { type: 'boolean', description: 'Include checked [x] items (default: false)' },
      },
    },
  },
  {
    name: 'folio_get_backlinks',
    description: 'Find all pages that link to a given page title using [[Wiki Links]].',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Target page title to search backlinks for' },
      },
      required: ['title'],
    },
  },
  {
    name: 'folio_list_databases',
    description: 'List all Folio databases (Table/Kanban/Calendar/Gallery) with their statuses and item counts.',
    inputSchema: { type: 'object', properties: {} },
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
      if (args.tag) qs.set('tag', String(args.tag));
      if (args.category) qs.set('category', String(args.category));
      if (args.query) qs.set('q', String(args.query));
      const q = qs.toString() ? `?${qs.toString()}` : '';
      return bridgeFetch(`/api/pages${q}`);
    }
    case 'folio_search_notes': {
      const qs = new URLSearchParams({ q: String(args.query || '') });
      if (args.limit) qs.set('limit', String(args.limit));
      return bridgeFetch(`/api/search?${qs.toString()}`);
    }
    case 'folio_read_page':
      return bridgeFetch(`/api/pages/${encodeURIComponent(String(args.id || ''))}`);
    case 'folio_create_page':
      return bridgeFetch('/api/pages', {
        method: 'POST',
        body: JSON.stringify({
          title: args.title,
          content: args.content || '',
          folder: args.folder || '',
          icon: args.icon || '📄',
          category: args.category,
          tags: Array.isArray(args.tags) ? args.tags : undefined,
          yamlMeta: args.yamlMeta,
        }),
      });
    case 'folio_update_page':
      return bridgeFetch(`/api/pages/${encodeURIComponent(String(args.id || ''))}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: args.title,
          content: args.content,
          folder: args.folder,
          icon: args.icon,
          props: args.props,
          yamlMeta: args.yamlMeta,
        }),
      });
    case 'folio_append_to_page':
      return bridgeFetch(`/api/pages/${encodeURIComponent(String(args.id || ''))}/append`, {
        method: 'POST',
        body: JSON.stringify({ markdown: args.markdown || '' }),
      });
    case 'folio_delete_page':
      return bridgeFetch(`/api/pages/${encodeURIComponent(String(args.id || ''))}`, {
        method: 'DELETE',
      });
    case 'folio_list_folders':
      return bridgeFetch('/api/folders');
    case 'folio_create_folder':
      return bridgeFetch('/api/folders', {
        method: 'POST',
        body: JSON.stringify({ path: args.path }),
      });
    case 'folio_list_tags':
      return bridgeFetch('/api/tags');
    case 'folio_get_daily_note': {
      const q = args.date ? `?date=${encodeURIComponent(String(args.date))}` : '';
      return bridgeFetch(`/api/daily${q}`);
    }
    case 'folio_quick_capture':
      return bridgeFetch('/api/daily/capture', {
        method: 'POST',
        body: JSON.stringify({ text: args.text }),
      });
    case 'folio_get_schedule': {
      const qs = new URLSearchParams();
      if (args.from) qs.set('from', String(args.from));
      if (args.to) qs.set('to', String(args.to));
      if (args.includeDone) qs.set('includeDone', 'true');
      const q = qs.toString() ? `?${qs.toString()}` : '';
      return bridgeFetch(`/api/schedule${q}`);
    }
    case 'folio_add_schedule':
      return bridgeFetch('/api/schedule', {
        method: 'POST',
        body: JSON.stringify({
          title: args.title,
          dueDate: args.dueDate,
          priority: args.priority || '보통',
          status: args.status || '할 일',
          tags: Array.isArray(args.tags) ? args.tags : [],
          databaseId: args.databaseId,
          content: args.content || '',
        }),
      });
    case 'folio_update_schedule':
      return bridgeFetch(`/api/pages/${encodeURIComponent(String(args.id || ''))}`, {
        method: 'PATCH',
        body: JSON.stringify({
          props: {
            ...(args.status !== undefined ? { status: args.status } : {}),
            ...(args.priority !== undefined ? { priority: args.priority } : {}),
            ...(args.dueDate !== undefined ? { dueDate: args.dueDate } : {}),
            ...(args.done !== undefined ? { done: Boolean(args.done) } : {}),
            ...(args.tags !== undefined ? { tags: args.tags } : {}),
          },
        }),
      });
    case 'folio_list_todos': {
      const q = args.includeDone ? '?includeDone=true' : '';
      return bridgeFetch(`/api/todos${q}`);
    }
    case 'folio_get_backlinks':
      return bridgeFetch(`/api/backlinks?title=${encodeURIComponent(String(args.title || ''))}`);
    case 'folio_list_databases':
      return bridgeFetch('/api/databases');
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
          serverInfo: { name: 'folio-local-mcp', version: '1.3.0' },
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
