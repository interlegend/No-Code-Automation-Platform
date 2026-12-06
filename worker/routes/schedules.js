import { randomUUID } from "node:crypto";
import { sendTelegramMessage } from "../notifications/telegram.js";

export function addScheduleRoutes({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin }) {
  app.get("/api/schedules", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const schedules = await database.getUserSchedules(req.user.id); res.status(200).json({ status: "ok", schedules }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.get("/api/schedules/:workflowId", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const workflow = await database.getWorkflow(req.params.workflowId, req.user.id); if (!workflow) return res.status(404).json({ status: "error", message: "Workflow not found" }); const schedule = await database.getScheduleByWorkflow(workflow.id, req.user.id); res.status(200).json({ status: "ok", schedule }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.put("/api/schedules/:workflowId", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const workflow = await database.getWorkflow(req.params.workflowId, req.user.id); if (!workflow) return res.status(404).json({ status: "error", message: "Workflow not found" }); const { enabled = true, scheduleType = "interval", intervalMinutes = 5, timeOfDay = "09:00" } = req.body || {}; const schedule = await database.upsertSchedule({ userId: req.user.id, workflowId: workflow.id, enabled, scheduleType, intervalMinutes, timeOfDay }); res.status(200).json({ status: "ok", message: "Schedule saved", schedule }); }
    catch (err) { res.status(400).json({ status: "error", message: err.message || "Could not save schedule" }); }
  });

  app.post("/api/schedules/:workflowId/resume", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const workflow = await database.getWorkflow(req.params.workflowId, req.user.id); if (!workflow) return res.status(404).json({ status: "error", message: "Workflow not found" }); const schedule = await database.resumeSchedule(workflow.id, req.user.id); if (!schedule) return res.status(404).json({ status: "error", message: "Schedule not found" }); res.status(200).json({ status: "ok", message: "Schedule resumed", schedule }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.delete("/api/schedules/:workflowId", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const result = await database.deleteSchedule(req.params.workflowId, req.user.id); if (result.changes === 0) return res.status(404).json({ status: "error", message: "Schedule not found" }); res.status(200).json({ status: "ok", message: "Schedule deleted" }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });
}