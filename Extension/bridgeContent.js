console.log("Final Form page bridge content script loaded!");

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.source !== "NCAP_APP") return;

  if (event.data.type === "PING_BRIDGE") {
    window.postMessage(
      { source: "NCAP_EXTENSION", type: "PONG_BRIDGE" },
      window.location.origin,
    );
    return;
  }

  if (event.data.type === "SYNC_EXTENSION_CONFIG") {
    chrome.runtime.sendMessage(
      {
        type: "SYNC_EXTENSION_CONFIG",
        config: event.data.config || {},
      },
      (res) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "EXTENSION_CONFIG_SYNCED",
            requestId: event.data.requestId,
            ok: Boolean(!chrome.runtime.lastError && res?.ok),
            alarmCount: res?.alarmCount || 0,
            error: chrome.runtime.lastError?.message || res?.error || null,
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "CLEAR_EXTENSION_CONFIG") {
    chrome.runtime.sendMessage({ type: "CLEAR_EXTENSION_CONFIG" }, () => {
      window.postMessage(
        {
          source: "NCAP_EXTENSION",
          type: "EXTENSION_CONFIG_CLEARED",
          requestId: event.data.requestId,
          ok: !chrome.runtime.lastError,
        },
        window.location.origin,
      );
    });
    return;
  }

  if (event.data.type === "LIST_TABS") {
    chrome.runtime.sendMessage({ type: "LIST_TABS" }, (res) => {
      window.postMessage(
        {
          source: "NCAP_EXTENSION",
          type: "TABS_LISTED",
          requestId: event.data.requestId,
          result: chrome.runtime.lastError
            ? { ok: false, tabs: [], error: chrome.runtime.lastError.message }
            : res || { ok: false, tabs: [], error: "Could not list tabs" },
        },
        window.location.origin,
      );
    });
    return;
  }

  if (event.data.type === "FOCUS_TAB") {
    chrome.runtime.sendMessage(
      { type: "FOCUS_TAB", tabId: event.data.tabId },
      (res) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "TAB_FOCUSED",
            requestId: event.data.requestId,
            result: chrome.runtime.lastError
              ? { ok: false, error: chrome.runtime.lastError.message }
              : res || { ok: false, error: "Could not focus tab" },
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "PICK_ELEMENT") {
    chrome.runtime.sendMessage(
      {
        type: "PICK_ELEMENT",
        options: event.data.options || {},
      },
      (res) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "ELEMENT_PICKED",
            requestId: event.data.requestId,
            result: chrome.runtime.lastError
              ? { ok: false, error: chrome.runtime.lastError.message }
              : res || { ok: false, error: "Element picker failed" },
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "EXECUTE_BROWSER_COMMAND") {
    const command = event.data.command;

    chrome.runtime.sendMessage(
      { type: "EXECUTE_BROWSER_COMMAND", command },
      (report) => {
        if (chrome.runtime.lastError) {
          window.postMessage(
            {
              source: "NCAP_EXTENSION",
              type: "BROWSER_COMMAND_RESULT",
              report: {
                commandId: command?.id,
                status: "error",
                result: null,
                error: chrome.runtime.lastError.message,
              },
            },
            window.location.origin,
          );
          return;
        }

        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "BROWSER_COMMAND_RESULT",
            report,
          },
          window.location.origin,
        );
      },
    );
  }
});
