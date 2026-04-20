# Commands

All commands run inside a Claude Code session. Pound also has a CLI for managing your skills.

## #search

Search the marketplace by description. Returns the most relevant public skills plus your own.

```
#search write better tests
#search git workflow
```

## #get

Fetch and activate a skill for the current session. Claude immediately starts following its instructions.

```
#get debugger
#get otto/deploy-checklist
```

You can activate multiple skills in one session — just run `#get` again with a different skill.

## #all

List your skills. Optionally filter by visibility.

```
#all
#all public
#all private
```

## pound upload

Publish a skill file from the CLI. Pass `--public` to make it discoverable, `--private` to keep it to yourself.

```
pound upload my-skill.md --public
pound upload my-skill.md --private
pound upload my-skill.md --private --slug deploy-checklist
```

## pound signup

Connect your GitHub account and get an API key. Run once after installing.

```
pound signup
```
