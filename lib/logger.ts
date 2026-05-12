// Structured logger.
//
// Design goals:
//   1. Business logic doesn't import or call this directly in the hot path.
//      Request lifecycle, auth, validation, and error logging all happen
//      inside middleware / createHandler so individual handlers stay clean.
//   2. Every log line carries the same per-request context (request id,
//      method, path, user) without callers having to thread it through.
//      Context is bound to the Request object via a WeakMap.
//   3. One line of JSON per event (NDJSON) for production. Pretty-printed
//      for local dev. Either way, the shape is stable and machine-parseable.

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogContext = Record<string, unknown>;

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const envLevel = (process.env.LOG_LEVEL ?? "info").toLowerCase() as LogLevel;
const MIN_LEVEL = LEVEL_ORDER[envLevel] ?? LEVEL_ORDER.info;
// Pretty mode: human-readable colored output. Opt out with LOG_PRETTY=0 for
// production-style NDJSON. Defaults to pretty whenever NODE_ENV isn't
// "production" (covers "dev", "development", "test", unset, etc.).
const PRETTY = process.env.LOG_PRETTY === "0"
  ? false
  : process.env.LOG_PRETTY === "1" || process.env.NODE_ENV !== "production";

const COLOR: Record<LogLevel, string> = {
  debug: "\x1b[90m", // gray
  info: "\x1b[36m", // cyan
  warn: "\x1b[33m", // yellow
  error: "\x1b[31m", // red
};
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

// Pretty-formatter helpers. Stack traces and error messages get pulled out and
// rendered as their own indented block so they stay legible instead of being
// crushed into a single JSON string with escaped newlines.
function formatPretty(level: LogLevel, event: string, context: LogContext): string {
  const timestamp = new Date().toISOString();
  const head = `${COLOR[level]}${level.toUpperCase().padEnd(5)}${RESET}`;
  const tag = `${BOLD}${event}${RESET}`;

  const { errorName, errorMessage, stack, ...rest } = context as {
    errorName?: unknown;
    errorMessage?: unknown;
    stack?: unknown;
    [k: string]: unknown;
  };

  let line = `${DIM}${timestamp}${RESET} ${head} ${tag}`;
  if (Object.keys(rest).length) {
    const indented = JSON.stringify(rest, null, 2)
      .split("\n")
      .map((l) => "  " + l)
      .join("\n");
    line += `\n${indented}`;
  }

  if (typeof errorMessage === "string") {
    const name = typeof errorName === "string" ? errorName : "Error";
    line += `\n  ${COLOR.error}${name}:${RESET} ${errorMessage}`;
  }
  if (typeof stack === "string") {
    // Drop the "Error: msg" first line of stack (we already printed it above)
    const frames = stack.split("\n").slice(1);
    for (const frame of frames) line += `\n  ${DIM}${frame.trim()}${RESET}`;
  }
  return line;
}

function format(level: LogLevel, event: string, context: LogContext): string {
  if (!PRETTY) {
    return JSON.stringify({ timestamp: new Date().toISOString(), level, event, ...context });
  }
  return formatPretty(level, event, context);
}

function emit(level: LogLevel, event: string, context: LogContext): void {
  if (LEVEL_ORDER[level] < MIN_LEVEL) return;
  const line = format(level, event, context);
  if (level === "error" || level === "warn") {
    process.stderr.write(line + "\n");
  } else {
    process.stdout.write(line + "\n");
  }
}

export class Logger {
  constructor(private readonly context: LogContext = {}) {}

  child(extra: LogContext): Logger {
    return new Logger({ ...this.context, ...extra });
  }

  debug(event: string, data?: LogContext): void {
    emit("debug", event, { ...this.context, ...data });
  }
  info(event: string, data?: LogContext): void {
    emit("info", event, { ...this.context, ...data });
  }
  warn(event: string, data?: LogContext): void {
    emit("warn", event, { ...this.context, ...data });
  }
  error(event: string, data?: LogContext): void {
    emit("error", event, { ...this.context, ...data });
  }
}

export const logger = new Logger();

// Per-request logger storage. Keyed by Request so handlers, middleware, and
// the Hono entrypoint all converge on the same context without an explicit
// parameter.
const requestLoggers = new WeakMap<Request, Logger>();

export function bindRequestContext(req: Request, extra: LogContext): Logger {
  const existing = requestLoggers.get(req) ?? logger;
  const next = existing.child(extra);
  requestLoggers.set(req, next);
  return next;
}

export function getLogger(req?: Request): Logger {
  if (!req) return logger;
  return requestLoggers.get(req) ?? logger;
}

// Coerce an unknown error into a serializable shape. Always pair with
// `error` log calls so stack traces survive JSON.stringify.
export function serializeError(err: unknown): LogContext {
  if (err instanceof Error) {
    return { errorName: err.name, errorMessage: err.message, stack: err.stack };
  }
  return { errorMessage: String(err) };
}
