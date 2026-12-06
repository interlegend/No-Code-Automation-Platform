/**
 * D1 Database Index - Main entry point for Cloudflare Workers
 * Replaces Backend/database/database.js with async D1 operations
 * Usage: import { createDB } from "./index.js"; const db = createDB(env.DB);
 */

import { createD1Database } from "./d1Database.js";
import { createUsersModule } from "./users.js";
import { createSessionsModule } from "./sessions.js";
import { createWorkflowsModule } from "./workflows.js";
import { createKVStorageModule } from "./kvStorage.js";
import { createExecutionRunsModule } from "./executionRuns.js";
import { createUserSettingsModule } from "./userSettings.js";
import { createSchedulesModule } from "./schedules.js";
import { createBrowserCommandsModule } from "./browserCommands.js";

export function createDB(d1Binding) {
  if (!d1Binding) throw new Error("D1 binding (env.DB) is required");

  // Create core database interface
  const coreDB = createD1Database(d1Binding);

  // Create all modules
  const users = createUsersModule(coreDB);
  const sessions = createSessionsModule(coreDB);
  const workflows = createWorkflowsModule(coreDB);
  const kvStorage = createKVStorageModule(coreDB);
  const executionRuns = createExecutionRunsModule(coreDB);
  const userSettings = createUserSettingsModule(coreDB);
  const schedules = createSchedulesModule(coreDB);
  const browserCommands = createBrowserCommandsModule(coreDB);

  // Return unified database interface matching the original Backend/database.js API
  // All methods are now async
  return {
    // Core
    ...coreDB,
    // Users
    ...users,
    // Sessions
    ...sessions,
    // Workflows
    ...workflows,
    // KV Storage
    ...kvStorage,
    // Execution Runs
    ...executionRuns,
    // User Settings
    ...userSettings,
    // Schedules
    ...schedules,
    // Browser Commands
    ...browserCommands,
  };
}

export { createD1Database } from "./d1Database.js";
export { createUsersModule } from "./users.js";
export { createSessionsModule } from "./sessions.js";
export { createWorkflowsModule } from "./workflows.js";
export { createKVStorageModule } from "./kvStorage.js";
export { createExecutionRunsModule } from "./executionRuns.js";
export { createUserSettingsModule } from "./userSettings.js";
export { createSchedulesModule } from "./schedules.js";
export { createBrowserCommandsModule } from "./browserCommands.js";

export default { createDB };