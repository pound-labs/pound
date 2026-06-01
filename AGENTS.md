# pound

Pound is a skill registry for Claude Code. Skills are instruction sets that give Claude new capabilities. Skills are fetched on demand at the start of each session, so you always get the latest version. Fetched bundles live in `~/.pound/skills/` for the duration of the session and are cleaned up automatically when the session ends — see [Local files](#local-files) below.

## Install

```
npm i -g pound-cli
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
