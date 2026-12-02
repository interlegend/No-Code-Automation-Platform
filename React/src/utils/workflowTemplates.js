import play from "../assets/play.png";

export const WORKFLOW_TEMPLATES = [
  {
    id: "ffcs-slot-monitor",
    name: "FFCS Slot Monitor",
    role: "Students",
    badge: "Real-Time Polling",
    triggerSummary: "Every 1 min",
    tags: ["FFCS", "VTOP", "Seats", "Telegram"],
    description:
      "Attach to your logged-in course registration tab, extract seat availability every minute, detect any change, and ping Telegram immediately.",
    stepsPreview: [
      "Interval (1m)",
      "Target Tab",
      "Extract Data",
      "Compare / Diff",
      "Condition",
      "Telegram Alert",
    ],
    setupTip:
      "Open your course registration portal in Chrome, sign in, click 'Pick from Tab' on Extract Data to point at the seat count cell, and configure Telegram.",
    nodes: [
      {
        id: "ffcs-1",
        type: "interval",
        position: { x: 320, y: 40 },
        data: {
          icon: play,
          title: "Interval",
          description: "Trigger after every interval",
          config: {
            every: { label: "Repeat Every", type: "number", value: 1 },
            unit: {
              label: "Time Unit",
              type: "dropdown",
              options: ["Seconds", "Minutes", "Hours"],
              value: "Minutes",
            },
          },
        },
      },
      {
        id: "ffcs-2",
        type: "target_tab",
        position: { x: 320, y: 190 },
        data: {
          icon: play,
          title: "Target Tab",
          description: "Find and select existing browser tab",
          config: {
            match_type: {
              label: "Match By",
              type: "dropdown",
              options: ["URL contains", "Title contains", "Domain equals"],
              value: "URL contains",
            },
            match_value: { label: "Search Value", type: "text", value: "vtop" },
            strategy: {
              label: "Match Strategy",
              type: "dropdown",
              options: [
                "Most recently used",
                "First match",
                "Open fallback URL if missing",
              ],
              value: "Most recently used",
            },
            fallback_url: {
              label: "Fallback URL (if missing)",
              type: "text",
              value: "",
            },
            focus_tab: {
              label: "Bring Tab to Front",
              type: "checkbox",
              value: false,
              helpText: "Focus matched tab",
            },
          },
        },
      },
      {
        id: "ffcs-3",
        type: "extract_data",
        position: { x: 320, y: 340 },
        data: {
          icon: play,
          title: "Extract Data",
          description: "Extract text, attributes, lists or tables",
          config: {
            selector: {
              label: "Element Selector",
              type: "text",
              value: ".slot-status",
            },
            mode: {
              label: "Extraction Mode",
              type: "dropdown",
              options: [
                "Single Text",
                "Attribute",
                "List (All Matches)",
                "Table (Structured Rows)",
              ],
              value: "Single Text",
            },
            attribute_name: {
              label: "Attribute Name (for Attribute mode)",
              type: "text",
              value: "",
            },
            variable_name: {
              label: "Save Result To Variable",
              type: "text",
              value: "slot_status",
            },
            first_row_header: {
              label: "First Row is Header (for Table)",
              type: "checkbox",
              value: true,
              helpText: "Treat 1st row as column headers",
            },
          },
        },
      },
      {
        id: "ffcs-4",
        type: "compare_diff",
        position: { x: 320, y: 490 },
        data: {
          icon: play,
          title: "Compare / Diff",
          description: "Detect changes vs saved baseline",
          config: {
            current_value: {
              label: "Current Value / Variable",
              type: "text",
              value: "{{slot_status}}",
            },
            storage_key: {
              label: "Baseline Storage Key",
              type: "text",
              value: "ffcs_slot_status",
            },
            row_key_field: {
              label: "Row Key Column (optional)",
              type: "text",
              value: "",
            },
            result_variable: {
              label: "Save Diff Result As",
              type: "text",
              value: "diff",
            },
            ignore_first_run: {
              label: "Suppress First Run Alert",
              type: "checkbox",
              value: true,
              helpText: "Save initial baseline without alerting",
            },
            auto_save: {
              label: "Auto-Update Baseline",
              type: "checkbox",
              value: true,
              helpText: "Update baseline when changes detected",
            },
          },
        },
      },
      {
        id: "ffcs-5",
        type: "condition",
        position: { x: 320, y: 640 },
        data: {
          icon: play,
          title: "Condition",
          description: "Check for a condition",
          config: {
            first_value: {
              label: "First Value",
              type: "text",
              value: "{{diff.hasChanged}}",
            },
            operator: {
              label: "Operator",
              type: "dropdown",
              options: ["==", "!=", ">", "<", "contains"],
              value: "==",
            },
            second_value: {
              label: "Second Value",
              type: "text",
              value: "true",
            },
          },
        },
      },
      {
        id: "ffcs-6",
        type: "send_notification",
        position: { x: 200, y: 800 },
        data: {
          icon: play,
          title: "Send Notification",
          description: "Send alert via Telegram or dry-run log",
          config: {
            channel: {
              label: "Channel",
              type: "dropdown",
              options: ["Telegram", "Console Log (Dry Run)"],
              value: "Telegram",
            },
            message: {
              label: "Message Template",
              type: "textarea",
              value: "FFCS Slot Alert!\n{{diff.summaryText}}",
            },
            chat_id: {
              label: "Chat ID Override (optional)",
              type: "text",
              value: "",
            },
            parse_mode: {
              label: "Formatting Mode",
              type: "dropdown",
              options: ["Plain Text", "Markdown", "HTML"],
              value: "Plain Text",
            },
            result_variable: {
              label: "Save Delivery Info As",
              type: "text",
              value: "notification_result",
            },
          },
        },
      },
    ],
    edges: [
      { id: "e-ffcs-1-2", source: "ffcs-1", sourceHandle: "bottom", target: "ffcs-2", targetHandle: "top" },
      { id: "e-ffcs-2-3", source: "ffcs-2", sourceHandle: "bottom", target: "ffcs-3", targetHandle: "top" },
      { id: "e-ffcs-3-4", source: "ffcs-3", sourceHandle: "bottom", target: "ffcs-4", targetHandle: "top" },
      { id: "e-ffcs-4-5", source: "ffcs-4", sourceHandle: "bottom", target: "ffcs-5", targetHandle: "top" },
      { id: "e-ffcs-5-6", source: "ffcs-5", sourceHandle: "bottom_left", target: "ffcs-6", targetHandle: "top" },
    ],
  },
  {
    id: "lms-assignment-monitor",
    name: "LMS Assignment Monitor",
    role: "Students",
    badge: "Daily Schedule",
    triggerSummary: "Daily 08:00",
    tags: ["LMS", "Moodle", "Canvas", "Assignments"],
    description:
      "Check your LMS portal table every morning, diff added or updated assignments against yesterday's snapshot, and send a Telegram summary.",
    stepsPreview: [
      "Daily (08:00)",
      "Target Tab",
      "Extract Table",
      "Compare / Diff",
      "Condition",
      "Telegram Alert",
    ],
    setupTip:
      "Update the Target Tab search value (e.g. 'moodle' or 'canvas') and verify the table selector matches your assignment list.",
    nodes: [
      {
        id: "lms-1",
        type: "schedule",
        position: { x: 320, y: 40 },
        data: {
          icon: play,
          title: "Schedule",
          description: "Trigger at a specific time",
          config: {
            frequency: {
              label: "Frequency",
              type: "dropdown",
              options: ["Daily", "Weekly", "Monthly"],
              value: "Daily",
            },
            time: { label: "Time (e.g. 09:00)", type: "text", value: "08:00" },
          },
        },
      },
      {
        id: "lms-2",
        type: "target_tab",
        position: { x: 320, y: 190 },
        data: {
          icon: play,
          title: "Target Tab",
          description: "Find and select existing browser tab",
          config: {
            match_type: {
              label: "Match By",
              type: "dropdown",
              options: ["URL contains", "Title contains", "Domain equals"],
              value: "URL contains",
            },
            match_value: { label: "Search Value", type: "text", value: "moodle" },
            strategy: {
              label: "Match Strategy",
              type: "dropdown",
              options: [
                "Most recently used",
                "First match",
                "Open fallback URL if missing",
              ],
              value: "Most recently used",
            },
            fallback_url: { label: "Fallback URL (if missing)", type: "text", value: "" },
            focus_tab: {
              label: "Bring Tab to Front",
              type: "checkbox",
              value: false,
              helpText: "Focus matched tab",
            },
          },
        },
      },
      {
        id: "lms-3",
        type: "extract_data",
        position: { x: 320, y: 340 },
        data: {
          icon: play,
          title: "Extract Data",
          description: "Extract text, attributes, lists or tables",
          config: {
            selector: { label: "Element Selector", type: "text", value: "table" },
            mode: {
              label: "Extraction Mode",
              type: "dropdown",
              options: [
                "Single Text",
                "Attribute",
                "List (All Matches)",
                "Table (Structured Rows)",
              ],
              value: "Table (Structured Rows)",
            },
            attribute_name: {
              label: "Attribute Name (for Attribute mode)",
              type: "text",
              value: "",
            },
            variable_name: {
              label: "Save Result To Variable",
              type: "text",
              value: "extracted_data",
            },
            first_row_header: {
              label: "First Row is Header (for Table)",
              type: "checkbox",
              value: true,
              helpText: "Treat 1st row as column headers",
            },
          },
        },
      },
      {
        id: "lms-4",
        type: "compare_diff",
        position: { x: 320, y: 490 },
        data: {
          icon: play,
          title: "Compare / Diff",
          description: "Detect changes vs saved baseline",
          config: {
            current_value: {
              label: "Current Value / Variable",
              type: "text",
              value: "{{extracted_data}}",
            },
            storage_key: {
              label: "Baseline Storage Key",
              type: "text",
              value: "lms_assignments",
            },
            row_key_field: {
              label: "Row Key Column (optional)",
              type: "text",
              value: "assignment",
            },
            result_variable: { label: "Save Diff Result As", type: "text", value: "diff" },
            ignore_first_run: {
              label: "Suppress First Run Alert",
              type: "checkbox",
              value: true,
              helpText: "Save initial baseline without alerting",
            },
            auto_save: {
              label: "Auto-Update Baseline",
              type: "checkbox",
              value: true,
              helpText: "Update baseline when changes detected",
            },
          },
        },
      },
      {
        id: "lms-5",
        type: "condition",
        position: { x: 320, y: 640 },
        data: {
          icon: play,
          title: "Condition",
          description: "Check for a condition",
          config: {
            first_value: { label: "First Value", type: "text", value: "{{diff.hasChanged}}" },
            operator: {
              label: "Operator",
              type: "dropdown",
              options: ["==", "!=", ">", "<", "contains"],
              value: "==",
            },
            second_value: { label: "Second Value", type: "text", value: "true" },
          },
        },
      },
      {
        id: "lms-6",
        type: "send_notification",
        position: { x: 200, y: 800 },
        data: {
          icon: play,
          title: "Send Notification",
          description: "Send alert via Telegram or dry-run log",
          config: {
            channel: {
              label: "Channel",
              type: "dropdown",
              options: ["Telegram", "Console Log (Dry Run)"],
              value: "Telegram",
            },
            message: {
              label: "Message Template",
              type: "textarea",
              value: "LMS Assignment Update:\n{{diff.summaryText}}",
            },
            chat_id: { label: "Chat ID Override (optional)", type: "text", value: "" },
            parse_mode: {
              label: "Formatting Mode",
              type: "dropdown",
              options: ["Plain Text", "Markdown", "HTML"],
              value: "Plain Text",
            },
            result_variable: {
              label: "Save Delivery Info As",
              type: "text",
              value: "notification_result",
            },
          },
        },
      },
    ],
    edges: [
      { id: "e-lms-1-2", source: "lms-1", sourceHandle: "bottom", target: "lms-2", targetHandle: "top" },
      { id: "e-lms-2-3", source: "lms-2", sourceHandle: "bottom", target: "lms-3", targetHandle: "top" },
      { id: "e-lms-3-4", source: "lms-3", sourceHandle: "bottom", target: "lms-4", targetHandle: "top" },
      { id: "e-lms-4-5", source: "lms-4", sourceHandle: "bottom", target: "lms-5", targetHandle: "top" },
      { id: "e-lms-5-6", source: "lms-5", sourceHandle: "bottom_left", target: "lms-6", targetHandle: "top" },
    ],
  },
  {
    id: "exam-schedule-watcher",
    name: "Exam Schedule Watcher",
    role: "Students",
    badge: "Table Diff",
    triggerSummary: "Daily 09:00",
    tags: ["Exams", "CAT", "FAT", "Seating"],
    description:
      "Monitor your exam timetable and seating table row-by-row for changes in venue, seat number, or date, and notify immediately.",
    stepsPreview: [
      "Daily (09:00)",
      "Target Tab",
      "Extract Table",
      "Compare / Diff",
      "Condition",
      "Telegram Alert",
    ],
    setupTip:
      "Match the Row Key Column (e.g. 'course_code' or 'course') to the header name inside your exam portal table.",
    nodes: [
      {
        id: "exam-1",
        type: "schedule",
        position: { x: 320, y: 40 },
        data: {
          icon: play,
          title: "Schedule",
          description: "Trigger at a specific time",
          config: {
            frequency: {
              label: "Frequency",
              type: "dropdown",
              options: ["Daily", "Weekly", "Monthly"],
              value: "Daily",
            },
            time: { label: "Time (e.g. 09:00)", type: "text", value: "09:00" },
          },
        },
      },
      {
        id: "exam-2",
        type: "target_tab",
        position: { x: 320, y: 190 },
        data: {
          icon: play,
          title: "Target Tab",
          description: "Find and select existing browser tab",
          config: {
            match_type: {
              label: "Match By",
              type: "dropdown",
              options: ["URL contains", "Title contains", "Domain equals"],
              value: "URL contains",
            },
            match_value: { label: "Search Value", type: "text", value: "exam" },
            strategy: {
              label: "Match Strategy",
              type: "dropdown",
              options: [
                "Most recently used",
                "First match",
                "Open fallback URL if missing",
              ],
              value: "Most recently used",
            },
            fallback_url: { label: "Fallback URL (if missing)", type: "text", value: "" },
            focus_tab: {
              label: "Bring Tab to Front",
              type: "checkbox",
              value: false,
              helpText: "Focus matched tab",
            },
          },
        },
      },
      {
        id: "exam-3",
        type: "extract_data",
        position: { x: 320, y: 340 },
        data: {
          icon: play,
          title: "Extract Data",
          description: "Extract text, attributes, lists or tables",
          config: {
            selector: { label: "Element Selector", type: "text", value: "table" },
            mode: {
              label: "Extraction Mode",
              type: "dropdown",
              options: [
                "Single Text",
                "Attribute",
                "List (All Matches)",
                "Table (Structured Rows)",
              ],
              value: "Table (Structured Rows)",
            },
            attribute_name: {
              label: "Attribute Name (for Attribute mode)",
              type: "text",
              value: "",
            },
            variable_name: {
              label: "Save Result To Variable",
              type: "text",
              value: "exam_rows",
            },
            first_row_header: {
              label: "First Row is Header (for Table)",
              type: "checkbox",
              value: true,
              helpText: "Treat 1st row as column headers",
            },
          },
        },
      },
      {
        id: "exam-4",
        type: "compare_diff",
        position: { x: 320, y: 490 },
        data: {
          icon: play,
          title: "Compare / Diff",
          description: "Detect changes vs saved baseline",
          config: {
            current_value: {
              label: "Current Value / Variable",
              type: "text",
              value: "{{exam_rows}}",
            },
            storage_key: {
              label: "Baseline Storage Key",
              type: "text",
              value: "exam_timetable",
            },
            row_key_field: {
              label: "Row Key Column (optional)",
              type: "text",
              value: "course",
            },
            result_variable: { label: "Save Diff Result As", type: "text", value: "diff" },
            ignore_first_run: {
              label: "Suppress First Run Alert",
              type: "checkbox",
              value: true,
              helpText: "Save initial baseline without alerting",
            },
            auto_save: {
              label: "Auto-Update Baseline",
              type: "checkbox",
              value: true,
              helpText: "Update baseline when changes detected",
            },
          },
        },
      },
      {
        id: "exam-5",
        type: "condition",
        position: { x: 320, y: 640 },
        data: {
          icon: play,
          title: "Condition",
          description: "Check for a condition",
          config: {
            first_value: { label: "First Value", type: "text", value: "{{diff.hasChanged}}" },
            operator: {
              label: "Operator",
              type: "dropdown",
              options: ["==", "!=", ">", "<", "contains"],
              value: "==",
            },
            second_value: { label: "Second Value", type: "text", value: "true" },
          },
        },
      },
      {
        id: "exam-6",
        type: "send_notification",
        position: { x: 200, y: 800 },
        data: {
          icon: play,
          title: "Send Notification",
          description: "Send alert via Telegram or dry-run log",
          config: {
            channel: {
              label: "Channel",
              type: "dropdown",
              options: ["Telegram", "Console Log (Dry Run)"],
              value: "Telegram",
            },
            message: {
              label: "Message Template",
              type: "textarea",
              value: "Exam Schedule Update:\n{{diff.summaryText}}",
            },
            chat_id: { label: "Chat ID Override (optional)", type: "text", value: "" },
            parse_mode: {
              label: "Formatting Mode",
              type: "dropdown",
              options: ["Plain Text", "Markdown", "HTML"],
              value: "Plain Text",
            },
            result_variable: {
              label: "Save Delivery Info As",
              type: "text",
              value: "notification_result",
            },
          },
        },
      },
    ],
    edges: [
      { id: "e-exam-1-2", source: "exam-1", sourceHandle: "bottom", target: "exam-2", targetHandle: "top" },
      { id: "e-exam-2-3", source: "exam-2", sourceHandle: "bottom", target: "exam-3", targetHandle: "top" },
      { id: "e-exam-3-4", source: "exam-3", sourceHandle: "bottom", target: "exam-4", targetHandle: "top" },
      { id: "e-exam-4-5", source: "exam-4", sourceHandle: "bottom", target: "exam-5", targetHandle: "top" },
      { id: "e-exam-5-6", source: "exam-5", sourceHandle: "bottom_left", target: "exam-6", targetHandle: "top" },
    ],
  },
  {
    id: "attendance-monitor",
    name: "Attendance Threshold Alert",
    role: "Students",
    badge: "Threshold Guard",
    triggerSummary: "Daily 18:00",
    tags: ["Attendance", "75%", "VTOP", "Threshold"],
    description:
      "Read your attendance percentage every evening, persist the latest reading in storage, and alert you on Telegram if it drops below 75%.",
    stepsPreview: [
      "Daily (18:00)",
      "Target Tab",
      "Extract Text",
      "Save Value",
      "Condition (< 75)",
      "Telegram Alert",
    ],
    setupTip:
      "Use 'Pick from Tab' on Extract Data to select your attendance percentage number cleanly.",
    nodes: [
      {
        id: "att-1",
        type: "schedule",
        position: { x: 320, y: 40 },
        data: {
          icon: play,
          title: "Schedule",
          description: "Trigger at a specific time",
          config: {
            frequency: {
              label: "Frequency",
              type: "dropdown",
              options: ["Daily", "Weekly", "Monthly"],
              value: "Daily",
            },
            time: { label: "Time (e.g. 09:00)", type: "text", value: "18:00" },
          },
        },
      },
      {
        id: "att-2",
        type: "target_tab",
        position: { x: 320, y: 190 },
        data: {
          icon: play,
          title: "Target Tab",
          description: "Find and select existing browser tab",
          config: {
            match_type: {
              label: "Match By",
              type: "dropdown",
              options: ["URL contains", "Title contains", "Domain equals"],
              value: "URL contains",
            },
            match_value: { label: "Search Value", type: "text", value: "attendance" },
            strategy: {
              label: "Match Strategy",
              type: "dropdown",
              options: [
                "Most recently used",
                "First match",
                "Open fallback URL if missing",
              ],
              value: "Most recently used",
            },
            fallback_url: { label: "Fallback URL (if missing)", type: "text", value: "" },
            focus_tab: {
              label: "Bring Tab to Front",
              type: "checkbox",
              value: false,
              helpText: "Focus matched tab",
            },
          },
        },
      },
      {
        id: "att-3",
        type: "extract_data",
        position: { x: 320, y: 340 },
        data: {
          icon: play,
          title: "Extract Data",
          description: "Extract text, attributes, lists or tables",
          config: {
            selector: {
              label: "Element Selector",
              type: "text",
              value: "#attendance-percent",
            },
            mode: {
              label: "Extraction Mode",
              type: "dropdown",
              options: [
                "Single Text",
                "Attribute",
                "List (All Matches)",
                "Table (Structured Rows)",
              ],
              value: "Single Text",
            },
            attribute_name: {
              label: "Attribute Name (for Attribute mode)",
              type: "text",
              value: "",
            },
            variable_name: {
              label: "Save Result To Variable",
              type: "text",
              value: "attendance_pct",
            },
            first_row_header: {
              label: "First Row is Header (for Table)",
              type: "checkbox",
              value: true,
              helpText: "Treat 1st row as column headers",
            },
          },
        },
      },
      {
        id: "att-4",
        type: "save_value",
        position: { x: 320, y: 490 },
        data: {
          icon: play,
          title: "Save Value",
          description: "Persist value across runs",
          config: {
            key: { label: "Storage Key", type: "text", value: "last_attendance_pct" },
            value: {
              label: "Value / Variable",
              type: "text",
              value: "{{attendance_pct}}",
            },
          },
        },
      },
      {
        id: "att-5",
        type: "condition",
        position: { x: 320, y: 640 },
        data: {
          icon: play,
          title: "Condition",
          description: "Check for a condition",
          config: {
            first_value: { label: "First Value", type: "text", value: "{{attendance_pct}}" },
            operator: {
              label: "Operator",
              type: "dropdown",
              options: ["==", "!=", ">", "<", "contains"],
              value: "<",
            },
            second_value: { label: "Second Value", type: "text", value: "75" },
          },
        },
      },
      {
        id: "att-6",
        type: "send_notification",
        position: { x: 200, y: 800 },
        data: {
          icon: play,
          title: "Send Notification",
          description: "Send alert via Telegram or dry-run log",
          config: {
            channel: {
              label: "Channel",
              type: "dropdown",
              options: ["Telegram", "Console Log (Dry Run)"],
              value: "Telegram",
            },
            message: {
              label: "Message Template",
              type: "textarea",
              value:
                "Attendance Alert: Current reading is {{attendance_pct}} (below 75% threshold).",
            },
            chat_id: { label: "Chat ID Override (optional)", type: "text", value: "" },
            parse_mode: {
              label: "Formatting Mode",
              type: "dropdown",
              options: ["Plain Text", "Markdown", "HTML"],
              value: "Plain Text",
            },
            result_variable: {
              label: "Save Delivery Info As",
              type: "text",
              value: "notification_result",
            },
          },
        },
      },
    ],
    edges: [
      { id: "e-att-1-2", source: "att-1", sourceHandle: "bottom", target: "att-2", targetHandle: "top" },
      { id: "e-att-2-3", source: "att-2", sourceHandle: "bottom", target: "att-3", targetHandle: "top" },
      { id: "e-att-3-4", source: "att-3", sourceHandle: "bottom", target: "att-4", targetHandle: "top" },
      { id: "e-att-4-5", source: "att-4", sourceHandle: "bottom", target: "att-5", targetHandle: "top" },
      { id: "e-att-5-6", source: "att-5", sourceHandle: "bottom_left", target: "att-6", targetHandle: "top" },
    ],
  },
  {
    id: "faculty-submission-tracker",
    name: "Faculty Submission Tracker",
    role: "Faculty",
    badge: "Grading Queue",
    triggerSummary: "Every 15 min",
    tags: ["Faculty", "Grading", "Submissions", "Table"],
    description:
      "Track student submission tables in your grading portal every 15 minutes and receive a Telegram notice whenever new submissions arrive.",
    stepsPreview: [
      "Interval (15m)",
      "Target Tab",
      "Extract Table",
      "Compare / Diff",
      "Condition",
      "Telegram Alert",
    ],
    setupTip:
      "Point Target Tab at your LMS grading queue tab and set Row Key Column to 'student' or 'id'.",
    nodes: [
      {
        id: "fac-1",
        type: "interval",
        position: { x: 320, y: 40 },
        data: {
          icon: play,
          title: "Interval",
          description: "Trigger after every interval",
          config: {
            every: { label: "Repeat Every", type: "number", value: 15 },
            unit: {
              label: "Time Unit",
              type: "dropdown",
              options: ["Seconds", "Minutes", "Hours"],
              value: "Minutes",
            },
          },
        },
      },
      {
        id: "fac-2",
        type: "target_tab",
        position: { x: 320, y: 190 },
        data: {
          icon: play,
          title: "Target Tab",
          description: "Find and select existing browser tab",
          config: {
            match_type: {
              label: "Match By",
              type: "dropdown",
              options: ["URL contains", "Title contains", "Domain equals"],
              value: "URL contains",
            },
            match_value: { label: "Search Value", type: "text", value: "submissions" },
            strategy: {
              label: "Match Strategy",
              type: "dropdown",
              options: [
                "Most recently used",
                "First match",
                "Open fallback URL if missing",
              ],
              value: "Most recently used",
            },
            fallback_url: { label: "Fallback URL (if missing)", type: "text", value: "" },
            focus_tab: {
              label: "Bring Tab to Front",
              type: "checkbox",
              value: false,
              helpText: "Focus matched tab",
            },
          },
        },
      },
      {
        id: "fac-3",
        type: "extract_data",
        position: { x: 320, y: 340 },
        data: {
          icon: play,
          title: "Extract Data",
          description: "Extract text, attributes, lists or tables",
          config: {
            selector: { label: "Element Selector", type: "text", value: "table" },
            mode: {
              label: "Extraction Mode",
              type: "dropdown",
              options: [
                "Single Text",
                "Attribute",
                "List (All Matches)",
                "Table (Structured Rows)",
              ],
              value: "Table (Structured Rows)",
            },
            attribute_name: {
              label: "Attribute Name (for Attribute mode)",
              type: "text",
              value: "",
            },
            variable_name: {
              label: "Save Result To Variable",
              type: "text",
              value: "submissions",
            },
            first_row_header: {
              label: "First Row is Header (for Table)",
              type: "checkbox",
              value: true,
              helpText: "Treat 1st row as column headers",
            },
          },
        },
      },
      {
        id: "fac-4",
        type: "compare_diff",
        position: { x: 320, y: 490 },
        data: {
          icon: play,
          title: "Compare / Diff",
          description: "Detect changes vs saved baseline",
          config: {
            current_value: {
              label: "Current Value / Variable",
              type: "text",
              value: "{{submissions}}",
            },
            storage_key: {
              label: "Baseline Storage Key",
              type: "text",
              value: "faculty_submissions",
            },
            row_key_field: {
              label: "Row Key Column (optional)",
              type: "text",
              value: "student",
            },
            result_variable: { label: "Save Diff Result As", type: "text", value: "diff" },
            ignore_first_run: {
              label: "Suppress First Run Alert",
              type: "checkbox",
              value: true,
              helpText: "Save initial baseline without alerting",
            },
            auto_save: {
              label: "Auto-Update Baseline",
              type: "checkbox",
              value: true,
              helpText: "Update baseline when changes detected",
            },
          },
        },
      },
      {
        id: "fac-5",
        type: "condition",
        position: { x: 320, y: 640 },
        data: {
          icon: play,
          title: "Condition",
          description: "Check for a condition",
          config: {
            first_value: { label: "First Value", type: "text", value: "{{diff.hasChanged}}" },
            operator: {
              label: "Operator",
              type: "dropdown",
              options: ["==", "!=", ">", "<", "contains"],
              value: "==",
            },
            second_value: { label: "Second Value", type: "text", value: "true" },
          },
        },
      },
      {
        id: "fac-6",
        type: "send_notification",
        position: { x: 200, y: 800 },
        data: {
          icon: play,
          title: "Send Notification",
          description: "Send alert via Telegram or dry-run log",
          config: {
            channel: {
              label: "Channel",
              type: "dropdown",
              options: ["Telegram", "Console Log (Dry Run)"],
              value: "Telegram",
            },
            message: {
              label: "Message Template",
              type: "textarea",
              value: "Submission Queue Update:\n{{diff.summaryText}}",
            },
            chat_id: { label: "Chat ID Override (optional)", type: "text", value: "" },
            parse_mode: {
              label: "Formatting Mode",
              type: "dropdown",
              options: ["Plain Text", "Markdown", "HTML"],
              value: "Plain Text",
            },
            result_variable: {
              label: "Save Delivery Info As",
              type: "text",
              value: "notification_result",
            },
          },
        },
      },
    ],
    edges: [
      { id: "e-fac-1-2", source: "fac-1", sourceHandle: "bottom", target: "fac-2", targetHandle: "top" },
      { id: "e-fac-2-3", source: "fac-2", sourceHandle: "bottom", target: "fac-3", targetHandle: "top" },
      { id: "e-fac-3-4", source: "fac-3", sourceHandle: "bottom", target: "fac-4", targetHandle: "top" },
      { id: "e-fac-4-5", source: "fac-4", sourceHandle: "bottom", target: "fac-5", targetHandle: "top" },
      { id: "e-fac-5-6", source: "fac-5", sourceHandle: "bottom_left", target: "fac-6", targetHandle: "top" },
    ],
  },
  {
    id: "website-change-watcher",
    name: "Website Text Change Watcher",
    role: "General",
    badge: "Ready to Test",
    triggerSummary: "Every 5 min",
    tags: ["Web", "Price", "Notice", "Dry Run"],
    description:
      "Open any public webpage, read a heading or price element, compare against the saved baseline, and log or notify whenever it changes.",
    stepsPreview: [
      "Interval (5m)",
      "Open Website",
      "Read text",
      "Compare / Diff",
      "Condition",
      "Notify (Dry Run)",
    ],
    setupTip:
      "Ready to run immediately on example.com—replace the URL or switch Send Notification to Telegram when monitoring a real site.",
    nodes: [
      {
        id: "web-1",
        type: "interval",
        position: { x: 320, y: 40 },
        data: {
          icon: play,
          title: "Interval",
          description: "Trigger after every interval",
          config: {
            every: { label: "Repeat Every", type: "number", value: 5 },
            unit: {
              label: "Time Unit",
              type: "dropdown",
              options: ["Seconds", "Minutes", "Hours"],
              value: "Minutes",
            },
          },
        },
      },
      {
        id: "web-2",
        type: "openwebsite",
        position: { x: 320, y: 190 },
        data: {
          icon: play,
          title: "Open Website",
          description: "Open the website with url",
          config: {
            url: { label: "Website URL", type: "text", value: "https://example.com" },
          },
        },
      },
      {
        id: "web-3",
        type: "read_text",
        position: { x: 320, y: 340 },
        data: {
          icon: play,
          title: "Read text",
          description: "Read text on screen",
          config: {
            targetelement: { label: "Element Selector", type: "text", value: "h1" },
            variable_name: {
              label: "Save Result As Variable",
              type: "text",
              value: "page_heading",
            },
          },
        },
      },
      {
        id: "web-4",
        type: "compare_diff",
        position: { x: 320, y: 490 },
        data: {
          icon: play,
          title: "Compare / Diff",
          description: "Detect changes vs saved baseline",
          config: {
            current_value: {
              label: "Current Value / Variable",
              type: "text",
              value: "{{page_heading}}",
            },
            storage_key: {
              label: "Baseline Storage Key",
              type: "text",
              value: "example_heading_watch",
            },
            row_key_field: { label: "Row Key Column (optional)", type: "text", value: "" },
            result_variable: { label: "Save Diff Result As", type: "text", value: "diff" },
            ignore_first_run: {
              label: "Suppress First Run Alert",
              type: "checkbox",
              value: false,
              helpText: "Save initial baseline without alerting",
            },
            auto_save: {
              label: "Auto-Update Baseline",
              type: "checkbox",
              value: true,
              helpText: "Update baseline when changes detected",
            },
          },
        },
      },
      {
        id: "web-5",
        type: "condition",
        position: { x: 320, y: 640 },
        data: {
          icon: play,
          title: "Condition",
          description: "Check for a condition",
          config: {
            first_value: { label: "First Value", type: "text", value: "{{diff.hasChanged}}" },
            operator: {
              label: "Operator",
              type: "dropdown",
              options: ["==", "!=", ">", "<", "contains"],
              value: "==",
            },
            second_value: { label: "Second Value", type: "text", value: "true" },
          },
        },
      },
      {
        id: "web-6",
        type: "send_notification",
        position: { x: 200, y: 800 },
        data: {
          icon: play,
          title: "Send Notification",
          description: "Send alert via Telegram or dry-run log",
          config: {
            channel: {
              label: "Channel",
              type: "dropdown",
              options: ["Telegram", "Console Log (Dry Run)"],
              value: "Console Log (Dry Run)",
            },
            message: {
              label: "Message Template",
              type: "textarea",
              value: "Page Snapshot ({{page_heading}}): {{diff.summaryText}}",
            },
            chat_id: { label: "Chat ID Override (optional)", type: "text", value: "" },
            parse_mode: {
              label: "Formatting Mode",
              type: "dropdown",
              options: ["Plain Text", "Markdown", "HTML"],
              value: "Plain Text",
            },
            result_variable: {
              label: "Save Delivery Info As",
              type: "text",
              value: "notification_result",
            },
          },
        },
      },
    ],
    edges: [
      { id: "e-web-1-2", source: "web-1", sourceHandle: "bottom", target: "web-2", targetHandle: "top" },
      { id: "e-web-2-3", source: "web-2", sourceHandle: "bottom", target: "web-3", targetHandle: "top" },
      { id: "e-web-3-4", source: "web-3", sourceHandle: "bottom", target: "web-4", targetHandle: "top" },
      { id: "e-web-4-5", source: "web-4", sourceHandle: "bottom", target: "web-5", targetHandle: "top" },
      { id: "e-web-5-6", source: "web-5", sourceHandle: "bottom_left", target: "web-6", targetHandle: "top" },
    ],
  },
];

export function getTemplateById(id) {
  if (!id) return null;
  const target = String(id).trim();
  return WORKFLOW_TEMPLATES.find((tpl) => tpl.id === target) || null;
}
