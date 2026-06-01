import fs from "fs";
import path from "path";

import { parseError } from "./config";
import { buildZip, hasSkillMdAtRoot } from "../../lib/bundle";

export type CmdUploadOpts = {
  apiBase: string;
  apiKey: string;
  fetch?: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>;
};

type ZipPayload = { buffer: Buffer; uploadFilename: string };

function collectFilesRecursively(root: string): Array<{ absolute: string; relative: string }> {
  const out: Array<{ absolute: string; relative: string }> = [];
  const stack: Array<{ dir: string; prefix: string }> = [{ dir: root, prefix: "" }];
  while (stack.length > 0) {
    const { dir, prefix } = stack.pop()!;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      // Skip dotfiles — .DS_Store, .git, etc. are noise inside a skill bundle.
      if (entry.name.startsWith(".")) continue;
      const absolute = path.join(dir, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        stack.push({ dir: absolute, prefix: relative });
      } else if (entry.isFile()) {
        out.push({ absolute, relative });
      }
      // Symlinks and other types are skipped.
    }
  }
  return out;
}

async function buildSkillBundle(inputPath: string): Promise<ZipPayload> {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(inputPath);
  } catch {
    throw new Error(`Cannot read ${inputPath}: no such file or directory.`);
  }

  if (stat.isDirectory()) {
    const files = collectFilesRecursively(inputPath);
    const hasRootSkillMd = files.some((f) => f.relative === "SKILL.md");
    if (!hasRootSkillMd) {
      throw new Error(`Directory ${inputPath} must contain a SKILL.md file at its top level.`);
    }
    const entries = files.map((f) => ({
      name: f.relative,
      data: fs.readFileSync(f.absolute),
    }));
    return {
      buffer: buildZip(entries),
      uploadFilename: `${path.basename(inputPath)}.zip`,
    };
  }

  const ext = path.extname(inputPath).toLowerCase();

  if (ext === ".zip") {
    const buffer = fs.readFileSync(inputPath);
    if (!(await hasSkillMdAtRoot(buffer))) {
      throw new Error(
        `ZIP ${inputPath} must contain a SKILL.md file at its top level (not inside a subfolder).`
      );
    }
    return { buffer, uploadFilename: path.basename(inputPath) };
  }

  if (ext === ".md") {
    const content = fs.readFileSync(inputPath, "utf8");
    return {
      buffer: buildZip([{ name: "SKILL.md", data: content }]),
      uploadFilename: `${path.basename(inputPath, ".md")}.zip`,
    };
  }

  throw new Error(
    `Unsupported input ${inputPath}. Pass a .md file, a .zip file, or a directory containing SKILL.md.`
  );
}

export async function cmdUpload(
  filePath: string,
  args: string[],
  opts: CmdUploadOpts
): Promise<void> {
  const isPublic = args.includes("--public") ? true : args.includes("--private") ? false : null;
  if (isPublic === null) throw new Error("Specify --public or --private");

  const slugIdx = args.indexOf("--slug");
  const slug = slugIdx !== -1 ? args[slugIdx + 1] : undefined;

  const { buffer, uploadFilename } = await buildSkillBundle(filePath);

  const formData = new FormData();
  if (slug) formData.append("slug", slug);
  formData.append("isPublic", String(isPublic));
  formData.append(
    "file",
    new Blob([new Uint8Array(buffer)], { type: "application/zip" }),
    uploadFilename
  );

  const fetchImpl = opts.fetch ?? fetch;
  const res = await fetchImpl(`${opts.apiBase}/skills/create`, {
    method: "POST",
    headers: { "x-api-key": opts.apiKey },
    body: formData,
  });

  if (!res.ok) {
    const body = await res.text();
    const label = slug ?? uploadFilename;
    throw new Error(`Upload of "${label}" failed — ${parseError(res.status, body)}`);
  }

  const { slug: namespacedSlug } = (await res.json()) as { slug: string; isPublic: boolean };
  process.stdout.write(`Uploaded: ${namespacedSlug}\n`);
}
