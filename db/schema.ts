import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  uniqueIndex,
  index,
  boolean,
  customType,
} from "drizzle-orm/pg-core";
import { vector } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; default: false }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  githubId: text("github_id").unique(),
  githubSignedUpAt: timestamp("github_signed_up_at"),
  apiKeyHash: text("api_key_hash").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const skills = pgTable(
  "skills",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    content: text("content"),
    // TODO: change to .notNull() after migration
    bundle: bytea("bundle"),
    description: text("description"),
    isPublic: boolean("is_public").notNull().default(false),
    fetchCount: integer("fetch_count").notNull().default(0),
    embedding: vector("embedding", { dimensions: 1536 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("skills_user_id_slug_idx").on(t.userId, t.slug),
    index("skills_slug_idx").on(t.slug),
    index("skills_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ]
);
