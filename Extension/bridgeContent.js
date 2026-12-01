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
