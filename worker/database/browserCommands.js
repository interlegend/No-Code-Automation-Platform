import { randomUUID } from "node:crypto";

function parseJson(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function createBrowserCommandsModule(db) {
  return {
    async createBrowserCommand(userId, action, payload = {}) {
      if (!userId) throw new Error("User is required to queue a browser command");
      if (typeof action !== "string" || !action.trim()) {
        throw new Error("Browser command action is required");
      }

      const now = Date.now();
      const command = {
        id: randomUUID(),
        action: action.trim(),
        payload,
        createdAt: new Date(now).toISOString(),
      };

      await db.run(`DELETE FROM browser_commands WHERE expires_at <= ?`, [now]);
      await db.run(
        `INSERT INTO browser_commands (id, user_id, action, payload_json, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
        [command.id, String(userId), command.action, JSON.stringify(payload), now + 120_000]
      );
      return command;
    },

    async claimNextBrowserCommand(userId) {
      if (!userId) return null;

      for (let attempt = 0; attempt < 5; attempt++) {
        const row = await db.get(
          `SELECT id, action, payload_json, created_at
           FROM browser_commands
           WHERE user_id = ? AND status = 'queued' AND expires_at > ?
           ORDER BY created_at, rowid
           LIMIT 1`,
          [String(userId), Date.now()]
        );
        if (!row) return null;

        const claimed = await db.run(
          `UPDATE browser_commands
           SET status = 'processing', claimed_at = CURRENT_TIMESTAMP
           WHERE id = ? AND user_id = ? AND status = 'queued'`,
          [row.id, String(userId)]
        );
        if (claimed.changes > 0) {
          return {
            id: row.id,
            action: row.action,
            payload: parseJson(row.payload_json) || {},
            createdAt: row.created_at,
          };
        }
      }

      return null;
    },

    async completeBrowserCommand(id, userId, report) {
      const status = report.status === "success" ? "completed" : "failed";
      const resultJson = JSON.stringify(report.result ?? null);
      const error = status === "failed" ? String(report.error || "Browser command failed") : null;
      return db.run(
        `UPDATE browser_commands
         SET status = ?, result_json = ?, error_message = ?, completed_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ? AND status = 'processing'`,
        [status, resultJson, error, String(id), String(userId)]
      );
    },

    async getBrowserCommand(id, userId) {
      const row = await db.get(
        `SELECT status, result_json, error_message
         FROM browser_commands WHERE id = ? AND user_id = ?`,
        [String(id), String(userId)]
      );
      if (!row) return null;
      return {
        status: row.status,
        result: parseJson(row.result_json),
        error: row.error_message,
      };
    },

    async failBrowserCommand(id, userId, error) {
      return db.run(
        `UPDATE browser_commands
         SET status = 'failed', error_message = ?, completed_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ? AND status IN ('queued', 'processing')`,
        [String(error), String(id), String(userId)]
      );
    },

    async deleteBrowserCommand(id, userId) {
      return db.run(
        `DELETE FROM browser_commands WHERE id = ? AND user_id = ?`,
        [String(id), String(userId)]
      );
    },
  };
}
