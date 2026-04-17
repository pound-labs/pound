import type { MiddlewareHandler } from "hono";

export function bodyLimit(maxBytes: number): MiddlewareHandler {
  return async (c, next) => {
    if (!c.req.raw.body) return next();

    const reader = c.req.raw.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        reader.cancel();
        return c.text("Payload Too Large", 413);
      }
      chunks.push(value);
    }

    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });

    c.req.raw = new Request(c.req.raw, { body: stream, duplex: "half" } as RequestInit);
    return next();
  };
}
