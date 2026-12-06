export function addBrowserRoutes({ app, getDB, requireAuth, requireSameOrigin }) {
  app.post("/browser/commands/:id/result", requireAuth, requireSameOrigin, async (req, res) => {
    const database = await getDB(req.env);
    if (!database) return res.status(503).json({ status: "error", message: "Database not available" });

    const id = req.params.id;
    const report = req.body;
    if (
      !report ||
      typeof report !== "object" ||
      report.commandId !== id ||
      !["success", "error"].includes(report.status)
    ) {
      return res.status(400).json({ status: "error", message: "Invalid browser command result" });
    }

    const updated = await database.completeBrowserCommand(id, req.user.id, report);
    if (updated.changes === 0) {
      return res.status(404).json({ status: "error", message: "Browser command not found or no longer active" });
    }
    return res.status(200).json({ status: "success", message: "Command acknowledged" });
  });

  app.post("/browser/commands", requireAuth, requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { action, payload = {} } = req.body || {};
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return res.status(400).json({ status: "error", message: "Command payload must be an object" });
      }

      const command = await database.createBrowserCommand(req.user.id, action, payload);
      return res.status(200).json({ status: "ok", message: "successfully created command", command });
    } catch (err) {
      return res.status(400).json({ status: "error", message: err.message || "Could not queue browser command" });
    }
  });

  app.get("/browser/commands/next", requireAuth, async (req, res) => {
    const database = await getDB(req.env);
    if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
    const command = await database.claimNextBrowserCommand(req.user.id);
    return res.status(200).json({
      message: command ? "command retrieved successfully" : "all commands are over",
      command,
    });
  });
}
