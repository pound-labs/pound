import { db } from "../../db";
import { users } from "../../db/schema";
import { eq } from "drizzle-orm";
import { HttpError, Middleware } from "../handler";
import { hashApiKey } from "../crypto";

type AuthUser = { id: number; username: string; githubId: string | null };

// Stores authenticated user for the duration of a request
const authContext = new WeakMap<Request, AuthUser>();

export function getAuthUser(req: Request): AuthUser | null {
  return authContext.get(req) ?? null;
}

// Cache hash→user for 60s to avoid a DB round-trip on every request.
// If a key is revoked it stays valid until the TTL expires — acceptable for this use case.
const authCache = new Map<string, { user: AuthUser; expiresAt: number }>();
const AUTH_CACHE_TTL_MS = 60_000;

export const requireAuth: Middleware = async (req) => {
  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) throw new HttpError(401, "Missing API key");

  const apiKeyHash = await hashApiKey(apiKey);

  const cached = authCache.get(apiKeyHash);
  if (cached && cached.expiresAt > Date.now()) {
    authContext.set(req, cached.user);
    return;
  }

  const user = await db
    .select({ id: users.id, username: users.username, githubId: users.githubId })
    .from(users)
    .where(eq(users.apiKeyHash, apiKeyHash))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (!user) throw new HttpError(401, "Invalid API key");

  authCache.set(apiKeyHash, { user, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  authContext.set(req, user);
};

export const requireGitHubAuth: Middleware = async (req) => {
  await requireAuth(req);
  const user = getAuthUser(req);
  if (!user?.githubId) {
    throw new HttpError(403, "GitHub sign-in required. Run: pound signup");
  }
};
