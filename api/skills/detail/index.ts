import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { createHandler, HttpError } from "../../../lib/handler";
import { db } from "../../../db";
import { skills, users } from "../../../db/schema";
import { isZip, readSkillMdFromZip } from "../../../lib/bundle";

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
        bundle: skills.bundle,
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

    let content: string = row.content ?? "";
    if (!content && row.bundle) {
      const buf = Buffer.isBuffer(row.bundle) ? row.bundle : Buffer.from(row.bundle as Uint8Array);
      if (isZip(buf)) {
        content = (await readSkillMdFromZip(buf)) ?? "";
      }
    }

    return {
      name: row.name,
      description: row.description,
      content,
      username: row.username,
      fetchCount: row.fetchCount,
    };
  },
});
