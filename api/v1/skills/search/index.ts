import { z } from "zod";
import { sql, eq, isNotNull, or, and } from "drizzle-orm";
import { createHandler } from "../../../../lib/handler";
import { requireAuth, getAuthUser } from "../../../../lib/middleware/auth";
import { embed } from "../../../../lib/embed";
import { db } from "../../../../db";
import { skills, users } from "../../../../db/schema";
import { getLogger } from "../../../../lib/logger";

const querySchema = z.object({
  q: z.string().min(1, "Query parameter 'q' is required"),
});

export default createHandler({
  method: "GET",
  middleware: [requireAuth],
  schema: querySchema,
  parseInput: (req) => ({ q: new URL(req.url).searchParams.get("q") }),
  handle: async ({ q }, req) => {
    const authUser = getAuthUser(req);
    const vector = await embed(q);
    const vectorLiteral = `[${vector.join(",")}]`;

    const distance = sql<number>`(${skills.embedding} <=> ${vectorLiteral}::vector)`;
    const similarity = sql<number>`1 - (${skills.embedding} <=> ${vectorLiteral}::vector)`;

    const rows = await db
      .select({
        slug: skills.slug,
        name: skills.name,
        username: users.username,
        description: skills.description,
        similarity,
      })
      .from(skills)
      .innerJoin(users, eq(users.id, skills.userId))
      .where(
        and(
          isNotNull(skills.embedding),
          or(eq(skills.isPublic, true), eq(skills.userId, authUser!.id))
        )
      )
      .orderBy(distance)
      .limit(5);

    const results = rows
      .filter((r) => r.similarity > 0.3)
      .map((r) => ({
        slug: `${r.username}/${r.slug}`,
        name: r.name,
        username: r.username,
        description: r.description,
        similarity: Math.round(r.similarity * 100) / 100,
      }));

    getLogger(req).info("skill.search", {
      query: q,
      candidates: rows.length,
      kept: results.length,
    });

    return { results };
  },
});
