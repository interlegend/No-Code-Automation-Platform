import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import http from "node:http";
import { createApp } from "./index.js";
import validateGraph from "./workflowValidator.js";
import executionEngine from "./executionEngine.js";
import db from "./database/database.js";
import { initSchema } from "./database/schema.js";
import { getStorageValue } from "./database/kvStorage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Allow Node ESM tests to import React's workflowTemplates.js even though it imports a .png icon asset
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".png")) {
      return {
        format: "module",
        shortCircuit: true,
        source: 'export default "play.png";',
      };
    }
    return nextLoad(url, context);
  },
});

const { WORKFLOW_TEMPLATES, getTemplateById } = await import(
  "../React/src/utils/workflowTemplates.js"
);

const TEST_DOMAIN = "@phase4.example.test";

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader)
    ? setCookieHeader.find((c) => c.startsWith("ncap_session="))
    : setCookieHeader;
  return raw ? raw.split(";")[0] : "";
}

function cleanupPhase4Data() {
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

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("Phase 4: All 6 workflow templates pass validation, metadata completeness, and lookup checks", () => {
  assert.equal(WORKFLOW_TEMPLATES.length, 6);

  const expectedRoles = new Set(["Students", "Faculty", "General"]);
  const seenIds = new Set();

  for (const tpl of WORKFLOW_TEMPLATES) {
    assert.ok(tpl.id && !seenIds.has(tpl.id), `Unique template id required: ${tpl.id}`);
    seenIds.add(tpl.id);
    assert.ok(tpl.name, `Missing name for ${tpl.id}`);
    assert.ok(expectedRoles.has(tpl.role), `Unexpected role ${tpl.role} for ${tpl.id}`);
    assert.ok(tpl.badge, `Missing badge for ${tpl.id}`);
    assert.ok(tpl.triggerSummary, `Missing triggerSummary for ${tpl.id}`);
    assert.ok(Array.isArray(tpl.tags) && tpl.tags.length > 0);
    assert.ok(tpl.description && tpl.description.length > 20);
    assert.ok(Array.isArray(tpl.stepsPreview) && tpl.stepsPreview.length >= 4);
    assert.ok(tpl.setupTip && tpl.setupTip.length > 15);
    assert.ok(Array.isArray(tpl.nodes) && tpl.nodes.length >= 4);
    assert.ok(Array.isArray(tpl.edges) && tpl.edges.length >= 3);

    assert.equal(
      validateGraph(tpl.nodes, tpl.edges),
      true,
      `Template ${tpl.id} failed backend workflowValidator`,
    );

    const nodeIds = new Set(tpl.nodes.map((n) => n.id));
    for (const edge of tpl.edges) {
      assert.ok(nodeIds.has(edge.source), `Missing edge source ${edge.source} in ${tpl.id}`);
      assert.ok(nodeIds.has(edge.target), `Missing edge target ${edge.target} in ${tpl.id}`);
    }

    assert.equal(getTemplateById(tpl.id)?.id, tpl.id);
  }

  assert.equal(getTemplateById("non-existent-template"), null);
  assert.equal(getTemplateById(""), null);
});

test("Phase 4: Website Text Change Watcher template executes end-to-end with baseline diff and second-run skip", async (t) => {
  initSchema(db);
  cleanupPhase4Data();
  const srv = await startServer();

  t.after(async () => {
    await srv.close();
    cleanupPhase4Data();
  });

  const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: srv.baseUrl },
    body: JSON.stringify({
      email: `tpl-runner.${Date.now()}${TEST_DOMAIN}`,
      password: "Password123!",
    }),
  });
  assert.equal(regRes.status, 201);
  const { user } = await regRes.json();
  const cookie = extractSessionCookie(
    regRes.headers.getSetCookie?.() || regRes.headers.get("set-cookie"),
  );

  const extTokenRes = await fetch(`${srv.baseUrl}/api/auth/extension-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: srv.baseUrl, Cookie: cookie },
  });
  const { token: extToken } = await extTokenRes.json();

  let stopWorker = false;
  let currentHeading = "Example Domain";
  const workerPromise = (async () => {
    while (!stopWorker) {
      const nextRes = await fetch(`${srv.baseUrl}/browser/commands/next`, {
        headers: { Authorization: `Bearer ${extToken}` },
      });
      const nextBody = await nextRes.json();
      if (nextBody.command) {
        const cmd = nextBody.command;
        const result =
          cmd.action === "OPEN_WEBSITE"
            ? { ok: true, tabId: 88, url: "https://example.com" }
            : cmd.action === "READ_TEXT"
              ? { ok: true, tabId: 88, text: currentHeading, pageTitle: currentHeading }
              : { ok: true };
        await fetch(`${srv.baseUrl}/browser/commands/${cmd.id}/result`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "chrome-extension://phase4testworker",
            Authorization: `Bearer ${extToken}`,
          },
          body: JSON.stringify({
            commandId: cmd.id,
            status: "success",
            result,
            error: null,
          }),
        });
      } else {
        await new Promise((r) => setTimeout(r, 25));
      }
    }
  })();

  try {
    const tpl = getTemplateById("website-change-watcher");
    assert.ok(tpl);

    // Run 1: initial run records baseline and runs dry-run notification
    const run1Res = await fetch(`${srv.baseUrl}/run-automation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
        Cookie: cookie,
      },
      body: JSON.stringify({
        workflowName: tpl.name,
        nodes: tpl.nodes,
        edges: tpl.edges,
      }),
    });
    assert.equal(run1Res.status, 200);
    const run1 = await run1Res.json();
    assert.equal(run1.result.variables.page_heading, "Example Domain");
    assert.equal(run1.result.variables.diff.hasChanged, true);
    assert.ok(run1.result.executionOrder.includes("web-6"));
    assert.equal(
      getStorageValue(user.id, "example_heading_watch"),
      "Example Domain",
    );

    // Run 2: unchanged heading detects no change and skips web-6 notification
    const run2Res = await fetch(`${srv.baseUrl}/run-automation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: srv.baseUrl,
        Cookie: cookie,
      },
      body: JSON.stringify({
        workflowName: tpl.name,
        nodes: tpl.nodes,
        edges: tpl.edges,
      }),
    });
    assert.equal(run2Res.status, 200);
    const run2 = await run2Res.json();
    assert.equal(run2.result.variables.diff.hasChanged, false);
    assert.equal(run2.result.executionOrder.includes("web-6"), false);

    // Run 3: changed heading triggers notification branch again
    currentHeading = "Example Domain v2";
    const run3 = await executionEngine(tpl.nodes, tpl.edges, { userId: user.id });
    assert.equal(run3.variables.diff.hasChanged, true);
    assert.equal(run3.executionOrder.includes("web-6"), true);
    assert.equal(
      getStorageValue(user.id, "example_heading_watch"),
      "Example Domain v2",
    );
  } finally {
    stopWorker = true;
    await workerPromise;
  }
});

test("Phase 4: Selector picker, tab list, and visual boundary wiring exist consistently across Extension and React bridge", () => {
  const contentJs = fs.readFileSync(
    path.join(rootDir, "Extension/content.js"),
    "utf8",
  );
  const backgroundJs = fs.readFileSync(
    path.join(rootDir, "Extension/background.js"),
    "utf8",
  );
  const bridgeContentJs = fs.readFileSync(
    path.join(rootDir, "Extension/bridgeContent.js"),
    "utf8",
  );
  const extBridgeJs = fs.readFileSync(
    path.join(rootDir, "React/src/utils/extensionBridge.js"),
    "utf8",
  );

  assert.match(contentJs, /NCAP_CONTENT_VERSION/);
  assert.match(contentJs, /action === "PICK_ELEMENT"/);
  assert.match(contentJs, /function generateCssSelector/);
  assert.match(contentJs, /function startElementPicker/);
  assert.match(contentJs, /function getVisualZoneCandidates/);
  assert.match(contentJs, /ncap-picker-zones/);
  assert.match(contentJs, /expandToParent/);
  assert.match(backgroundJs, /message\?\.type === "PICK_ELEMENT"/);
  assert.match(backgroundJs, /message\?\.type === "LIST_TABS"/);
  assert.match(backgroundJs, /message\?\.type === "FOCUS_TAB"/);
  assert.match(bridgeContentJs, /event\.data\.type === "PICK_ELEMENT"/);
  assert.match(bridgeContentJs, /event\.data\.type === "LIST_TABS"/);
  assert.match(bridgeContentJs, /event\.data\.type === "FOCUS_TAB"/);
  assert.match(bridgeContentJs, /type: "ELEMENT_PICKED"/);
  assert.match(extBridgeJs, /export async function pickElementFromActiveTab/);
  assert.match(extBridgeJs, /export async function listEligibleTabs/);
  assert.match(extBridgeJs, /export async function focusChromeTab/);
});

test("Phase 4: Visual guidance covers all 26 block types and helper utilities resolve variables and tabs cleanly", async () => {
  const {
    NODE_GUIDANCE,
    getNodeGuidance,
    collectWorkflowVariables,
    deriveTabContextFromWorkflow,
  } = await import("../React/src/utils/nodeGuidance.js");

  const allNodeTypes = [
    "start",
    "schedule",
    "interval",
    "webhook",
    "target_tab",
    "openwebsite",
    "click",
    "text",
    "find_element",
    "read_text",
    "extract_data",
    "condition",
    "switch",
    "loop",
    "error_handling",
    "wait",
    "for_each",
    "stop",
    "set_variable",
    "get_variable",
    "calculate",
    "format",
    "compare_diff",
    "save_value",
    "get_value",
    "send_notification",
  ];

  assert.equal(allNodeTypes.length, 26);
  for (const type of allNodeTypes) {
    assert.ok(NODE_GUIDANCE[type], `Missing visual guidance for node type "${type}"`);
    const g = getNodeGuidance(type);
    assert.ok(g.summary && g.summary.length > 10);
    assert.ok(Array.isArray(g.steps) && g.steps.length >= 1);
  }

  const tpl = getTemplateById("ffcs-slot-monitor");
  const vars = collectWorkflowVariables(tpl.nodes, "ffcs-5");
  assert.ok(vars.includes("slot_status"));
  assert.ok(vars.includes("diff.hasChanged"));
  assert.ok(vars.includes("diff.summaryText"));

  const tabCtx = deriveTabContextFromWorkflow(tpl.nodes, [
    { id: 10, title: "Google", url: "https://google.com" },
    { id: 20, title: "VTOP Academics", url: "https://vtop.vit.ac.in/vtop" },
  ]);
  assert.equal(tabCtx.suggestedTab?.id, 20);
  assert.equal(tabCtx.matchHint, "vtop");
});
