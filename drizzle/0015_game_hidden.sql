ALTER TABLE "games" ADD COLUMN IF NOT EXISTS "hidden_for" jsonb DEFAULT '[]'::jsonb NOT NULL;
