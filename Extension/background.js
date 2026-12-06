console.log("Final Form Bridge initialized!");

const SCHEDULE_ALARM_PREFIX = "ncap_schedule_";
const STORAGE_KEY_CONFIG = "ncap_scheduler_config";
let activeBackgroundPollCount = 0;
let commandPollStop = false;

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

async function startCommandPollLoop() {
  const stored = await chrome.storage.local.get([STORAGE_KEY_CONFIG]);
  const cfg = stored?.[STORAGE_KEY_CONFIG];
  if (!cfg?.apiBaseUrl || !cfg?.token) {
    console.warn("Command poll skipped: NCAP extension config missing.");
    return;
  }

  const baseUrl = cfg.apiBaseUrl.replace(/\/+$/, "");
  const headers = {
    Authorization: `Bearer ${cfg.token}`,
    "Content-Type": "application/json",
    "X-Requested-With": "NCAP",
  };

  console.log("NCAP command poll loop started for manual/demo runs");

  const pollLoop = async () => {
    while (!commandPollStop) {
      try {
        const res = await fetch(`${baseUrl}/browser/commands/next`, {
          headers: { Authorization: `Bearer ${cfg.token}` },
        });
        if (res.status === 401) {
          commandPollStop = true;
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
        console.warn("Command poll error:", err?.message);
      }
      await sleep(350);
    }
    console.log("NCAP command poll loop stopped");
  };

  pollLoop().catch((err) => console.warn("Command poll loop crashed:", err));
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

const PICKER_SESSION_STORAGE_KEY = "ncap_active_picker_session";
const PICKER_RESULTS_STORAGE_KEY = "ncap_picker_results";
let memoryPickerSession = null;
const memoryPickerResults = new Map();

async function getActivePickerSession() {
  if (memoryPickerSession) return memoryPickerSession;
  try {
    if (chrome.storage?.session) {
      const data = await chrome.storage.session.get([PICKER_SESSION_STORAGE_KEY]);
      memoryPickerSession = data?.[PICKER_SESSION_STORAGE_KEY] || null;
      return memoryPickerSession;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

async function setActivePickerSession(session) {
  memoryPickerSession = session || null;
  try {
    if (chrome.storage?.session) {
      if (session) {
        await chrome.storage.session.set({ [PICKER_SESSION_STORAGE_KEY]: session });
      } else {
        await chrome.storage.session.remove([PICKER_SESSION_STORAGE_KEY]);
      }
    }
  } catch {
    // ignore storage errors
  }
}

async function savePickerResult(requestId, result) {
  if (!requestId) return;
  memoryPickerResults.set(requestId, result);
  if (memoryPickerResults.size > 25) {
    const oldestKey = memoryPickerResults.keys().next().value;
    if (oldestKey) memoryPickerResults.delete(oldestKey);
  }
  try {
    if (chrome.storage?.session) {
      const data = await chrome.storage.session.get([PICKER_RESULTS_STORAGE_KEY]);
      const existing = data?.[PICKER_RESULTS_STORAGE_KEY] || {};
      existing[requestId] = result;
      const keys = Object.keys(existing);
      if (keys.length > 20) {
        delete existing[keys[0]];
      }
      await chrome.storage.session.set({ [PICKER_RESULTS_STORAGE_KEY]: existing });
    }
  } catch {
    // ignore storage errors
  }
}

async function getPickerResult(requestId) {
  if (!requestId) return null;
  if (memoryPickerResults.has(requestId)) {
    return memoryPickerResults.get(requestId);
  }
  try {
    if (chrome.storage?.session) {
      const data = await chrome.storage.session.get([PICKER_RESULTS_STORAGE_KEY]);
      const stored = data?.[PICKER_RESULTS_STORAGE_KEY]?.[requestId] || null;
      if (stored) {
        memoryPickerResults.set(requestId, stored);
      }
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

async function focusOriginEditorTab(session) {
  if (!session || session.originTabId == null) return;
  try {
    if (session.originWindowId != null) {
      const win = await chrome.windows.get(session.originWindowId).catch(() => null);
      if (win) {
        await chrome.windows.update(session.originWindowId, {
          focused: true,
          ...(win.state === "minimized" ? { state: "normal" } : {}),
        });
      }
    }
    await chrome.tabs.update(session.originTabId, { active: true });
  } catch {
    // Ignore if editor tab was closed
  }
}

async function pushPickerResultToOrigin(session, requestId, result) {
  if (!session || session.originTabId == null) return;
  try {
    await chrome.tabs.sendMessage(session.originTabId, {
      type: "PICKER_RESULT_PUSH",
      requestId,
      result,
    });
  } catch {
    // Origin tab will also pick up the result via GET_PICKER_RESULT polling
  }
}

async function cancelPickerSession(requestId, reason = "Element selection cancelled.") {
  const session = await getActivePickerSession();
  if (!session) return { ok: true, cancelled: true };
  if (requestId && session.requestId !== requestId) {
    return { ok: true, cancelled: true };
  }

  if (session.targetTabId != null) {
    await chrome.tabs
      .sendMessage(session.targetTabId, { action: "CANCEL_PICK_ELEMENT" })
      .catch(() => {});
  }

  const cancelResult = {
    ok: false,
    cancelled: true,
    error: reason,
    tabId: session.targetTabId,
  };
  await savePickerResult(session.requestId, cancelResult);
  await setActivePickerSession(null);
  await focusOriginEditorTab(session);
  await pushPickerResultToOrigin(session, session.requestId, cancelResult);
  return { ok: true, cancelled: true, requestId: session.requestId };
}

chrome.tabs.onRemoved.addListener((closedTabId) => {
  (async () => {
    const session = await getActivePickerSession();
    if (session && session.targetTabId === closedTabId) {
      await cancelPickerSession(session.requestId, "Selected Chrome tab was closed.");
    }
  })().catch(() => {});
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
        // Start continuous command polling for manual/demo runs
        commandPollStop = false;
        startCommandPollLoop();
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

  if (message?.type === "START_PICK_ELEMENT") {
    const options = message.options || {};
    const requestId =
      String(message.requestId || options.requestId || "").trim() ||
      `pick_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const originTabId = sender?.tab?.id ?? null;
    const originWindowId = sender?.tab?.windowId ?? null;

    (async () => {
      const previousSession = await getActivePickerSession();
      if (previousSession && previousSession.targetTabId != null) {
        await chrome.tabs
          .sendMessage(previousSession.targetTabId, { action: "CANCEL_PICK_ELEMENT" })
          .catch(() => {});
        await setActivePickerSession(null);
      }

      if (options.tabId == null) {
        throw new Error("Please select a Chrome tab first.");
      }

      let targetTab = null;
      try {
        targetTab = await chrome.tabs.get(Number(options.tabId));
      } catch {
        targetTab = null;
      }

      if (!targetTab) {
        throw new Error("The selected Chrome tab is no longer open.");
      }

      if (
        !targetTab.url ||
        !/^https?:\/\//i.test(targetTab.url) ||
        isAppOrRestrictedUrl(targetTab.url)
      ) {
        throw new Error(
          `Cannot pick elements on browser-internal or app tab (${targetTab.url || "unknown"}). Select a regular website tab instead.`,
        );
      }

      if (targetTab.windowId != null) {
        const win = await chrome.windows.get(targetTab.windowId).catch(() => null);
        await chrome.windows.update(targetTab.windowId, {
          focused: true,
          ...(win?.state === "minimized" ? { state: "normal" } : {}),
        });
      }
      await chrome.tabs.update(targetTab.id, { active: true });
      await waitForTabComplete(targetTab.id, 5000);
      await sleep(120);

      await chrome.scripting.executeScript({
        target: { tabId: targetTab.id },
        files: ["content.js"],
      });

      const session = {
        requestId,
        targetTabId: targetTab.id,
        targetUrl: targetTab.url,
        originTabId,
        originWindowId,
        startedAt: Date.now(),
      };
      await setActivePickerSession(session);

      const startResponse = await chrome.tabs.sendMessage(targetTab.id, {
        action: "PICK_ELEMENT",
        payload: {
          requestId,
          nodeType: options.nodeType || "",
          nodeTitle: options.nodeTitle || "",
          fieldLabel: options.fieldLabel || "Element Selector",
          extractionMode: options.extractionMode || "",
        },
      });

      if (!startResponse || startResponse.ok === false) {
        await setActivePickerSession(null);
        throw new Error(
          startResponse?.error || "Could not launch visual picker on the selected tab.",
        );
      }

      sendResponse({
        ok: true,
        started: true,
        requestId,
        tabId: targetTab.id,
        url: targetTab.url,
        title: targetTab.title || targetTab.url,
      });
    })().catch((err) => {
      sendResponse({
        ok: false,
        started: false,
        requestId,
        error:
          err?.message ||
          "Could not start element picker on the selected Chrome tab.",
      });
    });
    return true;
  }

  if (message?.type === "PICKER_RESULT") {
    const requestId = String(message.requestId || "").trim();
    const rawResult = message.result || { ok: false, error: "Element picker failed." };
    (async () => {
      const session = await getActivePickerSession();
      const targetTabId = session?.targetTabId ?? sender?.tab?.id ?? null;
      const finalResult = {
        ...rawResult,
        ...(targetTabId != null ? { tabId: targetTabId } : {}),
      };
      if (requestId) {
        await savePickerResult(requestId, finalResult);
      }
      if (session && (!requestId || session.requestId === requestId)) {
        await setActivePickerSession(null);
        await focusOriginEditorTab(session);
        await pushPickerResultToOrigin(session, requestId || session.requestId, finalResult);
      }
      sendResponse({ ok: true });
    })().catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === "GET_PICKER_RESULT") {
    const requestId = String(message.requestId || "").trim();
    (async () => {
      const result = await getPickerResult(requestId);
      if (result) {
        sendResponse({ ok: true, done: true, result });
        return;
      }

      const session = await getActivePickerSession();
      if (session && session.requestId === requestId) {
        const stillOpen = await chrome.tabs.get(session.targetTabId).catch(() => null);
        if (!stillOpen) {
          const closedResult = {
            ok: false,
            cancelled: true,
            error: "Selected Chrome tab was closed.",
          };
          await savePickerResult(requestId, closedResult);
          await setActivePickerSession(null);
          await focusOriginEditorTab(session);
          sendResponse({ ok: true, done: true, result: closedResult });
          return;
        }
        sendResponse({ ok: true, done: false, active: true });
        return;
      }

      sendResponse({
        ok: true,
        done: true,
        result: {
          ok: false,
          cancelled: true,
          error: "Element selection ended.",
        },
      });
    })().catch((err) => {
      sendResponse({
        ok: false,
        done: true,
        result: { ok: false, error: err?.message || "Picker poll failed" },
      });
    });
    return true;
  }

  if (message?.type === "CANCEL_PICK_ELEMENT") {
    const requestId = String(message.requestId || "").trim();
    cancelPickerSession(requestId, "Element selection stopped.")
      .then((res) => sendResponse(res))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || "Failed to stop picker" }),
      );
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
