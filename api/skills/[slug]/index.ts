import { z } from "zod";
import { createHandler, HttpError } from "../../../lib/handler";
import { requireAuth, getAuthUser } from "../../../lib/middleware/auth";
import { usernameSchema } from "../../../lib";
import { db } from "../../../db";
import { skills, users } from "../../../db/schema";
import { eq, and, desc, sql } from "drizzle-orm";

const slugSchema = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const inputSchema = z.union([
  z.object({ type: z.literal("namespaced"), username: usernameSchema, slug: slugSchema }),
  z.object({ type: z.literal("plain"), slug: slugSchema }),
]);

export default createHandler({
  method: "GET",
  schema: inputSchema,
  middleware: [requireAuth],
  parseInput: (req) => {
    const pathname = new URL(req.url).pathname.toLowerCase();
    const parts = pathname.split("/skills/").pop()?.split("/").filter(Boolean) ?? [];
    if (parts.length === 2) {
      console.log("Namespaced: ", parts);
      return { type: "namespaced", username: parts[0], slug: parts[1] };
    }
    return { type: "plain", slug: parts[0] ?? "" };
  },
  handle: async (input, req) => {
    let skill;

    if (input.type === "namespaced") {
      const [row] = await db
        .select({ skill: skills })
        .from(skills)
        .innerJoin(users, eq(users.id, skills.userId))
        .where(and(eq(users.username, input.username), eq(skills.slug, input.slug)))
        .limit(1);
      skill = row?.skill;
    } else {
      // If there is no name provided we return the skill with the highest fetch count
      const [row] = await db
        .select({ skill: skills })
        .from(skills)
        .where(eq(skills.slug, input.slug))
        .orderBy(desc(skills.fetchCount))
        .limit(1);
      skill = row?.skill;
    }

    if (!skill) {
      const invalidSkillSlug =
        input.type === "namespaced" ? `${input.username}/${input.slug}` : input.slug;
      throw new HttpError(
        404,
        `**${invalidSkillSlug}** does not exist in the Pound registry.\n\nTry searching for a similar skill with \`#search <query>\`.`
      );
    }

    if (!skill.isPublic && skill.userId !== getAuthUser(req)?.id) {
      const invalidSkillSlug =
        input.type === "namespaced" ? `${input.username}/${input.slug}` : input.slug;
      throw new HttpError(
        404,
        `**${invalidSkillSlug}** does not exist in the Pound registry.\n\nTry searching for a similar skill with \`#search <query>\`.`
      );
    }

    // Fire-and-forget — don't block the response on an analytics write
    db.update(skills)
      .set({ fetchCount: sql`${skills.fetchCount} + 1` })
      .where(eq(skills.id, skill.id))
      .catch(() => {});

    return skill.content;
  },
});
