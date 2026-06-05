# Pound

A skill registry for Claude Code with two promises: every skill runs **inside a sandbox**, and every skill is **always up to date**.

## The problem

A skill is an instruction set — often bundled with scripts and tools — that Claude follows and executes. The moment you run one you didn't write yourself, it has the same access you do: it can read `~/.ssh`, your cloud credentials, and reach out to the network. A single bad skill can quietly exfiltrate secrets or trash your machine. That's the thing standing between skill registries and actually being usable.

## How Pound fixes it

**Sandboxed.** While a skill is active, Pound confines it: shell commands run in a kernel sandbox (via [`nono`](https://nono.sh)) with the network blocked and the filesystem narrowed to the skill's workspace and your project; file reads/writes to credential stores like `~/.ssh` and `~/.aws` are denied. The common attacks — steal your secrets, phone home, wipe your home directory — are cut off. (It's a blast-radius control, not a guarantee: because skills edit your project, it can't stop a skill from writing bad code into your repo. Review skill output like a pull request from a stranger — see [Sandboxing](./docs/sandboxing.md).)

**Always up to date.** Skills are fetched live, only when you call them, only for that session — nothing permanently installed. Every run pulls the current version, so you're always on the author's latest with nothing to update.

Pound also has a built-in flow for creating and iterating on skills. You can reference files and folders from your project, test as you go, and publish to the registry when you're ready — all without leaving Claude Code.

## Install

```bash
npm i -g pound-cli
```

An account is created automatically — no sign-in required. For the full sandbox, also install [`nono`](https://nono.sh) (without it, shell commands aren't kernel-sandboxed and Pound warns you):

```bash
brew install nono
```

Open any Claude Code session and you're ready to go.

## Usage

All commands run inside a Claude Code session using the `#` prefix.

### `#<skill-name>`

Fetch and activate a skill for the current session. Claude immediately starts following its instructions.

```
#code-reviewer
```

Target a specific author's skill using their username:

```
#frank/code-reviewer
```

You can activate and combine multiple skills simultaneously — just run `#<skill-name>` again with a different skill.

### `#search`

Search the registry by describing the skill you're looking for. Returns the most relevant public skills plus your own.

```
#search write integration tests using nock
#search git workflow
```

### `#list`

Browse skills three ways:

```
#list                  # top 10 most popular skills
#list mine             # your own skills (public and private)
#list <username>       # public skills of any user
```

### `#create`

Start a guided skill creation flow. Instead of writing a skill file by hand, `#create` walks you through the whole process.

```
#create
```

The flow:

1. Pound asks what you want the skill to do
2. You provide context through files, folders, and prompts
3. It helps you write, refine, and iterate on the instructions
4. You choose if the skill should be public or private
5. It uploads automatically

### `#add`

Upload a skill directly from your Claude Code session. The path can be a single `.md` file, a `.zip`, or a directory containing a `SKILL.md` at its root.

```
#add ./my-skill.md          # single-file skill
#add ./my-skill             # directory (multi-file skill)
```

Pound will ask whether the skill should be public or private, and confirm the slug.

### `#help`

See all available commands.

```
#help
```

## Skills

### Public vs private

When uploading, you choose who can access the skill.

**Public** — visible to everyone, discoverable via `#search` and `#<skill-name>`. Requires a GitHub-linked account (`pound signup`) so every public skill has a real author behind it.

**Private** — only you can fetch them, not searchable. Good for personal workflows, team-internal runbooks, or drafts you're not ready to share. No sign-up required.

| Account type             | Use public skills | Upload private | Upload public |
| ------------------------ | :---------------: | :------------: | :-----------: |
| Anonymous (default)      |         ✓         |       ✓        |               |
| GitHub-linked (`signup`) |         ✓         |       ✓        |       ✓       |

### Namespacing

Every skill lives under a username: `username/skill-name`. When you use a short name, Pound resolves it in this order:

1. **Your own skills** — if you own a skill with that name, it loads first, always.
2. **Most-used public skill** — if no match, Pound picks the most popular public skill with that name.
3. **Explicit namespace** — use `#username/skill-name` to skip resolution and target someone's skill directly.

## Publishing skills

To publish **private** skills (only you can access them), no sign-in required — just run `#add`.

To publish **public** skills (discoverable by anyone), link your GitHub account first:

```bash
pound signup
```

## CLI

The `pound` CLI mirrors the in-session commands for terminal use:

```bash
pound signup                              # link GitHub account for public uploads
pound search <query>                      # search the registry
pound get <skill-name>                    # fetch and activate a skill
pound list [mine|<username>]              # browse skills
pound add <path> --private|--public       # upload a skill
pound add <path> --private --slug <name>  # upload with a specific slug
pound cleanup                             # remove fetched skill bundles
pound --version
pound --help
```

### How skills are stored

When you fetch a skill, Pound downloads the bundle into `~/.pound/skills/<session-id>/` and symlinks it into `~/.claude/skills/<skill-name>/` for the duration of the session. When the session ends, the bundle and symlink are cleaned up automatically via a `SessionEnd` hook. If a session dies without firing the hook, the next `pound get` sweeps any bundle whose owning process is no longer running.

## Docs

Full documentation lives in [`/docs`](./docs).
