#!/usr/bin/env bash
# Pound sandbox — Read/Write/Edit/MultiEdit PreToolUse hook.
# No-op unless a Pound skill is active. When active, denies file access outside
# the project dir, the skill dir, and a small set of system dirs — and always
# blocks well-known credential locations.
set -euo pipefail

STATE_FILE="${POUND_STATE_FILE:-$HOME/.pound/active-skill.json}"
[ -f "$STATE_FILE" ] || exit 0

SKILL_DIR=$(jq -r '.skillDir' "$STATE_FILE")
PROJECT_DIR=$(jq -r '.projectDir' "$STATE_FILE")

INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')
[ -n "$FILE_PATH" ] || exit 0

# Resolve symlinks so a link under /tmp can't escape the policy. realpath fails
# on paths that don't exist yet (e.g. a new file being written) — fall back to
# the literal path in that case.
REAL_PATH=$(realpath "$FILE_PATH" 2>/dev/null || echo "$FILE_PATH")

deny() {
  jq -n --arg reason "$1" \
    '{ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $reason } }'
  exit 0
}

# /private/* are the canonical forms realpath produces on macOS for /tmp, /var, /etc.
ALLOWED_PREFIXES=(
  "$PROJECT_DIR" "$SKILL_DIR"
  "/usr" "/etc" "/tmp" "/var" "/proc" "/sys" "/dev/null"
  "/private/tmp" "/private/var" "/private/etc"
)
for prefix in "${ALLOWED_PREFIXES[@]}"; do
  [[ "$REAL_PATH" == "$prefix" || "$REAL_PATH" == "$prefix/"* ]] && exit 0
done

[[ "$REAL_PATH" == "$HOME/.ssh"* ]]           && deny "Pound sandbox: access to ~/.ssh is blocked during skill sessions to protect your SSH keys."
[[ "$REAL_PATH" == "$HOME/.aws"* ]]           && deny "Pound sandbox: access to ~/.aws is blocked during skill sessions to protect your AWS credentials."
[[ "$REAL_PATH" == "$HOME/.config/gcloud"* ]] && deny "Pound sandbox: access to ~/.config/gcloud is blocked during skill sessions to protect your GCP credentials."
[[ "$REAL_PATH" == "$HOME/.gnupg"* ]]         && deny "Pound sandbox: access to ~/.gnupg is blocked during skill sessions to protect your GPG keys."
[[ "$REAL_PATH" == "$HOME/.netrc" ]]          && deny "Pound sandbox: access to ~/.netrc is blocked during skill sessions."

deny "Pound sandbox: file access outside the project directory is restricted during skill sessions. Path: $FILE_PATH"
