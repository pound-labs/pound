import { readFileSync } from "fs";
import type { MiddlewareHandler } from "hono";
import { MIN_CLI_VERSION } from "@/lib/constants";
import { bindRequestContext, getLogger } from "@/lib/logger";

const cliPkg = JSON.parse(
  readFileSync(new URL("../../cli/package.json", import.meta.url), "utf-8")
) as { version: string };

export const CLI_LATEST_VERSION = cliPkg.version;

function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

export const cliVersionHeaders: MiddlewareHandler = async (c, next) => {
  const clientVersion = c.req.header("x-pound-cli-version");
  if (clientVersion) bindRequestContext(c.req.raw, { cliVersion: clientVersion });

  if (clientVersion && cmpVersion(clientVersion, MIN_CLI_VERSION) < 0) {
    getLogger(c.req.raw).warn("cli.upgrade_required", {
      clientVersion,
      minVersion: MIN_CLI_VERSION,
      latestVersion: CLI_LATEST_VERSION,
    });
    return c.text(
      `# 426 — Upgrade Required\n\nCLI version ${clientVersion} is below the minimum supported version (${MIN_CLI_VERSION}).\n`,
      426,
      {
        "Content-Type": "text/markdown; charset=utf-8",
        "X-Pound-Latest-Version": CLI_LATEST_VERSION,
      }
    );
  }

  await next();
  c.header("X-Pound-Latest-Version", CLI_LATEST_VERSION);
};
