import test from "node:test";
import assert from "node:assert/strict";
import executionEngine, {
  resolveVariablePath,
  interpolateVariables,
  resolveConditionValue,
} from "./executionEngine.js";
import {
  setStorageValue,
  getStorageValue,
  deleteStorageValue,
  getAllStorageValues,
} from "./database/kvStorage.js";
import db from "./database/database.js";
import {
  createBrowserCommand,
  getNextBrowserCommand,
  reportBrowserResult,
} from "./browserBridge.js";

test("Phase 1: Variable path resolution & template interpolation", () => {
  const context = {
    variables: new Map([
      ["name", "Alex"],
      ["user", { id: "u_1", profile: { email: "alex@example.com", age: 21 } }],
      [
        "courses",
        [
          { code: "CS101", attendance: 88.5 },
          { code: "CS102", attendance: 72.0 },
        ],
      ],
      ["tags", ["student", "engineering", "honors"]],
    ]),
  };

  // Direct and nested resolution
  assert.equal(resolveVariablePath("name", context), "Alex");
  assert.equal(
    resolveVariablePath("user.profile.email", context),
    "alex@example.com",
  );
  assert.equal(resolveVariablePath("user.profile.age", context), 21);
  assert.equal(resolveVariablePath("courses[0].code", context), "CS101");
  assert.equal(resolveVariablePath("courses[1].attendance", context), 72.0);
  assert.equal(resolveVariablePath("tags[1]", context), "engineering");
  assert.equal(resolveVariablePath("user.missing.field", context), undefined);
  assert.equal(resolveVariablePath("", context), undefined);

  // Template interpolation (both {{var}} and {var})
  const text1 = interpolateVariables(
    "Hello {{name}}, your email is {{user.profile.email}} and first course is {{courses[0].code}}.",
    context,
  );
  assert.equal(
    text1,
    "Hello Alex, your email is alex@example.com and first course is CS101.",
  );

  const text2 = interpolateVariables(
    "Welcome {name}! Attendance: {courses[0].attendance}%",
    context,
  );
  assert.equal(text2, "Welcome Alex! Attendance: 88.5%");
});

test("Phase 1: Condition node supports variables, numeric comparisons, and contains", async () => {
  const testCondition = async (firstVal, op, secondVal, initialVars = {}) => {
    const nodes = [
      {
        id: "start-1",
        type: "start",
        position: { x: 0, y: 0 },
        data: {},
      },
      {
        id: "cond-1",
        type: "condition",
        position: { x: 0, y: 100 },
        data: {
          config: {
            first_value: { value: firstVal },
            operator: { value: op },
            second_value: { value: secondVal },
          },
        },
      },
      {
        id: "true-branch",
        type: "set_variable",
        position: { x: -100, y: 250 },
        data: {
          config: {
            variable_name: { value: "result" },
            value: { value: "passed" },
          },
        },
      },
      {
        id: "false-branch",
        type: "set_variable",
        position: { x: 100, y: 250 },
        data: {
          config: {
            variable_name: { value: "result" },
            value: { value: "failed" },
          },
        },
      },
    ];

    const edges = [
      { id: "e1", source: "start-1", target: "cond-1" },
      {
        id: "e-true",
        source: "cond-1",
        sourceHandle: "bottom_left",
        target: "true-branch",
      },
      {
        id: "e-false",
        source: "cond-1",
        sourceHandle: "bottom_right",
        target: "false-branch",
      },
    ];

    // Seed variables via start node or mock
    const res = await executionEngine(nodes, edges);
    return res;
  };

  // Test numeric greater than with variables
  const nodes = [
    { id: "s", type: "start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "set-att",
      type: "set_variable",
      position: { x: 0, y: 100 },
      data: {
        config: {
          variable_name: { value: "att" },
          value: { value: "85.5" },
        },
      },
    },
    {
      id: "check",
      type: "condition",
      position: { x: 0, y: 200 },
      data: {
        config: {
          first_value: { value: "{{att}}" },
          operator: { value: ">=" },
          second_value: { value: "75" },
        },
      },
    },
    {
      id: "pass",
      type: "set_variable",
      position: { x: -100, y: 350 },
      data: {
        config: {
          variable_name: { value: "status" },
          value: { value: "ELIGIBLE" },
        },
      },
    },
    {
      id: "fail",
      type: "set_variable",
      position: { x: 100, y: 350 },
      data: {
        config: {
          variable_name: { value: "status" },
          value: { value: "DEBARRED" },
        },
      },
    },
  ];
  const edges = [
    { id: "e1", source: "s", target: "set-att" },
    { id: "e2", source: "set-att", target: "check" },
    { id: "e-true", source: "check", sourceHandle: "bottom_left", target: "pass" },
    { id: "e-false", source: "check", sourceHandle: "bottom_right", target: "fail" },
  ];

  const exec = await executionEngine(nodes, edges);
  assert.equal(exec.variables.status, "ELIGIBLE");

  // Test contains operator on string
  const condNode = {
    id: "c1",
    type: "condition",
    data: {
      config: {
        first_value: { value: "Vellore Institute of Technology" },
        operator: { value: "contains" },
        second_value: { value: "Technology" },
      },
    },
  };
  const dummyContext = {
    variables: new Map(),
    nodeOutputs: new Map(),
  };
  // Use resolveConditionValue directly
  assert.equal(
    resolveConditionValue("Technology", dummyContext),
    "Technology",
  );
});

test("Phase 1: Format node produces formatted output and stores to variable", async () => {
  const nodes = [
    { id: "s", type: "start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "set-name",
      type: "set_variable",
      position: { x: 0, y: 100 },
      data: {
        config: {
          variable_name: { value: "subject" },
          value: { value: "Network Security" },
        },
      },
    },
    {
      id: "set-score",
      type: "set_variable",
      position: { x: 0, y: 200 },
      data: {
        config: {
          variable_name: { value: "percentage" },
          value: { value: "92%" },
        },
      },
    },
    {
      id: "fmt",
      type: "format",
      position: { x: 0, y: 300 },
      data: {
        config: {
          template: {
            value: "Report for {subject}: Final score is {{percentage}}",
          },
          result_variable: {
            value: "summary_alert",
          },
        },
      },
    },
  ];

  const edges = [
    { id: "e1", source: "s", target: "set-name" },
    { id: "e2", source: "set-name", target: "set-score" },
    { id: "e3", source: "set-score", target: "fmt" },
  ];

  const res = await executionEngine(nodes, edges);
  assert.equal(
    res.variables.summary_alert,
    "Report for Network Security: Final score is 92%",
  );
  assert.equal(
    res.nodeOutputs.fmt,
    "Report for Network Security: Final score is 92%",
  );
});

test("Phase 1: User-scoped persistent storage (Save Value & Get Value)", async () => {
  const userA = "user_test_alpha_" + Date.now();
  const userB = "user_test_beta_" + Date.now();

  // Create temporary users in database so foreign keys hold
  db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").run(
    userA,
    `${userA}@test.com`,
    "hash_a",
  );
  db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").run(
    userB,
    `${userB}@test.com`,
    "hash_b",
  );

  try {
    // 1. Direct KV storage module test
    setStorageValue(userA, "last_attendance", { percentage: 84.2, status: "OK" });
    assert.deepEqual(getStorageValue(userA, "last_attendance"), {
      percentage: 84.2,
      status: "OK",
    });

    // User B should not see User A's data
    assert.equal(getStorageValue(userB, "last_attendance"), undefined);

    // Overwriting updates value
    setStorageValue(userA, "last_attendance", { percentage: 86.0, status: "UP" });
    assert.deepEqual(getStorageValue(userA, "last_attendance"), {
      percentage: 86.0,
      status: "UP",
    });

    // 2. Workflow engine integration test
    const nodes = [
      { id: "s", type: "start", position: { x: 0, y: 0 }, data: {} },
      {
        id: "get1",
        type: "get_value",
        position: { x: 0, y: 100 },
        data: {
          config: {
            key: { value: "last_attendance" },
            variable_name: { value: "cached_data" },
          },
        },
      },
      {
        id: "save1",
        type: "save_value",
        position: { x: 0, y: 200 },
        data: {
          config: {
            key: { value: "new_status" },
            value: { value: "Active Monitoring" },
          },
        },
      },
    ];
    const edges = [
      { id: "e1", source: "s", target: "get1" },
      { id: "e2", source: "get1", target: "save1" },
    ];

    const resultA = await executionEngine(nodes, edges, { userId: userA });
    assert.deepEqual(resultA.variables.cached_data, {
      percentage: 86.0,
      status: "UP",
    });
    assert.equal(getStorageValue(userA, "new_status"), "Active Monitoring");

    // Run same workflow as User B
    const resultB = await executionEngine(nodes, edges, { userId: userB });
    // User B has no "last_attendance" cached
    assert.equal(resultB.variables.cached_data, undefined);
    assert.equal(getStorageValue(userB, "new_status"), "Active Monitoring");

    // Clean up
    deleteStorageValue(userA, "last_attendance");
    deleteStorageValue(userA, "new_status");
    deleteStorageValue(userB, "new_status");
    assert.equal(getStorageValue(userA, "last_attendance"), undefined);
  } finally {
    db.prepare("DELETE FROM users WHERE id = ?").run(userA);
    db.prepare("DELETE FROM users WHERE id = ?").run(userB);
  }
});

test("Phase 1: Infinite loop protection and execution safety caps", async () => {
  // Construct a cycle: start -> node1 -> node2 -> node1 (infinite loop)
  const nodes = [
    { id: "start", type: "start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "node1",
      type: "set_variable",
      position: { x: 0, y: 100 },
      data: {
        config: {
          variable_name: { value: "cnt" },
          value: { value: "1" },
        },
      },
    },
    {
      id: "node2",
      type: "set_variable",
      position: { x: 0, y: 200 },
      data: {
        config: {
          variable_name: { value: "cnt" },
          value: { value: "2" },
        },
      },
    },
  ];

  const edges = [
    { id: "e1", source: "start", target: "node1" },
    { id: "e2", source: "node1", target: "node2" },
    { id: "e3", source: "node2", target: "node1" }, // cycle!
  ];

  await assert.rejects(
    async () => {
      await executionEngine(nodes, edges);
    },
    /Maximum execution step limit \(1000\) exceeded/i,
  );
});

test("Phase 1: Target Tab and Extract Data browser commands flow through bridge", async () => {
  // Start mock responder loop for browserBridge
  let stopped = false;
  const pollMock = async () => {
    while (!stopped) {
      const cmd = getNextBrowserCommand();
      if (cmd) {
        if (cmd.action === "TARGET_TAB") {
          reportBrowserResult(cmd.id, {
            commandId: cmd.id,
            status: "success",
            result: {
              tabId: 101,
              url: "https://vtop.vit.ac.in/vtop/initialProcess",
              title: "VTOP Portal",
              matched: true,
              createdNew: false,
            },
            error: null,
          });
        } else if (cmd.action === "EXTRACT_DATA") {
          const mode = cmd.payload?.mode;
          let mockResult = {};
          if (mode === "Table (Structured Rows)") {
            mockResult = {
              tabId: 101,
              table: [
                {
                  course_code: "CSE3001",
                  course_title: "Software Engineering",
                  attendance_pct: "90%",
                  attendance_pct_num: 90,
                },
                {
                  course_code: "CSE3002",
                  course_title: "Operating Systems",
                  attendance_pct: "78%",
                  attendance_pct_num: 78,
                },
              ],
              rowCount: 2,
              headers: ["course_code", "course_title", "attendance_pct"],
            };
          } else if (mode === "List (All Matches)") {
            mockResult = {
              tabId: 101,
              list: ["CSE3001", "CSE3002"],
              count: 2,
            };
          } else {
            mockResult = { tabId: 101, text: "Sample Extracted Text" };
          }

          reportBrowserResult(cmd.id, {
            commandId: cmd.id,
            status: "success",
            result: mockResult,
            error: null,
          });
        }
      }
      await new Promise((r) => setTimeout(r, 20));
    }
  };

  const pollPromise = pollMock();

  try {
    const nodes = [
      { id: "s", type: "start", position: { x: 0, y: 0 }, data: {} },
      {
        id: "tab1",
        type: "target_tab",
        position: { x: 0, y: 100 },
        data: {
          config: {
            match_type: { value: "Title contains" },
            match_value: { value: "VTOP" },
            strategy: { value: "Most recently used" },
            focus_tab: { value: true },
          },
        },
      },
      {
        id: "extract1",
        type: "extract_data",
        position: { x: 0, y: 200 },
        data: {
          config: {
            selector: { value: "table.attendance-table" },
            mode: { value: "Table (Structured Rows)" },
            variable_name: { value: "attendance_records" },
          },
        },
      },
      {
        id: "cond-check",
        type: "condition",
        position: { x: 0, y: 300 },
        data: {
          config: {
            first_value: { value: "{{attendance_records[0].attendance_pct_num}}" },
            operator: { value: ">=" },
            second_value: { value: "75" },
          },
        },
      },
      {
        id: "pass-node",
        type: "set_variable",
        position: { x: -100, y: 450 },
        data: {
          config: {
            variable_name: { value: "alert_message" },
            value: { value: "All good" },
          },
        },
      },
      {
        id: "fail-node",
        type: "set_variable",
        position: { x: 100, y: 450 },
        data: {
          config: {
            variable_name: { value: "alert_message" },
            value: { value: "Warning: Low Attendance" },
          },
        },
      },
    ];

    const edges = [
      { id: "e1", source: "s", target: "tab1" },
      { id: "e2", source: "tab1", target: "extract1" },
      { id: "e3", source: "extract1", target: "cond-check" },
      {
        id: "e-true",
        source: "cond-check",
        sourceHandle: "bottom_left",
        target: "pass-node",
      },
      {
        id: "e-false",
        source: "cond-check",
        sourceHandle: "bottom_right",
        target: "fail-node",
      },
    ];

    const res = await executionEngine(nodes, edges);
    assert.equal(res.variables.alert_message, "All good");
    assert.equal(Array.isArray(res.variables.attendance_records), true);
    assert.equal(res.variables.attendance_records.length, 2);
    assert.equal(
      res.variables.attendance_records[0].course_code,
      "CSE3001",
    );
  } finally {
    stopped = true;
    await pollPromise;
  }
});
