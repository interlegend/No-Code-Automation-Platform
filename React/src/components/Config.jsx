import { useEffect, useRef, useState } from "react";
import {
  listEligibleTabs,
  startElementPickerSession,
} from "../utils/extensionBridge.js";

const PICKABLE_FIELDS = new Set(["targetelement", "selector"]);
const PICKABLE_NODE_TYPES = new Set([
  "click",
  "text",
  "find_element",
  "read_text",
  "extract_data",
]);

function Config({ selectedNode, setSelectedNode, setNodes }) {
  const [choosingTabForField, setChoosingTabForField] = useState(null);
  const [tabsLoading, setTabsLoading] = useState(false);
  const [openTabs, setOpenTabs] = useState([]);
  const [pickingField, setPickingField] = useState(null);
  const [pickerFeedback, setPickerFeedback] = useState(null);
  const activeSessionRef = useRef(null);

  useEffect(() => {
    return () => {
      if (activeSessionRef.current) {
        activeSessionRef.current.cancel();
        activeSessionRef.current = null;
      }
    };
  }, [selectedNode?.id]);

  if (!selectedNode) {
    return null;
  }

  const isPickableNode = PICKABLE_NODE_TYPES.has(selectedNode.type);

  function stopActivePicking() {
    if (activeSessionRef.current) {
      activeSessionRef.current.cancel();
      activeSessionRef.current = null;
    }
    setPickingField(null);
    setChoosingTabForField(null);
  }

  function closeNode() {
    stopActivePicking();
    setSelectedNode(null);
    setPickerFeedback(null);
  }

  function updateFieldValue(key, newValue) {
    const nextConfig = { ...(selectedNode.data?.config || {}) };
    if (nextConfig[key]) {
      nextConfig[key] = { ...nextConfig[key], value: newValue };
    }
    const updatedNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        config: nextConfig,
      },
    };
    setSelectedNode(updatedNode);
    if (setNodes) {
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id === selectedNode.id ? updatedNode : node,
        ),
      );
    }
  }

  async function handleOpenTabChooser(key) {
    if (pickingField) {
      stopActivePicking();
      return;
    }

    if (choosingTabForField === key) {
      setChoosingTabForField(null);
      return;
    }

    setChoosingTabForField(key);
    setTabsLoading(true);
    setPickerFeedback(null);

    const res = await listEligibleTabs();
    setTabsLoading(false);

    if (!res.ok) {
      setOpenTabs([]);
      setChoosingTabForField(null);
      setPickerFeedback({
        type: "error",
        message:
          res.error ||
          "Chrome Extension not detected. Reload the unpacked extension in chrome://extensions and refresh this page.",
      });
      return;
    }

    const tabs = res.tabs || [];
    setOpenTabs(tabs);
    if (tabs.length === 0) {
      setChoosingTabForField(null);
      setPickerFeedback({
        type: "error",
        message:
          "No external website tab is open in Chrome. Open the webpage you want to automate in another Chrome tab first.",
      });
    }
  }

  async function handleStartPickOnTab(key, tab) {
    if (activeSessionRef.current) {
      activeSessionRef.current.cancel();
      activeSessionRef.current = null;
    }

    setChoosingTabForField(null);
    setPickingField(key);
    setPickerFeedback({
      type: "info",
      message: `Highlighting elements in "${tab.title || tab.url}". Click any element there to capture its selector, or click Stop Picking.`,
    });

    const session = startElementPickerSession({
      tabId: tab.id,
      nodeType: selectedNode.type,
      nodeTitle: selectedNode.data?.title || selectedNode.type,
      fieldLabel: selectedNode.data?.config?.[key]?.label || "Element Selector",
      extractionMode: selectedNode.data?.config?.mode?.value || "",
    });
    activeSessionRef.current = session;

    try {
      const res = await session.promise;
      if (activeSessionRef.current !== session) {
        return;
      }
      activeSessionRef.current = null;
      setPickingField(null);

      if (res?.ok && res.selector) {
        updateFieldValue(key, res.selector);
        setPickerFeedback({
          type: "success",
          message: `Selected: ${res.selector}`,
        });
      } else if (res?.cancelled) {
        setPickerFeedback({
          type: "info",
          message: res.error || "Element selection cancelled.",
        });
      } else {
        setPickerFeedback({
          type: "error",
          message:
            res?.error ||
            "Could not pick element. Make sure the Chrome Extension (v1.2.1) is reloaded in chrome://extensions.",
        });
      }
    } catch (err) {
      activeSessionRef.current = null;
      setPickingField(null);
      setPickerFeedback({
        type: "error",
        message: err?.message || "Failed to pick element from tab.",
      });
    }
  }

  const fields = [];
  if (selectedNode.data?.config) {
    for (const key in selectedNode.data.config) {
      const field = selectedNode.data.config[key];
      const isPickable = PICKABLE_FIELDS.has(key) && isPickableNode;
      const isThisFieldPicking = pickingField === key;
      const isThisFieldChoosing = choosingTabForField === key;

      fields.push(
        <div key={key} className="flex flex-col gap-1.5 mb-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-gray-600 uppercase">
              {field.label || key}
            </label>
            {isPickable &&
              (isThisFieldPicking ? (
                <button
                  type="button"
                  onClick={stopActivePicking}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded bg-red-600 text-white hover:bg-red-700 cursor-pointer whitespace-nowrap"
                >
                  Stop Picking
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(pickingField) || tabsLoading}
                  onClick={() => handleOpenTabChooser(key)}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {tabsLoading && isThisFieldChoosing
                    ? "Loading Tabs..."
                    : "Pick from Tab"}
                </button>
              ))}
          </div>

          {isPickable && isThisFieldChoosing && !tabsLoading && openTabs.length > 0 && (
            <div className="p-2 rounded-lg bg-slate-50 border border-indigo-200 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700">
                  Select a Chrome tab to inspect:
                </span>
                <button
                  type="button"
                  onClick={() => setChoosingTabForField(null)}
                  className="text-[11px] text-gray-500 hover:text-gray-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="flex flex-col gap-1 max-h-44 overflow-y-auto">
                {openTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleStartPickOnTab(key, tab)}
                    className="text-left p-2 rounded border border-gray-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 cursor-pointer transition"
                  >
                    <div className="text-xs font-semibold text-gray-800 truncate">
                      {tab.title || "Untitled Tab"}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {tab.url}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {field.type === "dropdown" ? (
            <select
              value={field.value}
              onChange={(e) => updateFieldValue(key, e.target.value)}
              className="p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer text-sm bg-white"
            >
              {field.options &&
                field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
            </select>
          ) : field.type === "checkbox" || field.type === "boolean" ? (
            <label className="flex items-center gap-2 cursor-pointer mt-1 py-1">
              <input
                type="checkbox"
                checked={Boolean(field.value)}
                onChange={(e) => updateFieldValue(key, e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded border-gray-300 cursor-pointer"
              />
              <span className="text-sm text-gray-700 select-none">
                {field.helpText || field.label || key}
              </span>
            </label>
          ) : field.type === "textarea" ? (
            <textarea
              rows={4}
              value={field.value ?? ""}
              onChange={(e) => updateFieldValue(key, e.target.value)}
              className="p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none resize-y text-sm"
              placeholder={`Enter ${field.label || key}...`}
            />
          ) : (
            <input
              type={field.type || "text"}
              value={field.value ?? ""}
              onChange={(e) => updateFieldValue(key, e.target.value)}
              className="p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              placeholder={`Enter ${field.label || key}...`}
            />
          )}
        </div>,
      );
    }
  }

  return (
    <div className="shrink-0 w-[22%] min-w-[280px] max-w-[360px] h-full bg-white border border-gray-300 flex flex-col min-h-0">
      <div className="h-20 w-full bg-slate-200 flex items-center justify-between px-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-md shrink-0">
            <img src={selectedNode.data.icon} alt="icon" className="w-5 h-5" />
          </div>
          <div className="font-bold text-lg truncate">
            {selectedNode.data.title}
          </div>
        </div>
        <button
          type="button"
          className="font-bold text-gray-600 cursor-pointer py-1 px-2 rounded-md hover:bg-gray-300 transition shrink-0"
          onClick={closeNode}
        >
          X
        </button>
      </div>

      <div className="flex flex-col gap-2 w-full overflow-y-auto flex-1 p-4">
        {pickerFeedback && (
          <div
            role={pickerFeedback.type === "error" ? "alert" : "status"}
            className={`p-2 rounded-md text-xs font-medium border ${
              pickerFeedback.type === "error"
                ? "bg-red-50 border-red-200 text-red-700"
                : pickerFeedback.type === "success"
                  ? "bg-green-50 border-green-200 text-green-800"
                  : "bg-indigo-50 border-indigo-200 text-indigo-800"
            }`}
          >
            {pickerFeedback.message}
          </div>
        )}
        <div className="pt-1">{fields}</div>
      </div>
    </div>
  );
}

export default Config;
