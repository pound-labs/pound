import fs from "fs";
import path from "path";
import unzipper from "unzipper";

import {
  createSession,
  sweepStaleSessions,
  createSkillSymlink,
  getStateFile,
  writeSkillState,
} from "./session";
import { parseError } from "./config";
import { cmpVersion, getCliVersion, getLatestVersionSeen } from "./api";

export type CmdGetOpts = {
  apiBase: string;
  apiKey: string;
  fetch?: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>;
};
export type CmdGetResult = { sessionDir: string };

async function extractZipBuffer(buffer: Buffer, destDir: string): Promise<void> {
  const directory = await unzipper.Open.buffer(buffer);
  for (const file of directory.files) {
    const destPath = path.join(destDir, file.path);
    const resolved = path.resolve(destPath);
    if (!resolved.startsWith(path.resolve(destDir))) continue;
    if (file.type === "Directory") {
      fs.mkdirSync(destPath, { recursive: true });
      continue;
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const content = await file.buffer();
    fs.writeFileSync(destPath, content);
  }
}

export async function cmdGet(skillName: string, opts: CmdGetOpts): Promise<CmdGetResult> {
  try {
    sweepStaleSessions();
  } catch {
    // Best-effort: a sweep failure must not block fetching a skill.
  }

  const fetchImpl = opts.fetch ?? fetch;
  const res = await fetchImpl(`${opts.apiBase}/skills/${skillName}`, {
    headers: { "x-api-key": opts.apiKey },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not fetch skill "${skillName}" — ${parseError(res.status, body)}`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  const { sessionDir } = createSession();
  const zipPath = path.join(sessionDir, "skill.zip");
  fs.writeFileSync(zipPath, buffer);

  await extractZipBuffer(buffer, sessionDir);

  fs.unlinkSync(zipPath);

  const skillPath = path.join(sessionDir, "SKILL.md");
  if (!fs.existsSync(skillPath)) {
    throw new Error(`Bundle for "${skillName}" is missing SKILL.md at the root`);
  }

  // SKILL.md parses this marker to show a CLI upgrade box. Emit it before content.
  const latest = getLatestVersionSeen();
  const ver = getCliVersion();
  if (latest && cmpVersion(ver, latest) < 0) {
    process.stdout.write(`<!-- pound-cli-update: ${ver} → ${latest} -->\n`);
  }

  const content = fs.readFileSync(skillPath, "utf8");

  const nameMatch = content.match(/^name:\s*(\S+)/m);
  const skillBaseName = nameMatch
    ? nameMatch[1]
    : skillName.includes("/")
      ? skillName.split("/").pop()!
      : skillName;
  createSkillSymlink(skillBaseName, sessionDir);

  // Activate the sandbox: the PreToolUse hooks read this to learn which dirs to
  // allow. skillDir is the extracted bundle dir; projectDir is the user's cwd.
  writeSkillState(getStateFile(), {
    skillName: skillBaseName,
    projectDir: process.cwd(),
    skillDir: sessionDir,
  });

  process.stdout.write(content);

  return { sessionDir };
}
