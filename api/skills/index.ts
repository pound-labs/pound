export const config = { runtime: "edge" };

import { z } from "zod";
import { sql } from "drizzle-orm";
import { createHandler } from "../../lib/handler";
import { requireAuth } from "../../lib/middleware/auth";
import { embed } from "../../lib/embed";
import { db } from "../../db";

const querySchema = z.object({
  q: z.string().min(1, "Query parameter 'q' is required"),
});

export default createHandler({
  method: "GET",
  middleware: [requireAuth],
  schema: querySchema,
  parseInput: (req) => ({ q: new URL(req.url).searchParams.get("q") }),
  handle: async ({ q }) => {
    const vector = await embed(q);
    const vectorLiteral = `[${vector.join(",")}]`;

    const results = await db.execute(sql`
      SELECT s.slug, s.name, u.username,
             1 - (s.embedding <=> ${vectorLiteral}::vector) AS similarity
      FROM skills s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.embedding IS NOT NULL
      ORDER BY s.embedding <=> ${vectorLiteral}::vector
      LIMIT 10
    `);

    return {
      results: results.rows.map((r) => ({
        slug: `${r.username}/${r.slug}`,
        name: r.name,
        similarity: Math.round((r.similarity as number) * 100) / 100,
      })),
    };
  },
});
