# Installation

There are two ways to get Pound.

## Option 1 — Tell your agent

The fastest way. Just say this in any Claude Code session:

```
install the pound skill
```

Claude will handle the rest — no terminal needed.

## Option 2 — Install the CLI

Install the package globally:

```
npm i -g pound-cli
```

This installs the Pound skill into Claude Code and opens a GitHub sign-in flow. Follow the prompts to connect your account.

Once done, you'll have:
- The `#get`, `#search`, and `#all` commands available in every Claude Code session
- The `pound` CLI for uploading and managing your own skills
- Your API key saved at `~/.pound/config.json`

## Verify

After signing in, run this inside Claude Code to confirm everything is working:

```
#all
```

If you see your skills list (or an empty state), you're good to go.
