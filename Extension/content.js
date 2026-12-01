if (!window.__ncapContentScriptLoaded) {
  window.__ncapContentScriptLoaded = true;
  console.log("Final Form content script loaded!");

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function ensureVisualStyles() {
    if (document.getElementById("ncap-visual-styles")) return;
    const style = document.createElement("style");
    style.id = "ncap-visual-styles";
    style.textContent = `
      @keyframes ncap-ripple {
        0% {
          transform: translate(-50%, -50%) scale(0.3);
          opacity: 0.9;
        }
        100% {
          transform: translate(-50%, -50%) scale(2.4);
          opacity: 0;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  let cursorHideTimer = null;

  function getOrCreateCursor() {
    ensureVisualStyles();
    let cursor = document.getElementById("ncap-virtual-cursor");
    if (!cursor) {
      cursor = document.createElement("div");
      cursor.id = "ncap-virtual-cursor";
      Object.assign(cursor.style, {
        position: "fixed",
        left: "0px",
        top: "0px",
        width: "24px",
        height: "24px",
        pointerEvents: "none",
        zIndex: "2147483647",
        transform: `translate(${Math.round(window.innerWidth / 2)}px, ${Math.round(window.innerHeight / 3)}px)`,
        transition:
          "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease",
        opacity: "0",
        filter: "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35))",
      });
      cursor.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M4 2L20 12L12.5 13.8L9.5 21L4 2Z" fill="#4F46E5" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>
      `;
      (document.body || document.documentElement).appendChild(cursor);
    }
    if (cursorHideTimer) {
      clearTimeout(cursorHideTimer);
      cursorHideTimer = null;
    }
    return cursor;
  }

  async function moveCursorToElement(element) {
    const cursor = getOrCreateCursor();
    const rect = element.getBoundingClientRect();
    const targetX = Math.round(rect.left + rect.width / 2);
    const targetY = Math.round(rect.top + rect.height / 2);

    cursor.style.opacity = "1";
    // Force layout flush so opacity and transform animate smoothly
    void cursor.offsetWidth;
    cursor.style.transform = `translate(${targetX}px, ${targetY}px)`;

    await sleep(340);

    cursorHideTimer = setTimeout(() => {
      cursor.style.opacity = "0";
    }, 2500);

    return { rect, targetX, targetY };
  }

  function showHighlightBox(rect, color, labelText) {
    const root = document.body || document.documentElement;
    const box = document.createElement("div");
    Object.assign(box.style, {
      position: "fixed",
      left: `${rect.left - 3}px`,
      top: `${rect.top - 3}px`,
      width: `${Math.max(rect.width + 6, 12)}px`,
      height: `${Math.max(rect.height + 6, 12)}px`,
      border: `2.5px solid ${color}`,
      borderRadius: "6px",
      backgroundColor: `${color}1A`,
      boxShadow: `0 0 0 3px ${color}33`,
      pointerEvents: "none",
      zIndex: "2147483646",
      transition: "opacity 250ms ease",
      opacity: "1",
    });
    root.appendChild(box);

    let badge = null;
    if (labelText) {
      badge = document.createElement("div");
      badge.textContent = labelText;
      Object.assign(badge.style, {
        position: "fixed",
        left: `${Math.max(8, rect.left)}px`,
        top: `${Math.max(8, rect.top - 28)}px`,
        backgroundColor: color,
        color: "#FFFFFF",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "12px",
        fontWeight: "600",
        padding: "3px 8px",
        borderRadius: "6px",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
        pointerEvents: "none",
        zIndex: "2147483647",
        maxWidth: "280px",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        transition: "opacity 250ms ease",
        opacity: "1",
      });
      root.appendChild(badge);
    }

    setTimeout(() => {
      box.style.opacity = "0";
      if (badge) badge.style.opacity = "0";
      setTimeout(() => {
        box.remove();
        if (badge) badge.remove();
      }, 260);
    }, 950);
  }

  function showClickRipple(x, y, color = "#4F46E5") {
    ensureVisualStyles();
    const ripple = document.createElement("div");
    Object.assign(ripple.style, {
      position: "fixed",
      left: `${x}px`,
      top: `${y}px`,
      width: "26px",
      height: "26px",
      borderRadius: "9999px",
      border: `3px solid ${color}`,
      backgroundColor: `${color}33`,
      pointerEvents: "none",
      zIndex: "2147483647",
      animation: "ncap-ripple 450ms ease-out forwards",
    });
    (document.body || document.documentElement).appendChild(ripple);
    setTimeout(() => ripple.remove(), 480);
  }

  function setNativeInputValue(element, value) {
    const tag = element.tagName?.toLowerCase();
    const proto =
      tag === "textarea"
        ? window.HTMLTextAreaElement?.prototype
        : window.HTMLInputElement?.prototype;
    const descriptor = proto
      ? Object.getOwnPropertyDescriptor(proto, "value")
      : null;

    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }

    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function waitForElement(selector, timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const el = document.querySelector(selector);
      if (el) return el;
      await sleep(150);
    }
    return document.querySelector(selector);
  }

  async function waitForElements(selector, timeoutMs = 2000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const list = document.querySelectorAll(selector);
      if (list.length > 0) return list;
      await sleep(150);
    }
    return document.querySelectorAll(selector);
  }

  async function handleContentAction(message) {
    const action = message?.action;
    const selector = message?.payload?.selector;

    if (action === "GET_PAGE_TITLE") {
      return { ok: true, title: document.title };
    }

    if (!selector || typeof selector !== "string") {
      return { ok: false, error: "Element selector is required" };
    }

    if (action === "FIND_ELEMENT") {
      const matches = await waitForElements(selector, 2000);
      const first = matches[0] || null;
      if (first) {
        first.scrollIntoView({ behavior: "instant", block: "center" });
        const { rect } = await moveCursorToElement(first);
        showHighlightBox(
          rect,
          "#2563EB",
          `Found (${matches.length}): ${selector}`,
        );
        Array.from(matches)
          .slice(1, 5)
          .forEach((el) => {
            showHighlightBox(el.getBoundingClientRect(), "#2563EB", null);
          });
        await sleep(300);
      }
      return {
        ok: true,
        found: matches.length > 0,
        count: matches.length,
        selector,
        pageUrl: window.location.href,
        firstTag: first ? first.tagName : null,
        firstText: first
          ? (first.innerText || first.textContent || "").trim().slice(0, 200)
          : null,
      };
    }

    const element = await waitForElement(selector, 3000);
    if (!element) {
      return {
        ok: false,
        error: `Element not found for selector "${selector}" on ${window.location.href}`,
      };
    }

    if (action === "CLICK_ELEMENT") {
      element.scrollIntoView({ behavior: "instant", block: "center" });
      const { rect, targetX, targetY } = await moveCursorToElement(element);
      showHighlightBox(rect, "#4F46E5", `Clicking: ${selector}`);
      showClickRipple(targetX, targetY, "#4F46E5");
      await sleep(220);

      const textPreview = (element.innerText || element.textContent || "")
        .trim()
        .slice(0, 200);
      // Trigger click right after sendResponse flushes so link navigations never drop the message channel
      setTimeout(() => {
        element.click();
      }, 30);
      return {
        ok: true,
        selector,
        tagName: element.tagName,
        text: textPreview,
      };
    }

    if (action === "ENTER_TEXT") {
      const text = String(message?.payload?.text ?? "");
      element.scrollIntoView({ behavior: "instant", block: "center" });
      const { rect } = await moveCursorToElement(element);
      showHighlightBox(rect, "#D97706", `Typing: "${text.slice(0, 25)}"`);
      element.focus();
      if ("value" in element) {
        setNativeInputValue(element, text);
      } else {
        element.textContent = text;
        element.dispatchEvent(new Event("input", { bubbles: true }));
      }
      await sleep(250);
      return {
        ok: true,
        selector,
        tagName: element.tagName,
        enteredText: text,
      };
    }

    if (action === "READ_TEXT") {
      element.scrollIntoView({ behavior: "instant", block: "center" });
      const extracted = (
        element.innerText ||
        element.textContent ||
        ("value" in element ? String(element.value) : "")
      ).trim();
      const { rect } = await moveCursorToElement(element);
      showHighlightBox(
        rect,
        "#059669",
        `Read: "${extracted.slice(0, 28)}${extracted.length > 28 ? "..." : ""}"`,
      );
      await sleep(320);
      return {
        ok: true,
        selector,
        tagName: element.tagName,
        text: extracted,
      };
    }

    return { ok: false, error: `Unsupported content action: ${action}` };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handleContentAction(message)
      .then((res) => sendResponse(res))
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err?.message || "DOM operation failed",
        });
      });

    return true;
  });
}
