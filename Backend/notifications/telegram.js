const TELEGRAM_TOKEN_REGEX = /^\d+:[A-Za-z0-9_-]{20,}$/;

function isValidTelegramBotToken(token) {
  return typeof token === "string" && TELEGRAM_TOKEN_REGEX.test(token.trim());
}

function sanitizeTelegramError(message, botToken) {
  const msg = String(message || "Telegram delivery failed");
  if (!botToken) return msg;
  return msg.split(botToken).join("[REDACTED_TOKEN]");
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
    throw new Error(sanitizeTelegramError(desc, cleanToken));
  }

  return {
    sent: true,
    channel: "Telegram",
    chatId: cleanChatId,
    messageId: data?.result?.message_id ?? null,
    sentAt: new Date().toISOString(),
  };
}

export { isValidTelegramBotToken, sendTelegramMessage };
