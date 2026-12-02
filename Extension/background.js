console.log("Final Form Bridge initialized!");

const SCHEDULE_ALARM_PREFIX = "ncap_schedule_";
const STORAGE_KEY_CONFIG = "ncap_scheduler_config";
let activeBackgroundPollCount = 0;

chrome.runtime.onInstalled.addListener(() => {
  console.log("Final Form Bridge successfully installed!");
  refreshSchedulesFromBackend().catch((err) =>
    console.warn("Initial schedule sync skipped:", err?.message),
  );
});

chrome.runtime.onStartup.addListener(() => {
  refreshSchedulesFromBackend().catch((err) =>
    console.warn("Startup schedule sync skipped:", err?.message),
  );
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isAppOrRestrictedUrl(url = "") {
  return (
    !url ||
    url.startsWith("chrome://") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.includes("aistudio.google.com") ||
    url.includes("ais-dev-") ||
    url.includes("ais-pre-") ||
    /^https?:\/\/(localhost|127\.0\.0\.1):(3000|3001|5173)(\/|$)/i.test(url)
  );
}

function waitForTabComplete(tabId, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let settled = false;

    const isReady = (tab) =>
      Boolean(
        tab &&
          tab.status === "complete" &&
          tab.url &&
          tab.url !== "about:blank",
      );

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    };

    const timer = setTimeout(finish, timeoutMs);

    function onUpdated(updatedTabId, changeInfo, tab) {
      if (updatedTabId === tabId && changeInfo.status === "complete" && isReady(tab)) {
        finish();
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);

    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError || !tab || isReady(tab)) {
        finish();
      }
    });
  });
}

async function resolveTargetTab(tabId) {
  if (tabId != null) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab) return tab;
    } catch {
      // Fall back to querying active tabs if stored tabId was closed
    }
  }

  const tabs = await chrome.tabs.query({ lastFocusedWindow: true });
  const candidate =
    tabs.find(
      (t) =>
        t.active &&
        t.url &&
        /^https?:\/\//i.test(t.url) &&
        !isAppOrRestrictedUrl(t.url),
    ) ||
    tabs.find(
      (t) =>
        t.url &&
        /^https?:\/\//i.test(t.url) &&
        !isAppOrRestrictedUrl(t.url),
    );

  if (!candidate) {
    throw new Error(
      "No target webpage tab found. Run an Open Website block first.",
    );
  }
  return candidate;
}

async function runContentScriptCommand(cmd) {
  const targetTab = await resolveTargetTab(cmd.payload?.tabId);
  await waitForTabComplete(targetTab.id, 4000);

  const freshTab = await chrome.tabs.get(targetTab.id).catch(() => targetTab);
  if (
    freshTab?.url &&
    (freshTab.url.startsWith("chrome://") ||
      freshTab.url.startsWith("chrome-extension://") ||
      freshTab.url.startsWith("edge://"))
  ) {
    throw new Error(
      `Cannot automate browser-internal page (${freshTab.url}). Open a regular http/https website first.`,
    );
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ["content.js"],
    });
  } catch (err) {
    throw new Error(
      `Cannot access page "${freshTab?.url || "unknown"}": ${err?.message || "script injection failed"}`,
    );
  }

  const response = await chrome.tabs.sendMessage(targetTab.id, {
    action: cmd.action,
    payload: cmd.payload,
  });

  if (!response || response.ok === false) {
    throw new Error(response?.error || `Action ${cmd.action} failed`);
  }

  let latestTab = freshTab;
  if (cmd.action === "CLICK_ELEMENT") {
    // Give element.click() a brief moment to trigger navigation if it's a link, then wait for load
    await sleep(180);
    latestTab = await chrome.tabs.get(targetTab.id).catch(() => freshTab);
    if (latestTab && latestTab.status === "loading") {
      await waitForTabComplete(targetTab.id, 6000);
      latestTab = await chrome.tabs.get(targetTab.id).catch(() => latestTab);
    }
  }

  return {
    commandId: cmd.id,
    status: "success",
    result: {
      tabId: targetTab.id,
      url: latestTab?.url || targetTab.url,
      ...response,
    },
    error: null,
  };
}

async function handleBrowserCommand(cmd) {
  if (!cmd || !cmd.action) {
    throw new Error("Invalid browser command");
  }

  if (cmd.action === "OPEN_URL") {
    const url = cmd.payload?.url;
    if (!url) {
      throw new Error("Missing URL in OPEN_URL command");
    }

    const tab = await chrome.tabs.create({ url });
    await waitForTabComplete(tab.id, 8000);
    const updatedTab = await chrome.tabs.get(tab.id).catch(() => tab);

    return {
      commandId: cmd.id,
      status: "success",
      result: {
        tabId: updatedTab.id,
        url: updatedTab.url || updatedTab.pendingUrl || url,
      },
      error: null,
    };
  }

  if (cmd.action === "TARGET_TAB") {
    const {
      matchType = "URL contains",
      matchValue = "",
      strategy = "Most recently used",
      fallbackUrl = "",
      focusTab = true,
    } = cmd.payload || {};

    const allTabs = await chrome.tabs.query({});
    const eligibleTabs = allTabs.filter(
      (t) => t.url && !isAppOrRestrictedUrl(t.url),
    );

    const matchValLower = String(matchValue || "").trim().toLowerCase();

    const matches = eligibleTabs.filter((t) => {
      const url = String(t.url || "").toLowerCase();
      const title = String(t.title || "").toLowerCase();

      if (!matchValLower) {
        return true;
      }

      if (matchType === "Title contains") {
        return title.includes(matchValLower);
      }
      if (matchType === "Domain equals") {
        try {
          const parsed = new URL(t.url);
          return (
            parsed.hostname.toLowerCase() === matchValLower ||
            parsed.host.toLowerCase() === matchValLower
          );
        } catch {
          return false;
        }
      }
      // Default: URL contains
      return url.includes(matchValLower);
    });

    let matchedTab = null;
    if (matches.length > 0) {
      if (strategy === "First match") {
        matchedTab = matches[0];
      } else {
        // Most recently used: sort by lastAccessed descending
        matches.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
        matchedTab = matches[0];
      }
    }

    if (matchedTab) {
      if (focusTab) {
        try {
          await chrome.tabs.update(matchedTab.id, { active: true });
          if (matchedTab.windowId != null) {
            await chrome.windows.update(matchedTab.windowId, { focused: true });
          }
        } catch (e) {
          console.warn("Could not focus tab/window:", e);
        }
      }

      return {
        commandId: cmd.id,
        status: "success",
        result: {
          tabId: matchedTab.id,
          url: matchedTab.url,
          title: matchedTab.title,
          matched: true,
          createdNew: false,
        },
        error: null,
      };
    }

    // No match found - check if fallback URL provided
    if (fallbackUrl && (strategy === "Open fallback URL if missing" || !matches.length)) {
      const newTab = await chrome.tabs.create({
        url: fallbackUrl,
        active: Boolean(focusTab),
      });
      await waitForTabComplete(newTab.id, 8000);
      const fresh = await chrome.tabs.get(newTab.id).catch(() => newTab);

      return {
        commandId: cmd.id,
        status: "success",
        result: {
          tabId: fresh.id,
          url: fresh.url || fresh.pendingUrl || fallbackUrl,
          title: fresh.title || "",
          matched: false,
          createdNew: true,
        },
        error: null,
      };
    }

    throw new Error(
      `No open browser tab found matching ${matchType} "${matchValue}"`,
    );
  }

  if (
    cmd.action === "CLICK_ELEMENT" ||
    cmd.action === "ENTER_TEXT" ||
    cmd.action === "FIND_ELEMENT" ||
    cmd.action === "READ_TEXT" ||
    cmd.action === "EXTRACT_DATA"
  ) {
    return await runContentScriptCommand(cmd);
  }

  throw new Error(`Unsupported browser action: ${cmd.action}`);
}

function showDesktopNotice(id, title, message) {
  try {
    if (!chrome.notifications?.create) return;
    chrome.notifications.create(id, {
      type: "basic",
      iconUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      title,
      message: String(message || "").slice(0, 240),
    });
  } catch {
    // Ignore if notifications aren't supported
  }
}

async function syncScheduleAlarms(schedules = []) {
  const existingAlarms = await chrome.alarms.getAll();
  for (const alarm of existingAlarms) {
    if (alarm.name.startsWith(SCHEDULE_ALARM_PREFIX)) {
      await chrome.alarms.clear(alarm.name);
    }
  }

  let createdCount = 0;
  for (const s of schedules) {
    if (!s || !s.workflow_id || !s.enabled || s.paused_reason) continue;
    const alarmName = `${SCHEDULE_ALARM_PREFIX}${s.workflow_id}`;
    const type = String(s.schedule_type || "interval").toLowerCase();

    if (type === "daily" || type === "weekly" || type === "monthly") {
      const targetTs = s.next_run_at ? Date.parse(s.next_run_at) : NaN;
      const when =
        Number.isFinite(targetTs) && targetTs > Date.now()
          ? targetTs
          : Date.now() + 60000;
      const periodInMinutes = type === "weekly" ? 10080 : 1440;
      chrome.alarms.create(alarmName, { when, periodInMinutes });
    } else {
      const period = Math.max(0.5, Number(s.interval_minutes) || 5);
      chrome.alarms.create(alarmName, {
        delayInMinutes: period,
        periodInMinutes: period,
      });
    }
    createdCount++;
  }

  return createdCount;
}

async function refreshSchedulesFromBackend() {
  const stored = await chrome.storage.local.get([STORAGE_KEY_CONFIG]);
  const cfg = stored?.[STORAGE_KEY_CONFIG];
  if (!cfg?.apiBaseUrl || !cfg?.token) return 0;

  const res = await fetch(`${cfg.apiBaseUrl}/api/schedules`, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
    },
  });
  if (!res.ok) return 0;
  const data = await res.json().catch(() => ({}));
  const schedules = Array.isArray(data.schedules) ? data.schedules : [];
  await chrome.storage.local.set({
    [STORAGE_KEY_CONFIG]: {
      ...cfg,
      schedules,
      updatedAt: Date.now(),
    },
  });
  return await syncScheduleAlarms(schedules);
}

async function runScheduledWorkflowInBackground(workflowId) {
  const stored = await chrome.storage.local.get([STORAGE_KEY_CONFIG]);
  const cfg = stored?.[STORAGE_KEY_CONFIG];
  if (!cfg?.apiBaseUrl || !cfg?.token) {
    console.warn("Background alarm skipped: NCAP extension config missing.");
    return;
  }

  const baseUrl = cfg.apiBaseUrl.replace(/\/+$/, "");
  const headers = {
    Authorization: `Bearer ${cfg.token}`,
    "Content-Type": "application/json",
    "X-Requested-With": "NCAP",
  };

  let stopPolling = false;
  activeBackgroundPollCount++;

  const pollLoop = async () => {
    while (!stopPolling) {
      try {
        const res = await fetch(`${baseUrl}/browser/commands/next`, {
          headers: { Authorization: `Bearer ${cfg.token}` },
        });
        if (res.status === 401) {
          stopPolling = true;
          break;
        }
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.command) {
            let report;
            try {
              report = await handleBrowserCommand(data.command);
            } catch (cmdErr) {
              report = {
                commandId: data.command.id,
                status: "error",
                result: null,
                error: cmdErr?.message || "Browser command failed",
              };
            }
            await fetch(`${baseUrl}/browser/commands/${data.command.id}/result`, {
              method: "POST",
              headers,
              body: JSON.stringify(report),
            });
            continue;
          }
        }
      } catch (err) {
        console.warn("Background poll error:", err?.message);
      }
      await sleep(350);
    }
  };

  const pollPromise = pollLoop();

  try {
    const runRes = await fetch(`${baseUrl}/api/schedules/${workflowId}/run`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });
    const runData = await runRes.json().catch(() => ({}));

    if (runData?.status === "paused") {
      await chrome.alarms.clear(`${SCHEDULE_ALARM_PREFIX}${workflowId}`);
      showDesktopNotice(
        `ncap-paused-${workflowId}`,
        "NCAP Schedule Paused",
        runData.message ||
          "Portal session expired. Sign in manually in Chrome, then click Resume in NCAP.",
      );
    } else if (!runRes.ok && runData?.message) {
      showDesktopNotice(
        `ncap-error-${workflowId}`,
        "NCAP Scheduled Run Failed",
        runData.message,
      );
    }
  } catch (err) {
    console.error("Background scheduled trigger failed:", err);
  } finally {
    stopPolling = true;
    activeBackgroundPollCount = Math.max(0, activeBackgroundPollCount - 1);
    await pollPromise.catch(() => {});
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (!alarm?.name?.startsWith(SCHEDULE_ALARM_PREFIX)) return;
  const workflowId = alarm.name.slice(SCHEDULE_ALARM_PREFIX.length);
  if (!workflowId) return;
  console.log("NCAP background alarm fired for workflow:", workflowId);
  runScheduledWorkflowInBackground(workflowId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "SYNC_EXTENSION_CONFIG") {
    const { apiBaseUrl, token, schedules = [] } = message.config || {};
    (async () => {
      if (apiBaseUrl && token) {
        await chrome.storage.local.set({
          [STORAGE_KEY_CONFIG]: {
            apiBaseUrl: String(apiBaseUrl).replace(/\/+$/, ""),
            token: String(token),
            schedules,
            updatedAt: Date.now(),
          },
        });
      }
      const alarmCount = await syncScheduleAlarms(schedules);
      sendResponse({ ok: true, alarmCount });
    })().catch((err) => {
      sendResponse({ ok: false, error: err?.message || "Sync failed" });
    });
    return true;
  }

  if (message?.type === "CLEAR_EXTENSION_CONFIG") {
    (async () => {
      await chrome.storage.local.remove([STORAGE_KEY_CONFIG]);
      const existingAlarms = await chrome.alarms.getAll();
      for (const alarm of existingAlarms) {
        if (alarm.name.startsWith(SCHEDULE_ALARM_PREFIX)) {
          await chrome.alarms.clear(alarm.name);
        }
      }
      sendResponse({ ok: true });
    })().catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === "LIST_TABS") {
    (async () => {
      const originTabId = sender?.tab?.id;
      const allTabs = await chrome.tabs.query({});
      const eligible = allTabs
        .filter(
          (t) =>
            t &&
            t.id !== originTabId &&
            t.url &&
            /^https?:\/\//i.test(t.url) &&
            !isAppOrRestrictedUrl(t.url),
        )
        .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))
        .map((t) => ({
          id: t.id,
          windowId: t.windowId,
          title: t.title || t.url,
          url: t.url,
          active: Boolean(t.active),
          lastAccessed: t.lastAccessed || 0,
        }));
      sendResponse({ ok: true, tabs: eligible });
    })().catch((err) => {
      sendResponse({
        ok: false,
        tabs: [],
        error: err?.message || "Failed to list Chrome tabs.",
      });
    });
    return true;
  }

  if (message?.type === "FOCUS_TAB") {
    (async () => {
      const targetTab = await chrome.tabs.get(message.tabId);
      if (!targetTab) {
        throw new Error("Selected Chrome tab is no longer open.");
      }
      if (targetTab.windowId != null) {
        const win = await chrome.windows.get(targetTab.windowId).catch(() => null);
        await chrome.windows.update(targetTab.windowId, {
          focused: true,
          ...(win?.state === "minimized" ? { state: "normal" } : {}),
        });
      }
      await chrome.tabs.update(targetTab.id, { active: true });
      sendResponse({ ok: true, tabId: targetTab.id, url: targetTab.url });
    })().catch((err) => {
      sendResponse({
        ok: false,
        error: err?.message || "Could not switch focus to that Chrome tab.",
      });
    });
    return true;
  }

  if (message?.type === "PICK_ELEMENT") {
    const options = message.options || {};
    const originTabId = sender?.tab?.id;
    const originWindowId = sender?.tab?.windowId;

    (async () => {
      let targetTab = null;

      if (options.tabId != null) {
        try {
          const explicitTab = await chrome.tabs.get(Number(options.tabId));
          if (
            explicitTab &&
            explicitTab.url &&
            /^https?:\/\//i.test(explicitTab.url) &&
            !isAppOrRestrictedUrl(explicitTab.url)
          ) {
            targetTab = explicitTab;
          }
        } catch {
          // Tab may have been closed; fall through to search/fallback
        }
      }

      if (!targetTab) {
        const allTabs = await chrome.tabs.query({});
        const eligibleTabs = allTabs
          .filter(
            (t) =>
              t &&
              t.id !== originTabId &&
              t.url &&
              /^https?:\/\//i.test(t.url) &&
              !isAppOrRestrictedUrl(t.url),
          )
          .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));

        const matchHint = String(options.matchHint || "").trim().toLowerCase();
        if (matchHint) {
          targetTab =
            eligibleTabs.find(
              (t) =>
                String(t.url || "").toLowerCase().includes(matchHint) ||
                String(t.title || "").toLowerCase().includes(matchHint),
            ) || null;
        }

        if (!targetTab && options.fallbackUrl && /^https?:\/\//i.test(options.fallbackUrl)) {
          const normalizedFallback = options.fallbackUrl.trim();
          let fallbackHost = "";
          try {
            fallbackHost = new URL(normalizedFallback).hostname.toLowerCase();
          } catch {
            // ignore URL parse error
          }
          if (fallbackHost) {
            targetTab =
              eligibleTabs.find((t) =>
                String(t.url || "").toLowerCase().includes(fallbackHost),
              ) || null;
          }
          if (!targetTab) {
            targetTab = await chrome.tabs.create({
              url: normalizedFallback,
              active: true,
            });
            await waitForTabComplete(targetTab.id, 8000);
            targetTab = await chrome.tabs.get(targetTab.id).catch(() => targetTab);
          }
        }

        if (!targetTab) {
          targetTab = eligibleTabs[0] || null;
        }
      }

      if (!targetTab) {
        throw new Error(
          "No external website tab is open. Open your target site in another Chrome tab (or set an Open Website URL) and try Pick from Tab again.",
        );
      }

      // Focus the target Chrome window & tab cleanly so user sees the page immediately
      try {
        if (targetTab.windowId != null) {
          const win = await chrome.windows.get(targetTab.windowId).catch(() => null);
          await chrome.windows.update(targetTab.windowId, {
            focused: true,
            ...(win?.state === "minimized" ? { state: "normal" } : {}),
          });
        }
        await chrome.tabs.update(targetTab.id, { active: true });
      } catch (focusErr) {
        console.warn("Could not bring target tab to front:", focusErr?.message);
      }

      await waitForTabComplete(targetTab.id, 5000);
      await sleep(160);

      const freshTab = await chrome.tabs.get(targetTab.id).catch(() => targetTab);
      if (isAppOrRestrictedUrl(freshTab?.url || "")) {
        throw new Error(
          `Cannot pick elements on browser-internal or app tab (${freshTab?.url || "unknown"}). Select a regular website tab instead.`,
        );
      }

      await chrome.scripting.executeScript({
        target: { tabId: targetTab.id },
        files: ["content.js"],
      });

      // Keep MV3 service worker alive while user inspects and selects an element on the page
      const keepAliveTimer = setInterval(() => {
        try {
          chrome.runtime.getPlatformInfo(() => {});
        } catch {
          // ignore keepalive failures
        }
      }, 15000);

      let response;
      try {
        response = await chrome.tabs.sendMessage(targetTab.id, {
          action: "PICK_ELEMENT",
          payload: {
            nodeType: options.nodeType || "",
            nodeTitle: options.nodeTitle || "",
            fieldLabel: options.fieldLabel || "Element Selector",
            extractionMode: options.extractionMode || "",
          },
        });
      } finally {
        clearInterval(keepAliveTimer);
        // Bring user focus back to the NCAP editor tab after selection or cancel
        if (originTabId != null) {
          try {
            if (originWindowId != null) {
              await chrome.windows.update(originWindowId, { focused: true });
            }
            await chrome.tabs.update(originTabId, { active: true });
          } catch {
            // Ignore if editor tab closed
          }
        }
      }

      sendResponse(
        response
          ? { ...response, tabId: targetTab.id }
          : { ok: false, error: "No response from target tab." },
      );
    })().catch((err) => {
      sendResponse({
        ok: false,
        error:
          err?.message ||
          "Could not start element picker. Open a regular website tab in Chrome and try again.",
      });
    });
    return true;
  }

  if (message?.type === "EXECUTE_BROWSER_COMMAND") {
    const cmd = message.command;
    console.log("COMMAND RECEIVED FROM PAGE BRIDGE:", cmd);

    handleBrowserCommand(cmd)
      .then((report) => {
        console.log("COMMAND SUCCEEDED:", cmd?.id);
        sendResponse(report);
      })
      .catch((error) => {
        console.error("BROWSER COMMAND FAILED:", cmd?.id, error);
        sendResponse({
          commandId: cmd?.id,
          status: "error",
          result: null,
          error: error.message || "Browser command failed",
        });
      });

    return true;
  }
});
