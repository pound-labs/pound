import { z } from "zod";
import { eq, or, and, desc, ilike } from "drizzle-orm";
import { createHandler } from "../../../lib/handler";
import { db } from "../../../db";
import { skills, users } from "../../../db/schema";

const inputSchema = z.object({
  q: z.string().min(1, "Query parameter 'q' is required"),
});

export default createHandler({
  method: "GET",
  schema: inputSchema,
  parseInput: (req) => ({ q: new URL(req.url).searchParams.get("q") }),
  handle: async ({ q }) => {
    const pattern = `%${q}%`;
    const rows = await db
      .select({
        slug: skills.slug,
        name: skills.name,
        username: users.username,
        description: skills.description,
        fetchCount: skills.fetchCount,
      })
      .from(skills)
      .innerJoin(users, eq(users.id, skills.userId))
      .where(
        and(
          eq(skills.isPublic, true),
          or(
            ilike(skills.name, pattern),
            ilike(skills.slug, pattern),
            ilike(skills.description, pattern)
          )
        )
      )
      .orderBy(desc(skills.fetchCount))
      .limit(20);

    return {
      skills: rows.map((r) => ({
        slug: `${r.username}/${r.slug}`,
        name: r.name,
        username: r.username,
        description: r.description,
        fetchCount: r.fetchCount,
      })),
    };
  },
});
