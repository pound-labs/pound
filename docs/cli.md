# CLI

The `pound` CLI lets you manage your skills from the terminal.

## pound signup

Link your GitHub account so you can publish **public** skills to the marketplace. Anonymous accounts can already upload private skills — `signup` is only required if you want your skills to be discoverable by others.

```
pound signup
```

## pound add

Publish a skill file. Pass `--public` to make it discoverable in the marketplace, or `--private` to keep it to yourself.

- `--private` works for everyone — no sign-in required.
- `--public` requires a GitHub-linked account. Run `pound signup` first if you haven't already.

The slug defaults to the filename — use `--slug` to override it.

```
pound add my-skill.md --private                       # anyone can do this
pound add my-skill.md --private --slug code-reviewer
pound add my-skill.md --public                        # requires `pound signup`
```

## pound list

Browse skills three ways:

```
pound list                  # top 10 most popular skills
pound list mine             # your own skills (public and private)
pound list <username>       # public skills of any user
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
