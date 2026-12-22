CREATE TABLE IF NOT EXISTS "games" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "circle_id" uuid NOT NULL REFERENCES "circles"("id") ON DELETE cascade,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "emoji" text DEFAULT '🎲' NOT NULL,
  "questions" jsonb NOT NULL,
  "players" jsonb NOT NULL,
  "live" boolean DEFAULT false NOT NULL,
  "phase" text DEFAULT 'open' NOT NULL,
  "step" integer DEFAULT 0 NOT NULL,
  "step_at" timestamp with time zone,
  "done_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "games_circle_idx" ON "games" ("circle_id", "created_at");
CREATE TABLE IF NOT EXISTS "game_plays" (
  "game_id" uuid NOT NULL REFERENCES "games"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "answers" jsonb NOT NULL,
  "finished_at" timestamp with time zone,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("game_id", "user_id")
);
CREATE TABLE IF NOT EXISTS "trivia_facts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "circle_id" uuid NOT NULL REFERENCES "circles"("id") ON DELETE cascade,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "question" text NOT NULL,
  "answer" text NOT NULL,
  "wrong" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "trivia_facts_circle_idx" ON "trivia_facts" ("circle_id");
