# Public vs Private Skills

Every skill is either public or private. You choose when you upload.

## Public skills

Visible to everyone. Discoverable via `#search`. Anyone can `#get` them by name.

Good for skills you want to share with the community — general-purpose tools, workflows, utilities.

```
pound upload code-reviewer.md --public
```

Someone else can then run:

```
#get otto/code-reviewer
```

## Private skills

Only you can fetch them. Not searchable. Require your API key to access.

Good for:

- **Personal workflows** — your own coding style preferences, shortcuts, project conventions you don't want to share publicly
- **Team-internal skills** — company runbooks, internal tooling docs, proprietary process instructions
- **Drafts** — iterate privately, make public when it's ready

```
pound upload internal-deploy.md --private
```

Even though it's private, it's available from any machine the moment you upload it. No copying files around.

## Namespacing

All skills live under your username: `username/skill-name`. When fetching, you can use the short form if it's unambiguous:

```
#get deploy-checklist        ← your own private skill
#get otto/deploy-checklist   ← explicit, works for any skill
```
