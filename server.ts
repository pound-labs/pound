import { Hono } from "hono";
import signupStart from "./api/signup/start/index";
import signupComplete from "./api/signup/complete/index";
import skill from "./api/skills/[slug]/index";
import skills from "./api/skills/index";
import mine from "./api/skills/mine/index";
import { homepage } from "./api/homepage";

const app = new Hono();

app.get("/", () => homepage());
app.post("/signup/start", (c) => signupStart(c.req.raw));
app.post("/signup/complete", (c) => signupComplete(c.req.raw));
app.get("/skills", (c) => skills(c.req.raw));
app.get("/skills/mine", (c) => mine(c.req.raw));
app.get("/skills/*", (c) => skill(c.req.raw));

export default {
  port: process.env.PORT ?? 3000,
  fetch: app.fetch,
};
