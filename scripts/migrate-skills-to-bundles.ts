import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import { skills } from "@/db/schema";
import { isZip, wrapPlaintextAsZip } from "@/lib/bundle";

const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client);

const rows = await db
  .select({ id: skills.id, slug: skills.slug, content: skills.content, bundle: skills.bundle })
  .from(skills);

let migrated = 0;
let skipped = 0;

for (const row of rows) {
  const existing = row.bundle instanceof Uint8Array ? Buffer.from(row.bundle) : null;
  if (existing && isZip(existing)) {
    skipped++;
    continue;
  }
  const bundle = wrapPlaintextAsZip(row.content ?? "");
  await db.update(skills).set({ bundle, content: null }).where(eq(skills.id, row.id));
  console.log(`migrated ${row.slug} (#${row.id}, ${bundle.byteLength} bytes)`);
  migrated++;
}

console.log(`\nDone. Migrated ${migrated}, skipped ${skipped}.`);
await client.end();
