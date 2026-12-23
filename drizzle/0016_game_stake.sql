-- Secret100: an optional bet/reward the loser owes the winner (e.g. "Ice cream").
ALTER TABLE "games" ADD COLUMN IF NOT EXISTS "stake" text;
