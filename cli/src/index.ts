#!/usr/bin/env node

import { getApiBase, getConfigFile, readConfig, writeConfig, die, parseError } from "./config";
import { cmdGet } from "./cmd-get";
import { cmdUpload } from "./cmd-upload";

const API_BASE = getApiBase();

async function cmdSignup(): Promise<void> {
  const startRes = await fetch(`${API_BASE}/signup/start`, { method: "POST" });
  const startBody = await startRes.text();
  if (!startRes.ok) die(`Signup start failed — ${parseError(startRes.status, startBody)}`);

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

    const res = await fetch(`${API_BASE}/signup/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_code }),
    });

    const body = await res.text();
    if (!res.ok) die(`Signup failed — ${parseError(res.status, body)}`);

    const data = JSON.parse(body) as { pending?: boolean; username?: string; apiKey?: string };

    if (data.pending) continue;

    if (!data.username || !data.apiKey) die("Unexpected response from server");

    writeConfig({ username: data.username, apiKey: data.apiKey });
    process.stdout.write(`\n✅ Signed in as ${data.username}. API key saved to ${getConfigFile()}\n`);
    return;
  }
}

async function cmdSearch(query: string): Promise<void> {
  const config = readConfig();
  if (!config) die("Not signed up. Run: pound signup");

  const res = await fetch(`${API_BASE}/skills?q=${encodeURIComponent(query)}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(`Search failed — ${parseError(res.status, body)}`);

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

async function cmdAll(filter: string = "all"): Promise<void> {
  const config = readConfig();
  if (!config) die("Not signed up. Run: pound signup");

  if (!["all", "public", "private"].includes(filter)) {
    die(`Invalid filter "${filter}". Use: all, public, private`);
  }

  const res = await fetch(`${API_BASE}/skills/mine?filter=${filter}`, {
    headers: { "x-api-key": config.apiKey },
  });

  const body = await res.text();
  if (!res.ok) die(`Failed to list skills — ${parseError(res.status, body)}`);

  const { skills } = JSON.parse(body) as {
    skills: Array<{ slug: string; name: string; description: string | null; isPublic: boolean }>;
  };

  if (skills.length === 0) {
    process.stdout.write("No skills found.\n");
    return;
  }

  const col = (s: string, w: number) => s.slice(0, w).padEnd(w);
  const W = { name: 24, slug: 28, visibility: 8, desc: 40 };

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

function printUsage(): void {
  process.stdout.write(
    [
      "Usage:",
      "  pound signup                            Sign in with GitHub",
      "  pound search <query>                    Search for skills",
      "  pound get <skill-name>                  Fetch a skill by name",
      "  pound all [public|private]              List your skills",
      "  pound upload <bundle.zip> --public|--private [--slug <slug>]",
      "                                          Upload a skill ZIP bundle",
      "",
    ].join("\n")
  );
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);

  if (cmd === "signup") return cmdSignup();
  if (cmd === "search" && rest[0]) return cmdSearch(rest[0]);
  if (cmd === "get" && rest[0]) {
    const config = readConfig();
    if (!config) die("Not signed up. Run: pound signup");
    try {
      await cmdGet(rest[0], { apiBase: API_BASE, apiKey: config.apiKey });
      return;
    } catch (err) {
      die(err instanceof Error ? err.message : String(err));
    }
  }
  if (cmd === "all") return cmdAll(rest[0]);
  if (cmd === "upload" && rest[0]) {
    const config = readConfig();
    if (!config) die("Not signed up. Run: pound signup");
    try {
      await cmdUpload(rest[0], rest.slice(1), {
        apiBase: API_BASE,
        apiKey: config.apiKey,
        username: config.username,
      });
      return;
    } catch (err) {
      die(err instanceof Error ? err.message : String(err));
    }
  }
  if (!cmd || cmd === "--help" || cmd === "-h") { printUsage(); process.exit(0); }

  printUsage();
  process.exit(1);
}

main().catch((err: unknown) => {
  die(err instanceof Error ? err.message : String(err));
});
