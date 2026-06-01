import {
  describe,
  expect,
  test,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  spyOn,
} from "bun:test";
import fs from "fs";
import path from "path";
import os from "os";

import { cmdUpload } from "./cmd-upload";
import { buildZip, listZipEntries } from "../../lib/bundle";

type CapturedRequest = {
  method: string;
  path: string;
  apiKey: string | null;
  contentType: string | null;
  formFields: Record<string, string>;
  files: Array<{ field: string; filename: string; content: Buffer; type: string }>;
};

let server: ReturnType<typeof Bun.serve> | null = null;
let serverUrl = "";
let lastRequest: CapturedRequest | null = null;
let responseStatus = 200;
let responseBody = JSON.stringify({ slug: "tester/my-skill", isPublic: true });

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const captured: CapturedRequest = {
        method: req.method,
        path: url.pathname,
        apiKey: req.headers.get("x-api-key"),
        contentType: req.headers.get("content-type"),
        formFields: {},
        files: [],
      };

      try {
        const fd = await req.formData();
        for (const [key, value] of fd.entries() as Iterable<[string, string | File]>) {
          if (typeof value === "string") {
            captured.formFields[key] = value;
          } else {
            const buf = Buffer.from(await value.arrayBuffer());
            captured.files.push({
              field: key,
              filename: value.name,
              content: buf,
              type: value.type,
            });
          }
        }
      } catch {}

      lastRequest = captured;
      return new Response(responseBody, {
        status: responseStatus,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  serverUrl = `http://localhost:${server.port}/v1`;
});

afterAll(() => {
  server?.stop(true);
});

let stdoutChunks: string[] = [];
let stderrChunks: string[] = [];
let stdoutSpy: ReturnType<typeof spyOn> | null = null;
let stderrSpy: ReturnType<typeof spyOn> | null = null;

beforeEach(() => {
  stdoutChunks = [];
  stderrChunks = [];
  stdoutSpy = spyOn(process.stdout, "write").mockImplementation((chunk: any) => {
    stdoutChunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  });
  stderrSpy = spyOn(process.stderr, "write").mockImplementation((chunk: any) => {
    stderrChunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  });
  responseStatus = 200;
  responseBody = JSON.stringify({ slug: "tester/my-skill", isPublic: true });
  lastRequest = null;
});

afterEach(() => {
  stdoutSpy?.mockRestore();
  stderrSpy?.mockRestore();
});

const tmpPaths: string[] = [];
afterEach(() => {
  for (const p of tmpPaths.splice(0)) {
    if (!fs.existsSync(p)) continue;
    const stat = fs.statSync(p);
    if (stat.isDirectory()) fs.rmSync(p, { recursive: true, force: true });
    else fs.unlinkSync(p);
  }
});

function writeTmpFile(content: Buffer | string, suffix: string): string {
  const p = path.join(
    os.tmpdir(),
    `pound-cmd-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${suffix}`
  );
  fs.writeFileSync(p, content);
  tmpPaths.push(p);
  return p;
}

function makeTmpDir(files: Array<{ name: string; data: string }>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pound-cmd-upload-dir-"));
  tmpPaths.push(dir);
  for (const f of files) {
    const full = path.join(dir, f.name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, f.data);
  }
  return dir;
}

describe("cmdUpload", () => {
  test("uploads a .zip with SKILL.md at root unchanged", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmpFile(zip, ".zip");

    await cmdUpload(zipPath, ["--public", "--slug", "my-skill"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    expect(lastRequest).toBeTruthy();
    expect(lastRequest!.path).toBe("/v1/skills/create");
    expect(lastRequest!.formFields.slug).toBe("my-skill");
    expect(lastRequest!.formFields.isPublic).toBe("true");
    expect(lastRequest!.files[0].content.equals(zip)).toBe(true);
    expect(stdoutChunks.join("")).toContain("Uploaded: tester/my-skill");
  });

  test("rejects a .zip that doesn't have SKILL.md at the top level", async () => {
    const zip = buildZip([{ name: "nested/SKILL.md", data: "hi" }]);
    const zipPath = writeTmpFile(zip, ".zip");

    expect(
      cmdUpload(zipPath, ["--public", "--slug", "x"], { apiBase: serverUrl, apiKey: "k" })
    ).rejects.toThrow(/SKILL\.md.*top level/);
    expect(lastRequest).toBeNull();
  });

  test("wraps a .md file into a single-entry ZIP named SKILL.md", async () => {
    const mdPath = writeTmpFile("# Hello from the markdown file", ".md");

    await cmdUpload(mdPath, ["--private", "--slug", "from-md"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    expect(lastRequest!.files).toHaveLength(1);
    const entries = await listZipEntries(lastRequest!.files[0].content);
    expect(entries).toEqual(["SKILL.md"]);
  });

  test("zips a directory with files at the root (no parent-dir prefix)", async () => {
    const dir = makeTmpDir([
      { name: "SKILL.md", data: "# top-level skill" },
      { name: "scripts/main.sh", data: "echo hi\n" },
    ]);

    await cmdUpload(dir, ["--private", "--slug", "from-dir"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    const entries = await listZipEntries(lastRequest!.files[0].content);
    expect(entries.sort()).toEqual(["SKILL.md", "scripts/main.sh"].sort());
  });

  test("rejects a directory without a SKILL.md at its top level", async () => {
    const dir = makeTmpDir([{ name: "nested/SKILL.md", data: "hi" }]);

    expect(
      cmdUpload(dir, ["--private", "--slug", "x"], { apiBase: serverUrl, apiKey: "k" })
    ).rejects.toThrow(/SKILL\.md.*top level/);
    expect(lastRequest).toBeNull();
  });

  test("rejects a directory that excludes dotfiles like .DS_Store", async () => {
    // Dotfiles should never make it into the ZIP.
    const dir = makeTmpDir([
      { name: "SKILL.md", data: "# ok" },
      { name: ".DS_Store", data: "junk" },
      { name: ".git/HEAD", data: "ref: refs/heads/main" },
    ]);

    await cmdUpload(dir, ["--private", "--slug", "no-dots"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    const entries = await listZipEntries(lastRequest!.files[0].content);
    expect(entries).toEqual(["SKILL.md"]);
  });

  test("rejects unsupported file types", async () => {
    const txtPath = writeTmpFile("just text", ".txt");

    expect(
      cmdUpload(txtPath, ["--private", "--slug", "x"], { apiBase: serverUrl, apiKey: "k" })
    ).rejects.toThrow(/Unsupported input/);
  });

  test("rejects nonexistent paths", async () => {
    expect(
      cmdUpload("/nonexistent/path-xyz", ["--private", "--slug", "x"], {
        apiBase: serverUrl,
        apiKey: "k",
      })
    ).rejects.toThrow(/no such file or directory/);
  });

  test("omits the slug form field when --slug is not provided", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmpFile(zip, ".zip");

    await cmdUpload(zipPath, ["--private"], { apiBase: serverUrl, apiKey: "k" });

    expect(lastRequest!.formFields.slug).toBeUndefined();
    expect(lastRequest!.formFields.isPublic).toBe("false");
  });

  test("prints the slug returned by the server, not the locally passed one", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmpFile(zip, ".zip");
    responseBody = JSON.stringify({ slug: "tester/my-cool-skill", isPublic: false });

    await cmdUpload(zipPath, ["--private", "--slug", "My Cool Skill"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    expect(stdoutChunks.join("")).toContain("Uploaded: tester/my-cool-skill");
  });

  test("requires either --public or --private", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmpFile(zip, ".zip");

    expect(
      cmdUpload(zipPath, ["--slug", "x"], { apiBase: serverUrl, apiKey: "k" })
    ).rejects.toThrow();
    expect(lastRequest).toBeNull();
  });

  test("propagates server failures with the prescribed prefix", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmpFile(zip, ".zip");
    responseStatus = 400;
    responseBody = "# 400 — Bad Request\n\nbroken\n";

    expect(
      cmdUpload(zipPath, ["--public", "--slug", "broken"], { apiBase: serverUrl, apiKey: "k" })
    ).rejects.toThrow(/Upload of "broken" failed/);
  });
});
