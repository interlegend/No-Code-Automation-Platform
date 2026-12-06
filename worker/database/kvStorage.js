export function createKVStorageModule(db) {
  return {
    async setStorageValue(userId, key, value) {
      if (!userId || !key) return null;
      const valueJson = JSON.stringify(value === undefined ? null : value);
      return db.run(
        `INSERT INTO kv_storage (user_id, key, value_json, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id, key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = CURRENT_TIMESTAMP`,
        [String(userId).trim(), String(key).trim(), valueJson]
      );
    },
    async getStorageValue(userId, key) {
      if (!userId || !key) return undefined;
      const row = await db.get(
        `SELECT value_json FROM kv_storage WHERE user_id = ? AND key = ?`,
        [String(userId).trim(), String(key).trim()]
      );
      if (!row) return undefined;
      try { return JSON.parse(row.value_json); } catch { return row.value_json; }
    },
    async deleteStorageValue(userId, key) {
      if (!userId || !key) return { changes: 0 };
      return db.run(
        `DELETE FROM kv_storage WHERE user_id = ? AND key = ?`,
        [String(userId).trim(), String(key).trim()]
      );
    },
    async getAllStorageValues(userId) {
      if (!userId) return [];
      const rows = await db.all(
        `SELECT key, value_json, created_at, updated_at
         FROM kv_storage WHERE user_id = ? ORDER BY updated_at DESC`,
        [String(userId).trim()]
      );
      return rows.map((r) => {
        let parsed;
        try { parsed = JSON.parse(r.value_json); } catch { parsed = r.value_json; }
        return { key: r.key, value: parsed, created_at: r.created_at, updated_at: r.updated_at };
      });
    },
  };
}