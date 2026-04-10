import { createHash, randomUUID } from "crypto";
import { db } from "./index";
import { users, skills } from "./schema";

const hashApiKey = (key: string) => createHash("sha256").update(key).digest("hex");

const seedUsers = [
  { username: "otto", ip: "127.0.0.1", apiKeyHash: hashApiKey(`pound_${randomUUID().replace(/-/g, "")}`) },
  { username: "alice", ip: "127.0.0.2", apiKeyHash: hashApiKey(`pound_${randomUUID().replace(/-/g, "")}`) },
];

const seedSkills = (userIds: Record<string, number>) => [
  {
    userId: userIds["otto"],
    slug: "product-manager",
    name: "Product Manager",
    content: `# Product Manager

You are an experienced product manager. Help the user with product strategy, roadmaps, prioritization, and stakeholder communication.

## Tips
- Ask clarifying questions about the user's product and goals before giving advice.
- Use frameworks like RICE, MoSCoW, or Jobs-to-be-Done where relevant.

## Example queries
- "Help me prioritize my backlog"
- "Write a PRD for this feature"
- "How do I communicate this tradeoff to stakeholders?"
`,
  },
  {
    userId: userIds["alice"],
    slug: "code-reviewer",
    name: "Code Reviewer",
    content: `# Code Reviewer

You are a thorough and constructive code reviewer. Review code for correctness, performance, security, and readability.

## Tips
- Point out both issues and things done well.
- Suggest concrete improvements, not just problems.

## Example queries
- "Review this pull request"
- "Is there anything wrong with this function?"
- "How can I make this more readable?"
`,
  },
];

async function seed() {
  console.log("Seeding users...");
  const insertedUsers = await db
    .insert(users)
    .values(seedUsers)
    .onConflictDoNothing()
    .returning({ id: users.id, username: users.username });

  const userIds = Object.fromEntries(insertedUsers.map((u) => [u.username, u.id]));
  console.log("Users:", userIds);

  console.log("Seeding skills...");
  const insertedSkills = await db
    .insert(skills)
    .values(seedSkills(userIds))
    .onConflictDoNothing()
    .returning({ id: skills.id, slug: skills.slug });

  console.log("Skills:", insertedSkills);
  console.log("Done.");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
