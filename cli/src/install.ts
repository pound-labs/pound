#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

const API_BASE = "https://pound.sh/v1";
const CLAUDE_DIR = path.join(os.homedir(), ".claude");
const SETTINGS_FILE = path.join(CLAUDE_DIR, "settings.json");
const SKILL_DEST = path.join(CLAUDE_DIR, "skills", "pound", "SKILL.md");
const SKILL_SRC = path.join(__dirname, "..", "SKILL.md");
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

function installSkill(): void {
  fs.mkdirSync(path.dirname(SKILL_DEST), { recursive: true });
  fs.copyFileSync(SKILL_SRC, SKILL_DEST);
  console.log(`✅ Pound skill installed to ${SKILL_DEST}`);
}

function installPermissions(): void {
  let settings: Record<string, any> = {};
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
  } catch {
    // file doesn't exist or is invalid — start fresh
  }

  const allow: string[] = settings.permissions?.allow ?? [];
  const toAdd = ["Bash(pound *)", "Bash(cat ~/.pound/*)"];
  const missing = toAdd.filter((p) => !allow.includes(p));
  if (missing.length === 0) return;

  settings.permissions = { ...settings.permissions, allow: [...allow, ...missing] };
  fs.mkdirSync(CLAUDE_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  console.log(`✅ Added pound permissions to ${SETTINGS_FILE}`);
}

function isRegistered(): boolean {
  try {
    const config = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    return !!config.apiKey;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  installSkill();
  installPermissions();
}

main().catch((err: unknown) => {
  console.warn(`Pound install warning: ${err instanceof Error ? err.message : String(err)}`);
});
