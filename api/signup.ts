export const config = { runtime: "edge" };

import { z } from "zod";
import { createHandler, HttpError } from "./handler";
import { db } from "../db";
import { users } from "../db/schema";

async function hashApiKey(key: string): Promise<string> {
  const encoded = new TextEncoder().encode(key);
  const buffer = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const signupSchema = z.object({
  username: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9-]+$/, "Username may only contain letters, numbers, and hyphens"),
});

export default createHandler({
  method: "POST",
  schema: signupSchema,
  parseInput: async (req) => {
    try {
      return await req.json();
    } catch {
      return {};
    }
  },
  handle: async (data, req) => {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
      req.headers.get("x-real-ip");

    if (!ip) throw new HttpError(400, "Could not determine client IP address");

    const apiKey = `pound_${crypto.randomUUID().replace(/-/g, "")}`;
    const apiKeyHash = await hashApiKey(apiKey);

    try {
      await db.insert(users).values({ username: data.username, ip, apiKeyHash });
    } catch (err: any) {
      const constraint = err?.cause?.constraint;
      if (constraint === "users_ip_unique") throw new HttpError(409, "An account already exists from this IP address");
      if (constraint === "users_username_unique") throw new HttpError(409, "Username already exists");
      throw err;
    }

    return { username: data.username, apiKey };
  },
});
