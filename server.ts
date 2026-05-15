import { readFileSync } from "fs";
import { Hono } from "hono";
// import { bodyLimit } from "hono/body-limit";
import { homepage } from "./pages/homepage";
import { docsPage } from "./pages/docs";
import { skillsPage } from "./pages/skills";
import signupStart from "./api/v1/signup/start/index";
import signupComplete from "./api/v1/signup/complete/index";
import signupAnonymous from "./api/v1/signup/anonymous/index";
import popular from "./api/v1/skills/popular/index";
// import searchSkills from "./api/internal/search/index";
// import skillDetail from "./api/internal/detail/index";
import skillSearch from "./api/v1/skills/search/index";
import mine from "./api/v1/skills/mine/index";
import userSkills from "./api/v1/skills/user/index";
import createSkill from "./api/v1/skills/create/index";
import { SKILL_MAX_BYTES } from "./lib/constants";
import { cliVersionHeaders } from "./lib/middleware/cli-version";
import skill from "./api/v1/skills/[slug]/index";
import { requestLogger } from "./lib/middleware/request-log";
import { logger } from "./lib/logger";

const app = new Hono();

app.use("*", requestLogger);

// CLI version check on every /v1/* call: rejects too-old clients with 426
// and decorates every response with X-Pound-Latest-Version so the CLI can
// surface an update notice without a separate registry round-trip.
app.use("/v1/*", cliVersionHeaders);

// v1 API — used by the CLI
app.post("/v1/signup/start", (c) => signupStart(c.req.raw));
app.post("/v1/signup/complete", (c) => signupComplete(c.req.raw));
app.post("/v1/signup/anonymous", (c) => signupAnonymous(c.req.raw));
app.get("/v1/skills", (c) => skillSearch(c.req.raw));
app.get("/v1/skills/mine", (c) => mine(c.req.raw));
app.get("/v1/skills/user", (c) => userSkills(c.req.raw));
app.get("/v1/skills/popular", (c) => popular(c.req.raw));
// This middleware checks the Content-Length middleware and only throws if it exceeds the set limit.
// We have a check in the actual handler which uses zod, but that loads the whole payload into
// memory which might cause issue. revisit this later
app.post(
  "/v1/skills/create",
  /* bodyLimit({ maxSize: SKILL_MAX_BYTES }), */ (c) => createSkill(c.req.raw)
);
app.get("/v1/skills/*", (c) => skill(c.req.raw));

// Internal API — used by the frontend only, no stability guarantees
// app.get("/internal/skills/popular", (c) => popular(c.req.raw));
// app.get("/internal/skills/search", (c) => searchSkills(c.req.raw));
// app.get("/internal/skills/detail", (c) => skillDetail(c.req.raw));

// Pages — server-rendered HTML
app.get("/", () => homepage());
app.get("/docs", () => docsPage());
app.get("/docs/:slug", (c) => docsPage(c.req.param("slug")));
app.get("/skills", () => skillsPage());

const agentsMd = readFileSync(new URL("./AGENTS.md", import.meta.url), "utf-8");
app.get(
  "/AGENTS.md",
  () => new Response(agentsMd, { headers: { "Content-Type": "text/plain; charset=utf-8" } })
);

app.notFound((c) => {
  const { method } = c.req;
  const { pathname } = new URL(c.req.url);
  if (pathname.startsWith("/v1")) {
    return c.text(`# 404 — ${method} ${pathname} is not a valid Pound endpoint\n`, 404, {
      "Content-Type": "text/markdown; charset=utf-8",
    });
  }
  return c.html(`<h1>404 — Not Found</h1>`, 404);
});

const port = process.env.PORT ?? 3000;
logger.info("server.start", { port, env: process.env.NODE_ENV ?? "production" });

export default {
  port,
  fetch: app.fetch,
};
