ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "screen_share" boolean DEFAULT false NOT NULL;
-- Whoever shared screen time before keeps sharing it, in every circle they're in.
UPDATE "memberships" m SET "screen_share" = true FROM "users" u WHERE u."id" = m."user_id" AND u."screen_share" = true;
