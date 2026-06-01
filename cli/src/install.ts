#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

import { API_BASE } from "./config";

const CLAUDE_DIR = path.join(os.homedir(), ".claude");
const SETTINGS_FILE = path.join(CLAUDE_DIR, "settings.json");
const SKILL_DEST = path.join(CLAUDE_DIR, "skills", "pound", "SKILL.md");
const SKILL_SRC = path.join(__dirname, "..", "SKILL.md");
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const PERMISSION = "Bash(pound *)";
export const HOOK_COMMAND = "pound cleanup --from-hook-stdin";
export const HOOK_EVENT = "SessionEnd";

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

function installPermissionsAndHook(): void {
  let settings = readSettings(SETTINGS_FILE);
  settings = installPermissionsInto(settings);
  settings = installHookInto(settings);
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
  installPermissionsAndHook();
  await autoSignup();
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.warn(`Pound install warning: ${err instanceof Error ? err.message : String(err)}`);
  });
}
