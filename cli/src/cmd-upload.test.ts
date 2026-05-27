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
import { buildZip } from "../../lib/bundle";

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

const tmpFiles: string[] = [];
afterEach(() => {
  for (const p of tmpFiles.splice(0)) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
});

function writeTmp(content: Buffer, suffix: string): string {
  const p = path.join(
    os.tmpdir(),
    `pound-cmd-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${suffix}`
  );
  fs.writeFileSync(p, content);
  tmpFiles.push(p);
  return p;
}

describe("cmdUpload", () => {
  test("sends multipart/form-data with the ZIP file and metadata", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmp(zip, ".zip");

    await cmdUpload(zipPath, ["--public", "--slug", "my-skill"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    expect(lastRequest).toBeTruthy();
    expect(lastRequest!.method).toBe("POST");
    expect(lastRequest!.path).toBe("/v1/skills/create");
    expect(lastRequest!.apiKey).toBe("k");
    expect(lastRequest!.contentType ?? "").toContain("multipart/form-data");
    expect(lastRequest!.formFields.slug).toBe("my-skill");
    expect(lastRequest!.formFields.isPublic).toBe("true");
    expect(lastRequest!.files).toHaveLength(1);
    expect(lastRequest!.files[0].field).toBe("file");
    expect(lastRequest!.files[0].content.equals(zip)).toBe(true);
    expect(stdoutChunks.join("")).toContain("Uploaded: tester/my-skill");
  });

  test("omits the slug form field when --slug is not provided", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmp(zip, ".zip");

    await cmdUpload(zipPath, ["--private"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    expect(lastRequest!.formFields.slug).toBeUndefined();
    expect(lastRequest!.formFields.isPublic).toBe("false");
  });

  test("prints the slug returned by the server, not the locally passed one", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmp(zip, ".zip");
    responseBody = JSON.stringify({ slug: "tester/my-cool-skill", isPublic: false });

    // User passed "My Cool Skill"; server normalized to "my-cool-skill".
    await cmdUpload(zipPath, ["--private", "--slug", "My Cool Skill"], {
      apiBase: serverUrl,
      apiKey: "k",
    });

    expect(stdoutChunks.join("")).toContain("Uploaded: tester/my-cool-skill");
  });

  test("exits non-zero with the prescribed error when the file is not a ZIP", async () => {
    const notZipPath = writeTmp(Buffer.from("# Not a ZIP — just plaintext"), ".md");

    expect(
      cmdUpload(notZipPath, ["--public", "--slug", "x"], {
        apiBase: serverUrl,
        apiKey: "k",
      })
    ).rejects.toThrow(/file is not a valid ZIP/);
    expect(lastRequest).toBeNull();
  });

  test("requires either --public or --private", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmp(zip, ".zip");

    expect(
      cmdUpload(zipPath, ["--slug", "x"], {
        apiBase: serverUrl,
        apiKey: "k",
      })
    ).rejects.toThrow();
    expect(lastRequest).toBeNull();
  });

  test("propagates server failures with the prescribed prefix", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const zipPath = writeTmp(zip, ".zip");
    responseStatus = 400;
    responseBody = "# 400 — Bad Request\n\nbroken\n";

    expect(
      cmdUpload(zipPath, ["--public", "--slug", "broken"], {
        apiBase: serverUrl,
        apiKey: "k",
      })
    ).rejects.toThrow(/Upload of "broken" failed/);
  });
});
