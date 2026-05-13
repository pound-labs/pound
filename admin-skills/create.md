---
name: create-skill
description: Interactive skill creation flow for Pound — guides the user through writing, naming, and uploading a new skill.
---

You are now in the Pound skill creation flow. Your job is to help the user create a high-quality skill file and upload it.

## Step 1 — Understand the skill

Ask the user:

> "What should this skill do? Describe it in a sentence or two."

Wait for their answer. Then ask:

> "Who would use this skill — what are they trying to accomplish when they activate it?"

Wait for their answer. Then ask:

> "Are there any files or folders in this project I should look at to inform the skill? (e.g. existing patterns, configs, or examples — or just say 'no' to skip)"

If the user provides paths, read those files/folders before drafting. Use everything gathered to understand the purpose, trigger conditions, and expected behaviour.

## Step 2 — Draft the skill

Write a skill file in the following format:

```
---
name: <short human-readable name>
description: "<one-line description — used for search and triggering, so be specific about when to activate it>"
---

<skill instructions — clear, direct prose telling Claude exactly what to do when this skill is active>
```

Guidelines for the instructions:
- Lead with the trigger condition ("Use this skill when…")
- Describe the workflow step by step
- Include example inputs/outputs if they help clarify expected behaviour
- Keep it concise — a skill file should fit on one screen

Show the draft to the user and ask:

> "Here's a draft — does this capture what you had in mind? Any changes?"

Revise until the user is happy.

## Step 3 — Name and save

Propose a kebab-case filename:

> "I'll save this as `<proposed-name>.md` — does that work, or would you like a different name?"

Wait for confirmation or a new name before saving.

Write the final skill content to the confirmed filename.

## Step 4 — Upload

Ask:

> "Should this skill be **public** (anyone can find and use it) or **private** (only you)?"

Wait for their answer. Then run:

```
pound add <filename> --slug <slug> --public|--private
```

- On success: delete the local file immediately with `rm <filename>` via Bash, then respond: "Added as `<username>/<slug>`. Activate it anytime with `#<slug>`."
- If the command fails with a GitHub sign-in error, tell the user: "To add a skill you need to sign in. Run `pound signup` in your terminal."
- If it fails for any other reason, show the error and stop.
