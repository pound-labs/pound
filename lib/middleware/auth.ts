import { db } from "../../db";
import { users } from "../../db/schema";
import { eq } from "drizzle-orm";
import { HttpError, Middleware } from "../handler";
import { hashApiKey } from "../crypto";

// Cache hash→user for 60s to avoid a DB round-trip on every request.
// If a key is revoked it stays valid until the TTL expires — acceptable for this use case.
const authCache = new Map<string, { userId: number; username: string; expiresAt: number }>();
const AUTH_CACHE_TTL_MS = 60_000;

export const requireAuth: Middleware = async (req) => {
  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) throw new HttpError(401, "Missing API key");

  const apiKeyHash = await hashApiKey(apiKey);

  const cached = authCache.get(apiKeyHash);
  if (cached && cached.expiresAt > Date.now()) return;

  const user = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(eq(users.apiKeyHash, apiKeyHash))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (!user) throw new HttpError(401, "Invalid API key");

  authCache.set(apiKeyHash, { userId: user.id, username: user.username, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
};
