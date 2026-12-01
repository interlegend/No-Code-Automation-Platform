import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "./index.js";
import db from "./database/database.js";
import { verifyPassword } from "./auth/password.js";

const TEST_DOMAIN = "@phase0-auth.example.test";

const SAMPLE_NODES = [
  {
    id: "trigger-1",
    type: "start",
    position: { x: 0, y: 0 },
    data: { title: "Manual Start", config: {} },
  },
  {
    id: "action-1",
    type: "set_variable",
    position: { x: 0, y: 120 },
    data: {
      title: "Set Variable",
      config: {
        variable_name: { value: "greeting" },
        value: { value: "Phase 0 isolation test" },
      },
    },
  },
];

const SAMPLE_EDGES = [
  {
    id: "e-trigger-action",
    source: "trigger-1",
    target: "action-1",
  },
];

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader)
    ? setCookieHeader.find((c) => c.startsWith("ncap_session="))
    : setCookieHeader;
  if (!raw) return "";
  return raw.split(";")[0];
}

function cleanupTestUsers() {
  const users = db
    .prepare("SELECT id FROM users WHERE email LIKE ?")
    .all(`%${TEST_DOMAIN}`);
  for (const user of users) {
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

test("Phase 0: authentication, multi-user workflow isolation, CSRF, logout, and expiration", async (t) => {
  cleanupTestUsers();
  const srv = await startServer();

  t.after(async () => {
    await srv.close();
    cleanupTestUsers();
  });

  const suffix = Date.now();
  const emailA = `alice.${suffix}${TEST_DOMAIN}`;
  const emailB = `bob.${suffix}${TEST_DOMAIN}`;
  const passwordA = "StrongPassA!2026";
  const passwordB = "StrongPassB!2026";

  // 1. Unauthenticated requests must be rejected with 401
  {
    const unauthEndpoints = [
      ["GET", "/api/auth/me"],
      ["GET", "/api/workflows"],
      ["GET", "/api/workflows/wf_001"],
      ["POST", "/api/workflows"],
      ["PUT", "/api/workflows/wf_001"],
      ["DELETE", "/api/workflows/wf_001"],
      ["POST", "/create-automation"],
      ["POST", "/run-automation"],
      ["GET", "/browser/commands/next"],
    ];

    for (const [method, endpoint] of unauthEndpoints) {
      const res = await fetch(`${srv.baseUrl}${endpoint}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "NCAP",
        },
        body: method === "GET" ? undefined : JSON.stringify({}),
      });
      assert.equal(
        res.status,
        401,
        `Expected 401 for unauthenticated ${method} ${endpoint}, got ${res.status}`,
      );
    }
  }

  // 2. Reject invalid registration inputs
  {
    const badEmailRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
      body: JSON.stringify({ email: "not-an-email", password: passwordA }),
    });
    assert.equal(badEmailRes.status, 400);

    const shortPwRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
      body: JSON.stringify({ email: emailA, password: "123" }),
    });
    assert.equal(shortPwRes.status, 400);
  }

  // 3. Register Account A & verify scrypt password hash in SQLite (never returned in API)
  const regARes = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
    body: JSON.stringify({ email: emailA.toUpperCase(), password: passwordA }),
  });
  assert.equal(regARes.status, 201);
  const regAData = await regARes.json();
  assert.equal(regAData.user.email, emailA);
  assert.equal(regAData.user.password_hash, undefined);

  const cookieA = extractSessionCookie(regARes.headers.get("set-cookie"));
  assert.ok(cookieA.startsWith("ncap_session="), "Expected HttpOnly session cookie");
  assert.match(regARes.headers.get("set-cookie"), /HttpOnly/i);

  const storedUserA = db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(emailA);
  assert.ok(storedUserA);
  assert.notEqual(storedUserA.password_hash, passwordA);
  assert.ok(storedUserA.password_hash.includes(":"));
  assert.equal(await verifyPassword(passwordA, storedUserA.password_hash), true);
  assert.equal(await verifyPassword("WrongPassword", storedUserA.password_hash), false);
  // Seed legacy non-scrypt placeholder hashes like "demo_hash" must never log in
  assert.equal(await verifyPassword("demo_hash", "demo_hash"), false);

  // Duplicate email blocked with 409
  const dupRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
    body: JSON.stringify({ email: emailA, password: passwordA }),
  });
  assert.equal(dupRes.status, 409);

  // 4. Cross-origin CSRF attempt blocked with 403 (even if X-Requested-With is spoofed)
  {
    const csrfRes = await fetch(`${srv.baseUrl}/api/workflows`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieA,
        Origin: "https://evil.example.com",
        "X-Requested-With": "NCAP",
      },
      body: JSON.stringify({
        name: "CSRF Flow",
        nodes: SAMPLE_NODES,
        edges: SAMPLE_EDGES,
      }),
    });
    assert.equal(csrfRes.status, 403);
  }

  // 4b. Allowlisted HTTPS preview proxy origin succeeds and receives Partitioned Secure SameSite=None cookie
  {
    const proxyEmail = `proxy.${suffix}${TEST_DOMAIN}`;
    const proxyOrigin =
      "https://ais-dev-ab7tzwfefvoxjozdju4hto-587807276410.asia-southeast1.run.app";
    const proxyRegRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: proxyOrigin,
        "X-Requested-With": "NCAP",
      },
      body: JSON.stringify({ email: proxyEmail, password: passwordA }),
    });
    assert.equal(proxyRegRes.status, 201);
    const proxySetCookie = proxyRegRes.headers.get("set-cookie") || "";
    assert.match(proxySetCookie, /Secure/i);
    assert.match(proxySetCookie, /SameSite=None/i);
    assert.match(proxySetCookie, /Partitioned/i);

    const proxyCookie = extractSessionCookie(proxySetCookie);
    const proxyLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: proxyOrigin,
        "X-Requested-With": "NCAP",
      },
      body: JSON.stringify({ email: proxyEmail, password: passwordA }),
    });
    assert.equal(proxyLoginRes.status, 200);
    assert.ok(proxyCookie);
  }

  // 5. Account A creates a workflow; backend must ignore any forged userId in body
  const createARes = await fetch(`${srv.baseUrl}/api/workflows`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieA,
      "X-Requested-With": "NCAP",
    },
    body: JSON.stringify({
      userId: "user_101", // attempt to spoof another user
      name: "Alice Private Workflow",
      nodes: SAMPLE_NODES,
      edges: SAMPLE_EDGES,
    }),
  });
  assert.equal(createARes.status, 201);
  const createAData = await createARes.json();
  const wfAId = createAData.workflowId;
  assert.ok(wfAId);

  const wfRow = db
    .prepare("SELECT user_id FROM workflows WHERE id = ?")
    .get(wfAId);
  assert.equal(wfRow.user_id, storedUserA.id, "Workflow must be owned by authenticated user A");

  // Account A can run automation while authenticated
  const runARes = await fetch(`${srv.baseUrl}/run-automation`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieA,
      "X-Requested-With": "NCAP",
    },
    body: JSON.stringify({ nodes: SAMPLE_NODES, edges: SAMPLE_EDGES }),
  });
  assert.equal(runARes.status, 200);
  const runAData = await runARes.json();
  assert.equal(runAData.status, "ok");

  // 6. Register Account B & verify strict isolation
  const regBRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
    body: JSON.stringify({ email: emailB, password: passwordB }),
  });
  assert.equal(regBRes.status, 201);
  const cookieB = extractSessionCookie(regBRes.headers.get("set-cookie"));
  assert.ok(cookieB);

  // Account B's list must be empty (and attempting ?userId= bypass has no effect)
  const listBRes = await fetch(
    `${srv.baseUrl}/api/workflows?userId=${encodeURIComponent(storedUserA.id)}`,
    {
      headers: { Cookie: cookieB },
    },
  );
  assert.equal(listBRes.status, 200);
  const listBData = await listBRes.json();
  assert.deepEqual(listBData.workflows, []);

  // Account B cannot read Account A's workflow
  const getBOnARes = await fetch(
    `${srv.baseUrl}/api/workflows/${wfAId}?userId=${encodeURIComponent(storedUserA.id)}`,
    { headers: { Cookie: cookieB } },
  );
  assert.equal(getBOnARes.status, 404);

  // Account B cannot update Account A's workflow
  const putBOnARes = await fetch(`${srv.baseUrl}/api/workflows/${wfAId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieB,
      "X-Requested-With": "NCAP",
    },
    body: JSON.stringify({
      userId: storedUserA.id,
      name: "Hijacked Flow",
      nodes: SAMPLE_NODES,
      edges: SAMPLE_EDGES,
    }),
  });
  assert.equal(putBOnARes.status, 404);

  // Account B cannot delete Account A's workflow
  const delBOnARes = await fetch(
    `${srv.baseUrl}/api/workflows/${wfAId}?userId=${encodeURIComponent(storedUserA.id)}`,
    {
      method: "DELETE",
      headers: {
        Cookie: cookieB,
        "X-Requested-With": "NCAP",
      },
    },
  );
  assert.equal(delBOnARes.status, 404);

  // Account A's workflow remains intact and readable only by Account A
  const getARes = await fetch(`${srv.baseUrl}/api/workflows/${wfAId}`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(getARes.status, 200);
  const getAData = await getARes.json();
  assert.equal(getAData.workflow.name, "Alice Private Workflow");

  // 7. Logout invalidates session cookie cleanly
  const logoutARes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: cookieA,
      "X-Requested-With": "NCAP",
    },
  });
  assert.equal(logoutARes.status, 200);

  const meAfterLogoutRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(meAfterLogoutRes.status, 401);

  // Re-login with Account A succeeds, wrong password fails
  const badLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
    body: JSON.stringify({ email: emailA, password: "NotThePassword" }),
  });
  assert.equal(badLoginRes.status, 401);

  const loginARes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
    body: JSON.stringify({ email: emailA, password: passwordA }),
  });
  assert.equal(loginARes.status, 200);
  const cookieA2 = extractSessionCookie(loginARes.headers.get("set-cookie"));
  const meAfterLoginRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: { Cookie: cookieA2 },
  });
  assert.equal(meAfterLoginRes.status, 200);

  // Account A can delete its own workflow
  const delARes = await fetch(`${srv.baseUrl}/api/workflows/${wfAId}`, {
    method: "DELETE",
    headers: {
      Cookie: cookieA2,
      "X-Requested-With": "NCAP",
    },
  });
  assert.equal(delARes.status, 200);
});

test("Phase 0: expired session tokens are rejected and removed from SQLite", async (t) => {
  cleanupTestUsers();
  const shortSrv = await startServer({ sessionTtlMs: 60 });

  t.after(async () => {
    await shortSrv.close();
    cleanupTestUsers();
  });

  const email = `expiry.${Date.now()}${TEST_DOMAIN}`;
  const regRes = await fetch(`${shortSrv.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "NCAP" },
    body: JSON.stringify({ email, password: "ExpirePassword!1" }),
  });
  assert.equal(regRes.status, 201);
  const cookie = extractSessionCookie(regRes.headers.get("set-cookie"));

  await new Promise((resolve) => setTimeout(resolve, 100));

  const expiredMeRes = await fetch(`${shortSrv.baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie },
  });
  assert.equal(expiredMeRes.status, 401);

  const expiredRowCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = ?`,
    )
    .get(email);
  assert.equal(expiredRowCount.cnt, 0);
});
