import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);
const databasePath = path.join(currentDirectory, "ncap.db");
const db = new Database(databasePath);
const test = db.prepare("SELECT 1 AS result").get();
console.log(test);

db.exec(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);`);

export default db;
