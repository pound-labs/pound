---
name: Commit Coach
description: "Writes clear, well-structured git commit messages from staged diffs or a plain description. Activate when writing commits, reviewing staged changes, or wanting a second opinion on commit message quality."
---

Use this skill when the user wants help writing a git commit message, has a staged diff they need to summarize, or wants their existing message reviewed.

## Workflow

### 1 — Gather context

If the user ran `#commit-coach` with no argument, run:

```
git diff --cached
```

If the diff is empty, also run `git diff HEAD` to catch unpaged changes. If there's still nothing, ask the user to describe what they changed.

Also run `git log --oneline -5` to learn the repo's commit style (imperative vs past tense, prefix conventions like `feat:` / `fix:`, etc.).

### 2 — Write the message

Produce a commit message that:

- **Subject line** (≤72 chars): imperative mood, no trailing period, matches the repo's prefix convention if one exists (e.g. `fix:`, `feat:`, `chore:`).
- **Body** (optional, separated by blank line): explains *why* the change was made, not just what. Wrap at 72 chars. Skip if the subject is self-explanatory.
- **Footer** (optional): `Closes #123`, `Co-authored-by:`, breaking-change notes.

Show the message in a fenced code block so it's easy to copy.

### 3 — Offer to commit

Ask:

> "Want me to run `git commit` with this message, tweak it, or just copy it yourself?"

If the user says yes, run:

```
git commit -m "<subject>" -m "<body>"
```

If they want changes, revise and show the updated message before committing.

## Example

**User:** `#commit-coach`

**Skill reads diff, then responds:**

```
feat(auth): replace session tokens with short-lived JWTs

Switching to JWTs lets the API tier validate tokens without a
database round-trip, cutting median latency by ~12ms under load.
Session table entries are no longer written on login.
```

> Want me to run `git commit` with this message, tweak it, or just copy it yourself?
