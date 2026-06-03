#!/usr/bin/env node

import {
  API_BASE,
  Config,
  die,
  ensureConfig,
  getConfigFile,
  readConfig,
  writeConfig,
} from "./config";
import { apiFetch, apiJson, getCliVersion, maybePrintUpdateNotice } from "./api";
import { cmdGet } from "./cmd-get";
import { cmdUpload } from "./cmd-upload";
import { cmdCleanup } from "./cmd-cleanup";

const CLI_VERSION = getCliVersion();

// Run on every exit path so an old client always learns about the upgrade,
// even when the request itself failed.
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
    process.stdout.write(`\n✅ Signed in as ${data.username}. API key saved to ${getConfigFile()}\n`);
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

async function cmdGetMain(skillName: string): Promise<void> {
  const config = await ensureConfig();
  await cmdGet(skillName, { apiBase: API_BASE, apiKey: config.apiKey, fetch: apiFetch });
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

  await cmdUpload(filePath, args, {
    apiBase: API_BASE,
    apiKey: config.apiKey,
    fetch: apiFetch,
  });
}

function printUsage(): never {
  const tty = process.stdout.isTTY && process.env.NO_COLOR === undefined;
  const b = (s: string) => (tty ? `\x1b[1m${s}\x1b[0m` : s);
  const d = (s: string) => (tty ? `\x1b[2m${s}\x1b[0m` : s);
  const cy = (s: string) => (tty ? `\x1b[1;36m${s}\x1b[0m` : s);
  const mg = (s: string) => (tty ? `\x1b[1;35m${s}\x1b[0m` : s);
  const ye = (s: string) => (tty ? `\x1b[33m${s}\x1b[0m` : s);

  // ANSI codes are invisible — strip them before measuring visible width.
  const vlen = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "").length;
  const rpad = (s: string, n: number) => s + " ".repeat(Math.max(0, n - vlen(s)));

  const COL = 33;
  const I = "    ";
  const row = (sig: string, desc: string) => `${I}${rpad(sig, COL)}${d(desc)}`;
  const sec = (title: string) => `\n${I}${b(title)}`;
  const ex = (s: string) => `${I}${d("$")} ${s}`;

  const lines = [
    "",
    `  ${mg("pound")} ${d("v" + CLI_VERSION)}  ${d("—")}  ${d("skill registry for Claude Code")}`,
    `  ${d("Usage: pound <command> [flags]")}`,
    sec("Account"),
    row(`${cy("signup")}`, "Link your GitHub account  " + d("(required for public skills)")),
    sec("Skills"),
    row(`${cy("search")} ${d("<query>")}`, "Search the registry by description"),
    row(`${cy("get")} ${d("<skill>")}`, "Fetch and activate a skill"),
    row(`${cy("list")}`, "Top 10 most popular skills"),
    row(`${cy("list")} ${d("mine")}`, "Your uploaded skills"),
    row(`${cy("list")} ${d("<username>")}`, "A user's public skills"),
    row(
      `${cy("add")} ${d("<path>")} ${ye("--public")}${d("|")}${ye("--private")}`,
      "Upload a skill  " + d("(.md, .zip, or directory)")
    ),
    sec("Maintenance"),
    row(`${cy("cleanup")}`, "Sweep bundles for dead sessions"),
    row(`${cy("cleanup")} ${ye("--id")} ${d("<id>")}`, "Remove one session's bundle"),
    row(`${cy("cleanup")} ${ye("--all")}`, "Wipe all downloaded skills"),
    sec("Flags"),
    row(`${ye("--version")}`, "Show installed version"),
    row(`${ye("--help")}`, "Show this help"),
    sec("Examples"),
    ex(`pound get code-reviewer`),
    ex(`pound search "review pull requests"`),
    ex(`pound add ./my-skill ${ye("--public")}`),
    "",
  ];

  process.stdout.write(lines.join("\n") + "\n");
  process.exit(0);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);

  if (cmd === "--version" || cmd === "-v") return void process.stdout.write(`${CLI_VERSION}\n`);
  if (cmd === "signup") return cmdSignup();
  if (cmd === "search" && rest[0]) return cmdSearch(rest[0]);
  if (cmd === "get" && rest[0]) return cmdGetMain(rest[0]);
  if (cmd === "list") {
    if (!rest[0]) return cmdListPopular();
    if (rest[0] === "mine") return cmdListMine();
    return cmdListUser(rest[0]);
  }
  if (cmd === "add" && rest[0]) return cmdAdd(rest[0], rest.slice(1));
  if (cmd === "cleanup") {
    const idIdx = rest.indexOf("--id");
    return cmdCleanup({
      id: idIdx !== -1 ? rest[idIdx + 1] : undefined,
      all: rest.includes("--all"),
      fromHookStdin: rest.includes("--from-hook-stdin"),
    });
  }
  printUsage();
}

if (require.main === module) {
  main().catch((err: unknown) => {
    die(err instanceof Error ? err.message : String(err));
  });
}
