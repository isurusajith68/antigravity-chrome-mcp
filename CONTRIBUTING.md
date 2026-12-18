# Contributing to Antigravity Chrome

Thank you for your interest in contributing to **Antigravity Chrome**! Bug reports, feature ideas, documentation improvements, and pull requests are all warmly welcomed.

## Development Philosophy

Antigravity Chrome is intentionally **zero-dependency** (pure Chrome Manifest V3 + pure Node.js ESM). Please keep contributions lightweight and avoid adding external `npm` dependencies unless there is a compelling reason discussed in an issue first.

## Local Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/isurusajith68/antigravity-chrome-mcp.git
   cd antigravity-chrome-mcp
   ```
2. Load the folder as an unpacked extension in `chrome://extensions` (with **Developer mode** enabled).
3. After editing `background.js`, `content.js`, or `sidepanel.*`, click the **Reload** icon on the extension card in `chrome://extensions` and refresh your test tab.
4. Run the MCP bridge integration tests before opening a PR:
   ```bash
   node mcp-bridge/bridge.test.mjs
   ```

## Submitting a Pull Request

1. Create a feature branch from `main` (e.g., `git checkout -b feat/press-key-tool`).
2. Keep commits focused and descriptive.
3. Ensure `node mcp-bridge/bridge.test.mjs` passes (`ALL 8/8 TESTS PASSED`).
4. Open a Pull Request describing **what changed**, **why**, and how you tested it in Chrome.

## Reporting Bugs or Suggesting Features

Please use the GitHub Issue templates for bug reports and feature requests, including your Chrome version, OS, Node.js version, and MCP client (Antigravity, Claude Desktop, Cursor, etc.).
