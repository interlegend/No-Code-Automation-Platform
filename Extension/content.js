(() => {
var NCAP_CONTENT_VERSION = 6;
if (window.__ncapContentVersion !== NCAP_CONTENT_VERSION) {
  if (
    window.__ncapMessageListener &&
    chrome?.runtime?.onMessage?.hasListener?.(window.__ncapMessageListener)
  ) {
    chrome.runtime.onMessage.removeListener(window.__ncapMessageListener);
  }
  window.__ncapContentVersion = NCAP_CONTENT_VERSION;
  console.log("Final Form content script loaded (v" + NCAP_CONTENT_VERSION + ")!");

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
      const badgeTop =
        rect.top >= 36
          ? rect.top - 28
          : Math.min(window.innerHeight - 32, rect.bottom + 6);
      const badgeLeft = Math.max(
        8,
        Math.min(rect.left, Math.max(8, window.innerWidth - 290)),
      );
      Object.assign(badge.style, {
        position: "fixed",
        left: `${badgeLeft}px`,
        top: `${badgeTop}px`,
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

  function isElementVisible(el) {
    if (!el || typeof el.getBoundingClientRect !== "function") return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0"
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function getAuthPageMetadata() {
    const url = String(window.location.href || "");
    const title = String(document.title || "");
    const hasPasswordInput = Boolean(
      document.querySelector('input[type="password"]'),
    );
    const looksLikeLogin =
      hasPasswordInput &&
      /(\/login|\/signin|\/sign-in|\/auth|\/sso|\/oauth|sign in|log in|login|session expired)/i.test(
        `${url} ${title}`,
      );
    return {
      pageUrl: url,
      pageTitle: title,
      hasPasswordInput,
      looksLikeLogin,
    };
  }

  function safeQuerySelectorAll(selector) {
    try {
      return Array.from(document.querySelectorAll(selector));
    } catch {
      throw new Error(
        `Invalid CSS selector "${selector}". Use a valid CSS selector like "p", "h1", "#id", ".class", or "input[name='q']".`,
      );
    }
  }

  function pickBestElement(matches) {
    if (!matches || matches.length === 0) return null;
    return matches.find(isElementVisible) || matches[0];
  }

  function setNativeInputValue(element, value) {
    const tag = element.tagName?.toLowerCase();
    const proto =
      tag === "textarea"
        ? window.HTMLTextAreaElement?.prototype
        : tag === "select"
          ? window.HTMLSelectElement?.prototype
          : tag === "input"
            ? window.HTMLInputElement?.prototype
            : null;
    const descriptor = proto
      ? Object.getOwnPropertyDescriptor(proto, "value")
      : null;

    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }

    try {
      element.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          inputType: "insertText",
          data: value,
        }),
      );
    } catch {
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
  }

  async function waitForElement(selector, timeoutMs = 3500) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const matches = safeQuerySelectorAll(selector);
      const best = pickBestElement(matches);
      if (best) return best;
      await sleep(150);
    }
    return pickBestElement(safeQuerySelectorAll(selector));
  }

  async function waitForElements(selector, timeoutMs = 2500) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const list = safeQuerySelectorAll(selector);
      if (list.length > 0) return list;
      await sleep(150);
    }
    return safeQuerySelectorAll(selector);
  }

  function triggerElementClick(element) {
    if (typeof element.click === "function") {
      element.click();
      return;
    }
    element.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
      }),
    );
  }

  function generateCssSelector(el) {
    if (!el || el.nodeType !== 1) return "";
    const escapeCss =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape
        : (v) => String(v).replace(/([^\w-])/g, "\\$1");

    const isUnique = (sel) => {
      try {
        return document.querySelectorAll(sel).length === 1;
      } catch {
        return false;
      }
    };

    if (el.id) {
      const byId = `#${escapeCss(el.id)}`;
      if (isUnique(byId)) return byId;
    }

    const testId = el.getAttribute("data-testid");
    if (testId) {
      const byTestId = `[data-testid="${testId.replace(/"/g, '\\"')}"]`;
      if (isUnique(byTestId)) return byTestId;
    }

    const tag = el.tagName.toLowerCase();
    const nameAttr = el.getAttribute("name");
    if (nameAttr) {
      const byName = `${tag}[name="${nameAttr.replace(/"/g, '\\"')}"]`;
      if (isUnique(byName)) return byName;
    }

    const parts = [];
    let current = el;
    for (let depth = 0; current && current.nodeType === 1 && depth < 5; depth++) {
      const curTag = current.tagName.toLowerCase();
      if (curTag === "html" || curTag === "body") {
        parts.unshift(curTag);
        break;
      }

      if (current.id && depth > 0) {
        const idSel = `#${escapeCss(current.id)}`;
        if (isUnique(idSel)) {
          parts.unshift(idSel);
          const joined = parts.join(" > ");
          if (isUnique(joined)) return joined;
        }
      }

      const validClasses = Array.from(current.classList || [])
        .filter((c) => c && !c.startsWith("ncap-") && /^[a-zA-Z_-][\w-]*$/.test(c))
        .slice(0, 2);

      let segment = curTag;
      if (validClasses.length > 0) {
        const classCandidate = `${curTag}.${validClasses.map(escapeCss).join(".")}`;
        if (depth === 0 && isUnique(classCandidate)) {
          return classCandidate;
        }
        segment = classCandidate;
      }

      const parent = current.parentElement;
      if (parent) {
        const sameTagSiblings = Array.from(parent.children).filter(
          (child) => child.tagName === current.tagName,
        );
        if (sameTagSiblings.length > 1) {
          const idx = sameTagSiblings.indexOf(current) + 1;
          segment = `${segment}:nth-of-type(${idx})`;
        }
      }

      parts.unshift(segment);
      const joined = parts.join(" > ");
      if (isUnique(joined)) return joined;
      current = parent;
    }

    return parts.join(" > ") || tag;
  }

  let activePickerCleanup = null;

  function getElementRoleLabel(el) {
    if (!el || el.nodeType !== 1) return "ELEMENT";
    const tag = el.tagName.toLowerCase();
    const role = (el.getAttribute("role") || "").toLowerCase();
    if (tag === "table" || role === "table") return "TABLE";
    if (tag === "thead" || tag === "tbody" || tag === "tr") return "TABLE ROW";
    if (tag === "td" || tag === "th") return "CELL";
    if (tag === "input") {
      const t = (el.getAttribute("type") || "text").toLowerCase();
      if (t === "submit" || t === "button") return "BUTTON";
      return "INPUT";
    }
    if (tag === "textarea") return "TEXT AREA";
    if (tag === "select") return "DROPDOWN";
    if (tag === "button" || role === "button") return "BUTTON";
    if (tag === "a") return "LINK";
    if (/^h[1-6]$/.test(tag)) return "HEADING";
    if (tag === "img") return "IMAGE";
    if (el.children.length === 0) return "TEXT";
    return "BLOCK";
  }

  function getPickerColorForRole(roleLabel) {
    switch (roleLabel) {
      case "BUTTON":
      case "LINK":
        return "#2563EB";
      case "INPUT":
      case "TEXT AREA":
      case "DROPDOWN":
        return "#D97706";
      case "TABLE":
      case "TABLE ROW":
      case "CELL":
        return "#7C3AED";
      default:
        return "#059669";
    }
  }

  function getElementPreviewText(el) {
    if (!el) return "";
    const tag = el.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      return String(
        el.value ||
          el.getAttribute("placeholder") ||
          el.getAttribute("aria-label") ||
          el.getAttribute("name") ||
          "",
      )
        .trim()
        .slice(0, 80);
    }
    if (tag === "img") {
      return String(el.getAttribute("alt") || el.getAttribute("title") || "")
        .trim()
        .slice(0, 80);
    }
    return String(el.innerText || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 90);
  }

  function getVisualZoneCandidates(nodeType, extractionMode) {
    let selectors = [];
    if (nodeType === "click") {
      selectors = [
        "button",
        "a[href]",
        '[role="button"]',
        'input[type="submit"]',
        'input[type="button"]',
        "summary",
        "[onclick]",
      ];
    } else if (nodeType === "text") {
      selectors = [
        'input:not([type="hidden"]):not([type="submit"]):not([type="button"])',
        "textarea",
        "select",
        '[contenteditable="true"]',
      ];
    } else if (
      nodeType === "extract_data" &&
      String(extractionMode || "").toLowerCase().includes("table")
    ) {
      selectors = ["table", '[role="table"]', "tr"];
    } else {
      selectors = [
        "h1",
        "h2",
        "h3",
        "h4",
        "table",
        "button",
        "a[href]",
        "input:not([type='hidden'])",
        "textarea",
        "select",
        "td",
        "th",
        "p",
        "li",
        "[data-testid]",
        "[id]",
      ];
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxArea = vw * vh * 0.68;
    const seen = new Set();
    const results = [];

    for (const sel of selectors) {
      let list = [];
      try {
        list = Array.from(document.querySelectorAll(sel));
      } catch {
        continue;
      }
      for (const el of list) {
        if (seen.has(el)) continue;
        if (!el || el.nodeType !== 1) continue;
        if (el.id && el.id.startsWith("ncap-")) continue;
        if (!isElementVisible(el)) continue;

        const rect = el.getBoundingClientRect();
        if (rect.width < 12 || rect.height < 12) continue;
        if (rect.width * rect.height > maxArea) continue;
        if (
          rect.bottom < 0 ||
          rect.top > vh ||
          rect.right < 0 ||
          rect.left > vw
        ) {
          continue;
        }

        // For generic divs/spans matched by [id], ensure they have direct visible text or represent an atomic widget
        if (sel === "[id]") {
          const textLen = (el.innerText || "").trim().length;
          if (textLen === 0 || textLen > 240) continue;
        }

        seen.add(el);
        results.push({ el, rect });
        if (results.length >= 65) return results;
      }
    }
    return results;
  }

  function snapInteractiveTarget(el, nodeType) {
    if (!el || el.nodeType !== 1) return el;
    const tag = el.tagName.toLowerCase();
    // Snap SVG/path/icon child up to its interactive button/link/label
    if (
      tag === "svg" ||
      tag === "path" ||
      tag === "circle" ||
      tag === "rect" ||
      tag === "polygon" ||
      tag === "use" ||
      tag === "i" ||
      (nodeType === "click" && (tag === "span" || tag === "strong" || tag === "b"))
    ) {
      const closestInteractive = el.closest(
        'button, a[href], [role="button"], label, summary',
      );
      if (closestInteractive) return closestInteractive;
    }
    return el;
  }

  function startElementPicker(payload = {}) {
    if (typeof activePickerCleanup === "function") {
      activePickerCleanup(false);
    }

    const requestId = payload?.requestId ? String(payload.requestId) : "";
    const nodeType = String(payload?.nodeType || "").toLowerCase();
    const nodeTitle = String(payload?.nodeTitle || "").trim();
    const extractionMode = String(payload?.extractionMode || "").trim();

    return new Promise((resolve) => {
      const root = document.body || document.documentElement;
      if (!root) {
        resolve({ ok: false, error: "Page body is not ready yet." });
        return;
      }

      const zonesLayer = document.createElement("div");
      zonesLayer.id = "ncap-picker-zones";
      Object.assign(zonesLayer.style, {
        position: "fixed",
        inset: "0px",
        pointerEvents: "none",
        zIndex: "2147483643",
      });

      const parentBox = document.createElement("div");
      parentBox.id = "ncap-picker-parent-box";
      Object.assign(parentBox.style, {
        position: "fixed",
        pointerEvents: "none",
        border: "1.5px dashed #9333EA",
        borderRadius: "5px",
        backgroundColor: "rgba(147, 51, 234, 0.04)",
        zIndex: "2147483644",
        display: "none",
      });

      const box = document.createElement("div");
      box.id = "ncap-picker-box";
      Object.assign(box.style, {
        position: "fixed",
        pointerEvents: "none",
        border: "2.5px solid #4F46E5",
        backgroundColor: "rgba(79, 70, 229, 0.16)",
        boxShadow: "0 0 0 3px rgba(79, 70, 229, 0.25)",
        borderRadius: "6px",
        zIndex: "2147483645",
        display: "none",
      });

      const tooltip = document.createElement("div");
      tooltip.id = "ncap-picker-label";
      Object.assign(tooltip.style, {
        position: "fixed",
        pointerEvents: "none",
        backgroundColor: "#1E1B4B",
        color: "#FFFFFF",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "12px",
        padding: "8px 10px",
        borderRadius: "10px",
        boxShadow: "0 10px 25px rgba(0, 0, 0, 0.35)",
        border: "1px solid rgba(255,255,255,0.16)",
        zIndex: "2147483647",
        maxWidth: "360px",
        display: "none",
      });

      const banner = document.createElement("div");
      banner.id = "ncap-picker-banner";
      Object.assign(banner.style, {
        position: "fixed",
        top: "12px",
        left: "50%",
        transform: "translateX(-50%)",
        backgroundColor: "#1E1B4B",
        color: "#FFFFFF",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "13px",
        padding: "10px 14px",
        borderRadius: "16px",
        boxShadow: "0 12px 30px rgba(0, 0, 0, 0.35)",
        border: "1px solid rgba(165, 180, 252, 0.35)",
        zIndex: "2147483647",
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "10px",
        maxWidth: "92vw",
      });

      const modeBadgeText = nodeTitle
        ? `Picking for ${nodeTitle}${extractionMode ? ` (${extractionMode})` : ""}`
        : "NCAP Element Picker";

      banner.innerHTML = `
        <span style="background:#4338CA;color:#E0E7FF;font-size:11px;font-weight:700;padding:3px 8px;border-radius:9999px;white-space:nowrap;"></span>
        <span style="font-weight:500;font-size:12.5px;color:#F8FAFC;">Click any highlighted box to capture its selector</span>
        <button id="ncap-picker-zones-btn" type="button" style="background:#312E81;color:#E0E7FF;border:1px solid #6366F1;border-radius:9999px;padding:4px 10px;font-size:11.5px;font-weight:600;cursor:pointer;">Zones: On</button>
        <button id="ncap-picker-parent-btn" type="button" style="background:#312E81;color:#E0E7FF;border:1px solid #6366F1;border-radius:9999px;padding:4px 10px;font-size:11.5px;font-weight:600;cursor:pointer;">↑ Parent</button>
        <button id="ncap-picker-cancel" type="button" style="background:#DC2626;color:#fff;border:none;border-radius:9999px;padding:4px 11px;font-size:11.5px;font-weight:700;cursor:pointer;">Cancel (Esc)</button>
      `;
      banner.querySelector("span").textContent = modeBadgeText;

      root.appendChild(zonesLayer);
      root.appendChild(parentBox);
      root.appendChild(box);
      root.appendChild(tooltip);
      root.appendChild(banner);

      let showZones = true;
      let zonesFrameId = null;
      let selectedEl = null;
      let childHistory = [];
      let settled = false;

      const emitResult = (result) => {
        if (requestId) {
          try {
            chrome.runtime.sendMessage({
              type: "PICKER_RESULT",
              requestId,
              result,
            });
          } catch {
            // Ignore extension context disconnected errors
          }
        }
        resolve(result);
      };

      const renderZones = () => {
        zonesLayer.innerHTML = "";
        if (!showZones) return;
        const candidates = getVisualZoneCandidates(nodeType, extractionMode).slice(
          0,
          45,
        );
        const frag = document.createDocumentFragment();
        for (const { el, rect } of candidates) {
          const roleLabel = getElementRoleLabel(el);
          const color = getPickerColorForRole(roleLabel);

          const outline = document.createElement("div");
          Object.assign(outline.style, {
            position: "fixed",
            left: `${rect.left}px`,
            top: `${rect.top}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            border: `1.5px dashed ${color}`,
            backgroundColor: `${color}0D`,
            borderRadius: "4px",
            boxSizing: "border-box",
          });

          if (rect.width >= 42 && rect.height >= 18) {
            const chip = document.createElement("span");
            chip.textContent = roleLabel;
            Object.assign(chip.style, {
              position: "absolute",
              top: "0px",
              left: "0px",
              transform: "translateY(-100%)",
              backgroundColor: color,
              color: "#FFFFFF",
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontSize: "9px",
              fontWeight: "700",
              letterSpacing: "0.03em",
              padding: "1px 4px",
              borderRadius: "3px 3px 0 0",
              lineHeight: "1.2",
              opacity: "0.88",
            });
            outline.appendChild(chip);
          }

          frag.appendChild(outline);
        }
        zonesLayer.appendChild(frag);
      };

      const scheduleZoneRefresh = () => {
        if (zonesFrameId) cancelAnimationFrame(zonesFrameId);
        zonesFrameId = requestAnimationFrame(() => {
          zonesFrameId = null;
          renderZones();
          if (selectedEl) updateActiveHighlight(selectedEl);
        });
      };

      const updateActiveHighlight = (target) => {
        if (!target || target.nodeType !== 1 || !document.contains(target)) {
          box.style.display = "none";
          parentBox.style.display = "none";
          tooltip.style.display = "none";
          return;
        }

        const rect = target.getBoundingClientRect();
        box.style.display = "block";
        box.style.left = `${rect.left}px`;
        box.style.top = `${rect.top}px`;
        box.style.width = `${Math.max(rect.width, 6)}px`;
        box.style.height = `${Math.max(rect.height, 6)}px`;

        const parent = target.parentElement;
        if (
          parent &&
          parent !== document.body &&
          parent !== document.documentElement
        ) {
          const pRect = parent.getBoundingClientRect();
          parentBox.style.display = "block";
          parentBox.style.left = `${pRect.left - 2}px`;
          parentBox.style.top = `${pRect.top - 2}px`;
          parentBox.style.width = `${Math.max(pRect.width + 4, 8)}px`;
          parentBox.style.height = `${Math.max(pRect.height + 4, 8)}px`;
        } else {
          parentBox.style.display = "none";
        }

        const sel = generateCssSelector(target);
        let matchCount = 1;
        try {
          matchCount = document.querySelectorAll(sel).length;
        } catch {
          matchCount = 1;
        }
        const roleLabel = getElementRoleLabel(target);
        const roleColor = getPickerColorForRole(roleLabel);
        const preview = getElementPreviewText(target);
        const matchColor = matchCount === 1 ? "#10B981" : "#F59E0B";
        const matchText =
          matchCount === 1 ? "Unique match (1)" : `Matches ${matchCount} items`;

        tooltip.innerHTML = "";
        const topRow = document.createElement("div");
        Object.assign(topRow.style, {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          marginBottom: "4px",
        });

        const roleSpan = document.createElement("span");
        roleSpan.textContent = roleLabel;
        Object.assign(roleSpan.style, {
          backgroundColor: roleColor,
          color: "#FFFFFF",
          fontSize: "10px",
          fontWeight: "700",
          padding: "2px 6px",
          borderRadius: "4px",
        });

        const matchSpan = document.createElement("span");
        matchSpan.textContent = matchText;
        Object.assign(matchSpan.style, {
          color: matchColor,
          fontSize: "10.5px",
          fontWeight: "700",
        });

        topRow.appendChild(roleSpan);
        topRow.appendChild(matchSpan);
        tooltip.appendChild(topRow);

        if (preview) {
          const prevDiv = document.createElement("div");
          prevDiv.textContent = `"${preview}"`;
          Object.assign(prevDiv.style, {
            color: "#E2E8F0",
            fontSize: "11.5px",
            marginBottom: "4px",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          });
          tooltip.appendChild(prevDiv);
        }

        const selDiv = document.createElement("div");
        selDiv.textContent = sel;
        Object.assign(selDiv.style, {
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: "11px",
          color: "#A5B4FC",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        });
        tooltip.appendChild(selDiv);

        const hintDiv = document.createElement("div");
        hintDiv.textContent = "Click to capture · ↑ / P for parent container";
        Object.assign(hintDiv.style, {
          fontSize: "10px",
          color: "#94A3B8",
          marginTop: "4px",
        });
        tooltip.appendChild(hintDiv);

        tooltip.style.display = "block";
        const tipHeight = 76;
        const tipTop =
          rect.top >= tipHeight + 68
            ? rect.top - tipHeight - 8
            : Math.min(window.innerHeight - tipHeight - 12, rect.bottom + 8);
        const tipLeft = Math.max(
          8,
          Math.min(rect.left, window.innerWidth - 370),
        );
        tooltip.style.left = `${tipLeft}px`;
        tooltip.style.top = `${Math.max(62, tipTop)}px`;
      };

      const expandToParent = () => {
        if (!selectedEl) return;
        const nextParent = selectedEl.parentElement;
        if (
          nextParent &&
          nextParent !== document.body &&
          nextParent !== document.documentElement
        ) {
          childHistory.push(selectedEl);
          selectedEl = nextParent;
          updateActiveHighlight(selectedEl);
        }
      };

      const shrinkToChild = () => {
        if (childHistory.length === 0) return;
        selectedEl = childHistory.pop();
        updateActiveHighlight(selectedEl);
      };

      const cleanup = () => {
        if (zonesFrameId) cancelAnimationFrame(zonesFrameId);
        document.removeEventListener("mousemove", onMouseMove, true);
        document.removeEventListener("pointerdown", suppressPointer, true);
        document.removeEventListener("mousedown", suppressPointer, true);
        document.removeEventListener("mouseup", suppressPointer, true);
        document.removeEventListener("click", onClick, true);
        document.removeEventListener("submit", suppressPointer, true);
        document.removeEventListener("keydown", onKeyDown, true);
        window.removeEventListener("scroll", scheduleZoneRefresh, true);
        window.removeEventListener("resize", scheduleZoneRefresh, true);
        zonesLayer.remove();
        parentBox.remove();
        box.remove();
        tooltip.remove();
        banner.remove();
        activePickerCleanup = null;
      };

      const finish = (result) => {
        if (settled) return;
        settled = true;
        cleanup();
        emitResult(result);
      };

      activePickerCleanup = (silent) => {
        if (settled) return;
        settled = true;
        cleanup();
        const cancelResult = {
          ok: false,
          cancelled: true,
          error: "Element selection cancelled.",
        };
        if (!silent) {
          emitResult(cancelResult);
        } else {
          resolve(cancelResult);
        }
      };

      const isPickerUi = (target) =>
        target &&
        (target === banner ||
          banner.contains(target) ||
          target === zonesLayer ||
          target === parentBox ||
          target === box ||
          target === tooltip);

      const onMouseMove = (e) => {
        if (isPickerUi(e.target)) {
          return;
        }
        const snapped = snapInteractiveTarget(e.target, nodeType);
        if (snapped !== selectedEl) {
          childHistory = [];
          selectedEl = snapped;
          updateActiveHighlight(selectedEl);
        }
      };

      const suppressPointer = (e) => {
        if (isPickerUi(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
      };

      const onClick = (e) => {
        if (e.target?.closest?.("#ncap-picker-cancel")) {
          e.preventDefault();
          e.stopPropagation();
          finish({
            ok: false,
            cancelled: true,
            error: "Element selection cancelled.",
          });
          return;
        }
        const zonesBtn = e.target?.closest?.("#ncap-picker-zones-btn");
        if (zonesBtn) {
          e.preventDefault();
          e.stopPropagation();
          showZones = !showZones;
          zonesBtn.textContent = showZones ? "Zones: On" : "Zones: Off";
          renderZones();
          return;
        }
        if (e.target?.closest?.("#ncap-picker-parent-btn")) {
          e.preventDefault();
          e.stopPropagation();
          expandToParent();
          return;
        }
        if (isPickerUi(e.target)) return;

        e.preventDefault();
        e.stopPropagation();
        const targetEl =
          selectedEl || snapInteractiveTarget(e.target, nodeType);
        const selector = generateCssSelector(targetEl);
        const elementRole = getElementRoleLabel(targetEl);
        const textPreview = getElementPreviewText(targetEl);
        let matchCount = 1;
        try {
          matchCount = document.querySelectorAll(selector).length;
        } catch {
          matchCount = 1;
        }

        const capturedRect = targetEl.getBoundingClientRect();
        cleanup();
        showHighlightBox(
          capturedRect,
          "#059669",
          `✓ Captured ${elementRole}: ${selector}`,
        );
        settled = true;
        setTimeout(() => {
          emitResult({
            ok: true,
            selector,
            tagName: targetEl.tagName,
            elementRole,
            matchCount,
            textPreview,
            pageUrl: window.location.href,
            pageTitle: document.title || "",
          });
        }, 200);
      };

      const onKeyDown = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          finish({
            ok: false,
            cancelled: true,
            error: "Element selection cancelled.",
          });
          return;
        }
        if (e.key === "ArrowUp" || e.key === "p" || e.key === "P") {
          e.preventDefault();
          e.stopPropagation();
          expandToParent();
          return;
        }
        if (e.key === "ArrowDown" || e.key === "c" || e.key === "C") {
          e.preventDefault();
          e.stopPropagation();
          shrinkToChild();
        }
      };

      document.addEventListener("mousemove", onMouseMove, true);
      document.addEventListener("pointerdown", suppressPointer, true);
      document.addEventListener("mousedown", suppressPointer, true);
      document.addEventListener("mouseup", suppressPointer, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("submit", suppressPointer, true);
      document.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("scroll", scheduleZoneRefresh, true);
      window.addEventListener("resize", scheduleZoneRefresh, true);

      renderZones();
    });
  }

  async function handleContentAction(message) {
    const action = message?.action;
    const rawSelector = message?.payload?.selector;
    const selector =
      typeof rawSelector === "string" ? rawSelector.trim() : "";

    if (action === "GET_PAGE_TITLE") {
      return { ok: true, title: document.title };
    }

    if (action === "CANCEL_PICK_ELEMENT") {
      if (typeof activePickerCleanup === "function") {
        activePickerCleanup(true);
      }
      return { ok: true, cancelled: true };
    }

    if (action === "PICK_ELEMENT") {
      startElementPicker(message?.payload || {});
      return { ok: true, started: true };
    }

    if (!selector) {
      return { ok: false, error: "Element selector is required" };
    }

    if (action === "FIND_ELEMENT") {
      const matches = await waitForElements(selector, 2500);
      if (matches.length === 0) {
        const meta = getAuthPageMetadata();
        if (meta.looksLikeLogin) {
          return {
            ok: false,
            error: `SESSION_EXPIRED: Portal redirected to a login page (${meta.pageUrl}). Sign in manually in Chrome, then resume your schedule.`,
          };
        }
        return {
          ok: false,
          error: `Element not found for selector "${selector}" on ${window.location.href}`,
        };
      }

      const first = pickBestElement(matches);
      first.scrollIntoView({ behavior: "instant", block: "center" });
      const { rect } = await moveCursorToElement(first);
      showHighlightBox(
        rect,
        "#2563EB",
        `Found (${matches.length}): ${selector}`,
      );
      matches
        .filter((el) => el !== first && isElementVisible(el))
        .slice(0, 4)
        .forEach((el) => {
          showHighlightBox(el.getBoundingClientRect(), "#2563EB", null);
        });
      await sleep(300);

      return {
        ok: true,
        found: true,
        count: matches.length,
        selector,
        pageUrl: window.location.href,
        firstTag: first.tagName,
        firstText: (first.innerText || first.textContent || "")
          .trim()
          .slice(0, 200),
      };
    }

    const element = await waitForElement(selector, 3500);
    if (!element) {
      const meta = getAuthPageMetadata();
      if (meta.looksLikeLogin) {
        return {
          ok: false,
          error: `SESSION_EXPIRED: Portal redirected to a login page (${meta.pageUrl}). Sign in manually in Chrome, then resume your schedule.`,
        };
      }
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
        triggerElementClick(element);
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
      let targetInput = element;
      const tag = targetInput.tagName?.toLowerCase();
      if (
        tag !== "input" &&
        tag !== "textarea" &&
        tag !== "select" &&
        !targetInput.isContentEditable
      ) {
        const nested = targetInput.querySelector(
          'input, textarea, select, [contenteditable="true"]',
        );
        if (nested) {
          targetInput = nested;
        }
      }

      targetInput.scrollIntoView({ behavior: "instant", block: "center" });
      const { rect } = await moveCursorToElement(targetInput);
      showHighlightBox(rect, "#D97706", `Typing: "${text.slice(0, 25)}"`);
      targetInput.focus?.();
      if ("value" in targetInput) {
        setNativeInputValue(targetInput, text);
      } else {
        targetInput.textContent = text;
        targetInput.dispatchEvent(new Event("input", { bubbles: true }));
        targetInput.dispatchEvent(new Event("change", { bubbles: true }));
      }
      await sleep(250);
      return {
        ok: true,
        selector,
        tagName: targetInput.tagName,
        enteredText: text,
      };
    }

    if (action === "READ_TEXT") {
      element.scrollIntoView({ behavior: "instant", block: "center" });
      const tag = element.tagName?.toLowerCase();
      const rawText =
        tag === "input" || tag === "textarea" || tag === "select"
          ? (element.value ?? "")
          : element.innerText || element.textContent || "";
      const extracted = String(rawText).trim();
      const { rect } = await moveCursorToElement(element);
      showHighlightBox(
        rect,
        "#059669",
        `Read: "${extracted.slice(0, 28)}${extracted.length > 28 ? "..." : ""}"`,
      );
      await sleep(320);
      const authMeta = getAuthPageMetadata();
      return {
        ok: true,
        selector,
        tagName: element.tagName,
        text: extracted,
        ...authMeta,
      };
    }

    if (action === "EXTRACT_DATA") {
      const mode = message?.payload?.mode || "Single Text";
      const attributeName = String(message?.payload?.attributeName || "").trim();
      const firstRowHeader = message?.payload?.firstRowHeader !== false;

      if (mode === "Table (Structured Rows)") {
        const tableCandidate = await waitForElement(selector, 3500);
        if (!tableCandidate) {
          return {
            ok: false,
            error: `Table not found for selector "${selector}" on ${window.location.href}`,
          };
        }

        const tableEl =
          tableCandidate.tagName?.toLowerCase() === "table"
            ? tableCandidate
            : tableCandidate.closest("table") || tableCandidate;

        tableEl.scrollIntoView({ behavior: "instant", block: "center" });
        const { rect } = await moveCursorToElement(tableEl);

        const rowEls = Array.from(tableEl.querySelectorAll("tr"));
        if (rowEls.length === 0) {
          return {
            ok: true,
            mode,
            selector,
            table: [],
            rowCount: 0,
            headers: [],
          };
        }

        let headerRow =
          tableEl.querySelector("thead tr") || (firstRowHeader ? rowEls[0] : null);
        let headerCells = headerRow
          ? Array.from(headerRow.querySelectorAll("th, td"))
          : [];
        let headers = [];

        if (headerCells.length > 0) {
          headers = headerCells.map((cell, idx) => {
            const raw = (cell.innerText || cell.textContent || "").trim();
            const clean = raw
              .toLowerCase()
              .replace(/%/g, "pct")
              .replace(/[^a-z0-9]+/g, "_")
              .replace(/^_+|_+$/g, "");
            return clean || `column_${idx + 1}`;
          });
        }

        const dataRows =
          firstRowHeader && headerRow === rowEls[0]
            ? rowEls.slice(1)
            : rowEls.filter((r) => r !== headerRow);

        const tableData = [];
        for (let r = 0; r < dataRows.length; r++) {
          const cells = Array.from(dataRows[r].querySelectorAll("td, th"));
          if (cells.length === 0) continue;

          if (headers.length === 0) {
            headers = cells.map((_, idx) => `column_${idx + 1}`);
          }

          const rowObj = {};
          cells.forEach((cell, idx) => {
            const colKey = headers[idx] || `column_${idx + 1}`;
            const rawText = (cell.innerText || cell.textContent || "").trim();
            rowObj[colKey] = rawText;

            const numMatch = rawText.match(/^-?[\d,]+(\.\d+)?/);
            if (numMatch) {
              const parsedNum = parseFloat(numMatch[0].replace(/,/g, ""));
              if (!Number.isNaN(parsedNum)) {
                rowObj[`${colKey}_num`] = parsedNum;
              }
            }
          });
          tableData.push(rowObj);
        }

        showHighlightBox(rect, "#059669", `Extracted ${tableData.length} rows`);
        await sleep(300);

        return {
          ok: true,
          mode,
          selector,
          table: tableData,
          rowCount: tableData.length,
          headers,
          ...getAuthPageMetadata(),
        };
      }

      if (mode === "List (All Matches)") {
        const matches = await waitForElements(selector, 3500);
        if (matches.length === 0) {
          const meta = getAuthPageMetadata();
          if (meta.looksLikeLogin) {
            return {
              ok: false,
              error: `SESSION_EXPIRED: Portal redirected to a login page (${meta.pageUrl}). Sign in manually in Chrome, then resume your schedule.`,
            };
          }
          return {
            ok: false,
            error: `No elements found for list selector "${selector}" on ${window.location.href}`,
          };
        }

        const first = pickBestElement(matches);
        first.scrollIntoView({ behavior: "instant", block: "center" });
        const { rect } = await moveCursorToElement(first);

        const list = matches.map((el) => {
          const tag = el.tagName?.toLowerCase();
          const raw =
            tag === "input" || tag === "textarea" || tag === "select"
              ? (el.value ?? "")
              : el.innerText || el.textContent || "";
          return String(raw).trim();
        });

        showHighlightBox(rect, "#059669", `Extracted ${list.length} items`);
        await sleep(300);

        return {
          ok: true,
          mode,
          selector,
          list,
          count: list.length,
          ...getAuthPageMetadata(),
        };
      }

      if (mode === "Attribute") {
        if (!attributeName) {
          return {
            ok: false,
            error: "Attribute name is required for Attribute extraction",
          };
        }
        const element = await waitForElement(selector, 3500);
        if (!element) {
          return {
            ok: false,
            error: `Element not found for selector "${selector}" on ${window.location.href}`,
          };
        }

        element.scrollIntoView({ behavior: "instant", block: "center" });
        const { rect } = await moveCursorToElement(element);

        const attrValue =
          element.getAttribute(attributeName) || element[attributeName] || "";
        const valStr = String(attrValue).trim();

        showHighlightBox(
          rect,
          "#059669",
          `@${attributeName}: "${valStr.slice(0, 20)}"`,
        );
        await sleep(300);

        return {
          ok: true,
          mode,
          selector,
          attributeName,
          value: valStr,
          ...getAuthPageMetadata(),
        };
      }

      // Default: Single Text
      const element = await waitForElement(selector, 3500);
      if (!element) {
        const meta = getAuthPageMetadata();
        if (meta.looksLikeLogin) {
          return {
            ok: false,
            error: `SESSION_EXPIRED: Portal redirected to a login page (${meta.pageUrl}). Sign in manually in Chrome, then resume your schedule.`,
          };
        }
        return {
          ok: false,
          error: `Element not found for selector "${selector}" on ${window.location.href}`,
        };
      }

      element.scrollIntoView({ behavior: "instant", block: "center" });
      const { rect } = await moveCursorToElement(element);
      const tag = element.tagName?.toLowerCase();
      const rawText =
        tag === "input" || tag === "textarea" || tag === "select"
          ? (element.value ?? "")
          : element.innerText || element.textContent || "";
      const text = String(rawText).trim();

      showHighlightBox(rect, "#059669", `Text: "${text.slice(0, 25)}"`);
      await sleep(300);

      return {
        ok: true,
        mode: "Single Text",
        selector,
        text,
        ...getAuthPageMetadata(),
      };
    }

    return { ok: false, error: `Unsupported content action: ${action}` };
  }

  window.__ncapMessageListener = (message, sender, sendResponse) => {
    handleContentAction(message)
      .then((res) => sendResponse(res))
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err?.message || "DOM operation failed",
        });
      });

    return true;
  };

  chrome.runtime.onMessage.addListener(window.__ncapMessageListener);
}
})();
