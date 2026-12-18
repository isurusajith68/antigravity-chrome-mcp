const MAX_STEPS = 15;
const MAX_AI_TABS = 3;
const AI_GROUP_TITLE = 'Antigravity';
const BRIDGE_URL = 'ws://127.0.0.1:18923';
const PAYMENT_URL_RE =
  /(checkout\.stripe\.com|paypal\.com|payhere\.lk|pay\.google\.com|razorpay\.com|payfast|\/checkout\b|\/payment\b|\/billing\b|netbanking|onlinebanking)/i;

const activeRuns = new Map(); // runId -> { aborted: boolean }

// --- Antigravity MCP Bridge State ---
let bridgeSocket = null;
let bridgeConnected = false;
let humanTakeover = false;
let reconnectTimer = null;
const bridgeLog = []; // recent Antigravity MCP actions

async function getSafetySettings() {
  const { agSettings } = await chrome.storage.local.get(['agSettings']);
  const s = agSettings || {};
  const blockedDomains = String(s.blockedDomains || '')
    .split(/[\s,]+/)
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return {
    paymentGuard: s.paymentGuard !== false,
    blockedDomains,
    bridgeToken: String(s.bridgeToken || '').trim()
  };
}

async function checkUrlGuard(url) {
  if (!url) return;
  const { paymentGuard, blockedDomains } = await getSafetySettings();
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {}
  if (host && blockedDomains.some((d) => host === d || host.endsWith('.' + d))) {
    throw new Error(`Blocked by your Domain Denylist (${host}).`);
  }
  if (paymentGuard && PAYMENT_URL_RE.test(url)) {
    humanTakeover = true;
    broadcastBridgeState();
    throw new Error(
      `Payment Guard paused Antigravity on "${url}". Please complete payment yourself, then click Resume in the Side Panel.`
    );
  }
}

async function findAiGroupId(windowId) {
  if (!chrome.tabGroups) return null;
  const groups = await chrome.tabGroups.query({ title: AI_GROUP_TITLE, windowId });
  return groups[0]?.id ?? null;
}

async function addTabToAiGroup(tabId, windowId) {
  if (!chrome.tabGroups || !chrome.tabs.group) return;
  try {
    let groupId = await findAiGroupId(windowId);
    if (groupId !== null) {
      await chrome.tabs.group({ groupId, tabIds: [tabId] });
    } else {
      groupId = await chrome.tabs.group({ tabIds: [tabId] });
      await chrome.tabGroups.update(groupId, { title: AI_GROUP_TITLE, color: 'purple' });
    }
    // Enforce max AI tab cap without touching user's own tabs
    const groupTabs = await chrome.tabs.query({ groupId });
    if (groupTabs.length > MAX_AI_TABS) {
      const toClose = groupTabs
        .filter((t) => t.id !== tabId)
        .sort((a, b) => (a.id || 0) - (b.id || 0))
        .slice(0, groupTabs.length - MAX_AI_TABS)
        .map((t) => t.id)
        .filter(Boolean);
      if (toClose.length) await chrome.tabs.remove(toClose);
    }
  } catch {}
}

async function closeAllAiTabs() {
  if (!chrome.tabGroups) return { ok: true, closed: 0 };
  const groups = await chrome.tabGroups.query({ title: AI_GROUP_TITLE });
  let closed = 0;
  for (const g of groups) {
    const tabs = await chrome.tabs.query({ groupId: g.id });
    const ids = tabs.map((t) => t.id).filter(Boolean);
    if (ids.length) {
      await chrome.tabs.remove(ids);
      closed += ids.length;
    }
  }
  return { ok: true, closed };
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => {});
  chrome.alarms?.create?.('ag-bridge-keepalive', { periodInMinutes: 0.4 });
  connectBridge();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms?.create?.('ag-bridge-keepalive', { periodInMinutes: 0.4 });
  connectBridge();
});

chrome.alarms?.onAlarm?.addListener((alarm) => {
  if (alarm.name === 'ag-bridge-keepalive') {
    if (!bridgeConnected) connectBridge();
  }
});

// --- Tool Definitions (shared schema for Gemini & Claude standalone mode) ---
const TOOLS = [
  {
    name: 'get_page_state',
    description:
      'Inspect the active tab: returns current URL, page title, visible text, and numbered interactive elements (e1, e2, ...) with labels, values, and options. Always call this first or after navigation/clicks.',
    parameters: { type: 'object', properties: {}, required: [] }
  },
  {
    name: 'navigate',
    description: 'Navigate the active browser tab to a full http(s) URL and wait for the page to finish loading.',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', description: 'Destination URL' } },
      required: ['url']
    }
  },
  {
    name: 'click_element',
    description: 'Move the visible animated cursor to an interactive element by its ID from get_page_state and click it.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Element ID like e1, e2' } },
      required: ['id']
    }
  },
  {
    name: 'type_text',
    description: 'Move the visible animated cursor to an input or textarea by its ID and enter text.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Element ID' },
        text: { type: 'string', description: 'Text to type' },
        pressEnter: { type: 'boolean', description: 'Press Enter / submit after typing' }
      },
      required: ['id', 'text']
    }
  },
  {
    name: 'select_option',
    description: 'Select an option in a <select> dropdown by its visible text or value.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Element ID of the <select>' },
        value: { type: 'string', description: 'Option text or value' }
      },
      required: ['id', 'value']
    }
  },
  {
    name: 'scroll_page',
    description: 'Scroll the active page up, down, to top, or to bottom.',
    parameters: {
      type: 'object',
      properties: {
        direction: { type: 'string', enum: ['down', 'up', 'top', 'bottom'] },
        amount: { type: 'number', description: 'Pixels to scroll (default 550)' }
      },
      required: ['direction']
    }
  },
  {
    name: 'wait',
    description: 'Wait for a short duration (0.5 to 5 seconds).',
    parameters: {
      type: 'object',
      properties: { seconds: { type: 'number', description: 'Seconds to wait' } },
      required: ['seconds']
    }
  }
];

const SYSTEM_PROMPT = `You are Antigravity Chrome, an AI browser agent inside Chrome's side panel with a live animated cursor.
You can inspect and control the user's active browser tab using your tools.

Rules:
1. Always call get_page_state first to see the current URL, visible text, and element IDs (e1, e2, ...).
2. Element IDs expire whenever the DOM changes or the page navigates — call get_page_state again after clicking buttons that open modals/pages or after navigate.
3. Never guess passwords, personal info, or payment details. Never solve CAPTCHAs — ask the user to complete them.
4. Keep your final response concise, clear, and helpful, summarizing what you did or found.`;

// --- Browser Helpers ---
async function getTargetTab(tabId) {
  if (typeof tabId === 'number') {
    return await chrome.tabs.get(tabId);
  }
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const tab = tabs[0];
  if (!tab?.id) throw new Error('No active browser tab found.');
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { target: 'content', action: 'ping' });
    if (res?.ok) return;
  } catch {
    // Inject content.js if not yet loaded
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
}

function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      clearTimeout(timer);
      setTimeout(resolve, 400);
    };
    const onUpdated = (id, info) => {
      if (id === tabId && info.status === 'complete') done();
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    const timer = setTimeout(done, timeoutMs);
  });
}

async function executeTool(name, args = {}) {
  if (name === 'list_tabs') {
    const tabs = await chrome.tabs.query({});
    return tabs.map((t) => ({ id: t.id, title: t.title, url: t.url, active: t.active, windowId: t.windowId }));
  }

  if (name === 'close_ai_tabs') {
    return await closeAllAiTabs();
  }

  if (name === 'new_tab') {
    const url = String(args.url || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      throw new Error('Only http:// and https:// URLs are supported.');
    }
    await checkUrlGuard(url);
    const created = await chrome.tabs.create({ url, active: !args.background });
    await addTabToAiGroup(created.id, created.windowId);
    await waitForTabComplete(created.id);
    return { ok: true, tabId: created.id, url };
  }

  if (name === 'wait') {
    const ms = Math.max(500, Math.min(10000, Math.round((Number(args.seconds) || 1) * 1000)));
    await new Promise((r) => setTimeout(r, ms));
    return { ok: true, waitedMs: ms };
  }

  const tab = await getTargetTab(args.tabId);

  if (name === 'take_screenshot') {
    await checkUrlGuard(tab.url);
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    return { ok: true, url: tab.url, title: tab.title, base64 };
  }

  if (name === 'navigate') {
    const url = String(args.url || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      throw new Error('Only http:// and https:// URLs are supported.');
    }
    await checkUrlGuard(url);
    await chrome.tabs.update(tab.id, { url, active: true });
    await addTabToAiGroup(tab.id, tab.windowId);
    await waitForTabComplete(tab.id);
    return { ok: true, navigatedTo: url, tabId: tab.id };
  }

  if (tab.url && /^(chrome|edge|about|chrome-extension):/i.test(tab.url)) {
    throw new Error(`Cannot inspect restricted browser page (${tab.url}). Navigate to a normal webpage first.`);
  }

  await checkUrlGuard(tab.url);
  await ensureContentScript(tab.id);
  const res = await chrome.tabs.sendMessage(tab.id, { target: 'content', action: name, args });
  if (!res?.ok) throw new Error(res?.error || `Action ${name} failed`);
  return res.data;
}

function emit(payload) {
  chrome.runtime.sendMessage({ target: 'sidepanel', ...payload }).catch(() => {});
}

function pushBridgeLog(entry) {
  bridgeLog.push({ ...entry, time: new Date().toLocaleTimeString() });
  if (bridgeLog.length > 30) bridgeLog.shift();
  emit({ type: 'bridge_log', entry: bridgeLog[bridgeLog.length - 1] });
}

function broadcastBridgeState() {
  emit({ type: 'bridge_state', connected: bridgeConnected, humanTakeover, log: bridgeLog });
}

// --- WebSocket Client to Local Antigravity MCP Bridge ---
function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connectBridge, 3000);
}

async function connectBridge() {
  if (bridgeSocket && (bridgeSocket.readyState === WebSocket.OPEN || bridgeSocket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  try {
    const { bridgeToken } = await getSafetySettings();
    const url = bridgeToken ? `${BRIDGE_URL}?token=${encodeURIComponent(bridgeToken)}` : BRIDGE_URL;
    const ws = new WebSocket(url);
    bridgeSocket = ws;

    ws.onopen = () => {
      bridgeConnected = true;
      broadcastBridgeState();
    };

    ws.onclose = () => {
      if (bridgeSocket === ws) bridgeSocket = null;
      bridgeConnected = false;
      broadcastBridgeState();
      scheduleReconnect();
    };

    ws.onerror = () => {
      try {
        ws.close();
      } catch {}
    };

    ws.onmessage = async (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type !== 'command' || !msg.id) return;

      if (humanTakeover) {
        pushBridgeLog({ action: msg.action, ok: false, note: 'Blocked (Human Takeover active)' });
        ws.send(
          JSON.stringify({
            type: 'response',
            id: msg.id,
            ok: false,
            error: 'Human Takeover is active in the Chrome extension. Ask the user to click Resume.'
          })
        );
        return;
      }

      try {
        const data = await executeTool(msg.action, msg.args || {});
        pushBridgeLog({ action: msg.action, args: msg.args, ok: true });
        ws.send(JSON.stringify({ type: 'response', id: msg.id, ok: true, data }));
      } catch (err) {
        const error = err?.message || String(err);
        pushBridgeLog({ action: msg.action, args: msg.args, ok: false, note: error });
        ws.send(JSON.stringify({ type: 'response', id: msg.id, ok: false, error }));
      }
    };
  } catch {
    bridgeConnected = false;
    scheduleReconnect();
  }
}

// Start bridge connection immediately when service worker wakes up
connectBridge();

// --- Standalone Provider: Google Gemini API ---
async function callGemini({ apiKey, model, contents }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      tools: [{ functionDeclarations: TOOLS }],
      generationConfig: { temperature: 0.2 }
    })
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data?.error?.message || `Gemini API error (${resp.status})`);
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.filter((p) => typeof p.text === 'string').map((p) => p.text).join('\n').trim();
  const toolCalls = parts
    .filter((p) => p.functionCall)
    .map((p, idx) => ({ id: `call_${Date.now()}_${idx}`, name: p.functionCall.name, args: p.functionCall.args || {} }));
  return { rawParts: parts, text, toolCalls };
}

// --- Standalone Provider: Anthropic Claude API ---
async function callClaude({ apiKey, model, messages }) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      tools: TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      messages
    })
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data?.error?.message || `Claude API error (${resp.status})`);
  const blocks = data?.content || [];
  const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  const toolCalls = blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input || {} }));
  return { rawBlocks: blocks, text, toolCalls };
}

// --- Standalone Agent Loop ---
async function runAgent({ runId, history, settings }) {
  const state = { aborted: false };
  activeRuns.set(runId, state);

  try {
    const provider = settings.provider || 'gemini';
    const apiKey = (settings.apiKey || '').trim();
    const model = settings.model || (provider === 'claude' ? 'claude-sonnet-4-20250514' : 'gemini-2.5-flash');
    if (!apiKey) {
      throw new Error('To chat directly inside this side panel without Antigravity, add a Gemini or Claude API key in Settings (⚙). Or connect Antigravity via MCP Bridge (top bar) — no API key needed!');
    }

    if (provider === 'gemini') {
      const contents = history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }]
      }));

      for (let step = 1; step <= MAX_STEPS; step++) {
        if (state.aborted) return emit({ type: 'run_aborted', runId });
        emit({ type: 'step_status', runId, text: `Thinking (step ${step})…` });
        const { rawParts, text, toolCalls } = await callGemini({ apiKey, model, contents });
        contents.push({ role: 'model', parts: rawParts.length ? rawParts : [{ text: text || '(done)' }] });
        if (!toolCalls.length) return emit({ type: 'run_done', runId, text: text || 'Done.' });

        const responseParts = [];
        for (const call of toolCalls) {
          if (state.aborted) return emit({ type: 'run_aborted', runId });
          emit({ type: 'tool_start', runId, name: call.name, args: call.args });
          let result;
          try {
            result = await executeTool(call.name, call.args);
            emit({ type: 'tool_end', runId, name: call.name, ok: true });
          } catch (err) {
            result = { ok: false, error: err?.message || String(err) };
            emit({ type: 'tool_end', runId, name: call.name, ok: false, error: result.error });
          }
          responseParts.push({ functionResponse: { name: call.name, response: result } });
        }
        contents.push({ role: 'user', parts: responseParts });
      }
      emit({ type: 'run_done', runId, text: 'Reached max step limit (15).' });
    } else {
      const messages = history.map((m) => ({ role: m.role, content: m.text }));
      for (let step = 1; step <= MAX_STEPS; step++) {
        if (state.aborted) return emit({ type: 'run_aborted', runId });
        emit({ type: 'step_status', runId, text: `Thinking (step ${step})…` });
        const { rawBlocks, text, toolCalls } = await callClaude({ apiKey, model, messages });
        messages.push({ role: 'assistant', content: rawBlocks });
        if (!toolCalls.length) return emit({ type: 'run_done', runId, text: text || 'Done.' });

        const toolResults = [];
        for (const call of toolCalls) {
          if (state.aborted) return emit({ type: 'run_aborted', runId });
          emit({ type: 'tool_start', runId, name: call.name, args: call.args });
          let result;
          try {
            result = await executeTool(call.name, call.args);
            emit({ type: 'tool_end', runId, name: call.name, ok: true });
          } catch (err) {
            result = { ok: false, error: err?.message || String(err) };
            emit({ type: 'tool_end', runId, name: call.name, ok: false, error: result.error });
          }
          toolResults.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(result) });
        }
        messages.push({ role: 'user', content: toolResults });
      }
      emit({ type: 'run_done', runId, text: 'Reached max step limit (15).' });
    }
  } catch (err) {
    emit({ type: 'run_error', runId, error: err?.message || String(err) });
  } finally {
    activeRuns.delete(runId);
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'background') return;

  if (msg.action === 'get_bridge_state') {
    connectBridge();
    sendResponse({ ok: true, connected: bridgeConnected, humanTakeover, log: bridgeLog });
    return false;
  }

  if (msg.action === 'toggle_takeover') {
    humanTakeover = !humanTakeover;
    broadcastBridgeState();
    sendResponse({ ok: true, humanTakeover });
    return false;
  }

  if (msg.action === 'emergency_stop') {
    humanTakeover = true;
    for (const s of activeRuns.values()) s.aborted = true;
    pushBridgeLog({ action: 'emergency_stop', ok: false, note: 'Paused via Esc / banner' });
    broadcastBridgeState();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.action === 'close_ai_tabs') {
    closeAllAiTabs()
      .then((r) => sendResponse(r))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (msg.action === 'reconnect_bridge') {
    try {
      bridgeSocket?.close?.();
    } catch {}
    bridgeSocket = null;
    bridgeConnected = false;
    connectBridge();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.action === 'run_agent') {
    runAgent(msg);
    sendResponse({ ok: true });
    return false;
  }

  if (msg.action === 'abort_run') {
    const state = activeRuns.get(msg.runId);
    if (state) state.aborted = true;
    sendResponse({ ok: true });
    return false;
  }

  if (msg.action === 'get_active_tab') {
    getTargetTab()
      .then((tab) => sendResponse({ ok: true, tab: { title: tab.title, url: tab.url } }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }
});
