import { getSessionByToken } from "../database/sessions.js";

const SESSION_COOKIE_NAME = "ncap_session";

function parseCookies(cookieHeader = "") {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return result;
  }
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    ) {
      return true;
    }
    if (parsed.protocol === "chrome-extension:") {
      return true;
    }
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname.endsWith(".run.app") ||
        parsed.hostname === "aistudio.google.com")
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isHttpsRequest(req) {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const origin = String(req.headers.origin || "").trim().toLowerCase();
  const referer = String(req.headers.referer || "").trim().toLowerCase();
  return Boolean(
    req.secure ||
      forwardedProto === "https" ||
      origin.startsWith("https://") ||
      referer.startsWith("https://"),
  );
}

function buildCookieAttributes(req, maxAgeSeconds) {
  const attrs = [
    `Path=/`,
    `HttpOnly`,
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    attrs.push("Secure", "SameSite=None", "Partitioned");
  } else {
    attrs.push("SameSite=Lax");
  }
  return attrs;
}

function setSessionCookie(req, res, token, maxAgeMs) {
  const maxAgeSeconds = Math.max(1, Math.floor(maxAgeMs / 1000));
  const attrs = buildCookieAttributes(req, maxAgeSeconds);
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; ${attrs.join("; ")}`,
  );
}

function clearSessionCookie(req, res) {
  const attrs = buildCookieAttributes(req, 0);
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; ${attrs.join("; ")}`,
  );
}

function isLoopbackHost(host = "") {
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(host);
}

function requireSameOrigin(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }

  // Bearer-authenticated requests (e.g. Chrome Extension worker) do not rely on ambient cookies
  if (req.authMethod === "bearer") {
    return next();
  }

  const customHeader = req.get("x-requested-with");
  const origin = req.get("origin");
  const referer = req.get("referer");
  const expectedHost = String(
    req.get("x-forwarded-host") || req.get("host") || "",
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (origin) {
    try {
      const originUrl = new URL(origin);
      const originHost = originUrl.host.toLowerCase();
      if (
        originHost === expectedHost ||
        (isLoopbackHost(originHost) && isLoopbackHost(expectedHost)) ||
        (isLoopbackHost(expectedHost) &&
          isAllowedOrigin(origin) &&
          customHeader === "NCAP")
      ) {
        return next();
      }
      return res.status(403).json({
        status: "error",
        message: "Cross-origin request blocked",
      });
    } catch {
      return res.status(403).json({
        status: "error",
        message: "Invalid request origin",
      });
    }
  }

  if (referer) {
    try {
      const refererUrl = new URL(referer);
      const refererHost = refererUrl.host.toLowerCase();
      if (
        refererHost === expectedHost ||
        (isLoopbackHost(refererHost) && isLoopbackHost(expectedHost)) ||
        (isLoopbackHost(expectedHost) &&
          isAllowedOrigin(refererUrl.origin) &&
          customHeader === "NCAP")
      ) {
        return next();
      }
      return res.status(403).json({
        status: "error",
        message: "Cross-origin request blocked",
      });
    } catch {
      return res.status(403).json({
        status: "error",
        message: "Invalid request referer",
      });
    }
  }

  if (customHeader === "NCAP") {
    return next();
  }

  // Non-browser clients sending cookie auth without Origin/Referer must include X-Requested-With
  if (req.headers.cookie) {
    return res.status(403).json({
      status: "error",
      message: "Missing origin verification header",
    });
  }

  return next();
}

function extractBearerToken(req) {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.toLowerCase().startsWith("bearer ")) return "";
  return authHeader.slice(7).trim();
}

function requireAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const bearerToken = extractBearerToken(req);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  const token = bearerToken || cookieToken;
  const authMethod = bearerToken ? "bearer" : "cookie";

  if (!token) {
    return res.status(401).json({
      status: "error",
      message: "Authentication required",
    });
  }

  const session = getSessionByToken(token);
  if (!session) {
    if (authMethod === "cookie") {
      clearSessionCookie(req, res);
    }
    return res.status(401).json({
      status: "error",
      message: "Session expired or invalid",
    });
  }

  req.user = session.user;
  req.sessionId = session.sessionId;
  req.sessionToken = token;
  req.authMethod = authMethod;
  return next();
}

export {
  SESSION_COOKIE_NAME,
  isAllowedOrigin,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  requireSameOrigin,
  requireAuth,
};
