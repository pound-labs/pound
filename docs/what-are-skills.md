# Creating & Uploading Skills

Skills are plain Markdown files. Write one, iterate on it locally, then upload it to Pound.

## Writing a skill

Create a `.md` file with instructions for Claude. Keep it focused — one skill, one job.

```markdown
---
name: pr-reviewer
description: Reviews pull requests for correctness, security, and style
---

When reviewing a PR, always check:
- SQL safety (no raw string interpolation)
- Auth on every new endpoint
- No secrets in committed files

Flag issues as blocking or non-blocking. Be direct.
```

## Iterating locally

Test your skill before uploading. In Claude Code, you can load a local file directly:

```
#get ./pr-reviewer.md
```

Tweak the instructions, reload, repeat until it behaves exactly how you want.

## Uploading

When it's ready, push it to Pound:

```
pound upload pr-reviewer.md --public
```

Now anyone can activate it with `#get pr-reviewer`. If you update the file and re-upload, everyone gets the new version on their next `#get`.

For a private skill:

```
pound upload deploy-checklist.md --private
```

Only you can fetch it. Available from any machine, any session.
