<div align="center">
  <img src="icons/icon128.png" alt="Antigravity Chrome Logo" width="96" height="96" />

  <h1>Antigravity Chrome MCP</h1>

  <p>
    <strong>An open-source Chrome extension and local MCP (Model Context Protocol) server for AI browser automation in your real, logged-in Chrome browser. Control it from Google Antigravity, Claude Desktop, Cursor, or any MCP client — with a visible animated cursor, click ripples, element highlights, Payment Guard, and instant Human Takeover.</strong>
  </p>

  <p>
    <em>Zero npm dependencies • No separate API key needed • Chrome Manifest V3 • Built-in Gemini &amp; Claude Side Panel</em>
  </p>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-6366f1.svg?style=flat-square" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Manifest V3" />
    <img src="https://img.shields.io/badge/Protocol-MCP%20(JSON--RPC%202.0)-7c3aed?style=flat-square" alt="MCP Protocol" />
    <img src="https://img.shields.io/badge/Dependencies-0%20(Pure%20Node.js)-10b981?style=flat-square" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 18+" />
    <a href="https://github.com/isurusajith68/antigravity-chrome-mcp/stargazers"><img src="https://img.shields.io/github/stars/isurusajith68/antigravity-chrome-mcp?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
  </p>

  <p>
    <a href="#-the-working-experience">Working Experience</a> •
    <a href="#-why-antigravity-chrome">Why This?</a> •
    <a href="#-quick-start-2-minutes">Quick Start</a> •
    <a href="#-available-mcp-tools-11-tools">MCP Tools</a> •
    <a href="#-safety--human-in-the-loop-guardrails">Safety</a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-standalone-side-panel-mode">Standalone Mode</a>
  </p>
</div>

---

## ✨ What Is Antigravity Chrome?

**Antigravity Chrome MCP** is a lightweight, open-source **Chrome extension (Manifest V3) and zero-dependency local MCP (Model Context Protocol) server** for **AI browser automation**. It lets Google Antigravity, Claude Desktop, Cursor, and other MCP clients inspect and control your real, logged-in Google Chrome browser with full visual transparency.

Unlike headless browser automation (Playwright/Puppeteer) that launches a separate, logged-out Chromium window where you can't see what's happening, **Antigravity Chrome works inside your live Chrome browser**:
- Keep your existing logins, cookies, localhost dev servers, and extensions.
- **See every action live** via a Shadow DOM animated cursor, action pill label, element glow highlight, and click ripple.
- **Stay 100% in control** with an instant **`Esc` Emergency Stop**, one-click **Human Takeover (Pause/Resume)**, automatic **Payment & Banking Guard**, and a dedicated purple **"Antigravity"** tab group that never touches your personal tabs.

---

## 🎬 The Working Experience

Here is what it actually feels like to use **Antigravity Chrome** day-to-day:

1. **Instant Auto-Connect (Zero Config Friction)**
   Open Chrome and click the **Antigravity Chrome** toolbar icon to open the Side Panel. The moment Antigravity (or Claude Desktop / Cursor) launches the MCP server, the Side Panel status bar automatically flips to **green (`Connected to Antigravity MCP`)** and stays alive across Chrome service worker sleep cycles.

2. **Watch the AI Work — Visually, Not Blindly**
   When your AI agent inspects or interacts with a webpage:
   - **Smart Scrolling**: Off-screen elements smoothly scroll into view and wait until layout/scroll frames stabilize before acting.
   - **Animated Cursor Glide**: A sleek purple SVG cursor smoothly glides across the page (`cubic-bezier`) with a floating action badge (e.g., `Click "Sign in"`, `Type into "Email"`, `Select "USD"`, `Scroll down`).
   - **Element Glow Highlight**: The target button, link, or input lights up with a glowing indigo bounding box that re-syncs even if the page layout shifts.
   - **Click Ripple**: Every click, input focus, and dropdown selection triggers a crisp expanding ripple ring right at the target coordinates.
   - **Zero Page Interference**: All visuals live inside an isolated **Shadow DOM** overlay (`z-index: 2147483647`) and fade out automatically after 4.5 seconds of inactivity.

3. **Always-On Emergency Stop & Human Takeover**
   - While the AI is controlling a tab, a sleek top-center pill banner appears: **`Antigravity controlling tab · Press Esc to pause`** with a red **Pause** button.
   - Need to log in, solve a CAPTCHA, or enter a 2FA code? Hit **`Esc`** or click **Pause** in the Side Panel. All AI commands pause cleanly until you click **Resume**.
   - **Payment Guard** is enabled by default: if the AI ever navigates to or acts on a checkout or banking page (Stripe, PayPal, PayHere, Google Pay, Razorpay, `/checkout`, `/payment`, `/billing`, netbanking), Antigravity Chrome **automatically pauses** and hands control back to you.

4. **Clean Tab Isolation (Purple "Antigravity" Tab Group)**
   - Every tab opened or navigated by the AI is grouped into a dedicated purple **"Antigravity"** Chrome tab group.
   - AI tabs are automatically capped at **3 tabs** (oldest AI tab closes first) so the agent never floods your browser — and **never touches your own tabs**.
   - Done with a task? Click **`Close AI tabs`** in the Side Panel (or let the AI call `browser_close_ai_tabs`) to clean up in one click.

5. **Real-Time Action Feed in the Side Panel**
   - Every MCP command appears in the Side Panel with a timestamp and status (success/blocked/error), so you always have an audit trail of what the agent clicked, typed, or inspected.

6. **Works on Modern React / Vue / Next.js / SPA Apps**
   - `browser_type` uses native `HTMLInputElement` / `HTMLTextAreaElement` / `HTMLSelectElement` prototype setters and dispatches real `input`, `change`, `pointerdown`/`mousedown`/`mouseup`/`click`, and `Enter` keyboard events — so controlled React/Vue forms actually update state properly.

---

## 🆚 Why Antigravity Chrome?

| Feature | Antigravity Chrome | Typical Playwright / Puppeteer MCP |
| :--- | :---: | :---: |
| **Zero `npm install` / Zero dependencies** | ✅ Pure Node.js ESM | ❌ Heavy `node_modules` + Chromium download |
| **Uses your live logged-in Chrome browser** | ✅ Yes | ❌ Launches separate isolated browser |
| **Visible animated cursor, glow & click ripples** | ✅ Shadow DOM overlay | ❌ Invisible clicks |
| **Instant `Esc` Emergency Stop & Pause/Resume** | ✅ Built-in | ❌ No |
| **Automatic Payment & Banking Guard** | ✅ Built-in | ❌ No |
| **Dedicated Purple AI Tab Group (auto-capped)** | ✅ Max 3 AI tabs | ❌ Unmanaged tabs |
| **Token-efficient compact DOM snapshots** | ✅ Indexed `e1, e2...` | ⚠️ Often verbose accessibility trees |
| **Standalone Gemini & Claude Side Panel mode** | ✅ Built-in | ❌ MCP only |
| **WebSocket Origin + Token Security** | ✅ `127.0.0.1` + optional token | ⚠️ Varies |

---

## 🚀 Quick Start (2 Minutes)

**Requirements:** Google Chrome (or Chromium/Brave/Edge with Manifest V3) and **Node.js 18+**. No `npm install` needed!

### Step 1: Clone the Repository

```bash
git clone https://github.com/isurusajith68/antigravity-chrome-mcp.git
cd antigravity-chrome-mcp
```

### Step 2: Load the Extension in Chrome

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** and select the cloned `antigravity-chrome-mcp` folder.
4. Pin **Antigravity Chrome** to your toolbar and click its icon to open the **Side Panel**.

### Step 3: Connect Your MCP Client

Add `antigravity-chrome` to your MCP configuration (replace `/ABSOLUTE/PATH/TO/antigravity-chrome-mcp` with your actual path):

#### Google Antigravity (`mcp_config.json` / Plugins & MCP Manager)
```json
{
  "mcpServers": {
    "antigravity-chrome": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/antigravity-chrome-mcp/mcp-bridge/server.mjs"]
    }
  }
}
```

#### Windows Example
```json
{
  "mcpServers": {
    "antigravity-chrome": {
      "command": "node",
      "args": ["C:\\path\\to\\antigravity-chrome-mcp\\mcp-bridge\\server.mjs"]
    }
  }
}
```

<details>
<summary><strong>Optional: Claude Desktop / Cursor / Custom Port &amp; Pairing Token</strong></summary>

The exact same `mcpServers` JSON works in **Claude Desktop** (`claude_desktop_config.json`), **Cursor** (`.cursor/mcp.json`), **Windsurf**, and any other MCP-compatible host.

To customize the local WebSocket port or require a shared pairing token:

```json
{
  "mcpServers": {
    "antigravity-chrome": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/antigravity-chrome-mcp/mcp-bridge/server.mjs"],
      "env": {
        "ANTIGRAVITY_CHROME_PORT": "18923",
        "ANTIGRAVITY_CHROME_TOKEN": "your-secret-pairing-token"
      }
    }
  }
}
```

Then enter the same token in the Chrome Side Panel under **Settings (⚙) → MCP Bridge Token** and click **Save settings**.

</details>

### Step 4: Try It Out!

Once connected, the Side Panel bar turns **green (`Connected to Antigravity MCP`)**. Ask your AI agent:
- *"Inspect my active Chrome tab and summarize the main sections."*
- *"Open `http://localhost:5173/login`, test the login form, and take a screenshot."*
- *"List my open tabs and check what's on the documentation page."*

---

## 🛠️ Available MCP Tools (11 Tools)

| Tool | Parameters | Description |
| :--- | :--- | :--- |
| `browser_list_tabs` | *(none)* | List all open Chrome tabs (`id`, `title`, `url`, `active`, `windowId`). |
| `browser_get_page_state` | `tabId?` | Returns a compact, token-efficient snapshot: URL, title, `scrollY`, up to 150 numbered interactive elements (`e1`, `e2`, ...) with accessible labels/values/options (passwords masked), and cleaned visible text. |
| `browser_navigate` | `url`, `tabId?` | Navigate a tab to an `http(s)` URL, group it into the purple **Antigravity** tab group, and wait for load completion. |
| `browser_new_tab` | `url`, `background?` | Open a new tab inside the purple **Antigravity** tab group (auto-caps AI tabs at 3 without touching user tabs). |
| `browser_close_ai_tabs` | *(none)* | Close all tabs in the purple **Antigravity** tab group without touching your personal tabs. |
| `browser_click` | `id`, `tabId?` | Smoothly scroll to element `id`, glide the animated cursor, highlight it, play click ripple, and dispatch full pointer/mouse/click events. |
| `browser_type` | `id`, `text`, `pressEnter?`, `tabId?` | Glide cursor to an input, textarea, or `contenteditable` field and type text (React/Vue compatible), optionally submitting with `Enter`. |
| `browser_select` | `id`, `value`, `tabId?` | Glide cursor to a `<select>` dropdown and choose an option by visible label or value. |
| `browser_scroll` | `direction`, `amount?`, `tabId?` | Smoothly scroll `down`, `up`, `top`, or `bottom` (default `550px`). |
| `browser_screenshot` | *(none)* | Capture a PNG screenshot of the currently visible Chrome tab (returned as an MCP `image/png` content block). |
| `browser_wait` | `seconds` | Wait `0.5` to `10` seconds for animations, transitions, or network updates. |

---

## 🛡️ Safety & Human-in-the-Loop Guardrails

Security and user control are first-class features — not afterthoughts:

- **Emergency Stop (`Esc` / Banner Pause)**: Pressing `Esc` on any AI-controlled tab immediately hides the overlay, aborts active runs, and activates **Human Takeover**.
- **Human Takeover (Pause / Resume)**: Toggle pause anytime from the Side Panel. While paused, incoming MCP commands are safely rejected with a message asking the AI to wait until you click **Resume**.
- **Payment & Banking Guard (On by Default)**: Automatically pauses AI control if a URL matches common payment/checkout/banking patterns (`checkout.stripe.com`, `paypal.com`, `payhere.lk`, `pay.google.com`, `razorpay.com`, `payfast`, `/checkout`, `/payment`, `/billing`, `netbanking`, `onlinebanking`).
- **Custom Domain Denylist**: Block sensitive sites (e.g., `bank.com, mail.google.com`) in **Settings (⚙)** — automatically blocks exact domains and all subdomains.
- **Localhost-Only WebSocket + Origin Enforcement**: The bridge binds strictly to `127.0.0.1` (never exposed to LAN), rejects any non-`chrome-extension://` WebSocket `Origin` with `403 Forbidden`, and optionally enforces `ANTIGRAVITY_CHROME_TOKEN` (`401 Unauthorized` on mismatch).
- **Password Masking**: `browser_get_page_state` never reads or leaks values from `<input type="password">` fields.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Host["AI MCP Host\n(Google Antigravity / Claude Desktop / Cursor)"]
    Bridge["mcp-bridge/server.mjs\n(Zero-Dep Node.js MCP + RFC 6455 WS)"]
    SW["background.js\n(Chrome MV3 Service Worker\nSafety Guards & Tab Groups)"]
    CS["content.js\n(Shadow DOM Cursor, Glow,\nRipple & Compact DOM Indexer)"]
    SP["sidepanel.html / sidepanel.js\n(Live Status, Audit Log,\nPause/Resume & Standalone Chat)"]

    Host <-->|"MCP JSON-RPC 2.0\n(stdin / stdout)"| Bridge
    Bridge <-->|"Local WebSocket\nws://127.0.0.1:18923"| SW
    SW <-->|"chrome.tabs.sendMessage"| CS
    SW <-->|"chrome.runtime messages"| SP
```

### Project Structure

```text
antigravity-chrome-mcp/
├── manifest.json             # Chrome Extension Manifest V3 config
├── background.js             # MV3 service worker: WS client, tool router, safety guards, tab groups, Gemini/Claude loop
├── content.js                # Shadow DOM animated cursor, glow highlight, click ripple, Esc banner & DOM snapshotter
├── sidepanel.html            # Side panel UI (status bar, settings, live log, standalone chat)
├── sidepanel.css             # Dark-mode side panel styling
├── sidepanel.js              # Side panel state, controls, and live event feed
├── icons/                    # Extension icons (16px, 48px, 128px)
└── mcp-bridge/
    ├── server.mjs            # Zero-dependency Node.js MCP (stdio) <-> WebSocket bridge
    └── bridge.test.mjs       # Automated integration test suite (8/8 tests)
```

---

## 💬 Standalone Side Panel Mode (Optional)

Don't have an MCP client open? You can also chat directly inside the Chrome Side Panel using your own API key:

1. Click the **Settings (⚙)** icon in the Side Panel.
2. Choose **Google Gemini** (default: `gemini-2.5-flash`) or **Anthropic Claude** (default: `claude-sonnet-4-20250514`).
3. Paste your API key and click **Save settings** (stored locally in `chrome.storage.local`).
4. Use the quick-start chips or type any browser task — the built-in multi-step agent loop (up to 15 steps) will control the active tab with the same animated cursor and safety guards.

---

## 🧪 Running the Test Suite

Antigravity Chrome includes a zero-dependency integration test suite verifying WebSocket security, MCP handshake, tool catalog, DOM state formatting, screenshots, and tab cleanup:

```bash
node mcp-bridge/bridge.test.mjs
```

Expected output:

```text
PASS 1/8: Non-extension web origin rejected (403)
PASS 2/8: Wrong pairing token rejected (401)
PASS 3/8: Valid extension WebSocket handshake succeeded (101)
PASS 4/8: MCP initialize & tools/list returned 11 tools
PASS 5/8: browser_get_page_state compact text format verified
PASS 6/8: browser_click command round-trip verified
PASS 7/8: browser_screenshot PNG image block verified
PASS 8/8: browser_close_ai_tabs round-trip verified
ALL 8/8 TESTS PASSED
```

You can also check the live bridge health endpoint anytime:
```bash
curl http://127.0.0.1:18923
# {"ok":true,"extensionConnected":true}
```

---

## ❓ Troubleshooting & FAQ

- **Side Panel says `Waiting for Antigravity MCP…`**
  Make sure your MCP host (Antigravity / Claude Desktop / Cursor) has started the `antigravity-chrome` MCP server and that `node` is in your system `PATH`. Click **Settings (⚙) → Save settings** to trigger an immediate reconnect.
- **`Cannot inspect restricted browser page`**
  Chrome blocks extensions from injecting content scripts into `chrome://`, `edge://`, `about:`, and Chrome Web Store pages. Navigate to any `http://` or `https://` page first (or use `browser_navigate` / `browser_new_tab`).
- **Port `18923` is already in use**
  Set `ANTIGRAVITY_CHROME_PORT` in your MCP server `env` (and update `BRIDGE_URL` in `background.js` if you change the default port).
- **Do I need an API key to use this with Google Antigravity?**
  **No!** When connected via MCP, Antigravity's own model drives the browser tools — no separate Gemini or Claude API key is required.

---

## 🗺️ Roadmap

- [ ] Custom WebSocket port setting inside the Side Panel UI
- [ ] Keyboard shortcut / hotkey actions (`browser_press_key`)
- [ ] Network & console error inspection tool for frontend debugging
- [ ] Chrome Web Store publication
- [ ] Record & replay visual workflows

---

## 🤝 Contributing

Contributions, bug reports, and feature ideas are very welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full details.

---

<div align="center">
  <p><strong>If Antigravity Chrome saved you time or made AI browser control feel magical, please consider giving it a ⭐ Star on GitHub!</strong></p>
  <p>Built with ❤️ by <a href="https://github.com/isurusajith68">isurusajith68</a></p>
</div>
