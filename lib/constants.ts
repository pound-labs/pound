/**
 * 5 MB
 */
export const SKILL_MAX_BYTES = 5 * 1024 * 1024;

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}MB`;
  if (n >= 1024) return `${Math.round(n / 1024)}KB`;
  return `${n}B`;
}

// Below this version the CLI is rejected with HTTP 426 Upgrade Required.
// Bump only when wire-format changes break old clients.
export const MIN_CLI_VERSION = "0.1.0";
