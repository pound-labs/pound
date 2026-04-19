import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import signupStart from "./api/signup/start/index";
import signupComplete from "./api/signup/complete/index";
import skill from "./api/skills/[slug]/index";
import skills from "./api/skills/index";
import mine from "./api/skills/mine/index";
import createSkill from "./api/skills/create/index";
import { homepage } from "./api/homepage";

const app = new Hono();

app.get("/", () => homepage());
app.post("/api/signup/start", (c) => signupStart(c.req.raw));
app.post("/api/signup/complete", (c) => signupComplete(c.req.raw));
app.get("/api/skills", (c) => skills(c.req.raw));
app.get("/api/skills/mine", (c) => mine(c.req.raw));
// This middleware checks the Content-Length middleware and only throws if it exceeds the set limit. We have a check in the actual handler which uses zod, but that loads the whole payload into memory which might cause issue. revisit this later

// Size limit = 24KB is around 8k tokens
app.post("/api/skills/create", bodyLimit({ maxSize: 30 * 1024 }), (c) => createSkill(c.req.raw));
app.get("/api/skills/*", (c) => skill(c.req.raw));

app.notFound((c) => {
  const { method } = c.req;
  const { pathname } = new URL(c.req.url);
  if (pathname.startsWith("/api")) {
    return c.text(`# 404 — ${method} ${pathname} is not a valid Pound endpoint\n`, 404, {
      "Content-Type": "text/markdown; charset=utf-8",
    });
  }
  return c.html(`<h1>404 — Not Found</h1>`, 404);
});

export default {
  port: process.env.PORT ?? 3000,
  fetch: app.fetch,
};
