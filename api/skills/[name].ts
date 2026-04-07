export const config = { runtime: "edge" };

import { z } from "zod";
import { db } from "../../db";
import { skills } from "../../db/schema";
import { eq } from "drizzle-orm";

const slugSchema = z
  .string()
  .min(2, "Skill name too short")
  .max(60, "Skill name too long")
  .regex(/^[a-z]+(-[a-z]+)*$/, "Skill name must be lowercase letters and hyphens only");

const NOT_FOUND = (slug: string) => `# 404 — Skill Not Found

**${slug}** does not exist in the Pound registry.

Try searching for a similar skill with \`#pound search <keywords>\`.
`;

const BAD_REQUEST = `# 400 — Invalid Skill Name

Skill names must be lowercase letters and hyphens only, between 2 and 60 characters.

**Valid examples:** \`product-manager\`, \`engineer\`, \`react-expert\`

Check the skill name and try again.
`;

export default async function handler(req: Request) {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const url = new URL(req.url);
  const raw = (url.pathname.split("/").pop() ?? "").toLowerCase();

  const parsed = slugSchema.safeParse(raw);
  if (!parsed.success) {
    return new Response(BAD_REQUEST, {
      status: 400,
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  const slug = parsed.data;

  const [skill] = await db
    .select()
    .from(skills)
    .where(eq(skills.slug, slug))
    .limit(1);

  if (!skill) {
    return new Response(NOT_FOUND(slug), {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  return new Response(skill.content, {
    status: 200,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
