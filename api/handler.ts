import { z } from "zod";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

type HttpMethod = "GET" | "POST";
type HandlerResult = string | object;
type HandlerFn<T> = (data: T, req: Request) => Promise<HandlerResult>;

const badRequest = (msg: string) =>
  new Response(`# 400 — Bad Request\n\n${msg}\n`, {
    status: 400,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });

function formatResponse(result: HandlerResult): Response {
  return typeof result === "string"
    ? new Response(result, { status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" } })
    : new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
}

export function createHandler<T>({
  method,
  schema,
  parseInput,
  handle,
}: {
  method: HttpMethod;
  schema: z.ZodType<T>;
  parseInput: (req: Request) => unknown | Promise<unknown>;
  handle: HandlerFn<T>;
}): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    if (req.method !== method) return new Response("Method Not Allowed", { status: 405 });

    const parsed = schema.safeParse(await Promise.resolve(parseInput(req)));
    if (!parsed.success) return badRequest(parsed.error.issues[0].message);

    try {
      const result = await handle(parsed.data, req);
      return formatResponse(result);
    } catch (err) {
      if (err instanceof HttpError) {
        return new Response(`# ${err.status} — ${err.message}\n`, {
          status: err.status,
          headers: { "Content-Type": "text/markdown; charset=utf-8" },
        });
      }
      // This should never happen
      console.error("Unknown error in handler:", err);
      return new Response("Internal Server Error", { status: 500 });
    }
  };
}
