import validateGraph from "../../Backend/workflowValidator.js";
import { randomUUID } from "node:crypto";

export function addWorkflowRoutes({ app, getDB, requireAuth, requireSameOrigin }) {
  app.post("/api/workflows", requireAuth, requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { name, nodes, edges } = req.body; const userId = req.user.id;
      if (typeof name !== "string" || !name.trim() || !Array.isArray(nodes) || !Array.isArray(edges)) return res.status(400).json({ status: "error", message: "Missing or invalid workflow data" });
      await validateGraph(nodes, edges);
      const id = randomUUID();
      await database.createWorkflow(id, userId, name.trim(), nodes, edges);
      res.status(201).json({ status: "ok", message: "Workflow saved successfully", workflowId: id });
    } catch (err) { res.status(400).json({ status: "error", message: err.message }); }
  });

  app.get("/api/workflows", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const workflows = await database.getUserWorkflows(req.user.id); res.status(200).json({ status: "ok", workflows }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.get("/api/workflows/:id", requireAuth, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const workflow = await database.getWorkflow(req.params.id, req.user.id); if (!workflow) return res.status(404).json({ status: "error", message: "Workflow not found" }); res.status(200).json({ status: "ok", workflow }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });

  app.put("/api/workflows/:id", requireAuth, requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { name, nodes, edges } = req.body; const { id } = req.params; const userId = req.user.id;
      if (typeof name !== "string" || !name.trim() || !Array.isArray(nodes) || !Array.isArray(edges)) return res.status(400).json({ status: "error", message: "Missing or invalid workflow data" });
      await validateGraph(nodes, edges);
      const result = await database.updateWorkflow(id, userId, name.trim(), nodes, edges);
      if (result.changes === 0) return res.status(404).json({ status: "error", message: "Workflow not found" });
      res.status(200).json({ status: "ok", message: "Workflow updated successfully" });
    } catch (err) { res.status(400).json({ status: "error", message: err.message }); }
  });

  app.delete("/api/workflows/:id", requireAuth, requireSameOrigin, async (req, res) => {
    try { const database = await getDB(req.env); if (!database) return res.status(503).json({ status: "error", message: "Database not available" }); const result = await database.deleteWorkflow(req.params.id, req.user.id); if (result.changes === 0) return res.status(404).json({ status: "error", message: "Workflow not found" }); res.status(200).json({ status: "ok", message: "Workflow deleted successfully" }); }
    catch (err) { res.status(500).json({ status: "error", message: err.message }); }
  });
}