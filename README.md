# Pound

A skill registry for Claude Code. Skills are instruction sets that give Claude new capabilities — fetched on demand, always up to date.

## The problem

When you install skills the traditional way, they live as local files on your machine. Every Claude Code session loads the YAML frontmatter of every installed skill into context — whether you're using them or not. The more skills you have installed, the more frontmatter bloat you carry around on every single session. And that bloat costs real money. When a skill author ships an update, you have no idea and stay stuck on your local version.

## How Pound fixes it

Install the Pound skill once. That's it. Skills are fetched on demand, only when you call them, only for that session — nothing sitting in your context unused. And because skills are always fetched live, you're always on the latest version automatically.

## Install

```bash
npm i -g pound-cli
```

An account is created automatically — no sign-in required. Open any Claude Code session and you're ready to go.

## Usage

All commands run inside a Claude Code session using the `#` prefix:

```
#help                        # see all commands
#search review pull requests # search the registry
#code-reviewer               # activate a skill
#frank/code-reviewer         # activate a skill by username
#list                        # top 10 most popular skills
#list mine                   # your own skills
#create                      # guided skill creation flow
#add ./my-skill.md           # upload a skill
```

## Publishing skills

To publish **private** skills (only you can access them), no sign-in required — just run `#add`.

To publish **public** skills (discoverable by anyone), link your GitHub account first:

```bash
pound signup
```

## Skill format

A skill is a `SKILL.md` file with YAML frontmatter:

```markdown
---
name: code-reviewer
description: "Reviews a diff for bugs and style issues. Use when the user asks for a code review or before opening a PR."
---

When this skill is active, review the changes the user points you at…
```

Skills can also bundle supporting files (scripts, reference docs) in a directory — Pound handles packaging and delivery.

## CLI

The `pound` CLI mirrors the in-session commands for terminal use:

```bash
pound search <query>
pound get <skill-name>
pound list [mine|<username>]
pound add <path> --private|--public
pound cleanup
pound --version
```

## Docs

Full documentation lives in [`/docs`](./docs).
