#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

const API_BASE = "https://pound.sh";
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const SKILLS_DIR = path.join(CONFIG_DIR, "skills");

const USERNAME_RE = /^[a-z-]{2,25}$/;

type Config = { username: string; apiKey: string };

function readConfig(): Config | null {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) as Config;
  } catch {
    return null;
  }
}

function writeConfig(config: Config): void {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

function die(message: string): never {
  process.stderr.write(`error: ${message}\n`);
  process.exit(1);
}

function stripErrorPrefix(body: string): string {
  return body.replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim();
}

async function cmdSignup(username: string): Promise<void> {
  if (!USERNAME_RE.test(username)) {
    die("Username must be 2–25 characters, lowercase letters and hyphens only");
  }

  const res = await fetch(`${API_BASE}/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });

  const body = await res.text();

  if (!res.ok) {
    die(stripErrorPrefix(body));
  }

  const { apiKey } = JSON.parse(body) as { username: string; apiKey: string };
  writeConfig({ username, apiKey });

  process.stdout.write(`Signed up as ${username}. API key saved to ${CONFIG_FILE}\n`);
}

async function cmdSearch(query: string): Promise<void> {
  const config = readConfig();
  if (!config) die("Not signed up. Run: pound signup <username>");

  const res = await fetch(`${API_BASE}/skills?q=${encodeURIComponent(query)}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(stripErrorPrefix(body));

  const { results } = JSON.parse(body) as {
    results: Array<{
      slug: string;
      name?: string;
      description?: string;
      similarity?: number;
      username?: string;
    }>;
  };

  if (results.length === 0) {
    process.stdout.write("No skills found.\n");
    return;
  }

  results.forEach((skill, i) => {
    const by = skill.username ? ` by ${skill.username}` : "";
    process.stdout.write(`${i + 1}. ${skill.name ?? skill.slug}${by}\n`);
    process.stdout.write(`   Slug: ${skill.slug}\n`);
    if (skill.description) process.stdout.write(`   Description: ${skill.description}\n`);
    process.stdout.write(`   Similarity: ${skill.similarity?.toFixed(2) ?? "n/a"}\n`);
    process.stdout.write("\n");
  });
}

async function cmdGet(skillName: string): Promise<void> {
  const config = readConfig();
  if (!config) die("Not signed up. Run: pound signup <username>");

  const res = await fetch(`${API_BASE}/skills/${skillName}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(stripErrorPrefix(body));

  process.stdout.write(body);
}

async function cmdUpload(filePath: string): Promise<void> {
  const config = readConfig();
  if (!config) die("Not signed up. Run: pound signup <username>");

  const content = fs.readFileSync(filePath, "utf8");
  const slug = path.basename(filePath, ".md");

  const res = await fetch(`${API_BASE}/skills`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
    },
    body: JSON.stringify({ slug, content }),
  });

  const body = await res.text();
  if (!res.ok) die(stripErrorPrefix(body));

  process.stdout.write(`Uploaded skill: ${config.username}/${slug}\n`);
}

function printUsage(): void {
  process.stdout.write(
    [
      "Usage:",
      "  pound signup <username>   Register and save your API key",
      "  pound search <query>      Search for skills by description",
      "  pound get <skill-name>    Fetch and activate a skill",
      "  pound upload <file.md>    Upload a skill to the marketplace",
      "",
    ].join("\n")
  );
}

async function main(): Promise<void> {
  const [cmd, arg] = process.argv.slice(2);

  if (cmd === "signup" && arg) return cmdSignup(arg);
  if (cmd === "search" && arg) return cmdSearch(arg);
  if (cmd === "get" && arg) return cmdGet(arg);
  if (cmd === "upload" && arg) return cmdUpload(arg);

  printUsage();
  process.exit(cmd ? 1 : 0);
}

main().catch((err: unknown) => {
  die(err instanceof Error ? err.message : String(err));
});
