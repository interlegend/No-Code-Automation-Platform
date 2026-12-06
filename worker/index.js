/**
 * Worker Entry Point - Cloudflare Workers
 * Uses the worker app with D1 database (created once at module load)
 */
import { createWorkerApp } from "./app.js";

// Create the worker app ONCE at module load time
let workerAppPromise = null;

function getWorkerApp(env) {
  if (!workerAppPromise) {
    workerAppPromise = createWorkerApp(env);
  }
  return workerAppPromise;
}

export default {
  async fetch(request, env, ctx) {
    try {
      // Let [assets] binding handle static files first
      const url = new URL(request.url);
      if (url.pathname.startsWith("/assets/") ||
          url.pathname === "/" ||
          url.pathname.endsWith(".html") ||
          url.pathname.endsWith(".js") ||
          url.pathname.endsWith(".css") ||
          url.pathname.endsWith(".ico") ||
          url.pathname.endsWith(".png") ||
          url.pathname.endsWith(".svg") ||
          url.pathname.endsWith(".woff2")) {
        return env.ASSETS.fetch(request);
      }

      // Get or create the worker app (created once, reused)
      const { app } = await getWorkerApp(env);

      // Convert Web Fetch Request to Express-like Request
      const req = {
        method: request.method,
        url: url.pathname + url.search,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: {},
        cookies: {},
        body: null,
        ip: request.headers.get("cf-connecting-ip") || "unknown",
        secure: url.protocol === "https:",
        env,
        ctx,
        user: null,
      };
      request.headers.forEach((value, key) => { req.headers[key.toLowerCase()] = value; });
      const cookieHeader = request.headers.get("cookie") || "";
      req.cookies = cookieHeader.split(";").reduce((acc, cookie) => {
        const [key, ...rest] = cookie.split("=");
        if (key && rest.length) { acc[key.trim()] = rest.join("=").trim(); }
        return acc;
      }, {});

      if (["POST", "PUT", "PATCH"].includes(request.method) &&
          request.headers.get("content-type")?.includes("application/json")) {
        try { 
          const text = await request.text();
          // Strip UTF-8 BOM if present
          const cleanText = text.replace(/^\uFEFF/, '');
          const body = JSON.parse(cleanText);
          req.body = body;
        } catch (e) { 
          req.body = {}; 
        }
      } else { req.body = {}; }

      // Mock Express response
      let statusCode = 200;
      const responseHeaders = {};
      let responseBody = null;
      let responseEnded = false;
      let directResponse = null;
      let completeResponse;
      const responseFinished = new Promise((resolve) => { completeResponse = resolve; });

      const res = {
        statusCode: 200,
        getHeaderNames: () => Object.keys(responseHeaders),
        getHeader: (name) => responseHeaders[name.toLowerCase()],
        setHeader: (name, value) => { responseHeaders[name.toLowerCase()] = value; },
        removeHeader: (name) => { delete responseHeaders[name.toLowerCase()]; },
        status: function(code) { this.statusCode = code; return this; },
        json: function(data) {
          if (!responseEnded) { this.setHeader("content-type", "application/json"); responseBody = JSON.stringify(data); responseEnded = true; }
          completeResponse();
          return this;
        },
        send: function(data) { if (!responseEnded) { responseBody = data; responseEnded = true; } completeResponse(); return this; },
        sendFile: async function(path) {
          if (!responseEnded) {
            try {
              const assetRequest = new Request(new URL("/index.html", request.url));
              directResponse = await env.ASSETS.fetch(assetRequest);
            } catch {
              responseBody = "Not found";
              this.statusCode = 404;
              responseEnded = true;
            }
          }
          completeResponse();
          if (directResponse) return directResponse;
          return this;
        },
        end: function(data) { if (!responseEnded) { if (data !== undefined) responseBody = data; responseEnded = true; } completeResponse(); return this; },
      };

      await Promise.race([
        responseFinished,
        new Promise((resolve, reject) => {
          app(req, res, (err) => { if (err) reject(err); else resolve(); });
        }),
      ]);

      if (directResponse) return directResponse;

      const headers = new Headers();
      Object.entries(responseHeaders).forEach(([name, value]) => {
        headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
      });

      return new Response(responseBody, { status: res.statusCode, headers });

    } catch (error) {
      console.error("Worker error:", error);
      return new Response(JSON.stringify({ status: "error", message: error.message || "Internal server error" }), {
        status: 500, headers: { "content-type": "application/json" },
      });
    }
  },
};

// Local dev with wrangler
if (import.meta.url === `file://${process.argv[1]}`) {
  const { createWorkerApp } = await import("./app.js");
  const env = { DB: null }; // In local dev, DB binding would come from wrangler
  const { app } = await createWorkerApp(env);
  const PORT = Number(process.env.PORT) || 8787;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 NCAP Worker dev server running at http://0.0.0.0:${PORT}`);
  });
}