import db from "./database.js";

function maskSecretToken(token) {
  if (!token || typeof token !== "string") return "";
  const trimmed = token.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

function getUserNotificationSettings(userId) {
  if (!userId) {
    return {
      telegramBotToken: "",
      telegramChatId: "",
      updatedAt: null,
    };
  }

  const row = db
    .prepare(
      `
      SELECT telegram_bot_token, telegram_chat_id, updated_at
      FROM user_settings
      WHERE user_id = ?
    `,
    )
    .get(String(userId));

  return {
    telegramBotToken: row?.telegram_bot_token || "",
    telegramChatId: row?.telegram_chat_id || "",
    updatedAt: row?.updated_at || null,
  };
}

function getSanitizedNotificationSettings(userId) {
  const saved = getUserNotificationSettings(userId);
  const envToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const envChatId = (process.env.TELEGRAM_CHAT_ID || "").trim();

  const hasSavedToken = Boolean(saved.telegramBotToken);
  const hasEnvToken = Boolean(envToken);

  return {
    configured: hasSavedToken || hasEnvToken,
    hasSavedToken,
    maskedToken: hasSavedToken ? maskSecretToken(saved.telegramBotToken) : "",
    telegramChatId: saved.telegramChatId || "",
    envConfigured: hasEnvToken,
    envChatConfigured: Boolean(envChatId),
    updatedAt: saved.updatedAt,
  };
}

function upsertUserNotificationSettings(
  userId,
  { telegramBotToken, telegramChatId, clearToken = false } = {},
) {
  if (!userId) return null;

  const existing = getUserNotificationSettings(userId);

  let nextToken = existing.telegramBotToken;
  if (clearToken) {
    nextToken = "";
  } else if (typeof telegramBotToken === "string" && telegramBotToken.trim() !== "") {
    nextToken = telegramBotToken.trim();
  }

  const nextChatId =
    typeof telegramChatId === "string"
      ? telegramChatId.trim()
      : existing.telegramChatId;

  db.prepare(
    `
    INSERT INTO user_settings (user_id, telegram_bot_token, telegram_chat_id, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      telegram_bot_token = excluded.telegram_bot_token,
      telegram_chat_id = excluded.telegram_chat_id,
      updated_at = CURRENT_TIMESTAMP
  `,
  ).run(String(userId), nextToken, nextChatId);

  return getSanitizedNotificationSettings(userId);
}

export {
  maskSecretToken,
  getUserNotificationSettings,
  getSanitizedNotificationSettings,
  upsertUserNotificationSettings,
};
