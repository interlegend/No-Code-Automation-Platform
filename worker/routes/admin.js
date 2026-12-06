/**
 * Admin Routes - Database inspection and management
 */
export function addAdminRoutes({ app, getDB, requireAuth, requireSameOrigin }) {
  // Get all table names
  app.get("/api/admin/tables", requireAuth, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const tables = await database.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'");
      res.json({ tables: tables.map(t => t.name) });
    } catch (err) {
      res.status(500).json({ status: "error", message: err.message });
    }
  });

  // Get table schema
  app.get("/api/admin/schema/:table", requireAuth, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { table } = req.params;
      const allowed = ['users', 'workflows', 'sessions', 'execution_runs', 'schedules', 'kv_storage', 'user_settings', 'browser_commands'];
      if (!allowed.includes(table)) return res.status(400).json({ status: "error", message: "Invalid table" });
      
      const schema = await database.all(`PRAGMA table_info(${table})`);
      const indexes = await database.all(`PRAGMA index_list(${table})`);
      res.json({ table, schema, indexes });
    } catch (err) {
      res.status(500).json({ status: "error", message: err.message });
    }
  });

  // Get table data with pagination and filters
  app.get("/api/admin/data/:table", requireAuth, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { table } = req.params;
      const allowed = ['users', 'workflows', 'sessions', 'execution_runs', 'schedules', 'kv_storage', 'user_settings', 'browser_commands'];
      if (!allowed.includes(table)) return res.status(400).json({ status: "error", message: "Invalid table" });

      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
      const offset = (page - 1) * limit;
      const orderBy = req.query.orderBy || 'created_at';
      const orderDir = (req.query.orderDir || 'DESC').toUpperCase();
      const search = req.query.search || '';
      const searchColumns = req.query.searchColumns ? req.query.searchColumns.split(',') : [];

      let whereClause = '';
      let params = [];
      
      if (search && searchColumns.length > 0) {
        const conditions = searchColumns.map(col => `${col} LIKE ?`).join(' OR ');
        whereClause = `WHERE ${conditions}`;
        params = searchColumns.map(() => `%${search}%`);
      }

      const countResult = await database.get(`SELECT COUNT(*) as count FROM ${table} ${whereClause}`, params);
      const total = countResult?.count || 0;

      const rows = await database.all(
        `SELECT * FROM ${table} ${whereClause} ORDER BY ${orderBy} ${orderDir} LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      res.json({
        table,
        data: rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (err) {
      res.status(500).json({ status: "error", message: err.message });
    }
  });

  // Get single row by primary key
  app.get("/api/admin/data/:table/:id", requireAuth, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const { table, id } = req.params;
      const allowed = ['users', 'workflows', 'sessions', 'execution_runs', 'schedules', 'kv_storage', 'user_settings', 'browser_commands'];
      if (!allowed.includes(table)) return res.status(400).json({ status: "error", message: "Invalid table" });

      const pkColumn = table === 'users' ? 'id' : 
                       table === 'workflows' ? 'id' :
                       table === 'sessions' ? 'id' :
                       table === 'execution_runs' ? 'id' :
                       table === 'schedules' ? 'id' :
                       table === 'kv_storage' ? 'user_id' : 'user_id';

      const row = await database.get(`SELECT * FROM ${table} WHERE ${pkColumn} = ?`, [id]);
      if (!row) return res.status(404).json({ status: "error", message: "Row not found" });
      
      res.json({ table, data: row });
    } catch (err) {
      res.status(500).json({ status: "error", message: err.message });
    }
  });

  // Execute raw SQL (read-only for safety)
  app.post("/api/admin/query", requireAuth, requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      
      const { sql, params = [] } = req.body;
      if (!sql || typeof sql !== 'string') {
        return res.status(400).json({ status: "error", message: "SQL query required" });
      }

      // Only allow SELECT queries for safety
      const trimmed = sql.trim().toUpperCase();
      if (!trimmed.startsWith('SELECT') && !trimmed.startsWith('PRAGMA') && !trimmed.startsWith('EXPLAIN')) {
        return res.status(403).json({ status: "error", message: "Only SELECT/PRAGMA/EXPLAIN queries allowed" });
      }

      const rows = await database.all(sql, params || []);
      res.json({ data: rows, rowCount: rows.length });
    } catch (err) {
      res.status(400).json({ status: "error", message: err.message });
    }
  });

  // Get database stats
  app.get("/api/admin/stats", requireAuth, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });

      const stats = {};
      const tables = ['users', 'workflows', 'sessions', 'execution_runs', 'schedules', 'kv_storage', 'user_settings', 'browser_commands'];
      
      for (const table of tables) {
        try {
          const count = await database.get(`SELECT COUNT(*) as count FROM ${table}`);
          stats[table] = count?.count || 0;
        } catch (err) {
          stats[table] = 0;
        }
      }

      // Database file size - D1 doesn't support PRAGMA page_count/page_size
      // Provide a fallback estimate based on table counts
      stats.databaseSizeBytes = 0;
      try {
        const dbSize = await database.get("PRAGMA page_count");
        const pageSize = await database.get("PRAGMA page_size");
        if (dbSize && pageSize) {
          stats.databaseSizeBytes = (dbSize.page_count || 0) * (pageSize.page_size || 4096);
        }
      } catch (err) {
        // PRAGMA not supported in D1, estimate size from table counts
        stats.databaseSizeBytes = 0;
      }

      res.json({ stats });
    } catch (err) {
      res.status(500).json({ status: "error", message: err.message });
    }
  });
}

export default { addAdminRoutes };
