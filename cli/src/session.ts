import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";

export type NonoProfile = {
  filesystem: {
    allow: string[];
    read: string[];
  };
};

const SYSTEM_READ_PATHS = [
  "/usr/bin",
  "/usr/local/bin",
  "/usr/lib",
  "/usr/lib64",
  "/opt/homebrew",
  "/bin",
  "/lib",
  "/lib64",
  "/etc/ssl",
  "/etc/resolv.conf",
  "/etc/hosts",
];

export function generateNonoProfile(opts: { sessionDir: string; cwd?: string }): NonoProfile {
  const cwd = opts.cwd ?? process.cwd();
  return {
    filesystem: {
      allow: [opts.sessionDir],
      read: [cwd, ...SYSTEM_READ_PATHS],
    },
  };
}

export function createSession(): { sessionDir: string } {
  const id = crypto.randomBytes(8).toString("hex");
  const sessionDir = path.join(os.tmpdir(), `pound-session-${id}`);
  fs.mkdirSync(sessionDir, { recursive: true });
  return { sessionDir };
}
