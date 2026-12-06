-- NCAP D1 Database Migration: Fix missing columns (Phase 2)
-- Run with: npx wrangler d1 execute ncap-db --remote --file=migrations/0002_fix_missing_columns.sql
-- NOTE: SQLite doesn't support ADD COLUMN IF NOT EXISTS, so columns that already exist will cause errors.
-- This is OK - it means the column is already present. Only missing columns will be added.

-- sessions table - ensure expires_at exists
ALTER TABLE sessions ADD COLUMN expires_at INTEGER DEFAULT 0;

-- execution_runs table - ensure all columns exist
ALTER TABLE execution_runs ADD COLUMN execution_order_json TEXT;
ALTER TABLE execution_runs ADD COLUMN variables_json TEXT;
ALTER TABLE execution_runs ADD COLUMN node_outputs_json TEXT;
ALTER TABLE execution_runs ADD COLUMN duration_ms INTEGER;
ALTER TABLE execution_runs ADD COLUMN started_at TEXT DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE execution_runs ADD COLUMN finished_at TEXT DEFAULT CURRENT_TIMESTAMP;

-- browser_commands table - ensure all columns exist
ALTER TABLE browser_commands ADD COLUMN command_type TEXT DEFAULT 'unknown';
ALTER TABLE browser_commands ADD COLUMN command_data TEXT DEFAULT '{}';
ALTER TABLE browser_commands ADD COLUMN status TEXT DEFAULT 'pending';
ALTER TABLE browser_commands ADD COLUMN result_data TEXT;
ALTER TABLE browser_commands ADD COLUMN created_at TEXT DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE browser_commands ADD COLUMN completed_at TEXT;

-- user_settings table - ensure all columns exist
ALTER TABLE user_settings ADD COLUMN telegram_bot_token TEXT DEFAULT '';
ALTER TABLE user_settings ADD COLUMN telegram_chat_id TEXT DEFAULT '';
ALTER TABLE user_settings ADD COLUMN updated_at TEXT DEFAULT CURRENT_TIMESTAMP;

-- schedules table - ensure all columns exist
ALTER TABLE schedules ADD COLUMN enabled INTEGER DEFAULT 1;
ALTER TABLE schedules ADD COLUMN schedule_type TEXT DEFAULT 'interval';
ALTER TABLE schedules ADD COLUMN interval_minutes REAL DEFAULT 5;
ALTER TABLE schedules ADD COLUMN time_of_day TEXT DEFAULT '09:00';
ALTER TABLE schedules ADD COLUMN last_run_at TEXT;
ALTER TABLE schedules ADD COLUMN next_run_at TEXT;
ALTER TABLE schedules ADD COLUMN last_status TEXT;
ALTER TABLE schedules ADD COLUMN last_error TEXT;
ALTER TABLE schedules ADD COLUMN paused_reason TEXT;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_browser_commands_user_status ON browser_commands(user_id, status);
CREATE INDEX IF NOT EXISTS idx_browser_commands_created ON browser_commands(created_at);
CREATE INDEX IF NOT EXISTS idx_schedules_next_run ON schedules(next_run_at);