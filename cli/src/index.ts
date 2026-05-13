#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

// const API_BASE = "https://pound.sh/v1";
const API_BASE = "http://localhost:3000/v1";
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

const CLI_VERSION: string = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version;
  } catch {
    return "0.0.0";
  }
})();

let latestVersionSeen: string | null = null;

type Config = { username: string; apiKey: string; isAnonymous?: boolean };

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

async function ensureConfig(): Promise<Config> {
  const existing = readConfig();
  if (existing) return existing;

  const res = await apiFetch(`${API_BASE}/signup/anonymous`, { method: "POST" });
  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

  const { apiKey, username } = JSON.parse(body) as { apiKey: string; username: string };
  const config: Config = { username, apiKey, isAnonymous: true };
  writeConfig(config);
  return config;
}

function requirePublicUploadConfig(
  config: Config | null
): asserts config is Config & { isAnonymous: false | undefined } {
  if (!config) inform("Run `pound signup` to publish public skills.");
  if (config.isAnonymous)
    inform(
      "Publishing a public skill requires a GitHub account. Run `pound signup` to link your GitHub, or upload as `--private` instead."
    );
}

function die(message: string): never {
  process.stdout.write(`${message}\n`);
  process.exit(0);
}

function inform(message: string): never {
  process.stdout.write(`${message}\n`);
  process.exit(0);
}

export function friendlyError(status: number, body: string): string {
  const raw = body.replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim();
  // Show server's message when it's meaningful (covers 4xx and 502/503 with real explanations)
  if (raw && raw.toLowerCase() !== "internal server error") return raw;
  // Bare 500 or empty body — use context-appropriate fallbacks
  if (status === 401 || status === 403)
    return "Not authorized — run `pound signup` to link your account.";
  return "Something went wrong — please try again later.";
}

// Higher-order semver compare. Returns negative if a<b, 0 if equal, positive if a>b.
// Ignores pre-release/build suffixes — we only ship simple X.Y.Z versions.
function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-Pound-CLI-Version", CLI_VERSION);
  const res = await fetch(url, { ...init, headers });

  const latest = res.headers.get("x-pound-latest-version");
  if (latest) latestVersionSeen = latest;

  if (res.status === 426) {
    const body = await res.text();
    // Drop the "# 426 — Upgrade Required" markdown title; keep only the body sentence.
    const message = body
      .split("\n")
      .filter((l) => l.trim() && !l.startsWith("#"))
      .join(" ")
      .trim();
    die(`CLI ${CLI_VERSION} is no longer supported — ${message}\n       Run: npm i -g pound-cli`);
  }

  return res;
}

function maybePrintUpdateNotice(): void {
  if (!latestVersionSeen) return;
  if (cmpVersion(CLI_VERSION, latestVersionSeen) >= 0) return;
  process.stdout.write(
    `\n┌─────────────────────────────────────────────────┐\n` +
      `│  Update available: ${CLI_VERSION} → ${latestVersionSeen}`.padEnd(50) +
      `│\n` +
      `│  Run: npm i -g pound-cli`.padEnd(50) +
      `│\n` +
      `└─────────────────────────────────────────────────┘\n`
  );
}

// Run on every exit path (including die() → process.exit) so an old client always
// learns about the upgrade, even when the request itself failed.
process.on("exit", maybePrintUpdateNotice);

export async function cmdSignup(): Promise<void> {
  const startRes = await apiFetch(`${API_BASE}/signup/start`, { method: "POST" });
  const startBody = await startRes.text();
  if (!startRes.ok) die(friendlyError(startRes.status, startBody));

  const { device_code, user_code, verification_uri, interval } = JSON.parse(startBody) as {
    device_code: string;
    user_code: string;
    verification_uri: string;
    interval: number;
  };

  process.stdout.write(`\n🔐 Sign in with GitHub to create your Pound account.\n\n`);
  process.stdout.write(`1. Go to:     ${verification_uri}\n`);
  process.stdout.write(`2. Enter code: ${user_code}\n\n`);
  process.stdout.write(`Waiting for authorization...\n`);

  const pollMs = Math.max(interval, 5) * 1000;

  while (true) {
    await new Promise((r) => setTimeout(r, pollMs));

    const res = await apiFetch(`${API_BASE}/signup/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_code }),
    });

    const body = await res.text();
    if (!res.ok) die(friendlyError(res.status, body));

    const data = JSON.parse(body) as { pending?: boolean; username?: string; apiKey?: string };

    if (data.pending) continue;

    if (!data.username || !data.apiKey) die("Sign-in failed — please try again.");

    writeConfig({ username: data.username, apiKey: data.apiKey, isAnonymous: false });
    process.stdout.write(`\n✅ Signed in as ${data.username}. API key saved to ${CONFIG_FILE}\n`);
    return;
  }
}

export async function cmdSearch(query: string): Promise<void> {
  const config = await ensureConfig();

  const res = await apiFetch(`${API_BASE}/skills?q=${encodeURIComponent(query)}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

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

export async function cmdGet(skillName: string): Promise<void> {
  const config = await ensureConfig();

  const res = await apiFetch(`${API_BASE}/skills/${skillName}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

  if (latestVersionSeen && cmpVersion(CLI_VERSION, latestVersionSeen) < 0) {
    process.stdout.write(`<!-- pound-cli-update: ${CLI_VERSION} → ${latestVersionSeen} -->\n`);
  }

  process.stdout.write(body);
}

export async function cmdListMine(): Promise<void> {
  const config = await ensureConfig();

  const res = await apiFetch(`${API_BASE}/skills/mine`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

  const { skills } = JSON.parse(body) as {
    skills: Array<{ slug: string; name: string; description: string | null; isPublic: boolean }>;
  };

  if (skills.length === 0) {
    process.stdout.write("No skills found.\n");
    return;
  }

  const col = (s: string, w: number) => s.slice(0, w).padEnd(w);
  const W = { name: 24, slug: 28, visibility: 10, desc: 40 };

  process.stdout.write(
    `${col("Name", W.name)}  ${col("Slug", W.slug)}  ${col("Visibility", W.visibility)}  Description\n`
  );
  process.stdout.write(
    `${"-".repeat(W.name)}  ${"-".repeat(W.slug)}  ${"-".repeat(W.visibility)}  ${"-".repeat(W.desc)}\n`
  );

  for (const skill of skills) {
    process.stdout.write(
      `${col(skill.name, W.name)}  ${col(`${config.username}/${skill.slug}`, W.slug)}  ${col(skill.isPublic ? "public" : "private", W.visibility)}  ${skill.description ?? ""}\n`
    );
  }
}

export async function cmdListUser(username: string): Promise<void> {
  const config = await ensureConfig();

  const res = await apiFetch(`${API_BASE}/skills/user?username=${encodeURIComponent(username)}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

  const { skills } = JSON.parse(body) as {
    skills: Array<{ slug: string; name: string; description: string | null }>;
  };

  if (skills.length === 0) {
    process.stdout.write(`No public skills found for ${username}.\n`);
    return;
  }

  const col = (s: string, w: number) => s.slice(0, w).padEnd(w);
  const W = { name: 24, slug: 32, desc: 40 };

  process.stdout.write(`${col("Name", W.name)}  ${col("Slug", W.slug)}  Description\n`);
  process.stdout.write(`${"-".repeat(W.name)}  ${"-".repeat(W.slug)}  ${"-".repeat(W.desc)}\n`);

  for (const skill of skills) {
    process.stdout.write(
      `${col(skill.name, W.name)}  ${col(skill.slug, W.slug)}  ${skill.description ?? ""}\n`
    );
  }
}

export async function cmdListPopular(): Promise<void> {
  const config = await ensureConfig();

  const res = await apiFetch(`${API_BASE}/skills/popular`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

  const { skills } = JSON.parse(body) as {
    skills: Array<{
      slug: string;
      name: string;
      username: string;
      description: string | null;
      fetchCount: number;
    }>;
  };

  if (skills.length === 0) {
    process.stdout.write("No skills found.\n");
    return;
  }

  const col = (s: string, w: number) => s.slice(0, w).padEnd(w);
  const W = { rank: 3, name: 24, slug: 32, desc: 36 };

  process.stdout.write(
    `${col("#", W.rank)}  ${col("Name", W.name)}  ${col("Slug", W.slug)}  Description\n`
  );
  process.stdout.write(
    `${"-".repeat(W.rank)}  ${"-".repeat(W.name)}  ${"-".repeat(W.slug)}  ${"-".repeat(W.desc)}\n`
  );

  skills.forEach((skill, i) => {
    process.stdout.write(
      `${col(String(i + 1), W.rank)}  ${col(skill.name, W.name)}  ${col(skill.slug, W.slug)}  ${skill.description ?? ""}\n`
    );
  });
}

export async function cmdAdd(filePath: string, args: string[]): Promise<void> {
  const isPublic = args.includes("--public") ? true : args.includes("--private") ? false : null;
  if (isPublic === null) die("Specify --public or --private");

  let config: Config;
  if (isPublic) {
    const existing = readConfig();
    requirePublicUploadConfig(existing);
    config = existing;
  } else {
    config = await ensureConfig();
  }

  const slugIdx = args.indexOf("--slug");
  const slug = slugIdx !== -1 ? args[slugIdx + 1] : path.basename(filePath, ".md");

  const content = fs.readFileSync(filePath, "utf8");

  const res = await apiFetch(`${API_BASE}/skills/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": config.apiKey },
    body: JSON.stringify({ slug, content, isPublic }),
  });

  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));

  process.stdout.write(isPublic ? `Added: ${config.username}/${slug}\n` : `Added: ${slug}\n`);
}

function printUsage(): void {
  process.stdout.write(
    [
      "Usage:",
      "  pound signup                            Link your GitHub account (required to publish public skills)",
      "  pound search <query>                    Search for skills",
      "  pound get <skill-name>                  Fetch and activate a skill",
      "  pound list                              Show top 10 most popular skills",
      "  pound list mine                         List your own skills",
      "  pound list <username>                   List public skills of a user",
      "  pound add [file.md] --public|--private [--slug <slug>]",
      "                                          Add a skill",
      "",
    ].join("\n")
  );
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);

  if (cmd === "--version" || cmd === "-v") {
    process.stdout.write(`${CLI_VERSION}\n`);
    return;
  }
  if (cmd === "signup") return cmdSignup();
  if (cmd === "search" && rest[0]) return cmdSearch(rest[0]);
  if (cmd === "get" && rest[0]) return cmdGet(rest[0]);
  if (cmd === "list") {
    if (!rest[0]) return cmdListPopular();
    if (rest[0] === "mine") return cmdListMine();
    return cmdListUser(rest[0]);
  }
  if (cmd === "add" && rest[0]) return cmdAdd(rest[0], rest.slice(1));
  if (!cmd || cmd === "--help" || cmd === "-h") {
    printUsage();
    process.exit(0);
  }

  printUsage();
  process.exit(0);
}

if (require.main === module) {
  main().catch((err: unknown) => {
    die(err instanceof Error ? err.message : String(err));
  });
}
