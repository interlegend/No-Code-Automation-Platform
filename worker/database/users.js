import crypto from "node:crypto";

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

export function createUsersModule(db) {
  return {
    normalizeEmail,
    async createUser(id, email, passwordHash) {
      return db.run(
        `INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)`,
        [id, normalizeEmail(email), passwordHash]
      );
    },
    async getUserById(id) {
      return db.get(`SELECT id, email, created_at FROM users WHERE id = ?`, [id]);
    },
    async getUserByEmail(email) {
      return db.get(
        `SELECT id, email, password_hash, created_at FROM users WHERE email = ?`,
        [normalizeEmail(email)]
      );
    },
    async getAllUsers() {
      return db.all(`SELECT id, email, created_at FROM users`);
    },
  };
}