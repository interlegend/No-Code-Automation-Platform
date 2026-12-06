export function addExecutionRoutes({ app, getDB, requireAuth, requireSameOrigin }) {
  app.get("/api/runs", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const workflowId = typeof req.query.workflowId === "string" && req.query.workflowId.trim() ? req.query.workflowId.trim() : null; const limit = Number(req.query.limit) || 30; const runs = await database.getUserExecutionRuns(req.user.id, { limit, workflowId }); res.status(200).json({ status: "ok", runs }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.get("/api/runs/:id", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const run = await database.getExecutionRun(req.params.id, req.user.id); if (!run) return res.status(404).json({ status: "error", message: "Execution run not found" }); res.status(200).json({ status: "ok", run }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.delete("/api/runs/:id", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const result = await database.deleteExecutionRun(req.params.id, req.user.id); if (result.changes === 0) return res.status(404).json({ status: "error", message: "Execution run not found" }); res.status(200).json({ status: "ok", message: "Execution run deleted" }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });
}