import { useEffect, useState } from "react";
import {
  focusChromeTab,
  listEligibleTabs,
  pickElementFromActiveTab,
} from "../utils/extensionBridge.js";
import {
  VARIABLE_FIELDS,
  collectWorkflowVariables,
  deriveTabContextFromWorkflow,
  getNodeGuidance,
} from "../utils/nodeGuidance.js";

const PICKABLE_FIELDS = new Set(["targetelement", "selector"]);
const PICKABLE_NODE_TYPES = new Set([
  "click",
  "text",
  "find_element",
  "read_text",
  "extract_data",
]);

function Config({ selectedNode, setSelectedNode, setNodes, nodes = [] }) {
  const [pickingField, setPickingField] = useState(null);
  const [pickerFeedback, setPickerFeedback] = useState(null);
  const [capturedPreview, setCapturedPreview] = useState(null);
  const [openTabs, setOpenTabs] = useState([]);
  const [selectedTabId, setSelectedTabId] = useState("");
  const [tabsLoading, setTabsLoading] = useState(false);
  const [tabsError, setTabsError] = useState("");
  const [showGuide, setShowGuide] = useState(true);

  const isPickableNode = Boolean(
    selectedNode && PICKABLE_NODE_TYPES.has(selectedNode.type),
  );
  const isTargetTabNode = selectedNode?.type === "target_tab";
  const needsTabList = isPickableNode || isTargetTabNode;

  const refreshOpenTabs = async () => {
    setTabsLoading(true);
    setTabsError("");
    const res = await listEligibleTabs();
    setTabsLoading(false);
    if (!res.ok) {
      setOpenTabs([]);
      setTabsError(res.error || "Chrome Extension not detected.");
      return;
    }

    const tabs = res.tabs || [];
    setOpenTabs(tabs);
    const { suggestedTab } = deriveTabContextFromWorkflow(nodes, tabs);
    if (tabs.length > 0) {
      setSelectedTabId((prev) => {
        if (prev && tabs.some((t) => String(t.id) === String(prev))) {
          return prev;
        }
        return suggestedTab ? String(suggestedTab.id) : String(tabs[0].id);
      });
    } else {
      setSelectedTabId("");
    }
  };

  useEffect(() => {
    if (!needsTabList) return;
    let cancelled = false;
    listEligibleTabs().then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setOpenTabs([]);
        setTabsError(res.error || "Chrome Extension not detected.");
        return;
      }
      const tabs = res.tabs || [];
      setOpenTabs(tabs);
      setTabsError("");
      const { suggestedTab } = deriveTabContextFromWorkflow(nodes, tabs);
      if (tabs.length > 0) {
        setSelectedTabId((prev) => {
          if (prev && tabs.some((t) => String(t.id) === String(prev))) {
            return prev;
          }
          return suggestedTab ? String(suggestedTab.id) : String(tabs[0].id);
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needsTabList, nodes]);

  if (!selectedNode) {
    return null;
  }

  const guidance = getNodeGuidance(selectedNode.type);
  const availableVariables = collectWorkflowVariables(nodes, selectedNode.id);
  const tabContext = deriveTabContextFromWorkflow(nodes, openTabs);

  function closeNode() {
    setSelectedNode(null);
    setPickerFeedback(null);
  }

  function applyConfigUpdates(updates) {
    const nextConfig = { ...(selectedNode.data?.config || {}) };
    for (const [k, val] of Object.entries(updates)) {
      if (nextConfig[k]) {
        nextConfig[k] = { ...nextConfig[k], value: val };
      }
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

  function updateFieldValue(key, newValue) {
    applyConfigUpdates({ [key]: newValue });
  }

  function insertVariableChip(key, varToken) {
    const currentVal = String(selectedNode.data?.config?.[key]?.value ?? "");
    const token = `{{${varToken}}}`;
    if (!currentVal.trim()) {
      updateFieldValue(key, token);
      return;
    }
    if (
      key === "first_value" ||
      key === "second_value" ||
      key === "current_value" ||
      key === "check_value" ||
      key === "value" ||
      key === "list"
    ) {
      updateFieldValue(key, token);
    } else {
      const separator = currentVal.endsWith(" ") || currentVal.endsWith("\n") ? "" : " ";
      updateFieldValue(key, `${currentVal}${separator}${token}`);
    }
  }

  function handleSelectOpenTabForTargetNode(tabIdStr) {
    setSelectedTabId(tabIdStr);
    const chosen = openTabs.find((t) => String(t.id) === String(tabIdStr));
    if (!chosen) return;
    try {
      const parsed = new URL(chosen.url);
      applyConfigUpdates({
        match_type: "Domain equals",
        match_value: parsed.hostname,
      });
      setPickerFeedback({
        type: "success",
        message: `Target Tab matched to "${chosen.title}" (${parsed.hostname}).`,
      });
    } catch {
      applyConfigUpdates({
        match_type: "URL contains",
        match_value: chosen.url,
      });
    }
  }

  async function handleTestFocusTab() {
    if (!selectedTabId) {
      setPickerFeedback({
        type: "error",
        message: "Select an open Chrome tab first (or click Refresh).",
      });
      return;
    }
    const res = await focusChromeTab(Number(selectedTabId));
    if (res?.ok) {
      setPickerFeedback({
        type: "success",
        message: `Switched Chrome focus to ${res.url}`,
      });
    } else {
      setPickerFeedback({
        type: "error",
        message: res?.error || "Could not focus selected Chrome tab.",
      });
    }
  }

  async function handlePickFromTab(key) {
    if (pickingField) return;
    setPickingField(key);
    setPickerFeedback({
      type: "info",
      message:
        "Switching to your chosen Chrome tab with visual element boundaries highlighted. Click any element to capture it (or press Esc to cancel).",
    });

    try {
      const explicitId = selectedTabId ? Number(selectedTabId) : null;
      const extractionMode =
        selectedNode.data?.config?.mode?.value || "";
      const res = await pickElementFromActiveTab({
        tabId: explicitId,
        matchHint: tabContext.matchHint,
        fallbackUrl: tabContext.fallbackUrl,
        nodeType: selectedNode.type,
        nodeTitle: selectedNode.data?.title || selectedNode.type,
        fieldLabel: selectedNode.data?.config?.[key]?.label || "Element Selector",
        extractionMode,
      });

      if (res?.ok && res.selector) {
        updateFieldValue(key, res.selector);
        if (res.tabId) {
          setSelectedTabId(String(res.tabId));
        }
        setCapturedPreview({
          selector: res.selector,
          elementRole: res.elementRole || res.tagName || "ELEMENT",
          matchCount: res.matchCount || 1,
          textPreview: res.textPreview || "",
          pageTitle: res.pageTitle || res.pageUrl || "",
        });
        setPickerFeedback({
          type: "success",
          message: `Captured ${res.elementRole || "element"}: ${res.selector}`,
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
            "Could not pick element. Make sure the NCAP Chrome Extension is updated and reloaded in chrome://extensions.",
        });
      }
    } catch (err) {
      setPickerFeedback({
        type: "error",
        message: err?.message || "Failed to launch visual element picker.",
      });
    } finally {
      setPickingField(null);
    }
  }

  const fields = [];
  if (selectedNode.data?.config) {
    for (const key in selectedNode.data.config) {
      const field = selectedNode.data.config[key];
      const isPickable = PICKABLE_FIELDS.has(key) && isPickableNode;
      const fieldHint = guidance.fieldHints?.[key];
      const supportsVars = VARIABLE_FIELDS.has(key);

      fields.push(
        <div key={key} className="flex flex-col gap-1.5 mb-3.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-gray-600 uppercase">
              {field.label || key}
            </label>
            {isPickable && (
              <button
                type="button"
                disabled={Boolean(pickingField)}
                onClick={() => handlePickFromTab(key)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {pickingField === key ? "Picking..." : "Pick from Tab"}
              </button>
            )}
          </div>

          {isPickable && (
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-slate-600">
                  Target Chrome Tab
                </span>
                <button
                  type="button"
                  onClick={refreshOpenTabs}
                  disabled={tabsLoading}
                  className="text-[11px] text-indigo-600 hover:underline font-semibold cursor-pointer disabled:opacity-50"
                >
                  {tabsLoading ? "Loading..." : "Refresh Tabs"}
                </button>
              </div>
              {openTabs.length > 0 ? (
                <select
                  aria-label="Target Chrome Tab"
                  value={selectedTabId}
                  onChange={(e) => setSelectedTabId(e.target.value)}
                  className="text-xs p-1.5 border border-gray-300 rounded-md bg-white outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer truncate"
                >
                  {openTabs.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.title ? `${t.title.slice(0, 38)} — ` : ""}
                      {t.url}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-[11px] text-amber-700">
                  {tabsError
                    ? "Open your target page in a Chrome tab and click Refresh Tabs (ensure Extension v1.2.0 is reloaded)."
                    : tabContext.fallbackUrl
                      ? `No tab open yet — Pick from Tab will open ${tabContext.fallbackUrl}`
                      : "Open the webpage you want to automate in another Chrome tab, then click Refresh Tabs."}
                </div>
              )}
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

          {fieldHint && (
            <div className="text-[11px] text-gray-500 leading-snug">
              {fieldHint}
            </div>
          )}

          {supportsVars && availableVariables.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span className="text-[10px] font-semibold uppercase text-gray-400 mr-0.5">
                Insert var:
              </span>
              {availableVariables.slice(0, 6).map((varToken) => (
                <button
                  key={varToken}
                  type="button"
                  onClick={() => insertVariableChip(key, varToken)}
                  className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                >
                  {`{{${varToken}}}`}
                </button>
              ))}
            </div>
          )}
        </div>,
      );
    }
  }

  return (
    <div className="shrink-0 w-[24%] min-w-[290px] max-w-[380px] h-full bg-white border border-gray-300 flex flex-col min-h-0">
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

      <div className="flex flex-col gap-2.5 w-full overflow-y-auto flex-1 p-4">
        <div className="p-3 rounded-xl border border-indigo-100 bg-indigo-50/70 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
              Visual Guidance · {guidance.category}
            </span>
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              {showGuide ? "Hide" : "Show"}
            </button>
          </div>
          <p className="text-xs text-gray-700 leading-relaxed">
            {guidance.summary}
          </p>
          {showGuide && (
            <>
              <ol className="list-decimal list-inside space-y-1 text-[11.5px] text-gray-600">
                {guidance.steps.map((step, i) => (
                  <li key={i} className="leading-snug">
                    {step}
                  </li>
                ))}
              </ol>
              {guidance.presets?.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-1.5 items-center">
                  <span className="text-[10px] font-bold uppercase text-indigo-500">
                    Quick Fill:
                  </span>
                  {guidance.presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyConfigUpdates(preset.values)}
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {isTargetTabNode && (
          <div className="p-3 rounded-xl border border-cyan-200 bg-cyan-50/60 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-cyan-900">
                Pick from Open Chrome Tabs
              </span>
              <button
                type="button"
                onClick={refreshOpenTabs}
                disabled={tabsLoading}
                className="text-[11px] font-semibold text-cyan-700 hover:underline cursor-pointer"
              >
                {tabsLoading ? "Scanning..." : "Refresh"}
              </button>
            </div>
            {openTabs.length > 0 ? (
              <>
                <select
                  aria-label="Open Chrome Tabs"
                  value={selectedTabId}
                  onChange={(e) => handleSelectOpenTabForTargetNode(e.target.value)}
                  className="text-xs p-2 border border-cyan-300 rounded-lg bg-white outline-none cursor-pointer"
                >
                  {openTabs.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.title ? `${t.title.slice(0, 34)} — ` : ""}
                      {t.url}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectOpenTabForTargetNode(selectedTabId)}
                    className="flex-1 text-xs font-semibold py-1.5 px-2.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white cursor-pointer"
                  >
                    Use Tab Rule
                  </button>
                  <button
                    type="button"
                    onClick={handleTestFocusTab}
                    className="text-xs font-semibold py-1.5 px-2.5 rounded-lg border border-cyan-300 bg-white hover:bg-cyan-100 text-cyan-900 cursor-pointer"
                  >
                    Focus Tab
                  </button>
                </div>
              </>
            ) : (
              <div className="text-[11px] text-cyan-900">
                {tabsError ||
                  "Open your portal website in another Chrome tab and click Refresh to auto-fill."}
              </div>
            )}
          </div>
        )}

        {capturedPreview && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                {capturedPreview.elementRole}
              </span>
              <span className="text-[11px] font-semibold text-emerald-800">
                {capturedPreview.matchCount === 1
                  ? "Unique match (1)"
                  : `Matches ${capturedPreview.matchCount} elements`}
              </span>
            </div>
            {capturedPreview.textPreview && (
              <div className="text-emerald-950 truncate">
                "{capturedPreview.textPreview}"
              </div>
            )}
            <div className="font-mono text-[11px] text-emerald-700 truncate">
              {capturedPreview.selector}
            </div>
          </div>
        )}

        {pickerFeedback && (
          <div
            role={pickerFeedback.type === "error" ? "alert" : "status"}
            className={`p-2.5 rounded-lg text-xs font-medium border ${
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
