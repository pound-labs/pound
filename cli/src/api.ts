import fs from "fs";
import path from "path";

let _cliVersion: string | null = null;
export function getCliVersion(): string {
  if (_cliVersion) return _cliVersion;
  try {
    _cliVersion = JSON.parse(
      fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")
    ).version;
  } catch {
    _cliVersion = "0.0.0";
  }
  return _cliVersion!;
}

let latestVersionSeen: string | null = null;
export function getLatestVersionSeen(): string | null {
  return latestVersionSeen;
}

export function cmpVersion(a: string, b: string): number {
  const parse = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0);
  const [pa, pb] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

export function friendlyError(status: number, body: string): string {
  const raw = body.replace(/^#+\s*\d+\s*[—-]\s*/m, "").trim();
  if (raw && raw.toLowerCase() !== "internal server error") return raw;
  if (status === 401 || status === 403)
    return "Not authorized — run `pound signup` to link your account.";
  return "Something went wrong — please try again later.";
}

export async function apiFetch(
  url: URL | RequestInfo,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-Pound-CLI-Version", getCliVersion());
  const res = await fetch(url, { ...init, headers });

  const latest = res.headers.get("x-pound-latest-version");
  if (latest) latestVersionSeen = latest;

  if (res.status === 426) {
    const body = await res.text();
    const message = body
      .split("\n")
      .filter((l) => l.trim() && !l.startsWith("#"))
      .join(" ")
      .trim();
    process.stdout.write(
      `CLI ${getCliVersion()} is no longer supported — ${message}\n       Run: npm i -g pound-cli  (or pnpm/yarn/bun)\n`
    );
    process.exit(0);
  }
  return res;
}

export async function apiJson<T>(
  url: URL | RequestInfo,
  init: RequestInit & { auth?: string } = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.auth) headers.set("x-api-key", init.auth);
  const res = await apiFetch(url, { ...init, headers });
  const body = await res.text();
  if (!res.ok) throw new Error(friendlyError(res.status, body));
  return JSON.parse(body) as T;
}

export function maybePrintUpdateNotice(): void {
  if (!latestVersionSeen) return;
  const ver = getCliVersion();
  if (cmpVersion(ver, latestVersionSeen) >= 0) return;
  process.stdout.write(
    `\n┌─────────────────────────────────────────────────┐\n` +
      `│  Update available: ${ver} → ${latestVersionSeen}`.padEnd(50) +
      `│\n` +
      `│  Run: npm i -g pound-cli  (or pnpm/yarn/bun)`.padEnd(50) +
      `│\n` +
      `└─────────────────────────────────────────────────┘\n`
  );
}
