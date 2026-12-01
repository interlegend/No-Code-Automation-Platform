import test from "node:test";
import assert from "node:assert/strict";
import executionEngine from "./executionEngine.js";
import {
  getNextBrowserCommand,
  reportBrowserResult,
} from "./browserBridge.js";

function makeNode(id, type, config = {}) {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    data: {
      title: type,
      description: type,
      config: Object.fromEntries(
        Object.entries(config).map(([k, v]) => [k, { label: k, type: "text", value: v }]),
      ),
    },
  };
}

function makeChainEdges(ids) {
  return ids.slice(0, -1).map((id, i) => ({
    id: `e-${i}`,
    source: id,
    sourceHandle: "bottom",
    target: ids[i + 1],
    targetHandle: "top",
  }));
}

async function runWithMockExtension(workflowPromise, handler) {
  let done = false;
  const pump = (async () => {
    while (!done) {
      const cmd = getNextBrowserCommand();
      if (cmd) {
        try {
          const result = await handler(cmd);
          reportBrowserResult(cmd.id, {
            commandId: cmd.id,
            status: "success",
            result,
            error: null,
          });
        } catch (err) {
          reportBrowserResult(cmd.id, {
            commandId: cmd.id,
            status: "error",
            result: null,
            error: err.message,
          });
        }
      } else {
        await new Promise((r) => setTimeout(r, 10));
      }
    }
  })();

  try {
    return await workflowPromise;
  } finally {
    done = true;
    await pump;
  }
}

test("executes all 5 browser nodes end-to-end with tabId propagation and variable interpolation", async () => {
  const nodes = [
    makeNode("n1", "start"),
    makeNode("n2", "openwebsite", { url: "example.com" }),
    makeNode("n3", "find_element", { targetelement: "p" }),
    makeNode("n4", "read_text", {
      targetelement: "p",
      variable_name: "extracted_text",
    }),
    makeNode("n5", "text", {
      targetelement: "input[name='q']",
      text: "Query: {{extracted_text}}",
    }),
    makeNode("n6", "click", { targetelement: "a" }),
  ];
  const edges = makeChainEdges(["n1", "n2", "n3", "n4", "n5", "n6"]);

  const seenCommands = [];
  const result = await runWithMockExtension(executionEngine(nodes, edges), (cmd) => {
    seenCommands.push(cmd);
    if (cmd.action === "OPEN_URL") {
      return { tabId: 42, url: cmd.payload.url };
    }
    if (cmd.action === "FIND_ELEMENT") {
      return { tabId: cmd.payload.tabId, ok: true, found: true, count: 6 };
    }
    if (cmd.action === "READ_TEXT") {
      return {
        tabId: cmd.payload.tabId,
        ok: true,
        text: "Example Domain",
      };
    }
    if (cmd.action === "ENTER_TEXT") {
      return {
        tabId: cmd.payload.tabId,
        ok: true,
        enteredText: cmd.payload.text,
      };
    }
    if (cmd.action === "CLICK_ELEMENT") {
      return {
        tabId: cmd.payload.tabId,
        url: "https://www.iana.org/help/example-domains",
        ok: true,
      };
    }
    throw new Error(`Unexpected action: ${cmd.action}`);
  });

  assert.deepEqual(result.executionOrder, ["n1", "n2", "n3", "n4", "n5", "n6"]);
  assert.equal(seenCommands[0].action, "OPEN_URL");
  assert.equal(seenCommands[0].payload.url, "https://example.com");
  assert.equal(seenCommands[1].payload.tabId, 42);
  assert.equal(seenCommands[2].payload.tabId, 42);
  assert.equal(seenCommands[3].payload.text, "Query: Example Domain");
  assert.equal(seenCommands[4].payload.tabId, 42);
  assert.equal(result.variables.extracted_text, "Example Domain");
  assert.equal(result.nodeOutputs.n2.tabId, 42);
  assert.equal(result.nodeOutputs.n6.url, "https://www.iana.org/help/example-domains");
});

test("validates URL and missing selector inputs for browser nodes", async () => {
  await assert.rejects(
    executionEngine(
      [makeNode("s", "start"), makeNode("o", "openwebsite", { url: "ftp://bad.com" })],
      makeChainEdges(["s", "o"]),
    ),
    /http:\/\/ or https:\/\//,
  );

  for (const type of ["find_element", "read_text", "text", "click"]) {
    await assert.rejects(
      executionEngine(
        [makeNode("s", "start"), makeNode("b", type, { targetelement: "   " })],
        makeChainEdges(["s", "b"]),
      ),
      /Element Selector is required/,
    );
  }
});
