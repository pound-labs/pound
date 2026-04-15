import { z } from "zod";
import { createHandler, HttpError } from "../lib/handler";
import { db } from "../db";
import { users } from "../db/schema";
import { hashApiKey } from "../lib/crypto";
import { getClientIp, usernameSchema } from "../lib";

const signupSchema = z.object({
  username: usernameSchema,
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
    const ip = getClientIp(req) ?? "unknown";

    const apiKey = `pound_${crypto.randomUUID().replace(/-/g, "")}`;
    const apiKeyHash = await hashApiKey(apiKey);

    try {
      await db.insert(users).values({ username: data.username, ip, apiKeyHash });
    } catch (err: any) {
      if (err?.cause?.code === "23505")
        throw new HttpError(409, "Username already exists");
      throw err;
    }

    return { username: data.username, apiKey };
  },
});
