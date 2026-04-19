import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { homepage } from "./pages/homepage";
import { docsPage } from "./pages/docs";
import { skillsPage } from "./pages/skills";
import signupStart from "./api/signup/start/index";
import signupComplete from "./api/signup/complete/index";
import popular from "./api/skills/popular/index";
import skills from "./api/skills/index";
import mine from "./api/skills/mine/index";
import createSkill from "./api/skills/create/index";
import skill from "./api/skills/[slug]/index";

const app = new Hono();

app.post("/api/signup/start", (c) => signupStart(c.req.raw));
app.post("/api/signup/complete", (c) => signupComplete(c.req.raw));

// API used by the CLI — auth required
app.get("/api/skills", (c) => skills(c.req.raw));
app.get("/api/skills/mine", (c) => mine(c.req.raw));
// Size limit = 30KB ≈ 8k tokens
app.post("/api/skills/create", bodyLimit({ maxSize: 30 * 1024 }), (c) => createSkill(c.req.raw));
app.get("/api/skills/*", (c) => skill(c.req.raw));

// API used by the frontend — no auth required
app.get("/api/skills/popular", (c) => popular(c.req.raw));

// Pages — server-rendered HTML
app.get("/", () => homepage());
app.get("/docs", () => docsPage());
app.get("/docs/:slug", (c) => docsPage(c.req.param("slug")));
app.get("/skills", () => skillsPage());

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
