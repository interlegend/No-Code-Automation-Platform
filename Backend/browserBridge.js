import { randomUUID } from "node:crypto";

const commandQueue = [];
const COMMAND_TIMEOUT_MS = 60000;
const executionResults = new Map();

const pendingCommands = new Map();

function createBrowserCommand(action, payload) {
  const command = {
    id: randomUUID(),
    action: action,
    payload: payload,
  };
  commandQueue.push(command);
  console.log("COMMAND CREATED:", command.id);
  console.log("QUEUE LENGTH:", commandQueue.length);
  return command;
}
function getNextBrowserCommand() {
  if (commandQueue.length != 0) {
    const command = commandQueue.shift();
    console.log("COMMAND DEQUEUED:", command.id);
    console.log("QUEUE LENGTH:", commandQueue.length);
    return command;
  } else {
    return null;
  }
}

function reportBrowserResult(id, report) {
  console.log("RESULT RECEIVED FOR:", id);

  const callbacks = pendingCommands.get(id);

  if (!callbacks) {
    console.log("NO MATCHING PENDING COMMAND:", id);
    return false;
  }

  clearTimeout(callbacks.timer);
  pendingCommands.delete(id);

  executionResults.set(id, report);

  console.log("TIMEOUT CLEARED:", id);

  if (report.status === "success") {
    callbacks.resolve(report);
  } else {
    callbacks.reject(new Error(report.error || "Browser command failed"));
  }

  return true;
}

function executeBrowserCommand(action, payload) {
  return new Promise((resolve, reject) => {
    const command = createBrowserCommand(action, payload);

    const timer = setTimeout(() => {
      pendingCommands.delete(command.id);
      const queuedIdx = commandQueue.findIndex((c) => c.id === command.id);
      if (queuedIdx !== -1) {
        commandQueue.splice(queuedIdx, 1);
      }
      console.log("COMMAND TIMED OUT:", command.id);
      reject(new Error("Browser command timed out"));
    }, COMMAND_TIMEOUT_MS);

    pendingCommands.set(command.id, {
      resolve: resolve,
      reject: reject,
      timer: timer,
    });
  });
}

export {
  createBrowserCommand,
  getNextBrowserCommand,
  reportBrowserResult,
  executeBrowserCommand,
};
