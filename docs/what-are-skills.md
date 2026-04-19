# What Are Skills

A skill is a Markdown file containing instructions for Claude. When activated, Claude follows those instructions in addition to your normal prompts.

## Structure

Skills are plain Markdown with an optional YAML frontmatter block:

```
---
name: my-skill
description: A short description of what this skill does
---

## Instructions

Tell Claude what to do, how to respond, what tools to use, etc.
```

## Visibility

Skills can be **public** (discoverable via `#search`) or **private** (only accessible to you). Private skills are only available to authenticated users who own them.

## Namespacing

Every skill lives under your username: `username/skill-name`. Public skills can be fetched by anyone using either the full namespaced form or just the slug if it's unambiguous.
