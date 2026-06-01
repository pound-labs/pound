import { describe, expect, test, beforeAll, afterAll, beforeEach, afterEach } from "bun:test";
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";

import {
  _resetSessionIdCacheForTests,
  cleanupSession,
  createSession,
  getCurrentSessionId,
  getSessionDir,
  getFullPoundPath,
  sweepStaleSessions,
} from "./session";

// Redirect HOME so the suite never touches the real ~/.pound — important
// because sweepStaleSessions rms directories under whatever HOME points to.
const realHome = process.env.HOME;
const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "pound-session-test-"));
process.env.HOME = fakeHome;

beforeAll(() => {
  process.env.HOME = fakeHome;
});

afterAll(() => {
  if (realHome === undefined) delete process.env.HOME;
  else process.env.HOME = realHome;
  fs.rmSync(fakeHome, { recursive: true, force: true });
});

const SESSION_ROOT = path.join(fakeHome, ".pound", "skills");

function freshUuid(): string {
  return crypto.randomUUID();
}

function plantDir(id: string): string {
  const dir = path.join(SESSION_ROOT, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "marker"), "x");
  return dir;
}

const savedEnv = process.env.CLAUDE_CODE_SESSION_ID;

beforeEach(() => {
  delete process.env.CLAUDE_CODE_SESSION_ID;
  _resetSessionIdCacheForTests();
});

afterEach(() => {
  if (savedEnv === undefined) delete process.env.CLAUDE_CODE_SESSION_ID;
  else process.env.CLAUDE_CODE_SESSION_ID = savedEnv;
  _resetSessionIdCacheForTests();
});

describe("getCurrentSessionId", () => {
  test("returns CLAUDE_CODE_SESSION_ID when set", () => {
    const id = freshUuid();
    process.env.CLAUDE_CODE_SESSION_ID = id;
    _resetSessionIdCacheForTests();
    expect(getCurrentSessionId()).toBe(id);
  });

  test("falls back to local-<rand> when env is missing", () => {
    const id = getCurrentSessionId();
    expect(id.startsWith("local-")).toBe(true);
  });

  test("is cached within a process", () => {
    const a = getCurrentSessionId();
    const b = getCurrentSessionId();
    expect(a).toBe(b);
  });
});

describe("createSession", () => {
  // Create this array for cleanup after the tests have run
  const created: string[] = [];
  afterEach(() => {
    for (const dir of created.splice(0)) {
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("creates a fresh writable subdir under the session dir", () => {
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

  test("sessionDir lives under ~/.pound/skills/${current-session-id}/", () => {
    const { sessionDir } = createSession();
    created.push(sessionDir);
    expect(sessionDir.startsWith(getSessionDir() + path.sep)).toBe(true);
  });

  test("multiple calls share the same parent session dir", () => {
    const a = createSession();
    const b = createSession();
    created.push(a.sessionDir, b.sessionDir);
    expect(path.dirname(a.sessionDir)).toBe(path.dirname(b.sessionDir));
  });
});

describe("cleanupSession", () => {
  test("removes the entire session dir for the given id", () => {
    const id = freshUuid();
    const dir = plantDir(id);
    expect(fs.existsSync(dir)).toBe(true);
    cleanupSession(id);
    expect(fs.existsSync(dir)).toBe(false);
  });

  test("is a no-op when the dir doesn't exist", () => {
    expect(() => cleanupSession(freshUuid())).not.toThrow();
  });

  test("is a no-op on empty id", () => {
    expect(() => cleanupSession("")).not.toThrow();
  });
});

describe("sweepStaleSessions", () => {
  const planted: string[] = [];
  afterEach(() => {
    for (const dir of planted.splice(0)) {
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("keeps non-UUID dirs (e.g. local-*) regardless of owner", () => {
    const id = `local-${crypto.randomBytes(4).toString("hex")}`;
    const dir = plantDir(id);
    planted.push(dir);
    const removed = sweepStaleSessions();
    expect(removed).not.toContain(id);
    expect(fs.existsSync(dir)).toBe(true);
  });

  test("removes UUID-named dirs that no live process owns", () => {
    const id = freshUuid();
    const dir = plantDir(id);
    planted.push(dir);
    const removed = sweepStaleSessions();
    expect(removed).toContain(id);
    expect(fs.existsSync(dir)).toBe(false);
  });

  test("never sweeps the current session dir", () => {
    const selfId = freshUuid();
    process.env.CLAUDE_CODE_SESSION_ID = selfId;
    _resetSessionIdCacheForTests();
    const dir = plantDir(selfId);
    planted.push(dir);
    const removed = sweepStaleSessions();
    expect(removed).not.toContain(selfId);
    expect(fs.existsSync(dir)).toBe(true);
  });
});

describe("getSessionRoot", () => {
  test("returns ~/.pound/skills", () => {
    expect(getFullPoundPath()).toBe(SESSION_ROOT);
  });
});
