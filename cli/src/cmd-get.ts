import fs from "fs";
import path from "path";
import unzipper from "unzipper";

import { createSession } from "./session";
import { parseError } from "./config";

export type CmdGetOpts = { apiBase: string; apiKey: string };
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
  const res = await fetch(`${opts.apiBase}/skills/${skillName}`, {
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
  const content = fs.readFileSync(skillPath, "utf8");
  process.stdout.write(content);

  if (fs.existsSync(path.join(sessionDir, "setup.sh"))) {
    process.stdout.write(
      "\n[pound] setup.sh found — run it inside the sandbox to complete installation. Do not auto-execute it.\n"
    );
  }

  return { sessionDir };
}
