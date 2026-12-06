/**
 * Worker Telegram Module - Cloudflare Workers compatible
 * Uses fetch API instead of Node.js specific modules
 */

export function isValidTelegramBotToken(token) {
  if (!token || typeof token !== "string") return false;
  const trimmed = token.trim();
  return /^\d{8,10}:[A-Za-z0-9_-]{35}$/.test(trimmed);
}

export async function sendTelegramMessage({ botToken, chatId, text, parseMode = undefined }) {
  if (!botToken || !chatId || !text) {
    return { success: false, error: "Missing required parameters: botToken, chatId, text" };
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const payload = {
    chat_id: chatId,
    text,
    ...(parseMode ? { parse_mode: parseMode } : {}),
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!data.ok) {
      return {
        success: false,
        error: data.description || "Telegram API error",
        error_code: data.error_code,
      };
    }

    return {
      success: true,
      messageId: data.result?.message_id,
      chatId: data.result?.chat?.id,
      sentAt: new Date().toISOString(),
    };
  } catch (error) {
    return { success: false, error: error.message || "Network error" };
  }
}

export async function detectTelegramChatId({ botToken }) {
  if (!botToken) {
    return { success: false, error: "Bot token is required" };
  }

  const url = `https://api.telegram.org/bot${botToken}/getUpdates`;

  try {
    const response = await fetch(url);
    const data = await response.json();

    if (!data.ok) {
      return { success: false, error: data.description || "Failed to fetch updates" };
    }

    const updates = data.result || [];
    const chatIds = new Set();

    for (const update of updates) {
      if (update.message?.chat?.id) {
        chatIds.add(String(update.message.chat.id));
      }
      if (update.callback_query?.message?.chat?.id) {
        chatIds.add(String(update.callback_query.message.chat.id));
      }
    }

    return {
      success: true,
      chatIds: Array.from(chatIds),
      updatesCount: updates.length,
    };
  } catch (error) {
    return { success: false, error: error.message || "Network error" };
  }
}