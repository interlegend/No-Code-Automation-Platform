import validateGraph from "./workflowValidator.js";
import { executeBrowserCommand } from "./browserBridge.js";
import { setStorageValue, getStorageValue } from "./database/kvStorage.js";

const MAX_EXECUTION_STEPS = 1000;
const MAX_LOOP_ITERATIONS = 500;

function resolveVariablePath(pathStr, context) {
  if (!pathStr || typeof pathStr !== "string") return undefined;
  const trimmed = pathStr.trim();
  if (context.variables.has(trimmed)) {
    return context.variables.get(trimmed);
  }

  // Support dot/bracket notation: person.name, rows[0].attendance, diff.count
  const normalized = trimmed.replace(/\[(\w+)\]/g, ".$1");
  const tokens = normalized.split(".").map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0) return undefined;

  const baseName = tokens[0];
  if (!context.variables.has(baseName)) return undefined;

  let current = context.variables.get(baseName);
  for (let i = 1; i < tokens.length; i++) {
    if (current == null) return undefined;
    const key = tokens[i];
    current = current[key];
  }
  return current;
}

function interpolateVariables(rawValue, context) {
  if (rawValue == null) return "";
  const str = String(rawValue);
  return str.replace(/\{\{\s*([^}]+?)\s*\}\}|\{\s*([^}]+?)\s*\}/g, (match, p1, p2) => {
    const key = (p1 || p2 || "").trim();
    const val = resolveVariablePath(key, context);
    if (val !== undefined) {
      if (val !== null && typeof val === "object") {
        try {
          return JSON.stringify(val);
        } catch {
          return String(val);
        }
      }
      return String(val);
    }
    return match;
  });
}

function resolveConditionValue(val, context) {
  if (val == null) return "";
  const str = String(val).trim();
  // Check if it's {{path}} or {path}
  const match = str.match(/^\{\{\s*(.+?)\s*\}\}$/) || str.match(/^\{\s*(.+?)\s*\}$/);
  const keyToResolve = match ? match[1].trim() : str;
  const resolved = resolveVariablePath(keyToResolve, context);
  if (resolved !== undefined) return resolved;
  return interpolateVariables(str, context);
}

function updateActiveTab(context, res) {
  if (res?.result?.tabId != null) {
    context.browser.activeTabId = res.result.tabId;
  }
}

async function executionEngine(nodes, edges, options = {}) {
  await validateGraph(nodes, edges);

  const userId = options.userId || "anonymous";

  const context = {
    userId,
    variables: new Map(),
    nodeOutputs: new Map(),
    browser: {
      activeTabId: null,
    },
    execution: {
      stopped: false,
      status: null,
      message: null,
    },
  };

  let executionOrder = [];

  const openWebsite = async (current, context) => {
    let rawUrl = current.data?.config?.url?.value;
    let url = interpolateVariables(rawUrl, context).trim();
    if (!url) {
      throw new Error("Website URL is required");
    }
    if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(url)) {
      if (
        /^(localhost|\d{1,3}(?:\.\d{1,3}){3}|[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)(:\d+)?(\/.*)?$/i.test(
          url,
        )
      ) {
        url = `https://${url}`;
      } else {
        throw new Error("Website URL must start with http:// or https://");
      }
    }
    if (!/^https?:\/\//i.test(url)) {
      throw new Error("Website URL must start with http:// or https://");
    }
    try {
      new URL(url);
    } catch {
      throw new Error(`Invalid Website URL: ${url}`);
    }

    const res = await executeBrowserCommand("OPEN_URL", { url });
    updateActiveTab(context, res);
    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const targetTab = async (current, context) => {
    const matchType = current.data?.config?.match_type?.value || "URL contains";
    const rawMatchVal = current.data?.config?.match_value?.value ?? "";
    const matchValue = interpolateVariables(rawMatchVal, context).trim();
    const strategy = current.data?.config?.strategy?.value || "Most recently used";
    const rawFallback = current.data?.config?.fallback_url?.value ?? "";
    let fallbackUrl = interpolateVariables(rawFallback, context).trim();
    const focusTab = current.data?.config?.focus_tab?.value !== false;

    if (fallbackUrl && !/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(fallbackUrl)) {
      fallbackUrl = `https://${fallbackUrl}`;
    }

    const res = await executeBrowserCommand("TARGET_TAB", {
      matchType,
      matchValue,
      strategy,
      fallbackUrl,
      focusTab,
    });

    updateActiveTab(context, res);
    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const clickElement = async (current, context) => {
    const rawSelector = current.data?.config?.targetelement?.value;
    const selector = interpolateVariables(rawSelector, context).trim();
    if (!selector) {
      throw new Error("Element Selector is required for Click");
    }
    const res = await executeBrowserCommand("CLICK_ELEMENT", {
      selector,
      tabId: context.browser.activeTabId,
    });
    updateActiveTab(context, res);
    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const enterText = async (current, context) => {
    const rawSelector = current.data?.config?.targetelement?.value;
    const selector = interpolateVariables(rawSelector, context).trim();
    const rawText = current.data?.config?.text?.value ?? "";
    const text = interpolateVariables(rawText, context);
    if (!selector) {
      throw new Error("Element Selector is required for Text");
    }
    const res = await executeBrowserCommand("ENTER_TEXT", {
      selector,
      text,
      tabId: context.browser.activeTabId,
    });
    updateActiveTab(context, res);
    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const findElement = async (current, context) => {
    const rawSelector = current.data?.config?.targetelement?.value;
    const selector = interpolateVariables(rawSelector, context).trim();
    if (!selector) {
      throw new Error("Element Selector is required for Find Element");
    }
    const res = await executeBrowserCommand("FIND_ELEMENT", {
      selector,
      tabId: context.browser.activeTabId,
    });
    updateActiveTab(context, res);
    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const readText = async (current, context) => {
    const rawSelector = current.data?.config?.targetelement?.value;
    const selector = interpolateVariables(rawSelector, context).trim();
    const varName = current.data?.config?.variable_name?.value?.trim();
    if (!selector) {
      throw new Error("Element Selector is required for Read text");
    }
    const res = await executeBrowserCommand("READ_TEXT", {
      selector,
      tabId: context.browser.activeTabId,
    });
    updateActiveTab(context, res);
    const extractedText = res?.result?.text ?? "";
    if (varName) {
      context.variables.set(varName, extractedText);
    }
    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const extractData = async (current, context) => {
    const rawSelector =
      current.data?.config?.selector?.value ||
      current.data?.config?.targetelement?.value ||
      "";
    const selector = interpolateVariables(rawSelector, context).trim();
    const mode = current.data?.config?.mode?.value || "Single Text";
    const rawAttr = current.data?.config?.attribute_name?.value ?? "";
    const attributeName = interpolateVariables(rawAttr, context).trim();
    const varName = current.data?.config?.variable_name?.value?.trim();
    const firstRowHeader = current.data?.config?.first_row_header?.value !== false;

    if (!selector) {
      throw new Error("Element Selector is required for Extract Data");
    }

    const res = await executeBrowserCommand("EXTRACT_DATA", {
      selector,
      mode,
      attributeName,
      firstRowHeader,
      tabId: context.browser.activeTabId,
    });

    updateActiveTab(context, res);

    let extractedValue;
    if (mode === "Table (Structured Rows)") {
      extractedValue = res.result?.table ?? [];
    } else if (mode === "List (All Matches)") {
      extractedValue = res.result?.list ?? [];
    } else if (mode === "Attribute") {
      extractedValue = res.result?.value ?? "";
    } else {
      extractedValue = res.result?.text ?? "";
    }

    if (varName) {
      context.variables.set(varName, extractedValue);
    }

    context.nodeOutputs.set(current.id, res.result);
    return res;
  };

  const forEach = async (current, context) => {
    const arrKey = current.data?.config?.list?.value;
    const itemVar = current.data?.config?.item_var?.value?.trim() || "item";

    let arr = resolveVariablePath(String(arrKey).replace(/^\{\{\s*|\s*\}\}$/g, ""), context);
    if (!Array.isArray(arr) && context.variables.has(arrKey)) {
      arr = context.variables.get(arrKey);
    }
    if (!Array.isArray(arr)) {
      try {
        const parsed = JSON.parse(interpolateVariables(arrKey, context));
        if (Array.isArray(parsed)) arr = parsed;
      } catch {
        arr = [];
      }
    }

    if (!Array.isArray(arr)) {
      arr = [];
    }

    const selectedHandle = "bottom_left";
    const body = getNextNode(current, edges, nodes, selectedHandle);
    const maxItems = Math.min(arr.length, MAX_LOOP_ITERATIONS);

    for (let i = 0; i < maxItems; i++) {
      if (context.execution.stopped) break;
      context.variables.set(itemVar, arr[i]);
      context.variables.set(`${itemVar}_index`, i);
      await executePath(body, executionOrder, current.id);
    }
  };

  const stop = (current, context) => {
    const status = current.data?.config?.status?.value || "Success";
    const message = interpolateVariables(current.data?.config?.message?.value, context);
    context.execution.stopped = true;
    context.execution.status = status;
    context.execution.message = message;
    context.nodeOutputs.set(current.id, { status, message });
  };

  const wait = async (current, context) => {
    const duration = Number(current.data?.config?.duration?.value) || 0;
    const unit = current.data?.config?.unit?.value || "Milliseconds";
    let multiplier = 1;
    switch (unit.toLowerCase()) {
      case "milliseconds":
        multiplier = 1;
        break;
      case "seconds":
        multiplier = 1000;
        break;
      case "minutes":
        multiplier = 60000;
        break;
      default:
        throw new Error(`Invalid time unit: ${unit}`);
    }
    // Cap wait in engine to 30s to avoid hanging requests
    const ms = Math.min(duration * multiplier, 30000);
    await new Promise((resolve) => setTimeout(resolve, ms));
    context.nodeOutputs.set(current.id, { waitedMs: ms });
  };

  const loop = async (current, context) => {
    const rawCount = current.data?.config?.iterations?.value;
    const icount = Math.max(0, Math.min(Number(rawCount) || 0, MAX_LOOP_ITERATIONS));
    const selectedHandle = "bottom_left";
    const body = getNextNode(current, edges, nodes, selectedHandle);

    for (let i = 0; i < icount; i++) {
      if (context.execution.stopped) break;
      context.variables.set("loop_index", i);
      await executePath(body, executionOrder, current.id);
    }
  };

  const condition = (current, context) => {
    const rawFirst = current.data?.config?.first_value?.value;
    const rawSecond = current.data?.config?.second_value?.value;
    const operator = current.data?.config?.operator?.value || "==";

    const firstValue = resolveConditionValue(rawFirst, context);
    const secondValue = resolveConditionValue(rawSecond, context);

    let result = false;
    const num1 = Number(firstValue);
    const num2 = Number(secondValue);
    const bothNumeric =
      firstValue !== "" &&
      secondValue !== "" &&
      firstValue !== null &&
      secondValue !== null &&
      !Number.isNaN(num1) &&
      !Number.isNaN(num2);

    switch (operator) {
      case "==":
        result = bothNumeric
          ? num1 === num2
          : String(firstValue) === String(secondValue);
        break;
      case "!=":
        result = bothNumeric
          ? num1 !== num2
          : String(firstValue) !== String(secondValue);
        break;
      case ">":
        result = bothNumeric
          ? num1 > num2
          : String(firstValue) > String(secondValue);
        break;
      case "<":
        result = bothNumeric
          ? num1 < num2
          : String(firstValue) < String(secondValue);
        break;
      case ">=":
        result = bothNumeric
          ? num1 >= num2
          : String(firstValue) >= String(secondValue);
        break;
      case "<=":
        result = bothNumeric
          ? num1 <= num2
          : String(firstValue) <= String(secondValue);
        break;
      case "contains": {
        if (Array.isArray(firstValue)) {
          result = firstValue.some(
            (item) => String(item).toLowerCase() === String(secondValue).toLowerCase(),
          );
        } else {
          const str1 = String(firstValue ?? "").toLowerCase();
          const str2 = String(secondValue ?? "").toLowerCase();
          result = str1.includes(str2);
        }
        break;
      }
      default:
        throw new Error(`Unknown Operator: ${operator}`);
    }

    context.nodeOutputs.set(current.id, {
      conditionMet: result,
      firstValue,
      secondValue,
      operator,
    });
    return result;
  };

  const setVariable = (current, context) => {
    const key = current.data?.config?.variable_name?.value;
    const rawVal = current.data?.config?.value?.value;
    if (!key) return null;

    let val;
    // Check if rawVal references another variable directly
    if (typeof rawVal === "string" && context.variables.has(rawVal.trim())) {
      val = context.variables.get(rawVal.trim());
    } else {
      const resolved = resolveVariablePath(
        String(rawVal).replace(/^\{\{\s*|\s*\}\}$/g, ""),
        context,
      );
      if (resolved !== undefined) {
        val = resolved;
      } else {
        val = interpolateVariables(rawVal, context);
      }
    }

    context.variables.set(key, val);
    context.nodeOutputs.set(current.id, val);
    return val;
  };

  const getVariable = (current, context) => {
    const key = current.data?.config?.variable_name?.value;
    if (!key || !context.variables.has(key)) {
      context.nodeOutputs.set(current.id, null);
      return null;
    }
    const val = context.variables.get(key);
    context.nodeOutputs.set(current.id, val);
    return val;
  };

  const calculate = (current, context) => {
    let firstValue = current.data?.config?.first_value?.value;
    const operator = current.data?.config?.operator?.value;
    let secondValue = current.data?.config?.second_value?.value;
    const resultVariable = current.data?.config?.result_variable?.value?.trim();

    firstValue = resolveConditionValue(firstValue, context);
    secondValue = resolveConditionValue(secondValue, context);

    if (!resultVariable) return null;

    let num1 = Number(firstValue);
    let num2 = Number(secondValue);
    if (Number.isNaN(num1) || Number.isNaN(num2)) {
      throw new Error(`Invalid calculation operands: "${firstValue}" and "${secondValue}"`);
    }

    let calculated;
    switch (operator) {
      case "+":
        calculated = num1 + num2;
        break;
      case "-":
        calculated = num1 - num2;
        break;
      case "*":
        calculated = num1 * num2;
        break;
      case "/":
        if (num2 === 0) {
          throw new Error("Invalid Operation: Division by Zero");
        }
        calculated = num1 / num2;
        break;
      case "%":
        if (num2 === 0) {
          throw new Error("Invalid Operation: Modulo by Zero");
        }
        calculated = num1 % num2;
        break;
      default:
        throw new Error(`Unknown Operator: ${operator}`);
    }

    context.variables.set(resultVariable, calculated);
    context.nodeOutputs.set(current.id, calculated);
    return calculated;
  };

  const formatText = (current, context) => {
    const template = current.data?.config?.template?.value ?? "";
    const resultVariable = current.data?.config?.result_variable?.value?.trim();
    const formatted = interpolateVariables(template, context);
    if (resultVariable) {
      context.variables.set(resultVariable, formatted);
    }
    context.nodeOutputs.set(current.id, formatted);
    return formatted;
  };

  const saveValue = (current, context) => {
    const rawKey = current.data?.config?.key?.value;
    const rawVal = current.data?.config?.value?.value;
    const key = interpolateVariables(rawKey, context).trim();
    if (!key) {
      throw new Error("Storage Key is required for Save Value");
    }

    let valToSave;
    const varMatch =
      typeof rawVal === "string"
        ? rawVal.match(/^\{\{\s*(.+?)\s*\}\}$/) ||
          rawVal.match(/^\{\s*(.+?)\s*\}$/)
        : null;
    const targetVar = varMatch
      ? varMatch[1].trim()
      : typeof rawVal === "string"
        ? rawVal.trim()
        : null;

    if (targetVar && context.variables.has(targetVar)) {
      valToSave = context.variables.get(targetVar);
    } else if (targetVar) {
      const resolved = resolveVariablePath(targetVar, context);
      valToSave =
        resolved !== undefined ? resolved : interpolateVariables(rawVal, context);
    } else {
      valToSave = interpolateVariables(rawVal, context);
    }

    setStorageValue(context.userId, key, valToSave);
    context.nodeOutputs.set(current.id, { key, saved: true, value: valToSave });
    return valToSave;
  };

  const getValue = (current, context) => {
    const rawKey = current.data?.config?.key?.value;
    const varName = current.data?.config?.variable_name?.value?.trim();
    const key = interpolateVariables(rawKey, context).trim();
    if (!key) {
      throw new Error("Storage Key is required for Get Value");
    }

    const val = getStorageValue(context.userId, key);
    if (varName && val !== undefined) {
      context.variables.set(varName, val);
    }
    context.nodeOutputs.set(current.id, val !== undefined ? val : null);
    return val;
  };

  const caseHandler = {
    start: () => {},
    schedule: (current, context) => {
      const freq = current.data?.config?.frequency?.value || "Daily";
      const time = current.data?.config?.time?.value || "09:00";
      const info = { triggered: true, type: "schedule", frequency: freq, time };
      context.nodeOutputs.set(current.id, info);
      return info;
    },
    interval: (current, context) => {
      const every = current.data?.config?.every?.value || 5;
      const unit = current.data?.config?.unit?.value || "Minutes";
      const info = { triggered: true, type: "interval", every, unit };
      context.nodeOutputs.set(current.id, info);
      return info;
    },
    webhook: (current, context) => {
      const method = current.data?.config?.method?.value || "POST";
      const path = current.data?.config?.path?.value || "/webhook";
      const info = { triggered: true, type: "webhook", method, path };
      context.nodeOutputs.set(current.id, info);
      return info;
    },
    set_variable: setVariable,
    get_variable: getVariable,
    calculate: calculate,
    format: formatText,
    condition: condition,
    switch: (current, context) => {
      const rawVal = current.data?.config?.check_value?.value ?? "";
      const val = resolveConditionValue(rawVal, context);
      const rawCases = current.data?.config?.cases?.value || "";
      const cases = rawCases.split(",").map((c) => c.trim()).filter(Boolean);
      const matchedCase = cases.find((c) => String(c) === String(val)) || "default";
      context.nodeOutputs.set(current.id, { value: val, matchedCase });
      return matchedCase;
    },
    loop: loop,
    wait: wait,
    stop: stop,
    for_each: forEach,
    error_handling: (current, context) => {
      const action = current.data?.config?.action?.value || "Stop";
      const info = { handled: true, action };
      context.nodeOutputs.set(current.id, info);
      return info;
    },
    openwebsite: openWebsite,
    target_tab: targetTab,
    click: clickElement,
    text: enterText,
    find_element: findElement,
    read_text: readText,
    extract_data: extractData,
    save_value: saveValue,
    get_value: getValue,
  };


  const getNextNode = (current, edges, nodes, selectedHandle) => {
    for (const edge of edges) {
      if (edge.source == current.id) {
        if (selectedHandle && edge.sourceHandle === selectedHandle) {
          return nodes.find((node) => node.id == edge.target);
        }
        if (!selectedHandle) {
          return nodes.find((node) => node.id == edge.target);
        }
      }
    }
    return null;
  };

  const executeNode = async (node) => {
    const handle = caseHandler[node.type];
    if (handle) {
      return await handle(node, context);
    }
    throw new Error(`Invalid Node Type: ${node.type}`);
  };

  const executePath = async (current, executionOrder, stopAt) => {
    while (current && current.id != stopAt && !context.execution.stopped) {
      if (executionOrder.length >= MAX_EXECUTION_STEPS) {
        throw new Error(
          `Maximum execution step limit (${MAX_EXECUTION_STEPS}) exceeded. Workflow stopped to prevent infinite loops.`,
        );
      }

      executionOrder.push(current.id);
      let selectedHandle;
      let result = await executeNode(current);

      if (current.type === "condition") {
        selectedHandle = result ? "bottom_left" : "bottom_right";
      } else if (current.type === "loop" || current.type === "for_each") {
        selectedHandle = "bottom_right";
      }

      current = getNextNode(current, edges, nodes, selectedHandle);
    }
    return executionOrder;
  };

  const start = nodes.find((node) => node.type === "start");
  executionOrder = await executePath(start, executionOrder);

  return {
    execution: context.execution,
    nodes,
    executionOrder,
    variables: Object.fromEntries(context.variables),
    nodeOutputs: Object.fromEntries(context.nodeOutputs),
  };
}

export default executionEngine;
export {
  resolveVariablePath,
  interpolateVariables,
  resolveConditionValue,
  executionEngine,
};
