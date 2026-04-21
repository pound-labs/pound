import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { createHandler, HttpError } from "../../../lib/handler";
import { db } from "../../../db";
import { skills, users } from "../../../db/schema";

const inputSchema = z.object({
  username: z.string().min(1),
  slug: z.string().min(1),
});

export default createHandler({
  method: "GET",
  schema: inputSchema,
  parseInput: (req) => {
    const params = new URL(req.url).searchParams;
    return { username: params.get("username"), slug: params.get("slug") };
  },
  handle: async ({ username, slug }) => {
    const [row] = await db
      .select({
        name: skills.name,
        description: skills.description,
        content: skills.content,
        username: users.username,
        fetchCount: skills.fetchCount,
      })
      .from(skills)
      .innerJoin(users, eq(users.id, skills.userId))
      .where(
        and(
          eq(users.username, username),
          eq(skills.slug, slug),
          eq(skills.isPublic, true)
        )
      )
      .limit(1);

    if (!row) throw new HttpError(404, "Skill not found");

    return row;
  },
});
