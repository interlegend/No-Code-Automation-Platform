if (!window.__ncapContentScriptLoaded) {
  window.__ncapContentScriptLoaded = true;
  console.log("Final Form content script loaded!");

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

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
      const action = message?.action;
      const selector = message?.payload?.selector;

      if (action === "GET_PAGE_TITLE") {
        sendResponse({ ok: true, title: document.title });
        return;
      }

      if (!selector || typeof selector !== "string") {
        sendResponse({ ok: false, error: "Element selector is required" });
        return;
      }

      if (action === "FIND_ELEMENT") {
        const matches = document.querySelectorAll(selector);
        const first = matches[0] || null;
        sendResponse({
          ok: true,
          found: matches.length > 0,
          count: matches.length,
          selector,
          firstTag: first ? first.tagName : null,
          firstText: first
            ? (first.innerText || first.textContent || "").trim().slice(0, 200)
            : null,
        });
        return;
      }

      const element = document.querySelector(selector);
      if (!element) {
        sendResponse({
          ok: false,
          error: `Element not found for selector: ${selector}`,
        });
        return;
      }

      if (action === "CLICK_ELEMENT") {
        element.scrollIntoView({ behavior: "instant", block: "center" });
        element.click();
        sendResponse({
          ok: true,
          selector,
          tagName: element.tagName,
          text: (element.innerText || element.textContent || "")
            .trim()
            .slice(0, 200),
        });
        return;
      }

      if (action === "ENTER_TEXT") {
        const text = message?.payload?.text ?? "";
        element.scrollIntoView({ behavior: "instant", block: "center" });
        element.focus();
        if ("value" in element) {
          setNativeInputValue(element, String(text));
        } else {
          element.textContent = String(text);
          element.dispatchEvent(new Event("input", { bubbles: true }));
        }
        sendResponse({
          ok: true,
          selector,
          tagName: element.tagName,
          enteredText: String(text),
        });
        return;
      }

      if (action === "READ_TEXT") {
        const extracted =
          element.innerText ||
          element.textContent ||
          ("value" in element ? String(element.value) : "");
        sendResponse({
          ok: true,
          selector,
          tagName: element.tagName,
          text: extracted.trim(),
        });
        return;
      }

      sendResponse({ ok: false, error: `Unsupported content action: ${action}` });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err?.message || "DOM operation failed",
      });
    }
  });
}
