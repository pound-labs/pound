#!/usr/bin/env bash
set -e

SKILL_DIR="$HOME/.claude/skills/pound"
SKILL_URL="https://raw.githubusercontent.com/OttoRotter03/pound/main/skill/SKILL.md"

echo "Installing Pound for Claude Code..."

# ── 1. Check / install tmux ───────────────────────────────────────────────────

if command -v tmux &>/dev/null; then
  echo "✓ tmux already installed ($(tmux -V))"
else
  echo "tmux not found — installing..."

  if [[ "$OSTYPE" == "darwin"* ]]; then
    if command -v brew &>/dev/null; then
      brew install tmux
    else
      echo "Error: Homebrew is required to install tmux on macOS."
      echo "Install Homebrew first: https://brew.sh"
      exit 1
    fi
  elif command -v apt-get &>/dev/null; then
    sudo apt-get update -qq && sudo apt-get install -y tmux
  elif command -v yum &>/dev/null; then
    sudo yum install -y tmux
  elif command -v pacman &>/dev/null; then
    sudo pacman -S --noconfirm tmux
  else
    echo "Error: Could not detect package manager. Please install tmux manually."
    exit 1
  fi

  echo "✓ tmux installed"
fi

# ── 2. Install the Pound skill ────────────────────────────────────────────────

mkdir -p "$SKILL_DIR"

if command -v curl &>/dev/null; then
  curl -fsSL "$SKILL_URL" -o "$SKILL_DIR/SKILL.md"
elif command -v wget &>/dev/null; then
  wget -qO "$SKILL_DIR/SKILL.md" "$SKILL_URL"
else
  echo "Error: curl or wget is required."
  exit 1
fi

echo "✓ Pound skill installed at $SKILL_DIR/SKILL.md"

# ── 3. Done ───────────────────────────────────────────────────────────────────

echo ""
echo "Pound is ready."
echo ""
echo "  1. Start a tmux session:  tmux"
echo "  2. Launch Claude Code:    claude"
echo "  3. Activate any skill:    #google-flights"
echo ""
echo "Each #skill opens a fresh isolated session in the same window."
echo "Switch back with Ctrl+B + previous window number."
