import { z } from "zod";
import { createHandler, HttpError } from "../../../../lib/handler";
import { requireAuth, getAuthUser } from "../../../../lib/middleware/auth";
import { RESERVED_SLUGS } from "../../../../lib/reserved";
import { SKILL_MAX_BYTES } from "../../../../lib/constants";
import { db } from "../../../../db";
import { skills } from "../../../../db/schema";
import { embed } from "../../../../lib/embed";
import { getLogger } from "../../../../lib/logger";

const inputSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      "Slug may only contain lowercase letters, numbers, and hyphens"
    ),
  content: z.string().min(1), /* .max(SKILL_MAX_BYTES, "Skill content exceeds the 24KB limit"), */
  isPublic: z.boolean().default(false),
});

function parseFrontmatter(content: string): { name?: string; description?: string } {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const fm = match[1];
  return {
    name: fm.match(/^name:\s*(.+)$/m)?.[1]?.trim(),
    description: fm.match(/^description:\s*(.+)$/m)?.[1]?.trim(),
  };
}

export default createHandler({
  method: "POST",
  middleware: [requireAuth],
  schema: inputSchema,
  parseInput: async (req) => {
    const ct = req.headers.get("content-type") ?? "";
    if (!ct.includes("application/json"))
      throw new HttpError(415, "Content-Type must be application/json");
    try {
      return await req.json();
    } catch {
      throw new HttpError(400, "Request body must be valid JSON");
    }
  },
  handle: async ({ slug, content, isPublic }, req) => {
    if (RESERVED_SLUGS.has(slug)) {
      throw new HttpError(409, `"${slug}" is a reserved name and cannot be used for a skill.`);
    }
    const { id: userId, username, githubId } = getAuthUser(req)!;
    if (isPublic && !githubId) {
      throw new HttpError(
        403,
        "Public skills require a GitHub account. Run `pound signup` to publish publicly, or upload this skill as `--private`."
      );
    }
    const { name = slug, description } = parseFrontmatter(content);
    const embedding = await embed(`${name}\n\n${content}`);

    await db
      .insert(skills)
      .values({ userId, slug, name, description, content, isPublic, embedding })
      .onConflictDoUpdate({
        target: [skills.userId, skills.slug],
        set: { name, description, content, isPublic, embedding, updatedAt: new Date() },
      });

    getLogger(req).info("skill.upsert", {
      slug,
      isPublic,
      bytes: content.length,
    });

    return { slug: `${username}/${slug}`, isPublic };
  },
});
