import { db } from "../../db";
import { users } from "../../db/schema";
import { eq } from "drizzle-orm";
import { HttpError, Middleware } from "../handler";
import { hashApiKey } from "../lib/crypto";
import { getClientIp } from "../lib/request";

export const requireAuth: Middleware = async (req) => {
  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) throw new HttpError(401, "Missing API key");

  const ip = getClientIp(req);

  console.log("Headers: ", req.headers);
  console.log("IP: ", ip);

  if (!ip) throw new HttpError(400, "Could not determine client IP address");

  const apiKeyHash = await hashApiKey(apiKey);
  const user = await db
    .select()
    .from(users)
    .where(eq(users.apiKeyHash, apiKeyHash))
    .then((rows) => rows[0] ?? null);

  if (!user) throw new HttpError(401, "Invalid API key");
  if (user.ip !== ip) throw new HttpError(403, "IP address does not match registered address");
};
