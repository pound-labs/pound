import { z } from "zod";
import { createHandler, HttpError } from "../../../../lib/handler";
import { getLogger } from "../../../../lib/logger";

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID!;

const githubDeviceCodeSchema = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_uri: z.string(),
  expires_in: z.number(),
  interval: z.number(),
  error: z.string().optional(),
});

export default createHandler({
  method: "POST",
  schema: z.object({}),
  parseInput: () => ({}),
  handle: async (_, req) => {
    const res = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: GITHUB_CLIENT_ID, scope: "read:user" }),
    });

    if (!res.ok) throw new HttpError(502, "GitHub device auth unavailable");

    const data = githubDeviceCodeSchema.parse(await res.json());

    if (data.error) throw new HttpError(502, "GitHub device auth failed");

    getLogger(req).info("signup.start", { userCode: data.user_code });

    return {
      device_code: data.device_code,
      user_code: data.user_code,
      verification_uri: data.verification_uri,
      expires_in: data.expires_in,
      interval: data.interval,
    };
  },
});
