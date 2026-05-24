import type { Context, MiddlewareHandler } from "hono";
import { getConnInfo } from "hono/bun";
import { bindRequestContext, getLogger, serializeError } from "@/lib/logger";

// Top-level request middleware.
//
// Establishes per-request log context (request id, method, path, ip, user-agent)
// before any business logic runs, then logs request.start / request.end with
// duration and status. Adds an `x-request-id` response header for client-side
// correlation.
//
// Keeping this here means individual handlers never need to log "I started"
// or "I returned 200" — that's all automated.

// Resolves the client IP. Prefers x-forwarded-for / x-real-ip when present
// (set by an upstream proxy like nginx), otherwise falls back to the direct
// socket address from Bun's server.requestIP — which is what you want when
// hitting the server directly from localhost.
function clientIp(c: Context, req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real;
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";
  }
}

export const requestLogger: MiddlewareHandler = async (c, next) => {
  const req = c.req.raw;
  const url = new URL(req.url);
  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();

  bindRequestContext(req, {
    requestId,
    method: req.method,
    path: url.pathname,
    ip: clientIp(c, req),
    userAgent: req.headers.get("user-agent") ?? undefined,
  });

  const log = getLogger(req);
  const start = performance.now();
  log.info("request.start");

  try {
    await next();
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    log.error("request.unhandled", { durationMs, ...serializeError(err) });
    throw err;
  }

  const durationMs = Math.round((performance.now() - start) * 100) / 100;
  const status = c.res.status;
  const fields = { status, durationMs };
  if (status >= 500) log.error("request.end", fields);
  else if (status >= 400) log.warn("request.end", fields);
  else log.info("request.end", fields);

  c.res.headers.set("x-request-id", requestId);
};
