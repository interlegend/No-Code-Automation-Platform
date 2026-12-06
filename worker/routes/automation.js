import validateGraph from "../../Backend/workflowValidator.js";
import executionEngine from "../executionEngine.js";
import { randomUUID } from "node:crypto";
import { sendTelegramMessage } from "../notifications/telegram.js";

export function addAutomationRoutes({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin }) {
  app.post("/create-automation", requireAuth, requireSameOrigin, async (req, res) => {
    const { nodes, edges } = req.body;
    try { await validateGraph(nodes, edges); res.status(200).json({ status: "ok", message: "Graph Successfully validated" }); }
    catch (err) { res.status(400).json({ status: "error", message: err.message }); }
  });

  app.post("/run-automation", requireAuth, requireSameOrigin, async (req, res) => {
    const { nodes, edges, workflowId: rawWorkflowId, workflowName: rawWorkflowName } = req.body || {};
    const database = await getDB(req.env);
    if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
    const startedMs = Date.now(); const startedAt = new Date(startedMs).toISOString(); const runId = randomUUID();
    let verifiedWorkflowId = null;
    let resolvedWorkflowName = typeof rawWorkflowName === "string" && rawWorkflowName.trim() ? rawWorkflowName.trim() : "Untitled Automation";
    if (typeof rawWorkflowId === "string" && rawWorkflowId.trim()) {
      const ownedWorkflow = await database.getWorkflow(rawWorkflowId.trim(), req.user.id);
      if (ownedWorkflow) { verifiedWorkflowId = ownedWorkflow.id; if (!rawWorkflowName || !String(rawWorkflowName).trim()) resolvedWorkflowName = ownedWorkflow.name; }
    }
    try {
      const result = await executionEngine(nodes, edges, {
        userId: req.user.id,
        db: database,
        env: req.env,
        sendTelegram: sendTelegramMessage,
      });
      const finishedMs = Date.now();
      try { 
        await database.createExecutionRun({ id: runId, userId: req.user.id, workflowId: verifiedWorkflowId, workflowName: resolvedWorkflowName, triggerType: "manual", status: "success", executionOrder: result.executionOrder, variables: result.variables, nodeOutputs: result.nodeOutputs, durationMs: finishedMs - startedMs, startedAt, finishedAt: new Date(finishedMs).toISOString() }); 
      } catch (logErr) { console.warn("Could not record execution run:", logErr); }
      res.status(200).json({ status: "ok", message: "Graph Successfully executed", runId, result });
    } catch (err) {
      const finishedMs = Date.now();
      try { 
        await database.createExecutionRun({ id: runId, userId: req.user.id, workflowId: verifiedWorkflowId, workflowName: resolvedWorkflowName, triggerType: "manual", status: "error", errorMessage: err?.message || "Workflow failed", executionOrder: [], variables: {}, nodeOutputs: {}, durationMs: finishedMs - startedMs, startedAt, finishedAt: new Date(finishedMs).toISOString() }); 
      } catch (logErr) { console.warn("Could not record failed execution run:", logErr); }
      res.status(400).json({ status: "error", message: err.message, runId });
    }
  });
}