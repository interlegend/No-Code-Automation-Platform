import db from "./database.js";

const setStorageValue = (userId, key, value) => {
  if (!userId || !key) return null;
  const valueJson = JSON.stringify(value === undefined ? null : value);
  const stmt = db.prepare(`
    INSERT INTO kv_storage (user_id, key, value_json, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = CURRENT_TIMESTAMP
  `);
  return stmt.run(String(userId).trim(), String(key).trim(), valueJson);
};

const getStorageValue = (userId, key) => {
  if (!userId || !key) return undefined;
  const row = db
    .prepare(
      `
    SELECT value_json FROM kv_storage
    WHERE user_id = ? AND key = ?
  `,
    )
    .get(String(userId).trim(), String(key).trim());

  if (!row) return undefined;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return row.value_json;
  }
};

const deleteStorageValue = (userId, key) => {
  if (!userId || !key) return { changes: 0 };
  return db
    .prepare(
      `
    DELETE FROM kv_storage
    WHERE user_id = ? AND key = ?
  `,
    )
    .run(String(userId).trim(), String(key).trim());
};

const getAllStorageValues = (userId) => {
  if (!userId) return [];
  const rows = db
    .prepare(
      `
    SELECT key, value_json, created_at, updated_at
    FROM kv_storage
    WHERE user_id = ?
    ORDER BY updated_at DESC
  `,
    )
    .all(String(userId).trim());

  return rows.map((r) => {
    let parsed;
    try {
      parsed = JSON.parse(r.value_json);
    } catch {
      parsed = r.value_json;
    }
    return {
      key: r.key,
      value: parsed,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  });
};

export {
  setStorageValue,
  getStorageValue,
  deleteStorageValue,
  getAllStorageValues,
};
