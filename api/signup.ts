export const config = { runtime: "edge" };

import { z } from "zod";
import { createHandler, HttpError } from "../lib/handler";
import { db } from "../db";
import { users } from "../db/schema";
import { hashApiKey } from "../lib/crypto";
import { getClientIp } from "../lib";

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
    const ip = getClientIp(req);

    if (!ip) throw new HttpError(400, "Could not determine client IP address");

    const apiKey = `pound_${crypto.randomUUID().replace(/-/g, "")}`;
    const apiKeyHash = await hashApiKey(apiKey);

    try {
      await db.insert(users).values({ username: data.username, ip, apiKeyHash });
    } catch (err: any) {
      const constraint = err?.cause?.constraint;
      if (constraint === "users_ip_unique")
        throw new HttpError(409, "An account already exists from this IP address");
      if (constraint === "users_username_unique")
        throw new HttpError(409, "Username already exists");
      throw err;
    }

    return { username: data.username, apiKey };
  },
});
