ALTER TABLE "skills" ALTER COLUMN "content" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "bundle" "bytea";