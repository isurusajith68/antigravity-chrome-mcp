(() => {
  if (window.__ANTIGRAVITY_CHROME_LOADED__) return;
  window.__ANTIGRAVITY_CHROME_LOADED__ = true;

  // --- Shadow DOM Animated Cursor + Emergency Stop Banner ---
  let overlayHost = null;
  let cursorEl = null;
  let labelEl = null;
  let ringEl = null;
  let highlightEl = null;
  let stopBannerEl = null;
  let idleTimer = null;
  let activeControl = false;
  let currentX = Math.round(window.innerWidth / 2);
  let currentY = Math.round(window.innerHeight / 2);

  function triggerEmergencyStop() {
    if (!activeControl) return;
    hideOverlay();
    chrome.runtime.sendMessage({ target: 'background', action: 'emergency_stop' }).catch(() => {});
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && activeControl) {
        triggerEmergencyStop();
      }
    },
    true
  );

  function ensureOverlay() {
    if (overlayHost && document.documentElement.contains(overlayHost)) return;
    overlayHost = document.createElement('div');
    overlayHost.id = 'antigravity-chrome-overlay';
    overlayHost.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;';

    const shadow = overlayHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .ag-banner {
          position: fixed;
          top: 12px;
          left: 50%;
          transform: translateX(-50%) translateY(-16px);
          pointer-events: auto;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(15, 17, 23, 0.92);
          border: 1px solid rgba(99, 102, 241, 0.55);
          color: #f8fafc;
          font: 600 12px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.45);
          opacity: 0;
          transition: opacity 200ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .ag-banner.visible {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }
        .ag-banner-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: #818cf8;
          box-shadow: 0 0 8px #818cf8;
        }
        .ag-banner-btn {
          border: none;
          border-radius: 999px;
          padding: 3px 9px;
          background: #ef4444;
          color: #fff;
          font: 600 11px/1.2 inherit;
          cursor: pointer;
        }
        .ag-highlight {
          position: fixed;
          box-sizing: border-box;
          pointer-events: none;
          border: 2px solid #6366f1;
          background: rgba(99, 102, 241, 0.12);
          border-radius: 8px;
          box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.16);
          transition: left 180ms cubic-bezier(0.22, 1, 0.36, 1),
                      top 180ms cubic-bezier(0.22, 1, 0.36, 1),
                      width 180ms cubic-bezier(0.22, 1, 0.36, 1),
                      height 180ms cubic-bezier(0.22, 1, 0.36, 1),
                      opacity 220ms ease;
          opacity: 0;
        }
        .ag-cursor {
          position: fixed;
          top: -2.5px;
          left: -4.5px;
          pointer-events: none;
          transform: translate3d(${currentX}px, ${currentY}px, 0);
          transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease;
          opacity: 0;
          will-change: transform;
          display: flex;
          align-items: flex-start;
          gap: 6px;
        }
        .ag-cursor.visible { opacity: 1; }
        .ag-pointer {
          width: 24px;
          height: 24px;
          filter: drop-shadow(0 3px 8px rgba(15, 23, 42, 0.45));
          flex-shrink: 0;
        }
        .ag-label {
          margin-top: 14px;
          padding: 4px 10px;
          border-radius: 999px;
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          color: #ffffff;
          font: 600 12px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          white-space: nowrap;
          box-shadow: 0 6px 18px rgba(79, 70, 229, 0.35);
          max-width: 260px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ag-ring {
          position: fixed;
          width: 14px;
          height: 14px;
          margin-left: -7px;
          margin-top: -7px;
          border-radius: 999px;
          border: 2.5px solid #6366f1;
          pointer-events: none;
          opacity: 0;
          transform: scale(0.4);
        }
        .ag-ring.pulse {
          animation: ag-ripple 480ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes ag-ripple {
          0%   { opacity: 0.95; transform: scale(0.4); }
          100% { opacity: 0; transform: scale(3.2); }
        }
      </style>
      <div class="ag-banner">
        <span class="ag-banner-dot"></span>
        <span>Antigravity controlling tab · Press Esc to pause</span>
        <button class="ag-banner-btn" type="button">Pause</button>
      </div>
      <div class="ag-highlight"></div>
      <div class="ag-ring"></div>
      <div class="ag-cursor">
        <svg class="ag-pointer" viewBox="0 0 24 24" fill="none">
          <path d="M4.5 2.5L20 11.2L12.6 13.1L9.6 20.5L4.5 2.5Z" fill="#6366f1" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>
        <div class="ag-label">Antigravity</div>
      </div>
    `;

    document.documentElement.appendChild(overlayHost);
    stopBannerEl = shadow.querySelector('.ag-banner');
    shadow.querySelector('.ag-banner-btn').addEventListener('click', triggerEmergencyStop);
    highlightEl = shadow.querySelector('.ag-highlight');
    cursorEl = shadow.querySelector('.ag-cursor');
    labelEl = shadow.querySelector('.ag-label');
    ringEl = shadow.querySelector('.ag-ring');
  }

  function hideOverlay() {
    activeControl = false;
    clearTimeout(idleTimer);
    if (cursorEl) cursorEl.classList.remove('visible');
    if (stopBannerEl) stopBannerEl.classList.remove('visible');
    if (highlightEl) highlightEl.style.opacity = '0';
  }

  function scheduleIdleHide() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(hideOverlay, 4500);
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function nextFrame() {
    return new Promise((r) => requestAnimationFrame(() => r()));
  }

  function isInViewport(rect) {
    const pad = 24;
    return (
      rect.top >= pad &&
      rect.left >= pad &&
      rect.bottom <= window.innerHeight - pad &&
      rect.right <= window.innerWidth - pad
    );
  }

  async function waitUntilRectStable(el, maxMs = 650) {
    const start = performance.now();
    let prev = el.getBoundingClientRect();
    let stableFrames = 0;
    while (performance.now() - start < maxMs) {
      await nextFrame();
      const cur = el.getBoundingClientRect();
      if (
        Math.abs(cur.left - prev.left) < 0.5 &&
        Math.abs(cur.top - prev.top) < 0.5 &&
        Math.abs(cur.width - prev.width) < 0.5 &&
        Math.abs(cur.height - prev.height) < 0.5
      ) {
        stableFrames++;
        if (stableFrames >= 3) return cur;
      } else {
        stableFrames = 0;
      }
      prev = cur;
    }
    return el.getBoundingClientRect();
  }

  function applyHighlightRect(rect) {
    if (!highlightEl || !rect) return;
    const pad = 3;
    const left = Math.max(0, Math.round(rect.left - pad));
    const top = Math.max(0, Math.round(rect.top - pad));
    const width = Math.min(window.innerWidth - left, Math.round(rect.width + pad * 2));
    const height = Math.min(window.innerHeight - top, Math.round(rect.height + pad * 2));
    highlightEl.style.left = `${left}px`;
    highlightEl.style.top = `${top}px`;
    highlightEl.style.width = `${Math.max(0, width)}px`;
    highlightEl.style.height = `${Math.max(0, height)}px`;
    highlightEl.style.opacity = '1';
  }

  async function moveCursorTo(x, y, label, rect) {
    ensureOverlay();
    activeControl = true;
    currentX = Math.max(4, Math.min(window.innerWidth - 4, Math.round(x)));
    currentY = Math.max(4, Math.min(window.innerHeight - 4, Math.round(y)));

    if (labelEl) labelEl.textContent = label || 'Working…';
    if (stopBannerEl) stopBannerEl.classList.add('visible');
    if (cursorEl) {
      cursorEl.classList.add('visible');
      cursorEl.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
    }
    if (rect) applyHighlightRect(rect);
    scheduleIdleHide();
    await sleep(340);
  }

  function playClickRipple(x, y) {
    if (!ringEl) return;
    ringEl.style.left = `${x}px`;
    ringEl.style.top = `${y}px`;
    ringEl.classList.remove('pulse');
    void ringEl.offsetWidth;
    ringEl.classList.add('pulse');
  }

  // --- Ultra-Compact DOM Snapshot & Element Indexing ---
  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  }

  function getAccessibleLabel(el) {
    const aria = el.getAttribute('aria-label');
    if (aria) return aria.trim();
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText?.trim())
        .filter(Boolean)
        .join(' ');
      if (text) return text;
    }
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label?.innerText?.trim()) return label.innerText.trim();
    }
    const closestLabel = el.closest('label');
    if (closestLabel?.innerText?.trim()) return closestLabel.innerText.trim();
    return (
      el.getAttribute('placeholder') ||
      el.getAttribute('title') ||
      el.innerText ||
      el.value ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 65);
  }

  function getPageState() {
    document.querySelectorAll('[data-ag-id]').forEach((el) => el.removeAttribute('data-ag-id'));

    const selector = [
      'a[href]',
      'button',
      'input:not([type="hidden"])',
      'textarea',
      'select',
      '[role="button"]',
      '[role="link"]',
      '[role="tab"]',
      '[role="menuitem"]',
      '[role="checkbox"]',
      '[role="switch"]',
      '[contenteditable="true"]',
      'tr[class*="cursor-pointer"]'
    ].join(',');

    const nodes = Array.from(document.querySelectorAll(selector));
    const lines = [];
    let counter = 1;

    for (const el of nodes) {
      if (el.closest('#antigravity-chrome-overlay')) continue;
      if (!isVisible(el)) continue;
      if (lines.length >= 150) break;

      const id = `e${counter++}`;
      el.setAttribute('data-ag-id', id);

      const tag = el.tagName.toLowerCase();
      const type = el.getAttribute('type') || '';
      const role = el.getAttribute('role') || '';
      const kind = tag === 'input' ? `input:${type || 'text'}` : role || tag;
      const label = getAccessibleLabel(el);
      const disabled = Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true');

      let line = `${id} [${kind}] "${label}"`;
      if (disabled) line += ' (disabled)';

      if (tag === 'input' || tag === 'textarea') {
        if (type === 'checkbox' || type === 'radio') {
          line += el.checked ? ' [checked]' : ' [unchecked]';
        } else if (type !== 'password' && el.value) {
          line += ` = "${el.value.slice(0, 50)}"`;
        }
      } else if (tag === 'select') {
        const cur = el.options[el.selectedIndex]?.text?.trim() || el.value;
        const opts = Array.from(el.options).slice(0, 12).map((o) => o.text.trim()).join('|');
        line += ` = "${cur}" (${opts})`;
      } else if (tag === 'a') {
        const href = el.getAttribute('href');
        if (href && !href.startsWith('javascript:')) line += ` -> ${href.slice(0, 80)}`;
      }
      lines.push(line);
    }

    const text = (document.body?.innerText || '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 3200);

    return {
      url: location.href,
      title: document.title,
      scrollY: Math.round(window.scrollY),
      elements: lines.join('\n'),
      text
    };
  }

  function findById(agId) {
    const el = document.querySelector(`[data-ag-id="${CSS.escape(agId)}"]`);
    if (!el) throw new Error(`Element "${agId}" not found. Call get_page_state again to refresh IDs.`);
    return el;
  }

  async function scrollAndPoint(el, actionText) {
    let rect = el.getBoundingClientRect();
    if (!isInViewport(rect)) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      rect = await waitUntilRectStable(el, 700);
    } else {
      await nextFrame();
      rect = el.getBoundingClientRect();
    }
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    await moveCursorTo(cx, cy, actionText, rect);
    // Re-sync highlight & coordinates once more after glide in case layout shifted
    const finalRect = el.getBoundingClientRect();
    applyHighlightRect(finalRect);
    return {
      cx: finalRect.left + finalRect.width / 2,
      cy: finalRect.top + finalRect.height / 2,
      rect: finalRect
    };
  }

  function setNativeValue(el, value) {
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : el.tagName === 'SELECT'
          ? window.HTMLSelectElement.prototype
          : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function clickElement(agId) {
    const el = findById(agId);
    const label = getAccessibleLabel(el) || el.tagName.toLowerCase();
    const { cx, cy } = await scrollAndPoint(el, `Click "${label.slice(0, 28)}"`);
    playClickRipple(cx, cy);

    el.focus?.();
    const eventOpts = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, view: window };
    el.dispatchEvent(new MouseEvent('pointerdown', eventOpts));
    el.dispatchEvent(new MouseEvent('mousedown', eventOpts));
    el.dispatchEvent(new MouseEvent('pointerup', eventOpts));
    el.dispatchEvent(new MouseEvent('mouseup', eventOpts));
    el.click();

    await sleep(240);
    return { ok: true, clicked: label, url: location.href };
  }

  async function typeText(agId, text, pressEnter = false) {
    const el = findById(agId);
    const label = getAccessibleLabel(el) || el.tagName.toLowerCase();
    const { cx, cy } = await scrollAndPoint(el, `Type into "${label.slice(0, 24)}"`);
    playClickRipple(cx, cy);

    el.focus();
    if (el.isContentEditable) {
      el.textContent = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      setNativeValue(el, text);
    }

    if (pressEnter) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
      el.form?.requestSubmit?.();
    }

    await sleep(200);
    return { ok: true, field: label, length: text.length, pressedEnter: pressEnter };
  }

  async function selectOption(agId, value) {
    const el = findById(agId);
    if (el.tagName !== 'SELECT') {
      throw new Error(`Element "${agId}" is <${el.tagName.toLowerCase()}>, not <select>.`);
    }
    const label = getAccessibleLabel(el) || 'dropdown';
    const { cx, cy } = await scrollAndPoint(el, `Select "${value.slice(0, 24)}"`);
    playClickRipple(cx, cy);

    const target = value.trim().toLowerCase();
    const match = Array.from(el.options).find(
      (o) =>
        o.value.toLowerCase() === target ||
        o.text.trim().toLowerCase() === target ||
        o.text.trim().toLowerCase().includes(target)
    );
    if (!match) {
      throw new Error(`Option "${value}" not found in "${label}".`);
    }
    setNativeValue(el, match.value);
    await sleep(200);
    return { ok: true, selected: match.text.trim() };
  }

  async function scrollPage(direction = 'down', amount = 550) {
    ensureOverlay();
    await moveCursorTo(window.innerWidth / 2, window.innerHeight / 2, `Scroll ${direction}`);
    if (direction === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else if (direction === 'bottom') window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    else if (direction === 'up') window.scrollBy({ top: -Math.abs(amount), behavior: 'smooth' });
    else window.scrollBy({ top: Math.abs(amount), behavior: 'smooth' });
    await sleep(300);
    return { ok: true, scrollY: Math.round(window.scrollY) };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.target !== 'content') return;
    (async () => {
      try {
        switch (msg.action) {
          case 'ping':
            sendResponse({ ok: true });
            break;
          case 'hide_overlay':
            hideOverlay();
            sendResponse({ ok: true });
            break;
          case 'get_page_state':
            sendResponse({ ok: true, data: getPageState() });
            break;
          case 'click_element':
            sendResponse({ ok: true, data: await clickElement(msg.args.id) });
            break;
          case 'type_text':
            sendResponse({ ok: true, data: await typeText(msg.args.id, msg.args.text ?? '', Boolean(msg.args.pressEnter)) });
            break;
          case 'select_option':
            sendResponse({ ok: true, data: await selectOption(msg.args.id, msg.args.value ?? '') });
            break;
          case 'scroll_page':
            sendResponse({ ok: true, data: await scrollPage(msg.args.direction, msg.args.amount) });
            break;
          default:
            sendResponse({ ok: false, error: `Unknown content action: ${msg.action}` });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  });
})();
