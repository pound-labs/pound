import fs from "fs";

import { cleanupSession, getFullPoundSkillsPath, removeOrphanedSymlinks, sweepStaleSessions } from "./session";

export type CmdCleanupOpts = {
  id?: string;
  all?: boolean;
  fromHookStdin?: boolean;
};

function readAllStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

function nukeAll(): void {
  removeOrphanedSymlinks();
  const root = getFullPoundSkillsPath();
  if (fs.existsSync(root)) fs.rmSync(root, { recursive: true, force: true });
}

function parseHookPayload(raw: string): string | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as { session_id?: unknown };
    return typeof parsed.session_id === "string" && parsed.session_id.length > 0
      ? parsed.session_id
      : null;
  } catch {
    return null;
  }
}

export async function cmdCleanup(opts: CmdCleanupOpts): Promise<void> {
  if (opts.fromHookStdin) {
    const raw = await readAllStdin();
    const id = parseHookPayload(raw);
    if (id) cleanupSession(id);
    return;
  }

  if (opts.all) return nukeAll();

  if (opts.id) return cleanupSession(opts.id);

  sweepStaleSessions();
}
