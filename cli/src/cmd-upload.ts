import fs from "fs";
import path from "path";

import { parseError } from "./config";

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export type CmdUploadOpts = {
  apiBase: string;
  apiKey: string;
  fetch?: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>;
};

export async function cmdUpload(
  filePath: string,
  args: string[],
  opts: CmdUploadOpts
): Promise<void> {
  const isPublic = args.includes("--public") ? true : args.includes("--private") ? false : null;
  if (isPublic === null) throw new Error("Specify --public or --private");

  const slugIdx = args.indexOf("--slug");
  const slug = slugIdx !== -1 ? args[slugIdx + 1] : undefined;

  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 4 || !buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
    throw new Error(
      "file is not a valid ZIP. Run `pound add` via the pound skill to have Claude prepare the bundle automatically."
    );
  }

  const formData = new FormData();
  if (slug) formData.append("slug", slug);
  formData.append("isPublic", String(isPublic));
  formData.append("file", new Blob([buffer], { type: "application/zip" }), path.basename(filePath));

  const fetchImpl = opts.fetch ?? fetch;
  const res = await fetchImpl(`${opts.apiBase}/skills/create`, {
    method: "POST",
    headers: { "x-api-key": opts.apiKey },
    body: formData,
  });

  if (!res.ok) {
    const body = await res.text();
    const label = slug ?? path.basename(filePath);
    throw new Error(`Upload of "${label}" failed — ${parseError(res.status, body)}`);
  }

  const { slug: namespacedSlug } = (await res.json()) as { slug: string; isPublic: boolean };
  process.stdout.write(`Uploaded: ${namespacedSlug}\n`);
}
