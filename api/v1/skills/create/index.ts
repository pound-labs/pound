import { z } from "zod";
import { createHandler, HttpError } from "@/lib/handler";
import { requireAuth, getAuthUser } from "@/lib/middleware/auth";
import { RESERVED_SLUGS } from "@/lib/reserved";
import { SKILL_MAX_BYTES, formatBytes } from "@/lib/constants";
import { db } from "@/db";
import { skills } from "@/db/schema";
import { embed } from "@/lib/embed";
import { getLogger } from "@/lib/logger";
import { isZip, hasSkillMdAtRoot, listZipEntries, readSkillMdFromZip } from "@/lib/bundle";

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Filenames that slugify to one of these are rejected when used as the slug
// source — they convey no intent. The user must pass --slug explicitly or
// add `name:` to the SKILL.md frontmatter.
const GENERIC_FILENAME_SLUGS = new Set([
  "skill",
  "skills",
  "skill-md",
  "skillmd",
  "untitled",
  "new",
  "new-skill",
  "bundle",
]);

const inputSchema = z.object({
  slug: z.string().optional(),
  isPublic: z.boolean().default(false),
  bundle: z.instanceof(Buffer),
  filename: z.string().optional(),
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

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function stripExtension(filename: string): string {
  return filename.replace(/\.(zip|md|tar|tgz|gz)$/i, "");
}

function resolveSlug(opts: {
  provided?: string;
  frontmatterName?: string;
  filename?: string;
}): string {
  if (opts.provided && opts.provided.trim()) {
    const s = opts.provided.trim();
    if (!SLUG_RE.test(s)) {
      throw new HttpError(
        400,
        `Slug "${s}" is not valid. Slugs must be lowercase letters, numbers, and single hyphens between words — for example "code-reviewer". Pass a valid slug via \`--slug <name>\` or as the "slug" form field.`
      );
    }
    if (s.length > 60) {
      throw new HttpError(
        400,
        `Slug "${s}" is too long (${s.length} chars, max 60). Pick a shorter \`--slug\`.`
      );
    }
    if (s.length < 2) {
      throw new HttpError(400, `Slug "${s}" is too short (min 2 chars). Pick a longer \`--slug\`.`);
    }
    return s;
  }

  if (opts.frontmatterName && opts.frontmatterName.trim()) {
    const candidate = slugify(opts.frontmatterName);
    if (!candidate || candidate.length < 2) {
      throw new HttpError(
        400,
        `Could not derive a slug from the SKILL.md frontmatter \`name: ${opts.frontmatterName}\`. The slugified result is empty or too short. Either pass an explicit \`--slug <name>\` or change the frontmatter "name" to something simpler (e.g. "Code Reviewer" → "code-reviewer").`
      );
    }
    return candidate;
  }

  if (opts.filename && opts.filename.trim()) {
    const base = stripExtension(opts.filename);
    const candidate = slugify(base);
    if (!candidate || candidate.length < 2) {
      throw new HttpError(
        400,
        `Could not derive a slug from the upload filename "${opts.filename}". Rename the file to something descriptive (e.g. "code-reviewer.zip"), pass \`--slug <name>\`, or set "name:" in the SKILL.md frontmatter.`
      );
    }
    if (GENERIC_FILENAME_SLUGS.has(candidate)) {
      throw new HttpError(
        400,
        `Filename "${opts.filename}" is too generic to use as a skill name. Pass \`--slug <descriptive-name>\` (e.g. \`--slug code-reviewer\`) or set a meaningful "name:" in the SKILL.md frontmatter.`
      );
    }
    return candidate;
  }

  throw new HttpError(
    400,
    'No skill name available. Pass `--slug <name>` to the CLI, or include `name:` in your SKILL.md frontmatter — e.g.\n\n---\nname: code-reviewer\ndescription: Reviews pull requests\n---'
  );
}

export default createHandler({
  method: "POST",
  middleware: [requireAuth],
  schema: inputSchema,
  parseInput: async (req) => {
    const ct = req.headers.get("content-type") ?? "";
    if (!ct.includes("multipart/form-data")) {
      throw new HttpError(
        415,
        "Content-Type must be multipart/form-data. Use the CLI (`pound add <bundle.zip> --public|--private`) — it builds and submits the multipart upload for you."
      );
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new HttpError(
        400,
        "Could not parse the request body as multipart/form-data. Ensure the request has a valid multipart boundary and a `file` part."
      );
    }

    const slug = form.get("slug");
    const isPublicRaw = form.get("isPublic");
    const file = form.get("file");

    if (!(file instanceof Blob)) {
      throw new HttpError(
        400,
        'Upload is missing the "file" part. Send the skill bundle as a multipart field named "file" containing a ZIP that has SKILL.md at its root.'
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());

    if (buf.byteLength === 0) {
      throw new HttpError(400, "Uploaded bundle is empty (0 bytes). Make sure your ZIP file actually contains data.");
    }
    if (buf.byteLength > SKILL_MAX_BYTES) {
      throw new HttpError(
        413,
        `Skill bundle is ${formatBytes(buf.byteLength)}, which exceeds the ${formatBytes(SKILL_MAX_BYTES)} limit. Trim large dependencies, remove binary assets, or split the skill into a smaller core.`
      );
    }
    if (!isZip(buf)) {
      throw new HttpError(
        400,
        "Uploaded file is not a ZIP archive (missing PK\\x03\\x04 magic bytes). Re-zip your skill and try again — `pound add` via the pound skill builds the ZIP automatically."
      );
    }
    if (!(await hasSkillMdAtRoot(buf))) {
      let entries: string[] = [];
      try {
        entries = await listZipEntries(buf);
      } catch {
        // ignore — fall through with empty list
      }
      const found = entries.length ? `Found at root/subdirs: ${entries.slice(0, 10).join(", ")}${entries.length > 10 ? ", ..." : ""}.` : "";
      throw new HttpError(
        400,
        `ZIP bundle must contain a SKILL.md file at its root (not inside a subdirectory). ${found} Rename the entrypoint to SKILL.md and rebuild the ZIP.`
      );
    }

    const filename = file instanceof File ? file.name : "";

    return {
      slug: typeof slug === "string" ? slug : undefined,
      isPublic: isPublicRaw === "true" || isPublicRaw === "1",
      bundle: buf,
      filename,
    };
  },
  handle: async ({ slug: providedSlug, bundle, isPublic, filename }, req) => {
    const { id: userId, username, githubId } = getAuthUser(req)!;
    if (isPublic && !githubId) {
      throw new HttpError(
        403,
        "Public skills require a GitHub account. Run `pound signup` to publish publicly, or upload this skill as `--private`."
      );
    }

    const skillMd = (await readSkillMdFromZip(bundle)) ?? "";
    const { name: frontmatterName, description } = parseFrontmatter(skillMd);

    const slug = resolveSlug({
      provided: providedSlug,
      frontmatterName,
      filename,
    });

    if (RESERVED_SLUGS.has(slug)) {
      throw new HttpError(
        409,
        `"${slug}" is a reserved Pound command name and cannot be used as a skill slug. Pass a different \`--slug <name>\` or change the SKILL.md frontmatter "name".`
      );
    }

    const displayName = frontmatterName ?? slug;
    const embedding = await embed(`${displayName}\n\n${skillMd}`);

    await db
      .insert(skills)
      .values({ userId, slug, name: displayName, description, bundle, isPublic, embedding })
      .onConflictDoUpdate({
        target: [skills.userId, skills.slug],
        set: { name: displayName, description, bundle, isPublic, embedding, updatedAt: new Date() },
      });

    getLogger(req).info("skill.upsert", {
      slug,
      isPublic,
      bytes: bundle.byteLength,
    });

    return { slug: `${username}/${slug}`, isPublic };
  },
});
