import { Hono } from "hono";
import signup from "./api/signup";
import skill from "./api/skill";
import skills from "./api/skills/index";

const app = new Hono();

app.post("/signup", (c) => signup(c.req.raw));
app.get("/skills", (c) => skills(c.req.raw));
app.get("/skills/*", (c) => skill(c.req.raw));

export default {
  port: process.env.PORT ?? 3000,
  fetch: app.fetch,
};
