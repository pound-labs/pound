# Coming Soon

Skills aren't just Markdown instruction files anymore — they can bundle dependencies like scripts and MCP servers too. The next big thing is running all of that safely.

## The problem

Right now, there's no safe way to use a skill you didn't write yourself. Skills can ship with scripts or MCP configs that run with full access to your machine. People are losing data and getting hacked because of this, and there's no real fix yet.

## Sandboxed MCP Servers & Scripts

Skill authors can already bundle MCP servers and scripts directly with their skills. What Pound v2 adds is the missing piece: running all of it in a fully sandboxed environment with zero configuration. No Docker, no setup. Just `#<skill-name>` and go, completely safe. **Even if the skill is malicious it has no chance of causing harm!**
