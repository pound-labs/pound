export const config = { runtime: "edge" };

import { db } from "../../db";
import { skills } from "../../db/schema";
import { eq } from "drizzle-orm";

const NOT_FOUND = `# 404 — Skill Not Found

This skill does not exist in the registry.
`;

export default async function handler(req: Request) {
  const url = new URL(req.url);
  const raw = url.pathname.split("/").pop() ?? "";
  const slug = raw.replace(/\.md$/, "");

  const [skill] = await db
    .select()
    .from(skills)
    .where(eq(skills.slug, slug))
    .limit(1);

  if (!skill) {
    return new Response(NOT_FOUND, {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  return new Response(skill.content, {
    status: 200,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
