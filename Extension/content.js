if (
  !window.__ncapMessageListener ||
  !chrome?.runtime?.onMessage?.hasListener?.(window.__ncapMessageListener)
) {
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

  function startElementPicker() {
    if (typeof activePickerCleanup === "function") {
      activePickerCleanup(false);
    }

    return new Promise((resolve) => {
      const root = document.body || document.documentElement;
      const box = document.createElement("div");
      box.id = "ncap-picker-box";
      Object.assign(box.style, {
        position: "fixed",
        pointerEvents: "none",
        border: "2.5px solid #4F46E5",
        backgroundColor: "rgba(79, 70, 229, 0.14)",
        borderRadius: "4px",
        zIndex: "2147483645",
        display: "none",
      });

      const label = document.createElement("div");
      label.id = "ncap-picker-label";
      Object.assign(label.style, {
        position: "fixed",
        pointerEvents: "none",
        backgroundColor: "#312E81",
        color: "#FFFFFF",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "11px",
        fontWeight: "600",
        padding: "4px 8px",
        borderRadius: "6px",
        boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
        zIndex: "2147483647",
        maxWidth: "360px",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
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
        fontWeight: "600",
        padding: "10px 16px",
        borderRadius: "9999px",
        boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
        zIndex: "2147483647",
        display: "flex",
        alignItems: "center",
        gap: "10px",
      });
      banner.innerHTML =
        '<span>NCAP Element Picker: Hover & click any element to capture its selector</span><button id="ncap-picker-cancel" type="button" style="background:#4338CA;color:#fff;border:none;border-radius:9999px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer;">Cancel (Esc)</button>';

      root.appendChild(box);
      root.appendChild(label);
      root.appendChild(banner);

      let hoveredEl = null;
      let settled = false;

      const cleanup = () => {
        document.removeEventListener("mousemove", onMouseMove, true);
        document.removeEventListener("mousedown", onMouseDown, true);
        document.removeEventListener("click", onClick, true);
        document.removeEventListener("keydown", onKeyDown, true);
        box.remove();
        label.remove();
        banner.remove();
        activePickerCleanup = null;
      };

      const finish = (result) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      activePickerCleanup = (silent) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (!silent) {
          resolve({
            ok: false,
            cancelled: true,
            error: "Element selection cancelled.",
          });
        }
      };

      const isPickerUi = (target) =>
        target &&
        (target === banner ||
          banner.contains(target) ||
          target === box ||
          target === label);

      const onMouseMove = (e) => {
        if (isPickerUi(e.target)) {
          box.style.display = "none";
          label.style.display = "none";
          hoveredEl = null;
          return;
        }
        hoveredEl = e.target;
        const rect = e.target.getBoundingClientRect();
        box.style.display = "block";
        box.style.left = `${rect.left}px`;
        box.style.top = `${rect.top}px`;
        box.style.width = `${Math.max(rect.width, 4)}px`;
        box.style.height = `${Math.max(rect.height, 4)}px`;

        const sel = generateCssSelector(e.target);
        label.textContent = `${e.target.tagName.toLowerCase()} · ${sel}`;
        label.style.display = "block";
        label.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 370))}px`;
        label.style.top = `${rect.top >= 36 ? rect.top - 28 : Math.min(window.innerHeight - 32, rect.bottom + 6)}px`;
      };

      const onMouseDown = (e) => {
        if (isPickerUi(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
      };

      const onClick = (e) => {
        if (e.target?.id === "ncap-picker-cancel") {
          e.preventDefault();
          e.stopPropagation();
          finish({
            ok: false,
            cancelled: true,
            error: "Element selection cancelled.",
          });
          return;
        }
        if (isPickerUi(e.target)) return;

        e.preventDefault();
        e.stopPropagation();
        const targetEl = hoveredEl || e.target;
        const selector = generateCssSelector(targetEl);
        const textPreview = (targetEl.innerText || targetEl.textContent || "")
          .trim()
          .slice(0, 120);
        finish({
          ok: true,
          selector,
          tagName: targetEl.tagName,
          textPreview,
          pageUrl: window.location.href,
        });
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
        }
      };

      document.addEventListener("mousemove", onMouseMove, true);
      document.addEventListener("mousedown", onMouseDown, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("keydown", onKeyDown, true);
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

    if (action === "PICK_ELEMENT") {
      return await startElementPicker();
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
