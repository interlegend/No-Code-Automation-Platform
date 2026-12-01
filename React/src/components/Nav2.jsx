import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { startExtensionRelay } from "../utils/extensionBridge.js";
import { apiFetch } from "../utils/apiClient.js";
import { useAuth } from "../context/AuthContext.jsx";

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

  const handleLogout = async () => {
    navigate("/login", { replace: true });
    await logout();
  };

  const save = async () => {
    try {
      const name = prompt(
        "Enter workflow name:",
        workflowName && workflowName !== "Untitled Automation"
          ? workflowName
          : "",
      );

      if (!name || !name.trim()) return;

      const trimmedName = name.trim();

      // Check whether this authenticated user already has a workflow with the same name
      const listResponse = await apiFetch("/api/workflows");
      const listResult = await listResponse.json();

      if (!listResponse.ok) {
        throw new Error(listResult.message);
      }

      const existingWorkflow = listResult.workflows.find(
        (workflow) => workflow.name.toLowerCase() === trimmedName.toLowerCase(),
      );

      let targetWorkflowId = workflowId;

      if (existingWorkflow) {
        const confirmOverwrite = window.confirm(
          `"${trimmedName}" already exists.\n\nDo you want to overwrite it?`,
        );

        if (!confirmOverwrite) return;

        targetWorkflowId = existingWorkflow.id;
      }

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

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message);
      }

      if (!targetWorkflowId) {
        targetWorkflowId = result.workflowId;
      }

      setWorkflowId(targetWorkflowId);
      setWorkflowName(trimmedName);

      alert(`"${trimmedName}" saved successfully!`);
    } catch (err) {
      alert("Save failed: " + err.message);
    }
  };

  const BROWSER_NODE_TYPES = new Set([
    "openwebsite",
    "click",
    "text",
    "find_element",
    "read_text",
  ]);

  const load = async () => {
    try {
      const response = await apiFetch("/api/workflows");
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message);
      }

      const workflows = result.workflows;

      if (workflows.length === 0) {
        alert("No saved workflows found!");
        return;
      }

      const workflowList = workflows
        .map(
          (workflow, index) =>
            `${index + 1}. ${workflow.name} (ID: ${workflow.id})`,
        )
        .join("\n");

      const selection = prompt(
        "Select a workflow by entering its number:\n\n" + workflowList,
      );

      if (!selection) return;

      const selectedIndex = Number(selection) - 1;

      if (
        !Number.isInteger(selectedIndex) ||
        selectedIndex < 0 ||
        selectedIndex >= workflows.length
      ) {
        alert("Invalid selection!");
        return;
      }

      const selectedWorkflow = workflows[selectedIndex];

      const loadResponse = await apiFetch(
        `/api/workflows/${selectedWorkflow.id}`,
      );
      const loadResult = await loadResponse.json();

      if (!loadResponse.ok) {
        throw new Error(loadResult.message);
      }

      const workflow = loadResult.workflow;

      setNodes(workflow.nodes);
      setEdges(workflow.edges);
      setWorkflowId(workflow.id);
      setWorkflowName(workflow.name);

      alert(`Loaded: ${workflow.name}`);
    } catch (err) {
      alert("Load failed: " + err.message);
    }
  };

  const run = async () => {
    if (isRunning) return;
    const usesBrowserNodes = (nodes || []).some((n) =>
      BROWSER_NODE_TYPES.has(n?.type),
    );
    setIsRunning(true);
    const relay = await startExtensionRelay();
    if (usesBrowserNodes && !relay.connected) {
      relay.stop();
      setIsRunning(false);
      alert(
        "❌ Final Form Bridge Chrome Extension was not detected on this tab.\n\nPlease make sure the extension is enabled and reloaded in chrome://extensions, then refresh this page and try again.",
      );
      return;
    }
    try {
      const data = { nodes, edges };
      const response = await apiFetch("/run-automation", {
        method: "POST",
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (!response.ok) {
        alert("❌ Workflow failed: " + result.message);
        return;
      }
      setDisplayNodes(result.result.nodes);
      setShowResults(true);
      setExecutionOrder(result.result.executionOrder);
      setVariables(result.result.variables);
      setNodeOutputs(result.result.nodeOutputs);
    } catch (err) {
      alert("❌ Could not contact the backend!\n" + err.message);
    } finally {
      relay.stop();
      setIsRunning(false);
    }
  };

  return (
    <nav className="h-20 bg-white w-full flex shrink-0 justify-between items-center p-5 border-b border-gray-200">
      <div className="flex gap-5 items-center">
        <Link
          to="/my-automations"
          className="text-gray-600 py-1 px-3 rounded-xl hover:bg-gray-100 transition font-semibold"
        >
          {" "}
          {"<-"} Back
        </Link>
        <div className="h-5 w-0 border border-gray-200"></div>
        <div className="font-bold py-1 px-2 rounded-xl hover:bg-gray-100 transition">
          {workflowName || "Untitled Automation"}
        </div>
        <div className="border-2 border-green-200 rounded-2xl py-1 px-3 text-green-700 font-semibold bg-green-100 text-[80%]">
          {workflowId ? "SAVED" : "DRAFT"}
        </div>
      </div>
      <div className="flex gap-4 items-center">
        {user?.email && (
          <span className="text-sm text-gray-500 font-medium hidden md:inline">
            {user.email}
          </span>
        )}
        <div className="h-5 w-0 border border-gray-200"></div>
        <button
          className="py-1 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 cursor-pointer"
          onClick={save}
        >
          Save
        </button>
        <button
          className="py-1 px-3 rounded-xl hover:bg-indigo-100 transition border border-gray-300 cursor-pointer"
          onClick={load}
        >
          Load
        </button>
        <button
          disabled={isRunning}
          className={`py-1 px-3 rounded-xl transition text-white font-semibold ${isRunning ? "bg-indigo-400 cursor-not-allowed" : "bg-indigo-600 hover:bg-indigo-700 cursor-pointer"}`}
          onClick={run}
        >
          {isRunning ? "Running..." : "Demo Run"}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="py-1 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 text-gray-700 cursor-pointer"
        >
          Logout
        </button>
      </div>
    </nav>
  );
}

export default Nav2;
