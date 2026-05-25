import { describe, expect, test, afterEach } from "bun:test";
import fs from "fs";
import path from "path";
import os from "os";

import { createSession } from "./session";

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
