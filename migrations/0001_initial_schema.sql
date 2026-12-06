-- NCAP D1 Database Migration: Initial Schema
-- Run with: npx wrangler d1 execute ncap-db --local --file=migrations/0001_initial_schema.sql
-- Run remote: npx wrangler d1 execute ncap-db --remote --file=migrations/0001_initial_schema.sql

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Workflows table
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  nodes_json TEXT NOT NULL,
  edges_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Key-Value Storage table
CREATE TABLE IF NOT EXISTS kv_storage (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Execution Runs table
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
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE SET NULL
);

-- User Settings table
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  telegram_bot_token TEXT DEFAULT '',
  telegram_chat_id TEXT DEFAULT '',
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Schedules table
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

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_workflows_user_id ON workflows(user_id);
CREATE INDEX IF NOT EXISTS idx_kv_storage_user_key ON kv_storage(user_id, key);
CREATE INDEX IF NOT EXISTS idx_execution_runs_user_started ON execution_runs(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_schedules_user_workflow ON schedules(user_id, workflow_id);

-- Browser Commands table (for browser automation queue)
CREATE TABLE IF NOT EXISTS browser_commands (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  expires_at INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  result_data TEXT,
  result_json TEXT,
  error_message TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT,
  command_type TEXT,
  command_data TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_browser_commands_user_status ON browser_commands(user_id, status);
CREATE INDEX IF NOT EXISTS idx_browser_commands_created ON browser_commands(created_at);

-- Seed default test user: test@ncap.app / Password123!
-- Password hash generated with: scrypt("Password123!", "ncap_test_salt", 64).toString("hex")
-- Result: ncap_test_salt:c488c6e553d76a9d9b27a6fbf991094f8c5bae448098920e94b42736e9fcfc6ace5698976f9b0d53b384c88cbc03eb4aab0a8aa3dee5570672119e11d32cfd22
INSERT OR IGNORE INTO users (id, email, password_hash)
VALUES (
  'usr_test_default',
  'test@ncap.app',
  'ncap_test_salt:c488c6e553d76a9d9b27a6fbf991094f8c5bae448098920e94b42736e9fcfc6ace5698976f9b0d53b384c88cbc03eb4aab0a8aa3dee5570672119e11d32cfd22'
);