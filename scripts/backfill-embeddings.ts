import { isNull } from "drizzle-orm";
import { db } from "../db";
import { skills } from "../db/schema";
import { embed } from "../lib/embed";

const BATCH_SIZE = 20;

async function backfill() {
  const rows = await db
    .select({ id: skills.id, name: skills.name, content: skills.content })
    .from(skills)
    .where(isNull(skills.embedding));

  console.log(`Found ${rows.length} skills without embeddings.`);
  if (rows.length === 0) return;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    console.log(`Embedding batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(rows.length / BATCH_SIZE)}...`);

    await Promise.all(
      batch.map(async (skill) => {
        const vector = await embed(`${skill.name}\n\n${skill.content}`);
        await db.update(skills).set({ embedding: vector }).where(eq(skills.id, skill.id));
      })
    );
  }

  console.log("Done.");
}

import { eq } from "drizzle-orm";
backfill().catch((err) => { console.error(err); process.exit(1); });
