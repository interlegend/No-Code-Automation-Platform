import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { initSchema } from "./schema.js";

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);
const databasePath = path.join(currentDirectory, "ncap.db");
const db = new Database(databasePath);
db.pragma("foreign_keys = ON");

initSchema(db);

export default db;

