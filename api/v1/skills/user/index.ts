import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { createHandler } from "../../../../lib/handler";
import { HttpError } from "../../../../lib/handler";
import { db } from "../../../../db";
import { skills, users } from "../../../../db/schema";
import { getLogger } from "../../../../lib/logger";

const inputSchema = z.object({
  username: z.string().min(1),
});

export default createHandler({
  method: "GET",
  schema: inputSchema,
  parseInput: (req) => ({ username: new URL(req.url).searchParams.get("username") ?? "" }),
  handle: async ({ username }, req) => {
    const user = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username))
      .limit(1)
      .then((rows) => rows[0] ?? null);

    if (!user) throw new HttpError(404, `User "${username}" not found`);

    const rows = await db
      .select({
        slug: skills.slug,
        name: skills.name,
        description: skills.description,
      })
      .from(skills)
      .where(and(eq(skills.userId, user.id), eq(skills.isPublic, true)))
      .orderBy(skills.name);

    getLogger(req).info("user.skills.list", { targetUsername: username, count: rows.length });

    return { skills: rows.map((r) => ({ ...r, slug: `${username}/${r.slug}` })) };
  },
});
