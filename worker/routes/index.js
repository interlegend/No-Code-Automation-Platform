import { addAutomationRoutes } from "./automation.js";
import { addWorkflowRoutes } from "./workflows.js";
import { addStorageRoutes } from "./storage.js";
import { addExecutionRoutes } from "./executionRuns.js";
import { addNotificationRoutes } from "./notifications.js";
import { addScheduleRoutes } from "./schedules.js";
import { addScheduleRunRoute } from "./scheduleRun.js";
import { addBrowserRoutes } from "./browser.js";
import { addAdminRoutes } from "./admin.js";

export function addAllRoutes({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin }) {
  addAutomationRoutes({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin });
  addWorkflowRoutes({ app, getDB, requireAuth, requireSameOrigin });
  addStorageRoutes({ app, getDB, requireAuth, requireSameOrigin });
  addExecutionRoutes({ app, getDB, requireAuth, requireSameOrigin });
  addNotificationRoutes({ app, getDB, requireAuth, requireSameOrigin });
  addScheduleRoutes({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin });
  addScheduleRunRoute({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin });
  addBrowserRoutes({ app, getDB, requireAuth, requireSameOrigin });
  addAdminRoutes({ app, getDB, requireAuth, requireSameOrigin });
}