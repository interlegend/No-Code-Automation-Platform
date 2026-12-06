import executionEngineCore, {
  resolveConditionValue,
  interpolateVariables,
  resolveVariablePath,
} from "./executionEngineCore.js";
import { executeBrowserCommand } from "./browserBridge.js";
import { setStorageValue, getStorageValue } from "./database/kvStorage.js";
import { getUserNotificationSettings } from "./database/userSettings.js";
import { sendTelegramMessage } from "./notifications/telegram.js";

export async function executionEngine(nodes, edges, options = {}) {
  return executionEngineCore(nodes, edges, {
    ...options,
    executeBrowserCommand: options.executeBrowserCommand || executeBrowserCommand,
    setStorageValue: options.setStorageValue || setStorageValue,
    getStorageValue: options.getStorageValue || getStorageValue,
    getUserNotificationSettings:
      options.getUserNotificationSettings || getUserNotificationSettings,
    sendTelegram: options.sendTelegram || sendTelegramMessage,
  });
}

export {
  resolveConditionValue,
  interpolateVariables,
  resolveVariablePath,
};

export default executionEngine;
