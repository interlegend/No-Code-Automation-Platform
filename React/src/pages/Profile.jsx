import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Nav from "../components/Nav.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { apiFetch } from "../utils/apiClient.js";

function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Telegram settings state
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [hasSavedToken, setHasSavedToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState("");
  const [envConfigured, setEnvConfigured] = useState(false);
  const [botTokenInput, setBotTokenInput] = useState("");
  const [chatIdInput, setChatIdInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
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

  const handleLogout = async () => {
    navigate("/login", { replace: true });
    await logout();
  };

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

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Nav />
      <div className="w-full max-w-2xl mx-auto px-6 py-10 flex flex-col gap-8">
        <div className="bg-white border border-gray-200 rounded-2xl p-8 flex flex-col gap-6 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Account Profile</h1>
            <p className="text-sm text-gray-500">
              Signed-in session details for workflow isolation
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t border-b border-gray-100 py-4 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500 font-medium">Email</span>
              <span className="font-semibold text-gray-900">{user?.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 font-medium">User ID</span>
              <span className="font-mono text-gray-700">{user?.id}</span>
            </div>
            {user?.created_at && (
              <div className="flex justify-between">
                <span className="text-gray-500 font-medium">Member Since</span>
                <span className="text-gray-700">{user.created_at}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleLogout}
              className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer transition"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Telegram Notification Settings Card */}
        <div className="bg-white border border-gray-200 rounded-2xl p-8 flex flex-col gap-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                Telegram Notification Settings
              </h2>
              <p className="text-sm text-gray-500">
                Zero-cost instant workflow alerts stored securely on the backend.
              </p>
            </div>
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
          </div>

          <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 space-y-1.5">
            <div className="font-semibold text-sm">How to get free Telegram credentials:</div>
            <div>
              1. Message <span className="font-mono font-semibold">@BotFather</span> on Telegram and run{" "}
              <span className="font-mono">/newbot</span> to receive your Bot Token.
            </div>
            <div>
              2. Open your newly created bot in Telegram and click{" "}
              <span className="font-semibold">Start</span> so it can message you.
            </div>
            <div>
              3. Message <span className="font-mono font-semibold">@userinfobot</span> to copy your numeric Chat ID.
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
                <input
                  id="telegram-chat-id"
                  type="text"
                  value={chatIdInput}
                  onChange={(e) => setChatIdInput(e.target.value)}
                  placeholder="e.g. 987654321 or -1001234567890"
                  className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={testingTelegram || savingSettings}
                    onClick={handleTestTelegram}
                    className="py-2 px-4 rounded-xl border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-sm font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    {testingTelegram ? "Sending..." : "Send Test Message"}
                  </button>
                  {hasSavedToken && (
                    <button
                      type="button"
                      disabled={savingSettings || testingTelegram}
                      onClick={handleClearSavedToken}
                      className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer transition disabled:opacity-50"
                    >
                      Clear Saved Token
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingSettings || testingTelegram}
                  className="py-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer transition disabled:opacity-50"
                >
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default Profile;