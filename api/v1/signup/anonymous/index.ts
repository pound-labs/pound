import { z } from "zod";
import { createHandler } from "../../../../lib/handler";
import { db } from "../../../../db";
import { users } from "../../../../db/schema";
import { hashApiKey } from "../../../../lib/crypto";
import { getLogger } from "../../../../lib/logger";

export default createHandler({
  method: "POST",
  schema: z.object({}),
  parseInput: () => ({}),
  handle: async (_, req) => {
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    const username = `anon_${suffix}`;
    const apiKey = `pound_${crypto.randomUUID().replace(/-/g, "")}`;
    const apiKeyHash = await hashApiKey(apiKey);

    await db.insert(users).values({ username, apiKeyHash });
    getLogger(req).info("signup.anonymous", { username });

    return { username, apiKey };
  },
});
