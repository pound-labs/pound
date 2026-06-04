# pound

Pound is a skill registry for Claude Code with two promises: every skill runs **inside a sandbox**, and every skill is **always up to date**. Skills are instruction sets that give Claude new capabilities. They're fetched live each time you call one — so you always get the author's latest version — and while a skill is active its file and shell access is confined to a kernel sandbox. Fetched bundles live in `~/.pound/skills/` for the duration of the session and are cleaned up automatically when the session ends — see [Local files](#local-files) below.

## Install

```
npm i -g pound-cli
```

For the full sandbox, also install [`nono`](https://nono.sh) — the kernel-sandboxing tool Pound uses to confine shell commands. Without it, skills still run but shell commands aren't kernel-sandboxed (Pound warns you).

```
brew install nono
```

## Sign Up (optional)

Sign Up is only required to publish skills or use private skills. Public skills work without an account.

```
pound signup
```

Follow the prompts to connect a GitHub account. Your API key is saved to ~/.pound/config.json.

## Use skills in Claude Code

In any Claude Code session, call a skill by name:

```
#<skill-name>
```

Examples: #deploy-checklist, #write-tests, #code-review

## Sandboxing

A skill you didn't write runs with your permissions. While a Pound skill is active, Pound confines it through PreToolUse hooks installed in `~/.claude/settings.json`:

- **Shell commands** run inside a `nono` kernel sandbox with **network blocked** and the filesystem limited to the skill's workspace, `/tmp`, and read-only access to your project.
- **File reads/writes** are filtered: your project and the skill's own files are allowed; `~/.ssh`, `~/.aws`, `~/.config/gcloud`, `~/.gnupg`, `~/.netrc`, and the rest of your home directory are blocked.

This stops the common attacks — stealing credentials, exfiltrating data over the network, trashing your machine. The hooks are no-ops when no skill is active.

**What it does not cover:** the sandbox limits what a skill can _reach_, not what it can _write_. Because skills edit code in your project, Pound cannot stop a skill from writing malicious or buggy code into your repo, and it is not a defense against prompt injection. Review skill output like a pull request from a stranger. See [Sandboxing](https://pound.sh/docs/sandboxing) for the full model.

## Discover skills

List all available skills:

```
#list
```

Search the registry:

```
#search <query>
```

## Publish a skill

```
pound add my-skill.md --slug <slug> --public|--private
```

## Local files

Pound writes to two places on your machine:

- **`~/.pound/config.json`** — your username and API key (created when you run `pound signup` or on first use).
- **`~/.pound/skills/<session-id>/<random>/`** — the working dir for each fetched skill bundle. One subdir per `pound get` call, grouped under a per-session id so all skills from one Claude Code session can be cleaned up together.

The first time you install `pound-cli`, the post-install step adds a hook to `~/.claude/settings.json`:

- A `SessionEnd` hook that runs `pound cleanup --from-hook-stdin` whenever a Claude Code session ends, removing that session's `~/.pound/skills/<session-id>/` directory.

If the SessionEnd hook ever fails to fire (a crash, a hard kill, etc.), the next `pound get` does an opportunistic sweep: it walks `~/.pound/skills/` and deletes any session dir whose owning Claude Code process is no longer running. Dirs from terminal CLI use (`local-*`) are left alone — they only get cleaned by an explicit `pound cleanup --all`.

You can manage local state directly with the CLI:

```
pound cleanup                # sweep stale Claude-Code session dirs
pound cleanup --id <uuid>    # remove one specific session's dir
pound cleanup --all          # wipe ~/.pound/skills/ entirely
```

Uninstalling `pound-cli` via `npm uninstall -g pound-cli` removes the binary but does **not** remove `~/.pound/` or the entries in `~/.claude/settings.json` — npm no longer runs uninstall lifecycle scripts. If you want a fully clean removal, delete `~/.pound/` and remove the `pound cleanup --from-hook-stdin` entry from `~/.claude/settings.json` by hand.
