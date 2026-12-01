console.log("Final Form Bridge initialized!");

chrome.runtime.onInstalled.addListener(() => {
  console.log("Final Form Bridge successfully installed!");
});

function waitForTabComplete(tabId, timeoutMs = 12000) {
  return new Promise((resolve) => {
    let settled = false;

    const isReady = (tab) =>
      Boolean(
        tab &&
          tab.status === "complete" &&
          !tab.pendingUrl &&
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
        !t.url.startsWith("chrome://") &&
        !t.url.startsWith("chrome-extension://") &&
        !t.url.includes("aistudio.google.com"),
    ) ||
    tabs.find(
      (t) =>
        t.url &&
        /^https?:\/\//i.test(t.url) &&
        !t.url.includes("aistudio.google.com") &&
        !t.url.includes("ais-dev-"),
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
  await waitForTabComplete(targetTab.id);

  await chrome.scripting.executeScript({
    target: { tabId: targetTab.id },
    files: ["content.js"],
  });

  const response = await chrome.tabs.sendMessage(targetTab.id, {
    action: cmd.action,
    payload: cmd.payload,
  });

  if (!response || response.ok === false) {
    throw new Error(response?.error || `Action ${cmd.action} failed`);
  }

  return {
    commandId: cmd.id,
    status: "success",
    result: {
      tabId: targetTab.id,
      url: targetTab.url,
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
    await waitForTabComplete(tab.id);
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

  if (
    cmd.action === "CLICK_ELEMENT" ||
    cmd.action === "ENTER_TEXT" ||
    cmd.action === "FIND_ELEMENT" ||
    cmd.action === "READ_TEXT"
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
