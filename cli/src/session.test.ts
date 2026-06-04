import { describe, expect, test, beforeAll, afterAll, beforeEach, afterEach } from "bun:test";
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";

import {
  _resetSessionIdCacheForTests,
  cleanupSession,
  createSession,
  createSkillSymlink,
  getCurrentSessionId,
  getClaudeSkillsDir,
  getSessionDir,
  getFullPoundSkillsPath,
  getStateFile,
  removeOrphanedSymlinks,
  sweepStaleSessions,
  writeSkillState,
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
const CLAUDE_SKILLS_ROOT = path.join(fakeHome, ".claude", "skills");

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
    expect(getFullPoundSkillsPath()).toBe(SESSION_ROOT);
  });
});

describe("getClaudeSkillsDir", () => {
  test("returns ~/.claude/skills respecting $HOME", () => {
    expect(getClaudeSkillsDir()).toBe(CLAUDE_SKILLS_ROOT);
  });
});

describe("createSkillSymlink", () => {
  afterEach(() => {
    if (fs.existsSync(CLAUDE_SKILLS_ROOT)) {
      fs.rmSync(CLAUDE_SKILLS_ROOT, { recursive: true, force: true });
    }
  });

  test("creates a symlink ~/.claude/skills/<name> pointing to sessionDir", () => {
    const { sessionDir } = createSession();
    createSkillSymlink("my-skill", sessionDir);
    const symlinkPath = path.join(CLAUDE_SKILLS_ROOT, "my-skill");
    expect(fs.lstatSync(symlinkPath).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(symlinkPath)).toBe(sessionDir);
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });

  test("overwrites an existing symlink for the same skill name", () => {
    const { sessionDir: a } = createSession();
    const { sessionDir: b } = createSession();
    createSkillSymlink("my-skill", a);
    createSkillSymlink("my-skill", b);
    const symlinkPath = path.join(CLAUDE_SKILLS_ROOT, "my-skill");
    expect(fs.readlinkSync(symlinkPath)).toBe(b);
    fs.rmSync(a, { recursive: true, force: true });
    fs.rmSync(b, { recursive: true, force: true });
  });

  test("files written through the symlink path land in sessionDir", () => {
    const { sessionDir } = createSession();
    createSkillSymlink("my-skill", sessionDir);
    fs.writeFileSync(path.join(CLAUDE_SKILLS_ROOT, "my-skill", "probe.txt"), "hello");
    expect(fs.readFileSync(path.join(sessionDir, "probe.txt"), "utf8")).toBe("hello");
    fs.rmSync(sessionDir, { recursive: true, force: true });
  });
});

describe("removeOrphanedSymlinks", () => {
  afterEach(() => {
    if (fs.existsSync(CLAUDE_SKILLS_ROOT)) {
      fs.rmSync(CLAUDE_SKILLS_ROOT, { recursive: true, force: true });
    }
  });

  test("is a no-op when ~/.claude/skills/ does not exist", () => {
    expect(() => removeOrphanedSymlinks()).not.toThrow();
  });

  test("removes symlinks pointing into a specific session's pound dir", () => {
    const id = freshUuid();
    const dir = path.join(SESSION_ROOT, id, "abc123");
    fs.mkdirSync(dir, { recursive: true });
    createSkillSymlink("my-skill", dir);
    removeOrphanedSymlinks(id);
    expect(fs.existsSync(path.join(CLAUDE_SKILLS_ROOT, "my-skill"))).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("does not remove symlinks belonging to a different session", () => {
    const id1 = freshUuid();
    const id2 = freshUuid();
    const dir1 = path.join(SESSION_ROOT, id1, "abc");
    const dir2 = path.join(SESSION_ROOT, id2, "def");
    fs.mkdirSync(dir1, { recursive: true });
    fs.mkdirSync(dir2, { recursive: true });
    createSkillSymlink("skill-a", dir1);
    createSkillSymlink("skill-b", dir2);
    removeOrphanedSymlinks(id1);
    expect(fs.existsSync(path.join(CLAUDE_SKILLS_ROOT, "skill-a"))).toBe(false);
    expect(fs.lstatSync(path.join(CLAUDE_SKILLS_ROOT, "skill-b")).isSymbolicLink()).toBe(true);
    fs.rmSync(dir1, { recursive: true, force: true });
    fs.rmSync(dir2, { recursive: true, force: true });
  });

  test("removes all pound symlinks when called without sessionId", () => {
    const id1 = freshUuid();
    const id2 = freshUuid();
    const dir1 = path.join(SESSION_ROOT, id1, "abc");
    const dir2 = path.join(SESSION_ROOT, id2, "def");
    fs.mkdirSync(dir1, { recursive: true });
    fs.mkdirSync(dir2, { recursive: true });
    createSkillSymlink("skill-a", dir1);
    createSkillSymlink("skill-b", dir2);
    removeOrphanedSymlinks();
    expect(fs.existsSync(path.join(CLAUDE_SKILLS_ROOT, "skill-a"))).toBe(false);
    expect(fs.existsSync(path.join(CLAUDE_SKILLS_ROOT, "skill-b"))).toBe(false);
    fs.rmSync(dir1, { recursive: true, force: true });
    fs.rmSync(dir2, { recursive: true, force: true });
  });

  test("does not remove non-symlink entries in ~/.claude/skills/", () => {
    fs.mkdirSync(CLAUDE_SKILLS_ROOT, { recursive: true });
    const realDir = path.join(CLAUDE_SKILLS_ROOT, "real-skill");
    fs.mkdirSync(realDir, { recursive: true });
    fs.writeFileSync(path.join(realDir, "SKILL.md"), "hello");
    removeOrphanedSymlinks();
    expect(fs.existsSync(realDir)).toBe(true);
  });
});

describe("cleanupSession (with symlinks)", () => {
  afterEach(() => {
    if (fs.existsSync(CLAUDE_SKILLS_ROOT)) {
      fs.rmSync(CLAUDE_SKILLS_ROOT, { recursive: true, force: true });
    }
  });

  test("removes symlinks pointing to the cleaned session alongside the pound dir", () => {
    const id = freshUuid();
    const dir = path.join(SESSION_ROOT, id, "abc");
    fs.mkdirSync(dir, { recursive: true });
    createSkillSymlink("my-skill", dir);
    cleanupSession(id);
    expect(fs.existsSync(path.join(SESSION_ROOT, id))).toBe(false);
    expect(fs.existsSync(path.join(CLAUDE_SKILLS_ROOT, "my-skill"))).toBe(false);
  });
});

describe("sweepStaleSessions (with symlinks)", () => {
  afterEach(() => {
    if (fs.existsSync(CLAUDE_SKILLS_ROOT)) {
      fs.rmSync(CLAUDE_SKILLS_ROOT, { recursive: true, force: true });
    }
  });

  test("removes symlinks for swept sessions", () => {
    const id = freshUuid();
    const dir = path.join(SESSION_ROOT, id, "abc");
    fs.mkdirSync(dir, { recursive: true });
    createSkillSymlink("my-skill", dir);
    sweepStaleSessions();
    expect(fs.existsSync(path.join(CLAUDE_SKILLS_ROOT, "my-skill"))).toBe(false);
  });

  test("preserves symlinks for live sessions", () => {
    const selfId = freshUuid();
    process.env.CLAUDE_CODE_SESSION_ID = selfId;
    _resetSessionIdCacheForTests();
    const dir = path.join(SESSION_ROOT, selfId, "abc");
    fs.mkdirSync(dir, { recursive: true });
    createSkillSymlink("live-skill", dir);
    sweepStaleSessions();
    expect(fs.lstatSync(path.join(CLAUDE_SKILLS_ROOT, "live-skill")).isSymbolicLink()).toBe(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe("getStateFile", () => {
  test("returns ~/.pound/active-skill.json respecting $HOME", () => {
    expect(getStateFile()).toBe(path.join(fakeHome, ".pound", "active-skill.json"));
  });
});

describe("writeSkillState", () => {
  test("creates the state file with the given fields", () => {
    const stateFile = path.join(SESSION_ROOT, "state-1", "active-skill.json");
    writeSkillState(stateFile, {
      skillName: "git-helper",
      projectDir: "/Users/otto/myproject",
      skillDir: "/tmp/skill",
    });
    const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    expect(state.skillName).toBe("git-helper");
    expect(state.projectDir).toBe("/Users/otto/myproject");
    expect(state.skillDir).toBe("/tmp/skill");
  });

  test("creates parent directories if missing", () => {
    const nested = path.join(SESSION_ROOT, "deeply", "nested", "active-skill.json");
    writeSkillState(nested, { skillName: "x", projectDir: "/x", skillDir: "/x" });
    expect(fs.existsSync(nested)).toBe(true);
  });

  test("overwrites an existing state file", () => {
    const stateFile = path.join(SESSION_ROOT, "state-2", "active-skill.json");
    writeSkillState(stateFile, { skillName: "first", projectDir: "/a", skillDir: "/a" });
    writeSkillState(stateFile, { skillName: "second", projectDir: "/b", skillDir: "/b" });
    const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    expect(state.skillName).toBe("second");
  });
});
