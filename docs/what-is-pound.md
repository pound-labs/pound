# What is pound?

Pound is a skill registry for Claude Code. Skills are instruction sets that give Claude new capabilities — fetched on demand, always up to date.

## How it works

You install the pound CLI once. After that, you can pull any public skill directly inside a Claude Code session using a `#` command:

```
#code-reviewer
```

Claude fetches the skill and follows its instructions for the rest of the session. No copy-pasting prompts, no manual updates — the latest version is always retrieved automatically.

## Skills

A skill is a markdown file with a name and description in its frontmatter. Anyone can publish one. The best skills rise to the top by usage.

```
#search review pull requests
```

Or grab one from a specific author:

```
#frank/code-reviewer
```

## Next steps

- [Quickstart](/docs/quick-start)
- [Commands](/docs/how-to-use)
