import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import validateGraph from "./workflowValidator.js";
import executionEngine from "./executionEngine.js";
import {
  createBrowserCommand,
  getNextBrowserCommand,
  reportBrowserResult,
} from "./browserBridge.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const reactDistPath = path.resolve(__dirname, "../React/dist");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Middleware

app.use(cors());
app.use(express.json());

// Health check route

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "NCAP Backend is running!" });
});

app.post("/create-automation", async (req, res) => {
  const { nodes, edges } = req.body;
  try {
    await validateGraph(nodes, edges);
    res
      .status(200)
      .json({ status: "ok", message: "Graph Successfully validated" });
  } catch (err) {
    res.status(400).json({ status: "error", message: err.message });
  }
});

app.post("/run-automation", async (req, res) => {
  const { nodes, edges } = req.body;
  try {
    const result = await executionEngine(nodes, edges);
    res.status(200).json({
      status: "ok",
      message: "Graph Successfully executed",
      result: result,
    });
  } catch (err) {
    res.status(400).json({ status: "error", message: err.message });
  }
});

app.post("/browser/commands/:id/result", (req, res) => {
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
});

app.post("/browser/commands", (req, res) => {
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

app.get("/browser/commands/next", (req, res) => {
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

// Start listening

app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 NCAP server running at http://0.0.0.0:${PORT}`);
});
