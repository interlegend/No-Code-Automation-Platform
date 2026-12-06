import { randomUUID } from "node:crypto";
import executionEngine from "../executionEngine.js";
import { sendTelegramMessage } from "../notifications/telegram.js";

export function addScheduleRunRoute({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin }) {
  app.post("/api/schedules/:workflowId/run", requireAuth, requireSameOrigin, async (req, res) => {
    const database = await getDB(req.env);
    if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
    const workflow = await database.getWorkflow(req.params.workflowId, req.user.id);
    if (!workflow) return res.status(404).json({ status: "error", message: "Workflow not found" });
    const forceRun = Boolean(req.body?.force);
    const schedule = await database.getScheduleByWorkflow(workflow.id, req.user.id);
    if (!forceRun && schedule && schedule.paused_reason) return res.status(200).json({ status: "paused", pausedReason: schedule.paused_reason, message: `Schedule paused (${schedule.paused_reason}). Resume it in NCAP first.`, schedule });
    if (!forceRun && schedule && !schedule.enabled) return res.status(200).json({ status: "skipped_disabled", message: "Schedule is currently disabled.", schedule });
    if (activeWorkflowLocks.has(workflow.id)) { const updatedSchedule = await database.recordScheduleRunResult(workflow.id, req.user.id, { status: "skipped_overlap", errorMessage: "Previous run still in progress" }); return res.status(200).json({ status: "skipped_overlap", message: "Previous run is still active; overlapping trigger skipped.", schedule: updatedSchedule }); }
    activeWorkflowLocks.add(workflow.id);
    const startedMs = Date.now(); const startedAt = new Date(startedMs).toISOString(); const runId = randomUUID();
    try {
      const result = await executionEngine(workflow.nodes, workflow.edges, {
        userId: req.user.id,
        db: database,
        env: req.env,
        sendTelegram: sendTelegramMessage,
      });
      const finishedMs = Date.now();
      try { await database.createExecutionRun({ id: runId, userId: req.user.id, workflowId: workflow.id, workflowName: workflow.name, triggerType: "schedule", status: "success", executionOrder: result.executionOrder, variables: result.variables, nodeOutputs: result.nodeOutputs, durationMs: finishedMs - startedMs, startedAt, finishedAt: new Date(finishedMs).toISOString() }); }
      catch (logErr) { console.warn("Could not record scheduled run:", logErr); }
      const updatedSchedule = await database.recordScheduleRunResult(workflow.id, req.user.id, { status: "success" });
      return res.status(200).json({ status: "ok", message: "Scheduled workflow executed successfully", runId, result, schedule: updatedSchedule });
    } catch (err) {
      const finishedMs = Date.now(); const errMsg = err?.message || "Scheduled workflow failed"; const isSessionExpired = errMsg.includes("SESSION_EXPIRED");
      try { await database.createExecutionRun({ id: runId, userId: req.user.id, workflowId: workflow.id, workflowName: workflow.name, triggerType: "schedule", status: "error", errorMessage: errMsg, executionOrder: [], variables: {}, nodeOutputs: {}, durationMs: finishedMs - startedMs, startedAt, finishedAt: new Date(finishedMs).toISOString() }); }
      catch (logErr) { console.warn("Could not record failed scheduled run:", logErr); }
      const updatedSchedule = await database.recordScheduleRunResult(workflow.id, req.user.id, { status: isSessionExpired ? "paused" : "error", errorMessage: errMsg, pausedReason: isSessionExpired ? "SESSION_EXPIRED" : null, autoDisable: isSessionExpired });
      if (isSessionExpired) { try { const savedSettings = await database.getUserNotificationSettings(req.user.id); const botToken = savedSettings.telegramBotToken || (req.env?.TELEGRAM_BOT_TOKEN || "").trim(); const chatId = savedSettings.telegramChatId || (req.env?.TELEGRAM_CHAT_ID || "").trim(); if (botToken && chatId) await sendTelegramMessage({ botToken, chatId, text: `⏸ NCAP Schedule Paused (${workflow.name}): Target portal session expired. Sign in manually in Chrome, then click Resume in NCAP.`, parseMode: undefined }); } catch (notifyErr) { console.warn("Could not send session-expiry alert:", notifyErr?.message); } }
      return res.status(isSessionExpired ? 409 : 400).json({ status: isSessionExpired ? "paused" : "error", pausedReason: isSessionExpired ? "SESSION_EXPIRED" : null, message: errMsg, runId, schedule: updatedSchedule });
    } finally { activeWorkflowLocks.delete(workflow.id); }
  });
}