import { z } from "zod";
import { eq } from "drizzle-orm";
import { createHandler, HttpError } from "../../../../lib/handler";
import { db } from "../../../../db";
import { users } from "../../../../db/schema";
import { hashApiKey } from "../../../../lib/crypto";
import { getLogger } from "../../../../lib/logger";

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID!;
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET!;

const githubTokenSchema = z.object({
  access_token: z.string().optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

const githubUserSchema = z.object({
  id: z.number(),
  login: z.string(),
});

export default createHandler({
  method: "POST",
  schema: z.object({
    device_code: z.string().min(1),
  }),
  parseInput: async (req) => {
    try {
      return await req.json();
    } catch {
      return {};
    }
  },
  handle: async ({ device_code }, req) => {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });

    if (!tokenRes.ok) throw new HttpError(502, "GitHub token exchange failed");

    const tokenData = githubTokenSchema.parse(await tokenRes.json());

    if (tokenData.error === "authorization_pending" || tokenData.error === "slow_down") {
      return { pending: true };
    }

    if (tokenData.error) {
      throw new HttpError(400, tokenData.error_description ?? tokenData.error);
    }

    if (!tokenData.access_token) throw new HttpError(502, "No access token received");

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "pound-cli/1.0",
      },
    });

    if (!userRes.ok) throw new HttpError(502, "Failed to fetch GitHub user info");

    const ghUser = githubUserSchema.parse(await userRes.json());
    const githubId = String(ghUser.id);
    const username = ghUser.login.toLowerCase().replace(/[^a-z0-9-]/g, "-");

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.githubId, githubId))
      .limit(1)
      .then((rows) => rows[0] ?? null);

    const apiKey = `pound_${crypto.randomUUID().replace(/-/g, "")}`;
    const apiKeyHash = await hashApiKey(apiKey);

    if (existing) {
      await db
        .update(users)
        .set({ apiKeyHash, updatedAt: new Date() })
        .where(eq(users.githubId, githubId));
      getLogger(req).info("signup.complete", {
        action: "login",
        username: existing.username,
        githubId,
      });
      return { username: existing.username, apiKey };
    }

    await db
      .insert(users)
      .values({ username, githubId, apiKeyHash, githubSignedUpAt: new Date() });
    getLogger(req).info("signup.complete", { action: "register", username, githubId });

    return { username, apiKey };
  },
});
