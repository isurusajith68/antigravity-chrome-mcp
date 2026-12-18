#!/usr/bin/env node
/**
 * Antigravity Chrome — Zero-dependency MCP (stdio) <-> Chrome Extension (WebSocket) Bridge
 *
 * Antigravity speaks MCP JSON-RPC 2.0 over stdin/stdout.
 * The Chrome extension connects over local WebSocket at ws://127.0.0.1:18923.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import readline from 'node:readline';

const WS_PORT = Number(process.env.ANTIGRAVITY_CHROME_PORT || 18923);
const WS_TOKEN = (process.env.ANTIGRAVITY_CHROME_TOKEN || '').trim();
const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// --- Minimal RFC 6455 WebSocket Frame Codec ---
function encodeWsText(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function encodeWsPong(payload = Buffer.alloc(0)) {
  return Buffer.concat([Buffer.from([0x8a, payload.length]), payload]);
}

class WsClient {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.buf = Buffer.alloc(0);
    this.closed = false;

    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._close());
    socket.on('error', () => this._close());
  }

  sendJson(obj) {
    if (this.closed) return false;
    try {
      this.socket.write(encodeWsText(JSON.stringify(obj)));
      return true;
    } catch {
      this._close();
      return false;
    }
  }

  _close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.destroy();
    } catch {}
    this.onClose(this);
  }

  _onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buf.length < offset + maskLen + len) return;

      let payload = this.buf.subarray(offset + maskLen, offset + maskLen + len);
      if (masked) {
        const mask = this.buf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(len);
        for (let i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      }
      this.buf = this.buf.subarray(offset + maskLen + len);

      if (opcode === 0x8) {
        this._close();
        return;
      }
      if (opcode === 0x9) {
        try {
          this.socket.write(encodeWsPong(payload));
        } catch {}
        continue;
      }
      if (opcode === 0x1) {
        try {
          this.onMessage(JSON.parse(payload.toString('utf8')));
        } catch {}
      }
    }
  }
}

// --- Bridge State ---
let extClient = null;
const pending = new Map(); // reqId -> { resolve, reject, timer }
let seq = 1;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, extensionConnected: Boolean(extClient) }));
});

server.on('upgrade', (req, socket) => {
  const origin = req.headers.origin || '';
  if (origin && !origin.startsWith('chrome-extension://')) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  if (WS_TOKEN) {
    const parsed = new URL(req.url || '/', `http://127.0.0.1:${WS_PORT}`);
    if (parsed.searchParams.get('token') !== WS_TOKEN) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_MAGIC).digest('base64');
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      ''
    ].join('\r\n')
  );

  if (extClient) extClient._close();
  extClient = new WsClient(
    socket,
    (msg) => {
      if (msg.type === 'response' && msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.ok) p.resolve(msg.data);
        else p.reject(new Error(msg.error || 'Extension action failed'));
      }
    },
    (closedClient) => {
      if (extClient === closedClient) extClient = null;
    }
  );
  extClient.sendJson({ type: 'welcome', server: 'antigravity-chrome-mcp', version: '1.0.0' });
});

server.on('error', (err) => {
  process.stderr.write(`[antigravity-chrome-mcp] WebSocket server error: ${err.message}\n`);
});

server.listen(WS_PORT, '127.0.0.1', () => {
  process.stderr.write(`[antigravity-chrome-mcp] Listening for extension on ws://127.0.0.1:${WS_PORT}\n`);
});

function callExtension(action, args = {}, timeoutMs = 30000) {
  if (!extClient) {
    return Promise.reject(
      new Error(
        `Chrome extension is not connected to ws://127.0.0.1:${WS_PORT}. Make sure "Antigravity Chrome" is loaded in chrome://extensions and Chrome is open.`
      )
    );
  }
  return new Promise((resolve, reject) => {
    const id = `req_${Date.now()}_${seq++}`;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timed out waiting for Chrome extension response for "${action}".`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    extClient.sendJson({ type: 'command', id, action, args });
  });
}

// --- MCP Tool Catalog ---
const MCP_TOOLS = [
  {
    name: 'browser_list_tabs',
    description: 'List open tabs in Chrome (id, title, url, active).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'browser_get_page_state',
    description:
      'Inspect the active Chrome tab (or a specific tabId): returns URL, title, visible text, and interactive element IDs (e1, e2, ...).',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'number', description: 'Optional Chrome tab ID' }
      }
    }
  },
  {
    name: 'browser_navigate',
    description: 'Navigate the active Chrome tab (or tabId) to a URL and wait for it to load.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Destination http(s) URL' },
        tabId: { type: 'number', description: 'Optional Chrome tab ID' }
      },
      required: ['url']
    }
  },
  {
    name: 'browser_click',
    description: 'Glide the visible animated cursor to an element ID (e.g. e1) and click it.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Element ID from browser_get_page_state' },
        tabId: { type: 'number', description: 'Optional Chrome tab ID' }
      },
      required: ['id']
    }
  },
  {
    name: 'browser_type',
    description: 'Glide the visible animated cursor to an input/textarea and type text (React/Vue compatible).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Element ID from browser_get_page_state' },
        text: { type: 'string', description: 'Text to type' },
        pressEnter: { type: 'boolean', description: 'Submit/press Enter after typing' },
        tabId: { type: 'number', description: 'Optional Chrome tab ID' }
      },
      required: ['id', 'text']
    }
  },
  {
    name: 'browser_select',
    description: 'Glide the visible animated cursor to a <select> dropdown and choose an option by label or value.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Element ID of the <select>' },
        value: { type: 'string', description: 'Option text or value' },
        tabId: { type: 'number', description: 'Optional Chrome tab ID' }
      },
      required: ['id', 'value']
    }
  },
  {
    name: 'browser_scroll',
    description: 'Smoothly scroll the active tab up, down, to top, or to bottom.',
    inputSchema: {
      type: 'object',
      properties: {
        direction: { type: 'string', enum: ['down', 'up', 'top', 'bottom'] },
        amount: { type: 'number', description: 'Pixels to scroll (default 550)' },
        tabId: { type: 'number', description: 'Optional Chrome tab ID' }
      },
      required: ['direction']
    }
  },
  {
    name: 'browser_screenshot',
    description: 'Capture a PNG screenshot of the currently visible Chrome tab.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'browser_new_tab',
    description: 'Open a new tab inside the dedicated purple "Antigravity" tab group (auto-caps AI tabs without touching user tabs).',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Destination http(s) URL' },
        background: { type: 'boolean', description: 'Open without stealing focus (default false)' }
      },
      required: ['url']
    }
  },
  {
    name: 'browser_close_ai_tabs',
    description: 'Close all tabs in the purple "Antigravity" tab group without touching the user\'s own tabs.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'browser_wait',
    description: 'Wait for a short number of seconds (0.5 to 10).',
    inputSchema: {
      type: 'object',
      properties: {
        seconds: { type: 'number', description: 'Seconds to wait' }
      },
      required: ['seconds']
    }
  }
];

const ACTION_MAP = {
  browser_list_tabs: 'list_tabs',
  browser_get_page_state: 'get_page_state',
  browser_navigate: 'navigate',
  browser_new_tab: 'new_tab',
  browser_close_ai_tabs: 'close_ai_tabs',
  browser_click: 'click_element',
  browser_type: 'type_text',
  browser_select: 'select_option',
  browser_scroll: 'scroll_page',
  browser_screenshot: 'take_screenshot',
  browser_wait: 'wait'
};

// --- MCP JSON-RPC 2.0 over stdio ---
function sendRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

async function handleRpc(req) {
  const { id, method, params } = req;

  if (method === 'initialize') {
    sendRpc({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'antigravity-chrome', version: '1.0.0' }
      }
    });
    return;
  }

  if (method === 'notifications/initialized') return;

  if (method === 'ping') {
    sendRpc({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'tools/list') {
    sendRpc({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const action = ACTION_MAP[toolName];
    if (!action) {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: `Unknown tool: ${toolName}` }] }
      });
      return;
    }

    try {
      const data = await callExtension(action, args);
      if (action === 'take_screenshot' && data?.base64) {
        sendRpc({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              { type: 'image', data: data.base64, mimeType: 'image/png' },
              { type: 'text', text: `Captured screenshot of ${data.url || 'active tab'}` }
            ]
          }
        });
      } else if (action === 'get_page_state' && data?.elements !== undefined) {
        const compact = `URL: ${data.url}\nTitle: ${data.title}\nScrollY: ${data.scrollY}\n\n[Elements]\n${data.elements}\n\n[Visible Text]\n${data.text}`;
        sendRpc({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: compact }] }
        });
      } else {
        sendRpc({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data) }]
          }
        });
      }
    } catch (err) {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err?.message || String(err) }]
        }
      });
    }
    return;
  }

  if (id !== undefined) {
    sendRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    handleRpc(JSON.parse(trimmed));
  } catch (err) {
    process.stderr.write(`[antigravity-chrome-mcp] Parse error: ${err.message}\n`);
  }
});
