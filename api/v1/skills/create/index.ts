import { z } from "zod";
import { createHandler, HttpError } from "@/lib/handler";
import { requireAuth, getAuthUser } from "@/lib/middleware/auth";
import { RESERVED_SLUGS } from "@/lib/reserved";
import { SKILL_MAX_BYTES } from "@/lib/constants";
import { db } from "@/db";
import { skills } from "@/db/schema";
import { embed } from "@/lib/embed";
import { getLogger } from "@/lib/logger";
import { isZip, hasSkillMdAtRoot, readSkillMdFromZip } from "@/lib/bundle";

const inputSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      "Slug may only contain lowercase letters, numbers, and hyphens"
    ),
  isPublic: z.boolean().default(false),
  bundle: z
    .instanceof(Buffer)
    .refine((b) => b.byteLength > 0, "Empty bundle")
    .refine((b) => b.byteLength <= SKILL_MAX_BYTES, "Skill bundle exceeds the 24KB limit"),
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
  middleware: [
    async (req) => {
      const ct = req.headers.get("content-type") ?? "";
      if (!ct.includes("multipart/form-data")) {
        throw new HttpError(415, "Content-Type must be multipart/form-data");
      }
    },
    requireAuth,
  ],
  schema: inputSchema,
  parseInput: async (req) => {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new HttpError(400, "Request body must be multipart/form-data");
    }

    const slug = form.get("slug");
    const isPublicRaw = form.get("isPublic");
    const file = form.get("file");

    if (!(file instanceof Blob)) {
      throw new HttpError(400, "Missing `file` part — upload a ZIP bundle");
    }

    const buf = Buffer.from(await file.arrayBuffer());
    if (!isZip(buf)) {
      throw new HttpError(400, "Uploaded file is not a ZIP. Expected a ZIP bundle starting with PK\\x03\\x04.");
    }
    if (!(await hasSkillMdAtRoot(buf))) {
      throw new HttpError(400, "ZIP bundle is missing SKILL.md at the root");
    }

    return {
      slug: typeof slug === "string" ? slug : "",
      isPublic: isPublicRaw === "true" || isPublicRaw === "1",
      bundle: buf,
    };
  },
  handle: async ({ slug, bundle, isPublic }, req) => {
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

    const skillMd = (await readSkillMdFromZip(bundle)) ?? "";
    const { name = slug, description } = parseFrontmatter(skillMd);
    const embedding = await embed(`${name}\n\n${skillMd}`);

    await db
      .insert(skills)
      .values({ userId, slug, name, description, content: null, bundle, isPublic, embedding })
      .onConflictDoUpdate({
        target: [skills.userId, skills.slug],
        set: { name, description, content: null, bundle, isPublic, embedding, updatedAt: new Date() },
      });

    getLogger(req).info("skill.upsert", {
      slug,
      isPublic,
      bytes: bundle.byteLength,
    });

    return { slug: `${username}/${slug}`, isPublic };
  },
});
