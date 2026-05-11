# CLI

The `pound` CLI lets you manage your skills from the terminal.

## pound signup

Link your GitHub account to unlock uploads and private skills. Only needed if you want to publish.

```
pound signup
```

## pound upload

Publish a skill file. Pass `--public` to make it discoverable in the marketplace, or `--private` to keep it to yourself. The slug defaults to the filename — use `--slug` to override it.

```
pound upload my-skill.md --public
pound upload my-skill.md --private
pound upload my-skill.md --private --slug code-reviewer
```

## pound list

List your skills. Accepts an optional filter. Requires GitHub sign-in.

```
pound list
pound list public
pound list private
```

## pound search

Search the marketplace from the terminal.

```
pound search write better tests
pound search git workflow
```

## pound get

Fetch a skill's raw content.

```
pound get code-reviewer
pound get otto/deploy-checklist
```

## Next steps

- [Coming Soon](/docs/coming-soon)
