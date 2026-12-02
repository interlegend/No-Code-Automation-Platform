import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "./index.js";
import executionEngine from "./executionEngine.js";
import validateGraph from "./workflowValidator.js";
import db from "./database/database.js";
import { initSchema } from "./database/schema.js";
import { setStorageValue, getStorageValue } from "./database/kvStorage.js";

const TEST_DOMAIN = "@phase3.example.test";
const SAMPLE_BOT_TOKEN = "123456789:ABCdefGHIjklMNOpqrsTUVwxyz123456789";

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader)
    ? setCookieHeader.find((c) => c.startsWith("ncap_session="))
    : setCookieHeader;
  if (!raw) return "";
  return raw.split(";")[0];
}

function cleanupPhase3TestData() {
  const users = db
    .prepare("SELECT id FROM users WHERE email LIKE ?")
    .all(`%${TEST_DOMAIN}`);
  for (const user of users) {
    db.prepare("DELETE FROM schedules WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM execution_runs WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM user_settings WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM kv_storage WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM workflows WHERE user_id = ?").run(user.id);
    db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  }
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

test("Phase 3: workflowValidator and executionEngine support schedule, interval, and webhook trigger entries", async () => {
  for (const triggerType of ["schedule", "interval", "webhook"]) {
    const nodes = [
      { id: "trig-1", type: triggerType, position: { x: 0, y: 0 }, data: {} },
      {
        id: "set-1",
        type: "set_variable",
        position: { x: 0, y: 120 },
        data: {
          config: {
            variable_name: { value: "mode" },
            value: { value: `triggered_by_${triggerType}` },
          },
        },
      },
    ];
    const edges = [{ id: "e1", source: "trig-1", target: "set-1" }];
    assert.equal(validateGraph(nodes, edges), true);

    const result = await executionEngine(nodes, edges, { userId: "phase3-trig-test" });
    assert.deepEqual(result.executionOrder, ["trig-1", "set-1"]);
    assert.equal(result.variables.mode, `triggered_by_${triggerType}`);
  }
});

test("Phase 3: Schedule CRUD, extension Bearer auth, overlap lock, and cross-user isolation", async (t) => {
  initSchema(db);
  cleanupPhase3TestData();
  const srv = await startServer();

  t.after(async () => {
    await srv.close();
    cleanupPhase3TestData();
  });

  const suffix = Date.now();
  const registerUser = async (email) => {
    const res = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
      },
      body: JSON.stringify({ email, password: "Password123!" }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    const cookie = extractSessionCookie(
      res.headers.getSetCookie?.() || res.headers.get("set-cookie"),
    );
    return { user: body.user, cookie };
  };

  const alice = await registerUser(`alice.${suffix}${TEST_DOMAIN}`);
  const bob = await registerUser(`bob.${suffix}${TEST_DOMAIN}`);

  // Create workflow for Alice with an Interval trigger -> 350ms wait -> set_variable
  const wfNodes = [
    { id: "int-1", type: "interval", position: { x: 0, y: 0 }, data: {} },
    {
      id: "wait-1",
      type: "wait",
      position: { x: 0, y: 100 },
      data: {
        config: {
          duration: { value: 350 },
          unit: { value: "Milliseconds" },
        },
      },
    },
    {
      id: "set-1",
      type: "set_variable",
      position: { x: 0, y: 200 },
      data: {
        config: {
          variable_name: { value: "bg_status" },
          value: { value: "completed" },
        },
      },
    },
  ];
  const wfEdges = [
    { id: "e1", source: "int-1", target: "wait-1" },
    { id: "e2", source: "wait-1", target: "set-1" },
  ];

  const wfRes = await fetch(`${srv.baseUrl}/api/workflows`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: alice.cookie,
    },
    body: JSON.stringify({
      name: "Alice Slow Background Job",
      nodes: wfNodes,
      edges: wfEdges,
    }),
  });
  assert.equal(wfRes.status, 201);
  const { workflowId } = await wfRes.json();

  // Mint revocable extension Bearer token for Alice
  const extTokenRes = await fetch(`${srv.baseUrl}/api/auth/extension-token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: alice.cookie,
    },
  });
  assert.equal(extTokenRes.status, 200);
  const { token: extToken } = await extTokenRes.json();
  assert.ok(extToken && extToken.length > 20);

  // Invalid Bearer token rejected with 401
  const badBearerRes = await fetch(`${srv.baseUrl}/api/schedules`, {
    headers: { Authorization: "Bearer invalid_token_123" },
  });
  assert.equal(badBearerRes.status, 401);

  // Alice saves a 1-minute background schedule
  const putSchedRes = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: alice.cookie,
    },
    body: JSON.stringify({
      enabled: true,
      scheduleType: "interval",
      intervalMinutes: 1,
    }),
  });
  assert.equal(putSchedRes.status, 200);
  const putSchedBody = await putSchedRes.json();
  assert.equal(putSchedBody.schedule.enabled, true);
  assert.equal(putSchedBody.schedule.interval_minutes, 1);

  // Extension service worker (chrome-extension:// origin + Bearer token) can list Alice's schedules
  const extOrigin = "chrome-extension://abcdefghijklmnop";
  const extListRes = await fetch(`${srv.baseUrl}/api/schedules`, {
    headers: {
      Origin: extOrigin,
      Authorization: `Bearer ${extToken}`,
    },
  });
  assert.equal(extListRes.status, 200);
  const extListBody = await extListRes.json();
  assert.equal(extListBody.schedules.length, 1);
  assert.equal(extListBody.schedules[0].workflow_id, workflowId);

  // Cross-user isolation: Bob gets 404 on Alice's schedule read/update/run/resume/delete
  const bobGet = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}`, {
    headers: { Cookie: bob.cookie },
  });
  assert.equal(bobGet.status, 404);

  const bobRun = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: bob.cookie,
    },
    body: JSON.stringify({}),
  });
  assert.equal(bobRun.status, 404);

  // Overlap lock test: start run 1 via extension Bearer token, then immediately fire run 2
  const run1Promise = fetch(`${srv.baseUrl}/api/schedules/${workflowId}/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: extOrigin,
      Authorization: `Bearer ${extToken}`,
    },
    body: JSON.stringify({}),
  });

  await new Promise((r) => setTimeout(r, 60));

  const run2Res = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: extOrigin,
      Authorization: `Bearer ${extToken}`,
    },
    body: JSON.stringify({}),
  });
  assert.equal(run2Res.status, 200);
  const run2Body = await run2Res.json();
  assert.equal(run2Body.status, "skipped_overlap");

  const run1Res = await run1Promise;
  assert.equal(run1Res.status, 200);
  const run1Body = await run1Res.json();
  assert.equal(run1Body.status, "ok");
  assert.equal(run1Body.result.variables.bg_status, "completed");

  // Verify execution history logged it as trigger_type = "schedule" (only 1 completed run, not 2)
  const runsRes = await fetch(`${srv.baseUrl}/api/runs?workflowId=${workflowId}`, {
    headers: { Cookie: alice.cookie },
  });
  const runsBody = await runsRes.json();
  assert.equal(runsBody.runs.length, 1);
  assert.equal(runsBody.runs[0].trigger_type, "schedule");
  assert.equal(runsBody.runs[0].status, "success");

  // Delete schedule works cleanly
  const delRes = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}`, {
    method: "DELETE",
    headers: { Origin: srv.baseUrl, Cookie: alice.cookie },
  });
  assert.equal(delRes.status, 200);
});

test("Phase 3: SESSION_EXPIRED auto-pauses schedule, preserves Diff baseline, notifies once, and allows manual Resume", async (t) => {
  initSchema(db);
  cleanupPhase3TestData();

  const telegramAlerts = [];
  const srv = await startServer({
    sendTelegram: async ({ botToken, chatId, text }) => {
      telegramAlerts.push({ botToken, chatId, text });
      return { sent: true, channel: "Telegram", messageId: 909, chatId };
    },
  });

  t.after(async () => {
    await srv.close();
    cleanupPhase3TestData();
  });

  const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: srv.baseUrl },
    body: JSON.stringify({
      email: `session-guard.${Date.now()}${TEST_DOMAIN}`,
      password: "Password123!",
    }),
  });
  assert.equal(regRes.status, 201);
  const { user } = await regRes.json();
  const cookie = extractSessionCookie(
    regRes.headers.getSetCookie?.() || regRes.headers.get("set-cookie"),
  );

  // Save Telegram settings for alert verification
  await fetch(`${srv.baseUrl}/api/settings/notifications`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: cookie,
    },
    body: JSON.stringify({
      telegramBotToken: SAMPLE_BOT_TOKEN,
      telegramChatId: "777888999",
    }),
  });

  // Pre-seed baseline snapshot that MUST NOT be overwritten if portal redirects to login
  const initialSnapshot = "Attendance: 89%";
  setStorageValue(user.id, "portal_attendance", initialSnapshot);

  // Create workflow: Schedule -> Read Text -> Compare / Diff
  const wfRes = await fetch(`${srv.baseUrl}/api/workflows`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: "Portal Attendance Watcher",
      nodes: [
        { id: "sched-1", type: "schedule", position: { x: 0, y: 0 }, data: {} },
        {
          id: "read-1",
          type: "read_text",
          position: { x: 0, y: 120 },
          data: {
            config: {
              targetelement: { value: "#attendance-value" },
              variable_name: { value: "latest_text" },
            },
          },
        },
        {
          id: "diff-1",
          type: "compare_diff",
          position: { x: 0, y: 240 },
          data: {
            config: {
              current_value: { value: "{{latest_text}}" },
              storage_key: { value: "portal_attendance" },
              auto_save: { value: true },
            },
          },
        },
      ],
      edges: [
        { id: "e1", source: "sched-1", target: "read-1" },
        { id: "e2", source: "read-1", target: "diff-1" },
      ],
    }),
  });
  assert.equal(wfRes.status, 201);
  const { workflowId } = await wfRes.json();

  await fetch(`${srv.baseUrl}/api/schedules/${workflowId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Origin: srv.baseUrl,
      Cookie: cookie,
    },
    body: JSON.stringify({
      enabled: true,
      scheduleType: "daily",
      timeOfDay: "09:00",
    }),
  });

  const extTokenRes = await fetch(`${srv.baseUrl}/api/auth/extension-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: srv.baseUrl, Cookie: cookie },
  });
  const { token: extToken } = await extTokenRes.json();

  // Simulated background worker returning a redirected login screen with password field
  let simulateLoggedInPortal = false;
  let stopWorker = false;
  const workerPromise = (async () => {
    while (!stopWorker) {
      const nextRes = await fetch(`${srv.baseUrl}/browser/commands/next`, {
        headers: { Authorization: `Bearer ${extToken}` },
      });
      const nextBody = await nextRes.json();
      if (nextBody.command) {
        const cmd = nextBody.command;
        const report = simulateLoggedInPortal
          ? {
              commandId: cmd.id,
              status: "success",
              result: {
                tabId: 55,
                url: "https://portal.example/dashboard",
                pageTitle: "Student Dashboard",
                hasPasswordInput: false,
                text: "Attendance: 92%",
              },
              error: null,
            }
          : {
              commandId: cmd.id,
              status: "error",
              result: null,
              error:
                "SESSION_EXPIRED: Portal redirected to a login page (https://portal.example/login).",
            };
        await fetch(`${srv.baseUrl}/browser/commands/${cmd.id}/result`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "chrome-extension://testworkerid",
            Authorization: `Bearer ${extToken}`,
          },
          body: JSON.stringify(report),
        });
      } else {
        await new Promise((r) => setTimeout(r, 30));
      }
    }
  })();

  try {
    // 1. Trigger run while portal session is expired -> 409 paused + 1 Telegram alert + baseline untouched
    const pausedRes = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}/run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "chrome-extension://testworkerid",
        Authorization: `Bearer ${extToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(pausedRes.status, 409);
    const pausedBody = await pausedRes.json();
    assert.equal(pausedBody.status, "paused");
    assert.equal(pausedBody.pausedReason, "SESSION_EXPIRED");
    assert.equal(pausedBody.schedule.enabled, false);
    assert.equal(getStorageValue(user.id, "portal_attendance"), initialSnapshot);
    assert.equal(telegramAlerts.length, 1);
    assert.match(telegramAlerts[0].text, /Schedule Paused/i);

    // 2. Subsequent background trigger while paused is skipped cleanly without spamming Telegram
    const skippedRes = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}/run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "chrome-extension://testworkerid",
        Authorization: `Bearer ${extToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(skippedRes.status, 200);
    const skippedBody = await skippedRes.json();
    assert.equal(skippedBody.status, "paused");
    assert.equal(telegramAlerts.length, 1);

    // 3. User signs back into portal and clicks Resume in NCAP
    simulateLoggedInPortal = true;
    const resumeRes = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}/resume`, {
      method: "POST",
      headers: { Origin: srv.baseUrl, Cookie: cookie },
    });
    assert.equal(resumeRes.status, 200);
    const resumeBody = await resumeRes.json();
    assert.equal(resumeBody.schedule.enabled, true);
    assert.equal(resumeBody.schedule.paused_reason, null);

    // 4. Scheduled run now succeeds and updates Diff snapshot cleanly
    const okRes = await fetch(`${srv.baseUrl}/api/schedules/${workflowId}/run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "chrome-extension://testworkerid",
        Authorization: `Bearer ${extToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.status, "ok");
    assert.equal(okBody.result.variables.diff.hasChanged, true);
    assert.equal(getStorageValue(user.id, "portal_attendance"), "Attendance: 92%");
  } finally {
    stopWorker = true;
    await workerPromise;
  }
});
