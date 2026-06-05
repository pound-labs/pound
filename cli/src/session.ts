import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { execSync } from "child_process";

const LOCAL_PREFIX = "local-";

let _sessionId: string | null = null;

// CLAUDE_CODE_SESSION_ID is the authoritative session id when running under
// Claude Code. Outside of it we generate a per-process random id so the
// command still works — but those dirs aren't sweepable and only get cleaned
// up by `pound cleanup --all`.
export function getCurrentSessionId(): string {
  if (_sessionId) return _sessionId;
  const claudeCodeSessionId = process.env.CLAUDE_CODE_SESSION_ID;
  _sessionId =
    claudeCodeSessionId && claudeCodeSessionId.length > 0
      ? claudeCodeSessionId
      : `${LOCAL_PREFIX}${crypto.randomBytes(8).toString("hex")}`;
  return _sessionId;
}

// Computed lazily, honoring $HOME, so tests can redirect to an isolated dir.
// Bun's os.homedir() ignores $HOME; reading it ourselves keeps tests sane.
export function getFullPoundSkillsPath(): string {
  return path.join(process.env.HOME ?? os.homedir(), ".pound", "skills");
}

export function getClaudeSkillsDir(): string {
  return path.join(process.env.HOME ?? os.homedir(), ".claude", "skills");
}

// State written by `pound get` so the always-registered sandbox hooks know
// which skill is active and which dirs to allow. Absent = no active skill =
// hooks are no-ops.
export function getStateFile(): string {
  return path.join(process.env.HOME ?? os.homedir(), ".pound", "active-skill.json");
}

export interface SkillState {
  skillName: string;
  projectDir: string;
  skillDir: string;
}

export function writeSkillState(stateFile: string, state: SkillState): void {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

export function createSkillSymlink(skillName: string, sessionDir: string): void {
  const claudeSkillsDir = getClaudeSkillsDir();
  fs.mkdirSync(claudeSkillsDir, { recursive: true });
  const symlinkPath = path.join(claudeSkillsDir, skillName);
  // We must remove the path, if a symlink already exists it would fail to create.
  fs.rmSync(symlinkPath, { recursive: true, force: true });
  fs.symlinkSync(sessionDir, symlinkPath);
}

// Removes symlinks in ~/.claude/skills/ that point into ~/.pound/skills/<sessionId>/
// (or all pound-managed symlinks when sessionId is omitted).
export function removeOrphanedSymlinks(sessionId?: string): void {
  const claudeSkillsDir = getClaudeSkillsDir();
  if (!fs.existsSync(claudeSkillsDir)) return;
  const poundSkillsDir = getFullPoundSkillsPath();
  const prefix = sessionId ? path.join(poundSkillsDir, sessionId) : poundSkillsDir;
  for (const entry of fs.readdirSync(claudeSkillsDir)) {
    const fullPath = path.join(claudeSkillsDir, entry);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(fullPath);
    } catch {
      continue;
    }
    if (!stat.isSymbolicLink()) continue;
    let target: string;
    try {
      target = fs.readlinkSync(fullPath);
    } catch {
      continue;
    }
    const resolvedTarget = path.resolve(path.dirname(fullPath), target);
    if (resolvedTarget.startsWith(prefix)) {
      fs.rmSync(fullPath, { force: true });
    }
  }
}

/**
 * Returns full path for a skill (e.g. /User/frank/.pound/skills/<session-id>/...)
 */
export function getSessionDir(id: string = getCurrentSessionId()): string {
  return path.join(getFullPoundSkillsPath(), id);
}

// Each call returns a fresh subdir inside the current session dir so multiple
// skills fetched in the same session don't collide. Cleanup happens one level
// up so a single rm clears everything for that session at once.
export function createSession(): { sessionDir: string } {
  const workdir = path.join(getSessionDir(), crypto.randomBytes(4).toString("hex"));
  fs.mkdirSync(workdir, { recursive: true });
  return { sessionDir: workdir };
}

export function cleanupSession(id: string): void {
  if (!id) return;
  removeOrphanedSymlinks(id);
  const dir = getSessionDir(id);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Returns true when some live process still owns this session id. Only
// CLAUDE_CODE_SESSION_ID-shaped (UUID) ids can be checked — for anything else
// we conservatively keep the dir.
function isOwnerAlive(id: string): boolean {
  if (!UUID_RE.test(id)) return true;
  const needle = `CLAUDE_CODE_SESSION_ID=${id}`;
  try {
    return process.platform === "linux"
      ? someLinuxProcessHasEnv(needle)
      : someBsdProcessHasEnv(needle);
  } catch {
    // If we can't inspect processes (rare), conservatively keep the dir.
    return true;
  }
}

// BSD `ps E` (macOS, *BSD) dumps each process's environment inline after argv.
function someBsdProcessHasEnv(needle: string): boolean {
  const output = execSync("ps Ewwo command= -A", {
    stdio: ["ignore", "pipe", "ignore"],
  }).toString();
  return output.includes(needle);
}

// Linux exposes each process's environment as NUL-separated KEY=value pairs
// at /proc/<pid>/environ. We can only read entries owned by our uid (or root).
function someLinuxProcessHasEnv(needle: string): boolean {
  for (const entry of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const env = fs.readFileSync(`/proc/${entry}/environ`, "utf8");
      if (env.includes(needle)) return true;
    } catch {
      // Process exited mid-scan, or it belongs to another user — skip.
    }
  }
  return false;
}

/**
 * If there are any skills from a session that has died and was not cleaned up by the
 * sessionEndHook, then this will clean up those sessions and folders.
 */
export function sweepStaleSessions(): string[] {
  const poundSkillsDir = getFullPoundSkillsPath();
  if (!fs.existsSync(poundSkillsDir)) return [];
  const removed: string[] = [];
  const self = getCurrentSessionId();
  for (const entry of fs.readdirSync(poundSkillsDir)) {
    if (entry === self) continue;
    if (isOwnerAlive(entry)) continue;
    removeOrphanedSymlinks(entry);
    fs.rmSync(path.join(poundSkillsDir, entry), { recursive: true, force: true });
    removed.push(entry);
  }
  return removed;
}

// Test-only: reset cached session id so tests can mutate env between cases.
export function _resetSessionIdCacheForTests(): void {
  _sessionId = null;
}
