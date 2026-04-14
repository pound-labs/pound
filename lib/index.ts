import { z } from "zod";

export const usernameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z-]+$/, "Username may only contain lowercase letters and hyphens");

export function getClientIp(req: Request): string | null {
  return (
    req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? req.headers.get("x-real-ip")
  );
}
