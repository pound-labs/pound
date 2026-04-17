#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";
import readline from "readline";

const API_BASE = "https://pound.sh";
const CLAUDE_DIR = path.join(os.homedir(), ".claude");
const SETTINGS_FILE = path.join(CLAUDE_DIR, "settings.json");
const SKILL_DEST = path.join(CLAUDE_DIR, "skills", "pound", "SKILL.md");
const SKILL_SRC = path.join(__dirname, "..", "SKILL.md");
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

const USERNAME_RE = /^[a-z-]{2,25}$/;

function installSkill(): void {
  if (fs.existsSync(SKILL_DEST)) return;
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

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function signup(username: string): Promise<void> {
  const res = await fetch(`${API_BASE}/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });

  const body = await res.text();

  if (!res.ok) {
    const message = body.replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim();
    throw new Error(message);
  }

  const { apiKey } = JSON.parse(body) as { username: string; apiKey: string };
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ username, apiKey }, null, 2));
  console.log(`\n✅ Signed up as ${username}!`);
  console.log(`🔑 API key saved to ${CONFIG_FILE}`);
  console.log(`\n🚀 You're all set! Use #search or #get inside Claude Code to find and activate skills.`);
}

async function installSignup(): Promise<void> {
  if (isRegistered()) return;

  console.log("\n🎉 Welcome to Pound — the skill marketplace for Claude Code.");
  console.log("👤 Pick a username to get started (lowercase letters and hyphens, 2–25 characters).\n");

  while (true) {
    const username = await prompt("Username: ");

    if (!USERNAME_RE.test(username)) {
      console.log("Invalid username. Use lowercase letters and hyphens only, 2–25 characters.");
      continue;
    }

    try {
      await signup(username);
      break;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.toLowerCase().includes("already exists")) {
        console.log(`❌ "${username}" is taken. Try another.`);
      } else {
        console.warn(`Signup failed: ${message}`);
        console.log("⚠️  You can sign up later by running: pound signup <username>");
        break;
      }
    }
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
