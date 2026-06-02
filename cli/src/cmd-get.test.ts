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

import { cmdGet } from "./cmd-get";
import { buildZip } from "../../lib/bundle";
import { getClaudeSkillsDir } from "./session";

// Redirect HOME so cmdGet's sweep/createSession never touches the real ~/.pound.
const realHome = process.env.HOME;
const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "pound-cmdget-test-"));
process.env.HOME = fakeHome;

let server: ReturnType<typeof Bun.serve> | null = null;
let serverUrl = "";
let nextZip: Uint8Array = Buffer.alloc(0);
let lastRequest: { path: string; apiKey: string | null } | null = null;

beforeAll(() => {
  process.env.HOME = fakeHome;
  server = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      lastRequest = { path: url.pathname, apiKey: req.headers.get("x-api-key") };
      if (!url.pathname.startsWith("/v1/skills/")) {
        return new Response("not found", { status: 404 });
      }
      return new Response(new Blob([new Uint8Array(nextZip)], { type: "application/zip" }), {
        status: 200,
        headers: { "Content-Type": "application/zip" },
      });
    },
  });
  serverUrl = `http://localhost:${server.port}/v1`;
});

afterAll(() => {
  server?.stop(true);
  if (realHome === undefined) delete process.env.HOME;
  else process.env.HOME = realHome;
  fs.rmSync(fakeHome, { recursive: true, force: true });
});

let stdoutChunks: string[] = [];
let stdoutSpy: ReturnType<typeof spyOn> | null = null;

beforeEach(() => {
  stdoutChunks = [];
  stdoutSpy = spyOn(process.stdout, "write").mockImplementation((chunk: any) => {
    stdoutChunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  });
});

afterEach(() => {
  stdoutSpy?.mockRestore();
});

describe("cmdGet", () => {
  test("downloads ZIP, extracts SKILL.md to sessionDir, deletes skill.zip, writes content to stdout", async () => {
    nextZip = buildZip([{ name: "SKILL.md", data: "hello" }]);

    const { sessionDir } = await cmdGet("my-skill", { apiBase: serverUrl, apiKey: "k" });

    expect(lastRequest?.path).toBe("/v1/skills/my-skill");
    expect(lastRequest?.apiKey).toBe("k");
    expect(fs.existsSync(path.join(sessionDir, "SKILL.md"))).toBe(true);
    expect(fs.readFileSync(path.join(sessionDir, "SKILL.md"), "utf8")).toBe("hello");
    expect(fs.existsSync(path.join(sessionDir, "skill.zip"))).toBe(false);
    expect(stdoutChunks.join("")).toContain("hello");

    // Cleanup
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("extracts additional files from the bundle into sessionDir", async () => {
    nextZip = buildZip([
      { name: "SKILL.md", data: "hello" },
      { name: "scripts/helper.sh", data: "echo hi\n" },
    ]);
    const { sessionDir } = await cmdGet("with-scripts", { apiBase: serverUrl, apiKey: "k" });
    expect(fs.existsSync(path.join(sessionDir, "scripts", "helper.sh"))).toBe(true);

    // Cleanup
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("creates a symlink ~/.claude/skills/<name> pointing to sessionDir using frontmatter name", async () => {
    const skillMd = "---\nname: my-skill\n---\n# My Skill";
    nextZip = buildZip([{ name: "SKILL.md", data: skillMd }]);
    const { sessionDir } = await cmdGet("my-skill", { apiBase: serverUrl, apiKey: "k" });
    const symlinkPath = path.join(getClaudeSkillsDir(), "my-skill");
    expect(fs.lstatSync(symlinkPath).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(symlinkPath)).toBe(sessionDir);
    fs.rmSync(symlinkPath, { force: true });
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("falls back to the slug's last component when SKILL.md has no name field", async () => {
    nextZip = buildZip([{ name: "SKILL.md", data: "# No frontmatter here" }]);
    const { sessionDir } = await cmdGet("owner/bare-skill", { apiBase: serverUrl, apiKey: "k" });
    const symlinkPath = path.join(getClaudeSkillsDir(), "bare-skill");
    expect(fs.lstatSync(symlinkPath).isSymbolicLink()).toBe(true);
    fs.rmSync(symlinkPath, { force: true });
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("files inside sessionDir are accessible via the symlink path", async () => {
    const skillMd = "---\nname: linked-skill\n---\n# Linked";
    nextZip = buildZip([
      { name: "SKILL.md", data: skillMd },
      { name: "bin/tool", data: "#!/bin/sh\necho hi" },
    ]);
    const { sessionDir } = await cmdGet("linked-skill", { apiBase: serverUrl, apiKey: "k" });
    const viaSymlink = path.join(getClaudeSkillsDir(), "linked-skill", "bin", "tool");
    expect(fs.readFileSync(viaSymlink, "utf8")).toBe("#!/bin/sh\necho hi");
    fs.rmSync(path.join(getClaudeSkillsDir(), "linked-skill"), { force: true });
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("throws an error if the server returns a non-2xx status", async () => {
    server?.stop(true);
    server = Bun.serve({
      port: 0,
      fetch() {
        return new Response("# 404 — not found\n", { status: 404 });
      },
    });
    serverUrl = `http://localhost:${server.port}/v1`;

    expect(cmdGet("missing", { apiBase: serverUrl, apiKey: "k" })).rejects.toThrow();

    server?.stop(true);
    server = Bun.serve({
      port: 0,
      fetch(req) {
        const url = new URL(req.url);
        lastRequest = { path: url.pathname, apiKey: req.headers.get("x-api-key") };
        return new Response(new Blob([new Uint8Array(nextZip)]), {
          status: 200,
          headers: { "Content-Type": "application/zip" },
        });
      },
    });
    serverUrl = `http://localhost:${server.port}/v1`;
  });
});
