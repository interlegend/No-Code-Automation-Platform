import db from "./database.js";

const createWorkflow = (id, userId, name, nodes, edges) => {
  const statement = db.prepare(`
        INSERT INTO workflows (
            id, user_id, name, nodes_json, edges_json
        )
        VALUES (?, ?, ?, ?, ?)
    `);

  return statement.run(
    id,
    userId,
    name,
    JSON.stringify(nodes),
    JSON.stringify(edges),
  );
};

const getWorkflow = (workflowId, userId) => {
  const workflow = db
    .prepare(
      `
        SELECT *
        FROM workflows
        WHERE id = ? AND user_id = ?
    `,
    )
    .get(workflowId, userId);

  if (!workflow) return null;

  return {
    ...workflow,
    nodes: JSON.parse(workflow.nodes_json),
    edges: JSON.parse(workflow.edges_json),
  };
};

const getUserWorkflows = (userId) => {
  return db
    .prepare(
      `
        SELECT id, user_id, name, created_at, updated_at
        FROM workflows
        WHERE user_id = ?
    `,
    )
    .all(userId);
};

const updateWorkflow = (workflowId, userId, name, nodes, edges) => {
  return db
    .prepare(
      `
        UPDATE workflows
        SET name = ?,
            nodes_json = ?,
            edges_json = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ?
    `,
    )
    .run(
      name,
      JSON.stringify(nodes),
      JSON.stringify(edges),
      workflowId,
      userId,
    );
};

const deleteWorkflow = (workflowId, userId) => {
  return db
    .prepare(
      `
        DELETE FROM workflows
        WHERE id = ? AND user_id = ?
    `,
    )
    .run(workflowId, userId);
};

export {
  createWorkflow,
  getWorkflow,
  getUserWorkflows,
  updateWorkflow,
  deleteWorkflow,
};
