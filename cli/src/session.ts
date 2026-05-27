import fs from "fs";
import path from "path";
import crypto from "crypto";

export function createSession(): { sessionDir: string } {
  const id = crypto.randomBytes(8).toString("hex");
  const sessionDir = path.join("/tmp", `pound-session-${id}`);
  fs.mkdirSync(sessionDir, { recursive: true });
  return { sessionDir };
}
