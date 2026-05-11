import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const ADMIN_SKILL_SLUGS = new Set(["create"]);

const cache = new Map<string, string>();

export function getAdminSkill(slug: string): string | null {
  if (!ADMIN_SKILL_SLUGS.has(slug)) return null;
  if (!cache.has(slug)) {
    const content = readFileSync(join(__dirname, "../admin-skills", `${slug}.md`), "utf-8");
    cache.set(slug, content);
  }
  return cache.get(slug)!;
}
