export const config = { runtime: "edge" };

import { z } from "zod";
import { createHandler, HttpError } from "../handler";
import { db } from "../../db";
import { skills } from "../../db/schema";
import { eq } from "drizzle-orm";

const slugSchema = z
  .string()
  .min(2, "Skill name too short")
  .max(60, "Skill name too long")
  .regex(/^[a-z]+(-[a-z]+)*$/, "Skill name must be lowercase letters and hyphens only");

export default createHandler({
  method: "GET",
  schema: slugSchema,
  parseInput: (req) => new URL(req.url).pathname.split("/").pop()?.toLowerCase() ?? "",
  handle: async (slug) => {
    const [skill] = await db
      .select()
      .from(skills)
      .where(eq(skills.slug, slug))
      .limit(1);

    if (!skill) throw new HttpError(
      404, 
      `**${slug}** does not exist in the Pound registry.\n\nTry searching for a similar skill with \`#search <keywords>\`.`
    );

    return skill.content;
  },
});
