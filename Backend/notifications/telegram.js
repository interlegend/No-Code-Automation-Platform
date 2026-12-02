const TELEGRAM_TOKEN_REGEX = /^\d+:[A-Za-z0-9_-]{20,}$/;

function isValidTelegramBotToken(token) {
  return typeof token === "string" && TELEGRAM_TOKEN_REGEX.test(token.trim());
}

function sanitizeTelegramError(message, botToken) {
  const msg = String(message || "Telegram delivery failed");
  if (!botToken) return msg;
  return msg.split(botToken).join("[REDACTED_TOKEN]");
}

function formatTelegramApiError(description, botToken) {
  const cleanDesc = sanitizeTelegramError(description, botToken);
  const lower = cleanDesc.toLowerCase();

  if (lower.includes("bot can't send messages to the bot")) {
    return `${cleanDesc}. Your Chat ID points to a bot instead of your personal Telegram user/group. Open your bot in Telegram, press Start, and use 'Detect My Chat ID' in Profile (or @userinfobot) to get your personal numeric Chat ID.`;
  }
  if (lower.includes("chat not found")) {
    return `${cleanDesc}. Make sure you opened your bot in Telegram and clicked Start (or sent '/start'), and verify your Chat ID is your personal numeric ID.`;
  }
  if (lower.includes("bot was blocked by the user")) {
    return `${cleanDesc}. Unblock and press Start on your bot inside Telegram to allow it to message you.`;
  }

  return cleanDesc;
}

async function sendTelegramMessage({
  botToken,
  chatId,
  text,
  parseMode = "Plain Text",
  fetchImpl = globalThis.fetch,
}) {
  const cleanToken = String(botToken || "").trim();
  const cleanChatId = String(chatId || "").trim();
  const cleanText = String(text ?? "").trim();

  if (!cleanToken) {
    throw new Error(
      "Telegram Bot Token is not configured. Open Profile -> Notification Settings to save your Bot Token.",
    );
  }

  if (!isValidTelegramBotToken(cleanToken)) {
    throw new Error(
      "Invalid Telegram Bot Token format. Expected format from @BotFather (e.g. 123456789:ABCdef...).",
    );
  }

  if (!cleanChatId) {
    throw new Error(
      "Telegram Chat ID is required. Set a default Chat ID in Profile -> Notification Settings or in the node config.",
    );
  }

  const botId = cleanToken.split(":")[0];
  if (cleanChatId === botId) {
    throw new Error(
      "That Chat ID belongs to your bot itself, and Telegram bots cannot message themselves. Use your personal numeric Chat ID (click 'Detect My Chat ID' in Profile after messaging your bot).",
    );
  }

  if (!cleanText) {
    throw new Error("Notification message cannot be empty.");
  }

  // Telegram messages cap at 4096 chars
  const truncatedText =
    cleanText.length > 4000 ? `${cleanText.slice(0, 3997)}...` : cleanText;

  const payload = {
    chat_id: cleanChatId,
    text: truncatedText,
  };

  if (parseMode === "Markdown") {
    payload.parse_mode = "Markdown";
  } else if (parseMode === "HTML") {
    payload.parse_mode = "HTML";
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(cleanToken)}/sendMessage`;

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    throw new Error(
      sanitizeTelegramError(
        `Unable to reach Telegram Bot API: ${err?.message || "Network error"}`,
        cleanToken,
      ),
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok === false) {
    const desc =
      data?.description || `Telegram API returned HTTP ${response.status}`;
    throw new Error(formatTelegramApiError(desc, cleanToken));
  }

  return {
    sent: true,
    channel: "Telegram",
    chatId: cleanChatId,
    messageId: data?.result?.message_id ?? null,
    sentAt: new Date().toISOString(),
  };
}

async function detectTelegramChatId({
  botToken,
  fetchImpl = globalThis.fetch,
}) {
  const cleanToken = String(botToken || "").trim();
  if (!cleanToken) {
    throw new Error(
      "Enter or save your Telegram Bot Token first before detecting your Chat ID.",
    );
  }
  if (!isValidTelegramBotToken(cleanToken)) {
    throw new Error(
      "Invalid Telegram Bot Token format. Expected format from @BotFather (e.g. 123456789:ABCdef...).",
    );
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(cleanToken)}/getUpdates?limit=25`;

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: "GET",
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    throw new Error(
      sanitizeTelegramError(
        `Unable to reach Telegram Bot API: ${err?.message || "Network error"}`,
        cleanToken,
      ),
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok === false) {
    const desc =
      data?.description || `Telegram API returned HTTP ${response.status}`;
    throw new Error(sanitizeTelegramError(desc, cleanToken));
  }

  const updates = Array.isArray(data?.result) ? data.result : [];
  for (let i = updates.length - 1; i >= 0; i--) {
    const upd = updates[i];
    const msg =
      upd?.message || upd?.edited_message || upd?.my_chat_member || upd?.channel_post;
    const chat = msg?.chat;
    const from = msg?.from;
    if (!chat || chat.id == null) continue;
    if (from?.is_bot) continue;

    const labelParts = [
      chat.first_name,
      chat.last_name,
      chat.title,
      chat.username ? `@${chat.username}` : "",
    ].filter(Boolean);

    return {
      chatId: String(chat.id),
      chatType: chat.type || "private",
      label: labelParts.join(" ") || String(chat.id),
    };
  }

  throw new Error(
    "No recent message found for this bot. Open your bot in Telegram, tap Start (or send 'hi'), then click 'Detect My Chat ID' again.",
  );
}

export {
  isValidTelegramBotToken,
  sendTelegramMessage,
  detectTelegramChatId,
};
