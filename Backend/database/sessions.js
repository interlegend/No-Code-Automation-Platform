import crypto from "node:crypto";
import db from "./database.js";

const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashSessionToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function deleteExpiredSessions(now = Date.now()) {
  return db
    .prepare(`
      DELETE FROM sessions
      WHERE expires_at <= ?
    `)
    .run(now);
}

function createSession(userId, ttlMs = DEFAULT_SESSION_TTL_MS) {
  const now = Date.now();
  deleteExpiredSessions(now);

  const id = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = now + ttlMs;

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(id, userId, tokenHash, expiresAt);

  return {
    sessionId: id,
    token,
    expiresAt,
  };
}

function getSessionByToken(token, now = Date.now()) {
  if (!token || typeof token !== "string") {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(`
      SELECT
        s.id AS session_id,
        s.expires_at AS expires_at,
        u.id AS user_id,
        u.email AS email,
        u.created_at AS user_created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash);

  if (!row) {
    return null;
  }

  if (row.expires_at <= now) {
    db.prepare(`DELETE FROM sessions WHERE id = ?`).run(row.session_id);
    return null;
  }

  return {
    sessionId: row.session_id,
    expiresAt: row.expires_at,
    user: {
      id: row.user_id,
      email: row.email,
      created_at: row.user_created_at,
    },
  };
}

function deleteSessionByToken(token) {
  if (!token || typeof token !== "string") {
    return { changes: 0 };
  }
  const tokenHash = hashSessionToken(token);
  return db
    .prepare(`
      DELETE FROM sessions
      WHERE token_hash = ?
    `)
    .run(tokenHash);
}

export {
  DEFAULT_SESSION_TTL_MS,
  createSession,
  getSessionByToken,
  deleteSessionByToken,
  deleteExpiredSessions,
};
