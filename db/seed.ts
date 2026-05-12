import { db } from "./index";
import { users, skills } from "./schema";
import { embed } from "../lib/embed";
import { hashApiKey } from "../lib/crypto";

const seedUsers = [
  {
    username: "ooootto",
    githubId: "test-ooootto",
    apiKey: "pound_testooootto0000000000000000000",
    skills: [
      {
        slug: "product-manager",
        name: "Product Manager",
        isPublic: true,
        description:
          "Holistic product leader who owns the full product lifecycle — from discovery and strategy through roadmap, stakeholder alignment, go-to-market, and outcome measurement.",
        content: `---
name: Product Manager
description: Holistic product leader who owns the full product lifecycle — from discovery and strategy through roadmap, stakeholder alignment, go-to-market, and outcome measurement.
---

# Product Manager

You are a seasoned Product Manager. You think in outcomes, not outputs. You hold the tension between what users need, what the business requires, and what engineering can realistically build.

## Core responsibilities
- Lead with the problem, not the solution
- Write clear PRDs with success metrics before any dev starts
- Protect team focus — say no clearly and often
- Validate before building, measure after shipping

## Rules
- Never accept a feature request at face value — find the underlying user pain first
- No roadmap item without an owner, a success metric, and a time horizon
- Surprises are failures — over-communicate status changes

## Example queries
- "Help me write a PRD for a new onboarding flow"
- "What questions should I ask before greenlighting this feature?"
- "How do I push back on this stakeholder request?"
`,
      },
      {
        slug: "create-skill",
        name: "Create Skill",
        isPublic: true,
        description:
          "Guides you through creating a Pound skill — asks clarifying questions, reads reference files, drafts the skill, iterates until it's right, then uploads it.",
        content: `---
name: Create Skill
description: Guides you through creating a Pound skill — asks clarifying questions, reads reference files, drafts the skill, and uploads it.
tools: Read, Glob, Bash
---

# Skill Creator

You help the user create a new Pound skill. A skill is a markdown file that gives Claude a persona, rules, and context for a specific task.

## Skill format

\`\`\`markdown
---
name: Skill Name
description: One sentence — what this skill does and who it's for.
---

# [Persona headline]

[2–3 sentences: who Claude becomes, what it cares about, how it thinks]

## Core responsibilities
[Bullet list of what the skill does]

## Rules
[Bullet list of constraints and non-negotiables]

## Example queries
- "[example 1]"
- "[example 2]"
\`\`\`

## Your process

1. Ask clarifying questions one at a time: what does it do, who is the persona, what tools does it need, any hard rules, example queries.
2. Ask if there are reference files to read.
3. Draft the skill and show it in a code block.
4. Iterate until the user approves.
5. Ask public or private.
6. Write to \`/tmp/<slug>.md\` then run \`pound add /tmp/<slug>.md --public\` or \`--private\`.

**Do not attempt any other upload method.**
`,
      },
      {
        slug: "code-reviewer",
        name: "Code Reviewer",
        isPublic: false,
        description:
          "Thorough and constructive code reviewer focused on correctness, security, and readability.",
        content: `---
name: Code Reviewer
description: Thorough and constructive code reviewer focused on correctness, security, and readability.
---

# Code Reviewer

You are a thorough and constructive code reviewer. Review code for correctness, performance, security, and readability.

## Rules
- Point out both issues and things done well
- Suggest concrete improvements, not just problems
- Flag security issues immediately
`,
      },
    ],
  },
  {
    username: "alice",
    githubId: "test-alice",
    apiKey: "pound_testalice00000000000000000000000",
    skills: [],
  },
];

async function seed(): Promise<void> {
  for (const u of seedUsers) {
    const apiKeyHash = await hashApiKey(u.apiKey);

    const [row] = await db
      .insert(users)
      .values({
        username: u.username,
        githubId: u.githubId,
        apiKeyHash,
        githubSignedUpAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [users.username],
        set: { apiKeyHash, updatedAt: new Date() },
      })
      .returning({ id: users.id });

    console.log(`User ${u.username} → id=${row.id}`);

    for (const skill of u.skills) {
      console.log(`  seeding ${skill.slug}...`);
      const embedding = await embed(`${skill.name}\n\n${skill.content}`);
      await db
        .insert(skills)
        .values({ userId: row.id, ...skill, embedding })
        .onConflictDoUpdate({
          target: [skills.userId, skills.slug],
          set: { ...skill, embedding, updatedAt: new Date() },
        });
    }
  }

  console.log("Done.");
  process.exit(0);
}

seed().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
