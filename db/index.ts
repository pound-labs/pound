import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const client = postgres(process.env.DATABASE_URL!, {
  max: 50,
  idle_timeout: 30,
  connect_timeout: 10,
});
export const db = drizzle(client, { schema });
