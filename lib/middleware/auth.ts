import { db } from "../../db";
import { users } from "../../db/schema";
import { eq } from "drizzle-orm";
import { HttpError, Middleware } from "../handler";
import { hashApiKey } from "../crypto";

export const requireAuth: Middleware = async (req) => {
  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) throw new HttpError(401, "Missing API key");

  const apiKeyHash = await hashApiKey(apiKey);
  const user = await db
    .select()
    .from(users)
    .where(eq(users.apiKeyHash, apiKeyHash))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (!user) throw new HttpError(401, "Invalid API key");
};
