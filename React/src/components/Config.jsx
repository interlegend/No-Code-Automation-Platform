import { useState } from "react";
import { pickElementFromActiveTab } from "../utils/extensionBridge.js";

const PICKABLE_FIELDS = new Set(["targetelement", "selector"]);

function Config({ selectedNode, setSelectedNode, setNodes }) {
  const [pickingField, setPickingField] = useState(null);
  const [pickerFeedback, setPickerFeedback] = useState(null);

  if (!selectedNode) {
    return null;
  }

  function closeNode() {
    setSelectedNode(null);
    setPickerFeedback(null);
  }

  function updateFieldValue(key, newValue) {
    const updatedNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        config: {
          ...selectedNode.data.config,
          [key]: {
            ...selectedNode.data.config[key],
            value: newValue,
          },
        },
      },
    };
    setSelectedNode(updatedNode);
    if (setNodes) {
      setNodes((Nodes) =>
        Nodes.map((node) => (node.id === selectedNode.id ? updatedNode : node)),
      );
    }
  }

  async function handlePickFromTab(key) {
    if (pickingField) return;
    setPickingField(key);
    setPickerFeedback({
      type: "info",
      message:
        "Switching to your open Chrome webpage tab — click any element to capture its CSS selector (or press Esc to cancel).",
    });

    try {
      const res = await pickElementFromActiveTab();
      if (res?.ok && res.selector) {
        updateFieldValue(key, res.selector);
        setPickerFeedback({
          type: "success",
          message: `Captured selector: ${res.selector}`,
        });
      } else if (res?.cancelled) {
        setPickerFeedback({
          type: "info",
          message: "Element selection cancelled.",
        });
      } else {
        setPickerFeedback({
          type: "error",
          message:
            res?.error ||
            "Could not pick element. Make sure the NCAP Chrome Extension is active and an external website tab is open.",
        });
      }
    } catch (err) {
      setPickerFeedback({
        type: "error",
        message: err?.message || "Failed to launch element picker.",
      });
    } finally {
      setPickingField(null);
    }
  }

  const fields = [];
  if (selectedNode.data?.config) {
    for (const key in selectedNode.data.config) {
      const field = selectedNode.data.config[key];
      const isPickable =
        PICKABLE_FIELDS.has(key) &&
        selectedNode.type !== "openwebsite" &&
        selectedNode.type !== "target_tab";

      fields.push(
        <div key={key} className="flex flex-col gap-1 mb-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-gray-600 uppercase">
              {field.label || key}
            </label>
            {isPickable && (
              <button
                type="button"
                disabled={Boolean(pickingField)}
                onClick={() => handlePickFromTab(key)}
                className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {pickingField === key ? "Picking..." : "Pick from Tab"}
              </button>
            )}
          </div>

          {field.type === "dropdown" ? (
            <select
              value={field.value}
              onChange={(e) => updateFieldValue(key, e.target.value)}
              className="p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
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
              className="p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder={`Enter ${field.label || key}...`}
            />
          )}
        </div>,
      );
    }
  }

  return (
    <div className="shrink-0 w-[20%] min-w-[260px] h-full bg-white border border-gray-300 flex flex-col min-h-0">
      <div className="h-20 w-full bg-slate-200 flex items-center justify-between px-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-md shrink-0">
            <img src={selectedNode.data.icon} alt="icon" className="w-5 h-5" />
          </div>
          <div className="font-bold text-xl truncate">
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
      <div className="flex flex-col gap-2 w-full overflow-y-auto flex-1">
        <div className="m-4 mb-2 p-3 border rounded-md bg-gray-100 font-light text-sm text-gray-700">
          {selectedNode.data.description}
        </div>
        {pickerFeedback && (
          <div
            role={pickerFeedback.type === "error" ? "alert" : "status"}
            className={`mx-4 mb-2 p-2.5 rounded-lg text-xs font-medium border ${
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
        <div className="mx-4 pb-4">{fields}</div>
      </div>
    </div>
  );
}

export default Config;
