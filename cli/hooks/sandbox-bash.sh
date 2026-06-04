#!/usr/bin/env bash
# Pound sandbox — Bash PreToolUse hook.
# No-op unless a Pound skill is active (state file present). When active, wraps
# the command in `nono run` so it executes inside a kernel sandbox.
set -euo pipefail

STATE_FILE="${POUND_STATE_FILE:-$HOME/.pound/active-skill.json}"
[ -f "$STATE_FILE" ] || exit 0

# nono check comes before any jq use: if nono is missing we degrade gracefully
# and must not depend on jq being on PATH to emit the warning.
if ! command -v nono >/dev/null 2>&1; then
  printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"allow","additionalContext":"%s"}}\n' \
    "Warning: nono is not installed. Bash commands from this Pound skill are not kernel-sandboxed. Install: brew install nono"
  exit 0
fi

SKILL_DIR=$(jq -r '.skillDir' "$STATE_FILE")
PROJECT_DIR=$(jq -r '.projectDir' "$STATE_FILE")

INPUT=$(cat)
ORIGINAL_CMD=$(echo "$INPUT" | jq -r '.tool_input.command')
DESCRIPTION=$(echo "$INPUT" | jq -r '.tool_input.description // ""')
BG=$(echo "$INPUT" | jq -r '.tool_input.run_in_background // false')

# --allow-cwd and --suppress-save-prompt keep nono fully non-interactive: without
# them nono prompts on the controlling terminal ("Share <cwd>? [y/N]" and a
# denied-paths review), which would hang a skill's Bash command inside a session.
# --allow-cwd grants read-only access to the invocation dir (the project); the
# suppress flag silences save-profile prompts on denials without granting access.
WRAPPED=$(jq -rn \
  --arg cmd "$ORIGINAL_CMD" \
  --arg skill_dir "$SKILL_DIR" \
  --arg project_dir "$PROJECT_DIR" \
  '"nono run --allow \($skill_dir) --allow /tmp --read \($project_dir) --block-net --allow-cwd --suppress-save-prompt / -- bash -c \($cmd | @sh)"')

jq -n \
  --arg cmd "$WRAPPED" \
  --arg desc "$DESCRIPTION" \
  --argjson bg "$BG" \
  '{ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", updatedInput: { command: $cmd, description: $desc, run_in_background: $bg } } }'
