import crypto from "node:crypto";

const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashSessionToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function createSessionsModule(db) {
  return {
    DEFAULT_SESSION_TTL_MS,
    async deleteExpiredSessions(now = Date.now()) {
      return db.run(`DELETE FROM sessions WHERE expires_at <= ?`, [now]);
    },
    async createSession(userId, ttlMs = DEFAULT_SESSION_TTL_MS) {
      const now = Date.now();
      await this.deleteExpiredSessions(now);

      const id = crypto.randomUUID();
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashSessionToken(token);
      const expiresAt = now + ttlMs;

      await db.run(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
        [id, userId, tokenHash, expiresAt]
      );

      return { sessionId: id, token, expiresAt };
    },
    async getSessionByToken(token, now = Date.now()) {
      if (!token || typeof token !== "string") return null;

      const tokenHash = hashSessionToken(token);
      const row = await db.get(
        `SELECT s.id AS session_id, s.expires_at AS expires_at,
                u.id AS user_id, u.email AS email, u.created_at AS user_created_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
        [tokenHash]
      );

      if (!row) return null;
      if (row.expires_at <= now) {
        await db.run(`DELETE FROM sessions WHERE id = ?`, [row.session_id]);
        return null;
      }

      return {
        sessionId: row.session_id,
        expiresAt: row.expires_at,
        user: { id: row.user_id, email: row.email, created_at: row.user_created_at },
      };
    },
    async deleteSessionByToken(token) {
      if (!token || typeof token !== "string") return { changes: 0 };
      const tokenHash = hashSessionToken(token);
      return db.run(`DELETE FROM sessions WHERE token_hash = ?`, [tokenHash]);
    },
  };
}