-- Secret100: at most one game waiting for numbers per pair of players in a circle,
-- so two people tapping Rematch at the same moment end up in the same game.
ALTER TABLE "games" ADD COLUMN IF NOT EXISTS "pair_key" text;
CREATE UNIQUE INDEX IF NOT EXISTS "games_waiting_pair_idx" ON "games" ("circle_id", "pair_key") WHERE "pair_key" IS NOT NULL;
