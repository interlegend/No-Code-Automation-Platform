import { useEffect, useState } from "react";
import { apiFetch } from "../utils/apiClient.js";

function TelegramSettingsCard({ onClose = null, onSaved = null }) {
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [hasSavedToken, setHasSavedToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState("");
  const [envConfigured, setEnvConfigured] = useState(false);
  const [botTokenInput, setBotTokenInput] = useState("");
  const [chatIdInput, setChatIdInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [detectingChat, setDetectingChat] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setSettingsLoading(true);
    apiFetch("/api/settings/notifications")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || "Failed to load notification settings");
        }
        return data.settings;
      })
      .then((settings) => {
        if (cancelled || !settings) return;
        setConfigured(Boolean(settings.configured));
        setHasSavedToken(Boolean(settings.hasSavedToken));
        setMaskedToken(settings.maskedToken || "");
        setEnvConfigured(Boolean(settings.envConfigured));
        setChatIdInput(settings.telegramChatId || "");
      })
      .catch((err) => {
        if (cancelled) return;
        setFeedback({
          type: "error",
          message: err.message || "Could not load notification settings",
        });
      })
      .finally(() => {
        if (!cancelled) setSettingsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const applySanitizedSettings = (settings) => {
    if (!settings) return;
    setConfigured(Boolean(settings.configured));
    setHasSavedToken(Boolean(settings.hasSavedToken));
    setMaskedToken(settings.maskedToken || "");
    setEnvConfigured(Boolean(settings.envConfigured));
    setChatIdInput(settings.telegramChatId || "");
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSavingSettings(true);
    try {
      const payload = {
        telegramChatId: chatIdInput.trim(),
      };
      if (botTokenInput.trim() !== "") {
        payload.telegramBotToken = botTokenInput.trim();
      }

      const res = await apiFetch("/api/settings/notifications", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to save notification settings");
      }

      applySanitizedSettings(data.settings);
      setBotTokenInput("");
      setFeedback({
        type: "success",
        message: "Telegram notification settings saved securely on the server.",
      });
      if (onSaved) onSaved(data.settings);
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to save notification settings",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClearSavedToken = async () => {
    setFeedback(null);
    setSavingSettings(true);
    try {
      const res = await apiFetch("/api/settings/notifications", {
        method: "PUT",
        body: JSON.stringify({
          clearToken: true,
          telegramChatId: chatIdInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to clear saved token");
      }
      applySanitizedSettings(data.settings);
      setBotTokenInput("");
      setFeedback({
        type: "success",
        message: "Saved Telegram Bot Token cleared.",
      });
      if (onSaved) onSaved(data.settings);
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to clear saved token",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestTelegram = async () => {
    setFeedback(null);
    setTestingTelegram(true);
    try {
      const payload = {};
      if (botTokenInput.trim()) {
        payload.telegramBotToken = botTokenInput.trim();
      }
      if (chatIdInput.trim()) {
        payload.telegramChatId = chatIdInput.trim();
      }

      const res = await apiFetch("/api/settings/notifications/test", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Telegram test message failed");
      }

      setFeedback({
        type: "success",
        message: "Test notification sent! Check your Telegram chat.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.message || "Telegram test message failed",
      });
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleDetectChatId = async () => {
    setFeedback(null);
    setDetectingChat(true);
    try {
      const payload = {};
      if (botTokenInput.trim()) {
        payload.telegramBotToken = botTokenInput.trim();
      }

      const res = await apiFetch("/api/settings/notifications/detect-chat", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Could not detect Chat ID");
      }

      const detectedChatId = data.chatId || data.chatIds?.[0] || "";
      setChatIdInput(detectedChatId);
      setFeedback({
        type: "success",
        message: `Detected Chat ID ${detectedChatId}${data.label ? ` (${data.label})` : ""}. Click "Save Settings" to store it.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.message || "Could not detect Chat ID",
      });
    } finally {
      setDetectingChat(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 flex flex-col gap-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Telegram Notification Settings
          </h2>
          <p className="text-sm text-gray-500">
            Zero-cost instant workflow alerts stored securely on the backend.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
              configured
                ? "bg-green-100 text-green-700"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {configured
              ? hasSavedToken
                ? "Configured"
                : "Server Default Active"
              : "Not Configured"}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-gray-500 hover:text-gray-800 font-bold px-2 py-1 rounded cursor-pointer"
              aria-label="Close Telegram settings dialog"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 space-y-1.5">
        <div className="font-semibold text-sm">
          How to get free Telegram credentials:
        </div>
        <div>
          1. Message <span className="font-mono font-semibold">@BotFather</span>{" "}
          on Telegram and run <span className="font-mono">/newbot</span> to
          receive your Bot Token.
        </div>
        <div>
          2. Open your newly created bot in Telegram and send{" "}
          <span className="font-mono font-semibold">/start</span> (or{" "}
          <span className="font-semibold">hi</span>) so it can message you.
        </div>
        <div>
          3. Click <span className="font-semibold">Detect My Chat ID</span>{" "}
          below (or message{" "}
          <span className="font-mono font-semibold">@userinfobot</span>) for your
          personal numeric Chat ID. Never enter the numbers from your Bot Token.
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`p-3 rounded-xl text-sm font-medium border ${
            feedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-green-50 border-green-200 text-green-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {settingsLoading ? (
        <div className="text-sm text-gray-500 py-4">
          Loading notification settings...
        </div>
      ) : (
        <form onSubmit={handleSaveSettings} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="telegram-bot-token"
                className="text-sm font-semibold text-gray-700"
              >
                Telegram Bot Token
              </label>
              {hasSavedToken && (
                <span className="text-xs font-mono text-gray-500">
                  Saved: {maskedToken}
                </span>
              )}
            </div>
            <input
              id="telegram-bot-token"
              type="password"
              autoComplete="off"
              value={botTokenInput}
              onChange={(e) => setBotTokenInput(e.target.value)}
              placeholder={
                hasSavedToken
                  ? "Leave blank to keep saved token, or paste a new one"
                  : envConfigured
                    ? "Using server default unless overridden here"
                    : "123456789:ABCdefGHIjklMNOpqrsTUVwxyz..."
              }
              className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="telegram-chat-id"
              className="text-sm font-semibold text-gray-700"
            >
              Default Telegram Chat ID
            </label>
            <div className="flex gap-2">
              <input
                id="telegram-chat-id"
                type="text"
                value={chatIdInput}
                onChange={(e) => setChatIdInput(e.target.value)}
                placeholder="e.g. 987654321 or -1001234567890"
                className="flex-1 px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
              <button
                type="button"
                disabled={detectingChat || savingSettings || testingTelegram}
                onClick={handleDetectChatId}
                className="px-3.5 py-2.5 rounded-xl border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer transition whitespace-nowrap disabled:opacity-50"
              >
                {detectingChat ? "Detecting..." : "Detect My Chat ID"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={testingTelegram || savingSettings || detectingChat}
                onClick={handleTestTelegram}
                className="py-2 px-4 rounded-xl border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-sm font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {testingTelegram ? "Sending..." : "Send Test Message"}
              </button>
              {hasSavedToken && (
                <button
                  type="button"
                  disabled={savingSettings || testingTelegram || detectingChat}
                  onClick={handleClearSavedToken}
                  className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer transition disabled:opacity-50"
                >
                  Clear Saved Token
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={savingSettings || testingTelegram || detectingChat}
              className="py-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer transition disabled:opacity-50"
            >
              {savingSettings ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default TelegramSettingsCard;
