/**
 * D1 Database Layer - Core utilities
 */

export function createD1Database(d1Binding) {
  if (!d1Binding) throw new Error("D1 binding (env.DB) is required");

  async function all(sql, params = []) {
    const stmt = d1Binding.prepare(sql);
    const result = await stmt.bind(...params).all();
    return result.results || [];
  }

  async function get(sql, params = []) {
    const stmt = d1Binding.prepare(sql);
    return await stmt.bind(...params).first() || null;
  }

  async function run(sql, params = []) {
    const stmt = d1Binding.prepare(sql);
    const result = await stmt.bind(...params).run();
    return {
      changes: result.meta?.changes ?? 0,
      lastInsertRowid: result.meta?.last_row_id ?? null,
      success: result.success,
    };
  }

  async function batch(statements) {
    const stmtObjects = statements.map(({ sql, params = [] }) => 
      d1Binding.prepare(sql).bind(...params)
    );
    return await d1Binding.batch(stmtObjects);
  }

  // Return core methods; other modules will be added below
  return { all, get, run, batch };
}

export default { createD1Database };