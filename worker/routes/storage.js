export function addStorageRoutes({ app, getDB, requireAuth, requireSameOrigin }) {
  app.get("/api/storage", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const items = await database.getAllStorageValues(req.user.id); res.status(200).json({ status: "ok", items }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.delete("/api/storage/:key", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const result = await database.deleteStorageValue(req.user.id, req.params.key); res.status(200).json({ status: "ok", message: `Storage key "${req.params.key}" deleted`, changes: result.changes }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });
}