import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
  pingExtensionBridge,
  startExtensionRelay,
  syncExtensionScheduler,
} from "../utils/extensionBridge.js";
import { apiFetch } from "../utils/apiClient.js";
import { useAuth } from "../context/AuthContext.jsx";
import TelegramSettingsCard from "./TelegramSettingsCard.jsx";

function Nav2({
  nodes,
  edges,
  setNodes,
  setEdges,
  workflowId,
  setWorkflowId,
  workflowName,
  setWorkflowName,
  setShowResults,
  setExecutionOrder,
  setVariables,
  setNodeOutputs,
  setDisplayNodes,
}) {
  const [isRunning, setIsRunning] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Save modal state
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [overwriteTarget, setOverwriteTarget] = useState(null);

  // Load modal state
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [savedWorkflows, setSavedWorkflows] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [loadingWorkflowId, setLoadingWorkflowId] = useState(null);
  const [loadError, setLoadError] = useState("");

  // History modal state
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [runHistory, setRunHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [inspectingRunId, setInspectingRunId] = useState(null);

  // Telegram settings modal state
  const [showTelegramModal, setShowTelegramModal] = useState(false);

  // Schedule modal state
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleRecord, setScheduleRecord] = useState(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(true);
  const [scheduleType, setScheduleType] = useState("interval");
  const [scheduleIntervalMinutes, setScheduleIntervalMinutes] = useState(5);
  const [scheduleTimeOfDay, setScheduleTimeOfDay] = useState("09:00");
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleRunning, setScheduleRunning] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");

  // Guide & extension health modal state
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [extBridgeStatus, setExtBridgeStatus] = useState("idle");

  // Non-blocking status / error banner (works cleanly inside iframes)
  const [feedback, setFeedback] = useState(null);

  const checkExtensionStatus = async () => {
    setExtBridgeStatus("checking");
    const connected = await pingExtensionBridge(500);
    setExtBridgeStatus(connected ? "connected" : "missing");
  };

  const openGuideModal = () => {
    setShowGuideModal(true);
    checkExtensionStatus();
  };

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
  };

  const handleLogout = async () => {
    navigate("/login", { replace: true });
    await logout();
  };

  const openSaveModal = () => {
    setSaveNameInput(
      workflowName && workflowName !== "Untitled Automation" ? workflowName : "",
    );
    setSaveError("");
    setOverwriteTarget(null);
    setShowSaveModal(true);
  };

  const performSave = async (trimmedName, targetWorkflowId) => {
    const data = {
      name: trimmedName,
      nodes,
      edges,
    };

    const url = targetWorkflowId
      ? `/api/workflows/${targetWorkflowId}`
      : "/api/workflows";

    const response = await apiFetch(url, {
      method: targetWorkflowId ? "PUT" : "POST",
      body: JSON.stringify(data),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.message || `Save failed (${response.status})`);
    }

    const savedId = targetWorkflowId || result.workflowId;
    setWorkflowId(savedId);
    setWorkflowName(trimmedName);
    setShowSaveModal(false);
    setOverwriteTarget(null);
    showFeedback("success", `"${trimmedName}" saved successfully!`);
  };

  const handleSaveSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = saveNameInput.trim();
    if (!trimmedName) {
      setSaveError("Please enter a workflow name.");
      return;
    }

    setSaveError("");
    setIsSaving(true);
    try {
      const listResponse = await apiFetch("/api/workflows");
      const listResult = await listResponse.json().catch(() => ({}));
      if (!listResponse.ok) {
        throw new Error(
          listResult.message || `Failed to check workflows (${listResponse.status})`,
        );
      }

      const existingWorkflow = (listResult.workflows || []).find(
        (workflow) => workflow.name.toLowerCase() === trimmedName.toLowerCase(),
      );

      if (existingWorkflow && existingWorkflow.id !== workflowId) {
        setOverwriteTarget(existingWorkflow);
        setIsSaving(false);
        return;
      }

      let targetWorkflowId = null;
      if (existingWorkflow && existingWorkflow.id === workflowId) {
        targetWorkflowId = existingWorkflow.id;
      } else if (
        workflowId &&
        workflowName &&
        workflowName.toLowerCase() === trimmedName.toLowerCase()
      ) {
        targetWorkflowId = workflowId;
      }

      await performSave(trimmedName, targetWorkflowId);
    } catch (err) {
      setSaveError(err.message || "Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!overwriteTarget) return;
    setSaveError("");
    setIsSaving(true);
    try {
      await performSave(saveNameInput.trim(), overwriteTarget.id);
    } catch (err) {
      setSaveError(err.message || "Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  const openLoadModal = async () => {
    setShowLoadModal(true);
    setLoadError("");
    setIsLoadingList(true);
    try {
      const response = await apiFetch("/api/workflows");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to load workflows (${response.status})`,
        );
      }
      setSavedWorkflows(result.workflows || []);
    } catch (err) {
      setLoadError(err.message || "Failed to load saved workflows");
      setSavedWorkflows([]);
    } finally {
      setIsLoadingList(false);
    }
  };

  const handleSelectWorkflow = async (selectedWorkflow) => {
    setLoadError("");
    setLoadingWorkflowId(selectedWorkflow.id);
    try {
      const loadResponse = await apiFetch(
        `/api/workflows/${selectedWorkflow.id}`,
      );
      const loadResult = await loadResponse.json().catch(() => ({}));
      if (!loadResponse.ok) {
        throw new Error(
          loadResult.message || `Failed to load workflow (${loadResponse.status})`,
        );
      }

      const workflow = loadResult.workflow;
      setNodes(workflow.nodes || []);
      setEdges(workflow.edges || []);
      setWorkflowId(workflow.id);
      setWorkflowName(workflow.name);
      setShowLoadModal(false);
      showFeedback("success", `Loaded workflow "${workflow.name}"`);
    } catch (err) {
      setLoadError(err.message || "Load failed");
    } finally {
      setLoadingWorkflowId(null);
    }
  };

  const openHistoryModal = async () => {
    setShowHistoryModal(true);
    setHistoryError("");
    setIsLoadingHistory(true);
    try {
      const response = await apiFetch("/api/runs?limit=25");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to load execution history (${response.status})`,
        );
      }
      setRunHistory(result.runs || []);
    } catch (err) {
      setHistoryError(err.message || "Failed to load execution history");
      setRunHistory([]);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleInspectRun = async (runSummary) => {
    setHistoryError("");
    setInspectingRunId(runSummary.id);
    try {
      const response = await apiFetch(`/api/runs/${runSummary.id}`);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to load run details (${response.status})`,
        );
      }
      const runRecord = result.run;
      setDisplayNodes(nodes || []);
      setExecutionOrder(runRecord.executionOrder || []);
      setVariables(runRecord.variables || {});
      setNodeOutputs(runRecord.nodeOutputs || {});
      setShowHistoryModal(false);
      setShowResults(true);
    } catch (err) {
      setHistoryError(err.message || "Failed to inspect execution run");
    } finally {
      setInspectingRunId(null);
    }
  };

  const handleDeleteRun = async (runId) => {
    setHistoryError("");
    try {
      const response = await apiFetch(`/api/runs/${runId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to delete run (${response.status})`,
        );
      }
      setRunHistory((prev) => prev.filter((item) => item.id !== runId));
    } catch (err) {
      setHistoryError(err.message || "Failed to delete execution run");
    }
  };

  const deriveScheduleDefaultsFromNodes = () => {
    const intervalNode = (nodes || []).find((n) => n?.type === "interval");
    if (intervalNode) {
      const every = Number(intervalNode.data?.config?.every?.value) || 5;
      const unit = String(
        intervalNode.data?.config?.unit?.value || "Minutes",
      ).toLowerCase();
      let mins = every;
      if (unit === "seconds") mins = Math.max(0.5, Math.round((every / 60) * 100) / 100);
      if (unit === "hours") mins = every * 60;
      return {
        scheduleType: "interval",
        intervalMinutes: Math.max(0.5, mins),
        timeOfDay: "09:00",
      };
    }

    const scheduleNode = (nodes || []).find((n) => n?.type === "schedule");
    if (scheduleNode) {
      const freq = String(
        scheduleNode.data?.config?.frequency?.value || "Daily",
      ).toLowerCase();
      const time = String(scheduleNode.data?.config?.time?.value || "09:00");
      return {
        scheduleType: ["daily", "weekly", "monthly"].includes(freq)
          ? freq
          : "daily",
        intervalMinutes: 5,
        timeOfDay: time || "09:00",
      };
    }

    return {
      scheduleType: "interval",
      intervalMinutes: 5,
      timeOfDay: "09:00",
    };
  };

  const openScheduleModal = async () => {
    setShowScheduleModal(true);
    setScheduleError("");
    setScheduleNotice("");

    if (!workflowId) {
      setScheduleRecord(null);
      return;
    }

    setScheduleLoading(true);
    try {
      const response = await apiFetch(`/api/schedules/${workflowId}`);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to load schedule (${response.status})`,
        );
      }

      if (result.schedule) {
        setScheduleRecord(result.schedule);
        setScheduleEnabled(Boolean(result.schedule.enabled));
        setScheduleType(result.schedule.schedule_type || "interval");
        setScheduleIntervalMinutes(
          Number(result.schedule.interval_minutes) || 5,
        );
        setScheduleTimeOfDay(result.schedule.time_of_day || "09:00");
      } else {
        const defaults = deriveScheduleDefaultsFromNodes();
        setScheduleRecord(null);
        setScheduleEnabled(true);
        setScheduleType(defaults.scheduleType);
        setScheduleIntervalMinutes(defaults.intervalMinutes);
        setScheduleTimeOfDay(defaults.timeOfDay);
      }
    } catch (err) {
      setScheduleError(err.message || "Could not load schedule settings");
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!workflowId) return;
    setScheduleError("");
    setScheduleNotice("");
    setScheduleSaving(true);
    try {
      const cleanInterval = Math.max(
        0.5,
        Number(scheduleIntervalMinutes) || 5,
      );
      const response = await apiFetch(`/api/schedules/${workflowId}`, {
        method: "PUT",
        body: JSON.stringify({
          enabled: scheduleEnabled,
          scheduleType,
          intervalMinutes: cleanInterval,
          timeOfDay: scheduleTimeOfDay || "09:00",
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to save schedule (${response.status})`,
        );
      }

      setScheduleRecord(result.schedule);
      const sync = await syncExtensionScheduler().catch((err) => ({
        extensionDetected: false,
        synced: false,
        error: err?.message,
      }));

      if (sync.extensionDetected && sync.synced) {
        setScheduleNotice(
          `Schedule saved & synced to Chrome Extension (${sync.alarmCount} active background alarm${sync.alarmCount === 1 ? "" : "s"}).`,
        );
      } else if (sync.extensionDetected && sync.error) {
        setScheduleNotice(
          `Schedule saved in NCAP. Extension sync warning: ${sync.error}`,
        );
      } else {
        setScheduleNotice(
          "Schedule saved in NCAP. Load/reload the Final Form Bridge Chrome Extension to activate local background alarms.",
        );
      }
    } catch (err) {
      setScheduleError(err.message || "Could not save schedule");
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleResumeSchedule = async () => {
    if (!workflowId) return;
    setScheduleError("");
    setScheduleNotice("");
    setScheduleSaving(true);
    try {
      const response = await apiFetch(`/api/schedules/${workflowId}/resume`, {
        method: "POST",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to resume schedule (${response.status})`,
        );
      }
      setScheduleRecord(result.schedule);
      setScheduleEnabled(true);
      const sync = await syncExtensionScheduler().catch(() => ({
        extensionDetected: false,
        synced: false,
        alarmCount: 0,
      }));
      setScheduleNotice(
        sync.synced
          ? `Schedule resumed & extension alarms synced (${sync.alarmCount} active).`
          : "Schedule resumed.",
      );
    } catch (err) {
      setScheduleError(err.message || "Could not resume schedule");
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleDeleteSchedule = async () => {
    if (!workflowId || !scheduleRecord) return;
    setScheduleError("");
    setScheduleNotice("");
    setScheduleSaving(true);
    try {
      const response = await apiFetch(`/api/schedules/${workflowId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          result.message || `Failed to delete schedule (${response.status})`,
        );
      }
      setScheduleRecord(null);
      await syncExtensionScheduler().catch(() => {});
      setScheduleNotice("Schedule removed.");
    } catch (err) {
      setScheduleError(err.message || "Could not remove schedule");
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleRunScheduledNow = async () => {
    if (!workflowId || scheduleRunning) return;
    const usesBrowserNodes = (nodes || []).some((n) =>
      BROWSER_NODE_TYPES.has(n?.type),
    );
    setScheduleError("");
    setScheduleNotice("");
    setScheduleRunning(true);
    const relay = await startExtensionRelay();
    if (usesBrowserNodes && !relay.connected) {
      relay.stop();
      setScheduleRunning(false);
      setScheduleError(
        "Chrome Extension bridge not detected on this tab. Enable/reload the extension in chrome://extensions before running browser steps.",
      );
      return;
    }

    try {
      const response = await apiFetch(`/api/schedules/${workflowId}/run`, {
        method: "POST",
        body: JSON.stringify({ force: true }),
      });
      const result = await response.json().catch(() => ({}));
      if (result.schedule) {
        setScheduleRecord(result.schedule);
      }

      if (result.status === "skipped_overlap") {
        setScheduleNotice(
          result.message || "Previous run is still in progress; skipped.",
        );
        return;
      }

      if (!response.ok) {
        if (result.status === "paused") {
          await syncExtensionScheduler().catch(() => {});
        }
        setScheduleError(
          result.message || `Scheduled run failed (${response.status})`,
        );
        return;
      }

      setDisplayNodes(result.result?.nodes || nodes || []);
      setExecutionOrder(result.result?.executionOrder || []);
      setVariables(result.result?.variables || {});
      setNodeOutputs(result.result?.nodeOutputs || {});
      setShowScheduleModal(false);
      setShowResults(true);
      showFeedback("success", "Scheduled workflow run completed!");
    } catch (err) {
      setScheduleError(err.message || "Could not run scheduled workflow");
    } finally {
      relay.stop();
      setScheduleRunning(false);
    }
  };

  const BROWSER_NODE_TYPES = new Set([
    "target_tab",
    "openwebsite",
    "click",
    "text",
    "find_element",
    "read_text",
    "extract_data",
  ]);

  const run = async () => {
    if (isRunning) return;
    const usesBrowserNodes = (nodes || []).some((n) =>
      BROWSER_NODE_TYPES.has(n?.type),
    );
    setIsRunning(true);
    setFeedback(null);
    const relay = await startExtensionRelay();
    if (usesBrowserNodes && !relay.connected) {
      relay.stop();
      setIsRunning(false);
      showFeedback(
        "error",
        "Final Form Bridge Chrome Extension was not detected on this tab. Make sure the extension is enabled and reloaded in chrome://extensions, then refresh this page and try again.",
      );
      return;
    }
    try {
      const data = {
        nodes,
        edges,
        workflowId: workflowId || null,
        workflowName: workflowName || "Untitled Automation",
      };
      const response = await apiFetch("/run-automation", {
        method: "POST",
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        showFeedback(
          "error",
          "Workflow failed: " + (result.message || `Error ${response.status}`),
        );
        return;
      }
      setDisplayNodes(result.result.nodes);
      setShowResults(true);
      setExecutionOrder(result.result.executionOrder);
      setVariables(result.result.variables);
      setNodeOutputs(result.result.nodeOutputs);
    } catch (err) {
      showFeedback("error", "Could not contact the backend: " + err.message);
    } finally {
      relay.stop();
      setIsRunning(false);
    }
  };

  return (
    <>
      <nav className="h-20 bg-white w-full flex shrink-0 justify-between items-center p-5 border-b border-gray-200">
        <div className="flex gap-5 items-center min-w-0">
          <Link
            to="/my-automations"
            className="text-gray-600 py-1 px-3 rounded-xl hover:bg-gray-100 transition font-semibold whitespace-nowrap"
          >
            {"<-"} Back
          </Link>
          <div className="h-5 w-0 border border-gray-200"></div>
          <div className="font-bold py-1 px-2 rounded-xl hover:bg-gray-100 transition truncate max-w-[240px]">
            {workflowName || "Untitled Automation"}
          </div>
          <div className="border-2 border-green-200 rounded-2xl py-1 px-3 text-green-700 font-semibold bg-green-100 text-[80%] whitespace-nowrap">
            {workflowId ? "SAVED" : "DRAFT"}
          </div>
        </div>
        <div className="flex gap-3 items-center shrink-0">
          {user?.email && (
            <span
              title={user.email}
              className="text-sm text-gray-500 font-medium hidden lg:inline max-w-[180px] truncate"
            >
              {user.email}
            </span>
          )}
          <div className="h-5 w-0 border border-gray-200"></div>
          <button
            type="button"
            className="py-1.5 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 cursor-pointer font-medium"
            onClick={openSaveModal}
          >
            Save
          </button>
          <button
            type="button"
            className="py-1.5 px-3 rounded-xl hover:bg-indigo-100 transition border border-gray-300 cursor-pointer font-medium"
            onClick={openLoadModal}
          >
            Load
          </button>
          <button
            type="button"
            className="py-1.5 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 cursor-pointer font-medium"
            onClick={openHistoryModal}
          >
            History
          </button>
          <button
            type="button"
            className="py-1.5 px-3 rounded-xl hover:bg-indigo-50 transition border border-gray-300 cursor-pointer font-medium"
            onClick={openScheduleModal}
          >
            Schedule
          </button>
          <button
            type="button"
            className="py-1.5 px-3 rounded-xl hover:bg-indigo-50 transition border border-gray-300 cursor-pointer font-medium"
            onClick={() => setShowTelegramModal(true)}
          >
            Telegram
          </button>
          <button
            type="button"
            className="py-1.5 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 cursor-pointer font-medium"
            onClick={openGuideModal}
          >
            Guide
          </button>
          <button
            type="button"
            disabled={isRunning}
            className={`py-1.5 px-3 rounded-xl transition text-white font-semibold ${isRunning ? "bg-indigo-400 cursor-not-allowed" : "bg-indigo-600 hover:bg-indigo-700 cursor-pointer"}`}
            onClick={run}
          >
            {isRunning ? "Running..." : "Demo Run"}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="py-1.5 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 text-gray-700 cursor-pointer font-medium"
          >
            Logout
          </button>
        </div>
      </nav>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`px-5 py-2.5 text-sm font-medium flex items-center justify-between gap-3 border-b ${
            feedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-green-50 border-green-200 text-green-800"
          }`}
        >
          <span>{feedback.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {feedback.type === "error" &&
              /(telegram|chat id|bot)/i.test(feedback.message || "") && (
                <button
                  type="button"
                  onClick={() => setShowTelegramModal(true)}
                  className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Fix Telegram Settings
                </button>
              )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer font-bold"
              aria-label="Dismiss message"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {showSaveModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-workflow-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2
                id="save-workflow-title"
                className="text-lg font-bold text-gray-900"
              >
                Save Workflow
              </h2>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="text-gray-500 hover:text-gray-800 font-bold px-2 py-1 rounded cursor-pointer"
                aria-label="Close save dialog"
              >
                ✕
              </button>
            </div>

            {saveError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
              >
                {saveError}
              </div>
            )}

            {overwriteTarget ? (
              <div className="flex flex-col gap-4">
                <p className="text-sm text-gray-700">
                  A workflow named{" "}
                  <span className="font-semibold">"{saveNameInput.trim()}"</span>{" "}
                  already exists in your account. Do you want to overwrite it?
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setOverwriteTarget(null)}
                    className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleConfirmOverwrite}
                    className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                  >
                    {isSaving ? "Saving..." : "Overwrite"}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="save-workflow-name"
                    className="text-sm font-semibold text-gray-700"
                  >
                    Workflow Name
                  </label>
                  <input
                    id="save-workflow-name"
                    type="text"
                    autoFocus
                    required
                    value={saveNameInput}
                    onChange={(e) => setSaveNameInput(e.target.value)}
                    placeholder="e.g. Daily Attendance Monitor"
                    className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setShowSaveModal(false)}
                    className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                  >
                    {isSaving ? "Saving..." : "Save Workflow"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showLoadModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="load-workflow-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4 max-h-[80vh]">
            <div className="flex items-center justify-between">
              <h2
                id="load-workflow-title"
                className="text-lg font-bold text-gray-900"
              >
                Load Saved Workflow
              </h2>
              <button
                type="button"
                onClick={() => setShowLoadModal(false)}
                className="text-gray-500 hover:text-gray-800 font-bold px-2 py-1 rounded cursor-pointer"
                aria-label="Close load dialog"
              >
                ✕
              </button>
            </div>

            {loadError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
              >
                {loadError}
              </div>
            )}

            <div className="overflow-y-auto flex-1 flex flex-col gap-2">
              {isLoadingList ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  Loading your saved workflows...
                </div>
              ) : savedWorkflows.length === 0 ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  No saved workflows found for your account yet.
                </div>
              ) : (
                savedWorkflows.map((wf) => (
                  <div
                    key={wf.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-900 truncate">
                        {wf.name}
                      </div>
                      <div className="text-xs text-gray-500">
                        Updated: {wf.updated_at || wf.created_at}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={loadingWorkflowId === wf.id}
                      onClick={() => handleSelectWorkflow(wf)}
                      className="py-1.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer shrink-0"
                    >
                      {loadingWorkflowId === wf.id ? "Loading..." : "Load"}
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowLoadModal(false)}
                className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="run-history-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4 max-h-[82vh]">
            <div className="flex items-center justify-between">
              <h2
                id="run-history-title"
                className="text-lg font-bold text-gray-900"
              >
                Execution History
              </h2>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="text-gray-500 hover:text-gray-800 font-bold px-2 py-1 rounded cursor-pointer"
                aria-label="Close history dialog"
              >
                ✕
              </button>
            </div>

            {historyError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
              >
                {historyError}
              </div>
            )}

            <div className="overflow-y-auto flex-1 flex flex-col gap-2">
              {isLoadingHistory ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  Loading execution runs...
                </div>
              ) : runHistory.length === 0 ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  No workflow runs recorded yet. Click "Demo Run" to record your
                  first run.
                </div>
              ) : (
                runHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 hover:border-indigo-300 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                            item.status === "success"
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {item.status}
                        </span>
                        <span className="font-semibold text-gray-900 truncate">
                          {item.workflow_name}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {item.started_at} · {item.duration_ms}ms ·{" "}
                        {item.nodes_executed} nodes
                      </div>
                      {item.error_message && (
                        <div className="text-xs text-red-600 mt-1 break-words">
                          {item.error_message}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={inspectingRunId === item.id}
                        onClick={() => handleInspectRun(item)}
                        className="py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {inspectingRunId === item.id ? "Loading..." : "Inspect"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRun(item.id)}
                        className="py-1.5 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showScheduleModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-workflow-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2
                id="schedule-workflow-title"
                className="text-lg font-bold text-gray-900"
              >
                Background Schedule
              </h2>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-gray-500 hover:text-gray-800 font-bold px-2 py-1 rounded cursor-pointer"
                aria-label="Close schedule dialog"
              >
                ✕
              </button>
            </div>

            {!workflowId ? (
              <div className="flex flex-col gap-4 py-2">
                <p className="text-sm text-gray-700">
                  Save this workflow first before enabling a local background
                  schedule.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScheduleModal(false)}
                    className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowScheduleModal(false);
                      openSaveModal();
                    }}
                    className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                  >
                    Save Workflow
                  </button>
                </div>
              </div>
            ) : scheduleLoading ? (
              <div className="py-8 text-center text-gray-500 text-sm">
                Loading schedule settings...
              </div>
            ) : (
              <form
                onSubmit={handleSaveSchedule}
                className="flex flex-col gap-4"
              >
                {scheduleError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
                  >
                    {scheduleError}
                  </div>
                )}

                {scheduleNotice && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm font-medium"
                  >
                    {scheduleNotice}
                  </div>
                )}

                {scheduleRecord?.paused_reason && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold">
                        Paused ({scheduleRecord.paused_reason})
                      </div>
                      <div className="text-xs mt-0.5">
                        Sign in to the target portal manually in Chrome, then
                        click Resume.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={scheduleSaving}
                      onClick={handleResumeSchedule}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Resume
                    </button>
                  </div>
                )}

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-gray-200 cursor-pointer">
                  <div>
                    <div className="font-semibold text-sm text-gray-900">
                      Enable Background Schedule
                    </div>
                    <div className="text-xs text-gray-500">
                      Runs automatically via Chrome Extension alarms even when
                      this editor tab is closed.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={scheduleEnabled}
                    onChange={(e) => setScheduleEnabled(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="schedule-mode"
                      className="text-sm font-semibold text-gray-700"
                    >
                      Trigger Mode
                    </label>
                    <select
                      id="schedule-mode"
                      value={scheduleType}
                      onChange={(e) => setScheduleType(e.target.value)}
                      className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    >
                      <option value="interval">Interval (Every N min)</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>

                  {scheduleType === "interval" ? (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="schedule-interval-minutes"
                        className="text-sm font-semibold text-gray-700"
                      >
                        Every (minutes, min 0.5)
                      </label>
                      <input
                        id="schedule-interval-minutes"
                        type="number"
                        min="0.5"
                        max="10080"
                        step="0.5"
                        value={scheduleIntervalMinutes}
                        onChange={(e) =>
                          setScheduleIntervalMinutes(e.target.value)
                        }
                        className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="schedule-time-of-day"
                        className="text-sm font-semibold text-gray-700"
                      >
                        Time of Day (HH:MM)
                      </label>
                      <input
                        id="schedule-time-of-day"
                        type="time"
                        value={scheduleTimeOfDay}
                        onChange={(e) => setScheduleTimeOfDay(e.target.value)}
                        className="px-3 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  )}
                </div>

                {scheduleRecord && (
                  <div className="p-3 rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-600 flex flex-col gap-1">
                    <div>
                      <span className="font-semibold text-gray-800">
                        Last Status:
                      </span>{" "}
                      {scheduleRecord.last_status || "Never run yet"}
                    </div>
                    <div>
                      <span className="font-semibold text-gray-800">
                        Last Run:
                      </span>{" "}
                      {scheduleRecord.last_run_at || "—"}
                    </div>
                    <div>
                      <span className="font-semibold text-gray-800">
                        Next Scheduled Run:
                      </span>{" "}
                      {scheduleRecord.next_run_at || "Disabled / Paused"}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={scheduleRunning || scheduleSaving}
                      onClick={handleRunScheduledNow}
                      className="py-2 px-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold cursor-pointer"
                    >
                      {scheduleRunning ? "Running..." : "Run Now (Scheduled)"}
                    </button>
                    {scheduleRecord && (
                      <button
                        type="button"
                        disabled={scheduleSaving || scheduleRunning}
                        onClick={handleDeleteSchedule}
                        className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowScheduleModal(false)}
                      className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={scheduleSaving || scheduleRunning}
                      className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                    >
                      {scheduleSaving ? "Saving..." : "Save & Sync Extension"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showTelegramModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Telegram Notification Settings"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <TelegramSettingsCard
              onClose={() => setShowTelegramModal(false)}
              onSaved={() =>
                showFeedback(
                  "success",
                  "Telegram settings updated. You can now re-run your workflow.",
                )
              }
            />
          </div>
        </div>
      )}
      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ncap-guide-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-xl bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2
                id="ncap-guide-title"
                className="text-lg font-bold text-gray-900"
              >
                NCAP Quick Setup &amp; Extension Guide
              </h2>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="text-gray-500 hover:text-gray-800 font-bold px-2 py-1 rounded cursor-pointer"
                aria-label="Close guide dialog"
              >
                ✕
              </button>
            </div>

            <div className="p-4 rounded-xl border border-gray-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-gray-900">
                  Chrome Extension Bridge
                </div>
                <div className="text-xs text-gray-600 mt-0.5">
                  {extBridgeStatus === "connected"
                    ? "Connected — Demo Run, Selector Picker, and background chrome.alarms are ready."
                    : extBridgeStatus === "checking"
                      ? "Checking extension bridge..."
                      : "Not detected on this tab. Load or reload the unpacked Extension folder in chrome://extensions and refresh this page."}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                    extBridgeStatus === "connected"
                      ? "bg-green-100 text-green-700"
                      : extBridgeStatus === "checking"
                        ? "bg-gray-100 text-gray-600"
                        : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {extBridgeStatus === "connected"
                    ? "Connected"
                    : extBridgeStatus === "checking"
                      ? "Checking"
                      : "Not Detected"}
                </span>
                <button
                  type="button"
                  onClick={checkExtensionStatus}
                  className="px-3 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold cursor-pointer"
                >
                  Recheck
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 text-sm text-gray-700">
              <div className="p-3 rounded-xl border border-gray-200">
                <div className="font-bold text-gray-900">
                  1. Attach to an Open Portal Tab
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  Sign into your campus/web portal manually in Chrome, then add
                  a <span className="font-semibold">Target Tab</span> block
                  (e.g. URL contains <span className="font-mono">vtop</span>)
                  instead of storing portal passwords in workflows.
                </p>
              </div>
              <div className="p-3 rounded-xl border border-gray-200">
                <div className="font-bold text-gray-900">
                  2. Capture Selectors Visually
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  Click any browser node (Click, Read text, Extract Data) and
                  press <span className="font-semibold">Pick from Tab</span> in
                  the right Config inspector to point-and-click any page element
                  without opening DevTools.
                </p>
              </div>
              <div className="p-3 rounded-xl border border-gray-200">
                <div className="font-bold text-gray-900">
                  3. Detect Changes &amp; Schedule Background Alerts
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  Wire <span className="font-semibold">Compare / Diff</span>{" "}
                  into <span className="font-semibold">Condition</span> (
                  <span className="font-mono">{"{{diff.hasChanged}} == true"}</span>
                  ) and <span className="font-semibold">Send Notification</span>
                  , then click <span className="font-semibold">Schedule</span>{" "}
                  to run locally via Chrome Extension alarms even when the
                  editor tab is closed.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900">
              <div className="font-bold mb-1">Variable Cheatsheet</div>
              <div className="font-mono space-y-0.5">
                <div>{"{{extracted_text}} · {{extracted_data}}"}</div>
                <div>{"{{diff.hasChanged}} · {{diff.summaryText}}"}</div>
                <div>{"{{diff.added.length}} · {{extracted_data[0].col}}"}</div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default Nav2;
