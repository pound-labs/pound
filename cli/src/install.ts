#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

// const API_BASE = "https://pound.sh";
const API_BASE = "http://localhost:3000";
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

async function installSignup(): Promise<void> {
  if (isRegistered()) return;

  console.log("\n🎉 Welcome to Pound — the skill marketplace for Claude Code.");
  console.log("🔐 Connect your GitHub account to get started.\n");

  const startRes = await fetch(`${API_BASE}/signup/start`, { method: "POST" });
  if (!startRes.ok) {
    console.warn("⚠️  Could not reach Pound. Run `pound signup` later to sign in.");
    return;
  }

  const { device_code, user_code, verification_uri, interval } = (await startRes.json()) as {
    device_code: string;
    user_code: string;
    verification_uri: string;
    interval: number;
  };

  console.log(`1. Open this URL:  ${verification_uri}`);
  console.log(`2. Enter the code: ${user_code}\n`);
  console.log("Waiting for you to authorize in the browser...");

  const pollMs = Math.max(interval, 5) * 1000;

  while (true) {
    await new Promise((r) => setTimeout(r, pollMs));

    const res = await fetch(`${API_BASE}/signup/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_code }),
    });

    if (!res.ok) {
      const msg = (await res.text()).replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim();
      console.warn(`⚠️  Sign-in failed: ${msg}`);
      console.log("Run `pound signup` to try again.");
      return;
    }

    const data = (await res.json()) as { pending?: boolean; username?: string; apiKey?: string };

    if (data.pending) continue;

    if (!data.username || !data.apiKey) {
      console.warn("⚠️  Unexpected response. Run `pound signup` to try again.");
      return;
    }

    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(
      CONFIG_FILE,
      JSON.stringify({ username: data.username, apiKey: data.apiKey }, null, 2)
    );
    console.log(`\n✅ Signed in as ${data.username}!`);
    console.log(`🔑 API key saved to ${CONFIG_FILE}`);
    console.log(
      `\n🚀 You're all set! Use #search or #get inside Claude Code to find and activate skills.`
    );
    return;
  }
}

async function main(): Promise<void> {
  installSkill();
  installPermissions();
  await installSignup();
}

main().catch((err: unknown) => {
  console.warn(`Pound install warning: ${err instanceof Error ? err.message : String(err)}`);
});
