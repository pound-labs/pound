import { z } from "zod";
import { createHandler, HttpError } from "../../../../lib/handler";
import { requireAuth, getAuthUser } from "../../../../lib/middleware/auth";
import { usernameSchema } from "../../../../lib";
import { db } from "../../../../db";
import { skills, users } from "../../../../db/schema";
import { eq, and, or, desc, sql } from "drizzle-orm";
import { getLogger } from "../../../../lib/logger";
import { getAdminSkill } from "../../../../lib/admin-skills";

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
      return { type: "namespaced", username: parts[0], slug: parts[1] };
    }
    return { type: "plain", slug: parts[0] ?? "" };
  },
  handle: async (input, req) => {
    const authUser = getAuthUser(req)!;

    if (input.type === "plain") {
      const adminContent = getAdminSkill(input.slug);
      if (adminContent !== null) {
        getLogger(req).info("skill.fetch", {
          source: "admin",
          slug: input.slug,
          bytes: adminContent.length,
        });
        return adminContent;
      }
    }

    let skill;

    if (input.type === "namespaced") {
      const [row] = await db
        .select({ skill: skills })
        .from(skills)
        .innerJoin(users, eq(users.id, skills.userId))
        .where(
          and(
            eq(users.username, input.username),
            eq(skills.slug, input.slug),
            or(eq(skills.isPublic, true), eq(skills.userId, authUser.id))
          )
        )
        .limit(1);
      skill = row?.skill;
    } else {
      // 1. User's own skill (public or private) takes priority
      const [own] = await db
        .select({ skill: skills })
        .from(skills)
        .where(and(eq(skills.slug, input.slug), eq(skills.userId, authUser.id)))
        .limit(1);

      if (own) {
        skill = own.skill;
      } else {
        // 2. Highest-fetch public skill as fallback
        const [pub] = await db
          .select({ skill: skills })
          .from(skills)
          .where(and(eq(skills.slug, input.slug), eq(skills.isPublic, true)))
          .orderBy(desc(skills.fetchCount))
          .limit(1);
        skill = pub?.skill;
      }
    }

    if (!skill) {
      const label = input.type === "namespaced" ? `${input.username}/${input.slug}` : input.slug;
      getLogger(req).info("skill.miss", { lookup: input.type, label });
      throw new HttpError(
        404,
        `**${label}** does not exist in the Pound registry.\n\nTry searching for a similar skill with \`#search <query>\`.`
      );
    }

    // Fire-and-forget — don't block the response on an analytics write
    db.update(skills)
      .set({ fetchCount: sql`${skills.fetchCount} + 1` })
      .where(eq(skills.id, skill.id))
      .catch(() => {});

    getLogger(req).info("skill.fetch", {
      lookup: input.type,
      slug: skill.slug,
      ownerId: skill.userId,
      isPublic: skill.isPublic,
      bytes: skill.content.length,
    });

    return skill.content;
  },
});
