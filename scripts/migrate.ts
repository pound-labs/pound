import { existsSync } from "fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const folder = "./drizzle";

if (!existsSync(`${folder}/meta/_journal.json`)) {
  console.log("No migrations to apply.");
  process.exit(0);
}

const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client);
await migrate(db, { migrationsFolder: folder });
await client.end();
console.log("Migrations applied.");
