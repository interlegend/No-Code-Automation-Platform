export const NODE_GUIDANCE = {
  // TRIGGERS
  start: {
    category: "TRIGGERS",
    summary: "Starts your workflow immediately when you click Demo Run.",
    steps: [
      "Keep this as the top starting block for manual workflows.",
      "Connect its bottom dot to your first browser or data step.",
    ],
    presets: [],
  },
  schedule: {
    category: "TRIGGERS",
    summary: "Defines a recurring Daily, Weekly, or Monthly background schedule.",
    steps: [
      "Choose Daily, Weekly, or Monthly and set the 24-hour time (e.g. 09:00).",
      "Save the workflow, then click Schedule in the top bar to sync Chrome alarms.",
    ],
    fieldHints: {
      time: "Use 24-hour HH:MM format, e.g. 08:30 or 18:00.",
    },
    presets: [
      { label: "Morning 08:00", values: { frequency: "Daily", time: "08:00" } },
      { label: "Evening 18:00", values: { frequency: "Daily", time: "18:00" } },
    ],
  },
  interval: {
    category: "TRIGGERS",
    summary: "Runs your workflow repeatedly every few seconds, minutes, or hours.",
    steps: [
      "Set the repeat frequency (for background Chrome alarms, use at least 1 minute).",
      "Click Schedule in the top bar after saving to activate background runs.",
    ],
    fieldHints: {
      every: "Number of units between runs (e.g. 1, 5, 15).",
    },
    presets: [
      { label: "Every 1 min", values: { every: 1, unit: "Minutes" } },
      { label: "Every 5 min", values: { every: 5, unit: "Minutes" } },
      { label: "Every 15 min", values: { every: 15, unit: "Minutes" } },
    ],
  },
  webhook: {
    category: "TRIGGERS",
    summary: "Defines an HTTP webhook trigger path for external integrations.",
    steps: [
      "Choose GET or POST and set a clean path like /webhook/notify.",
      "Connect downstream blocks to process incoming workflow steps.",
    ],
    presets: [
      {
        label: "POST Event",
        values: { method: "POST", path: "/webhook/portal-event" },
      },
    ],
  },

  // BROWSER
  target_tab: {
    category: "BROWSER",
    summary:
      "Attaches to an already logged-in Chrome tab instead of storing passwords.",
    steps: [
      "Sign into your portal manually in another Chrome tab.",
      "Pick that tab from Open Chrome Tabs below to auto-fill Match By & Search Value.",
      "Connect to Read text, Extract Data, Click, or Text blocks.",
    ],
    fieldHints: {
      match_value: "Keyword from the tab URL, title, or exact hostname.",
      fallback_url: "Optional URL to open if no matching tab is found.",
    },
    presets: [],
  },
  openwebsite: {
    category: "BROWSER",
    summary: "Opens a website URL in a Chrome tab for downstream browser steps.",
    steps: [
      "Enter a complete URL starting with https:// or http://.",
      "All connected Click, Read text, and Extract Data blocks run inside this tab.",
    ],
    fieldHints: {
      url: "Full URL, e.g. https://example.com",
    },
    presets: [
      { label: "Example.com", values: { url: "https://example.com" } },
    ],
  },
  click: {
    category: "BROWSER",
    summary: "Clicks a button, link, or interactive control on the target page.",
    steps: [
      "Choose the target Chrome tab below and click Pick from Tab.",
      "Chrome switches to that tab and highlights all clickable buttons & links.",
      "Click the control you want—its CSS selector fills automatically.",
    ],
    fieldHints: {
      targetelement:
        "Use Pick from Tab above, or enter a selector like button.submit or #login-btn.",
    },
    presets: [],
  },
  text: {
    category: "BROWSER",
    summary: "Types text into an input field, search box, or dropdown on the page.",
    steps: [
      "Click Pick from Tab to focus the page and see all input boxes highlighted.",
      "Select your target input box, then enter the text or {{variable}} to type.",
    ],
    fieldHints: {
      targetelement: "Pick the <input>, <textarea>, or <select> element visually.",
      text: "Plain text or {{variable}} value to type into the field.",
    },
    presets: [],
  },
  find_element: {
    category: "BROWSER",
    summary: "Verifies whether an element exists on screen before continuing.",
    steps: [
      "Click Pick from Tab to visually highlight & capture the element.",
      "Fails cleanly (and pauses schedules on portal login redirects) if missing.",
    ],
    fieldHints: {
      targetelement: "Selector for the badge, table, or message you expect to appear.",
    },
    presets: [],
  },
  read_text: {
    category: "BROWSER",
    summary: "Reads visible text from an element and saves it to a workflow variable.",
    steps: [
      "Pick your target Chrome tab below and click Pick from Tab.",
      "Click any highlighted heading, counter, or cell to capture its selector.",
      "Use {{your_variable}} in later Compare / Diff, Condition, or Notify blocks.",
    ],
    fieldHints: {
      targetelement: "Use Pick from Tab to click the text area directly on the page.",
      variable_name: "Name used in later blocks as {{variable_name}}.",
    },
    presets: [
      {
        label: "Page Heading (h1)",
        values: { targetelement: "h1", variable_name: "page_heading" },
      },
    ],
  },
  extract_data: {
    category: "BROWSER",
    summary:
      "Extracts structured tables (row objects), lists, attributes, or single text.",
    steps: [
      "Choose Extraction Mode (Table works great for LMS, exams, and grades).",
      "Click Pick from Tab to highlight tables or text elements directly on screen.",
      "Wire the output variable ({{extracted_data}}) into Compare / Diff.",
    ],
    fieldHints: {
      selector: "For tables, 'table' or a specific table ID picked via Pick from Tab.",
      attribute_name: "Only needed when Extraction Mode is set to Attribute (e.g. href).",
      variable_name: "Saved variable name (default: extracted_data).",
    },
    presets: [
      {
        label: "HTML Table",
        values: {
          selector: "table",
          mode: "Table (Structured Rows)",
          variable_name: "extracted_data",
          first_row_header: true,
        },
      },
      {
        label: "List Items",
        values: {
          selector: "li",
          mode: "List (All Matches)",
          variable_name: "extracted_list",
        },
      },
    ],
  },

  // LOGIC
  condition: {
    category: "LOGIC",
    summary:
      "Branches the workflow: left bottom dot runs if TRUE, right bottom dot if FALSE.",
    steps: [
      "Set First Value using a variable chip below (like {{diff.hasChanged}}).",
      "Choose an operator (==, !=, >, <, contains) and Second Value.",
      "Connect your alert/action block to the LEFT branch (True).",
    ],
    fieldHints: {
      first_value: "Click a variable chip below or type a literal value.",
    },
    presets: [
      {
        label: "When Diff Changed",
        values: {
          first_value: "{{diff.hasChanged}}",
          operator: "==",
          second_value: "true",
        },
      },
      {
        label: "Below 75 Threshold",
        values: {
          first_value: "{{attendance_pct}}",
          operator: "<",
          second_value: "75",
        },
      },
    ],
  },
  switch: {
    category: "LOGIC",
    summary: "Checks a value against comma-separated cases and picks a matching branch.",
    steps: [
      "Enter the {{variable}} or text to inspect in Value to Check.",
      "List comma-separated match options in Cases (plus default).",
    ],
    fieldHints: {
      cases: "Example: Open, Waitlist, Closed, default",
    },
    presets: [
      {
        label: "Status Cases",
        values: {
          check_value: "{{slot_status}}",
          cases: "Open, Waitlist, Closed, default",
        },
      },
    ],
  },
  loop: {
    category: "LOGIC",
    summary: "Repeats connected child steps a fixed number of times.",
    steps: [
      "Set Number of Iterations (capped safely at runtime to avoid infinite loops).",
      "Connect the step sequence after this block.",
    ],
    presets: [
      { label: "3 Retries", values: { iterations: 3 } },
      { label: "5 Cycles", values: { iterations: 5 } },
    ],
  },
  error_handling: {
    category: "LOGIC",
    summary: "Controls whether errors Stop, Retry, or Continue gracefully.",
    steps: [
      "Choose Stop, Retry, or Continue based on how critical the branch is.",
    ],
    presets: [
      { label: "Retry on Error", values: { action: "Retry" } },
      { label: "Continue Safely", values: { action: "Continue" } },
    ],
  },

  // FLOW
  wait: {
    category: "FLOW",
    summary: "Pauses workflow execution briefly (e.g. while a portal updates).",
    steps: [
      "Pick Milliseconds, Seconds, or Minutes and enter how long to wait.",
    ],
    presets: [
      { label: "Wait 1s", values: { duration: 1000, unit: "Milliseconds" } },
      { label: "Wait 3s", values: { duration: 3, unit: "Seconds" } },
    ],
  },
  for_each: {
    category: "FLOW",
    summary: "Iterates one item at a time over an extracted list or table rows.",
    steps: [
      "Set List/Array to an extracted variable like {{extracted_data}}.",
      "Reference the current item in downstream steps via {{item}}.",
    ],
    fieldHints: {
      list: "Use an extracted array variable like {{extracted_data}} or comma-separated text.",
    },
    presets: [
      {
        label: "Loop Extracted Rows",
        values: { list: "{{extracted_data}}", item_var: "item" },
      },
    ],
  },
  stop: {
    category: "FLOW",
    summary: "Stops the current execution branch cleanly with a status message.",
    steps: [
      "Choose Success or Error and optionally add a descriptive log message.",
    ],
    presets: [
      {
        label: "Stop as Success",
        values: { status: "Success", message: "Completed branch early." },
      },
    ],
  },

  // DATA
  set_variable: {
    category: "DATA",
    summary: "Creates or updates a workflow variable for use in later blocks.",
    steps: [
      "Enter a variable name (no spaces, e.g. threshold) and its value.",
      "Reference it later using {{threshold}}.",
    ],
    presets: [
      {
        label: "Target Threshold (75)",
        values: { variable_name: "threshold", value: "75" },
      },
    ],
  },
  get_variable: {
    category: "DATA",
    summary: "Reads a workflow variable into the node output for inspection.",
    steps: ["Enter the existing variable name (without curly braces)."],
    presets: [],
  },
  calculate: {
    category: "DATA",
    summary: "Performs math (+, -, *, /, %) on numbers or numeric variables.",
    steps: [
      "Enter numbers or {{variable}} chips in First Value and Second Value.",
      "Save the result to a variable name like total or margin.",
    ],
    presets: [
      {
        label: "Subtract from 100",
        values: {
          first_value: "100",
          operator: "-",
          second_value: "{{attendance_pct}}",
          result_variable: "gap",
        },
      },
    ],
  },
  format: {
    category: "DATA",
    summary: "Builds readable multi-variable text for messages or logs.",
    steps: [
      "Write a text template mixing words and {{variable}} chips.",
      "Save as formatted_text and pass it into Send Notification.",
    ],
    fieldHints: {
      template: "Supports both {{var}} and {var} placeholders.",
    },
    presets: [
      {
        label: "Diff Alert Summary",
        values: {
          template: "Change detected: {{diff.summaryText}}",
          result_variable: "formatted_text",
        },
      },
    ],
  },
  compare_diff: {
    category: "DATA",
    summary:
      "Compares current text or table rows against your saved baseline snapshot.",
    steps: [
      "Point Current Value at {{extracted_data}} or {{extracted_text}}.",
      "Give this monitor a unique Baseline Storage Key (e.g. ffcs_slots).",
      "Follow with Condition ({{diff.hasChanged}} == true) so alerts only fire on real changes.",
    ],
    fieldHints: {
      row_key_field:
        "For table arrays, enter a unique header key (e.g. course or student) for row-by-row diffs.",
      ignore_first_run:
        "Keep checked for monitoring so the first snapshot doesn't spam an alert.",
    },
    presets: [
      {
        label: "Monitor Extracted Data",
        values: {
          current_value: "{{extracted_data}}",
          storage_key: "portal_watch",
          result_variable: "diff",
          ignore_first_run: true,
          auto_save: true,
        },
      },
    ],
  },

  // STORAGE
  save_value: {
    category: "STORAGE",
    summary: "Persists a value in SQLite across separate runs for your account.",
    steps: [
      "Choose a Storage Key (e.g. last_attendance) and value such as {{attendance_pct}}.",
      "Read it back on future runs using Get Value.",
    ],
    presets: [],
  },
  get_value: {
    category: "STORAGE",
    summary: "Loads a previously saved persistent value into a workflow variable.",
    steps: [
      "Enter the exact Storage Key used in Save Value.",
      "Set Save To Variable so downstream blocks can use {{stored_val}}.",
    ],
    presets: [],
  },

  // NOTIFY
  send_notification: {
    category: "NOTIFY",
    summary: "Sends your message via Telegram Bot or dry-run console preview.",
    steps: [
      "Make sure your Telegram Bot Token & numeric Chat ID are saved via the Telegram button.",
      "Use variable chips like {{diff.summaryText}} inside Message Template.",
      "Use Console Log (Dry Run) when testing workflows safely.",
    ],
    fieldHints: {
      chat_id: "Leave blank to use your saved account Telegram Chat ID.",
    },
    presets: [
      {
        label: "Telegram Diff Alert",
        values: {
          channel: "Telegram",
          message: "Portal Change Detected!\n{{diff.summaryText}}",
          parse_mode: "Plain Text",
        },
      },
      {
        label: "Dry-Run Test Log",
        values: {
          channel: "Console Log (Dry Run)",
          message: "Snapshot check: {{diff.summaryText}}",
          parse_mode: "Plain Text",
        },
      },
    ],
  },
};

export const VARIABLE_FIELDS = new Set([
  "current_value",
  "first_value",
  "second_value",
  "check_value",
  "text",
  "template",
  "message",
  "value",
  "list",
]);

export function getNodeGuidance(nodeType) {
  return (
    NODE_GUIDANCE[nodeType] || {
      category: "BLOCK",
      summary: "Configure this block's properties below before running.",
      steps: ["Fill in the required fields and connect upstream/downstream blocks."],
      presets: [],
    }
  );
}

export function collectWorkflowVariables(nodes = [], currentNodeId = null) {
  const vars = new Set();

  for (const node of nodes) {
    if (!node || node.id === currentNodeId) continue;
    const cfg = node.data?.config || {};

    if (node.type === "read_text") {
      const v = String(cfg.variable_name?.value || "extracted_text").trim();
      if (v) vars.add(v);
    } else if (node.type === "extract_data") {
      const v = String(cfg.variable_name?.value || "extracted_data").trim();
      if (v) vars.add(v);
    } else if (node.type === "set_variable") {
      const v = String(cfg.variable_name?.value || "").trim();
      if (v) vars.add(v);
    } else if (node.type === "get_value") {
      const v = String(cfg.variable_name?.value || "stored_val").trim();
      if (v) vars.add(v);
    } else if (node.type === "calculate" || node.type === "format") {
      const v = String(cfg.result_variable?.value || "").trim();
      if (v) vars.add(v);
    } else if (node.type === "for_each") {
      const v = String(cfg.item_var?.value || "item").trim();
      if (v) vars.add(v);
    } else if (node.type === "compare_diff") {
      const base = String(cfg.result_variable?.value || "diff").trim() || "diff";
      vars.add(`${base}.hasChanged`);
      vars.add(`${base}.summaryText`);
      vars.add(`${base}.added.length`);
      vars.add(`${base}.changed.length`);
    }
  }

  return Array.from(vars);
}

export function deriveTabContextFromWorkflow(nodes = [], tabs = []) {
  const targetTabNode = nodes.find((n) => n?.type === "target_tab");
  const openSiteNode = nodes.find(
    (n) => n?.type === "openwebsite" || n?.type === "url",
  );

  const matchType =
    targetTabNode?.data?.config?.match_type?.value || "URL contains";
  const matchValue = String(
    targetTabNode?.data?.config?.match_value?.value || "",
  ).trim();
  const fallbackUrl = String(
    targetTabNode?.data?.config?.fallback_url?.value ||
      openSiteNode?.data?.config?.url?.value ||
      "",
  ).trim();

  let suggestedTab = null;
  if (tabs.length > 0) {
    if (matchValue) {
      const q = matchValue.toLowerCase();
      suggestedTab =
        tabs.find((t) => {
          const url = String(t.url || "").toLowerCase();
          const title = String(t.title || "").toLowerCase();
          if (matchType === "Title contains") return title.includes(q);
          if (matchType === "Domain equals") {
            try {
              const host = new URL(t.url).hostname.toLowerCase();
              return host === q || host.includes(q);
            } catch {
              return false;
            }
          }
          return url.includes(q);
        }) || null;
    }

    if (!suggestedTab && fallbackUrl) {
      try {
        const fallbackHost = new URL(fallbackUrl).hostname.toLowerCase();
        suggestedTab =
          tabs.find((t) =>
            String(t.url || "").toLowerCase().includes(fallbackHost),
          ) || null;
      } catch {
        // Ignore invalid URL
      }
    }

    if (!suggestedTab) {
      suggestedTab = tabs[0];
    }
  }

  return {
    matchHint: matchValue,
    fallbackUrl,
    suggestedTab,
  };
}
