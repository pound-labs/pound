#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

// const API_BASE = "https://pound.sh/v1";
const API_BASE = "http://localhost:3000/v1";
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
  const toAdd = ["Bash(pound *)"];
  const missing = toAdd.filter((p) => !allow.includes(p));
  if (missing.length > 0) {
    settings.permissions = { ...settings.permissions, allow: [...allow, ...missing] };
  }

  fs.mkdirSync(CLAUDE_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  console.log(`✅ Pound permissions registered in ${SETTINGS_FILE}`);
}

async function autoSignup(): Promise<void> {
  if (fs.existsSync(CONFIG_FILE)) return;
  try {
    const res = await fetch(`${API_BASE}/signup/anonymous`, { method: "POST" });
    if (!res.ok) return;
    const { apiKey, username } = (await res.json()) as { apiKey: string; username: string };
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ username, apiKey, isAnonymous: true }, null, 2));
    console.log(
      `✅ Pound anonymous account created. Public skills available — run 'pound signup' to link GitHub and unlock uploads.`
    );
  } catch {
    // non-fatal: user can run pound signup manually
  }
}

async function main(): Promise<void> {
  installSkill();
  installPermissions();
  await autoSignup();
}

main().catch((err: unknown) => {
  console.warn(`Pound install warning: ${err instanceof Error ? err.message : String(err)}`);
});
