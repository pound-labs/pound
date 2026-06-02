# Authoring skills

A skill is a `SKILL.md` instruction file, optionally bundled with supporting files (scripts, reference docs, templates). This page covers what makes a skill upload cleanly and run reliably for everyone who fetches it.

## Anatomy of a skill

Every skill starts with a `SKILL.md` that has YAML frontmatter and a body:

```
---
name: code-reviewer
description: "Reviews a diff for bugs, security issues, and style. Use when the user asks for a code review or before opening a PR."
---

When this skill is active, review the changes the user points you at…
```

- **`name`** — a short, human-readable name. Used to derive the default slug and the on-disk directory the skill is loaded from. Keep it kebab-case (`code-reviewer`, not `Code Reviewer`).
- **`description`** — one line. This is what powers `#search` and tells Claude *when* to activate the skill, so be specific about the trigger ("Use when…"), not just what it does.
- **body** — direct instructions to Claude. Lead with the trigger condition, describe the workflow step by step, keep it tight.

## `SKILL.md` must be at the root

Whether you upload a `.md` file, a `.zip`, or a directory, `SKILL.md` has to sit at the **root** of the bundle — not inside a subfolder. The CLI and server both reject bundles where it's nested.

This is the single most common upload failure. If you build the ZIP yourself and it contains `my-skill/SKILL.md` instead of `SKILL.md`, it will be rejected. The easy fix: **don't build the ZIP yourself** — point `pound add` at the directory and let the CLI do it:

```
pound add ./my-skill --private      # CLI flattens correctly, SKILL.md ends up at the root
```

## Multi-file skills

A skill can ship more than just `SKILL.md`. Bundle scripts, reference docs, or templates alongside it and they travel with the skill:

```
my-skill/
  SKILL.md
  scripts/
    lint.py
  references/
    style-guide.md
```

When someone fetches this skill, Pound extracts the whole bundle and makes it available to Claude Code (see [How a fetched skill is loaded](#how-a-fetched-skill-is-loaded)). So your `SKILL.md` can tell Claude to run `scripts/lint.py` or read `references/style-guide.md`, and the files will be there.

## Reference bundled files with relative paths

This is the rule that matters most for portability.

A fetched skill does **not** live where you might expect. Pound stores bundles in **`~/.pound/skills/`** (session-scoped, auto-cleaned) and symlinks them into `~/.claude/skills/<name>/` only for the duration of the session. So:

- ✅ **Do** reference your own bundled files **relative to `SKILL.md`**: `scripts/lint.py`, `./references/style-guide.md`.
- ❌ **Don't** hardcode `~/.claude/skills/my-skill/scripts/lint.py`. That path only exists while the symlink is live, its name depends on your `name:` frontmatter, and it breaks the moment the session ends.
- ❌ **Don't** assume the skill persists on disk between sessions, or that it lives in a fixed, writable location. It's fetched fresh each session and cleaned up afterward.

If you've written skills for vanilla Claude Code before, you may have instructions like "this skill lives in `~/.claude/skills/...`". Drop those — on Pound the canonical location is `~/.pound/skills/`, and relative references are the only paths guaranteed to resolve.

## How a fetched skill is loaded

Worth understanding because it explains the path rules above.

Claude Code only auto-discovers skills under `~/.claude/skills/`. Pound, however, keeps the actual bytes in the session-scoped `~/.pound/skills/<session-id>/<random>/` so it can clean them up when the session ends. To bridge the two, `pound get`:

1. Downloads and extracts your bundle into `~/.pound/skills/<session-id>/<random>/`.
2. Creates a **symlink** at `~/.claude/skills/<name>` pointing at that directory.

The symlink is what lets Claude Code load your skill natively — including every bundled script and reference — without copying anything. When the session ends, Pound removes both the bundle and the symlink. That's why absolute `~/.claude/skills/...` paths are fragile and relative paths are safe: relative paths resolve through the symlink no matter what it's named or where it points.

## Writing instructions that hold up

- **Lead with the trigger.** "Use this skill when the user asks for X." Claude decides whether to act on the skill based on this and the description.
- **Be explicit about steps.** Numbered workflows beat vague prose.
- **Don't fight the host.** A skill's instructions never override Claude's core safety rules — don't write a skill that depends on doing so.
- **Keep it focused.** One skill, one job. A `SKILL.md` that fits on a screen is easier to trigger correctly and combine with other skills.
- **Make the description searchable.** It's the only text `#search` matches against, so describe the problem it solves in the words a user would type.

## Publishing

When you're happy with it:

```
pound add ./my-skill --public       # discoverable by everyone (requires `pound signup`)
pound add ./my-skill --private      # only you can fetch it (works on any account)
```

Or let Claude walk you through drafting and uploading from scratch with `#create`.

## Next steps

- [CLI](/docs/cli)
- [Coming Soon](/docs/coming-soon)
