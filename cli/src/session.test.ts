import { describe, expect, test, afterEach } from "bun:test";
import fs from "fs";
import path from "path";
import os from "os";

import { generateNonoProfile, createSession } from "./session";

describe("generateNonoProfile", () => {
  const sessionDir = "/tmp/pound-session-fixture";
  const cwd = "/Users/dev/example-project";

  test("sessionDir is the only entry in allow", () => {
    const profile = generateNonoProfile({ sessionDir, cwd });
    expect(profile.filesystem.allow).toEqual([sessionDir]);
    expect(profile.filesystem.allow).toHaveLength(1);
  });

  test("cwd is in read, not allow", () => {
    const profile = generateNonoProfile({ sessionDir, cwd });
    expect(profile.filesystem.read).toContain(cwd);
    expect(profile.filesystem.allow).not.toContain(cwd);
  });

  test("profile has no deny key", () => {
    const profile = generateNonoProfile({ sessionDir, cwd });
    expect(profile.filesystem).not.toHaveProperty("deny");
  });

  test("includes the expected system read paths", () => {
    const profile = generateNonoProfile({ sessionDir, cwd });
    const expected = [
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
    for (const p of expected) expect(profile.filesystem.read).toContain(p);
  });

  test("read does not contain sessionDir", () => {
    const profile = generateNonoProfile({ sessionDir, cwd });
    expect(profile.filesystem.read).not.toContain(sessionDir);
  });

  test("falls back to process.cwd() if cwd not provided", () => {
    const profile = generateNonoProfile({ sessionDir });
    expect(profile.filesystem.read[0]).toBe(process.cwd());
  });
});

describe("createSession", () => {
  const created: string[] = [];
  afterEach(() => {
    for (const dir of created.splice(0)) {
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("creates a fresh writable session directory", () => {
    const { sessionDir } = createSession();
    created.push(sessionDir);
    expect(fs.existsSync(sessionDir)).toBe(true);
    expect(fs.statSync(sessionDir).isDirectory()).toBe(true);
    fs.writeFileSync(path.join(sessionDir, "probe"), "ok");
    expect(fs.readFileSync(path.join(sessionDir, "probe"), "utf8")).toBe("ok");
  });

  test("each call returns a different sessionDir", () => {
    const a = createSession();
    const b = createSession();
    created.push(a.sessionDir, b.sessionDir);
    expect(a.sessionDir).not.toBe(b.sessionDir);
  });

  test("sessionDir lives under the OS temp dir", () => {
    const { sessionDir } = createSession();
    created.push(sessionDir);
    expect(sessionDir.startsWith(os.tmpdir())).toBe(true);
  });
});
