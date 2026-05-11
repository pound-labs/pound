# pound

Pound is a skill registry for Claude Code. Skills are instruction sets that give Claude new capabilities. They are fetched on demand — nothing is installed locally, you always get the latest version.

## Install

```
npm i -g pound-cli
```

## Sign in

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
pound upload my-skill.md --public
```
