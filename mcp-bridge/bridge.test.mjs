import { spawn } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.join(__dirname, 'server.mjs');
const PORT = 18935;
const TOKEN = 'qa-secret-123';

const child = spawn(process.execPath, [SERVER_PATH], {
  env: { ...process.env, ANTIGRAVITY_CHROME_PORT: String(PORT), ANTIGRAVITY_CHROME_TOKEN: TOKEN },
  stdio: ['pipe', 'pipe', 'pipe']
});

function encodeClientText(text) {
  const payload = Buffer.from(text, 'utf8');
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, 0x80 | len]);
  } else {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) masked[i] = payload[i] ^ mask[i & 3];
  return Buffer.concat([header, mask, masked]);
}

function tryUpgrade(urlPath, origin) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port: PORT,
      path: urlPath,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
        ...(origin ? { Origin: origin } : {})
      }
    });
    req.on('response', (res) => resolve({ status: res.statusCode, socket: null }));
    req.on('upgrade', (_res, socket) => resolve({ status: 101, socket }));
    req.on('error', reject);
    req.end();
  });
}

const rpcWaiters = new Map();
let stdoutBuf = '';
child.stdout.on('data', (d) => {
  stdoutBuf += d.toString();
  const lines = stdoutBuf.split('\n');
  stdoutBuf = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (rpcWaiters.has(msg.id)) {
      rpcWaiters.get(msg.id)(msg);
      rpcWaiters.delete(msg.id);
    }
  }
});

function rpc(id, method, params) {
  return new Promise((resolve) => {
    rpcWaiters.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

try {
  await new Promise((r) => setTimeout(r, 400));

  // 1. Security: non-extension Origin blocked with 403
  const badOrigin = await tryUpgrade(`/?token=${TOKEN}`, 'https://evil.example.com');
  assert.equal(badOrigin.status, 403);
  console.log('PASS 1/8: Non-extension web origin rejected (403)');

  // 2. Security: wrong pairing token blocked with 401
  const badToken = await tryUpgrade('/?token=wrong', 'chrome-extension://abcdefghijklmnop');
  assert.equal(badToken.status, 401);
  console.log('PASS 2/8: Wrong pairing token rejected (401)');

  // 3. Valid chrome-extension + token connects with 101
  const ok = await tryUpgrade(`/?token=${TOKEN}`, 'chrome-extension://abcdefghijklmnop');
  assert.equal(ok.status, 101);
  console.log('PASS 3/8: Valid extension WebSocket handshake succeeded (101)');

  // Mock Chrome extension responding to bridge commands
  ok.socket.on('data', (buf) => {
    let i = 0;
    while (i + 2 <= buf.length) {
      let len = buf[i + 1] & 0x7f;
      let off = i + 2;
      if (len === 126) {
        len = buf.readUInt16BE(i + 2);
        off = i + 4;
      }
      const text = buf.subarray(off, off + len).toString('utf8');
      i = off + len;
      const msg = JSON.parse(text);
      if (msg.type === 'command') {
        let data = { ok: true, action: msg.action };
        if (msg.action === 'get_page_state') {
          data = {
            url: 'http://localhost:5173/login',
            title: 'POS',
            scrollY: 0,
            elements: 'e1 [input:email] "Email"\ne2 [button] "Sign in"',
            text: 'Sign in'
          };
        } else if (msg.action === 'take_screenshot') {
          data = { ok: true, url: 'http://localhost:5173/login', base64: 'iVBORw0KGgo=' };
        } else if (msg.action === 'close_ai_tabs') {
          data = { ok: true, closed: 2 };
        }
        ok.socket.write(encodeClientText(JSON.stringify({ type: 'response', id: msg.id, ok: true, data })));
      }
    }
  });

  // 4. MCP initialize + tools/list
  const initRes = await rpc(1, 'initialize', { protocolVersion: '2024-11-05' });
  const listRes = await rpc(2, 'tools/list', {});
  assert.equal(initRes.result.serverInfo.name, 'antigravity-chrome');
  assert.equal(listRes.result.tools.length, 11);
  console.log('PASS 4/8: MCP initialize & tools/list returned 11 tools');

  // 5. Compact page state round-trip
  const stateRes = await rpc(3, 'tools/call', { name: 'browser_get_page_state', arguments: {} });
  const stateText = stateRes.result.content[0].text;
  assert.ok(stateText.includes('[Elements]') && stateText.includes('e2 [button] "Sign in"'));
  console.log('PASS 5/8: browser_get_page_state compact text format verified');

  // 6. Click round-trip
  const clickRes = await rpc(4, 'tools/call', { name: 'browser_click', arguments: { id: 'e2' } });
  assert.ok(clickRes.result.content[0].text.includes('click_element'));
  console.log('PASS 6/8: browser_click command round-trip verified');

  // 7. Screenshot PNG image block round-trip
  const shotRes = await rpc(5, 'tools/call', { name: 'browser_screenshot', arguments: {} });
  assert.equal(shotRes.result.content[0].type, 'image');
  assert.equal(shotRes.result.content[0].mimeType, 'image/png');
  console.log('PASS 7/8: browser_screenshot PNG image block verified');

  // 8. Close AI tabs round-trip
  const closeRes = await rpc(6, 'tools/call', { name: 'browser_close_ai_tabs', arguments: {} });
  assert.ok(closeRes.result.content[0].text.includes('"closed":2'));
  console.log('PASS 8/8: browser_close_ai_tabs round-trip verified');

  ok.socket.destroy();
  child.kill();
  console.log('ALL 8/8 TESTS PASSED');
  process.exit(0);
} catch (err) {
  console.error('TEST FAILED:', err);
  child.kill();
  process.exit(1);
}
