console.log("Final Form Bridge initialized!");

chrome.runtime.onInstalled.addListener(() => {
  console.log("Final Form Bridge successfully installed!");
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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
