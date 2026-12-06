export function createWorkflowsModule(db) {
  return {
    async createWorkflow(id, userId, name, nodes, edges) {
      return db.run(
        `INSERT INTO workflows (id, user_id, name, nodes_json, edges_json) VALUES (?, ?, ?, ?, ?)`,
        [id, userId, name, JSON.stringify(nodes), JSON.stringify(edges)]
      );
    },
    async getWorkflow(workflowId, userId) {
      const workflow = await db.get(
        `SELECT * FROM workflows WHERE id = ? AND user_id = ?`,
        [workflowId, userId]
      );
      if (!workflow) return null;
      return {
        ...workflow,
        nodes: JSON.parse(workflow.nodes_json),
        edges: JSON.parse(workflow.edges_json),
      };
    },
    async getUserWorkflows(userId) {
      return db.all(
        `SELECT id, user_id, name, created_at, updated_at FROM workflows WHERE user_id = ?`,
        [userId]
      );
    },
    async updateWorkflow(workflowId, userId, name, nodes, edges) {
      return db.run(
        `UPDATE workflows SET name = ?, nodes_json = ?, edges_json = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [name, JSON.stringify(nodes), JSON.stringify(edges), workflowId, userId]
      );
    },
    async deleteWorkflow(workflowId, userId) {
      return db.run(`DELETE FROM workflows WHERE id = ? AND user_id = ?`, [workflowId, userId]);
    },
  };
}