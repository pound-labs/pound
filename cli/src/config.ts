import fs from "fs";
import path from "path";
import os from "os";

import { apiJson } from "./api";

export const DEFAULT_API_BASE = "https://pound.sh/v1";

export type Config = { username: string; apiKey: string; isAnonymous?: boolean };

export function getApiBase(): string {
  return process.env.POUND_API_BASE ?? DEFAULT_API_BASE;
}

export function getConfigDir(): string {
  return process.env.POUND_CONFIG_DIR ?? path.join(os.homedir(), ".pound");
}

export function getConfigFile(): string {
  return path.join(getConfigDir(), "config.json");
}

export function readConfig(): Config | null {
  try {
    return JSON.parse(fs.readFileSync(getConfigFile(), "utf8")) as Config;
  } catch {
    return null;
  }
}

export function writeConfig(config: Config): void {
  fs.mkdirSync(getConfigDir(), { recursive: true });
  fs.writeFileSync(getConfigFile(), JSON.stringify(config, null, 2));
}

export function die(message: string): never {
  process.stdout.write(`${message}\n`);
  process.exit(0);
}

export async function ensureConfig(): Promise<Config> {
  const existing = readConfig();
  if (existing) return existing;
  const { apiKey, username } = await apiJson<{ apiKey: string; username: string }>(
    `${getApiBase()}/signup/anonymous`,
    { method: "POST" }
  );
  const config: Config = { username, apiKey, isAnonymous: true };
  writeConfig(config);
  return config;
}

export function parseError(status: number, body: string): string {
  const message = body.replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim() || body.trim();
  return `${status}: ${message}`;
}
