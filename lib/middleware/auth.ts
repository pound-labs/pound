import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { HttpError, Middleware } from "@/lib/handler";
import { hashApiKey } from "@/lib/crypto";
import { bindRequestContext, getLogger } from "@/lib/logger";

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

function attach(req: Request, user: AuthUser, source: "cache" | "db"): void {
  authContext.set(req, user);
  bindRequestContext(req, { userId: user.id, username: user.username });
  getLogger(req).debug("auth.success", { source });
}

export const requireAuth: Middleware = async (req) => {
  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) {
    getLogger(req).warn("auth.failed", { reason: "missing_api_key" });
    throw new HttpError(401, "Missing API key");
  }

  const apiKeyHash = await hashApiKey(apiKey);

  const cached = authCache.get(apiKeyHash);
  if (cached && cached.expiresAt > Date.now()) {
    attach(req, cached.user, "cache");
    return;
  }

  const user = await db
    .select({ id: users.id, username: users.username, githubId: users.githubId })
    .from(users)
    .where(eq(users.apiKeyHash, apiKeyHash))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (!user) {
    getLogger(req).warn("auth.failed", { reason: "invalid_api_key", keyHashPrefix: apiKeyHash.slice(0, 8) });
    throw new HttpError(401, "Invalid API key");
  }

  authCache.set(apiKeyHash, { user, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  attach(req, user, "db");
};

export const requireGitHubAuth: Middleware = async (req) => {
  await requireAuth(req);
  const user = getAuthUser(req);
  if (!user?.githubId) {
    getLogger(req).warn("auth.failed", { reason: "github_required" });
    throw new HttpError(403, "GitHub sign-in required. Run: pound signup");
  }
};
