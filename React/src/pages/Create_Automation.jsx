import Nav2 from "../components/Nav2.jsx";
import Searchbar from "../components/Searchbar.jsx";
import Triggers from "../components/node-category/Triggers.jsx";
import Browser from "../components/node-category/Browser.jsx";
import Flow from "../components/node-category/Flow.jsx";
import Logic from "../components/node-category/Logic.jsx";
import Data from "../components/node-category/Data.jsx";
import Storage from "../components/node-category/Storage.jsx";
import Notify from "../components/node-category/Notify.jsx";
import Flowcanvas from "../components/Flowcanvas.jsx";
import Config from "../components/Config.jsx";
import Execution_results from "../components/Execution_results.jsx";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import {
  INITIAL_TEST_NODES,
  INITIAL_TEST_EDGES,
} from "../utils/initialTestWorkflow.js";
import { getTemplateById } from "../utils/workflowTemplates.js";
import { apiFetch } from "../utils/apiClient.js";
import { ReactFlowProvider, useNodesState, useEdgesState } from "@xyflow/react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

function Create_Automation() {
  const [searchParams] = useSearchParams();
  const requestedWorkflowId = searchParams.get("workflowId");
  const requestedTemplateId = searchParams.get("template");
  const initialTemplate = !requestedWorkflowId
    ? getTemplateById(requestedTemplateId)
    : null;

  const [blockSearch, setBlockSearch] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState(
    requestedWorkflowId
      ? []
      : initialTemplate
        ? JSON.parse(JSON.stringify(initialTemplate.nodes))
        : INITIAL_TEST_NODES,
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    requestedWorkflowId
      ? []
      : initialTemplate
        ? JSON.parse(JSON.stringify(initialTemplate.edges))
        : INITIAL_TEST_EDGES,
  );

  const [workflowId, setWorkflowId] = useState(requestedWorkflowId || null);
  const [workflowName, setWorkflowName] = useState(
    initialTemplate ? initialTemplate.name : "Untitled Automation",
  );
  const [loadError, setLoadError] = useState("");

  const [selectedNode, setSelectedNode] = useState(null);
  const [executionOrder, setExecutionOrder] = useState([]);
  const [variables, setVariables] = useState({});
  const [nodeOutputs, setNodeOutputs] = useState({});
  const [displaynodes, setDisplayNodes] = useState([]);

  useEffect(() => {
    if (requestedWorkflowId) {
      let cancelled = false;
      setLoadError("");

      apiFetch(`/api/workflows/${requestedWorkflowId}`)
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.message || "Unable to load workflow");
          }
          return data.workflow;
        })
        .then((workflow) => {
          if (cancelled) return;
          setNodes(workflow.nodes || []);
          setEdges(workflow.edges || []);
          setWorkflowId(workflow.id);
          setWorkflowName(workflow.name || "Untitled Automation");
          setSelectedNode(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setLoadError(err.message || "Unable to load workflow");
          setWorkflowId(null);
        });

      return () => {
        cancelled = true;
      };
    }

    if (requestedTemplateId) {
      const tpl = getTemplateById(requestedTemplateId);
      if (tpl) {
        setNodes(JSON.parse(JSON.stringify(tpl.nodes)));
        setEdges(JSON.parse(JSON.stringify(tpl.edges)));
        setWorkflowId(null);
        setWorkflowName(tpl.name);
        setSelectedNode(null);
        setLoadError("");
      } else {
        setLoadError(`Template "${requestedTemplateId}" was not found.`);
      }
    }
  }, [requestedWorkflowId, requestedTemplateId, setNodes, setEdges]);

  return (
    <div className="flex flex-col w-full h-screen flex-1">
      <Nav2
        nodes={nodes}
        edges={edges}
        setNodes={setNodes}
        setEdges={setEdges}
        workflowId={workflowId}
        setWorkflowId={setWorkflowId}
        workflowName={workflowName}
        setWorkflowName={setWorkflowName}
        setDisplayNodes={setDisplayNodes}
        setShowResults={setShowResults}
        setExecutionOrder={setExecutionOrder}
        setVariables={setVariables}
        setNodeOutputs={setNodeOutputs}
      />

      {loadError && (
        <div
          role="alert"
          className="px-4 py-2 bg-red-50 border-b border-red-200 text-red-700 text-sm font-medium"
        >
          {loadError}
        </div>
      )}

      {showResults && (
        <ErrorBoundary onReset={() => setShowResults(false)}>
          <Execution_results
            displaynodes={displaynodes}
            onClose={() => setShowResults(false)}
            Executionorder={executionOrder}
            variables={variables}
            nodeOutputs={nodeOutputs}
          />
        </ErrorBoundary>
      )}

      <div className="flex-1 min-h-0 bg-slate-200 flex">
        <div className="w-[18%] h-full bg-white border border-gray-300 flex flex-col gap-4 min-h-0">
          <div className="flex justify-between p-3 items-center">
            <div className="flex flex-col gap-1">
              <div className="font-bold">BLOCKS</div>
              <div className="text-gray-500">Drag onto canvas to connect</div>
            </div>
            <div className="py-1 px-2 border border-gray-200 rounded-2xl bg-amber-100 text-amber-700">
              26 Blocks
            </div>
          </div>
          <div className="w-full p-4 border border-gray-200">
            <Searchbar
              Search={blockSearch}
              onSearch={setBlockSearch}
              Placeholder="Search blocks.."
              className="h-12 w-full outline-none"
            />
          </div>
          <div className="overflow-y-auto flex-1 space-y-10 pb-6">
            <Triggers search={blockSearch} />
            <Browser search={blockSearch} />
            <Logic search={blockSearch} />
            <Flow search={blockSearch} />
            <Data search={blockSearch} />
            <Storage search={blockSearch} />
            <Notify search={blockSearch} />
          </div>
        </div>
        <div className="bg-slate-200 border border-gray-300 flex-1 min-w-0 h-full">
          <ReactFlowProvider>
            <Flowcanvas
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              setNodes={setNodes}
              setEdges={setEdges}
              onNodeSelect={setSelectedNode}
            />
          </ReactFlowProvider>
        </div>
        <Config
          key={selectedNode?.id || "none"}
          selectedNode={selectedNode}
          setSelectedNode={setSelectedNode}
          setNodes={setNodes}
          nodes={nodes}
        />
      </div>
    </div>
  );
}

export default Create_Automation;
