
import db from "./database.js";

const createUser = (id, email, passwordHash) => {
  const statement = db.prepare(`
    INSERT INTO users (id, email, password_hash)
    VALUES (?, ?, ?)
  `);

  return statement.run(id, email, passwordHash);
};

const getUserById = (id) => {
  return db.prepare(`
    SELECT id, email, created_at
    FROM users
    WHERE id = ?
  `).get(id);
};

const getAllUsers = () => {
  return db.prepare(`
    SELECT id, email, created_at
    FROM users
  `).all();
};

export { createUser, getUserById, getAllUsers };
