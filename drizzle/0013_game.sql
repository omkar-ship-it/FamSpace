ALTER TABLE "circles" ADD COLUMN IF NOT EXISTS "game_type" text DEFAULT 'family' NOT NULL;
CREATE TABLE IF NOT EXISTS "game_drops" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "circle_id" uuid NOT NULL REFERENCES "circles"("id") ON DELETE cascade,
  "day" text NOT NULL,
  "questions" jsonb NOT NULL,
  "notified_at" timestamp with time zone,
  "revealed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "game_drops_circle_day" ON "game_drops" ("circle_id", "day");
CREATE TABLE IF NOT EXISTS "game_answers" (
  "drop_id" uuid NOT NULL REFERENCES "game_drops"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "answers" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("drop_id", "user_id")
);
