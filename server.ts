import { Hono } from "hono";
import { bodyLimit } from "./lib/middleware/body-limit";
import signupStart from "./api/signup/start/index";
import signupComplete from "./api/signup/complete/index";
import skill from "./api/skills/[slug]/index";
import skills from "./api/skills/index";
import mine from "./api/skills/mine/index";
import createSkill from "./api/skills/create/index";
import { homepage } from "./api/homepage";

const app = new Hono();

app.get("/", () => homepage());
app.post("/signup/start", (c) => signupStart(c.req.raw));
app.post("/signup/complete", (c) => signupComplete(c.req.raw));
app.get("/skills", (c) => skills(c.req.raw));
app.get("/skills/mine", (c) => mine(c.req.raw));
// This middleware checks the Content-Length middleware and only throws if it exceeds the set limit. We have a check in the actual handler which uses zod, but that loads the whole payload into memory which might cause issue. revisit this later

// Size limit = 24KB is around 8k tokens
app.post("/skills/create", bodyLimit(30 * 1024), (c) => createSkill(c.req.raw));
app.get("/skills/*", (c) => skill(c.req.raw));

export default {
  port: process.env.PORT ?? 3000,
  fetch: app.fetch,
};
