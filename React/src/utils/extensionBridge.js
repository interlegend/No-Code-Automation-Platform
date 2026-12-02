import { apiFetch } from "./apiClient.js";

export function pingExtensionBridge(timeoutMs = 400) {
  return new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", handleMessage);
      resolve(false);
    }, timeoutMs);

    function handleMessage(event) {
      if (event.source !== window) return;
      if (
        event.data?.source === "NCAP_EXTENSION" &&
        event.data?.type === "PONG_BRIDGE"
      ) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", handleMessage);
        resolve(true);
      }
    }

    window.addEventListener("message", handleMessage);
    window.postMessage(
      { source: "NCAP_APP", type: "PING_BRIDGE" },
      window.location.origin,
    );
  });
}

function executeViaExtension(command, timeoutMs = 45000) {
  return new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", handleMessage);
      resolve({
        commandId: command.id,
        status: "error",
        result: null,
        error: "Chrome extension timed out responding to command.",
      });
    }, timeoutMs);

    function handleMessage(event) {
      if (event.source !== window) return;
      if (
        event.data?.source === "NCAP_EXTENSION" &&
        event.data?.type === "BROWSER_COMMAND_RESULT" &&
        event.data?.report?.commandId === command.id
      ) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", handleMessage);
        resolve(event.data.report);
      }
    }

    window.addEventListener("message", handleMessage);
    window.postMessage(
      { source: "NCAP_APP", type: "EXECUTE_BROWSER_COMMAND", command },
      window.location.origin,
    );
  });
}

export async function startExtensionRelay() {
  const connected = await pingExtensionBridge();
  if (!connected) {
    console.info("Final Form Bridge extension not detected on this tab.");
    return { connected: false, stop: () => {} };
  }

  console.info("Final Form Bridge extension connected via page relay.");
  let stopped = false;

  const pollLoop = async () => {
    while (!stopped) {
      try {
        const res = await fetch("/browser/commands/next", {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.command) {
            const report = await executeViaExtension(data.command);
            await fetch(`/browser/commands/${data.command.id}/result`, {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type": "application/json",
                "X-Requested-With": "NCAP",
              },
              body: JSON.stringify(report),
            });
            continue;
          }
        }
      } catch (err) {
        console.error("Extension relay poll error:", err);
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  };

  pollLoop();

  return {
    connected: true,
    stop: () => {
      stopped = true;
    },
  };
}

export async function syncExtensionScheduler() {
  const extensionDetected = await pingExtensionBridge(400);
  if (!extensionDetected) {
    return { extensionDetected: false, synced: false, alarmCount: 0 };
  }

  const [tokenRes, schedulesRes] = await Promise.all([
    apiFetch("/api/auth/extension-token", { method: "POST" }),
    apiFetch("/api/schedules"),
  ]);

  if (!tokenRes.ok || !schedulesRes.ok) {
    return {
      extensionDetected: true,
      synced: false,
      alarmCount: 0,
      error: "Failed to authorize or load schedules for Chrome Extension sync.",
    };
  }

  const tokenData = await tokenRes.json().catch(() => ({}));
  const schedulesData = await schedulesRes.json().catch(() => ({}));
  const requestId = `sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return await new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", handleMessage);
      resolve({
        extensionDetected: true,
        synced: false,
        alarmCount: 0,
        error:
          "Extension did not confirm schedule sync. Reload the unpacked extension in chrome://extensions to enable background alarms.",
      });
    }, 1500);

    function handleMessage(event) {
      if (event.source !== window) return;
      if (
        event.data?.source === "NCAP_EXTENSION" &&
        event.data?.type === "EXTENSION_CONFIG_SYNCED" &&
        event.data?.requestId === requestId
      ) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", handleMessage);
        resolve({
          extensionDetected: true,
          synced: Boolean(event.data.ok),
          alarmCount: event.data.alarmCount || 0,
          error: event.data.error || null,
        });
      }
    }

    window.addEventListener("message", handleMessage);
    window.postMessage(
      {
        source: "NCAP_APP",
        type: "SYNC_EXTENSION_CONFIG",
        requestId,
        config: {
          apiBaseUrl: window.location.origin,
          token: tokenData.token,
          schedules: schedulesData.schedules || [],
        },
      },
      window.location.origin,
    );
  });
}

export async function clearExtensionScheduler() {
  const extensionDetected = await pingExtensionBridge(250);
  if (!extensionDetected) return { ok: false };

  const requestId = `clear_${Date.now()}`;
  return await new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", handleMessage);
      resolve({ ok: false });
    }, 500);

    function handleMessage(event) {
      if (event.source !== window) return;
      if (
        event.data?.source === "NCAP_EXTENSION" &&
        event.data?.type === "EXTENSION_CONFIG_CLEARED" &&
        event.data?.requestId === requestId
      ) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", handleMessage);
        resolve({ ok: Boolean(event.data.ok) });
      }
    }

    window.addEventListener("message", handleMessage);
    window.postMessage(
      {
        source: "NCAP_APP",
        type: "CLEAR_EXTENSION_CONFIG",
        requestId,
      },
      window.location.origin,
    );
  });
}

export async function listEligibleTabs(timeoutMs = 1200) {
  const extensionDetected = await pingExtensionBridge(400);
  if (!extensionDetected) {
    return {
      ok: false,
      extensionDetected: false,
      tabs: [],
      error:
        "Final Form Bridge Chrome Extension was not detected. Enable or reload the unpacked extension in chrome://extensions and refresh this page.",
    };
  }

  const requestId = `tabs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return await new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", handleMessage);
      resolve({
        ok: false,
        extensionDetected: true,
        tabs: [],
        error:
          "Extension did not respond to tab list request. Reload the unpacked extension (v1.2.1) in chrome://extensions and refresh this page.",
      });
    }, timeoutMs);

    function handleMessage(event) {
      if (event.source !== window) return;
      if (
        event.data?.source === "NCAP_EXTENSION" &&
        event.data?.type === "TABS_LISTED" &&
        event.data?.requestId === requestId
      ) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", handleMessage);
        const result = event.data.result || {};
        resolve({
          ok: Boolean(result.ok),
          extensionDetected: true,
          tabs: Array.isArray(result.tabs) ? result.tabs : [],
          error: result.error || null,
        });
      }
    }

    window.addEventListener("message", handleMessage);
    window.postMessage(
      {
        source: "NCAP_APP",
        type: "LIST_TABS",
        requestId,
      },
      window.location.origin,
    );
  });
}

export function startElementPickerSession(options = {}, startTimeoutMs = 4500) {
  const requestId = `pick_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let settled = false;
  let pollInterval = null;
  let startTimer = null;
  let maxTimer = null;
  let messageHandler = null;
  let resolvePromise = null;

  const cleanup = () => {
    if (startTimer) {
      clearTimeout(startTimer);
      startTimer = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
    if (messageHandler) {
      window.removeEventListener("message", messageHandler);
      messageHandler = null;
    }
  };

  const finish = (result) => {
    if (settled) return;
    settled = true;
    cleanup();
    resolvePromise?.(result);
  };

  const cancel = () => {
    if (settled) return;
    try {
      window.postMessage(
        {
          source: "NCAP_APP",
          type: "CANCEL_PICK_ELEMENT",
          requestId,
        },
        window.location.origin,
      );
    } catch {
      // ignore postMessage failures
    }
    finish({
      ok: false,
      cancelled: true,
      error: "Element selection stopped.",
    });
  };

  const promise = new Promise((resolve) => {
    resolvePromise = resolve;

    pingExtensionBridge(400).then((extensionDetected) => {
      if (settled) return;
      if (!extensionDetected) {
        finish({
          ok: false,
          error:
            "Final Form Bridge Chrome Extension was not detected. Enable or reload the unpacked extension (v1.2.1) in chrome://extensions and refresh this page.",
        });
        return;
      }

      let started = false;

      startTimer = setTimeout(() => {
        if (!started && !settled) {
          finish({
            ok: false,
            error:
              "Extension did not respond to picker start. Reload the unpacked extension (v1.2.1) in chrome://extensions and refresh this page.",
          });
        }
      }, startTimeoutMs);

      maxTimer = setTimeout(() => {
        cancel();
      }, 180000);

      messageHandler = (event) => {
        if (event.source !== window || settled) return;
        const data = event.data;
        if (!data || data.source !== "NCAP_EXTENSION" || data.requestId !== requestId) {
          return;
        }

        if (data.type === "ELEMENT_PICK_STARTED") {
          if (startTimer) {
            clearTimeout(startTimer);
            startTimer = null;
          }
          const startRes = data.result || {};
          if (!startRes.ok) {
            finish({
              ok: false,
              error: startRes.error || "Could not start element picker on that Chrome tab.",
            });
            return;
          }
          started = true;
          pollInterval = setInterval(() => {
            if (settled) return;
            window.postMessage(
              {
                source: "NCAP_APP",
                type: "GET_PICKER_RESULT",
                requestId,
              },
              window.location.origin,
            );
          }, 400);
          return;
        }

        if (data.type === "PICKER_RESULT_STATUS") {
          const statusRes = data.result || {};
          if (statusRes.done && statusRes.result) {
            finish(statusRes.result);
          }
          return;
        }

        if (data.type === "ELEMENT_PICKED") {
          finish(data.result || { ok: false, error: "Element picker failed." });
        }
      };

      window.addEventListener("message", messageHandler);
      window.postMessage(
        {
          source: "NCAP_APP",
          type: "START_PICK_ELEMENT",
          requestId,
          options,
        },
        window.location.origin,
      );
    });
  });

  return { requestId, promise, cancel };
}

