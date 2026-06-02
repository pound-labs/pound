import { z } from "zod";
import { getLogger, serializeError } from "./logger";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

type HttpMethod = "GET" | "POST";
type HandlerResult = string | object | Response;
type HandlerFn<T> = (data: T, req: Request) => Promise<HandlerResult>;
export type Middleware = (req: Request) => Promise<void>;

const badRequest = (msg: string) =>
  new Response(`# 400 — Bad Request\n\n${msg}\n`, {
    status: 400,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });

function formatResponse(result: HandlerResult): Response {
  if (result instanceof Response) return result;
  return typeof result === "string"
    ? new Response(result, { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } })
    : new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
}

function errorResponse(err: unknown, req: Request): Response {
  if (err instanceof HttpError) {
    // 4xx is an expected, client-caused failure — warn. 5xx is ours — error.
    const log = getLogger(req);
    const fields = { status: err.status, message: err.message };
    if (err.status >= 500) log.error("http.error", fields);
    else log.warn("http.error", fields);
    return new Response(`# ${err.status} — ${err.message}\n`, {
      status: err.status,
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }
  getLogger(req).error("handler.unhandled", serializeError(err));
  return new Response("Internal Server Error", { status: 500 });
}

export function createHandler<T>({
  method,
  schema,
  parseInput,
  middleware = [],
  handle,
}: {
  method: HttpMethod;
  schema: z.ZodType<T>;
  parseInput: (req: Request) => unknown | Promise<unknown>;
  middleware?: Middleware[];
  handle: HandlerFn<T>;
}): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    if (req.method !== method) return new Response("Method Not Allowed", { status: 405 });

    for (const mw of middleware) {
      try {
        await mw(req);
      } catch (err) {
        return errorResponse(err, req);
      }
    }

    let raw: unknown;
    try {
      raw = await Promise.resolve(parseInput(req));
    } catch (err) {
      return errorResponse(err, req);
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0].message;
      getLogger(req).warn("validation.failed", { issue });
      return badRequest(issue);
    }

    try {
      const result = await handle(parsed.data, req);
      return formatResponse(result);
    } catch (err) {
      return errorResponse(err, req);
    }
  };
}
