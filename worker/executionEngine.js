import executionEngineCore from "../Backend/executionEngineCore.js";
import { sendTelegramMessage } from "./notifications/telegram.js";

const COMMAND_TIMEOUT_MS = 60_000;
const COMMAND_POLL_INTERVAL_MS = 250;

async function executeBrowserCommand(database, userId, action, payload) {
  const command = await database.createBrowserCommand(userId, action, payload);
  const deadline = Date.now() + COMMAND_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const current = await database.getBrowserCommand(command.id, userId);
    if (!current) throw new Error("Browser command was not found");
    if (current.status === "completed") {
      await database.deleteBrowserCommand(command.id, userId);
      return {
        commandId: command.id,
        status: "success",
        result: current.result,
        error: null,
      };
    }
    if (current.status === "failed") {
      await database.deleteBrowserCommand(command.id, userId);
      throw new Error(current.error || "Browser command failed");
    }
    await new Promise((resolve) => setTimeout(resolve, COMMAND_POLL_INTERVAL_MS));
  }

  await database.failBrowserCommand(command.id, userId, "Browser command timed out");
  throw new Error("Browser command timed out");
}

export async function executionEngine(nodes, edges, options = {}) {
  const { db: database, userId } = options;
  if (!database || !userId) {
    throw new Error("A D1 database and authenticated user are required for workflow execution");
  }

  return executionEngineCore(nodes, edges, {
    ...options,
    executeBrowserCommand: (action, payload) =>
      executeBrowserCommand(database, userId, action, payload),
    getStorageValue: (ownerId, key) => database.getStorageValue(ownerId, key),
    setStorageValue: (ownerId, key, value) =>
      database.setStorageValue(ownerId, key, value),
    getUserNotificationSettings: (ownerId) =>
      database.getUserNotificationSettings(ownerId),
    sendTelegram: options.sendTelegram || sendTelegramMessage,
  });
}

export default executionEngine;
