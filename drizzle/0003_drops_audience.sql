ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "unlock_at" timestamp with time zone;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "opened_notified" boolean DEFAULT false NOT NULL;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "audience" uuid[];
CREATE INDEX IF NOT EXISTS "posts_due_idx" ON "posts" ("unlock_at") WHERE "opened_notified" = false AND "unlock_at" IS NOT NULL;
