import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Nav from "../components/Nav.jsx";
import Searchbar from "../components/Searchbar.jsx";
import { apiFetch } from "../utils/apiClient.js";

function My_Automations({ search, setsearch }) {
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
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

  useEffect(() => {
    fetchWorkflows();
  }, []);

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

  const filteredWorkflows = workflows.filter((wf) =>
    wf.name.toLowerCase().includes((search || "").toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Nav />
      <div className="w-full max-w-6xl mx-auto px-6 py-10 flex flex-col gap-8">
        <div className="flex flex-wrap justify-between items-center gap-4 border-b pb-6 border-gray-300">
          <div>
            <h1 className="font-bold text-2xl text-gray-900">My Automations</h1>
            <p className="font-light text-lg text-gray-600">
              Your private saved workflows — only visible to your account.
            </p>
          </div>
          <Link
            to="/create-automation"
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
          >
            + Create Automation
          </Link>
        </div>

        <Searchbar
          onSearch={setsearch}
          Search={search}
          Placeholder="Search your saved workflows..."
        />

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
                    onClick={() => setDeleteTarget({ id: wf.id, name: wf.name })}
                    className="py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold cursor-pointer transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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