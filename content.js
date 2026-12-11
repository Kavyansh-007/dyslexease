(() => {
  "use strict";

  // Guard against running twice if injected more than once.
  if (window.__dyslexEaseInjected) {
    return;
  }
  window.__dyslexEaseInjected = true;

  const STYLE_ID = "dyslexease-style";
  const OVERLAY_ID = "dyslexease-tint-overlay";
  const BIONIC_ATTR = "data-dx-bionic";
  const OBSERVER_DEBOUNCE_MS = 150;

  const DEFAULTS = Object.freeze({
    font: false,
    spacing: false,
    bionic: false,
    tint: "none"
  });

  // Strict whitelist of allowed background tint colors.
  const TINT_COLORS = Object.freeze({
    none: null,
    cream: "#fdf5dc",
    yellow: "#fff7b2",
    blue: "#dbeafe"
  });

  // Elements whose text must never be rewritten by bionic reading.
  const SKIP_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEXTAREA",
    "INPUT",
    "SELECT",
    "OPTION",
    "CODE",
    "PRE",
    "SVG"
  ]);

  const WORD_TOKEN_RE = /(\p{L}+)|(\P{L}+)/gu;
  const HAS_LETTER_RE = /\p{L}/u;

  let currentSettings = { ...DEFAULTS };
  let bionicActive = false;
  let debounceTimer = null;
  const pendingRoots = new Set();

  function sanitizeSettings(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const tint =
      typeof source.tint === "string" &&
      Object.prototype.hasOwnProperty.call(TINT_COLORS, source.tint)
        ? source.tint
        : DEFAULTS.tint;

    return {
      font: Boolean(source.font),
      spacing: Boolean(source.spacing),
      bionic: Boolean(source.bionic),
      tint
    };
  }

  function buildCss(settings) {
    const rules = [];

    if (settings.font) {
      const fontUrl = chrome.runtime.getURL("fonts/OpenDyslexic-Regular.woff2");
      rules.push(`
        @font-face {
          font-family: "DyslexEaseOpenDyslexic";
          src: url("${fontUrl}") format("woff2");
          font-weight: normal;
          font-style: normal;
          font-display: swap;
        }
        body, body *:not(code):not(pre):not(kbd):not(samp) {
          font-family: "DyslexEaseOpenDyslexic", "Comic Sans MS", "Verdana", "Arial", sans-serif !important;
        }
      `);
    }

    if (settings.spacing) {
      rules.push(`
        body, body *:not(code):not(pre):not(svg):not(svg *) {
          letter-spacing: 0.08em !important;
          word-spacing: 0.18em !important;
          line-height: 1.7 !important;
        }
      `);
    }

    if (settings.bionic) {
      rules.push(`
        .dx-bionic-bold {
          font-weight: 700 !important;
        }
      `);
    }

    const tintColor = TINT_COLORS[settings.tint];
    if (tintColor) {
      rules.push(`
        #${OVERLAY_ID} {
          position: fixed !important;
          inset: 0 !important;
          width: 100vw !important;
          height: 100vh !important;
          background-color: ${tintColor} !important;
          mix-blend-mode: multiply !important;
          pointer-events: none !important;
          z-index: 2147483647 !important;
        }
      `);
    }

    return rules.join("\n");
  }

  function syncStyleElement(settings) {
    const css = buildCss(settings);
    let styleEl = document.getElementById(STYLE_ID);

    if (!css) {
      if (styleEl) {
        styleEl.remove();
      }
      return;
    }

    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }

    styleEl.textContent = css;
  }

  function syncTintOverlay(settings) {
    const tintColor = TINT_COLORS[settings.tint];
    let overlay = document.getElementById(OVERLAY_ID);

    if (!tintColor) {
      if (overlay) {
        overlay.remove();
      }
      return;
    }

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = OVERLAY_ID;
      overlay.setAttribute("aria-hidden", "true");
      (document.body || document.documentElement).appendChild(overlay);
    }
  }

  function shouldSkipElement(el) {
    let cur = el;
    while (cur && cur.nodeType === Node.ELEMENT_NODE) {
      if (SKIP_TAGS.has(cur.tagName)) {
        return true;
      }
      if (cur.isContentEditable) {
        return true;
      }
      if (cur.hasAttribute(BIONIC_ATTR)) {
        return true;
      }
      if (cur.id === STYLE_ID || cur.id === OVERLAY_ID) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function getLeadLength(wordLength) {
    if (wordLength <= 3) {
      return 1;
    }
    return Math.ceil(wordLength * 0.45);
  }

  function convertTextNodeToBionic(textNode) {
    const text = textNode.nodeValue;
    if (!text || !HAS_LETTER_RE.test(text)) {
      return;
    }

    const wrapper = document.createElement("span");
    wrapper.setAttribute(BIONIC_ATTR, "1");

    const fragment = document.createDocumentFragment();
    WORD_TOKEN_RE.lastIndex = 0;

    let match;
    while ((match = WORD_TOKEN_RE.exec(text)) !== null) {
      const word = match[1];
      if (word) {
        const leadLen = getLeadLength(word.length);
        const boldEl = document.createElement("b");
        boldEl.className = "dx-bionic-bold";
        boldEl.textContent = word.slice(0, leadLen);
        fragment.appendChild(boldEl);

        const rest = word.slice(leadLen);
        if (rest) {
          fragment.appendChild(document.createTextNode(rest));
        }
      } else {
        fragment.appendChild(document.createTextNode(match[2]));
      }
    }

    wrapper.appendChild(fragment);
    textNode.replaceWith(wrapper);
  }

  function applyBionicToRoot(root) {
    if (!root || !root.isConnected) {
      return;
    }

    if (root.nodeType === Node.TEXT_NODE) {
      if (root.parentElement && !shouldSkipElement(root.parentElement)) {
        convertTextNodeToBionic(root);
      }
      return;
    }

    if (root.nodeType !== Node.ELEMENT_NODE || shouldSkipElement(root)) {
      return;
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !HAS_LETTER_RE.test(node.nodeValue)) {
          return NodeFilter.FILTER_REJECT;
        }
        if (!node.parentElement || shouldSkipElement(node.parentElement)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) {
      nodes.push(walker.currentNode);
    }

    for (const node of nodes) {
      if (node.isConnected) {
        convertTextNodeToBionic(node);
      }
    }
  }

  function restoreBionic() {
    const wrappers = document.querySelectorAll(`span[${BIONIC_ATTR}="1"]`);
    for (const wrapper of wrappers) {
      const parent = wrapper.parentNode;
      const textNode = document.createTextNode(wrapper.textContent || "");
      wrapper.replaceWith(textNode);
      if (parent) {
        parent.normalize();
      }
    }
  }

  function flushPendingMutations() {
    debounceTimer = null;
    if (!bionicActive) {
      pendingRoots.clear();
      return;
    }

    const roots = Array.from(pendingRoots);
    pendingRoots.clear();

    // Disconnect while modifying the DOM so our edits do not re-trigger the observer.
    observer.disconnect();
    try {
      for (const root of roots) {
        applyBionicToRoot(root);
      }
    } finally {
      if (bionicActive && document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
  }

  const observer = new MutationObserver((mutations) => {
    if (!bionicActive) {
      return;
    }

    for (const mutation of mutations) {
      for (const added of mutation.addedNodes) {
        if (
          added.nodeType === Node.ELEMENT_NODE ||
          added.nodeType === Node.TEXT_NODE
        ) {
          pendingRoots.add(added);
        }
      }
    }

    if (pendingRoots.size > 0 && debounceTimer === null) {
      debounceTimer = setTimeout(flushPendingMutations, OBSERVER_DEBOUNCE_MS);
    }
  });

  function stopObserver() {
    observer.disconnect();
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    pendingRoots.clear();
  }

  function startObserver() {
    if (bionicActive && document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  function applySettings(rawSettings) {
    const safe = sanitizeSettings(rawSettings);
    currentSettings = safe;

    // Disconnect the observer while updating styles, overlay, or bionic spans.
    stopObserver();
    try {
      syncStyleElement(safe);
      syncTintOverlay(safe);

      if (safe.bionic && !bionicActive) {
        bionicActive = true;
        applyBionicToRoot(document.body);
      } else if (!safe.bionic && bionicActive) {
        restoreBionic();
        bionicActive = false;
      }
    } finally {
      startObserver();
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!sender || sender.id !== chrome.runtime.id) {
      return;
    }
    if (!message || message.type !== "DX_APPLY") {
      return;
    }

    applySettings(message.settings);
    sendResponse({ ok: true });
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync" || !changes.settings) {
      return;
    }
    applySettings(changes.settings.newValue);
  });

  async function init() {
    try {
      const data = await chrome.storage.sync.get("settings");
      applySettings(data.settings);
    } catch (err) {
      console.error("DyslexEase: could not load initial settings", err);
    }
  }

  init();
})();
