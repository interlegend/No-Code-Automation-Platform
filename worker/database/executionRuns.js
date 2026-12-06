function safeParseJson(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(str); } catch { return fallback; }
}

export function createExecutionRunsModule(db) {
  return {
    async createExecutionRun({
      id, userId, workflowId = null, workflowName = "Untitled Automation",
      triggerType = "manual", status = "success", errorMessage = null,
      executionOrder = [], variables = {}, nodeOutputs = {},
      durationMs = 0, startedAt = null, finishedAt = null,
    }) {
      if (!id || !userId) return null;
      return db.run(
        `INSERT INTO execution_runs (
           id, user_id, workflow_id, workflow_name, trigger_type, status,
           error_message, execution_order_json, variables_json, node_outputs_json,
           duration_ms, started_at, finished_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), COALESCE(?, CURRENT_TIMESTAMP))`,
        [
          String(id), String(userId),
          workflowId ? String(workflowId) : null,
          workflowName ? String(workflowName) : "Untitled Automation",
          String(triggerType || "manual"), String(status || "success"),
          errorMessage ? String(errorMessage) : null,
          JSON.stringify(executionOrder || []), JSON.stringify(variables || {}),
          JSON.stringify(nodeOutputs || {}),
          Number.isFinite(Number(durationMs)) ? Math.max(0, Math.round(Number(durationMs))) : 0,
          startedAt, finishedAt,
        ]
      );
    },
    async getUserExecutionRuns(userId, { limit = 30, workflowId = null } = {}) {
      if (!userId) return [];
      const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
      if (workflowId) {
        return db.all(
          `SELECT id, user_id, workflow_id, workflow_name, trigger_type, status,
                  error_message, execution_order_json, duration_ms, started_at, finished_at
           FROM execution_runs WHERE user_id = ? AND workflow_id = ?
           ORDER BY started_at DESC, rowid DESC LIMIT ?`,
          [String(userId), String(workflowId), safeLimit]
        );
      }
      return db.all(
        `SELECT id, user_id, workflow_id, workflow_name, trigger_type, status,
                error_message, execution_order_json, duration_ms, started_at, finished_at
         FROM execution_runs WHERE user_id = ? ORDER BY started_at DESC, rowid DESC LIMIT ?`,
        [String(userId), safeLimit]
      );
    },
    async getExecutionRun(runId, userId) {
      if (!runId || !userId) return null;
      const row = await db.get(
        `SELECT id, user_id, workflow_id, workflow_name, trigger_type, status,
                error_message, execution_order_json, variables_json, node_outputs_json,
                duration_ms, started_at, finished_at
         FROM execution_runs WHERE id = ? AND user_id = ?`,
        [String(runId), String(userId)]
      );
      if (!row) return null;
      return {
        id: row.id, workflow_id: row.workflow_id, workflow_name: row.workflow_name,
        trigger_type: row.trigger_type, status: row.status, error_message: row.error_message,
        executionOrder: safeParseJson(row.execution_order_json, []),
        variables: safeParseJson(row.variables_json, {}),
        nodeOutputs: safeParseJson(row.node_outputs_json, {}),
        duration_ms: row.duration_ms, started_at: row.started_at, finished_at: row.finished_at,
      };
    },
    async deleteExecutionRun(runId, userId) {
      if (!runId || !userId) return { changes: 0 };
      return db.run(`DELETE FROM execution_runs WHERE id = ? AND user_id = ?`, [String(runId), String(userId)]);
    },
  };
}