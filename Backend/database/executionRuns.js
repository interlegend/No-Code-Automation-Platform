import db from "./database.js";

function safeParseJson(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function createExecutionRun({
  id,
  userId,
  workflowId = null,
  workflowName = "Untitled Automation",
  triggerType = "manual",
  status = "success",
  errorMessage = null,
  executionOrder = [],
  variables = {},
  nodeOutputs = {},
  durationMs = 0,
  startedAt = null,
  finishedAt = null,
}) {
  if (!id || !userId) return null;

  const stmt = db.prepare(`
    INSERT INTO execution_runs (
      id,
      user_id,
      workflow_id,
      workflow_name,
      trigger_type,
      status,
      error_message,
      execution_order_json,
      variables_json,
      node_outputs_json,
      duration_ms,
      started_at,
      finished_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), COALESCE(?, CURRENT_TIMESTAMP))
  `);

  return stmt.run(
    String(id),
    String(userId),
    workflowId ? String(workflowId) : null,
    workflowName ? String(workflowName) : "Untitled Automation",
    String(triggerType || "manual"),
    String(status || "success"),
    errorMessage ? String(errorMessage) : null,
    JSON.stringify(executionOrder || []),
    JSON.stringify(variables || {}),
    JSON.stringify(nodeOutputs || {}),
    Number.isFinite(Number(durationMs)) ? Math.max(0, Math.round(Number(durationMs))) : 0,
    startedAt,
    finishedAt,
  );
}

function getUserExecutionRuns(userId, { limit = 30, workflowId = null } = {}) {
  if (!userId) return [];
  const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);

  let rows;
  if (workflowId) {
    rows = db
      .prepare(
        `
        SELECT id, user_id, workflow_id, workflow_name, trigger_type, status,
               error_message, execution_order_json, duration_ms, started_at, finished_at
        FROM execution_runs
        WHERE user_id = ? AND workflow_id = ?
        ORDER BY started_at DESC, rowid DESC
        LIMIT ?
      `,
      )
      .all(String(userId), String(workflowId), safeLimit);
  } else {
    rows = db
      .prepare(
        `
        SELECT id, user_id, workflow_id, workflow_name, trigger_type, status,
               error_message, execution_order_json, duration_ms, started_at, finished_at
        FROM execution_runs
        WHERE user_id = ?
        ORDER BY started_at DESC, rowid DESC
        LIMIT ?
      `,
      )
      .all(String(userId), safeLimit);
  }

  return rows.map((r) => {
    const executionOrder = safeParseJson(r.execution_order_json, []);
    return {
      id: r.id,
      workflow_id: r.workflow_id,
      workflow_name: r.workflow_name,
      trigger_type: r.trigger_type,
      status: r.status,
      error_message: r.error_message,
      nodes_executed: Array.isArray(executionOrder) ? executionOrder.length : 0,
      duration_ms: r.duration_ms,
      started_at: r.started_at,
      finished_at: r.finished_at,
    };
  });
}

function getExecutionRun(runId, userId) {
  if (!runId || !userId) return null;
  const row = db
    .prepare(
      `
      SELECT id, user_id, workflow_id, workflow_name, trigger_type, status,
             error_message, execution_order_json, variables_json, node_outputs_json,
             duration_ms, started_at, finished_at
      FROM execution_runs
      WHERE id = ? AND user_id = ?
    `,
    )
    .get(String(runId), String(userId));

  if (!row) return null;

  return {
    id: row.id,
    workflow_id: row.workflow_id,
    workflow_name: row.workflow_name,
    trigger_type: row.trigger_type,
    status: row.status,
    error_message: row.error_message,
    executionOrder: safeParseJson(row.execution_order_json, []),
    variables: safeParseJson(row.variables_json, {}),
    nodeOutputs: safeParseJson(row.node_outputs_json, {}),
    duration_ms: row.duration_ms,
    started_at: row.started_at,
    finished_at: row.finished_at,
  };
}

function deleteExecutionRun(runId, userId) {
  if (!runId || !userId) return { changes: 0 };
  return db
    .prepare(
      `
      DELETE FROM execution_runs
      WHERE id = ? AND user_id = ?
    `,
    )
    .run(String(runId), String(userId));
}

export {
  createExecutionRun,
  getUserExecutionRuns,
  getExecutionRun,
  deleteExecutionRun,
};
