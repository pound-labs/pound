#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";
import { execSync } from "child_process";

import { API_BASE } from "./config";

const CLAUDE_DIR = path.join(os.homedir(), ".claude");
const SETTINGS_FILE = path.join(CLAUDE_DIR, "settings.json");
const SKILL_DEST = path.join(CLAUDE_DIR, "skills", "pound", "SKILL.md");
const SKILL_SRC = path.join(__dirname, "..", "SKILL.md");
const HOOKS_SRC = path.join(__dirname, "..", "hooks");
const HOOKS_DEST = path.join(CLAUDE_DIR, "skills", "pound", "hooks");
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const PERMISSION = "Bash(pound *)";
export const HOOK_COMMAND = "pound cleanup --from-hook-stdin";
export const HOOK_EVENT = "SessionEnd";
export const SANDBOX_HOOK_EVENT = "PreToolUse";

// matcher → hook script. Always registered; each script is a no-op until a
// Pound skill is active (signalled by ~/.pound/active-skill.json).
const SANDBOX_HOOKS: Array<{ matcher: string; script: string }> = [
  { matcher: "Bash", script: "sandbox-bash.sh" },
  { matcher: "Read|Write|Edit|MultiEdit", script: "sandbox-file.sh" },
  { matcher: "mcp__.*", script: "sandbox-mcp.sh" },
];

type HookEntry = { type: string; command: string };
type HookGroup = { matcher?: string; hooks: HookEntry[] };
type Settings = {
  permissions?: { allow?: string[] };
  hooks?: Record<string, HookGroup[]>;
};

function readSettings(file: string): Settings {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as Settings;
  } catch {
    return {};
  }
}

function writeSettings(file: string, settings: Settings): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2));
}

function installSkill(): void {
  fs.mkdirSync(path.dirname(SKILL_DEST), { recursive: true });
  fs.copyFileSync(SKILL_SRC, SKILL_DEST);
}

export function installPermissionsInto(settings: Settings): Settings {
  const allow = settings.permissions?.allow ?? [];
  if (allow.includes(PERMISSION)) return settings;
  return {
    ...settings,
    permissions: { ...settings.permissions, allow: [...allow, PERMISSION] },
  };
}

export function installHookInto(settings: Settings): Settings {
  const hooks = { ...(settings.hooks ?? {}) };
  const groups = hooks[HOOK_EVENT] ?? [];

  const alreadyInstalled = groups.some((group) =>
    group.hooks.some((h) => h.command === HOOK_COMMAND)
  );
  if (alreadyInstalled) return settings;

  const nextGroups: HookGroup[] = [
    ...groups,
    { hooks: [{ type: "command", command: HOOK_COMMAND }] },
  ];
  hooks[HOOK_EVENT] = nextGroups;
  return { ...settings, hooks };
}

// Copies the sandbox hook scripts into the install location and marks them
// executable. Idempotent — re-running just overwrites with the latest copies.
export function installHooks(hooksDestDir: string, hooksSrcDir: string): void {
  fs.mkdirSync(hooksDestDir, { recursive: true });
  for (const file of fs.readdirSync(hooksSrcDir)) {
    if (!file.endsWith(".sh")) continue;
    const dest = path.join(hooksDestDir, file);
    fs.copyFileSync(path.join(hooksSrcDir, file), dest);
    fs.chmodSync(dest, 0o755);
  }
}

export function installSandboxHooksInto(settings: Settings, hooksDestDir: string): Settings {
  const hooks = { ...(settings.hooks ?? {}) };
  const groups = [...(hooks[SANDBOX_HOOK_EVENT] ?? [])];

  for (const { matcher, script } of SANDBOX_HOOKS) {
    const command = path.join(hooksDestDir, script);
    const alreadyInstalled = groups.some(
      (group) => group.matcher === matcher && group.hooks.some((h) => h.command === command)
    );
    if (alreadyInstalled) continue;
    groups.push({ matcher, hooks: [{ type: "command", command }] });
  }

  hooks[SANDBOX_HOOK_EVENT] = groups;
  return { ...settings, hooks };
}

export function checkNono(): void {
  try {
    execSync("which nono", { stdio: "ignore" });
  } catch {
    console.warn(
      "⚠  Pound: nono not installed — Bash commands from skills won't be kernel-sandboxed.\n   Install: brew install nono"
    );
  }
}

function installPermissionsAndHook(): void {
  let settings = readSettings(SETTINGS_FILE);
  settings = installPermissionsInto(settings);
  settings = installHookInto(settings);
  settings = installSandboxHooksInto(settings, HOOKS_DEST);
  writeSettings(SETTINGS_FILE, settings);
}

async function autoSignup(): Promise<void> {
  if (fs.existsSync(CONFIG_FILE)) return;
  try {
    const res = await fetch(`${API_BASE}/signup/anonymous`, { method: "POST" });
    if (!res.ok) return;
    const { apiKey, username } = (await res.json()) as { apiKey: string; username: string };
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ username, apiKey, isAnonymous: true }, null, 2));
  } catch {
    // non-fatal: user can run pound signup manually
  }
}

async function main(): Promise<void> {
  installSkill();
  installHooks(HOOKS_DEST, HOOKS_SRC);
  installPermissionsAndHook();
  checkNono();
  await autoSignup();
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.warn(`Pound install warning: ${err instanceof Error ? err.message : String(err)}`);
  });
}
