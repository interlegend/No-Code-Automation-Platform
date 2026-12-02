import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Nav from "../components/Nav.jsx";
import Searchbar from "../components/Searchbar.jsx";
import Execution_results from "../components/Execution_results.jsx";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import { apiFetch } from "../utils/apiClient.js";
import {
  startExtensionRelay,
  syncExtensionScheduler,
} from "../utils/extensionBridge.js";

function formatStoragePreview(value) {
  if (value === null) return "null";
  if (value === undefined) return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return "[Object]";
    }
  }
  return String(value);
}

function My_Automations({ search, setsearch }) {
  const [activeTab, setActiveTab] = useState("workflows");

  // Workflows state
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Execution History state
  const [runs, setRuns] = useState([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsError, setRunsError] = useState("");
  const [inspectedRun, setInspectedRun] = useState(null);
  const [loadingRunDetailId, setLoadingRunDetailId] = useState(null);

  // Persistent Storage state
  const [storageItems, setStorageItems] = useState([]);
  const [storageLoading, setStorageLoading] = useState(false);
  const [storageError, setStorageError] = useState("");

  // Schedules state
  const [schedules, setSchedules] = useState([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);
  const [schedulesError, setSchedulesError] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [busyScheduleId, setBusyScheduleId] = useState(null);

  const navigate = useNavigate();

  const fetchWorkflows = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/api/workflows");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to load workflows");
      }
      setWorkflows(data.workflows || []);
    } catch (err) {
      setError(err.message || "Failed to load workflows");
    } finally {
      setLoading(false);
    }
  };

  const fetchRuns = async () => {
    setRunsLoading(true);
    setRunsError("");
    try {
      const response = await apiFetch("/api/runs?limit=50");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to load execution history");
      }
      setRuns(data.runs || []);
    } catch (err) {
      setRunsError(err.message || "Failed to load execution history");
    } finally {
      setRunsLoading(false);
    }
  };

  const fetchStorage = async () => {
    setStorageLoading(true);
    setStorageError("");
    try {
      const response = await apiFetch("/api/storage");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to load stored values");
      }
      setStorageItems(data.items || []);
    } catch (err) {
      setStorageError(err.message || "Failed to load stored values");
    } finally {
      setStorageLoading(false);
    }
  };

  const fetchSchedules = async () => {
    setSchedulesLoading(true);
    setSchedulesError("");
    try {
      const response = await apiFetch("/api/schedules");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to load schedules");
      }
      setSchedules(data.schedules || []);
    } catch (err) {
      setSchedulesError(err.message || "Failed to load schedules");
    } finally {
      setSchedulesLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows();
  }, []);

  useEffect(() => {
    if (activeTab === "history") {
      fetchRuns();
    } else if (activeTab === "storage") {
      fetchStorage();
    } else if (activeTab === "schedules") {
      fetchSchedules();
    }
  }, [activeTab]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      const response = await apiFetch(`/api/workflows/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete workflow");
      }
      setWorkflows((prev) => prev.filter((wf) => wf.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || "Failed to delete workflow");
    } finally {
      setDeleting(false);
    }
  };

  const handleInspectRun = async (runId) => {
    setRunsError("");
    setLoadingRunDetailId(runId);
    try {
      const response = await apiFetch(`/api/runs/${runId}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to load run details");
      }
      setInspectedRun(data.run);
    } catch (err) {
      setRunsError(err.message || "Failed to load run details");
    } finally {
      setLoadingRunDetailId(null);
    }
  };

  const handleDeleteRun = async (runId) => {
    setRunsError("");
    try {
      const response = await apiFetch(`/api/runs/${runId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete run");
      }
      setRuns((prev) => prev.filter((r) => r.id !== runId));
    } catch (err) {
      setRunsError(err.message || "Failed to delete run");
    }
  };

  const handleDeleteStorageKey = async (key) => {
    setStorageError("");
    try {
      const response = await apiFetch(
        `/api/storage/${encodeURIComponent(key)}`,
        {
          method: "DELETE",
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete storage key");
      }
      setStorageItems((prev) => prev.filter((item) => item.key !== key));
    } catch (err) {
      setStorageError(err.message || "Failed to delete storage key");
    }
  };

  const handleSyncExtension = async () => {
    setSchedulesError("");
    setScheduleNotice("");
    const sync = await syncExtensionScheduler().catch((err) => ({
      extensionDetected: false,
      synced: false,
      error: err?.message,
    }));
    if (sync.extensionDetected && sync.synced) {
      setScheduleNotice(
        `Synced ${sync.alarmCount} active background alarm${sync.alarmCount === 1 ? "" : "s"} to Chrome Extension.`,
      );
    } else if (sync.extensionDetected && sync.error) {
      setSchedulesError(sync.error);
    } else {
      setSchedulesError(
        "Chrome Extension bridge not detected on this tab. Load/reload the unpacked extension in chrome://extensions and refresh.",
      );
    }
  };

  const handleToggleSchedule = async (item) => {
    setSchedulesError("");
    setScheduleNotice("");
    setBusyScheduleId(item.workflow_id);
    try {
      const response = await apiFetch(`/api/schedules/${item.workflow_id}`, {
        method: "PUT",
        body: JSON.stringify({
          enabled: !item.enabled,
          scheduleType: item.schedule_type,
          intervalMinutes: item.interval_minutes,
          timeOfDay: item.time_of_day,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Could not update schedule");
      }
      setSchedules((prev) =>
        prev.map((s) =>
          s.workflow_id === item.workflow_id ? data.schedule : s,
        ),
      );
      await syncExtensionScheduler().catch(() => {});
      setScheduleNotice(
        data.schedule.enabled
          ? `Enabled schedule for "${item.workflow_name}".`
          : `Paused schedule for "${item.workflow_name}".`,
      );
    } catch (err) {
      setSchedulesError(err.message || "Could not update schedule");
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleResumeSchedule = async (item) => {
    setSchedulesError("");
    setScheduleNotice("");
    setBusyScheduleId(item.workflow_id);
    try {
      const response = await apiFetch(
        `/api/schedules/${item.workflow_id}/resume`,
        { method: "POST" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Could not resume schedule");
      }
      setSchedules((prev) =>
        prev.map((s) =>
          s.workflow_id === item.workflow_id ? data.schedule : s,
        ),
      );
      await syncExtensionScheduler().catch(() => {});
      setScheduleNotice(`Resumed schedule for "${item.workflow_name}".`);
    } catch (err) {
      setSchedulesError(err.message || "Could not resume schedule");
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleRunScheduleNow = async (item) => {
    setSchedulesError("");
    setScheduleNotice("");
    setBusyScheduleId(item.workflow_id);
    const relay = await startExtensionRelay();
    try {
      const response = await apiFetch(
        `/api/schedules/${item.workflow_id}/run`,
        {
          method: "POST",
          body: JSON.stringify({ force: true }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (data.schedule) {
        setSchedules((prev) =>
          prev.map((s) =>
            s.workflow_id === item.workflow_id ? data.schedule : s,
          ),
        );
      }
      if (!response.ok) {
        if (data.status === "paused") {
          await syncExtensionScheduler().catch(() => {});
        }
        throw new Error(data.message || "Scheduled workflow run failed");
      }
      if (data.status === "skipped_overlap") {
        setScheduleNotice(data.message || "Overlap skipped.");
      } else {
        setScheduleNotice(
          `Ran "${item.workflow_name}" successfully (${data.result?.executionOrder?.length || 0} nodes).`,
        );
      }
    } catch (err) {
      setSchedulesError(err.message || "Scheduled workflow run failed");
    } finally {
      relay.stop();
      setBusyScheduleId(null);
    }
  };

  const handleDeleteSchedule = async (item) => {
    setSchedulesError("");
    setScheduleNotice("");
    setBusyScheduleId(item.workflow_id);
    try {
      const response = await apiFetch(`/api/schedules/${item.workflow_id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Could not delete schedule");
      }
      setSchedules((prev) =>
        prev.filter((s) => s.workflow_id !== item.workflow_id),
      );
      await syncExtensionScheduler().catch(() => {});
      setScheduleNotice(`Removed schedule for "${item.workflow_name}".`);
    } catch (err) {
      setSchedulesError(err.message || "Could not delete schedule");
    } finally {
      setBusyScheduleId(null);
    }
  };

  const query = (search || "").toLowerCase();
  const filteredWorkflows = workflows.filter((wf) =>
    wf.name.toLowerCase().includes(query),
  );
  const filteredRuns = runs.filter(
    (r) =>
      (r.workflow_name || "").toLowerCase().includes(query) ||
      (r.status || "").toLowerCase().includes(query) ||
      (r.trigger_type || "").toLowerCase().includes(query) ||
      (r.error_message || "").toLowerCase().includes(query),
  );
  const filteredStorage = storageItems.filter(
    (item) =>
      (item.key || "").toLowerCase().includes(query) ||
      formatStoragePreview(item.value).toLowerCase().includes(query),
  );
  const filteredSchedules = schedules.filter(
    (item) =>
      (item.workflow_name || "").toLowerCase().includes(query) ||
      (item.schedule_type || "").toLowerCase().includes(query) ||
      (item.last_status || "").toLowerCase().includes(query) ||
      (item.paused_reason || "").toLowerCase().includes(query),
  );

  const searchPlaceholder =
    activeTab === "workflows"
      ? "Search your saved workflows..."
      : activeTab === "schedules"
        ? "Search scheduled workflows..."
        : activeTab === "history"
          ? "Search execution history..."
          : "Search saved storage keys or values...";

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Nav />
      <div className="w-full max-w-6xl mx-auto px-6 py-10 flex flex-col gap-6">
        <div className="flex flex-wrap justify-between items-center gap-4 border-b pb-6 border-gray-300">
          <div>
            <h1 className="font-bold text-2xl text-gray-900">My Automations</h1>
            <p className="font-light text-lg text-gray-600">
              Manage your saved workflows, execution runs, and monitoring baselines.
            </p>
          </div>
          <Link
            to="/create-automation"
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
          >
            + Create Automation
          </Link>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex bg-white p-1 rounded-xl border border-gray-200 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("workflows")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                activeTab === "workflows"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Saved Workflows ({workflows.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("schedules")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                activeTab === "schedules"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Schedules
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                activeTab === "history"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Execution History
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("storage")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                activeTab === "storage"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Saved Values
            </button>
          </div>

          {activeTab !== "workflows" && (
            <div className="flex items-center gap-2">
              {activeTab === "schedules" && (
                <button
                  type="button"
                  onClick={handleSyncExtension}
                  className="px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-sm font-semibold cursor-pointer transition"
                >
                  Sync Chrome Extension
                </button>
              )}
              <button
                type="button"
                onClick={
                  activeTab === "history"
                    ? fetchRuns
                    : activeTab === "schedules"
                      ? fetchSchedules
                      : fetchStorage
                }
                className="px-3 py-2 rounded-xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-semibold cursor-pointer transition"
              >
                Refresh
              </button>
            </div>
          )}
        </div>

        <Searchbar
          onSearch={setsearch}
          Search={search}
          Placeholder={searchPlaceholder}
        />

        {/* TAB 1: SAVED WORKFLOWS */}
        {activeTab === "workflows" && (
          <>
            {error && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="p-8 bg-white rounded-2xl border border-gray-200 text-gray-600">
                Loading your workflows...
              </div>
            ) : filteredWorkflows.length === 0 ? (
              <div className="p-10 bg-white rounded-2xl border border-gray-200 flex flex-col items-start gap-4">
                <h2 className="text-xl font-bold text-gray-800">
                  {workflows.length === 0
                    ? "No saved workflows yet"
                    : "No workflows match your search"}
                </h2>
                <p className="text-gray-600">
                  {workflows.length === 0
                    ? "Create your first workflow in the editor and save it to your account."
                    : "Try clearing your search filter to see all saved workflows."}
                </p>
                <Link
                  to="/create-automation"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
                >
                  Open Workflow Editor
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredWorkflows.map((wf) => (
                  <div
                    key={wf.id}
                    className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div className="flex flex-col gap-2">
                      <div className="text-xs font-semibold text-indigo-600 uppercase tracking-wide">
                        Saved Workflow
                      </div>
                      <h2 className="font-bold text-xl text-gray-900 break-words">
                        {wf.name}
                      </h2>
                      <p className="text-xs text-gray-500">
                        Updated: {wf.updated_at || wf.created_at}
                      </p>
                    </div>

                    <div className="flex gap-2 pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/create-automation?workflowId=${wf.id}`)
                        }
                        className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer transition"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: wf.id, name: wf.name })
                        }
                        className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer transition"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: EXECUTION HISTORY */}
        {activeTab === "history" && (
          <>
            {runsError && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium"
              >
                {runsError}
              </div>
            )}

            {runsLoading ? (
              <div className="p-8 bg-white rounded-2xl border border-gray-200 text-gray-600">
                Loading execution history...
              </div>
            ) : filteredRuns.length === 0 ? (
              <div className="p-10 bg-white rounded-2xl border border-gray-200 flex flex-col items-start gap-3">
                <h2 className="text-xl font-bold text-gray-800">
                  {runs.length === 0
                    ? "No execution runs recorded yet"
                    : "No runs match your search"}
                </h2>
                <p className="text-gray-600">
                  Run any workflow in the editor to track execution status, node
                  outputs, and diff results here.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="divide-y divide-gray-200">
                  {filteredRuns.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 transition"
                    >
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                              r.status === "success"
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {r.status}
                          </span>
                          {r.trigger_type === "schedule" && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Scheduled
                            </span>
                          )}
                          <span className="font-bold text-gray-900">
                            {r.workflow_name}
                          </span>
                          <span className="text-xs text-gray-500">
                            {r.nodes_executed} nodes · {r.duration_ms}ms
                          </span>
                        </div>
                        <div className="text-xs text-gray-500">
                          Started: {r.started_at}
                        </div>
                        {r.error_message && (
                          <div className="text-sm text-red-600 mt-0.5 break-words">
                            {r.error_message}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={loadingRunDetailId === r.id}
                          onClick={() => handleInspectRun(r.id)}
                          className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer transition"
                        >
                          {loadingRunDetailId === r.id
                            ? "Loading..."
                            : "View Details"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRun(r.id)}
                          className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer transition"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 3: SAVED VALUES (USER-SCOPED KV STORAGE) */}
        {activeTab === "storage" && (
          <>
            {storageError && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium"
              >
                {storageError}
              </div>
            )}

            {storageLoading ? (
              <div className="p-8 bg-white rounded-2xl border border-gray-200 text-gray-600">
                Loading saved storage values...
              </div>
            ) : filteredStorage.length === 0 ? (
              <div className="p-10 bg-white rounded-2xl border border-gray-200 flex flex-col items-start gap-3">
                <h2 className="text-xl font-bold text-gray-800">
                  {storageItems.length === 0
                    ? "No saved values yet"
                    : "No saved values match your search"}
                </h2>
                <p className="text-gray-600">
                  Values stored by "Save Value" or "Compare / Diff" baselines
                  appear here so you can inspect or reset them anytime.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="divide-y divide-gray-200">
                  {filteredStorage.map((item) => (
                    <div
                      key={item.key}
                      className="p-4 flex flex-wrap items-start justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-sm font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg">
                            {item.key}
                          </span>
                          {item.updated_at && (
                            <span className="text-xs text-gray-400">
                              Updated: {item.updated_at}
                            </span>
                          )}
                        </div>
                        <pre className="text-xs bg-slate-50 border border-gray-200 rounded-xl p-3 overflow-x-auto max-h-48 whitespace-pre-wrap break-all font-mono text-gray-800">
                          {formatStoragePreview(item.value)}
                        </pre>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteStorageKey(item.key)}
                        className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer transition shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        {/* TAB 4: SCHEDULES */}
        {activeTab === "schedules" && (
          <>
            {schedulesError && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium"
              >
                {schedulesError}
              </div>
            )}

            {scheduleNotice && (
              <div
                role="status"
                className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 font-medium"
              >
                {scheduleNotice}
              </div>
            )}

            {schedulesLoading ? (
              <div className="p-8 bg-white rounded-2xl border border-gray-200 text-gray-600">
                Loading scheduled automations...
              </div>
            ) : filteredSchedules.length === 0 ? (
              <div className="p-10 bg-white rounded-2xl border border-gray-200 flex flex-col items-start gap-3">
                <h2 className="text-xl font-bold text-gray-800">
                  {schedules.length === 0
                    ? "No background schedules configured yet"
                    : "No schedules match your search"}
                </h2>
                <p className="text-gray-600">
                  Open any saved workflow in the editor and click{" "}
                  <span className="font-semibold">Schedule</span> to configure
                  local Chrome background alarms.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="divide-y divide-gray-200">
                  {filteredSchedules.map((s) => {
                    const isBusy = busyScheduleId === s.workflow_id;
                    const freqText =
                      s.schedule_type === "interval"
                        ? `Every ${s.interval_minutes} min`
                        : `${s.schedule_type} at ${s.time_of_day}`;
                    return (
                      <div
                        key={s.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 transition"
                      >
                        <div className="flex flex-col gap-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {s.paused_reason ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-amber-100 text-amber-800">
                                Paused ({s.paused_reason})
                              </span>
                            ) : s.enabled ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-green-100 text-green-700">
                                Active
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-gray-100 text-gray-600">
                                Disabled
                              </span>
                            )}

                            {s.last_status && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  s.last_status === "success"
                                    ? "bg-green-50 text-green-700 border border-green-200"
                                    : s.last_status === "skipped_overlap"
                                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                                      : "bg-red-50 text-red-700 border border-red-200"
                                }`}
                              >
                                Last: {s.last_status}
                              </span>
                            )}

                            <span className="font-bold text-gray-900">
                              {s.workflow_name || "Untitled Workflow"}
                            </span>
                            <span className="text-xs text-indigo-700 font-semibold bg-indigo-50 px-2 py-0.5 rounded-md">
                              {freqText}
                            </span>
                          </div>

                          <div className="text-xs text-gray-500">
                            Last run: {s.last_run_at || "Never"} · Next run:{" "}
                            {s.next_run_at || "Disabled / Paused"}
                          </div>

                          {s.last_error && (
                            <div className="text-xs text-red-600 mt-0.5 break-words">
                              {s.last_error}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {s.paused_reason ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleResumeSchedule(s)}
                              className="py-1.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Resume
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleSchedule(s)}
                              className="py-1.5 px-3 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 text-xs font-semibold cursor-pointer"
                            >
                              {s.enabled ? "Pause" : "Enable"}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRunScheduleNow(s)}
                            className="py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            {isBusy ? "Working..." : "Run Now"}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/create-automation?workflowId=${s.workflow_id}`,
                              )
                            }
                            className="py-1.5 px-3 rounded-xl border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer"
                          >
                            Open Editor
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteSchedule(s)}
                            className="py-1.5 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {inspectedRun && (
        <ErrorBoundary onReset={() => setInspectedRun(null)}>
          <Execution_results
            onClose={() => setInspectedRun(null)}
            Executionorder={inspectedRun.executionOrder || []}
            variables={inspectedRun.variables || {}}
            nodeOutputs={inspectedRun.nodeOutputs || {}}
            displaynodes={[]}
            status={inspectedRun.status}
            errorMessage={inspectedRun.error_message}
            workflowName={inspectedRun.workflow_name}
            startedAt={inspectedRun.started_at}
            durationMs={inspectedRun.duration_ms}
          />
        </ErrorBoundary>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-workflow-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl border border-gray-200 shadow-xl p-6 flex flex-col gap-4">
            <h2
              id="delete-workflow-title"
              className="text-lg font-bold text-gray-900"
            >
              Delete Workflow?
            </h2>
            <p className="text-sm text-gray-600">
              Delete <span className="font-semibold">"{deleteTarget.name}"</span>?
              This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="py-2 px-4 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-100 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default My_Automations;