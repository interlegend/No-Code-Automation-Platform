console.log("Final Form page bridge content script loaded!");

function sendRuntimeMessageSafe(payload, callback) {
  try {
    if (!chrome?.runtime?.id || typeof chrome.runtime.sendMessage !== "function") {
      callback(null, "Extension context invalidated. Refresh this NCAP page once after reloading the Chrome extension.");
      return;
    }
    chrome.runtime.sendMessage(payload, (res) => {
      if (chrome.runtime.lastError) {
        callback(null, chrome.runtime.lastError.message);
        return;
      }
      callback(res, null);
    });
  } catch (err) {
    callback(
      null,
      err?.message ||
        "Extension context invalidated. Refresh this NCAP page once after reloading the Chrome extension.",
    );
  }
}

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
    sendRuntimeMessageSafe(
      {
        type: "SYNC_EXTENSION_CONFIG",
        config: event.data.config || {},
      },
      (res, errMsg) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "EXTENSION_CONFIG_SYNCED",
            requestId: event.data.requestId,
            ok: Boolean(!errMsg && res?.ok),
            alarmCount: res?.alarmCount || 0,
            error: errMsg || res?.error || null,
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "CLEAR_EXTENSION_CONFIG") {
    sendRuntimeMessageSafe({ type: "CLEAR_EXTENSION_CONFIG" }, (_res, errMsg) => {
      window.postMessage(
        {
          source: "NCAP_EXTENSION",
          type: "EXTENSION_CONFIG_CLEARED",
          requestId: event.data.requestId,
          ok: !errMsg,
        },
        window.location.origin,
      );
    });
    return;
  }

  if (event.data.type === "LIST_TABS") {
    sendRuntimeMessageSafe({ type: "LIST_TABS" }, (res, errMsg) => {
      window.postMessage(
        {
          source: "NCAP_EXTENSION",
          type: "TABS_LISTED",
          requestId: event.data.requestId,
          result: errMsg
            ? { ok: false, tabs: [], error: errMsg }
            : res || { ok: false, tabs: [], error: "Could not list tabs" },
        },
        window.location.origin,
      );
    });
    return;
  }

  if (event.data.type === "START_PICK_ELEMENT") {
    sendRuntimeMessageSafe(
      {
        type: "START_PICK_ELEMENT",
        requestId: event.data.requestId,
        options: event.data.options || {},
      },
      (res, errMsg) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "ELEMENT_PICK_STARTED",
            requestId: event.data.requestId,
            result: errMsg
              ? { ok: false, error: errMsg }
              : res || { ok: false, error: "Could not start element picker" },
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "GET_PICKER_RESULT") {
    sendRuntimeMessageSafe(
      {
        type: "GET_PICKER_RESULT",
        requestId: event.data.requestId,
      },
      (res, errMsg) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "PICKER_RESULT_STATUS",
            requestId: event.data.requestId,
            result: errMsg
              ? { ok: false, done: true, result: { ok: false, error: errMsg } }
              : res || { ok: false, done: false },
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "CANCEL_PICK_ELEMENT") {
    sendRuntimeMessageSafe(
      {
        type: "CANCEL_PICK_ELEMENT",
        requestId: event.data.requestId,
      },
      (res, errMsg) => {
        window.postMessage(
          {
            source: "NCAP_EXTENSION",
            type: "ELEMENT_PICK_CANCELLED",
            requestId: event.data.requestId,
            result: errMsg
              ? { ok: false, error: errMsg }
              : res || { ok: true, cancelled: true },
          },
          window.location.origin,
        );
      },
    );
    return;
  }

  if (event.data.type === "EXECUTE_BROWSER_COMMAND") {
    const command = event.data.command;

    sendRuntimeMessageSafe(
      { type: "EXECUTE_BROWSER_COMMAND", command },
      (report, errMsg) => {
        if (errMsg) {
          window.postMessage(
            {
              source: "NCAP_EXTENSION",
              type: "BROWSER_COMMAND_RESULT",
              report: {
                commandId: command?.id,
                status: "error",
                result: null,
                error: errMsg,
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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PICKER_RESULT_PUSH") {
    window.postMessage(
      {
        source: "NCAP_EXTENSION",
        type: "ELEMENT_PICKED",
        requestId: message.requestId,
        result: message.result || { ok: false, error: "Element picker failed" },
      },
      window.location.origin,
    );
    sendResponse({ ok: true });
    return true;
  }
});

