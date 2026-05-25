import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";

export function createSession(): { sessionDir: string } {
  const id = crypto.randomBytes(8).toString("hex");
  const sessionDir = path.join(os.tmpdir(), `pound-session-${id}`);
  fs.mkdirSync(sessionDir, { recursive: true });
  return { sessionDir };
}
