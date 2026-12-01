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
