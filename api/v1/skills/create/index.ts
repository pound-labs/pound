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

type ParsedUpload = {
  slug?: string;
  isPublic: boolean;
  bundle: Buffer;
  filename: string;
};

async function parseAndValidateUpload(req: Request): Promise<ParsedUpload> {
  const ct = req.headers.get("content-type") ?? "";
  if (!ct.includes("multipart/form-data")) {
    throw new HttpError(
      415,
      "This endpoint expects a file upload, not JSON. Use `pound add <bundle.zip> --public|--private` — the CLI handles the upload for you."
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(
      400,
      "Could not read the uploaded file. The upload may be corrupted — try again or rebuild your skill bundle."
    );
  }

  const file = form.get("file");
  if (!(file instanceof Blob)) {
    throw new HttpError(
      400,
      "No skill file was attached. Make sure you're uploading a `.zip` bundle containing your skill."
    );
  }

  const bundle = Buffer.from(await file.arrayBuffer());

  if (bundle.byteLength === 0) {
    throw new HttpError(
      400,
      "Uploaded bundle is empty. Make sure your ZIP file actually contains data."
    );
  }
  if (bundle.byteLength > SKILL_MAX_BYTES) {
    throw new HttpError(
      413,
      `Skill bundle is ${formatBytes(bundle.byteLength)}, which exceeds the ${formatBytes(SKILL_MAX_BYTES)} limit. Trim large dependencies, remove binary assets, or split the skill into a smaller core.`
    );
  }
  if (!isZip(bundle)) {
    throw new HttpError(
      400,
      "Uploaded file isn't a valid ZIP archive. Make sure you're uploading a `.zip` file — the Pound skill packages your files into a ZIP automatically."
    );
  }
  if (!(await hasSkillMdAtRoot(bundle))) {
    let entries: string[] = [];
    try {
      entries = await listZipEntries(bundle);
    } catch {
      // ignore — fall through with empty list
    }
    const found = entries.length
      ? ` Files found inside: ${entries.slice(0, 10).join(", ")}${entries.length > 10 ? ", ..." : ""}.`
      : "";
    throw new HttpError(
      400,
      `Your skill bundle must contain a file named \`SKILL.md\` at the top level of the ZIP.${found} Make sure \`SKILL.md\` exists and isn't tucked inside a folder.`
    );
  }

  const slug = form.get("slug");
  const isPublicRaw = form.get("isPublic");

  return {
    slug: typeof slug === "string" ? slug : undefined,
    isPublic: isPublicRaw === "true" || isPublicRaw === "1",
    bundle,
    filename: file instanceof File ? file.name : "",
  };
}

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
  // 1) Explicit --slug (or "slug" form field) wins outright and is validated strictly.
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

  // 2) Filename next — filenames are usually already slug-shaped (e.g. "code-reviewer.zip").
  //    If the filename slugifies to something usable and non-generic, take it.
  let filenameCandidate = "";
  if (opts.filename && opts.filename.trim()) {
    filenameCandidate = slugify(stripExtension(opts.filename));
    if (filenameCandidate.length >= 2 && !GENERIC_FILENAME_SLUGS.has(filenameCandidate)) {
      return filenameCandidate;
    }
  }

  // 3) Fall back to the SKILL.md frontmatter `name` — typically a human title
  //    like "My Code Reviewer", so we slugify it.
  let frontmatterCandidate = "";
  if (opts.frontmatterName && opts.frontmatterName.trim()) {
    frontmatterCandidate = slugify(opts.frontmatterName);
    if (frontmatterCandidate.length >= 2) {
      return frontmatterCandidate;
    }
  }

  // Nothing produced a usable slug — explain what we tried so the caller knows
  // exactly what to fix.
  const tried: string[] = [];
  if (opts.filename) {
    if (filenameCandidate.length < 2) {
      tried.push(`filename "${opts.filename}" slugified to "${filenameCandidate || "(empty)"}"`);
    } else if (GENERIC_FILENAME_SLUGS.has(filenameCandidate)) {
      tried.push(`filename "${opts.filename}" is too generic`);
    }
  }
  if (opts.frontmatterName) {
    tried.push(
      `SKILL.md frontmatter \`name: ${opts.frontmatterName}\` slugified to "${frontmatterCandidate || "(empty)"}"`
    );
  }
  const triedClause = tried.length ? ` Tried: ${tried.join("; ")}.` : "";
  throw new HttpError(
    400,
    `Could not determine a slug for this skill.${triedClause} Pass \`--slug <name>\` to the CLI (lowercase letters, numbers, hyphens — e.g. \`--slug code-reviewer\`), use a more descriptive filename, or set \`name:\` in your SKILL.md frontmatter.`
  );
}

export default createHandler({
  method: "POST",
  middleware: [requireAuth],
  schema: inputSchema,
  parseInput: parseAndValidateUpload,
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
