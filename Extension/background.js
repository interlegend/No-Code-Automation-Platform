console.log("Final Form Bridge initialized!");

chrome.runtime.onInstalled.addListener(() => {
  console.log("Final Form Bridge successfully installed!");
});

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
    return {
      commandId: cmd.id,
      status: "success",
      result: {
        tabId: tab.id,
        url: tab.pendingUrl || tab.url || url,
      },
      error: null,
    };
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
