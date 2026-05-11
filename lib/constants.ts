export const SKILL_MAX_BYTES = 24 * 1024;

// Below this version the CLI is rejected with HTTP 426 Upgrade Required.
// Bump only when wire-format changes break old clients.
export const MIN_CLI_VERSION = "0.1.0";
