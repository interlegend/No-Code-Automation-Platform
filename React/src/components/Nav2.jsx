import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { startExtensionRelay } from "../utils/extensionBridge.js";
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

  // Non-blocking status / error banner (works cleanly inside iframes)
  const [feedback, setFeedback] = useState(null);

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
            onClick={() => setShowTelegramModal(true)}
          >
            Telegram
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
    </>
  );
}

export default Nav2;
