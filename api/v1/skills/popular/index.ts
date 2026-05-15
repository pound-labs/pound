import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { createHandler } from "../../../../lib/handler";
import { db } from "../../../../db";
import { skills, users } from "../../../../db/schema";

const inputSchema = z.object({});

export default createHandler({
  method: "GET",
  schema: inputSchema,
  parseInput: () => ({}),
  handle: async () => {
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
      .where(eq(skills.isPublic, true))
      .orderBy(desc(skills.fetchCount))
      .limit(10);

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
