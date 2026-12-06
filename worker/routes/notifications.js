import { isValidTelegramBotToken, sendTelegramMessage, detectTelegramChatId } from "../notifications/telegram.js";

export function addNotificationRoutes({ app, getDB, requireAuth, requireSameOrigin }) {
  app.get("/api/settings/notifications", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const settings = await database.getSanitizedNotificationSettings(req.user.id, req.env); res.status(200).json({ status: "ok", settings }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.put("/api/settings/notifications", requireAuth, requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { telegramBotToken, telegramChatId, clearToken } = req.body || {};
      if (!clearToken && typeof telegramBotToken === "string" && telegramBotToken.trim() !== "" && !isValidTelegramBotToken(telegramBotToken)) return res.status(400).json({ status: "error", message: "Invalid Telegram Bot Token format. Expected format from @BotFather (e.g. 123456789:ABCdef...)." });
      const settings = await database.upsertUserNotificationSettings(req.user.id, { telegramBotToken, telegramChatId, clearToken });
      res.status(200).json({ status: "ok", message: "Notification settings saved", settings });
    } catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.post("/api/settings/notifications/test", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const saved = await database.getUserNotificationSettings(req.user.id); const bodyToken = typeof req.body?.telegramBotToken === "string" ? req.body.telegramBotToken.trim() : ""; const bodyChatId = typeof req.body?.telegramChatId === "string" ? req.body.telegramChatId.trim() : ""; const envToken = req.env?.TELEGRAM_BOT_TOKEN?.trim?.() ?? ""; const envChatId = req.env?.TELEGRAM_CHAT_ID?.trim?.() ?? ""; const botToken = bodyToken || (saved?.telegramBotToken ?? envToken); const chatId = bodyChatId || (saved?.telegramChatId ?? envChatId); if (!botToken || !chatId) return res.status(400).json({ status: "error", message: "Bot token and chat ID are required" }); const delivery = await sendTelegramMessage({ botToken, chatId, text: "✅ NCAP test notification: Your Telegram Bot connection is working!", parseMode: undefined }); if (!delivery.success) return res.status(400).json({ status: "error", message: delivery.error || "Telegram API error", delivery }); res.status(200).json({ status: "ok", message: "Test notification sent to Telegram", delivery }); }
    catch (err) { res.status(400).json({ status: "error", message: err.message || "Failed to send test notification" }); }
  });

  app.post("/api/settings/notifications/detect-chat", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const saved = await database.getUserNotificationSettings(req.user.id); const bodyToken = typeof req.body?.telegramBotToken === "string" ? req.body.telegramBotToken.trim() : ""; const envToken = req.env?.TELEGRAM_BOT_TOKEN?.trim?.() ?? ""; const botToken = bodyToken || (saved?.telegramBotToken ?? envToken); if (!botToken) return res.status(400).json({ status: "error", message: "Bot token is required" }); const detected = await detectTelegramChatId({ botToken }); res.status(200).json({ status: "ok", ...detected }); }
    catch (err) { res.status(400).json({ status: "error", message: err.message || "Could not detect Telegram Chat ID" }); }
  });
}