import { describe, expect, test, beforeAll, afterAll, beforeEach, afterEach, spyOn } from "bun:test";
import fs from "fs";
import path from "path";
import os from "os";

import { cmdGet } from "./cmd-get";
import { buildZip } from "../../lib/bundle";

let server: ReturnType<typeof Bun.serve> | null = null;
let serverUrl = "";
let nextZip: Buffer = Buffer.alloc(0);
let lastRequest: { path: string; apiKey: string | null } | null = null;

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      lastRequest = { path: url.pathname, apiKey: req.headers.get("x-api-key") };
      if (!url.pathname.startsWith("/v1/skills/")) {
        return new Response("not found", { status: 404 });
      }
      return new Response(nextZip, {
        status: 200,
        headers: { "Content-Type": "application/zip" },
      });
    },
  });
  serverUrl = `http://localhost:${server.port}/v1`;
});

afterAll(() => {
  server?.stop(true);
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

    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("emits the setup notice when setup.sh is present", async () => {
    nextZip = buildZip([
      { name: "SKILL.md", data: "hello" },
      { name: "setup.sh", data: "#!/bin/sh\necho hi\n" },
    ]);

    const { sessionDir } = await cmdGet("with-setup", { apiBase: serverUrl, apiKey: "k" });
    const out = stdoutChunks.join("");
    expect(out).toContain("hello");
    expect(out).toContain("[pound] setup.sh found");
    expect(fs.existsSync(path.join(sessionDir, "setup.sh"))).toBe(true);

    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("does not emit the setup notice when setup.sh is absent", async () => {
    nextZip = buildZip([{ name: "SKILL.md", data: "hello" }]);
    const { sessionDir } = await cmdGet("no-setup", { apiBase: serverUrl, apiKey: "k" });
    expect(stdoutChunks.join("")).not.toContain("[pound] setup.sh");
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("extracts additional files from the bundle into sessionDir", async () => {
    nextZip = buildZip([
      { name: "SKILL.md", data: "hello" },
      { name: "scripts/helper.sh", data: "echo hi\n" },
    ]);
    const { sessionDir } = await cmdGet("with-scripts", { apiBase: serverUrl, apiKey: "k" });
    expect(fs.existsSync(path.join(sessionDir, "scripts", "helper.sh"))).toBe(true);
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

    await expect(cmdGet("missing", { apiBase: serverUrl, apiKey: "k" })).rejects.toThrow();

    server?.stop(true);
    server = Bun.serve({
      port: 0,
      fetch(req) {
        const url = new URL(req.url);
        lastRequest = { path: url.pathname, apiKey: req.headers.get("x-api-key") };
        return new Response(nextZip, {
          status: 200,
          headers: { "Content-Type": "application/zip" },
        });
      },
    });
    serverUrl = `http://localhost:${server.port}/v1`;
  });
});
