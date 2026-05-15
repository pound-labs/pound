import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { createHandler } from "../../../../lib/handler";
import { requireAuth, getAuthUser } from "../../../../lib/middleware/auth";
import { db } from "../../../../db";
import { skills } from "../../../../db/schema";

const inputSchema = z.object({
  filter: z.enum(["all", "public", "private"]).default("all"),
});

export default createHandler({
  method: "GET",
  middleware: [requireAuth],
  schema: inputSchema,
  parseInput: (req) => ({ filter: new URL(req.url).searchParams.get("filter") ?? "all" }),
  handle: async ({ filter }, req) => {
    const { id: userId } = getAuthUser(req)!;

    const where =
      filter === "public"
        ? and(eq(skills.userId, userId), eq(skills.isPublic, true))
        : filter === "private"
          ? and(eq(skills.userId, userId), eq(skills.isPublic, false))
          : eq(skills.userId, userId);

    const rows = await db
      .select({
        slug: skills.slug,
        name: skills.name,
        description: skills.description,
        isPublic: skills.isPublic,
      })
      .from(skills)
      .where(where)
      .orderBy(skills.name);

    return { skills: rows };
  },
});
