import db from "./database.js";

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const createUser = (id, email, passwordHash) => {
  const statement = db.prepare(`
    INSERT INTO users (id, email, password_hash)
    VALUES (?, ?, ?)
  `);

  return statement.run(id, normalizeEmail(email), passwordHash);
};

const getUserById = (id) => {
  return db
    .prepare(`
      SELECT id, email, created_at
      FROM users
      WHERE id = ?
    `)
    .get(id);
};

const getUserByEmail = (email) => {
  return db
    .prepare(`
      SELECT id, email, password_hash, created_at
      FROM users
      WHERE email = ?
    `)
    .get(normalizeEmail(email));
};

const getAllUsers = () => {
  return db
    .prepare(`
      SELECT id, email, created_at
      FROM users
    `)
    .all();
};

export { createUser, getUserById, getUserByEmail, getAllUsers, normalizeEmail };
