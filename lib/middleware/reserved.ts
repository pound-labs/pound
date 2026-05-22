import { HttpError, Middleware } from "@/lib/handler";
import { RESERVED_SLUGS } from "@/lib/reserved";

export function reservedSlug(getSlug: (req: Request) => Promise<string> | string): Middleware {
  return async (req) => {
    const slug = await getSlug(req);
    if (RESERVED_SLUGS.has(slug)) {
      throw new HttpError(409, `"${slug}" is a reserved name and cannot be used for a skill.`);
    }
  };
}
