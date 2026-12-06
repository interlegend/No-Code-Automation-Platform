function maskSecretToken(token) {
  if (!token || typeof token !== "string") return "";
  const trimmed = token.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

export function createUserSettingsModule(db) {
  return {
    maskSecretToken,
    async getUserNotificationSettings(userId) {
      if (!userId) return { telegramBotToken: "", telegramChatId: "", updatedAt: null };
      const row = await db.get(
        `SELECT telegram_bot_token, telegram_chat_id, updated_at FROM user_settings WHERE user_id = ?`,
        [String(userId)]
      );
      return {
        telegramBotToken: row?.telegram_bot_token || "",
        telegramChatId: row?.telegram_chat_id || "",
        updatedAt: row?.updated_at || null,
      };
    },
    async getSanitizedNotificationSettings(userId, env) {
      const saved = await this.getUserNotificationSettings(userId);
      const envToken = (env?.TELEGRAM_BOT_TOKEN || "").trim();
      const envChatId = (env?.TELEGRAM_CHAT_ID || "").trim();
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
    },
    async upsertUserNotificationSettings(userId, { telegramBotToken, telegramChatId, clearToken = false } = {}) {
      if (!userId) return null;
      const existing = await this.getUserNotificationSettings(userId);
      let nextToken = existing.telegramBotToken;
      if (clearToken) nextToken = "";
      else if (typeof telegramBotToken === "string" && telegramBotToken.trim() !== "") nextToken = telegramBotToken.trim();
      const nextChatId = typeof telegramChatId === "string" ? telegramChatId.trim() : existing.telegramChatId;
      await db.run(
        `INSERT INTO user_settings (user_id, telegram_bot_token, telegram_chat_id, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id) DO UPDATE SET
           telegram_bot_token = excluded.telegram_bot_token,
           telegram_chat_id = excluded.telegram_chat_id,
           updated_at = CURRENT_TIMESTAMP`,
        [String(userId), nextToken, nextChatId]
      );
      return this.getSanitizedNotificationSettings(userId, {});
    },
  };
}