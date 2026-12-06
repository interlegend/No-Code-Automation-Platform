/**
 * D1 Database Wrapper for Cloudflare Workers
 * Replaces better-sqlite3 with async D1 operations
 * Usage: const db = createD1DB(env.DB);
 */

export function createD1DB(d1Binding) {
  if (!d1Binding) {
    throw new Error("D1 binding (env.DB) is required");
  }

  // Execute a query and return all rows
  async function all(sql, params = []) {
    const stmt = d1Binding.prepare(sql);
    const result = await stmt.bind(...params).all();
    return result.results || [];
  }

  // Execute a query and return first row
  async function get(sql, params = []) {
    const stmt = d1Binding.prepare(sql);
    const result = await stmt.bind(...params).first();
    return result || null;
  }

  // Execute a query (INSERT/UPDATE/DELETE) and return run info
  async function run(sql, params = []) {
    const stmt = d1Binding.prepare(sql);
    const result = await stmt.bind(...params).run();
    return {
      changes: result.meta?.changes ?? 0,
      lastInsertRowid: result.meta?.last_row_id ?? null,
      success: result.success,
    };
  }

  // Execute multiple statements in a transaction
  async function transaction(queries) {
    // D1 doesn't support explicit BEGIN/COMMIT in the same way
    // We'll execute sequentially for now
    const results = [];
    for (const { sql, params = [] } of queries) {
      results.push(await run(sql, params));
    }
    return results;
  }

  // Batch execute (for better performance)
  async function batch(statements) {
    const stmtObjects = statements.map(({ sql, params = [] }) => 
      d1Binding.prepare(sql).bind(...params)
    );
    const results = await d1Binding.batch(stmtObjects);
    return results.map(r => ({
      changes: r.meta?.changes ?? 0,
      lastInsertRowid: r.meta?.last_row_id ?? null,
      success: r.success,
    }));
  }

  // Initialize schema (run migrations)
  async function initSchema() {
    // This will be called with the migration SQL from migrations/0001_initial_schema.sql
    // For now, we'll just ensure the binding works
    await get("SELECT 1");
    return true;
  }

  return {
    all,
    get,
    run,
    transaction,
    batch,
    initSchema,
    // Expose the raw binding for advanced usage
    _binding: d1Binding,
  };
}

// Helper to run migration SQL
export async function runMigration(d1Binding, migrationSQL) {
  const statements = migrationSQL
    .split(";")
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith("--"));

  for (const stmt of statements) {
    try {
      await d1Binding.prepare(stmt).run();
    } catch (err) {
      // Ignore "already exists" errors for idempotent migrations
      if (!err.message?.includes("already exists") && !err.message?.includes("duplicate")) {
        console.warn("Migration warning:", err.message, "for statement:", stmt.slice(0, 100));
      }
    }
  }
}

export default { createD1DB, runMigration };