const DEFAULT_MODELS = {
  gemini: 'gemini-2.5-flash',
  claude: 'claude-sonnet-4-20250514'
};

const messagesEl = document.getElementById('messages');
const welcomeBox = document.getElementById('welcomeBox');
const promptInput = document.getElementById('promptInput');
const sendBtn = document.getElementById('sendBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsPanel = document.getElementById('settingsPanel');
const providerSelect = document.getElementById('providerSelect');
const modelInput = document.getElementById('modelInput');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const settingsSaved = document.getElementById('settingsSaved');
const statusText = document.getElementById('statusText');
const tabPill = document.getElementById('tabPill');
const bridgeDot = document.getElementById('bridgeDot');
const bridgeLabel = document.getElementById('bridgeLabel');
const takeoverBtn = document.getElementById('takeoverBtn');
const closeAiTabsBtn = document.getElementById('closeAiTabsBtn');
const bridgeTokenInput = document.getElementById('bridgeTokenInput');
const blockedDomainsInput = document.getElementById('blockedDomainsInput');
const paymentGuardInput = document.getElementById('paymentGuardInput');

let history = [];
let currentRunId = null;
let currentAssistantBubble = null;
let currentStepsBox = null;
let settings = {
  provider: 'gemini',
  model: DEFAULT_MODELS.gemini,
  apiKey: '',
  bridgeToken: '',
  blockedDomains: '',
  paymentGuard: true
};

async function loadSettings() {
  const stored = await chrome.storage.local.get(['agSettings']);
  if (stored.agSettings) {
    settings = { ...settings, ...stored.agSettings };
  }
  providerSelect.value = settings.provider;
  modelInput.value = settings.model || DEFAULT_MODELS[settings.provider];
  apiKeyInput.value = settings.apiKey || '';
  bridgeTokenInput.value = settings.bridgeToken || '';
  blockedDomainsInput.value = settings.blockedDomains || '';
  paymentGuardInput.checked = settings.paymentGuard !== false;
}

function renderBridgeState(connected, humanTakeover) {
  bridgeDot.classList.toggle('connected', connected && !humanTakeover);
  bridgeDot.classList.toggle('paused', humanTakeover);
  if (humanTakeover) {
    bridgeLabel.textContent = 'Human Takeover (Paused)';
    takeoverBtn.textContent = 'Resume';
    takeoverBtn.classList.add('paused');
  } else if (connected) {
    bridgeLabel.textContent = 'Connected to Antigravity MCP';
    takeoverBtn.textContent = 'Pause';
    takeoverBtn.classList.remove('paused');
  } else {
    bridgeLabel.textContent = 'Waiting for Antigravity MCP…';
    takeoverBtn.textContent = 'Pause';
    takeoverBtn.classList.remove('paused');
  }
}

function appendBridgeLog(entry) {
  welcomeBox?.classList.add('hidden');
  const div = document.createElement('div');
  div.className = `msg bridge-event ${entry.ok ? 'ok' : 'fail'}`;
  const label = formatToolLabel(entry.action, entry.args);
  div.textContent = `${entry.time} · Antigravity: ${label}${entry.note ? ` — ${entry.note}` : ''}`;
  messagesEl.appendChild(div);
  scrollBottom();
}

async function loadBridgeState() {
  try {
    const res = await chrome.runtime.sendMessage({ target: 'background', action: 'get_bridge_state' });
    if (res?.ok) renderBridgeState(res.connected, res.humanTakeover);
  } catch {}
}

takeoverBtn.addEventListener('click', async () => {
  try {
    const res = await chrome.runtime.sendMessage({ target: 'background', action: 'toggle_takeover' });
    if (res?.ok) loadBridgeState();
  } catch {}
});

closeAiTabsBtn.addEventListener('click', async () => {
  try {
    const res = await chrome.runtime.sendMessage({ target: 'background', action: 'close_ai_tabs' });
    if (res?.ok) statusText.textContent = `Closed ${res.closed} AI tab(s)`;
  } catch {}
});

async function refreshActiveTab() {
  try {
    const res = await chrome.runtime.sendMessage({ target: 'background', action: 'get_active_tab' });
    if (res?.ok && res.tab) {
      tabPill.textContent = res.tab.title || res.tab.url || 'Active tab';
      tabPill.title = res.tab.url || '';
    }
  } catch {
    tabPill.textContent = 'Ready';
  }
}

function setRunning(running, label) {
  sendBtn.disabled = running;
  stopBtn.classList.toggle('hidden', !running);
  statusText.textContent = label || (running ? 'Running…' : 'Ready');
}

function scrollBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function addUserMessage(text) {
  welcomeBox?.classList.add('hidden');
  const div = document.createElement('div');
  div.className = 'msg user';
  div.textContent = text;
  messagesEl.appendChild(div);
  scrollBottom();
}

function startAssistantMessage() {
  const div = document.createElement('div');
  div.className = 'msg assistant';
  const steps = document.createElement('div');
  steps.className = 'steps-box';
  const body = document.createElement('div');
  body.className = 'msg-body';
  body.textContent = 'Working…';
  div.appendChild(steps);
  div.appendChild(body);
  messagesEl.appendChild(div);
  currentAssistantBubble = div;
  currentStepsBox = steps;
  scrollBottom();
}

function formatToolLabel(name, args) {
  if (name === 'get_page_state') return 'Inspecting active tab';
  if (name === 'navigate') return `Navigating to ${args?.url || ''}`;
  if (name === 'click_element') return `Clicking ${args?.id || 'element'}`;
  if (name === 'type_text') return `Typing into ${args?.id || 'field'}`;
  if (name === 'select_option') return `Selecting "${args?.value || ''}"`;
  if (name === 'scroll_page') return `Scrolling ${args?.direction || 'down'}`;
  if (name === 'wait') return `Waiting ${args?.seconds || 1}s`;
  return name;
}

function sendPrompt(text) {
  const clean = text.trim();
  if (!clean || currentRunId) return;

  addUserMessage(clean);
  history.push({ role: 'user', text: clean });
  promptInput.value = '';

  currentRunId = `run_${Date.now()}`;
  startAssistantMessage();
  setRunning(true, 'Starting agent…');

  chrome.runtime.sendMessage({
    target: 'background',
    action: 'run_agent',
    runId: currentRunId,
    history,
    settings
  });
}

// --- Events ---
providerSelect.addEventListener('change', () => {
  const p = providerSelect.value;
  if (!modelInput.value || Object.values(DEFAULT_MODELS).includes(modelInput.value)) {
    modelInput.value = DEFAULT_MODELS[p];
  }
});

settingsBtn.addEventListener('click', () => {
  settingsPanel.classList.toggle('hidden');
});

saveSettingsBtn.addEventListener('click', async () => {
  settings = {
    provider: providerSelect.value,
    model: modelInput.value.trim() || DEFAULT_MODELS[providerSelect.value],
    apiKey: apiKeyInput.value.trim(),
    bridgeToken: bridgeTokenInput.value.trim(),
    blockedDomains: blockedDomainsInput.value.trim(),
    paymentGuard: paymentGuardInput.checked
  };
  await chrome.storage.local.set({ agSettings: settings });
  chrome.runtime.sendMessage({ target: 'background', action: 'reconnect_bridge' }).catch(() => {});
  settingsSaved.textContent = 'Saved!';
  setTimeout(() => {
    settingsSaved.textContent = '';
    settingsPanel.classList.add('hidden');
  }, 800);
});

clearBtn.addEventListener('click', () => {
  if (currentRunId) return;
  history = [];
  messagesEl.querySelectorAll('.msg').forEach((n) => n.remove());
  welcomeBox?.classList.remove('hidden');
  statusText.textContent = 'Ready';
});

sendBtn.addEventListener('click', () => sendPrompt(promptInput.value));

promptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendPrompt(promptInput.value);
  }
});

stopBtn.addEventListener('click', () => {
  if (!currentRunId) return;
  chrome.runtime.sendMessage({ target: 'background', action: 'abort_run', runId: currentRunId });
  statusText.textContent = 'Stopping…';
});

document.querySelectorAll('.chip').forEach((btn) => {
  btn.addEventListener('click', () => sendPrompt(btn.dataset.prompt || ''));
});

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.target !== 'sidepanel') return;

  if (msg.type === 'bridge_state') {
    renderBridgeState(msg.connected, msg.humanTakeover);
    return;
  }
  if (msg.type === 'bridge_log' && msg.entry) {
    appendBridgeLog(msg.entry);
    refreshActiveTab();
    return;
  }

  if (msg.runId !== currentRunId) return;

  if (msg.type === 'step_status') {
    statusText.textContent = msg.text;
  } else if (msg.type === 'tool_start' && currentStepsBox) {
    const pill = document.createElement('div');
    pill.className = 'step-pill';
    pill.textContent = `• ${formatToolLabel(msg.name, msg.args)}…`;
    currentStepsBox.appendChild(pill);
    scrollBottom();
  } else if (msg.type === 'tool_end' && currentStepsBox) {
    const last = currentStepsBox.lastElementChild;
    if (last) {
      last.classList.add(msg.ok ? 'ok' : 'fail');
      last.textContent = msg.ok
        ? last.textContent.replace(/^•/, '✓').replace(/…$/, '')
        : `${last.textContent.replace(/^•/, '✕')} (${msg.error})`;
    }
    scrollBottom();
  } else if (msg.type === 'run_done') {
    if (currentAssistantBubble) {
      currentAssistantBubble.querySelector('.msg-body').textContent = msg.text;
    }
    history.push({ role: 'assistant', text: msg.text });
    currentRunId = null;
    setRunning(false, 'Done');
    refreshActiveTab();
    scrollBottom();
  } else if (msg.type === 'run_aborted') {
    if (currentAssistantBubble) {
      currentAssistantBubble.querySelector('.msg-body').textContent = 'Stopped by user.';
    }
    currentRunId = null;
    setRunning(false, 'Stopped');
  } else if (msg.type === 'run_error') {
    if (currentAssistantBubble) {
      currentAssistantBubble.className = 'msg error';
      currentAssistantBubble.querySelector('.msg-body').textContent = msg.error;
    }
    currentRunId = null;
    setRunning(false, 'Error');
    scrollBottom();
  }
});

chrome.tabs?.onActivated?.addListener(refreshActiveTab);
chrome.tabs?.onUpdated?.addListener((_id, info) => {
  if (info.status === 'complete') refreshActiveTab();
});

loadSettings();
loadBridgeState();
refreshActiveTab();
