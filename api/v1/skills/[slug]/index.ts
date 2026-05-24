import { z } from "zod";
import { createHandler, HttpError } from "@/lib/handler";
import { requireAuth, getAuthUser } from "@/lib/middleware/auth";
import { usernameSchema } from "@/lib";
import { db } from "@/db";
import { skills, users } from "@/db/schema";
import { eq, and, or, desc, sql } from "drizzle-orm";
import { getLogger } from "@/lib/logger";
import { getAdminSkill } from "@/lib/admin-skills";
import { isZip, wrapPlaintextAsZip } from "@/lib/bundle";

const slugSchema = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const inputSchema = z.union([
  z.object({ type: z.literal("namespaced"), username: usernameSchema, slug: slugSchema }),
  z.object({ type: z.literal("plain"), slug: slugSchema }),
]);

function toBuffer(value: Buffer | Uint8Array | string | null | undefined): Buffer | null {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === "string") return Buffer.from(value, "binary");
  return null;
}

function zipResponse(bundle: Buffer): Response {
  return new Response(new Blob([new Uint8Array(bundle)], { type: "application/zip" }), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(bundle.byteLength),
    },
  });
}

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
        const adminBundle = wrapPlaintextAsZip(adminContent);
        getLogger(req).info("skill.fetch", {
          source: "admin",
          slug: input.slug,
          bytes: adminBundle.byteLength,
        });
        return zipResponse(adminBundle);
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
      const [own] = await db
        .select({ skill: skills })
        .from(skills)
        .where(and(eq(skills.slug, input.slug), eq(skills.userId, authUser.id)))
        .limit(1);

      if (own) {
        skill = own.skill;
      } else {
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

    let bundle = toBuffer(skill.bundle);
    let migrated = false;
    if (!bundle || !isZip(bundle)) {
      const plaintext = (skill as { content?: string | null }).content ?? "";
      bundle = wrapPlaintextAsZip(plaintext);
      migrated = true;
      db.update(skills)
        .set({ bundle, content: null })
        .where(eq(skills.id, skill.id))
        .catch(() => {});
    }

    db.update(skills)
      .set({ fetchCount: sql`${skills.fetchCount} + 1` })
      .where(eq(skills.id, skill.id))
      .catch(() => {});

    getLogger(req).info("skill.fetch", {
      lookup: input.type,
      slug: skill.slug,
      ownerId: skill.userId,
      isPublic: skill.isPublic,
      bytes: bundle.byteLength,
      migrated,
    });

    return zipResponse(bundle);
  },
});
