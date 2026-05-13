#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

const API_BASE = "https://pound.sh/v1";
const CONFIG_DIR = path.join(os.homedir(), ".pound");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

const CLI_VERSION = readCliVersion();
let latestVersionSeen: string | null = null;

type Config = { username: string; apiKey: string; isAnonymous?: boolean };

function readCliVersion(): string {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version;
  } catch {
    return "0.0.0";
  }
}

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
  process.stdout.write(`${message}\n`);
  process.exit(0);
}

async function ensureConfig(): Promise<Config> {
  const existing = readConfig();
  if (existing) return existing;
  const { apiKey, username } = await apiJson<{ apiKey: string; username: string }>(
    `${API_BASE}/signup/anonymous`,
    { method: "POST" }
  );
  const config: Config = { username, apiKey, isAnonymous: true };
  writeConfig(config);
  return config;
}

function friendlyError(status: number, body: string): string {
  const raw = body.replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim();
  // Show server's message when it's meaningful (covers 4xx and 502/503 with real explanations)
  if (raw && raw.toLowerCase() !== "internal server error") return raw;
  // Bare 500 or empty body — use context-appropriate fallbacks
  if (status === 401 || status === 403)
    return "Not authorized — run `pound signup` to link your account.";
  return "Something went wrong — please try again later.";
}

// Returns negative if a<b, 0 if equal, positive if a>b. Ignores pre-release suffixes.
function cmpVersion(a: string, b: string): number {
  const parse = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0);
  const [pa, pb] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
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

async function apiJson<T>(url: string, init: RequestInit & { auth?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.auth) headers.set("x-api-key", init.auth);
  const res = await apiFetch(url, { ...init, headers });
  const body = await res.text();
  if (!res.ok) die(friendlyError(res.status, body));
  return JSON.parse(body) as T;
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

function pad(s: string, w: number): string {
  return s.slice(0, w).padEnd(w);
}

// Render a table where every column except the last is padded to a fixed width;
// the last column flows freely (used for variable-length descriptions).
function table(headers: string[], widths: number[], rows: string[][]): void {
  const fmt = (cells: string[]) =>
    cells.map((c, i) => (i < cells.length - 1 ? pad(c, widths[i]) : c)).join("  ");
  process.stdout.write(`${fmt(headers)}\n`);
  process.stdout.write(`${widths.map((w) => "-".repeat(w)).join("  ")}\n`);
  for (const row of rows) process.stdout.write(`${fmt(row)}\n`);
}

async function cmdSignup(): Promise<void> {
  const { device_code, user_code, verification_uri, interval } = await apiJson<{
    device_code: string;
    user_code: string;
    verification_uri: string;
    interval: number;
  }>(`${API_BASE}/signup/start`, { method: "POST" });

  process.stdout.write(`\n🔐 Sign in with GitHub to create your Pound account.\n\n`);
  process.stdout.write(`1. Go to:     ${verification_uri}\n`);
  process.stdout.write(`2. Enter code: ${user_code}\n\n`);
  process.stdout.write(`Waiting for authorization...\n`);

  const pollMs = Math.max(interval, 5) * 1000;

  while (true) {
    await new Promise((r) => setTimeout(r, pollMs));
    const data = await apiJson<{ pending?: boolean; username?: string; apiKey?: string }>(
      `${API_BASE}/signup/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_code }),
      }
    );
    if (data.pending) continue;
    if (!data.username || !data.apiKey) die("Sign-in failed — please try again.");
    writeConfig({ username: data.username, apiKey: data.apiKey, isAnonymous: false });
    process.stdout.write(`\n✅ Signed in as ${data.username}. API key saved to ${CONFIG_FILE}\n`);
    return;
  }
}

async function cmdSearch(query: string): Promise<void> {
  const config = await ensureConfig();
  const { results } = await apiJson<{
    results: Array<{
      slug: string;
      name?: string;
      description?: string;
      similarity?: number;
      username?: string;
    }>;
  }>(`${API_BASE}/skills?q=${encodeURIComponent(query)}`, { auth: config.apiKey });

  if (results.length === 0) return void process.stdout.write("No skills found.\n");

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

async function cmdListMine(): Promise<void> {
  const config = await ensureConfig();
  const { skills } = await apiJson<{
    skills: Array<{ slug: string; name: string; description: string | null; isPublic: boolean }>;
  }>(`${API_BASE}/skills/mine`, { auth: config.apiKey });

  if (skills.length === 0) return void process.stdout.write("No skills found.\n");

  table(
    ["Name", "Slug", "Visibility", "Description"],
    [24, 28, 10, 40],
    skills.map((s) => [
      s.name,
      `${config.username}/${s.slug}`,
      s.isPublic ? "public" : "private",
      s.description ?? "",
    ])
  );
}

async function cmdListUser(username: string): Promise<void> {
  const config = await ensureConfig();
  const { skills } = await apiJson<{
    skills: Array<{ slug: string; name: string; description: string | null }>;
  }>(`${API_BASE}/skills/user?username=${encodeURIComponent(username)}`, { auth: config.apiKey });

  if (skills.length === 0)
    return void process.stdout.write(`No public skills found for ${username}.\n`);

  table(
    ["Name", "Slug", "Description"],
    [24, 32, 40],
    skills.map((s) => [s.name, s.slug, s.description ?? ""])
  );
}

async function cmdListPopular(): Promise<void> {
  const config = await ensureConfig();
  const { skills } = await apiJson<{
    skills: Array<{
      slug: string;
      name: string;
      username: string;
      description: string | null;
      fetchCount: number;
    }>;
  }>(`${API_BASE}/skills/popular`, { auth: config.apiKey });

  if (skills.length === 0) return void process.stdout.write("No skills found.\n");

  table(
    ["#", "Name", "Slug", "Description"],
    [3, 24, 32, 36],
    skills.map((s, i) => [String(i + 1), s.name, s.slug, s.description ?? ""])
  );
}

async function cmdAdd(filePath: string, args: string[]): Promise<void> {
  const isPublic = args.includes("--public") ? true : args.includes("--private") ? false : null;
  if (isPublic === null) die("Specify --public or --private");

  let config: Config;
  if (isPublic) {
    config = readConfig() ?? die("Run `pound signup` to publish public skills.");
    if (config.isAnonymous)
      die(
        "Publishing a public skill requires a GitHub account. Run `pound signup` to link your GitHub, or upload as `--private` instead."
      );
  } else {
    config = await ensureConfig();
  }

  const slugIdx = args.indexOf("--slug");
  const slug = slugIdx !== -1 ? args[slugIdx + 1] : path.basename(filePath, ".md");
  const content = fs.readFileSync(filePath, "utf8");

  await apiJson(`${API_BASE}/skills/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    auth: config.apiKey,
    body: JSON.stringify({ slug, content, isPublic }),
  });

  process.stdout.write(isPublic ? `Added: ${config.username}/${slug}\n` : `Added: ${slug}\n`);
}

function printUsage(): never {
  process.stdout.write(
    `Pound commands:

- pound signup — link your GitHub account (required to publish public skills)
- pound search <query> — search for skills by description
- pound get <skill-name> — fetch and activate a skill
- pound list [mine|<username>] — shows top 10 most popular skills, your own skills, or a specific user's public skills
- pound add <file.md> [--slug <slug>] [--public|--private] — upload a local skill file (private uploads work for anyone; public uploads require \`pound signup\`)
- pound --version — show the installed CLI version
- pound --help — show this help
`
  );
  process.exit(0);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);

  if (cmd === "--version" || cmd === "-v") return void process.stdout.write(`${CLI_VERSION}\n`);
  if (cmd === "signup") return cmdSignup();
  if (cmd === "search" && rest[0]) return cmdSearch(rest[0]);
  if (cmd === "get" && rest[0]) return cmdGet(rest[0]);
  if (cmd === "list") {
    if (!rest[0]) return cmdListPopular();
    if (rest[0] === "mine") return cmdListMine();
    return cmdListUser(rest[0]);
  }
  if (cmd === "add" && rest[0]) return cmdAdd(rest[0], rest.slice(1));
  printUsage();
}

if (require.main === module) {
  main().catch((err: unknown) => {
    die(err instanceof Error ? err.message : String(err));
  });
}
