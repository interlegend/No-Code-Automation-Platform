console.log("Final Form Bridge initialized!");

chrome.runtime.onInstalled.addListener(() => {
  console.log("Final Form Bridge successfully installed!");
  chrome.alarms.create("backendCommandPolling", {
    periodInMinutes: 0.05,
  });

  console.log("Backend polling alarm created!");
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create("backendCommandPolling", {
    periodInMinutes: 0.05,
  });

  console.log("Backend polling alarm restored!");
});

async function testPageCommunication() {
  try {
    // STEP 1: Find Example Domain.
    const tabs = await chrome.tabs.query({});

    const tab = tabs.find((tab) => tab.url?.startsWith("https://example.com/"));

    if (!tab) {
      throw new Error("Open https://example.com/ in Chrome first.");
    }

    console.log("Target tab:", tab.id);

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });

    console.log("Content script injected successfully!");

    const response = await chrome.tabs.sendMessage(tab.id, {
      action: "GET_PAGE_TITLE",
    });

    console.log("RESPONSE FROM CONTENT SCRIPT:", response);
  } catch (error) {
    console.error("COMMUNICATION FAILED:", error);
  }
}

async function testBackendConnection() {
  try {
    const response = await fetch("http://localhost:5000/", {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const body = await response.json();
    console.log(body.message);
  } catch (error) {
    console.error("request failed: ", error);
  }
}

async function checkForCommands() {
  try {
    const response = await fetch(
      "http://localhost:5000/browser/commands/next",
      {
        method: "GET",
      },
    );

    const body = await response.json();
    console.log("BACKEND RESPONSE:", body);
    if (body.command != null) {
      console.log("COMMAND RECEIVED:", body.command);
      let cmd = body.command;
      let action = cmd.action;
      if (action === "OPEN_URL") {
        const url = cmd.payload.url;

        try {
          const tab = await chrome.tabs.create({ url });

          const report = {
            commandId: cmd.id,
            status: "success",
            result: {
              tabId: tab.id,
              url: tab.pendingUrl || tab.url || url,
            },
            error: null,
          };

          const res = await fetch(
            `http://localhost:5000/browser/commands/${cmd.id}/result`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify(report),
            },
          );

          if (!res.ok) {
            throw new Error(`Backend rejected result: ${res.status}`);
          }

          console.log("COMMAND ACKNOWLEDGED:", cmd.id);
        } catch (error) {
          console.error("BROWSER COMMAND FAILED:", cmd.id, error);
        }
      }
    } else {
      console.log("no commands available");
    }
  } catch (error) {
    console.error("Polling failed:", error);
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "backendCommandPolling") {
    console.log("Checking backend for commands...");

    checkForCommands();
  }
});
