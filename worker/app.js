/**
 * Worker App - Cloudflare Workers compatible Express app (Part 1: Core + Auth)
 */
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { createDB } from "./database/index.js";
import { createRequireAuth, SESSION_COOKIE_NAME, isAllowedOrigin, parseCookies, setSessionCookie, clearSessionCookie, requireSameOrigin } from "./auth/middleware.js";
import { hashPassword, verifyPassword } from "./auth/password.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createWorkerApp(env) {
  async function getDB(requestEnv = env) {
    try {
      return createDB(requestEnv?.DB);
    } catch (err) {
      console.warn("Database initialization failed, running without DB:", err.message);
      return null;
    }
  }

  const requireAuth = async (req, res, next) => {
    const database = await getDB(req.env);
    if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
    return createRequireAuth(database)(req, res, next);
  };

  const sessionTtlMs = 7 * 24 * 60 * 60 * 1000;
  const activeWorkflowLocks = new Set();

  const app = express();
  app.set("trust proxy", true);

  app.use(cors({ origin(origin, callback) { if (isAllowedOrigin(origin)) return callback(null, true); return callback(null, false); }, credentials: true }));
  
  // Custom JSON parser for Cloudflare Workers
  app.use((req, res, next) => {
    if (req.body !== undefined) return next();
    if (req.headers["content-type"]?.includes("application/json")) {
      let body = "";
      req.on("data", chunk => { body += chunk; });
      req.on("end", () => {
        try { req.body = body ? JSON.parse(body) : {}; } catch { req.body = {}; }
        next();
      });
    } else {
      next();
    }
  });

  app.get("/api/health", async (req, res) => {
    const database = await getDB(req.env);
    return res.json({ status: "ok", message: "NCAP Worker is running!", dbReady: !!database });
  });

  // AUTH ROUTES
  app.post("/api/auth/register", requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const email = (req.body?.email || "").trim().toLowerCase();
      const password = req.body?.password;
      if (!EMAIL_REGEX.test(email)) return res.status(400).json({ status: "error", message: "Please enter a valid email address" });
      if (typeof password !== "string" || password.length < 8) return res.status(400).json({ status: "error", message: "Password must be at least 8 characters long" });
      const existing = await database.getUserByEmail(email);
      if (existing) return res.status(409).json({ status: "error", message: "An account with this email already exists" });
      const userId = randomUUID();
      const passwordHash = await hashPassword(password);
      await database.createUser(userId, email, passwordHash);
      const session = await database.createSession(userId, sessionTtlMs);
      setSessionCookie(req, res, session.token, sessionTtlMs);
      return res.status(201).json({ status: "ok", user: { id: userId, email } });
    } catch (err) { return res.status(500).json({ status: "error", message: err.message || "Registration failed" }); }
  });

  app.post("/api/auth/login", requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const email = (req.body?.email || "").trim().toLowerCase();
      const password = req.body?.password;
      if (!email || typeof password !== "string" || password.length === 0) return res.status(400).json({ status: "error", message: "Email and password are required" });
      const user = await database.getUserByEmail(email);
      const valid = user ? await verifyPassword(password, user.password_hash) : false;
      if (!user || !valid) return res.status(401).json({ status: "error", message: "Invalid email or password" });
      const session = await database.createSession(user.id, sessionTtlMs);
      setSessionCookie(req, res, session.token, sessionTtlMs);
      return res.status(200).json({ status: "ok", user: { id: user.id, email: user.email } });
    } catch (err) { return res.status(500).json({ status: "error", message: err.message || "Login failed" }); }
  });

  app.post("/api/auth/logout", requireSameOrigin, async (req, res) => {
    const database = await getDB(req.env);
    if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
    const cookies = parseCookies(req.headers?.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (token) await database.deleteSessionByToken(token);
    clearSessionCookie(req, res);
    return res.status(200).json({ status: "ok", message: "Logged out successfully" });
  });

  app.get("/api/auth/me", requireAuth, (req, res) => res.status(200).json({ status: "ok", user: req.user }));

  app.post("/api/auth/extension-token", requireAuth, requireSameOrigin, async (req, res) => {
    try {
      const database = await getDB(req.env);
      if (!database) return res.status(503).json({ status: "error", message: "Database not available" });
      const extensionTtlMs = Math.max(sessionTtlMs, 30 * 24 * 60 * 60 * 1000);
      const session = await database.createSession(req.user.id, extensionTtlMs);
      return res.status(200).json({ status: "ok", token: session.token, expiresAt: session.expiresAt });
    } catch (err) { return res.status(500).json({ status: "error", message: err.message || "Could not create extension token" }); }
  });

  // Add all route modules
  const { addAllRoutes } = await import("./routes/index.js");
  addAllRoutes({ app, getDB, activeWorkflowLocks, requireAuth, requireSameOrigin });

  // Keep the SPA fallback last so registered API routes take precedence.
  app.use((req, res) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) {
      return res.status(404).json({ status: "error", message: "API endpoint not found" });
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return res.status(404).send("Not found");
    }

    if (/\.[^/]+$/.test(req.path)) {
      return res.status(404).send("Not found");
    }

    return res.sendFile("/index.html");
  });

  return { app, getDB };
}

export default { createWorkerApp };