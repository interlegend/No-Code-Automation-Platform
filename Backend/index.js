import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import validateGraph from "./workflowValidator.js";
import executionEngine from "./executionEngine.js";
import {
  createBrowserCommand,
  getNextBrowserCommand,
  reportBrowserResult,
} from "./browserBridge.js";
import { initSchema } from "./database/schema.js";
import db from "./database/database.js";
import {
  createUser,
  getUserByEmail,
  normalizeEmail,
} from "./database/users.js";
import {
  DEFAULT_SESSION_TTL_MS,
  createSession,
  deleteSessionByToken,
} from "./database/sessions.js";
import {
  createWorkflow,
  getWorkflow,
  getUserWorkflows,
  updateWorkflow,
  deleteWorkflow,
} from "./database/workflows.js";
import {
  getAllStorageValues,
  deleteStorageValue,
} from "./database/kvStorage.js";
import {
  createExecutionRun,
  getUserExecutionRuns,
  getExecutionRun,
  deleteExecutionRun,
} from "./database/executionRuns.js";
import {
  getUserNotificationSettings,
  getSanitizedNotificationSettings,
  upsertUserNotificationSettings,
} from "./database/userSettings.js";
import {
  isValidTelegramBotToken,
  sendTelegramMessage,
  detectTelegramChatId,
} from "./notifications/telegram.js";
import { hashPassword, verifyPassword } from "./auth/password.js";
import {
  SESSION_COOKIE_NAME,
  isAllowedOrigin,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  requireSameOrigin,
  requireAuth,
} from "./auth/middleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const reactDistPath = path.resolve(__dirname, "../React/dist");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createApp(options = {}) {
  initSchema(db);

  const sessionTtlMs =
    typeof options.sessionTtlMs === "number" && options.sessionTtlMs > 0
      ? options.sessionTtlMs
      : DEFAULT_SESSION_TTL_MS;

  const app = express();
  app.set("trust proxy", true);

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", message: "NCAP Backend is running!" });
  });

  // AUTHENTICATION ROUTES
  app.post("/api/auth/register", requireSameOrigin, async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = req.body?.password;

      if (!EMAIL_REGEX.test(email)) {
        return res.status(400).json({
          status: "error",
          message: "Please enter a valid email address",
        });
      }

      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({
          status: "error",
          message: "Password must be at least 8 characters long",
        });
      }

      const existing = getUserByEmail(email);
      if (existing) {
        return res.status(409).json({
          status: "error",
          message: "An account with this email already exists",
        });
      }

      const userId = randomUUID();
      const passwordHash = await hashPassword(password);
      createUser(userId, email, passwordHash);

      const session = createSession(userId, sessionTtlMs);
      setSessionCookie(req, res, session.token, sessionTtlMs);

      return res.status(201).json({
        status: "ok",
        user: {
          id: userId,
          email,
        },
      });
    } catch (err) {
      return res.status(500).json({
        status: "error",
        message: err.message || "Registration failed",
      });
    }
  });

  app.post("/api/auth/login", requireSameOrigin, async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = req.body?.password;

      if (!email || typeof password !== "string" || password.length === 0) {
        return res.status(400).json({
          status: "error",
          message: "Email and password are required",
        });
      }

      const user = getUserByEmail(email);
      const valid = user
        ? await verifyPassword(password, user.password_hash)
        : false;

      if (!user || !valid) {
        return res.status(401).json({
          status: "error",
          message: "Invalid email or password",
        });
      }

      const session = createSession(user.id, sessionTtlMs);
      setSessionCookie(req, res, session.token, sessionTtlMs);

      return res.status(200).json({
        status: "ok",
        user: {
          id: user.id,
          email: user.email,
        },
      });
    } catch (err) {
      return res.status(500).json({
        status: "error",
        message: err.message || "Login failed",
      });
    }
  });

  app.post("/api/auth/logout", requireSameOrigin, (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (token) {
      deleteSessionByToken(token);
    }
    clearSessionCookie(req, res);
    return res.status(200).json({
      status: "ok",
      message: "Logged out successfully",
    });
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    return res.status(200).json({
      status: "ok",
      user: req.user,
    });
  });

  // PROTECTED AUTOMATION EXECUTION ROUTES
  app.post(
    "/create-automation",
    requireAuth,
    requireSameOrigin,
    async (req, res) => {
      const { nodes, edges } = req.body;
      try {
        await validateGraph(nodes, edges);
        res
          .status(200)
          .json({ status: "ok", message: "Graph Successfully validated" });
      } catch (err) {
        res.status(400).json({ status: "error", message: err.message });
      }
    },
  );

  app.post(
    "/run-automation",
    requireAuth,
    requireSameOrigin,
    async (req, res) => {
      const { nodes, edges, workflowId: rawWorkflowId, workflowName: rawWorkflowName } =
        req.body || {};
      const startedMs = Date.now();
      const startedAt = new Date(startedMs).toISOString();
      const runId = randomUUID();

      let verifiedWorkflowId = null;
      let resolvedWorkflowName =
        typeof rawWorkflowName === "string" && rawWorkflowName.trim()
          ? rawWorkflowName.trim()
          : "Untitled Automation";

      if (typeof rawWorkflowId === "string" && rawWorkflowId.trim()) {
        const ownedWorkflow = getWorkflow(rawWorkflowId.trim(), req.user.id);
        if (ownedWorkflow) {
          verifiedWorkflowId = ownedWorkflow.id;
          if (!rawWorkflowName || !String(rawWorkflowName).trim()) {
            resolvedWorkflowName = ownedWorkflow.name;
          }
        }
      }

      try {
        const result = await executionEngine(nodes, edges, {
          userId: req.user.id,
          sendTelegram: options.sendTelegram,
        });
        const finishedMs = Date.now();

        try {
          createExecutionRun({
            id: runId,
            userId: req.user.id,
            workflowId: verifiedWorkflowId,
            workflowName: resolvedWorkflowName,
            triggerType: "manual",
            status: "success",
            executionOrder: result.executionOrder,
            variables: result.variables,
            nodeOutputs: result.nodeOutputs,
            durationMs: finishedMs - startedMs,
            startedAt,
            finishedAt: new Date(finishedMs).toISOString(),
          });
        } catch (logErr) {
          console.warn("Could not record execution run:", logErr);
        }

        res.status(200).json({
          status: "ok",
          message: "Graph Successfully executed",
          runId,
          result: result,
        });
      } catch (err) {
        const finishedMs = Date.now();
        try {
          createExecutionRun({
            id: runId,
            userId: req.user.id,
            workflowId: verifiedWorkflowId,
            workflowName: resolvedWorkflowName,
            triggerType: "manual",
            status: "error",
            errorMessage: err?.message || "Workflow failed",
            executionOrder: [],
            variables: {},
            nodeOutputs: {},
            durationMs: finishedMs - startedMs,
            startedAt,
            finishedAt: new Date(finishedMs).toISOString(),
          });
        } catch (logErr) {
          console.warn("Could not record failed execution run:", logErr);
        }

        res.status(400).json({
          status: "error",
          message: err.message,
          runId,
        });
      }
    },
  );

  // PROTECTED WORKFLOW PERSISTENCE ROUTES (IDENTITY DERIVED EXCLUSIVELY FROM req.user.id)
  app.post(
    "/api/workflows",
    requireAuth,
    requireSameOrigin,
    async (req, res) => {
      try {
        const { name, nodes, edges } = req.body;
        const userId = req.user.id;

        if (
          typeof name !== "string" ||
          !name.trim() ||
          !Array.isArray(nodes) ||
          !Array.isArray(edges)
        ) {
          return res.status(400).json({
            status: "error",
            message: "Missing or invalid workflow data",
          });
        }

        await validateGraph(nodes, edges);

        const id = randomUUID();
        createWorkflow(id, userId, name.trim(), nodes, edges);

        res.status(201).json({
          status: "ok",
          message: "Workflow saved successfully",
          workflowId: id,
        });
      } catch (err) {
        res.status(400).json({
          status: "error",
          message: err.message,
        });
      }
    },
  );

  app.get("/api/workflows", requireAuth, (req, res) => {
    try {
      const workflows = getUserWorkflows(req.user.id);
      res.status(200).json({
        status: "ok",
        workflows,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  app.get("/api/workflows/:id", requireAuth, (req, res) => {
    try {
      const workflow = getWorkflow(req.params.id, req.user.id);

      if (!workflow) {
        return res.status(404).json({
          status: "error",
          message: "Workflow not found",
        });
      }

      res.status(200).json({
        status: "ok",
        workflow,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  app.put(
    "/api/workflows/:id",
    requireAuth,
    requireSameOrigin,
    async (req, res) => {
      try {
        const { name, nodes, edges } = req.body;
        const { id } = req.params;
        const userId = req.user.id;

        if (
          typeof name !== "string" ||
          !name.trim() ||
          !Array.isArray(nodes) ||
          !Array.isArray(edges)
        ) {
          return res.status(400).json({
            status: "error",
            message: "Missing or invalid workflow data",
          });
        }

        await validateGraph(nodes, edges);

        const result = updateWorkflow(id, userId, name.trim(), nodes, edges);

        if (result.changes === 0) {
          return res.status(404).json({
            status: "error",
            message: "Workflow not found",
          });
        }

        res.status(200).json({
          status: "ok",
          message: "Workflow updated successfully",
        });
      } catch (err) {
        res.status(400).json({
          status: "error",
          message: err.message,
        });
      }
    },
  );

  app.delete(
    "/api/workflows/:id",
    requireAuth,
    requireSameOrigin,
    (req, res) => {
      try {
        const result = deleteWorkflow(req.params.id, req.user.id);

        if (result.changes === 0) {
          return res.status(404).json({
            status: "error",
            message: "Workflow not found",
          });
        }

        res.status(200).json({
          status: "ok",
          message: "Workflow deleted successfully",
        });
      } catch (err) {
        res.status(500).json({
          status: "error",
          message: err.message,
        });
      }
    },
  );

  // PROTECTED USER-SCOPED PERSISTENT STORAGE ROUTES
  app.get("/api/storage", requireAuth, (req, res) => {
    try {
      const items = getAllStorageValues(req.user.id);
      res.status(200).json({
        status: "ok",
        items,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  app.delete(
    "/api/storage/:key",
    requireAuth,
    requireSameOrigin,
    (req, res) => {
      try {
        const result = deleteStorageValue(req.user.id, req.params.key);
        res.status(200).json({
          status: "ok",
          message: `Storage key "${req.params.key}" deleted`,
          changes: result.changes,
        });
      } catch (err) {
        res.status(500).json({
          status: "error",
          message: err.message,
        });
      }
    },
  );

  // PROTECTED USER-SCOPED EXECUTION HISTORY ROUTES
  app.get("/api/runs", requireAuth, (req, res) => {
    try {
      const workflowId =
        typeof req.query.workflowId === "string" && req.query.workflowId.trim()
          ? req.query.workflowId.trim()
          : null;
      const limit = Number(req.query.limit) || 30;
      const runs = getUserExecutionRuns(req.user.id, { limit, workflowId });
      res.status(200).json({
        status: "ok",
        runs,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  app.get("/api/runs/:id", requireAuth, (req, res) => {
    try {
      const run = getExecutionRun(req.params.id, req.user.id);
      if (!run) {
        return res.status(404).json({
          status: "error",
          message: "Execution run not found",
        });
      }
      res.status(200).json({
        status: "ok",
        run,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  app.delete("/api/runs/:id", requireAuth, requireSameOrigin, (req, res) => {
    try {
      const result = deleteExecutionRun(req.params.id, req.user.id);
      if (result.changes === 0) {
        return res.status(404).json({
          status: "error",
          message: "Execution run not found",
        });
      }
      res.status(200).json({
        status: "ok",
        message: "Execution run deleted",
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  // PROTECTED USER-SCOPED NOTIFICATION SETTINGS ROUTES (NEVER RETURNS RAW BOT TOKEN)
  app.get("/api/settings/notifications", requireAuth, (req, res) => {
    try {
      const settings = getSanitizedNotificationSettings(req.user.id);
      res.status(200).json({
        status: "ok",
        settings,
      });
    } catch (err) {
      res.status(500).json({
        status: "error",
        message: err.message,
      });
    }
  });

  app.put(
    "/api/settings/notifications",
    requireAuth,
    requireSameOrigin,
    (req, res) => {
      try {
        const { telegramBotToken, telegramChatId, clearToken } = req.body || {};

        if (
          !clearToken &&
          typeof telegramBotToken === "string" &&
          telegramBotToken.trim() !== "" &&
          !isValidTelegramBotToken(telegramBotToken)
        ) {
          return res.status(400).json({
            status: "error",
            message:
              "Invalid Telegram Bot Token format. Expected format from @BotFather (e.g. 123456789:ABCdef...).",
          });
        }

        const settings = upsertUserNotificationSettings(req.user.id, {
          telegramBotToken:
            typeof telegramBotToken === "string" ? telegramBotToken : undefined,
          telegramChatId:
            typeof telegramChatId === "string" ? telegramChatId : undefined,
          clearToken: Boolean(clearToken),
        });

        res.status(200).json({
          status: "ok",
          message: "Notification settings saved",
          settings,
        });
      } catch (err) {
        res.status(500).json({
          status: "error",
          message: err.message,
        });
      }
    },
  );

  app.post(
    "/api/settings/notifications/test",
    requireAuth,
    requireSameOrigin,
    async (req, res) => {
      try {
        const saved = getUserNotificationSettings(req.user.id);
        const bodyToken =
          typeof req.body?.telegramBotToken === "string"
            ? req.body.telegramBotToken.trim()
            : "";
        const bodyChatId =
          typeof req.body?.telegramChatId === "string"
            ? req.body.telegramChatId.trim()
            : "";

        const botToken =
          bodyToken ||
          saved.telegramBotToken ||
          (process.env.TELEGRAM_BOT_TOKEN || "").trim();
        const chatId =
          bodyChatId ||
          saved.telegramChatId ||
          (process.env.TELEGRAM_CHAT_ID || "").trim();

        const sender = options.sendTelegram || sendTelegramMessage;
        const delivery = await sender({
          botToken,
          chatId,
          text: "✅ NCAP test notification: Your Telegram Bot connection is working!",
          parseMode: "Plain Text",
        });

        res.status(200).json({
          status: "ok",
          message: "Test notification sent to Telegram",
          delivery,
        });
      } catch (err) {
        res.status(400).json({
          status: "error",
          message: err.message || "Failed to send test notification",
        });
      }
    },
  );

  app.post(
    "/api/settings/notifications/detect-chat",
    requireAuth,
    requireSameOrigin,
    async (req, res) => {
      try {
        const saved = getUserNotificationSettings(req.user.id);
        const bodyToken =
          typeof req.body?.telegramBotToken === "string"
            ? req.body.telegramBotToken.trim()
            : "";
        const botToken =
          bodyToken ||
          saved.telegramBotToken ||
          (process.env.TELEGRAM_BOT_TOKEN || "").trim();

        const detector = options.detectTelegramChat || detectTelegramChatId;
        const detected = await detector({ botToken });

        res.status(200).json({
          status: "ok",
          ...detected,
        });
      } catch (err) {
        res.status(400).json({
          status: "error",
          message: err.message || "Could not detect Telegram Chat ID",
        });
      }
    },
  );

  // PROTECTED BROWSER COMMAND QUEUE ROUTES
  app.post(
    "/browser/commands/:id/result",
    requireAuth,
    requireSameOrigin,
    (req, res) => {
      const id = req.params.id;
      const report = req.body;

      const acknowledged = reportBrowserResult(id, report);

      if (!acknowledged) {
        return res.status(404).json({
          status: "error",
          message: "No matching pending command",
        });
      }

      res.status(200).json({
        status: "success",
        message: "Command acknowledged",
      });
    },
  );

  app.post("/browser/commands", requireAuth, requireSameOrigin, (req, res) => {
    try {
      const action = req.body.action;
      const payload = req.body.payload;
      const command = createBrowserCommand(action, payload);
      console.log("COMMAND ADDED TO QUEUE:", command);

      res
        .status(200)
        .json({ message: "successfully created command", command: command });
    } catch (err) {
      res.status(400).json({ status: "error", message: err.message });
    }
  });

  app.get("/browser/commands/next", requireAuth, (req, res) => {
    const command = getNextBrowserCommand();

    res.status(200).json({
      message: command
        ? "command retrieved successfully"
        : "all commands are over",
      command: command,
    });
  });

  // Serve React frontend static build
  app.use(express.static(reactDistPath));

  // SPA fallback for client-side routes
  app.use((req, res, next) => {
    if (req.method === "GET") {
      return res.sendFile(path.join(reactDistPath, "index.html"));
    }
    next();
  });

  return app;
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectEntry) {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 NCAP server running at http://0.0.0.0:${PORT}`);
  });
}

export { createApp };
