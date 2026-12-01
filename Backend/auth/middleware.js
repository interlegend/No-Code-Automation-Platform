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

function isHttpsRequest(req) {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return Boolean(req.secure || forwardedProto === "https");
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
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}

function requireSameOrigin(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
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
      const originHost = new URL(origin).host.toLowerCase();
      if (
        originHost === expectedHost ||
        (isLoopbackHost(originHost) && isLoopbackHost(expectedHost))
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
      const refererHost = new URL(referer).host.toLowerCase();
      if (
        refererHost === expectedHost ||
        (isLoopbackHost(refererHost) && isLoopbackHost(expectedHost))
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

function requireAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];

  if (!token) {
    return res.status(401).json({
      status: "error",
      message: "Authentication required",
    });
  }

  const session = getSessionByToken(token);
  if (!session) {
    clearSessionCookie(req, res);
    return res.status(401).json({
      status: "error",
      message: "Session expired or invalid",
    });
  }

  req.user = session.user;
  req.sessionId = session.sessionId;
  req.sessionToken = token;
  return next();
}

export {
  SESSION_COOKIE_NAME,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  requireSameOrigin,
  requireAuth,
};
