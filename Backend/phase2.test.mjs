import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "./index.js";
import executionEngine from "./executionEngine.js";
import db from "./database/database.js";
import { initSchema } from "./database/schema.js";
import { createUser } from "./database/users.js";
import { setStorageValue, getStorageValue } from "./database/kvStorage.js";
import { maskSecretToken } from "./database/userSettings.js";
import {
  isValidTelegramBotToken,
  sendTelegramMessage,
  detectTelegramChatId,
} from "./notifications/telegram.js";

const TEST_DOMAIN = "@phase2.example.test";
const SAMPLE_VALID_TOKEN = "123456789:ABCdefGHIjklMNOpqrsTUVwxyz123456789";

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader)
    ? setCookieHeader.find((c) => c.startsWith("ncap_session="))
    : setCookieHeader;
  if (!raw) return "";
  return raw.split(";")[0];
}

function cleanupPhase2TestData() {
  const users = db
    .prepare("SELECT id FROM users WHERE email LIKE ?")
    .all(`%${TEST_DOMAIN}`);
  for (const user of users) {
    db.prepare("DELETE FROM execution_runs WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM user_settings WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM kv_storage WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM workflows WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  }
  db.prepare("DELETE FROM kv_storage WHERE user_id LIKE 'phase2-unit-%'").run();
}

async function startServer(options = {}) {
  const app = createApp(options);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("Phase 2: Compare / Diff detects first-run baseline, unchanged runs, and row-by-row table updates with user isolation", async (t) => {
  initSchema(db);
  const stamp = Date.now();
  const userA = `phase2-unit-a-${stamp}`;
  const userB = `phase2-unit-b-${stamp}`;
  createUser(userA, `${userA}${TEST_DOMAIN}`, "hash");
  createUser(userB, `${userB}${TEST_DOMAIN}`, "hash");

  t.after(() => {
    cleanupPhase2TestData();
  });

  const buildDiffWorkflow = (rowsJson, options = {}) => {
    const nodes = [
      { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
      {
        id: "set-1",
        type: "set_variable",
        position: { x: 0, y: 100 },
        data: {
          config: {
            variable_name: { value: "extracted_data" },
            value: { value: rowsJson },
          },
        },
      },
      {
        id: "diff-1",
        type: "compare_diff",
        position: { x: 0, y: 200 },
        data: {
          config: {
            current_value: { value: "{{extracted_data}}" },
            storage_key: { value: options.storageKey || "attendance_snapshot" },
            row_key_field: { value: options.rowKeyField ?? "Course" },
            result_variable: { value: "diff" },
            ignore_first_run: { value: options.ignoreFirstRun !== false },
            auto_save: { value: options.autoSave !== false },
          },
        },
      },
    ];
    const edges = [
      { id: "e1", source: "start-1", target: "set-1" },
      { id: "e2", source: "set-1", target: "diff-1" },
    ];
    return { nodes, edges };
  };

  // Run 1 for User A: baseline initialized, ignoreFirstRun = true suppresses change alert
  const initialRows = [
    { Course: "CS101", Attendance: "85%" },
    { Course: "MATH201", Attendance: "90%" },
  ];
  const wf1 = buildDiffWorkflow(initialRows);
  const res1 = await executionEngine(wf1.nodes, wf1.edges, { userId: userA });
  assert.equal(res1.variables.diff.isFirstRun, true);
  assert.equal(res1.variables.diff.hasChanged, false);
  assert.deepEqual(
    getStorageValue(userA, "attendance_snapshot"),
    initialRows,
  );
  // User B should NOT see User A's baseline
  assert.equal(getStorageValue(userB, "attendance_snapshot"), undefined);

  // Run 2 for User A with identical data -> no change
  const res2 = await executionEngine(wf1.nodes, wf1.edges, { userId: userA });
  assert.equal(res2.variables.diff.isFirstRun, false);
  assert.equal(res2.variables.diff.hasChanged, false);
  assert.equal(res2.variables.diff.summaryText, "No changes detected.");

  // Run 3 for User A with updated row & added row -> detects row diff by Course key
  const updatedRows = [
    { Course: "CS101", Attendance: "88%" },
    { Course: "MATH201", Attendance: "90%" },
    { Course: "PHY105", Attendance: "95%" },
  ];
  const wf3 = buildDiffWorkflow(updatedRows);
  const res3 = await executionEngine(wf3.nodes, wf3.edges, { userId: userA });
  assert.equal(res3.variables.diff.hasChanged, true);
  assert.equal(res3.variables.diff.changed.length, 1);
  assert.equal(res3.variables.diff.changed[0].key, "CS101");
  assert.deepEqual(res3.variables.diff.changed[0].changes.Attendance, {
    from: "85%",
    to: "88%",
  });
  assert.equal(res3.variables.diff.added.length, 1);
  assert.equal(res3.variables.diff.added[0].Course, "PHY105");
  assert.match(res3.variables.diff.summaryText, /CS101/);
  assert.match(res3.variables.diff.summaryText, /1 added/);
  assert.deepEqual(
    getStorageValue(userA, "attendance_snapshot"),
    updatedRows,
  );

  // Run for User B with ignoreFirstRun = false -> first run reports hasChanged = true
  const wfB = buildDiffWorkflow([{ Course: "BIO101", Attendance: "100%" }], {
    ignoreFirstRun: false,
    storageKey: "attendance_snapshot",
  });
  const resB = await executionEngine(wfB.nodes, wfB.edges, { userId: userB });
  assert.equal(resB.variables.diff.isFirstRun, true);
  assert.equal(resB.variables.diff.hasChanged, true);
});

test("Phase 2: Full monitoring pipeline Compare / Diff -> Condition -> Send Notification (Telegram + Dry Run)", async (t) => {
  initSchema(db);
  const userId = `phase2-unit-pipeline-${Date.now()}`;
  createUser(userId, `${userId}${TEST_DOMAIN}`, "hash");
  t.after(() => {
    cleanupPhase2TestData();
  });

  // Pre-seed baseline so next run triggers a change
  setStorageValue(userId, "portal_price", "100");

  const deliveredMessages = [];
  const mockSendTelegram = async ({ botToken, chatId, text, parseMode }) => {
    deliveredMessages.push({ botToken, chatId, text, parseMode });
    return {
      sent: true,
      channel: "Telegram",
      messageId: 777,
      chatId,
    };
  };

  const nodes = [
    { id: "start-1", type: "start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "set-1",
      type: "set_variable",
      position: { x: 0, y: 100 },
      data: {
        config: {
          variable_name: { value: "current_price" },
          value: { value: "85" },
        },
      },
    },
    {
      id: "diff-1",
      type: "compare_diff",
      position: { x: 0, y: 200 },
      data: {
        config: {
          current_value: { value: "{{current_price}}" },
          storage_key: { value: "portal_price" },
          result_variable: { value: "diff" },
          ignore_first_run: { value: true },
          auto_save: { value: true },
        },
      },
    },
    {
      id: "cond-1",
      type: "condition",
      position: { x: 0, y: 300 },
      data: {
        config: {
          first_value: { value: "{{diff.hasChanged}}" },
          operator: { value: "==" },
          second_value: { value: "true" },
        },
      },
    },
    {
      id: "notify-1",
      type: "send_notification",
      position: { x: -120, y: 420 },
      data: {
        config: {
          channel: { value: "Telegram" },
          message: { value: "Price Alert: {{diff.summaryText}}" },
          chat_id: { value: "999888777" },
          parse_mode: { value: "Plain Text" },
          result_variable: { value: "alert_status" },
        },
      },
    },
    {
      id: "dry-skip",
      type: "send_notification",
      position: { x: 120, y: 420 },
      data: {
        config: {
          channel: { value: "Console Log (Dry Run)" },
          message: { value: "No alert needed" },
          result_variable: { value: "alert_status" },
        },
      },
    },
  ];

  const edges = [
    { id: "e1", source: "start-1", target: "set-1" },
    { id: "e2", source: "set-1", target: "diff-1" },
    { id: "e3", source: "diff-1", target: "cond-1" },
    {
      id: "e-true",
      source: "cond-1",
      sourceHandle: "bottom_left",
      target: "notify-1",
    },
    {
      id: "e-false",
      source: "cond-1",
      sourceHandle: "bottom_right",
      target: "dry-skip",
    },
  ];

  // Provide env token temporarily to verify it never leaks into outputs
  const prevEnvToken = process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN = SAMPLE_VALID_TOKEN;
  try {
    const runChanged = await executionEngine(nodes, edges, {
      userId,
      sendTelegram: mockSendTelegram,
    });
    assert.ok(runChanged.executionOrder.includes("notify-1"));
    assert.ok(!runChanged.executionOrder.includes("dry-skip"));
    assert.equal(deliveredMessages.length, 1);
    assert.equal(deliveredMessages[0].chatId, "999888777");
    assert.match(deliveredMessages[0].text, /Price Alert:.*100 -> 85/);

    // Ensure secret bot token never appears in variables or nodeOutputs
    const serialized = JSON.stringify({
      variables: runChanged.variables,
      nodeOutputs: runChanged.nodeOutputs,
    });
    assert.ok(!serialized.includes(SAMPLE_VALID_TOKEN));

    // Re-run with unchanged value ("85") -> follows false branch (dry-skip)
    const runUnchanged = await executionEngine(nodes, edges, {
      userId,
      sendTelegram: mockSendTelegram,
    });
    assert.ok(!runUnchanged.executionOrder.includes("notify-1"));
    assert.ok(runUnchanged.executionOrder.includes("dry-skip"));
    assert.equal(deliveredMessages.length, 1);
    assert.equal(runUnchanged.variables.alert_status.dryRun, true);
  } finally {
    if (prevEnvToken === undefined) {
      delete process.env.TELEGRAM_BOT_TOKEN;
    } else {
      process.env.TELEGRAM_BOT_TOKEN = prevEnvToken;
    }
  }
});

test("Phase 2: Telegram sender validates tokens, redacts secrets on error, and masks tokens safely", async () => {
  assert.equal(isValidTelegramBotToken(SAMPLE_VALID_TOKEN), true);
  assert.equal(isValidTelegramBotToken("not-a-token"), false);
  assert.match(maskSecretToken(SAMPLE_VALID_TOKEN), /^123456••••6789$/);

  await assert.rejects(
    () =>
      sendTelegramMessage({
        botToken: "",
        chatId: "12345",
        text: "Hello",
      }),
    /Bot Token is not configured/,
  );

  // Reject bot's own ID as Chat ID
  await assert.rejects(
    () =>
      sendTelegramMessage({
        botToken: SAMPLE_VALID_TOKEN,
        chatId: "123456789",
        text: "Hello",
      }),
    /cannot message themselves/,
  );

  // Detect private user Chat ID cleanly from getUpdates
  const detected = await detectTelegramChatId({
    botToken: SAMPLE_VALID_TOKEN,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        result: [
          {
            update_id: 1,
            message: {
              from: { id: 123456789, is_bot: true },
              chat: { id: 123456789, type: "private" },
            },
          },
          {
            update_id: 2,
            message: {
              from: { id: 987654321, is_bot: false },
              chat: {
                id: 987654321,
                type: "private",
                first_name: "Alex",
                username: "alex_dev",
              },
            },
          },
        ],
      }),
    }),
  });
  assert.equal(detected.chatId, "987654321");
  assert.match(detected.label, /Alex/);

  // Verify token is redacted even if upstream URL/error text included it
  const failingFetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({
      ok: false,
      description: `Unauthorized for token ${SAMPLE_VALID_TOKEN}`,
    }),
  });

  await assert.rejects(
    () =>
      sendTelegramMessage({
        botToken: SAMPLE_VALID_TOKEN,
        chatId: "12345",
        text: "Hello",
        fetchImpl: failingFetch,
      }),
    (err) => {
      assert.ok(!err.message.includes(SAMPLE_VALID_TOKEN));
      assert.match(err.message, /\[REDACTED_TOKEN\]/);
      return true;
    },
  );
});

test("Phase 2 HTTP API: Execution History recording, Settings secret masking, and Cross-User Isolation", async (t) => {
  cleanupPhase2TestData();
  const sentTelegramCalls = [];
  const srv = await startServer({
    sendTelegram: async ({ botToken, chatId, text, parseMode }) => {
      sentTelegramCalls.push({ botToken, chatId, text, parseMode });
      return {
        sent: true,
        channel: "Telegram",
        messageId: 4042,
        chatId,
      };
    },
    detectTelegramChat: async ({ botToken }) => {
      assert.equal(botToken, SAMPLE_VALID_TOKEN);
      return {
        chatId: "555666777",
        chatType: "private",
        label: "Alice",
      };
    },
  });

  t.after(async () => {
    await srv.close();
    cleanupPhase2TestData();
  });

  const suffix = Date.now();
  const registerAndGetCookie = async (email) => {
    const res = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
      },
      body: JSON.stringify({ email, password: "Password123!" }),
    });
    assert.equal(res.status, 201);
    return extractSessionCookie(res.headers.getSetCookie?.() || res.headers.get("set-cookie"));
  };

  const cookieA = await registerAndGetCookie(`alice.${suffix}${TEST_DOMAIN}`);
  const cookieB = await registerAndGetCookie(`bob.${suffix}${TEST_DOMAIN}`);

  // 1. User A configures Telegram Notification Settings
  const badTokenRes = await fetch(`${srv.baseUrl}/api/settings/notifications`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: cookieA,
    },
    body: JSON.stringify({
      telegramBotToken: "bad_format",
      telegramChatId: "111222333",
    }),
  });
  assert.equal(badTokenRes.status, 400);

  const saveSettingsRes = await fetch(
    `${srv.baseUrl}/api/settings/notifications`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({
        telegramBotToken: SAMPLE_VALID_TOKEN,
        telegramChatId: "555666777",
      }),
    },
  );
  assert.equal(saveSettingsRes.status, 200);
  const saveSettingsBody = await saveSettingsRes.json();
  assert.equal(saveSettingsBody.settings.configured, true);
  assert.equal(saveSettingsBody.settings.hasSavedToken, true);
  assert.equal(saveSettingsBody.settings.telegramChatId, "555666777");
  assert.ok(!JSON.stringify(saveSettingsBody).includes(SAMPLE_VALID_TOKEN));

  // GET /api/settings/notifications never exposes raw token
  const getSettingsRes = await fetch(
    `${srv.baseUrl}/api/settings/notifications`,
    {
      headers: { Cookie: cookieA },
    },
  );
  assert.equal(getSettingsRes.status, 200);
  const getSettingsBody = await getSettingsRes.json();
  assert.equal(getSettingsBody.settings.maskedToken, maskSecretToken(SAMPLE_VALID_TOKEN));
  assert.ok(!JSON.stringify(getSettingsBody).includes(SAMPLE_VALID_TOKEN));

  // User B should see unconfigured settings
  const bobSettingsRes = await fetch(
    `${srv.baseUrl}/api/settings/notifications`,
    {
      headers: { Cookie: cookieB },
    },
  );
  assert.equal(bobSettingsRes.status, 200);
  const bobSettingsBody = await bobSettingsRes.json();
  assert.equal(bobSettingsBody.settings.hasSavedToken, false);
  assert.equal(bobSettingsBody.settings.telegramChatId, "");

  // 2. User A auto-detects Chat ID and sends test notification using saved server-side credentials
  const detectRes = await fetch(
    `${srv.baseUrl}/api/settings/notifications/detect-chat`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({}),
    },
  );
  assert.equal(detectRes.status, 200);
  const detectBody = await detectRes.json();
  assert.equal(detectBody.chatId, "555666777");
  assert.ok(!JSON.stringify(detectBody).includes(SAMPLE_VALID_TOKEN));

  const testNotifyRes = await fetch(
    `${srv.baseUrl}/api/settings/notifications/test`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({}),
    },
  );
  assert.equal(testNotifyRes.status, 200);
  assert.equal(sentTelegramCalls.length, 1);
  assert.equal(sentTelegramCalls[0].botToken, SAMPLE_VALID_TOKEN);
  assert.equal(sentTelegramCalls[0].chatId, "555666777");

  // 3. User A runs a valid workflow -> records success execution run
  const runSuccessRes = await fetch(`${srv.baseUrl}/run-automation`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: cookieA,
    },
    body: JSON.stringify({
      workflowName: "Alice Telegram Check",
      nodes: [
        { id: "s1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "n1",
          type: "send_notification",
          position: { x: 0, y: 120 },
          data: {
            config: {
              channel: { value: "Telegram" },
              message: { value: "Hello from User A workflow!" },
              result_variable: { value: "notify_res" },
            },
          },
        },
      ],
      edges: [{ id: "e1", source: "s1", target: "n1" }],
    }),
  });
  assert.equal(runSuccessRes.status, 200);
  const runSuccessBody = await runSuccessRes.json();
  assert.ok(runSuccessBody.runId);
  assert.equal(sentTelegramCalls.length, 2);

  // 4. User A runs a failing workflow -> records error execution run
  const runFailRes = await fetch(`${srv.baseUrl}/run-automation`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: cookieA,
    },
    body: JSON.stringify({
      workflowName: "Alice Broken Run",
      nodes: [
        { id: "s1", type: "start", position: { x: 0, y: 0 }, data: {} },
        {
          id: "calc-bad",
          type: "calculate",
          position: { x: 0, y: 120 },
          data: {
            config: {
              first_value: { value: "10" },
              operator: { value: "/" },
              second_value: { value: "0" },
              result_variable: { value: "res" },
            },
          },
        },
      ],
      edges: [{ id: "e1", source: "s1", target: "calc-bad" }],
    }),
  });
  assert.equal(runFailRes.status, 400);
  const runFailBody = await runFailRes.json();
  assert.ok(runFailBody.runId);

  // User A sees both runs in GET /api/runs
  const aliceRunsRes = await fetch(`${srv.baseUrl}/api/runs`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(aliceRunsRes.status, 200);
  const aliceRunsBody = await aliceRunsRes.json();
  assert.equal(aliceRunsBody.runs.length, 2);
  const statuses = aliceRunsBody.runs.map((r) => r.status).sort();
  assert.deepEqual(statuses, ["error", "success"]);

  // User A can inspect full run detail
  const runDetailRes = await fetch(
    `${srv.baseUrl}/api/runs/${runSuccessBody.runId}`,
    {
      headers: { Cookie: cookieA },
    },
  );
  assert.equal(runDetailRes.status, 200);
  const runDetailBody = await runDetailRes.json();
  assert.equal(runDetailBody.run.workflow_name, "Alice Telegram Check");
  assert.equal(runDetailBody.run.variables.notify_res.sent, true);

  // User B CANNOT see, inspect, or delete User A's runs
  const bobRunsRes = await fetch(`${srv.baseUrl}/api/runs`, {
    headers: { Cookie: cookieB },
  });
  assert.equal(bobRunsRes.status, 200);
  const bobRunsBody = await bobRunsRes.json();
  assert.equal(bobRunsBody.runs.length, 0);

  const bobInspectAliceRes = await fetch(
    `${srv.baseUrl}/api/runs/${runSuccessBody.runId}`,
    {
      headers: { Cookie: cookieB },
    },
  );
  assert.equal(bobInspectAliceRes.status, 404);

  const bobDeleteAliceRes = await fetch(
    `${srv.baseUrl}/api/runs/${runSuccessBody.runId}`,
    {
      method: "DELETE",
      headers: {
        Origin: srv.baseUrl,
        Cookie: cookieB,
      },
    },
  );
  assert.equal(bobDeleteAliceRes.status, 404);

  // User A deletes their failed run
  const aliceDeleteRes = await fetch(
    `${srv.baseUrl}/api/runs/${runFailBody.runId}`,
    {
      method: "DELETE",
      headers: {
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
    },
  );
  assert.equal(aliceDeleteRes.status, 200);

  // User A clears saved token
  const clearTokenRes = await fetch(
    `${srv.baseUrl}/api/settings/notifications`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
        Cookie: cookieA,
      },
      body: JSON.stringify({
        clearToken: true,
        telegramChatId: "555666777",
      }),
    },
  );
  assert.equal(clearTokenRes.status, 200);
  const clearTokenBody = await clearTokenRes.json();
  assert.equal(clearTokenBody.settings.hasSavedToken, false);
  assert.equal(clearTokenBody.settings.maskedToken, "");
});
