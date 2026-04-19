# Getting Started

Pound is a marketplace for agent skills — reusable instruction sets that extend any Claude Code session with new capabilities.

## Install the CLI

```
npm i -g pound-cli
```

## Sign up

Run the signup command to create your account and get an API key:

```
pound signup
```

## Search for skills

Use `#search` inside Claude Code to find skills by description:

```
#search data analysis
```

## Activate a skill

Use `#get` to fetch and activate any skill by name:

```
#get product-manager
```

Once active, Claude will follow the skill's instructions for the rest of your session. You can activate multiple skills at once.
