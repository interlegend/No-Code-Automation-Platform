import crypto from "node:crypto";

function initSchema(targetDb) {
  if (!targetDb) return;
  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS workflows (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      nodes_json TEXT NOT NULL,
      edges_json TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (user_id)
      REFERENCES users(id)
      ON DELETE CASCADE
    );
  `);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (user_id)
      REFERENCES users(id)
      ON DELETE CASCADE
    );
  `);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS kv_storage (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value_json TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, key),
      FOREIGN KEY (user_id)
      REFERENCES users(id)
      ON DELETE CASCADE
    );
  `);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS execution_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      workflow_id TEXT,
      workflow_name TEXT,
      trigger_type TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL,
      error_message TEXT,
      execution_order_json TEXT,
      variables_json TEXT,
      node_outputs_json TEXT,
      duration_ms INTEGER,
      started_at TEXT DEFAULT CURRENT_TIMESTAMP,
      finished_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id)
      REFERENCES users(id)
      ON DELETE CASCADE,
      FOREIGN KEY (workflow_id)
      REFERENCES workflows(id)
      ON DELETE SET NULL
    );
  `);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY,
      telegram_bot_token TEXT DEFAULT '',
      telegram_chat_id TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id)
      REFERENCES users(id)
      ON DELETE CASCADE
    );
  `);

  targetDb.exec(`
    CREATE TABLE IF NOT EXISTS schedules (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      workflow_id TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      schedule_type TEXT NOT NULL DEFAULT 'interval',
      interval_minutes REAL NOT NULL DEFAULT 5,
      time_of_day TEXT DEFAULT '09:00',
      last_run_at TEXT,
      next_run_at TEXT,
      last_status TEXT,
      last_error TEXT,
      paused_reason TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE CASCADE,
      UNIQUE (user_id, workflow_id)
    );
  `);

  targetDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash
    ON sessions(token_hash);
  `);

  targetDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_workflows_user_id
    ON workflows(user_id);
  `);

  targetDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_kv_storage_user_key
    ON kv_storage(user_id, key);
  `);

  targetDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_execution_runs_user_started
    ON execution_runs(user_id, started_at DESC);
  `);

  targetDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_schedules_user_workflow
    ON schedules(user_id, workflow_id);
  `);

  // Seed default test user test@ncap.app / Password123!
  try {
    const salt = "ncap_test_salt";
    const derivedKey = crypto.scryptSync("Password123!", salt, 64).toString("hex");
    const testHash = `${salt}:${derivedKey}`;
    targetDb.prepare(`
      INSERT OR IGNORE INTO users (id, email, password_hash)
      VALUES (?, ?, ?)
    `).run("usr_test_default", "test@ncap.app", testHash);
  } catch (err) {
    console.warn("Could not seed test user:", err);
  }
}

export { initSchema };
export default initSchema;



