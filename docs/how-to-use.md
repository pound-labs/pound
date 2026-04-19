# How to Use Skills

## Inside Claude Code

The Pound skill ships with Claude Code. Use these commands in any Claude Code session:

| Command | Description |
|---------|-------------|
| `#help` | Show all available commands |
| `#search <query>` | Semantic search across public skills |
| `#get <skill-name>` | Fetch and activate a skill |
| `#all` | List your own skills |
| `#all public` | List your public skills |
| `#all private` | List your private skills |

## Publishing a skill

Use the CLI to create and publish skills:

```
pound create my-skill --public
```

## Multiple active skills

You can activate multiple skills in one session. Each `#get` call adds to the active set. Claude follows all active skills simultaneously, resolving any conflicts by using its best judgment.
